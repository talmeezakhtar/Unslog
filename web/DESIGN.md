---
name: Unslog — The Night Shift
description: Night-to-morning system for Unslog. The pipeline works overnight in Dubai; the interface moves from night ink to sunrise orange to morning paper, in 3D wherever 3D adds something.
colors:
  morning-ground: "oklch(0.982 0.007 80)"
  morning-surface: "oklch(0.997 0.003 80)"
  morning-ink: "oklch(0.21 0.03 265)"
  morning-ink-muted: "oklch(0.47 0.025 265)"
  night-ground: "oklch(0.165 0.03 265)"
  night-surface: "oklch(0.215 0.032 265)"
  night-ink: "oklch(0.95 0.012 80)"
  night-ink-muted: "oklch(0.74 0.025 265)"
  action: "oklch(0.68 0.19 45) / night oklch(0.74 0.17 52)"
  action-text: "oklch(0.53 0.17 40) / night oklch(0.8 0.15 58)"
  action-ink: "oklch(0.18 0.03 265)"
  attention: "oklch(0.5 0.14 255) / night oklch(0.78 0.11 245)"
  danger: "oklch(0.55 0.21 27) / night oklch(0.72 0.18 25)"
  good: "oklch(0.55 0.13 155) / night oklch(0.76 0.14 155)"
typography:
  display:
    fontFamily: "'Bricolage Grotesque Variable', system-ui, sans-serif"
    fontWeight: 700
    letterSpacing: "-0.015em"
  body:
    fontFamily: "'Instrument Sans Variable', system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.5
  mono:
    fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace"
    use: "scores, times, counts, salaries only"
rounded:
  sm: "7px"
  md: "10px"
  lg: "12px"
  pill: "999px"
spacing: [4, 8, 12, 16, 24, 32, 48, 80]
---

# Design System: Unslog — The Night Shift

## North star

Unslog's pipeline runs while Dubai sleeps and finishes at 08:00. The interface tells that story: **night** (deep ink) is when the work happens, **sunrise orange** is the moment results arrive, **morning** (warm paper) is when the user reviews them. Plan and phases: `docs/13-redesign-plan.md`.

## Themes

Two themes from one set of tokens (`src/styles/tokens.css`), switched by `data-theme` on `<html>`:

- **Morning**: warm paper ground, night-ink text.
- **Night**: deep blue-black ground, warm off-white text.

By default the theme follows the clock in Dubai (morning 07:00–18:59). The user can pin either one with the sun/moon toggle (`lib/theme.tsx`); `index.html` applies the same rule before first paint so there is no flash. Components never branch on theme; every token exists in both.

## Colour rules

- **One accent: signal orange.** `--action` fills (primary buttons, logo tile, score fill, active states). `--action-text` is the same hue tuned to pass 4.5:1 as text. `--action-ink` (dark ink) is the text on an orange fill. Orange means "act on this" or "this is live" and nothing else.
- **Night blue (`--attention`)** marks follow-ups due and duplicates, so it never competes with orange.
- **Danger / good** are status only, never interactive chrome.
- Violet, lavender and magenta are retired.
- Verified contrast (both themes): ink ≥ 16:1, muted ink ≥ 6.5:1, action-text ≥ 4.8:1, action-ink on action ≥ 6:1.

## Type

- **Bricolage Grotesque** for headings: characterful, slightly condensed at large sizes, carries the brand.
- **Instrument Sans** for everything you read.
- **JetBrains Mono** only for numbers people compare: scores, times, counts, salaries.
- All self-hosted via Fontsource; no font CDN.

## Surfaces and depth

- Solid surfaces. Frosted glass is retired from panels; blur appears only where something really sits over moving content: the sticky landing nav, the modal and its scrim.
- One shadow token (`--shadow`) per theme; panels use it, nothing stacks shadows.

## 3D

- **One WebGL canvas for the whole app** (`components/three/stage.tsx` + `Stage3D.tsx`). Every 3D spot is a drei `<View>` that paints into its own element's box. The canvas and three.js are only downloaded while a 3D view is mounted.
- 3D scenes read colours from the tokens at runtime and re-read them when the theme flips, so 3D always matches the page.
- Every 3D scene has a 2D fallback for reduced motion and no-WebGL; nothing important exists only in 3D. `PerformanceMonitor` drops resolution on slow GPUs.
- Art direction: clean low-poly shapes, soft light, a little bloom at night. No drawn third-party logos.

## Layout

- App: fixed 240px sidebar beside a fluid main column capped at 1240px (becomes a top bar under 720px). This is replaced by the Morning Room station dock in phase D1.
- Landing: sticky nav (sections, GitHub, theme toggle, Sign in, Start free) and one idea per screen.

## Motion

- Purposeful and short: 150–300ms UI transitions, scroll-driven 3D chapters, no blur transitions, no fade-in-on-scroll for every block.
- Everything honours `prefers-reduced-motion`.

## Do / Don't

- **Do** use `--action-text`, not `--action`, for orange text.
- **Do** add every new colour to both themes in `tokens.css`.
- **Do** render new 3D through `<View>` + `useStage()`, never a second `<Canvas>`.
- **Don't** reintroduce glass on panels, violet, or a second accent.
- **Don't** put data only in 3D; keep a keyboard and 2D path.
