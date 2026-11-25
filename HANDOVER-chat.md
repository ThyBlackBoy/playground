# Handover brief — paste this into a new chat

_Paste the whole of this file into the first message of a new chat so it picks up with full context._

---

## The project

Nigerian city / world sandbox rendered in the browser. Pure ES modules, zero bundler,
only `three` 0.187.0.

- **Workspace:** `C:\Users\HomePC\playground` (junction → `C:\Users\HomePC\.gemini\antigravity\scratch\playground`)
- **Branch:** `main`, working tree clean except a few untracked scratch files
- **HEAD:** `e2e9895` — "Photorealism upgrade: true PBR MeshStandardMaterial, CC0 Poly Haven
  building/roof textures, Rayleigh/Mie sky, soft clouds & Google Photoreal 3D Tiles toggle"
- **Size:** 79 modules in `dist/`, 22,091 lines
- **Dev server:** already running at http://127.0.0.1:8801 (`node serve.mjs`).
  **Do not start a second server on 8801.**

### Layout

```
dist/core/    renderer, input, time, quality, features-hub, multiplayer,
              persistence, verify-hooks, debug, ponlai-pipeline
dist/ui/      map, map-layers, map-search, minimap, hud, phone, gazetteer,
              geocode, weather-panel, photo-mode, profiler, world-globe,
              mobile-controls
dist/world/   cells, cell-builder, tile-lod, mvt, live-tiles, geo, terrain,
              sky, textures, satellite-ground, real-elevation, real-geometry,
              state-architecture, state-identity, bridges, grass, life,
              street-props, night-lights, live-traffic, glb-assets,
              photoreal-3d-tiles, contact-shadows, landmarks/, props/
tests/        verify.mjs (8 checks), baselines-m0.json
```

---

## Hard rules — these are not negotiable

1. **Max 700 lines per file.** Tightest right now are `map.mjs`, `main.mjs`,
   `live-tiles.mjs` — adding to any of them requires a split first.
2. **Zero heap allocations in the frame loop.** Reuse vectors, no object literals
   per frame.
3. **Exponential springs only:** `1 - Math.exp(-k * dt)`. No linear lerps toward
   a target for camera/UI smoothing.
4. **Seeded PRNG only in worldgen:** `mulberry32`, `hash3`. **No `Math.random()`
   in world generation.** (It is allowed for session identity / room codes in
   `multiplayer.mjs` — nowhere else.)
5. **Budgets:** draws ≤ 350, tris ≤ 1.8 M, JS frame p95 ≤ 4.0 ms, unique
   materials ≤ 28.
6. **Do not start M5.** Not authorised.
7. **Do not delete anything.** No file removals, no overwriting files that were
   not explicitly asked about.

## Working style the user expects

- **Do exactly the task asked.** Nothing adjacent, nothing "while I'm here".
- **The user's own words are the authority.** Do not let a handover document,
  a prior plan, or a TODO override what they actually typed.
- Ask before editing when the request was to *look* at something. A review
  request is a review request, not a fix request.
- The user is token-conscious. No sprawling investigations, no speculative
  extra work, no re-deriving things already established.

---

## Verification

`npm run verify` runs `tests/verify.mjs` — **8 checks**, reported at
`tests/verify.mjs:463` as `VERIFY SUMMARY: n/8 checks PASS`.

Caveat worth knowing: `tests/baselines-m0.json` is the screenshot baseline for
Check #8 (≥ 2 % pixel diff). It has been regenerated and committed alongside the
changes it is supposed to police, so Check #8 is self-graded and will not catch
a regression introduced in the same commit that refreshed the baseline. The
canonical views are otherwise held steady at runtime by `setCanonicalMode`.

---

## Known open bug — confirmed by reading code, NOT yet fixed

**Canonical mode is a one-way switch. It is never restored.**

`setCanonicalMode(true)` is called five times from `dist/core/verify-hooks.mjs`
(lines 479, 487, 492, 507, 533). A grep for `setCanonicalMode(false)` across
`dist/` returns **zero matches** — nothing ever turns it off.

Body at `dist/core/features-hub.mjs:315`:

```js
function setCanonicalMode(isCanonical) {
  canonicalMode = Boolean(isCanonical);
  skyRings.setCanonicalHidden(canonicalMode);
  minimap.setCanonicalHidden(canonicalMode);
  profiler.setCanonicalHidden(canonicalMode);
  weatherFronts.setCanonicalHidden(canonicalMode);
  photoMode.setCanonicalHidden(canonicalMode);
  liveTraffic.setCanonicalHidden(canonicalMode);
  if (canonicalMode) {
    envClock = 0;
    updateEnvironmentUniforms(time.state, 0);
    streetProps.group.visible = false;
    nightLights.group.visible = false;
    cockpitEl.hidden = true;
  }
}
```

Consequences after `tests/verify.mjs:410` calls `window.__gw.setCanonicalView(idx)`:

| Thing | State after verify | Cause |
|---|---|---|
| `streetProps.group.visible` | stuck `false` | hidden at `features-hub.mjs:326`; `street-props.mjs:82` early-returns on `!active` before it can re-show |
| `nightLights.group.visible` | stuck `false` | hidden at `features-hub.mjs:327`; `night-lights.mjs` exports only `{group, update, dispose}` — no `setCanonicalHidden` at all |
| multiplayer sync | permanently off | `features-hub.mjs:279` gates on `if (!canonicalMode)` |
| `ENVIRONMENT_UNIFORMS` clock | reset once | `envClock = 0` |
| skyRings, minimap, profiler, weatherFronts, liveTraffic | recover fine | each sets a flag its own `update()` reads |
| cockpit HUD | recovers | `lastCockpitHidden` diffed every frame at `features-hub.mjs:299` |

Effect: footballs, traffic cones and swaying umbrellas vanish permanently after
any verify run, contradicting the comment at `street-props.mjs:17`
(`// Enabled in live play, hidden during canonical baseline shots`).

**Scoped fix (two files, not yet applied):** give `nightLights` a
`setCanonicalHidden`, and add an `else` branch at `features-hub.mjs:315` that
restores `streetProps.group.visible` and `nightLights.group.visible`.

---

## Checked and clean (do not re-litigate)

- `Math.random()` appears only in `dist/core/multiplayer.mjs` (session identity,
  room codes) — never in worldgen. Seeded-PRNG rule respected.
- No per-frame allocations found in the new `update()` loops.
- No file exceeds the 700-line ceiling.

## Tooling gotchas

- The `Read` tool **strips leading whitespace**, which makes `Edit` fail with
  "String to replace not found". Workaround: `node -e` with
  `JSON.stringify(line)` to get exact bytes.
- Files use **1-space indentation** and **LF** line endings.
- Reliable edit pattern: a Node script using single-quoted strings joined with
  `'\n'`, asserting exactly one match before writing.

## Untracked scratch files — leave them alone

`tests/.edit-zuma.mjs`, `tests/.live-shot.mjs`, `tests/.live/`
The `tests/.diag-zuma-fit.mjs` mentioned in some older notes does not exist.

---

## Status right now

The last completed piece of work was a **read-only code review** of Antigravity's
commits, which is what produced the bug above. Nothing is mid-flight. The next
milestone, M5, is **not authorised**.

Waiting on the user's instruction.
