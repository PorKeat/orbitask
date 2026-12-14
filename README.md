<p align="center">
  <a href="https://orbitask.unity-workspace.com">
    <img src="public/brand/orbitask-og.png" alt="Orbitask — Team boards that move with you" width="100%" />
  </a>
</p>

<h1 align="center">Orbitask</h1>

<p align="center">
  <strong>Team boards that move with you.</strong><br />
  Real-time kanban, sprints, and file sharing for small teams.
</p>

<p align="center">
  <a href="https://orbitask.unity-workspace.com">Live app</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#production">Production</a> ·
  <a href="BRAND.md">Brand</a> ·
  <a href="deploy/README.md">Deploy</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5-black?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16.5" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0B1020" alt="React 19" />
  <img src="https://img.shields.io/badge/PostgreSQL-17-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 17" />
  <img src="https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 6" />
  <img src="https://img.shields.io/badge/Keycloak-OIDC-4D9C3F?style=flat-square&logo=keycloak&logoColor=white" alt="Keycloak OIDC" />
</p>

Orbitask is an operate-first workspace for small teams: boards that stay fast as they grow, a clear queue of what needs you, and real-time collaboration without the noise.

## Highlights

- **Boards that fit the work** — Kanban, Scrum, Scrumban, Agile/XP, Waterfall, and Hybrid presets with WIP caps, sprints, story points, dependencies, milestones, and configurable workflow steps — including done, issue, and error states.
- **Every view, one source of truth** — Board, Backlog, Table, Calendar, Timeline, Dashboard, and Map. Views are linkable, so a board can open exactly where the team needs it.
- **A calm daily queue** — Home surfaces what needs you first, My work groups every assigned card by due date, and notifications keep mentions and handoffs in one place.
- **Realtime without refreshes** — live board presence, card moves, comments, and workspace activity. An idle Home or My work page refreshes itself when something changes.
- **Files that stay private** — uploads and board covers live in S3-compatible storage, previews are processed with sharp, and every file is served through an authenticated route.
- **Built to operate** — Keycloak SSO, workspace roles, hashed single-use invites, audit logs, permission-checked exports, an offline PWA queue, and a separate realtime service.

Also included: bulk card actions, archived cards, private/workspace/public read-only boards, starred boards, JSON/CSV exports, full-text search, and a persisted notification center.

## Methodologies and views

Methodology is a board preset, not a lock. Every view stays available, so a team can move from Kanban to Scrum or Waterfall without migrating data.

| Methodology | What it emphasizes |
| --- | --- |
| Kanban | Continuous flow and WIP limits |
| Scrum | Backlog, sprints, story points, velocity, burndown |
| Scrumban | Sprints plus flow limits |
| Agile / XP | Stories, estimation, Definition of Done |
| Waterfall | Timeline, milestones, dependencies |
| Hybrid | Board flow plus milestones |

| View | What it shows |
| --- | --- |
| Board | Kanban columns, drag and drop, WIP limits, sprint filter |
| Backlog | Product backlog, sprint sections, start/complete sprint |
| Table | Inline list, priority, due date, points, sprint editing |
| Calendar | Cards by due date, drag to reschedule |
| Timeline | Start/due date bars, milestones, dependencies |
| Dashboard | Open work, burndown, velocity, workload, milestones, activity |
| Map | Cards with coordinates on OpenStreetMap |

Views are linkable: `/b/[boardId]?view=backlog`, `?view=table`, `?view=calendar`, `?view=timeline`, `?view=dashboard`, or `?view=map`.

## Stack

| Layer | Technology |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui, Radix, React Bits (Orb, GlideSelect), Lucide, dnd-kit, GSAP |
| Data | PostgreSQL 17, Prisma 6 |
| Storage | S3-compatible object storage (MinIO in local development) |
| Auth | Auth.js v5 + Keycloak (OIDC) |
| Realtime | Socket.IO service + Postgres `LISTEN/NOTIFY` |
| Email | Resend in production, log driver in local development |
| Validation | Zod |
| Tests | Vitest, Playwright |

## Quick start

**Requirements:** Node 22+, pnpm 10+, Docker.

```bash
# 1. Start Postgres (5435), MinIO (9000/9001), and Keycloak (8082)
docker compose up -d

# 2. Configure the environment
cp .env.example .env

# 3. Install and set up the database
pnpm install
pnpm prisma generate
pnpm db:push

# 4. Run the app, realtime service, and email worker
pnpm dev          # terminal 1
pnpm realtime     # terminal 2
pnpm worker       # terminal 3
```

