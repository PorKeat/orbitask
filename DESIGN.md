# Orbitask design system

Mode: **Operate** — people come here to move work, not to be persuaded.

## Direction

**Neutral glass chrome, colourful work.** The shell is a quiet tinted glass: the top bar, sidebar, board header, dialogs, menus, and tooltips pick up the ambient background without turning content into soup. Work surfaces — boards, columns, cards, tables, forms, and panels — are near-opaque frosted surfaces with a fine border, so dense information stays sharp.

The brand blue/violet/magenta lives in the Orbitask mark, board covers, labels, status, and the Focus queue — never as a wash over every button or navigation item. Primary controls invert (near-white in dark, near-black in light); active navigation recedes to a neutral fill. Dark and light are designed independently.

The ambient layer is one static edge-to-edge mesh of oversized blue/violet/cyan fields with a faint top sheen, a whisper of grain, and an edge vignette. Fields extend past the viewport, so no gradient circles or blobs are visible. No animated ambient motion.

## Signature

**Focus → My work.** Home opens with real workload metrics, a 7-day due chart, and the cards assigned to you; My work is the full queue grouped by due date. This is the operating surface a generic dashboard does not have.

**One focused card editor.** Card detail is a single scrollable column with a compact property row (labels, assignees, due date), a clear title and description, then checklists and attachments. Actions live in the header; there is no empty activity panel or duplicated sidebar.

## Shell

- 240px sidebar, 56px top bar, one ground, 1px rules.
- Top bar, sidebar, and board header use `liquid-chrome`; floating menus, dialogs, sheets, popovers, dropdowns, and tooltips use `glass-overlay`. Work surfaces use `work-surface` or the kanban surface tokens, never full glass.
- Product mark + wordmark at the top bar; workspace scope in the sidebar and page headers.
- Active navigation: neutral fill, no accent colour.
- Content gutters: 16/24/32/40px and full-width app surfaces; readable text blocks stay constrained.
- Right rail on Home: This week workload + Recently viewed. Sticky on desktop, stacked on mobile; omitted in the first-run empty state.
- Board masthead is neutral with a small cover thumbnail and a 2px cover accent; the kanban canvas stays neutral. Columns and cards use 12px near-opaque surfaces with 1px borders and inset highlights.

## Glass layers

| Layer | Use | Treatment |
| --- | --- | --- |
| Chrome | Top bar, sidebar, board header | Tinted gradient, 24px blur, 1px border, inset highlight |
| Overlay | Dialogs, menus, popovers, tooltips, toasts | Near-opaque tint, 28px blur, soft tokenized shadow |
| Control | Segmented controls, icon tiles, auth accents | Light translucent fill, 18px blur |
| Work surface | Columns, cards, panels, tables, forms | 74–94% opaque fill, 1px border, inset highlight, no backdrop blur |

Fallbacks: no `backdrop-filter` and `prefers-reduced-transparency: reduce` swap to the solid `--chrome-solid`, `--overlay-solid`, or `--surface-control` tokens. `prefers-contrast: more` removes blur and strengthens borders.

## Tokens

| Role | Light | Dark |
| --- | --- | --- |
| Ground | `#F5F7FB` | `#090D16` |
| Surface | `#FFFFFF` | `#111A29` |
| Raised | `#EDF2FA` | `#121D2D` |
| Border | `#DDE5F1` | `#1E2C40` |
| Text | `#0F172A` | `#F3F7FE` |
| Muted text | `#5A6B82` | `#A2B2C7` |
| Primary | `#111C2E` | `#F3F7FE` |
| Primary label | `#F8FBFF` | `#090D16` |
| Destructive | `#C62F45` | `#EF6B84` |
| Positive | `#059669` | `#34D399` |
| Brand | `#2563EB` | `#60A5FA` |

All glass, surface, border, shadow, ambient, auth, map, and cover values come from semantic CSS tokens in `src/app/globals.css`. Components must not hardcode glass colors.

- One family: Plus Jakarta Sans.
- App h1: 28–30px / 600. Section title: 14–16px / 600. Body: 14px. Meta: 12px. Badge floor: 11px.
- Radii: 12px cards, panels, columns and modals; 8px controls. The onboarding New workspace CTA uses the brand accent; local actions stay neutral. Creation is contextual, with no global Create menu.
- Shadows belong only to floating surfaces — menus, dialogs, tooltips, toasts, and the drag overlay. Work surfaces use borders and inset highlights instead of elevation.
- Never use uppercase tracked micro-labels.

## States

- **Focus** shows assigned open cards with a status bar: red overdue, amber today, neutral otherwise. Missing due date is a dash.
- **My work** groups the same rows into Overdue / Today / Next 7 days / Later / No date.
- Empty Focus: the section is omitted. Empty My work: a real empty state with a link to boards.
- Boards always show the empty list drop zone; card counts come from the rendered cards.
- Reduced motion: all transitions/animations collapse to near-zero; the interface remains complete.

## Motion

Feedback only: hover/press/focus, menu and dialog entry, drag overlay. Dialogs, sheets, dropdowns, popovers, selects, and tooltips use 150–300ms ease-out enter/exit motion. Theme switching uses a 180–260ms view-transition crossfade with a CSS fallback. The lifted list/card preview is animated with GSAP; dnd-kit settles the drop. No page entrance animations, no scroll reveals, no parallax in app screens. The expressive motion budget belongs to the login page, which is a page, not the app. Respect `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast`.

## Checks

- 1440 / 768 / 390 widths.
- Light + dark, checked independently.
- No horizontal overflow.
- Every number is real data; no invented stats.
- Every action is reachable; no placeholder UI.
- Mobile: sidebar folds into a sheet; board lists scroll horizontally; card modal fits and scrolls vertically.
