# Flow and functionality audit

Date: 2026-11-30. Scope: the web app after the "Night Shift" redesign (phases A–E), connected to the real Supabase project. Companion to the design audit in `web/.impeccable/audit/`.

**How it was checked.** Signed-out flows were driven in a browser against the dev server. Sign-in was confirmed by the owner in their own browser. Signed-in flows (Today, Pipeline, Settings and the 3D room's actions) were checked with the dev-only `?demo` sample before Supabase was connected; they have **not** yet been driven against the real database, because the test browser was never signed in (see "Not tested yet").

## The front door: landing first, for everyone

| Visitor | Goes to `/` | Sees | Calls to action |
| --- | --- | --- | --- |
| Signed out | Landing page | Night-shift story, demo, board, map, FAQ | **Sign in** and **Start free** → `/signin` |
| Signed in | Landing page (same story) | Their email in the nav | **Open your room** → `/today` |

The app itself lives at `/today` and the other station routes. The email sign-in link returns to `/`, so a fresh sign-in lands on the landing page with **Open your room** ready. The morning digest's "Open" links go to `/today` (job links still go to `/jobs/:id`).

## Flows

| # | Flow | Steps | Result |
| --- | --- | --- | --- |
| 1 | First visit | `/` → landing loads, 3D hero renders, scroll story, demo, board, map, FAQ | ✅ Tested |
| 2 | Sign up / sign in by email | Start free → `/signin` → email → "Check your inbox" → link → back to `/` signed in | ✅ Tested up to "Check your inbox"; link and session confirmed by the owner |
| 3 | Empty or bad email | Submit with no email | ✅ Blocked by the browser's required-field check; no request sent |
| 4 | Google sign-in | Continue with Google → Google consent → back | ⚠️ Not tested: Google OAuth is limited to approved testers (Google "Testing" mode) |
| 5 | Signed-out deep link | Open `/today` or `/jobs/123` signed out → sign in → back to that page | ✅ Sign-in page shown at that address; ✅ return address remembered and used once (rules tested in the browser); ❓ full round trip not driven with a real email link |
| 6 | Signed-in landing | `/` while signed in → **Open your room** | ✅ Code path built and type-checked; ❓ not driven with a real session |
| 7 | First sign-in onboarding | Open your room with no profile → 4 steps (you, targets, skills, CV) → sunrise → room | ✅ Tested with dev preview (steps, validation, sunrise); ❓ save against real DB not driven |
| 8 | Daily review in the room | Today desk: open a job, drag right to save, left to dismiss | ✅ Tested on sample data; ❓ not against real DB |
| 9 | Pipeline | Drag a card between lanes (3D) or use the stage menu (panel) | ✅ Tested on sample data (owner moved a card); ❓ not against real DB |
| 10 | Room and panel stay in step | Action in the room → page list refreshes, and the other way round | ✅ Tested on sample data |
| 11 | Navigate stations | Dock, or click a station in the room | ✅ Tested, all six stations |
| 12 | Focus mode | Dock button hides the room; choice remembered | ✅ Tested |
| 13 | Night / Morning | Follows Dubai time; toggle pins it | ✅ Tested both |
| 14 | Phones | Flat panel, icon dock, flat board with Move buttons | ✅ Tested at 375px, no sideways scroll |
| 15 | Sign out | Sign-out button → back to the landing page | ✅ Fixed in this pass (before: stayed on a sign-in screen at the old address); ❓ not driven with a real session |
| 16 | Keyboard only | Skip link first; dock, panel, demo (S/X), board (Move buttons appear on focus) | ✅ Tested on the landing; app shell by code |
| 17 | Reduced motion / no WebGL | No 3D is downloaded; flat versions of every section | ✅ By code path; not forced in a browser |

## Fixed in this pass

1. **Landing first, even when signed in.** `/` is the landing page for everyone; the app moved to `/today`; signed-in visitors get **Open your room** in the nav, hero and final section.
2. **Sign-out lands on the landing page**, not on a sign-in form at the old page's address.
3. **Digest emails and Telegram** link to `/today` instead of the root.
4. **Accessibility:** skip-to-content links (landing and app), names on the icon-only dock links (including the follow-up count), the shared 3D canvas hidden from screen readers (every scene has an HTML equivalent), and the board's keyboard version shows itself on focus.
5. **Deep links survive sign-in.** Opening a page signed out (e.g. a job from the digest) remembers it; after the email link or Google brings you back signed in, you go straight to that page instead of the landing. Stored in this browser only (no Supabase redirect-URL changes needed), used once, ignored after 2 hours, and only ever an address on this site. A link opened on another device lands on the landing page.
6. **Docs:** the route table in `docs/07-frontend.md` now shows `/`, `/signin` and `/today`.

## Open issues, ranked

| Priority | Issue | Why it matters | Suggested fix |
| --- | --- | --- | --- |
| High | Signed-in flows not yet driven against the real database (6–10, 15) | Desk save/dismiss, board moves, onboarding save and Settings all write through RLS; a policy or column mismatch would only show there | Sign in on a test browser and run flows 6–10 and 15 against the real project |
| Medium | 3D JavaScript is heavy: 1.6 MB parsed (≈475 KB gzipped) on the landing, mostly three.js + React Three Fiber; phones download it too | Slower first interaction on mid-range Android over mobile data | Skip the hero scene under 780px (phones already get flat board/room), or rewrite the scenes in plain three.js to tree-shake it |
| Low | Google sign-in limited to approved testers | Most visitors can only use email | Publish the Google OAuth app (Google verification for the Gmail read scope) |
| Low | Share image URL is relative (`/og.png`) | Some apps (WhatsApp, LinkedIn) need an absolute URL | Switch to the full URL once the production domain is set |
| Low | `web/.impeccable/design.json` still describes the old system | Design tooling reads stale tokens | Regenerate it from DESIGN.md |

## Performance (production build, `vite preview`)

| Width | Transfer | JS (gzip / parsed) | First paint / largest paint | Layout shift | Blocking time |
| --- | --- | --- | --- | --- | --- |
| 1440 | 604 KB | 475 KB / 1.6 MB | 0.42 s / 0.42 s | 0.000 | 0 ms |
| 390 | 601 KB | 473 KB / 1.6 MB | 0.40 s / 0.40 s | 0.000 | 0 ms |

Paint times are relative (headless Chrome, CPU rendering). The hero text paints before any 3D loads; the 3D streams in after.

## Scores (design audit dimensions, 0–4)

| Dimension | Start | Now | Note |
| --- | --- | --- | --- |
| Accessibility | 2 | 3 | Skip links, labelled controls, keyboard paths for every 3D action; contrast ≥ 4.5:1 in both themes |
| Performance | 2 | 3 | Fast first paint, zero layout shift; 3D bundle still heavy |
| Theming | 2 | 3 | One token system, Night/Morning, scoped themes; some hard-coded colours inside 3D scenes |
| Responsive | 2 | 3 | Phones get flat versions; tested at 375 and 1440 |
| Integrity | 2 | 3 | One coherent system and current DESIGN.md; design.json sidecar stale |
| Interactivity & motion | 2 | 4 | 3D landing story, room, real-data stations, physics-feel drags |
| **Total** | **12/24** | **19/24** | |
