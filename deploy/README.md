# Orbitask production deployment

This directory contains the container and Kubernetes deployment assets.

| Path | Purpose |
| --- | --- |
| `Dockerfile` | Multi-stage image for the web server, realtime service, email worker, and Prisma migrations |
| `docker/runtime/` | Minimal production dependency set for the services and migration job |
| `deploy/helm/orbitask/` | Helm chart for web, realtime, worker, PostgreSQL, ingress, and migrations |
| `deploy/scripts/bootstrap-secrets.sh` | Creates `orbitask-secrets` from Vault |
| `.woodpecker.yml` | Builds images, scans them, and bumps the GitOps image tag |
| `PorKeat/orbitask-gitops` | Environment values and Argo CD Applications |

The target cluster is the existing `jitsi-meet-cluster` registered in Argo CD at
`https://10.1.18.10:6443`. Traefik is `10.1.18.200`; cert-manager uses the
`letsencrypt-prod` ClusterIssuer; Longhorn is the default storage class.

## 1. Build and verify the image

The cluster is `linux/amd64`, so always build for that platform:

```bash
docker buildx build \
  --platform linux/amd64 \
  --build-arg NEXT_DEPLOYMENT_ID="$(git rev-parse HEAD)" \
  -t ghcr.io/porkeat/orbitask:dev \
  --load .
```

`NEXT_DEPLOYMENT_ID` identifies the image build for version-skew recovery;
CI passes the commit SHA automatically.

Run the migration and health checks against a disposable database:

```bash
docker run --rm --read-only --tmpfs /tmp \
  -e DATABASE_URL='postgresql://user:pass@host:5432/orbitask?schema=public' \
  ghcr.io/porkeat/orbitask:dev \
  node_modules/.bin/prisma migrate deploy

docker run --rm -p 3000:3000 \
  -e DATABASE_URL='postgresql://user:pass@host:5432/orbitask?schema=public' \
  -e AUTH_SECRET='...' \
  -e AUTH_URL='http://localhost:3000' \
  -e AUTH_KEYCLOAK_ID='orbitask-web' \
  -e AUTH_KEYCLOAK_SECRET='...' \
  -e AUTH_KEYCLOAK_ISSUER='https://auth.unity-workspace.com/realms/orbitask' \
  ghcr.io/porkeat/orbitask:dev
```

`GET /api/health/live` is a process check. `GET /api/health` checks PostgreSQL.
The realtime service exposes `GET /health` on `3001`; the worker exposes
`GET /health` on `3002`.

## 2. Keycloak

Production uses the existing `unity-workspace` realm so existing Unity users
can sign in. Create one confidential OpenID client:

| Realm | Client | Redirect URI | Web origin |
| --- | --- | --- | --- |
| `unity-workspace` | `orbitask-web` | `https://orbitask.unity-workspace.com/api/auth/callback/keycloak` | `https://orbitask.unity-workspace.com` |

Use the client secret for `AUTH_KEYCLOAK_SECRET`. Set
`AUTH_KEYCLOAK_ISSUER=https://auth.unity-workspace.com/realms/unity-workspace`.
The Keycloak Admin API uses the master admin account for user search; store its
username and password as `KEYCLOAK_ADMIN_USERNAME` /
`KEYCLOAK_ADMIN_PASSWORD` and keep `KEYCLOAK_ADMIN_REALM=master`.

A separate `orbitask` realm is optional if you want tenant isolation; it starts
with no users and would need its own user provisioning.

## 3. MinIO

The existing MinIO AIStor endpoint is `https://10.1.18.7:9000`. Its certificate
is private and includes the IP SAN, so the web pod must trust its CA.

1. Create the private bucket `orbitask`.
2. Create a scoped user `orbitask-app` with read/write access only to that
   bucket, and put the keys in Vault as `S3_ACCESS_KEY_ID` and
   `S3_SECRET_ACCESS_KEY`.
3. Copy the MinIO CA/leaf certificate from the MinIO host and create the CA
   secret:

   ```bash
   kubectl -n orbitask create secret generic orbitask-minio-ca \
     --from-file=ca.crt=minio-ca.crt
   ```

   The chart mounts it at `/etc/orbitask/minio-ca` and sets
   `NODE_EXTRA_CA_CERTS`.

## 4. Vault secrets

Create the production path `secret/orbitask/prod` (the `secret/` mount is
KV v2; the bootstrap script handles the nested `data` object) with these keys:

```text
AUTH_SECRET
AUTH_KEYCLOAK_ID
AUTH_KEYCLOAK_SECRET
KEYCLOAK_ADMIN_USERNAME
KEYCLOAK_ADMIN_PASSWORD
REALTIME_TICKET_SECRET
S3_ACCESS_KEY_ID
S3_SECRET_ACCESS_KEY
postgres-user
postgres-password
postgres-database
DATABASE_URL            # optional for the in-cluster database
RESEND_API_KEY          # required in production; staging defaults to the log driver
```

