# CLAUDE.md — Great Wide Naija Workspace Guide

## 1. Environment & Live Dev Server
- **Workspace Path:** Prefer `C:\Users\HomePC\playground` (a Windows directory junction linked directly to `C:\Users\HomePC\.gemini\antigravity\scratch\playground` so `ripgrep` / `glob` never skip the hidden `.gemini` folder).
- **Live Server:** Already running at **`http://127.0.0.1:8801`** (`node serve.mjs`). Do **not** launch a second server on port `8801`. (`tests/verify.mjs` spins up its own ephemeral server automatically if needed).
- **Windows Shell Rule:** On Windows PowerShell, chain commands with `;` (not `&&`), or run one command per tool call.

## 2. Architecture & Non-Negotiable Rules (`GAME-DESIGN.md` & `HANDOFF.md`)
- **Pure ES Modules, zero bundler**, no runtime dependencies except `three` (`0.187.0` mapped via `/vendor/three/`) and static vendored MapLibre (`dist/assets/map/`).
- **Max 700 lines per file** — split cleanly if a file grows beyond 700 lines.
- **Zero heap allocations in the frame loop** — pre-allocate scratch objects/vectors at module scope.
- **Exponential springs only:** `1 - Math.exp(-k * dt)`.
- **Deterministic worldgen:** seeded PRNG (`mulberry32`, `hash3`) only — never `Math.random()` in world/prop generation.
- **Budgets enforced by `npm run verify`:**
  - Draw calls `≤ 350` (currently `38` sandbox / `54–126` live 9-tile Nigeria)
  - Triangles `≤ 1.8 M`
  - JS frame time `≤ 4.0 ms` p95 over 300 frames (currently `0.4 ms`)
  - Unique materials `≤ 28` via `createToonRimMaterial()` (currently `21 / 28`)

## 3. Verification Gate
Run before every commit:
```powershell
npm run verify
```
- **8 / 8 checks must PASS** (Check `#7` IndexedDB persistence is live; check `#8` compares 6 canonical viewpoints).
- If an intentional visual change alters canonical viewpoints (`#8` screenshot diff `> 2%`), update `tests/baselines-m0.json` and re-verify:
```powershell
$env:UPDATE_BASELINES="1"; node tests/verify.mjs; Remove-Item Env:UPDATE_BASELINES; npm run verify
```

## 4. Current Queued Task (Charlie / *Great Big World* Polish Pass before M5)
1. **Orbital Map ↔ 3D Sky-Dive Camera Transition** (`dist/camera/rig.mjs`, `dist/main.mjs`): Smooth ~1.2 s dive from high orbital altitude (`~1,200 m`) through the 3D cumulus cloud deck down behind the character when dropping/flying from the map.
2. **Live Nigeria Geocoder Search Bar** (`dist/index.html`, `dist/ui/map.mjs`): Search input in `.map-top-bar` matching all 37 `NIGERIA_STATES`, 18 `NIGERIA_PLACES`, plus live CORS-open OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/search?format=json&countrycodes=ng&q=...`) so any street, town, university, or village in Nigeria can be searched and flown/dropped to.
3. **3×3 Look-Ahead Tile Streamer** (`dist/world/live-tiles.mjs`): In `update(dt, playerPos, playerVel)`, stream the `3×3` `z14` grid around/ahead of the moving player and prune tiles `> 3` tile units away so `84 m/s` Sonic Power-Boost Flight can cross entire cities non-stop.
4. **3D Sky-Pillar Waypoint Beacon, Glowing Ground Route Ribbon & Live GPS Pill** (`dist/ui/hud.mjs`, `dist/main.mjs`): When `onNavigate(waypoint)` is triggered from the map, render a tall golden translucent sky-pillar + ground chevron line in 3D, plus a live GPS state/location pill on the HUD.
5. **Cloud-Deck Fly-Through Mist, Wingtip Contrails & Low-Altitude Water/Dust Wake** (`dist/char/aerial.mjs`): Subtle mist overlay when flying at cloud altitude (`220–450 m`), hand/foot contrails during Sonic Power Boost (`Shift`), and surface spray/dust wake when skimming `< 4 m` AGL.
