# Great Wide Naija — handoff

Paste this in as your first message. It is self-contained.

**Repo:** https://github.com/ThyBlackBoy/playground (private), branch `main`
**Workspace:** `C:\Users\HomePC\playground` (the `.gemini\antigravity\scratch\playground` path is a directory junction to it; tools that skip hidden folders miss files there — always use the real path)
**Spec:** `GAME-DESIGN.md` (source of truth). **Workspace guide:** `CLAUDE.md`.

---

## 1. Current State

`npm run verify` passes **8/8** on the current tree:

```
#1 Boot + 60s input        PASS  0 errors, 251m moved
#2 Frame budget            PASS  draws 1/350, tris 1/1800000, jsP95 1.4ms, materials 22/28
#3 Locomotion speed-match  PASS  walk/run 100%, 14 clips
#4 Streaming/Sky-Drop      PASS  walk 400m, zuma, danfo, wingsuit landed
#5 Determinism             PASS  byte-identical rebuild
#6 Camera spherecast       PASS  minClearance 0.398m
#7 IndexedDB persistence   PASS  byte-identical round-trip
#8 Screenshot diff         PASS  6 views, max 1.74%
```

The regional street-edge pass is complete (see §2). Lagos/Abuja/north/coast/inland
each get their own kerb, sidewalk, drain and verge strips, generated per LOD-0 tile
and skipped where they would overlap another road or a building.

## 2. Latest Changes

**`dist/world/regional-streets.mjs`** (new, 143 lines) — `getRegionalStreetStyle()`
picks a palette + pavement width per region; `buildRegionalStreetEdges()` builds one
merged, vertex-coloured mesh per tile. A 24 m grid indexes roads and obstacles so edge
strips stop at junctions, buildings and water. Urban roads (≥ 6 m wide) get kerb +
sidewalk + optional drain; rural roads get a narrow earth verge.

**`dist/world/live-tile-builder.mjs`** — road segments now carry `streetEdges` and a
`surfaceTint`; the edge mesh is built after buildings for LOD 0 tiles only.

**`dist/world/satellite-ground.mjs`** — ground is now vertex-coloured with the biome
tint and switches to the satellite texture when it loads (no hard colour pop).

**`dist/world/state-architecture.mjs`** — Abuja and north-sahel profiles carry a
`region` id so street styling can resolve them.

**`dist/ui/wardrobe-room.mjs`** — `#wardrobeRoom[hidden]` gets `display:none`.

**`.github/workflows/pages.yml`** — deploys `dist/` to GitHub Pages on pushes to `main`.

## 3. Open Issues & Next Steps

**Role clips are no longer stuck on the wave placeholder.** `spawnRiggedNpcInstance`
builds actions from the template's clip set, and `update(dt)` rebinds the current mode
whenever `tpl.clips[curMode]` changes identity — so NPCs pick up the Blender role clips
once the async retarget swap lands. Assigned actors only update within 75 m, which is
when it matters visually. No action needed; keep the identity check if you refactor.

**Ambient crowd still only uses Idle / Walk / Wave** (`dist/world/life.mjs:448-451`).
Wiring role modes into the ambient pedestrians is the cheapest visible street-life win.

**`AfrobeatsDance` is now reachable** via `clipSet`, but no archetype or behaviour
actually requests it yet. Give a market/leisure archetype the mode.

**Product backlog:** `CLAUDE.md` §4 lists the five queued polish items (orbital→skydive
camera, geocoder search, 3×3 tile streamer, sky-pillar waypoint, cloud mist/contrails).
M5 (Life & sound, `GAME-DESIGN.md` §17) is not started.

## 4. Key Constraints / Decisions

**Rig convention — do not reason in bone space.** For `player-female.glb` (T-pose, armature object scale 0.01, rotated 90° X so bone Y-up maps to world Z-up): **+X = character left, −Y = forward, +Z = up**. Bone-local axes are not world-aligned. Always use `aim_bone_world()`.

**Standing clips must stay planted.** Any new standing/idle clip goes through `plant_legs()`. Keying only the arms is what made the original role clips look frozen from the hips down.

**Loop seam: integer-cycle oscillators only.** Every oscillator in a looping clip must complete a whole number of cycles over the clip (`sin(p)`, `sin(2p)`, `sin(p + phase)` — never `sin(0.5p)`). Half-cycle terms make the clip jump at the wrap point.

**Do not export source-GLB clips.** `export_nla_strips=True` also ships whatever the imported GLB carried. `main()` strips `bpy.data.actions` and NLA tracks after import; keep that.

**Keep the GLB armature-only.** 66 nodes, 1 skin, 0 meshes. Meshes are deleted before export; the retargeter only reads bone rotations.

**`aerial.mjs` owns the flight pitch, not the clip.** `SupersonicFly` must not key a Hips X-pitch — the game already pitches `loco.model` ~82°.

**Build rules that are not optional:** pure ES modules, no bundler (only runtime dep is `three@0.187.0` via `/vendor/three/`); no file over 700 lines; zero heap allocation in the frame loop; frame-rate-independent springs only (`1 - Math.exp(-k*dt)`); deterministic worldgen via seeded `mulberry32`/`hash3`, never `Math.random()`; keep the sun rig's shadow texel snapping.

**Verification is the gate, not the claim.** Commit only on green `verify`, quote the real output in the commit body, never force-push, and never weaken a passing check to land a change.

**Blender MCP runs in safe mode — this bites.** No `os`/`subprocess`/`open`, no lambdas, and you cannot pass a function as an argument (hence `bake_clip` dispatching on a name string). Each `execute_blender_code` call is a fresh namespace, so helpers, the bake loop and the export must live in a single call. The script file itself is ordinary Python and has none of these limits.