Open [http://localhost:3000](http://localhost:3000). The local Keycloak realm includes six test accounts:

| Username | Password |
| --- | --- |
| `alice` | `alice` |
| `bob` | `bob` |
| `charlie` | `charlie` |
| `dave` | `dave` |
| `erin` | `erin` |
| `frank` | `frank` |

The first sign-in starts with an empty home. Create a workspace, then a board. Keycloak admin console: [http://localhost:8082](http://localhost:8082) (`admin` / `admin`).

<details>
<summary><strong>Local ports and service notes</strong></summary>

| Service | Port |
| --- | --- |
| Next.js | `3000` |
| Realtime (Socket.IO) | `3001` |
| Postgres | `5435` |
| MinIO S3 API | `9000` |
| MinIO console | `9001` |
| Keycloak | `8082` |

Ports are intentionally non-default so Orbitask can run alongside other local projects. The local MinIO container uses a legacy Bitnami image because the official MinIO images are no longer publicly pullable. For anything beyond local development, point the `S3_*` environment variables at a maintained MinIO or S3 deployment.

Keycloak user search uses server-only `KEYCLOAK_ADMIN_*` credentials. Uploads use the `S3_*` values; the compose MinIO matches `.env.example`.

</details>

## Scripts

```bash
pnpm dev          # Next.js dev server
pnpm build        # Production build
pnpm start        # Production server
pnpm lint         # ESLint
pnpm typecheck    # tsc --noEmit
pnpm db:push      # Sync Prisma schema (local development)
pnpm db:migrate   # Apply versioned migrations (production)
pnpm db:studio    # Prisma Studio
pnpm realtime     # Socket.IO realtime service
pnpm worker       # Email outbox worker (log driver locally, Resend in production)
pnpm test         # Vitest unit tests
pnpm test:e2e     # Playwright end-to-end tests
pnpm test:load    # Six-user realtime load test
pnpm brand:assets # Regenerate brand and OpenGraph assets
```

## Architecture

```text
src/
  app/                    App Router routes + API route handlers
    (app)/                Authenticated shell (top bar + sidebar)
      page.tsx            Home: focus, counts, workspaces
      my-work/            Assigned cards grouped by due date
      boards/             All boards
      w/[workspaceId]/    Workspace: boards, members, activity, settings
      b/[boardId]/        Board plus Backlog, Table, Calendar, Timeline, Dashboard, Map
    api/                  Auth, uploads, files, search, realtime ticket
    invite/[token]/       Branded invite page + dynamic OpenGraph image
  features/               Feature actions + components
    boards/ cards/ sprints/ workspaces/ realtime/
  components/             shadcn/ui + app shell + brand
  lib/                    Auth, Prisma, queries, invites, permissions, S3 storage
  auth.ts                 Auth.js configuration
services/realtime/        Socket.IO service (LISTEN/NOTIFY fan-out)
services/worker/          Email outbox worker with retries and backoff
prisma/schema.prisma      Database schema
docker/                   Postgres init + Keycloak realm import
```

<details>
<summary><strong>Data flow</strong></summary>

1. Server actions validate input with Zod, resolve the current user, and re-check workspace or board access on every call.
2. Mutations write to Postgres, then publish lightweight `pg_notify` events on `board_events` and `workspace_events`.
3. `services/realtime` fans board events out to board rooms and user rooms; workspace events go to every member's user room.
4. Clients subscribe with a short-lived signed ticket. Board pages use the board room for presence and refresh; the app shell uses the user room so Home and My work refresh while idle.
5. A user already in a board room receives only the board event; the workspace event is sent to their other tabs. This avoids a second full refresh on the open board.
6. Comments and card activity load on demand when a card opens, keeping the board payload small as histories grow.

</details>

<details>
<summary><strong>Authorization and safety</strong></summary>

- Membership lives at the **workspace** level; all workspace members can access its boards.
- Roles: `OWNER` (delete, transfer ownership, manage every member), `ADMIN` (invite, manage members, board settings), `MEMBER` (edit content).
- Keycloak invites: admins search the Keycloak directory and select a user. Existing Orbitask users join immediately; new users get a pending email-targeted invite and join on their next sign-in.
- Invite links: 32-byte random token, only a SHA-256 hash stored, 7-day expiry, single-use, revocable, and email-enforced when targeted.
- File access: uploads are validated by magic bytes, processed with sharp (EXIF stripped, SVG rejected), and served only through `/api/files/[id]` after a board membership check.
- Uploads are limited to 15 MB and stored in S3-compatible object storage; the bucket is never public. Covers are served through `/api/board-cover/[boardId]` with visibility checks.
- Notification emails are queued in Postgres, escaped before rendering, sent only to the recipient address from the user record, and retried with exponential backoff.
- Offline replay uses cookie auth, an origin check, a per-user rate limit, and unique client idempotency keys for new cards and comments.
- Place search is server-proxied through OpenStreetMap Nominatim with a 1 request/second policy, caching, per-user limits, and explicit submit rather than autocomplete.
- Board exports are permission-checked, audited, rate-limited to 10 per user per hour, and protected against CSV formula injection.
- Audit events are best-effort and never roll back the mutation that produced them.

</details>

## Production

The container image, Helm chart, Vault bootstrap script, and GitHub Actions pipeline are documented in [`deploy/README.md`](deploy/README.md). The GitOps values and Argo CD Application live in [`PorKeat/orbitask-gitops`](https://github.com/PorKeat/orbitask-gitops).

```text
push main  ->  GitHub Actions verify + build linux/amd64 SHA image + push GHCR
           ->  bump orbitask-gitops production image tag
           ->  Argo CD syncs orbitask-prod
```

The Helm chart runs the web, realtime, worker, PostgreSQL, migration hook, and Traefik ingress in the `orbitask` namespace. Secrets are created from Vault into `orbitask-secrets`; MinIO's private CA is mounted for S3 TLS. See `deploy/README.md` for the first-rollout checklist.

For 5–6 concurrent users, one app process and one realtime process are sufficient. The main scaling cost is board size, not socket count; comments and activity are intentionally lazy-loaded.

<details>
<summary><strong>Realtime configuration</strong></summary>

Realtime runs as a separate Node process. In Kubernetes it is exposed by the same Traefik ingress as the web app under `/realtime/socket.io`, so the browser uses the current origin and needs no separate DNS record:

```env
AUTH_URL="https://orbitask.unity-workspace.com"
REALTIME_PATH="/realtime/socket.io"
REALTIME_CORS_ORIGINS="https://orbitask.unity-workspace.com"
REALTIME_TICKET_SECRET="a-long-random-secret"
```

- For local development, set `NEXT_PUBLIC_REALTIME_URL="http://localhost:3001"` and leave `REALTIME_PATH` unset.
- Terminate TLS in front of the ingress so browsers use `wss://`.
- Set `REALTIME_CORS_ORIGINS` to the exact browser origin(s); it is comma-separated.
- Run `pnpm build`, `pnpm realtime`, and `pnpm worker` for multi-user use. Development mode is not a realistic performance test.
- Set `EMAIL_DRIVER=resend`, `RESEND_API_KEY`, and a verified `EMAIL_FROM` in production. Local development uses `EMAIL_DRIVER=log`.
- Configure SPF, DKIM, and DMARC before enabling production email.
- Presence is held in memory, so run one realtime instance unless you add a shared adapter.
- Bump `VERSION` in `public/sw.js` with every deploy that changes client chunks, so old caches are discarded.

</details>

## Testing

```bash
pnpm test          # Vitest
pnpm test:e2e      # Playwright
```

Playwright expects the Docker services, `pnpm dev`, and `pnpm realtime` to be running. Tests use the local Keycloak accounts and create uniquely named workspaces to stay idempotent.

<details>
<summary><strong>Six-user realtime load test</strong></summary>

```bash
pnpm build
pnpm start          # terminal 1
pnpm realtime       # terminal 2
pnpm test:load      # terminal 3
```

The script signs in all six local users, creates a 120-card board, opens the same card in six browsers, posts comments concurrently, and reports socket status, comment propagation time, single-writer latency, approximate CPU, and browser errors. It deletes its workspace when finished. Do not run it against a database you care about.

</details>

## Design direction

Orbitask is an operate-first app, not a marketing template.

- **Quiet glass chrome** — the top bar, sidebar, board header, dialogs, menus, and tooltips use a tinted glass surface. Work surfaces stay near-opaque so dense boards and tables remain readable.
- **One typeface** — Plus Jakarta Sans, 11 px floor for labels, 12 px card and panel radii, 34–56 px control heights.
- **Ambient, not animated** — one static edge-to-edge blue/violet/cyan mesh with a faint top sheen, whisper-light grain, and an edge vignette. No moving blobs or glow washes.
- **Motion is feedback** — hover, press, menu, and drag. GSAP drives the drag lift while dnd-kit handles the drop. `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast` are respected.

Project conventions and hard rules live in [`AGENTS.md`](AGENTS.md). Brand assets and colors live in [`BRAND.md`](BRAND.md), and the design language is captured in [`DESIGN.md`](DESIGN.md).

---

<p align="center">
  <sub>Built for focused teams. One calm place for plans, cards, checklists, and files.</sub>
</p>