Generate `AUTH_SECRET` and `REALTIME_TICKET_SECRET` with
`openssl rand -base64 32`. If `DATABASE_URL` is omitted, the bootstrap script
builds it from the three `postgres-*` keys and `POSTGRES_HOST`
(default `orbitask-postgres`).

Create the Kubernetes Secret:

```bash
NAMESPACE=orbitask \
VAULT_PATH=secret/orbitask/prod \
deploy/scripts/bootstrap-secrets.sh

NAMESPACE=orbitask-staging \
VAULT_PATH=secret/orbitask/staging \
deploy/scripts/bootstrap-secrets.sh
```

The script reads Vault with your current token, writes a temporary env file,
and applies `orbitask-secrets`. It does not print secret values. Re-run it to
rotate secrets.

## 5. GHCR pull secret

Woodpecker pushes to `ghcr.io/porkeat/orbitask`. Create a pull secret in both
namespaces:

```bash
kubectl -n orbitask create secret docker-registry ghcr-pull \
  --docker-server=ghcr.io \
  --docker-username=PorKeat \
  --docker-password="$GHCR_TOKEN"

kubectl -n orbitask-staging create secret docker-registry ghcr-pull \
  --docker-server=ghcr.io \
  --docker-username=PorKeat \
  --docker-password="$GHCR_TOKEN"
```

The chart references `ghcr-pull` through `imagePullSecrets` in the GitOps
values.

## 6. DNS and TLS

Point the Cloudflare-proxied `orbitask.unity-workspace.com` record at the
cluster ingress. The zone already uses Cloudflare in front of Traefik at
`10.1.18.200`, and the cluster has a wildcard `*.unity-workspace.com`
certificate in `jitsi/unity-meet-prod-tls`.

Copy that certificate into the new namespace rather than issuing a new one:

```bash
kubectl -n jitsi get secret unity-meet-prod-tls -o jsonpath='{.data.tls\.crt}' | base64 -d > /tmp/orbitask.crt
kubectl -n jitsi get secret unity-meet-prod-tls -o jsonpath='{.data.tls\.key}' | base64 -d > /tmp/orbitask.key
kubectl -n orbitask create secret tls orbitask-web-tls --cert=/tmp/orbitask.crt --key=/tmp/orbitask.key
rm -f /tmp/orbitask.crt /tmp/orbitask.key
```

The production ingress currently uses both the `web` and `websecure` Traefik
entrypoints because Cloudflare is configured to reach the origin over HTTP on
`10.1.18.200:80`. It uses the `orbitask-web-tls` secret for direct HTTPS. It
intentionally has no cert-manager annotation, so it does not interfere with
the existing certificates. If Cloudflare is later switched to an HTTPS origin
with a trusted certificate, remove `web` from the entrypoints annotation.

The realtime service is exposed on the same host under
`/realtime/socket.io`. No separate realtime DNS record or certificate is
needed.

## 7. GitOps and Argo CD

The GitOps repository is `PorKeat/orbitask-gitops`. It contains:

```text
apps/orbitask/staging/values.yaml
apps/orbitask/prod/values.yaml
argocd/project.yaml
argocd/application-staging.yaml
argocd/application-prod.yaml
bootstrap/namespaces.yaml
```

Argo CD v3.5.5 is reachable at `https://argocd.unity-workspace.com` and already
manages `jitsi-meet-cluster`. Read-only deploy keys for both repositories are
registered and the `orbitask` AppProject exists. The production rollout creates
only the `orbitask` namespace and the production Application:

```bash
kubectl apply -f bootstrap/namespaces.yaml   # or create only the orbitask namespace
argocd proj create orbitask -f argocd/project.yaml --upsert
argocd app create -f argocd/application-prod.yaml
```

The staging values and Application remain in the repository as an optional
future environment, but are not applied for this deployment.

Both applications use two SSH sources (Argo CD has read-only deploy keys for
each repository):

1. `git@github.com:PorKeat/orbitask.git`, path `deploy/helm/orbitask`.
2. `git@github.com:PorKeat/orbitask-gitops.git`, ref `values`.

Argo CD renders the chart with the production values file. The Application
targets `https://10.1.18.10:6443` and namespace `orbitask`.

The migration Job is an Argo sync hook in wave `1`; the web, realtime, and
worker Deployments are wave `2`; the Ingress is wave `3`.

## 8. CI/CD

The active pipeline is `.github/workflows/deploy.yml`. On every push to
`main` it:

1. Installs dependencies and generates Next.js types.
2. Runs typecheck, lint, and unit tests.
3. Builds and pushes `ghcr.io/porkeat/orbitask:<commit-sha>` for `linux/amd64`.
4. Updates `apps/orbitask/prod/values.yaml` in `orbitask-gitops` with the new
   tag.

Argo CD then syncs `orbitask-prod`. Required GitHub repository secrets:

