# Orbitask design system

Mode: **Operate** — people come here to move work, not to be persuaded.

## Direction

**Neutral chrome, colourful work.** The shell is near-black in dark mode and warm off-white in light mode. The brand blue/cyan/violet lives in the Orbitask mark, board covers, labels, status, and the Focus queue — never as a wash over buttons or navigation.

This adapts the `true-black-flat` app style: elevation comes from a lightness step, not a border *and* a shadow; the primary control is an inversion (near-white in dark, near-black in light); active navigation recedes to a neutral fill.

## Signature

**Focus → My work.** Home opens with real workload metrics, a 7-day due chart, and the cards assigned to you; My work is the full queue grouped by due date. This is the operating surface a generic dashboard does not have.

**One focused card editor.** Card detail is a single scrollable column with a compact property row (labels, assignees, due date), a clear title and description, then checklists and attachments. Actions live in the header; there is no empty activity panel or duplicated sidebar.

## Shell

- 240px sidebar, 56px top bar, one ground, 1px rules.
- Product mark + wordmark at the top bar; workspace scope in the sidebar and page headers.
- Active navigation: neutral fill, no accent colour.
- Content gutters: 16/24/32/40px and full-width app surfaces; readable text blocks stay constrained.
- Right rail on Home: This week workload + Recently viewed. Sticky on desktop, stacked on mobile; omitted in the first-run empty state.
- Board masthead is neutral with a small cover thumbnail and a 2px cover accent; the kanban canvas stays neutral. Columns and cards use 12px surfaces.

## Tokens

| Role | Light | Dark |
| --- | --- | --- |
| Ground | `#F7F7F5` | `#08090A` |
| Surface | `#FFFFFF` | `#111214` |
| Raised | `#EFEFEB` | `#1A1C1F` |
| Border | `#E5E4DF` | `#232529` |
| Text | `#121315` | `#F4F4F2` |
| Muted text | `#5D6066` | `#B4B6BB` |
| Primary | `#141517` | `#F4F4F2` |
| Primary label | `#FBFBF8` | `#0A0B0C` |
| Destructive | `#C4242A` | `#E5566F` |
| Positive | `#247B50` | `#3FC07A` |
| Brand | `#2840FF` | `#4F6BFF` |

- One family: Plus Jakarta Sans.
- App h1: 26–28px / 600. Section title: 14–16px / 600. Body: 14px. Meta: 12px. Badge floor: 11px.
- Radii: 12px cards, panels, columns and modals; 8px controls. The onboarding New workspace CTA uses the brand accent; local actions stay neutral. Creation is contextual, with no global Create menu.
- Shadows belong only to menus, dialogs, tooltips and the drag overlay.
- Never use uppercase tracked micro-labels.

## States

- **Focus** shows assigned open cards with a status bar: red overdue, amber today, neutral otherwise. Missing due date is a dash.
- **My work** groups the same rows into Overdue / Today / Next 7 days / Later / No date.
- Empty Focus: the section is omitted. Empty My work: a real empty state with a link to boards.
- Boards always show the empty list drop zone; card counts come from the rendered cards.
- Reduced motion: all transitions/animations collapse to near-zero; the interface remains complete.

## Motion

Feedback only: hover/press/focus, menu and dialog entry, drag overlay. Dialogs, sheets, dropdowns, popovers, selects, and tooltips use 150–300ms ease-out enter/exit motion. Theme switching uses a 180–260ms view-transition crossfade with a CSS fallback. The lifted list/card preview is animated with GSAP; dnd-kit settles the drop. No page entrance animations, no scroll reveals, no parallax in app screens. This follows the app-screen rule in the source study; the expressive motion budget belongs to the login page, which is a page, not the app.

## Checks

- 1440 / 768 / 390 widths.
- Light + dark, checked independently.
- No horizontal overflow.
- Every number is real data; no invented stats.
- Every action is reachable; no placeholder UI.
- Mobile: sidebar folds into a sheet; board lists scroll horizontally; card modal fits and scrolls vertically.
