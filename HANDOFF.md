# Great Wide Naija — starting prompt for the next development tool

Paste this whole file in as your first message. It is self-contained: you have no memory of the previous tool.

## Where things stand

- **Repository:** https://github.com/ThyBlackBoy/playground (private) — branch `main`
- **Commit to start from:** `2449f2b5a3f7d06ce7b0f7d11989aadd4097577f` — "Add CLAUDE.md workspace guide for multi-agent handoff"
- **Workspace path:** `C:\Users\HomePC\playground`. Do not use the `.gemini\antigravity\scratch\playground` path directly — it is the same folder behind a directory junction, and tools skip hidden folders so `ripgrep`/`glob` miss files there.
- **The spec:** `GAME-DESIGN.md` (~667 lines). Source of truth for engine, palette, architecture, milestones and verification. Read it before writing code.
- **The workspace guide:** `CLAUDE.md` — live server, budgets, the current queued task. Read it second.
- **Code written so far:** M0 through M4.5 are built and verified. 29 ES modules under `dist/`, plus `tools/`, `tests/` and vendored assets.

## What is already working

- **M0 — Skeleton.** Renderer, deterministic heightfield terrain, sky, toon/rim material factory, sun rig with shadow texel snapping, budget HUD, verify harness.
- **M1 — The body.** Retargeted mocap clips (8), locomotion blend tree, foot pinning and two-bone IK, third-person camera with the five feel feedbacks.
- **M2 — First person + one street.** TP/FP 0.35 s camera blend, 3-worker cell pool, Ikeja OSM street, 224 instanced props.
- **M3 — Zuma Rock.** Monolith, climbable shoulder trail, Suleja village, Abuja skyline, 3.4 km horizon skirt.
- **M4 — Wheels.** Raycast-suspension vehicle base, Danfo, Keke Napep, chase cam, per-surface grip, safe-door exit.
- **M4.5 — Open world map.** Full 36-state + FCT MapLibre overview map, live AWS Terrarium DEM and OpenFreeMap MVT 3D tile streaming, sky-drop freefall, wingsuit and parachute.
- **Beyond the milestone table:** real-Nigeria map foundation, textured facades and 3D clouds and wind-swayed grass, ground-to-air Power-Boost Flight.

**Next milestone in the spec:** M5 — Life & sound (`GAME-DESIGN.md` §17).

## Your task: the polish pass queued in `CLAUDE.md` §4

Do these five in order, then M5. Each is scoped to named files — read them before editing.

1. **Orbital map ↔ 3D sky-dive camera transition** (`dist/camera/rig.mjs`, `dist/main.mjs`) — smooth ~1.2 s dive from ~1,200 m orbital altitude through the cumulus deck, settling behind the character on drop or flight from the map.
2. **Live Nigeria geocoder search bar** (`dist/index.html`, `dist/ui/map.mjs`) — search input in `.map-top-bar` matching all 37 `NIGERIA_STATES` and 18 `NIGERIA_PLACES`, plus live Nominatim (`https://nominatim.openstreetmap.org/search?format=json&countrycodes=ng&q=...`), so any street, town, university or village can be searched and flown or dropped to.
3. **3×3 look-ahead tile streamer** (`dist/world/live-tiles.mjs`) — in `update(dt, playerPos, playerVel)`, stream the 3×3 `z14` grid around and ahead of the moving player, prune tiles more than 3 tile units away, so 84 m/s Power-Boost Flight crosses a city non-stop.
4. **3D sky-pillar waypoint beacon, glowing ground route ribbon, live GPS pill** (`dist/ui/hud.mjs`, `dist/main.mjs`) — when `onNavigate(waypoint)` fires from the map, render a tall golden translucent sky-pillar and a ground chevron line in 3D, plus a live GPS state/location pill on the HUD.
5. **Cloud-deck mist, wingtip contrails, low-altitude wake** (`dist/char/aerial.mjs`) — mist overlay at 220–450 m cloud altitude, hand/foot contrails during Sonic Power Boost (`Shift`), surface spray or dust wake skimming below 4 m AGL.

