# Unslog redesign plan: "The Night Shift"

Status: proposal, nothing built. Replaces the "Frosted Pane" look entirely.

## Why the current site doesn't work

- **No direction.** The hero is a headline and a button in a pale lavender field. Nothing says what happens next, why to scroll, or where you are on the page. No nav, no progress, no cue.
- **No anchor.** Three tiny floating cards are the only visual. The 3D section is grey slabs with no labels; the tilt preview is a generic dashboard picture.
- **Generic look.** Violet plus magenta glow plus glass is the 2025 "AI SaaS" default. Geist is one of the most overused faces. Nothing about it says UAE, mornings or job hunting.
- **No proof and no ending.** No live demo, no "it's free and you stay in control" moment, no FAQ, weak close.

## The concept

Unslog's pipeline really runs overnight and finishes at 08:00 Dubai time. That is the story, and it gives every scroll a reason:

**The page starts at 03:00 over a sleeping Dubai and ends at 08:00 sunrise on your Today page.**

- The colour is the story: deep night ink at the top, warming through dawn to a bright paper morning at the bottom. You scroll to make the sun come up.
- A clock in the corner ticks 03:00 → 08:00 as you scroll: progress, direction and the product promise in one element.
- The accent becomes **signal orange** (from the original Unslog brand sheet), the colour of sunrise. Violet is retired.

## New visual system

| Part | Now | New |
|---|---|---|
| Ground | pale lavender glow | night ink `#0b1020` → dawn → warm paper `#faf7f2` (two themes: Night = dark, Morning = light) |
| Accent | violet `#5b4fe8` + magenta | signal orange (sunrise) + one cool "night" blue for links/data |
| Display type | Geist | a characterful free display face from Fontshare (Clash Display or Cabinet Grotesk) |
| Body type | Geist | Switzer or General Sans (Fontshare, free) |
| Numbers | IBM Plex Mono | JetBrains Mono (free) for scores, times, counts |
| Surfaces | frosted glass everywhere | solid cards; glass only over 3D scenes |
| Motion | blur fades | scroll-driven chapters, physics, drag; Motion for UI micro-interactions |

DESIGN.md and PRODUCT.md get rewritten (PRODUCT.md is also stale: it still says single user and "jet red").

## Landing page (Persuade): every screen has one job and a way forward

Persistent: sticky nav (How it works · Live demo · FAQ · GitHub · Sign in · **Start free**), a chapter rail on the right (clickable dots with labels), the 03:00→08:00 clock, smooth scroll (Lenis).

1. **Hero, 03:00.** Full-screen 3D: a low-poly Dubai skyline at night, windows lit, job postings drifting down like falling lights into a glowing inbox. Headline: "While Dubai sleeps, Unslog finds your next job." One CTA + "Watch the night shift ↓". *Interactive:* postings drift toward the cursor; click one and it flips to show a sample job.
2. **The night shift, 03:00→07:30 (pinned scroll chapters).** One continuous 3D scene, five chapters, each with a short caption and the clock advancing:
   - Collect: postings pour in through portals labelled LinkedIn, Indeed, Bayt, Jooble, career pages (text labels, no drawn logos).
   - Dedupe: duplicates snap together into one card.
   - Filter: "residents only" and wrong-city cards bounce off a visa gate.
   - Score: survivors fly through a ring and come out with a 3D score dial.
   - Draft: a note folds out of each top card.
3. **08:00, your morning (live demo).** Sunrise lands on the real Today UI in HTML with sample jobs. *The visitor triages it:* flick a job away (flick physics from hoops-site) or drag it into a 3D "Saved" tray (drag-into-3D from crumb-club). "Clear your morning in 20 seconds."
4. **Your pipeline, in 3D.** A draggable board: Saved → Applied → Interview → Offer, with physics. Dropping on Offer sets off a small celebration.
5. **The UAE market.** Interactive 3D map: Dubai, Abu Dhabi, Sharjah as extruded columns sized by sample job counts; hover a city for its top skills.
6. **You stay in control.** The honest part: free, nothing is sent without you, your data stays in your own database, open source. No invented testimonials or numbers.
7. **FAQ** (AI keys, visa filtering, cost, privacy) and a **final CTA in full morning light**. Footer.

## Sign-in and onboarding

- Sign-in: the night skyline scene behind one clean card (email and Google). Replaces the pasted 21st.dev component.
- Onboarding: setting up your profile "raises the sun". Each completed step (skills, cities, visa, sources) brightens the scene, so finishing feels like the morning arriving.

## The app after sign-in: "The Morning Room", a fully 3D workspace

After sign-in you don't land on a flat dashboard. You walk into **one persistent 3D room overlooking Dubai at 8am**. Every page is a station in that room. Navigating flies the camera from station to station (the way space-portfolio flies between bodies). The room's light follows the real time in Dubai: night when you open it late, sunrise in the morning.

Real data stays crisp and readable: lists, text and forms render as sharp HTML panels pinned into the 3D space (drei `Html`), not as blurry textures. Everything you can click in 3D also works by keyboard.

