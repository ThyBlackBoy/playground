# Great Wide Naija — starting prompt for the next development tool

Paste this whole file in as your first message. It is self-contained: you have no memory of the previous tool.

## Where things stand

- **Repository:** https://github.com/ThyBlackBoy/playground (private) — branch `main`
- **Commit to start from:** `717db8a` — "Add design and engineering doc for the Nigeria train game"
- **The spec:** `GAME-DESIGN.md` in the repo root, ~667 lines. **Read it fully before writing code.** It is the source of truth for engine, palette, architecture, milestones and verification.
- **Code written so far:** none. The repo contains `GAME-DESIGN.md`, `README.md`, `.gitignore` and nothing else.

The previous tool stopped after producing the design document. Its job is not done — the first milestone has not started. Do not re-plan, do not re-audit, do not rewrite the design doc. Start building.

## Your task: M0

M0 is defined in `GAME-DESIGN.md` §17 and expanded in §20. Concretely:

1. Create the project skeleton in `dist/` and `tools/` per the repo layout in §14.
2. Write `core/renderer.mjs`, `core/time.mjs`, `core/input.mjs`, `core/debug.mjs`.
3. Write `world/terrain.mjs` — a deterministically seeded heightfield. No `Math.random()` outside a seeded PRNG.
4. Write `world/sky.mjs` with the light rig from §5.2.
5. Stand up the toon/rim material factory (§5.3) and the sun rig **with texel snapping** (§4.4 — non-negotiable, it is what stops shadow shimmer).
6. Add the `npm run verify` harness (§15) and get a green first run.
7. Serve it, then commit.

**M0 is done when:** you can stand on a hill at golden hour at 60 fps, and `npm run verify` is green.

## Rules that are not optional

- **ES modules, no bundler, no dependencies except `three`.** (§16)
- **No file over 700 lines.** If it grows, split it.
- Every module exports `create...()` returning `{ update(dt), dispose() }`.
- No allocation in the frame loop — pre-allocate, reuse, `_tmp` scratch objects.
- Frame-rate independent springs only: `1 - Math.exp(-k * dt)`, never `1 - k * dt`.
- Deterministic worldgen — seeded PRNG only.
- Comment *why*, not what. Named constants at the top of each file.

## Verification is the gate, not the claim

A milestone counts as done only when `npm run verify` is green (§15). It asserts, headless via Playwright:

1. No console errors on boot and after 60 s of simulated input.
2. Budget: draw calls ≤ 350, triangles ≤ 1.8 M, JS frame ≤ 4 ms (95th percentile over 300 frames).
3. Locomotion: travel within ±6% of `speed × time` (catches foot slide).
4. Streaming: walking 400 m fires ≤ 1 long task over 50 ms.
5. Determinism: rebuild cell `("12,-4")` twice → identical vertex count and hash.
6. Camera: never inside geometry over a 300 m scripted path.
7. Save/load round-trips byte-identical.
8. Screenshot diff: 6 canonical viewpoints, < 2% pixel delta from baseline.

At M0 only 1, 2, 5 and 8 are reachable. Stub 3, 4, 6, 7 as failing tests you fix when their milestone lands — do not fake them green.

## How to finish a turn

- Commit at every green `verify`. Each milestone is independently shippable.
- Push to `origin/main`. Never force-push. Never commit credentials, `node_modules`, raw data caches, or local screenshots.
- Commit message body quotes the actual `verify` output. A green commit with no output pasted in is not verified.
- After pushing, report the commit hash and a one-line statement of what visibly changed.
- Keep changes small enough to check. Long files with no checkpoint are how the last project got stuck.

## Do not

- Do not rewrite `GAME-DESIGN.md`.
- Do not build M1 or later content before M0 is green.
- Do not add a bundler, a physics engine, or a React layer. §3 and §19 explain why.
- Do not copy Great Big World's assets, style, or gear. Take its ambition, not its work. Everything placed is Nigerian and modelled from references.

## After M0

M1 is "The body" (§17): retargeted mocap, Idle/Walk/Run/Turn×2/Jump×3, blend tree, foot pinning and IK, third-person camera with all five feel feedbacks. M1 is done when walking in a circle for 30 s is *pleasant* and verify check #3 passes with no foot slide.

Full milestone table M0–M8 is in §17. M8 onward is stacking content, not new systems.

## Blockers

Nothing blocks M0. Decisions still open, which you can make defaults on and confirm later (§19):

1. **Clip set** — 20 mocap clips, or start with 8 and grow. Default: start with 8.
2. **Landmark order** — default Zuma → Olumo → Lekki bridge → Third Mainland.
3. **Feel over fidelity** — arcade vehicles, stylised foliage, no physics engine. Default: keep arcade.

---
_Handed off from `commit 717db8a`. Spec: `GAME-DESIGN.md`._