## Rules that are not optional

- **Pure ES modules, no bundler.** Only runtime dependency is `three` `0.187.0`, mapped via `/vendor/three/`. MapLibre is vendored statically in `dist/assets/map/`.
- **No file over 700 lines.** Split cleanly when one grows.
- **Zero heap allocation in the frame loop.** Pre-allocate scratch objects and vectors at module scope.
- **Frame-rate independent springs only:** `1 - Math.exp(-k * dt)`, never `1 - k * dt`.
- **Deterministic worldgen** — seeded `mulberry32` / `hash3` only. Never `Math.random()` in world or prop generation.
- **Sun rig keeps texel snapping** (`GAME-DESIGN.md` §4.4). It is what stops shadow shimmer. Do not remove it.
- Comment *why*, not what. Named constants at the top of each file.

## The live server

Already running at **`http://127.0.0.1:8801`** (`node serve.mjs`). Do not start a second server on port 8801. `tests/verify.mjs` spins up its own ephemeral server when it needs one.

On Windows PowerShell chain commands with `;`, not `&&`.

## Verification is the gate, not the claim

Run before every commit:

```powershell
npm run verify
```

Current state — **7/7 reachable checks PASS**:

| # | Check | Result |
|---|---|---|
| 1 | No console errors on boot + 60 s simulated input | PASS — 0 errors, moved 151.5 m |
| 2 | Frame budget & shadow texel snap (300 frames) | PASS — draws 38/350, tris 147,012/1.8 M, jsP95 0.4 ms/4.0 ms, materials 21/28, texel 0.04102 m |
| 3 | Locomotion mocap speed-match (±6% stride) | PASS — walk 100.0%, run 100.0%, 8 clips |
| 4 | Streaming, M2 street, M3 Zuma, M4 wheels, sky-drop | PASS — walk 400.1 m (0 long tasks), danfo 159 m, skyDrop 340 m → swoop, landed |
| 5 | Determinism, cell `("12,-4")` rebuild | PASS — verts 1089, tris 2048, hash `229dba89` |
| 6 | Camera spherecast collision, 300 m path | PASS — minClearance 0.38 m ≥ 0.33 m |
| 7 | IndexedDB save/load round-trip | **STUB_FAIL — by design, lands at M8** |
| 8 | Screenshot diff, 6 canonical viewpoints | PASS — maxDelta 1.52% |

Check #7 stays stubbed failing until M8. Do not fake it green.

If an intentional visual change pushes check #8 past 2%, re-baseline and re-verify:

```powershell
$env:UPDATE_BASELINES="1"; node tests/verify.mjs; Remove-Item Env:UPDATE_BASELINES; npm run verify
```

## How to finish a turn

- Commit at every green `verify`. Each milestone is independently shippable.
- Push to `origin/main`. Never force-push. Never commit credentials, `node_modules`, raw data caches or local screenshots.
- Commit message body quotes the actual `verify` output. A green commit with no output pasted in is not verified.
- After pushing, report the commit hash and a one-line statement of what visibly changed.
- Keep changes small enough to check. Long files with no checkpoint are how the last project got stuck.

## Do not

- Do not rewrite `GAME-DESIGN.md`.
- Do not start M5 before the five queued polish items are done.
- Do not add a bundler, a physics engine, or a React layer. `GAME-DESIGN.md` §3 and §19 explain why.
- Do not copy Great Big World's assets, style or gear. Take its ambition, not its work. Everything placed is Nigerian and modelled from references.
- Do not remove or weaken a passing verify check to make a change land.

---
_Handed off from `commit 2449f2b`. Spec: `GAME-DESIGN.md`. Workspace guide: `CLAUDE.md`._
