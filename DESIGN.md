# LaunchPad Design System

A premium, playful, age-appropriate design system for young entrepreneurs (roughly ages 8–14). Built on Tailwind CSS v3.4 with tokens defined in [`tailwind.config.js`](tailwind.config.js) and base styles in [`src/index.css`](src/index.css).

> This document reflects what the app actually ships. Prefer semantic Tailwind tokens (`bg-coral-dark`, `text-sky-deep`, `border-sky-soft`) over raw hex — the palette lives in the theme, not in the JSX.

## 1. Voice & atmosphere

Warm, encouraging, and concrete — a friendly coach, never babyish and never corporate. Sentence-case headings, direct error copy (no "Oops!"), and honest, slightly-messy sample numbers. Emoji and celebratory moments are welcome because they fit the audience; AI clichés ("Elevate", "Seamless", "Unleash", "Next-Gen") are not.

### Brand identity

LaunchPad stands on its own as a product brand. The lift mark combines an L-shaped platform with a rising idea: the grounded white stroke represents a plan, the sky path shows forward motion, and the coral point is the business idea gaining momentum. It intentionally avoids the literal rocket symbol common to products named “Launch.”

- Use [`BrandLogo`](src/components/ui/brand-logo.tsx) in product UI so the wordmark uses the self-hosted Fredoka face and can switch to its dark-surface treatment.
- Standalone exports live in [`public/brand`](public/brand): `launchpad-logo.svg` for the full lockup and `launchpad-mark.svg` for compact applications.
- Keep clear space around the mark equal to roughly one-quarter of its width. Do not recolor, rotate, outline, or add partner marks to the primary lockup.

## 2. Color

Six-color core system. One accent (coral) carries primary action; sky is the decorative highlight; navy anchors dark contrast blocks.

| Token | Hex | Role |
| --- | --- | --- |
| `ink` | `#2B2B2B` | Headings, nav, primary text |
| `navy` | `#2F3045` | Dark blocks/sections, celebration + dashboard bands |
| `coral` | `#F46C3E` | Primary accent, borders, bold-large text |
| `coral-dark` | `#E4551F` | Interactive fills, hover, AA text-links |
| `coral-deeper` | `#C6440F` | Pressed / small-text pills on white |
| `sky` | `#5AC8DB` | Highlights, decorative shapes |
| `sky-deep` | `#17758A` | Sky used as text/icon on light (AA) |
| `aqua` | `#E4F5F6` | Soft section backgrounds |
| `muted` | `#5B6472` | Secondary text |
| `muted-line` | `#E3EBEC` | Hairline borders |
| `success` | `#1F9D6B` | Profit / positive |
| `danger` | `#D84A40` | Loss / destructive |

**Contrast:** white text sits on `coral-dark`/`coral-deeper`/`navy`, not on raw `coral` or `sky`. `sky-deep` is the readable sky for text/icons on white. Page backgrounds use a single aqua wash: white → `#f4fbfc` → `#e4f5f6` with faint coral/sky corner light.

## 3. Typography

- **Display / headings:** Fredoka (rounded, friendly) — self-hosted via `@fontsource-variable/fredoka`. Applied to `h1–h3` and `.font-display`.
- **Body / UI / numbers:** Plus Jakarta Sans — self-hosted via `@fontsource-variable/plus-jakarta-sans`.
- Money and quantities use `tabular-nums`. Headlines use `text-wrap: balance`; body uses `text-wrap: pretty`.

## 4. Surfaces, radius, shadow

- Generous radii: cards `rounded-3xl`/`rounded-4xl`, controls `rounded-xl`/`rounded-2xl`, pills `rounded-full`.
- Shadows are **navy-tinted, never pure black** (`shadow-soft`, `shadow-card`, `shadow-lift`, plus colored `shadow-coral`/`shadow-sky`).
- Cards: white on aqua, `border-2 border-sky-soft`. Empty states use dashed sky borders.

## 5. Motion (balanced delight)

- Springy hovers (`active:scale-[0.98]`, 200–300ms), staggered entrances (`animate-rise`), a celebratory `animate-pop` + `animate-sparkle` on the Results rating, and gentle `animate-float` on decorative blobs.
- Animate only `transform`/`opacity`. Everything perpetual is gated behind `motion-safe:` and a global `prefers-reduced-motion` guard in `index.css`.

## 6. Components

- **Buttons:** primary = `coral-dark` fill + white text + `shadow-coral`; secondary/back = white + `border-muted-line` + ink; ghost = `aqua`; destructive = `danger`. The animated `ChronicleButton` is the primary CTA across flows.
- **Tabs (Tracker):** active = `coral-dark` fill; inactive = white + `sky-soft` border + muted text. `role="tablist"`/`role="tab"` + `aria-selected`.
- **Inputs:** aqua-tinted fields, `sky-soft` borders, coral focus ring.
- **Progress steps:** done = `sky-deep`, active = `coral-dark` (scaled), upcoming = `aqua`.

## 7. Accessibility

Skip-to-content link, visible coral focus rings, `44px` minimum touch targets, semantic landmarks, `aria-*` on icon-only controls and dialogs (Escape-to-close + focus return), and a custom 404. The print business-plan stylesheet (`no-print` / print-only) is preserved.