| Secret | Value |
| --- | --- |
| `GHCR_TOKEN` | Token with `write:packages` |
| `GITOPS_DEPLOY_KEY` | Private SSH key with write access to `orbitask-gitops` |

The Woodpecker configuration in `.woodpecker.yml` remains as an alternative,
but the GitHub Actions workflow is the one that runs for pushes to `main`.
If Woodpecker is enabled later, mark the repository trusted, allowlist
`woodpeckerci/plugin-docker-buildx`, and add `ghcr_username`, `ghcr_token`,
and `gitops_deploy_key` there as well.

## 9. Production rollout

1. Confirm the production values file points at `ghcr.io/porkeat/orbitask`
   with a tested tag.
2. Watch the Application and rollout:

   ```bash
   argocd app get orbitask-prod
   kubectl -n orbitask rollout status deploy/orbitask-web
   kubectl -n orbitask rollout status deploy/orbitask-realtime
   kubectl -n orbitask rollout status deploy/orbitask-worker
   kubectl -n orbitask get pods,svc,ingress,pdb,pvc -o wide
   ```

3. Run the production smoke test: Keycloak login, create a workspace, board,
   list, and card; upload an image; open the board in two browsers; comment and
   verify realtime refresh; export JSON and CSV; search a place and save a map
   pin; load the PWA offline.
4. Email starts on the log driver. Set `EMAIL_DRIVER=resend`, add
   `RESEND_API_KEY`, and restart the worker after the sending domain has SPF,
   DKIM, and DMARC configured.
5. Verify DNS, TLS, login, uploads, realtime, and email.

### Zero-downtime rolling updates

The chart defaults to two replicas each for `web`, `realtime`, and `worker`:

- All three Deployments use `RollingUpdate` with `maxUnavailable: 0` and
  `maxSurge: 1`, `minReadySeconds`, startup/readiness probes, and a `preStop`
  sleep so Kubernetes removes the terminating pod from ingress endpoints before
  the process receives `SIGTERM`.
- Web and realtime pods drain active requests on `SIGTERM`; workers stop
  claiming new outbox rows and finish the current row before exiting.
- PodDisruptionBudgets keep at least one replica available for voluntary
  disruptions. Required topology spread constraints (`maxSkew: 1`,
  `whenUnsatisfiable: DoNotSchedule`) keep web, realtime, and worker replicas on
  different nodes while still allowing one surge pod during rolling updates.
- Web readiness uses `/api/health/live` so a transient shared-database or
  cross-node network blip cannot mark every web replica unready and turn the
  whole origin into 503s. `/api/health` remains the database-aware monitoring
  endpoint.
- Realtime presence lives in the `RealtimePresence` Postgres table and syncs
  between replicas with Postgres `NOTIFY`, so multiple realtime pods show the
  same presence. Websocket/polling traffic uses Traefik sticky-cookie sessions.
- The web Service also uses a sticky-cookie session so an open browser tab keeps
  talking to the same build while old pods are still running. Image builds set
  `NEXT_DEPLOYMENT_ID` from the commit SHA, enabling Next.js version-skew
  protection (`?dpl=` assets and automatic hard navigation on build mismatch).
  Open tabs also check `/api/version` when they regain focus or on a short
  interval and reload once when a newer deployment is live. Stale client chunks
  and old Server Action IDs recover with a one-time reload (with a cooldown so
  offline clients do not loop), and realtime sockets refresh the board once
  after reconnecting.
- Database migrations are a pre-deploy Argo sync hook. Keep migrations
  backward-compatible (expand/contract) so old and new pods can run together
  during the rollout.

Node-level HA still requires cluster capacity on at least two schedulable
nodes. PostgreSQL is currently a single StatefulSet; use a replicated Postgres
deployment if database failover is also required.

## 10. Operations

- **Realtime:** one replica because presence is in memory. The Deployment uses
  `Recreate` to avoid split-brain presence during rollouts. Add a shared
  Socket.IO adapter (Valkey/Redis) before increasing replicas.
- **PostgreSQL:** one primary on a Longhorn PVC. Back up with the existing
  cluster backup tooling or a `pg_dump` CronJob; test a restore before go-live.
- **Migrations:** `prisma migrate deploy` runs as an Argo sync hook. Keep
  migrations backward compatible so a rollback to the previous image is safe.
- **Rollback:** use Argo CD history to roll back to the previous revision, or
  revert the GitOps values commit. Do not roll back a migration unless the
  previous release is compatible with the new schema.
- **Scaling:** web is stateless and can scale horizontally. The worker is
  single-replica; it uses row-level outbox claiming and can be scaled later.
- **Image size:** the runtime image is intentionally built from a minimal
  service dependency set plus the Next standalone output. Rebuild and re-test
  after changing `docker/runtime/package.json`.
- **Secrets:** never commit `.env`, Vault data, deploy keys, or the MinIO CA
  private key. Rotate `AUTH_SECRET`, `REALTIME_TICKET_SECRET`, Keycloak client
  secrets, S3 keys, and the Resend key on a schedule.
