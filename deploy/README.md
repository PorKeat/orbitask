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
  -t ghcr.io/porkeat/orbitask:dev \
  --load .
```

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

Create one confidential OpenID client per environment in the existing
`unity-workspace` Keycloak:

| Environment | Realm | Client | Redirect URI | Web origin |
| --- | --- | --- | --- | --- |
| Staging | `orbitask-staging` | `orbitask-web` | `https://orbitask-staging.unity-workspace.com/api/auth/callback/keycloak` | `https://orbitask-staging.unity-workspace.com` |
| Production | `orbitask` | `orbitask-web` | `https://orbitask.unity-workspace.com/api/auth/callback/keycloak` | `https://orbitask.unity-workspace.com` |

Use the client secret for `AUTH_KEYCLOAK_SECRET`. The Keycloak Admin API uses a
dedicated service account with `view-users`; store its username and password as
`KEYCLOAK_ADMIN_USERNAME` / `KEYCLOAK_ADMIN_PASSWORD`.

If you reuse an existing realm, change `AUTH_KEYCLOAK_ISSUER` and
`KEYCLOAK_ADMIN_REALM` in the GitOps values instead.

## 3. MinIO

The existing MinIO AIStor endpoint is `https://10.1.18.7:9000`. Its certificate
is private and includes the IP SAN, so the web pod must trust its CA.

1. Create private buckets `orbitask` and `orbitask-staging`.
2. Create a scoped user per environment with read/write access only to its
   bucket, and put the keys in Vault as `S3_ACCESS_KEY_ID` and
   `S3_SECRET_ACCESS_KEY`.
3. Copy the MinIO CA/leaf certificate from the MinIO host and create the CA
   secret in both namespaces:

   ```bash
   kubectl -n orbitask create secret generic orbitask-minio-ca \
     --from-file=ca.crt=minio-ca.crt
   kubectl -n orbitask-staging create secret generic orbitask-minio-ca \
     --from-file=ca.crt=minio-ca.crt
   ```

   The chart mounts it at `/etc/orbitask/minio-ca` and sets
   `NODE_EXTRA_CA_CERTS`.

## 4. Vault secrets

Create the paths `secret/orbitask/prod` and `secret/orbitask/staging` (KV v1)
with these keys:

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

Create these records in Cloudflare and point them at `10.1.18.200`:

- `orbitask.unity-workspace.com`
- `orbitask-staging.unity-workspace.com`

For cert-manager HTTP-01, keep the Cloudflare proxy **off** until the
certificate is issued, or switch the ClusterIssuer to DNS-01. The ingress uses
the `websecure` Traefik entrypoint and requests a certificate through
`letsencrypt-prod`.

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
manages `jitsi-meet-cluster`. Read-only deploy keys for both repositories are already registered in Argo CD
and the `orbitask` AppProject exists. Create the namespaces on the workload
cluster, then apply the Applications with the Argo CD CLI:

```bash
kubectl apply -f bootstrap/namespaces.yaml
argocd proj create orbitask -f argocd/project.yaml --upsert
argocd app create -f argocd/application-staging.yaml
argocd app create -f argocd/application-prod.yaml
```

Both applications use two SSH sources (Argo CD has read-only deploy keys for
each repository):

1. `git@github.com:PorKeat/orbitask.git`, path `deploy/helm/orbitask`.
2. `git@github.com:PorKeat/orbitask-gitops.git`, ref `values`.

Argo CD renders the chart with the environment values file. The Applications
target `https://10.1.18.10:6443` and namespaces `orbitask-staging` and
`orbitask`.

The migration Job is an Argo sync hook in wave `1`; the web, realtime, and
worker Deployments are wave `2`; the Ingress is wave `3`.

## 8. Woodpecker CI

The Woodpecker instance is GitHub-connected and watches
`PorKeat/orbitask`. The repository must be marked trusted so the privileged
`woodpeckerci/plugin-docker-buildx` steps can run, and the instance must
allowlist that plugin image. Add these repository secrets:

| Secret | Value |
| --- | --- |
| `ghcr_username` | GitHub user or bot with package write access |
| `ghcr_token` | PAT with `write:packages` |
| `gitops_deploy_key` | Private SSH key with write access to `orbitask-gitops` |

The pipeline in `.woodpecker.yml`:

- Pull request: install, typecheck, lint, unit tests.
- Push to `main`: the same checks, build `linux/amd64` image tagged with the
  commit SHA, scan with Trivy, and update the staging values file.
- Push a `v*` tag: the same checks, build the release image tagged with the
  tag, scan it, and update the production values file.

Argo CD polls the GitOps repository and syncs the changed image tag. The
production Application is automated, but the image tag only changes when a
`v*` tag is pushed.

## 9. First rollout

1. Build and push the first staging image (or push a commit to `main`).
2. Confirm the staging values file has the new SHA tag.
3. Watch the staging Application:

   ```bash
   argocd app get orbitask-staging
   kubectl -n orbitask-staging get pods,svc,ingress,pvc
   ```

4. Run the staging smoke test: Keycloak login, create a workspace, board, list,
   and card; upload an image; open the board in two browsers; comment and verify
   realtime refresh; trigger a mention and verify the email worker; export JSON
   and CSV; search a place and save a map pin; load the PWA offline.
5. Promote to production by pushing a `v*` tag.
6. Verify DNS, TLS, login, uploads, realtime, and email in production.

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
