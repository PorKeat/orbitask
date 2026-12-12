# TaskFlow brand

## Name

**TaskFlow** — always capital **T** and **F**, no space.

Tagline: *Team boards that move with you.*

## Logo mark

The supplied vector: three stacked rounded cards with a white checkmark, blue → cyan → violet.

| File | Use |
|---|---|
| `public/brand/taskflow-mark.svg` | Top bar, login, invite page |
| `public/brand/taskflow-mark-square.svg` | Square/padded version for icons |
| `public/brand/taskflow-mark.png` | 1200 px wide transparent master |
| `public/brand/taskflow-mark-square.png` | 1024 px square transparent mark |
| `public/brand/taskflow-app-icon-512.png` | Dark rounded app icon |
| `src/app/apple-icon.png` | iOS home-screen icon |
| `public/brand/taskflow-og.png` | 1200 × 630 social preview |
| `src/app/icon.svg` | Browser favicon (square mark) |

Use the wide mark in the UI with the wordmark. Use the square version for favicons, app icons, and any square container.

## Wordmark

- Font: Plus Jakarta Sans, 700
- **Task** in the theme foreground color
- **Flow** in a gradient:
  - Light: `#0EA5C6 → #3355FF → #7C5CFF`
  - Dark: `#22D3EE → #5B7CFF → #A78BFA`
- Never apply the gradient to body copy.

## Colors

| Role | Value |
|---|---|
| Brand blue | `#3355FF` light · `#5B7CFF` dark |
| Cyan accent | `#22D3EE` |
| Violet accent | `#7C5CFF` |
| App icon background | `#050814` |
| Dark canvas | `#0A0B0E` |
| Light canvas | `#F6F7F9` |

## App icon

- Dark navy tile with the square mark centered
- Keep the mark within the inner 80% safe area
- Do not add text inside the app icon
- Regenerate assets with:

```bash
pnpm brand:assets
```

## Usage rules

- Keep clear space around the logo equal to the height of the mark.
- Do not stretch, rotate, recolor, or add shadows to the wordmark.
- Do not place the transparent mark on busy photography without a dark tile behind it.
- Do not use the checkmark alone as a UI icon for actions — it is the brand mark.
- No mascot: the stack-and-check mark is the only brand symbol.
