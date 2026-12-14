# Orbitask brand

## Name

**Orbitask** — one word, capital **O**, no space.

Tagline: *Team boards that move with you.*

## Logo mark

A ringed planet with a white orbital swoosh and a four-point sparkle. The mark runs from electric blue through violet to magenta.

| File | Use |
|---|---|
| `public/brand/orbitask-logo-light.png` | Full logo on light surfaces |
| `public/brand/orbitask-logo-dark.png` | Full logo on dark surfaces |
| `public/brand/orbitask-mark.svg` | Compact mark, top bar, invite page |
| `public/brand/orbitask-mark-square.svg` | Square/padded version for icons |
| `public/brand/orbitask-mark.png` | 1200 px wide transparent master |
| `public/brand/orbitask-mark-square.png` | 1024 px square transparent mark |
| `public/brand/orbitask-app-icon-512.png` | Dark rounded app icon |
| `src/app/apple-icon.png` | iOS home-screen icon |
| `public/brand/orbitask-og.png` | 1200 × 630 social preview, generated from `scripts/generate-og.tsx` |
| `src/app/icon.svg` | Browser favicon (square mark) |

Use the mark beside the wordmark in the UI. Use the square version for favicons, app icons, and square containers.

## Wordmark

- Font: Plus Jakarta Sans, 700
- **Orbitask** in `#0B1020` on light surfaces and `#F7F4FF` on dark surfaces
- A violet four-point sparkle sits above the **i**
- Use the supplied light/dark logo PNGs directly instead of recoloring the wordmark by hand
- Never apply a gradient to body copy

## Colors

| Role | Value |
|---|---|
| Orbit blue | `#3355FF` light · `#5B7CFF` dark |
| Orbit lavender | `#DDD6FE` |
| Orbit violet | `#7C3AED` light · `#A78BFA` dark |
| Electric cyan | `#22A6FF` |
| Deep violet | `#7C3AED` |
| Magenta | `#D946EF` |
| App icon background | `#0A0B0E` |
| Dark canvas | `#090D16` |
| Light canvas | `#F5F7FB` |

## OpenGraph

- 1200 × 630, dark canvas, new horizontal logo lockup, tagline, and a compact
  three-column board preview.
- Text is set in Plus Jakarta Sans (500/700). The font subsets live in
  `scripts/fonts/` under the SIL Open Font License.
- The renderer reads the supplied `orbitask-logo-dark.png`; do not recolor the
  wordmark or replace it with live text.
- Regenerate with `pnpm brand:assets`.

## App icon

- Dark cosmic tile with the planet mark centered
- Keep the mark within the inner 80% safe area
- Do not add text inside the app icon
- Regenerate assets with:

```bash
pnpm brand:assets
```

## Usage rules

- Keep clear space around the logo equal to the height of the planet.
- Do not stretch, rotate, recolor, or add shadows to the wordmark.
- Do not place the transparent mark on busy photography without a dark tile behind it.
- The sparkle is part of the mark; do not use it alone as an action icon.
- No mascot: the ringed planet and sparkle are the only brand symbols.