| Station (page) | What you see and do in 3D |
|---|---|
| **Today: the desk** | Tonight's jobs lie on the desk as a fanned stack of 3D cards with spinning score dials. Flick a card off the desk to dismiss, drag it into the "Saved" tray to save, click to lift it up and read it (flick physics from hoops-site, drag-into-tray from crumb-club). Keyboard: J/K to move, S to save, X to dismiss. A small window shows last night's run replaying. |
| **Jobs: the wall** | Every job pinned to a wall you can scroll, zoom and filter; filters re-sort the cards physically (they fly into new positions). |
| **Job detail** | The card lifts toward you and flips: front = title, score dial, "why it fits"; back = description, drafts, contacts. |
| **Pipeline: the board** | A physical board with lanes Saved → Applied → Follow-up → Interview → Offer → Closed. Drag cards between lanes with physics; follow-ups due glow; reaching Offer sets off a celebration. |
| **Outreach: the outbox** | Drafts are letters on a tray; open one to edit, mark it sent and it drops into the outbox; sent ones stack with dates. |
| **Insights: the map table** | A 3D UAE map on a table: cities as columns sized by job count; orbit it, hover a city for top skills and salary bands; charts as extruded bars beside it. |
| **Settings: the control panel** | Dials and switches for cities, visa and sources; a mini stack of sample cards re-filters live as you change them. |
| **Everywhere** | Station switcher dock (replaces the sidebar), ⌘K command palette, Night/Morning following Dubai time, sound off by default. |

**Accessible mode:** one toggle (and the automatic fallback for reduced motion, no WebGL or weak phones) shows the same pages as fast flat 2D. Same data, same actions. Nothing exists only in 3D.

## Tech (all free)

- **3D:** React Three Fiber + drei (`View` to share ONE WebGL canvas across all 3D spots on a page, `Text`, `Html`, `PerformanceMonitor`), `@react-three/rapier` physics, `@react-three/postprocessing` bloom for the night lights.
- **Scroll:** GSAP + ScrollTrigger (free since 2025) and Lenis smooth scroll.
- **UI motion:** Motion (already installed).
- **Models:** built in code from primitives (skyline, cards, dials) plus CC0 models (Kenney, Poly Pizza) if needed; Blender for anything custom. No paid assets.
- **Fonts:** Fontshare + JetBrains Mono, self-hosted.
- **Components:** shadcn command palette; Dice UI kanban (MIT) as the 2D/keyboard fallback for the board.

### Reused from your other projects

| From | Reuse for |
|---|---|
| hoops-site | flick physics (rapier), toon shading, camera rig: the triage flick and the pipeline board |
| crumb-club | drag an object into a 3D target, clay materials: dragging jobs into the Saved tray |
| space-portfolio | bloom + vignette post-processing, `PerformanceMonitor`, HUD written straight to the DOM: night lights, the clock |
| book-press | stacked-object layout: the job stack in onboarding and Settings preview |

## Guardrails (so it stays fast and accessible)

- One shared WebGL canvas per page; scenes lazy-loaded per route; the app shell never waits on 3D.
- `PerformanceMonitor` lowers quality on weak GPUs; DPR capped at 1.5.
- Phones get lighter scenes; reduced motion and no-WebGL get still images plus the full 2D UI. Nothing important exists only in 3D.
- Every 3D control has a keyboard/2D equivalent (the stage menu stays).
- Budgets: landing main JS under 250 KB gz, 3D chunks streamed after first paint, LCP under 2.5 s on 4G.
- Real-device check on a mid-range Android before each phase ships.

## Phases

| Phase | What | Rough size |
|---|---|---|
| A. Foundations | New tokens, fonts, orange, Night/Morning themes, DESIGN.md + PRODUCT.md rewrite, nav, fixed sidebar, route code-splitting, shared-canvas setup | 1–2 days |
| B. Landing | Hero, night-shift chapters, live triage demo, 3D board, UAE map, trust, FAQ, footer, OG tags | 4–6 days |
| C. Sign-in + onboarding | Night sign-in, "raise the sun" onboarding | 1–2 days |
| D1. The Morning Room shell | Persistent room scene, camera flights between stations, HTML panels in 3D, station dock, Dubai-time lighting, accessible 2D mode | 3–4 days |
| D2. Stations | Desk (Today triage), Wall (Jobs), card flip (Job detail), Board (Pipeline), Outbox (Outreach), Map table (Insights), Control panel (Settings) | 7–10 days |
| E. Polish | Performance budgets, accessibility, real-device testing, audit re-run | 1–2 days |

## Decisions needed

1. Approve "The Night Shift" concept (or pick another direction).
2. Default theme: Night (dark) or Morning (light).
3. A mascot? (e.g. "Sol", a small sun that rises as you finish tasks.) Default: no mascot, the sun is the scene itself.
4. Art style for the room: soft clay (like crumb-club), clean low-poly with bloom (like space-portfolio), or toon (like hoops-site). Default: clean low-poly with soft bloom.
