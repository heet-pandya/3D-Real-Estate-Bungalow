# 3D Bungalow Site Implementation Plan

**Goal:** a scroll-driven, interactive 3D sales site for a sample bungalow.
**Architecture:** `src/data/plans.js` holds four plans in feet. `src/core` derives walls, openings and
Vaastu results from them (pure, tested). `src/three` turns those into geometry; `src/ui` drives the page.
**Tech stack:** Vite, Three.js, N8AO, Vitest.
**Spec:** `docs/superpowers/specs/2026-12-24-bungalow-3d-design.md`

## Global constraints
- 1 world unit = 1 foot. Plan x runs left to right seen from the road, y runs front to back.
- No invented prices, reviews, registration numbers or contacts.
- Honour reduced motion; keep the page usable if WebGL is unavailable.

## Review focus
1. Rapid facing switches must end on the last one chosen.
2. No WebGL: plans, Vaastu list and form still work.
3. Resizing or rotating a phone mid-story keeps the house in frame.
4. Submitting an enquiry with no contact configured must say so.
5. Reloading part-way down the page must show the right scene.

## Tasks
- [ ] 1. Plans and geometry: `plans.js`, `core/plan.js`. Tests: rooms tile 40 x 50 with no overlap; every room reachable from the entrance; 4 bedrooms; stairs align between floors; doors fit their walls.
- [ ] 2. Vaastu: `core/vaastu.js`. Tests: compass mapping per facing; kitchen SE, pooja NE, master SW everywhere; compromises reported.
- [ ] 3. Materials, house, furniture, site, sky.
- [ ] 4. Stage, keyframes and scroll story.
- [ ] 5. Page, controls and enquiry form.
- [ ] 6. Browser checks: every section at desktop and phone sizes, all facings, console clean, production build.
