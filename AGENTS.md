<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Orbitask project rules

## Components & design

- Never hand-roll UI primitives. Use the existing shadcn/ui components in `src/components/ui` (Button, Dialog, AlertDialog, DropdownMenu, Popover, Tooltip, Command, Select, Calendar, Sheet, etc.).
- No native browser UI: no `alert`/`confirm`/`prompt`, no raw `<input type="date">`, no native `<select>`, no native drag-and-drop. Use Sonner, AlertDialog, Calendar + Popover, Select, dnd-kit.
- Icons come from `lucide-react`; never use emoji as structural icons.
- Use design tokens (`bg-background`, `text-muted-foreground`, `border-border`, …). No hardcoded hex values in components; board gradients live in `src/lib/covers.ts`.
- Use the shared page scaffolding instead of duplicating wrappers: `PageContainer`, `PageHeader`, `SectionHeader`, and `EmptyState` from `src/components`.
- Typography is Plus Jakarta Sans via `next/font` (`--font-plus-jakarta`).
- Respect `prefers-reduced-motion`; animate transform/opacity; keep micro-interactions fast (150–300 ms).
- Every clickable element has a pointer cursor, visible focus ring, and an accessible name. Every drag action has a keyboard alternative (dnd-kit keyboard sensor).

## App-screen design rules

Orbitask is an operate-first app. Follow the app-screen discipline:

- Neutral glass chrome: the top bar, sidebar, and board header use a quiet tinted glass surface. The brand hue and status colors go on content, labels, data, and the logo. The onboarding New workspace CTA may use the brand accent; local primary controls stay near-black/near-white. Active nav may use the brand hue on its icon only.
- Layered surfaces: work surfaces (kanban columns/cards, tables, forms, panels, empty states) are near-opaque frosted surfaces with a 1px border and 12px radii. Full liquid glass is reserved for auth, chrome, dialogs, popovers, dropdowns, tooltips, and floating overlays. Do not put backdrop blur on dense work surfaces or table rows.
- Ambient backgrounds: one static, edge-to-edge mesh of oversized blue/violet/cyan fields sits behind the app, with a faint top sheen, a whisper of grain, and a light edge vignette. Fields must extend past the viewport so no gradient circles or visible blobs appear. No animated ambient motion, glow washes, icon tiles, or rows of identical feature cards. All glass, surface, border, shadow, and ambient values come from semantic CSS tokens; no raw glass colors in components.
- Shadows: soft, tokenized shadows on floating surfaces; work surfaces use fine borders and inset highlights instead of elevation.
- One typeface (Plus Jakarta Sans). App h1s are 28–30px. Labels 12px, never uppercase tracked micro-labels. 11px floor for badges.
- One primary action per screen. Creation is contextual to the current page and workspace; do not add a duplicate global Create menu. Navigation recedes; active nav is a neutral fill or brightness change.
- Motion is feedback only (hover, press, menu, drag). No entrance or scroll animations in app screens. Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast`.
- Home answers what needs the user first: Focus, counts, then workspaces. My work is the full assigned-card queue grouped by due date.
- Card detail stays single-column and content-first: compact property chips, header actions, then description, checklists, and attachments. Never add empty activity/comment panels or a second column of duplicate controls.

## Security

- Every server action starts with `safeAction`, validates input with Zod, and resolves access through `requireUser`, `requireWorkspaceAccess`, or `requireBoardAccess`. Never trust IDs from the client.
- Invite tokens: generate with `createInviteToken`, store only `tokenHash`, check `isInviteUsable` before joining.
- Service-role/DB credentials stay server-side. No secrets in client bundles. Keycloak Admin API credentials are server-only and used only behind workspace-admin checks.
- Uploads: validate magic bytes (`file-type`), cap at 15 MB, allow only raster images/PDF, process with `sharp`, serve through authenticated `/api/files/[id]`. Never place user files in `public/`.
- Rate-limit invite creation (see `createWorkspaceInvite`).

## Architecture

- Feature folders under `src/features/<feature>/` with `actions.ts` and `components/`.
- Server-only helpers live in `src/lib` and import `server-only`; never import them into client components (type-only imports are fine).
- Use Prisma through `src/lib/db.ts`; query helpers live in `src/lib/queries.ts`.
- After board mutations call `notifyBoard(boardId, actorId)` so realtime clients refresh. Workspace membership, board CRUD, and workspace settings call `notifyWorkspace(workspaceId, actorId)`. Realtime events are hints, not payloads.
- Client state: local optimistic state for drag-and-drop; call `router.refresh()` after server actions to reconcile.

## Quality

- `pnpm typecheck`, `pnpm lint`, and `pnpm test` must pass before shipping.
- Keep Playwright flows in `e2e/` and unit tests next to the code (`*.test.ts`).
- Never commit `.env`, uploaded files, screenshots, or test artifacts.
