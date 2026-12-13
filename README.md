<p align="center">
  <img src="public/brand/orbitask-app-icon-512.png" width="88" height="88" alt="Orbitask logo" />
</p>

<h1 align="center">Orbitask</h1>

<p align="center">
  A focused, real-time kanban workspace for small teams.
</p>

Built with Next.js 16, PostgreSQL, Keycloak SSO, Prisma, shadcn/ui, React Bits, dnd-kit, and Socket.IO.

![Stack](https://img.shields.io/badge/Next.js-16.5-black) ![React](https://img.shields.io/badge/React-19-61dafb) ![Postgres](https://img.shields.io/badge/PostgreSQL-17-336791) ![Keycloak](https://img.shields.io/badge/Keycloak-OIDC-4d9c3f)

## Features

- **Home dashboard** — real metrics, a 7-day workload view, personal focus queue, workspace board grids, and recently viewed
- **My work** — every card assigned to you, grouped by overdue, today, next 7 days, later, and no date
- **Workspaces** — roles (owner/admin/member), Keycloak user search, direct invites, copy-link invites, member management and settings
- **Methodology-aware boards** — Kanban flow columns with hard WIP caps, Scrum sprints/backlog, Scrumban rolling limits, Agile/XP acceptance criteria, Waterfall phase dependencies, and Hybrid milestone links; each preset sets its own columns, default view, available views, dashboard metrics, and gates
- **Views** — Board, Backlog, Table, Calendar, Timeline, Dashboard, and Map; each methodology exposes the views that make sense and opens on its default view
- **Scrum** — product backlog, sprint goals, sprint lifecycle, story points, capacity, velocity, burndown, and retrospectives
- **Agile extras** — WIP limits, Definition of Done, epics, dependencies, milestones, workload, and flow visibility
- **Boards** — gradient or uploaded covers, an optional cover-tinted board background, per-user stars, rename, archive/restore, delete, board switching
- **Favorites** — a dedicated page for starred boards across every workspace
- **Board visibility** — private, workspace, and public boards with read-only public links; private boards stay out of every list, search result, mention, and activity feed for members without access
- **Kanban** — drag & drop cards and full lists (mouse + keyboard + menu move actions), GSAP drag lift, inline card composer, filters, ⌘K search
- **Rich cards** — labels, assignments, priorities, due dates, recurrence, custom fields, checklists, attachments, full-bleed covers, completed/watch toggles, and a map location picker with Cambodia-first place search, a draggable pin, and Google Maps link parsing
- **Bulk actions** — select cards on a board to move, prioritize, label, or delete them in one pass
- **Collaboration** — live board updates, app-wide Home/My Work refresh, presence avatars, comments with @mentions, a persisted notification center, avatar activity trails, and per-card activity
- **Notifications** — in-app unread/read state stored in Postgres, server-side preferences, and email delivery through a retrying outbox worker
- **Card archive** — archive cards instead of deleting them, restore them later, or permanently delete from the archived-cards dialog
- **Export** — download a full board as JSON or a flat CSV; downloads are permission-checked, audited, and rate-limited
- **Audit log** — workspace Activity tab covering boards, cards, comments, invites, and member changes
- **Files** — drop, choose, or paste images/PDFs; sharp-powered WebP previews; private authenticated file routes; filename search
- **Object storage** — uploads and board covers are stored in S3-compatible storage (MinIO locally) and served through permission-checked routes
- **Offline mode** — installable PWA with cached reads plus an idempotent offline queue for card moves, new cards, and comments
- **Search** — boards, cards, comments, and files across every workspace you belong to
- **Security** — Keycloak SSO, database sessions, hashed single-use invite links, board visibility checks on every route, query, and server action, CSRF-checked offline sync, idempotency keys, and audited exports
- **UI** — blue-forward liquid-glass palette with a fluid ambient background, React Bits Orb auth background, GlideSelect dropdowns, compact metadata, recent boards, mention notifications, help/shortcut dialog, account menu with theme and workspace actions, light / dark / system themes, compact density, Plus Jakarta Sans

## Methodologies and views

Methodology is a board preset, not a lock. All views stay available, so a team can move from Kanban to Scrum or Waterfall without migrating data.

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

## Design direction

Built as an **operate-first app**, not a marketing template:

- Neutral chrome — color lives on boards, labels, status, and the brand mark, not on buttons or navigation.
- Surfaces are separated by tone and 1px rules; shadows only on floating menus, dialogs, and drag overlays.
- **Focus** and **My work** are the signature surfaces: real assigned cards, grouped by due date.
- One typeface (Plus Jakarta Sans), 11 px floor for labels, 8 px card radius, 34–56 px control heights.
- Motion is feedback only — hover, press, menu, drag. GSAP drives the drag lift while dnd-kit handles the drop; no entrance or scroll animation. `prefers-reduced-motion` is respected globally.
- Dark uses a near-black ground, not navy; light uses a warm off-white ground.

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

# 2. Configure environment
cp .env.example .env        # then edit if needed
# Keycloak user search uses KEYCLOAK_ADMIN_* server-only credentials.
# Fresh local Keycloak bootstrap admin: admin / admin
# Uploads use the S3_* values; the compose MinIO matches .env.example.

# 3. Install and set up the database
pnpm install
pnpm prisma generate
pnpm db:push

# 4. Run the web app, realtime service, and email worker (three terminals)
pnpm dev
pnpm realtime
pnpm worker
```

Open [http://localhost:3000](http://localhost:3000) and sign in with a local test account:

| Username | Password |
| --- | --- |
| `alice` | `alice` |
| `bob` | `bob` |
| `charlie` | `charlie` |
| `dave` | `dave` |
| `erin` | `erin` |
| `frank` | `frank` |

The six accounts exist so you can run the realtime load test with distinct users.

These accounts are defined in the local Keycloak realm import (`docker/keycloak/realm.json`). The first sign-in starts with an empty home. Create your first workspace, then a board. Keycloak admin console: <http://localhost:8082> (`admin` / `admin`).

### Service ports

| Service | Port |
| --- | --- |
| Next.js | `3000` |
| Realtime (Socket.IO) | `3001` |
| Postgres | `5435` |
| MinIO S3 API | `9000` |
| MinIO console | `9001` |
| Keycloak | `8082` |

Ports are intentionally non-default so Orbitask can run alongside other local projects.

The local MinIO container uses a legacy Bitnami image because the official MinIO
images are no longer publicly pullable. For anything beyond local development,
point the `S3_*` environment variables at a maintained MinIO or S3 deployment.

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
```

## Architecture

```
src/
  app/                    App Router routes + API route handlers
    (app)/                Authenticated shell (top bar + sidebar)
      page.tsx            Home dashboard: focus + workspaces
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

### Data flow

1. Server actions validate input with Zod, resolve the current user, and re-check workspace/board access on every call.
2. Mutations write to Postgres, then publish lightweight `pg_notify` events on `board_events` and `workspace_events`.
3. `services/realtime` fans board events out to board rooms and user rooms; workspace events go to every member's user room.
4. Clients subscribe using a short-lived signed ticket. Board pages use the board room for presence and refresh; the app shell uses the user room so Home and My Work refresh while idle. Board, list, card, comment, label, attachment, membership, archive, and workspace changes are published.
5. A user already in a board room receives only the board event; the workspace event is sent to their other tabs (Home, My Work). This avoids a second full refresh on the open board.
6. Comments and card activity are loaded on demand when a card is opened, keeping the board payload small as histories grow.

### Authorization model

- Membership lives at the **workspace** level; all workspace members can access its boards.
- Roles: `OWNER` (delete, transfer ownership, manage every member), `ADMIN` (invite, manage members, board settings), `MEMBER` (edit content).
- Keycloak invites: admins search the Keycloak directory and select a user. Existing Orbitask users join immediately; new users get a pending email-targeted invite and join on their next sign-in.
- Invite links: 32-byte random token, only a SHA-256 hash stored, 7-day expiry, single-use, revocable, and email-enforced when targeted.
- File access: uploads are validated by magic bytes, processed with `sharp` (EXIF stripped, SVG rejected), and served only through `/api/files/[id]` after a board membership check.
- Uploads are limited to 15 MB and stored in S3-compatible object storage; the bucket is never public. Covers are served through `/api/board-cover/[boardId]` with visibility checks.
- Notification emails are queued in Postgres, escaped before rendering, sent only to the recipient address from the user record, and retried with exponential backoff. Email secrets stay server-side.
- Offline replay uses cookie auth, an origin check, a per-user rate limit, and unique client idempotency keys for new cards and comments.
- Place search is server-proxied through OpenStreetMap Nominatim with a 1 request/second policy, caching, per-user limits, and explicit submit rather than autocomplete. For high-volume production, use a paid geocoder or a self-hosted Nominatim instance.
- Board exports are permission-checked, audited, rate-limited to 10 per user per hour, and protected against CSV formula injection.
- Audit events are best-effort and never roll back the mutation that produced them.

## Realtime deployment

Realtime runs as a separate Node process. In Kubernetes it is exposed by the
same Traefik ingress as the web app under `/realtime/socket.io`, so the browser
uses the current origin and needs no separate DNS record:

```env
AUTH_URL="https://orbitask.unity-workspace.com"
REALTIME_PATH="/realtime/socket.io"
REALTIME_CORS_ORIGINS="https://orbitask.unity-workspace.com"
REALTIME_TICKET_SECRET="a-long-random-secret"
```

- For local development, set `NEXT_PUBLIC_REALTIME_URL="http://localhost:3001"`
  and leave `REALTIME_PATH` unset. The client then uses the standalone realtime
  port and the default `/socket.io` path.
- Terminate TLS in front of the ingress so browsers use `wss://`.
- Set `REALTIME_CORS_ORIGINS` to the exact browser origin(s); it is comma-separated.
- Run `pnpm build`, `pnpm realtime`, and `pnpm worker` for multi-user use. Development mode compiles on demand and is not a realistic performance test.
- Set `EMAIL_DRIVER=resend`, `RESEND_API_KEY`, and a verified `EMAIL_FROM` in production. Local development uses `EMAIL_DRIVER=log`.
- Configure SPF, DKIM, and DMARC for the sending domain before enabling production email.
- Socket.IO prefers WebSocket and falls back to HTTP polling when WebSocket is blocked.
- Presence is held in memory, so run one realtime instance unless you add a shared adapter.
- The service worker caches recently visited pages for offline reads. Bump `VERSION` in `public/sw.js` with every deploy that changes client chunks, so old caches are discarded.

## Production deployment

The container image, Helm chart, Vault bootstrap script, and Woodpecker pipeline
are documented in [`deploy/README.md`](./deploy/README.md). The GitOps values
and Argo CD Applications live in the private
[`PorKeat/orbitask-gitops`](https://github.com/PorKeat/orbitask-gitops)
repository.

High-level flow:

```text
push main  -> Woodpecker verify + build SHA image + scan
           -> bump orbitask-gitops staging image tag
           -> Argo CD syncs orbitask-staging

push v*    -> Woodpecker verify + build release image + scan
           -> bump orbitask-gitops production image tag
           -> Argo CD syncs orbitask
```

The Helm chart runs the web, realtime, worker, PostgreSQL, migration hook, and
Traefik ingress in the `orbitask` and `orbitask-staging` namespaces. Secrets are
created from Vault into `orbitask-secrets`; MinIO's private CA is mounted for
S3 TLS. See `deploy/README.md` for the first-rollout checklist.

For 5–6 concurrent users, one app process and one realtime process are sufficient. The main scaling cost is board size, not socket count; comments and activity are intentionally lazy-loaded.

## Testing

```bash
pnpm test
pnpm test:e2e
```

Playwright expects the Docker services, `pnpm dev`, and `pnpm realtime` to be running. Tests use the local Keycloak `alice`/`bob` accounts and create uniquely named workspaces to stay idempotent.
### 6-user realtime load test

Run the production build, then the load test:

```bash
pnpm build
pnpm start          # terminal 1
pnpm realtime       # terminal 2
pnpm test:load      # terminal 3
```

The script signs in all six local users, creates a 120-card board, opens the same card in six browsers, posts comments concurrently, and reports:

- socket connection status
- time for all six comments to appear
- single-writer latency
- approximate app/realtime CPU
- browser and console errors

It deletes its workspace when finished. Do not run it against a database you care about.

## Development notes

- `next.config.ts` intentionally disables Cache Components; this is a fully authenticated, mutation-heavy app and every board read is request-scoped.
- Theme: dark-first with a smooth view-transition crossfade when switching light/dark. The account menu also offers **Use system theme** and **Compact density**, both persisted locally. The board cover is a compact header band and the kanban canvas stays neutral.
- Project conventions and hard rules live in [`AGENTS.md`](./AGENTS.md).
- Brand usage, asset map, and colors live in [`BRAND.md`](./BRAND.md). Rebuild brand assets with `pnpm brand:assets`.
