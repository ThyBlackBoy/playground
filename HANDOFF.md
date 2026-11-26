# Great Wide Naija — handoff

Paste this in as your first message. It is self-contained.

**Repo:** https://github.com/ThyBlackBoy/playground (private), branch `main`, HEAD `340c1ef`
**Workspace:** `C:\Users\HomePC\playground` (the `.gemini\antigravity\scratch\playground` path is a directory junction to it; tools that skip hidden folders miss files there — always use the real path)
**Spec:** `GAME-DESIGN.md` (source of truth). **Workspace guide:** `CLAUDE.md`.

---

## 1. Current State

The skeletal animation pipeline is rebuilt and working. `blender/bake_naija_animations.py` bakes ten clips headlessly onto the 65-bone `mixamorig:` rig and exports them as `dist/assets/models/blender/naija_animations.glb`, which the game retargets at runtime.

All ten clips are full-body. The three street-role clips (`TrafficDirect`, `MarketVendor`, `AgberoHail`), `CalmIdle`, `WaveEmote` and `AfrobeatsDance` were all rebuilt; the four aerial clips had feet and secondary motion added.

Measured on the deformed mesh in Blender (not estimated):

| Clip | Frames | Duration | Floor contact (Zmin) | Knee range | Loop seam |
|---|---|---|---|---|---|
| CalmIdle | 72 | 2.40 s | 0.0008 – 0.0047 | 9.1 – 20.6° | 0.0000 m |
| WaveEmote | 45 | 1.50 s | 0.0008 – 0.0055 | 9.1 – 23.1° | 0.0044 m |
| AfrobeatsDance | 48 | 1.60 s | −0.0048 – 0.0131 | 9.1 – 37.3° | 0.0068 m |
| TrafficDirect | 60 | 2.00 s | 0.0010 – 0.0084 | 9.1 – 34.2° | 0.0111 m |
| MarketVendor | 60 | 2.00 s | −0.0065 – −0.0041 | 28.1° constant | 0.0085 m |
| AgberoHail | 48 | 1.60 s | −0.0042 – 0.0231 | 9.1 – 27.6° | 0.0071 m |
| HoverFly | 48 | 1.60 s | airborne | 35.1° constant | 0.0213 m |
| SupersonicFly | 42 | 1.40 s | airborne | 36.3° constant | 0.0037 m |
| WingsuitGlide | 42 | 1.40 s | airborne | 5.8° constant | 0.0097 m |
| Skydive | 42 | 1.40 s | airborne | 41.2° constant | 0.0127 m |

Asset shape is unchanged and drop-in compatible: 66 nodes, 1 skin, **0 meshes** (the retargeter reads bone rotations only, so the GLB deliberately carries no geometry), all ten clips at 195 channels with their original durations.

**Not verified:** nothing has been checked in a browser. `npm run verify` has never been run against this asset — the agent sandbox has Playwright but no Chromium. Blender renders and the numeric measurements above are the only evidence.

**Baseline caveat:** the last recorded `verify` run was 7/7 reachable checks green with check #7 stubbed failing by design, but that run predates HEAD `340c1ef`. Re-run before trusting the baseline.

---

## 2. Files Changed

Two files, both uncommitted:

**`blender/bake_naija_animations.py`** — 423 lines, rewritten.
- Added `plant_legs(arm, f, shift, bounce, toe)` — grounded lower body for standing clips. Aims pelvis-derived legs/feet/toes at constant world directions so soles stay flat while knees flex with the weight shift.
- Rewrote `anim_calm_idle`, `anim_wave_emote`, `anim_afrobeats_dance`, `anim_traffic_direct`, `anim_market_vendor`, `anim_agbero_hail`.
- Added foot aims and secondary motion to `anim_hover_fly`, `anim_supersonic`, `anim_wingsuit`, `anim_skydive`.
- `main()` now strips the source GLB's own actions and NLA tracks before baking.
- `bake_clip()` dispatches internally on the clip name (required — see constraints).

**`dist/assets/models/blender/naija_animations.glb`** — 1,159,728 → 586,652 bytes (1133 KB → 572 KB).
- Rebuilt with all ten clips. The size drop is from no longer exporting `SambaDance` (18 s) and `TPose`, two clips inherited from the source GLB that the game never played.

---

## 3. Open Issues & Next Steps

**Pending commands (host, PowerShell — chain with `;`, not `&&`):**

```powershell
npm run verify
```

Then commit and push. If check #8 (screenshot diff) exceeds 2%, re-baseline:

```powershell
$env:UPDATE_BASELINES="1"; node tests/verify.mjs; Remove-Item Env:UPDATE_BASELINES; npm run verify
```

**Role clips are still serviced by a wave placeholder at spawn.** `dist/world/life.mjs:178-180` seeds `TrafficDirect`, `MarketVendor` and `AgberoHail` with `waveClip`; `:188-195` awaits the real Blender clips and swaps them into `clipSet` asynchronously. But `:265` snapshots `tpl.clips[k]` into an action at spawn, so **every NPC created before that swap keeps the wave action permanently**. Fix by making `spawnRiggedNpcInstance` re-read `tpl.clips` (or exposing a re-bind) once the swap resolves.

**`AfrobeatsDance` is baked and exported but unreachable.** It is listed in the action loop at `dist/world/life.mjs:264` but never present in `clipSet` (see `:174-180`), so no NPC can ever play it. Wire it into `clipSet` and give an archetype the mode.

**The ambient crowd never uses role clips.** `dist/world/life.mjs:448-451` wires only `Idle`, `Walk` and `Wave`. Background pedestrians therefore never hold a warden/vendor/agbero pose or dance. Cheapest win for street life.

**Product backlog:** `CLAUDE.md` §4 still lists the five queued polish items (orbital→skydive camera, geocoder search, 3×3 tile streamer, sky-pillar waypoint, cloud mist/contrails). M5 (Life & sound, `GAME-DESIGN.md` §17) is not started.

---

## 4. Key Constraints / Decisions

**Rig convention — do not reason in bone space.** For `player-female.glb` (T-pose, armature object scale 0.01, rotated 90° X so bone Y-up maps to world Z-up): **+X = character left, −Y = forward, +Z = up**. Bone-local axes are not world-aligned. Always use `aim_bone_world()`.

**Standing clips must stay planted.** Any new standing/idle clip goes through `plant_legs()`. Keying only the arms is what made the original role clips look frozen from the hips down.

**Loop seam: integer-cycle oscillators only.** Every oscillator in a looping clip must complete a whole number of cycles over the clip (`sin(p)`, `sin(2p)`, `sin(p + phase)` — never `sin(0.5p)`). Half-cycle terms make the clip jump at the wrap point.

**Do not export source-GLB clips.** `export_nla_strips=True` also ships whatever the imported GLB carried. `main()` strips `bpy.data.actions` and NLA tracks after import; keep that.

**Keep the GLB armature-only.** 66 nodes, 1 skin, 0 meshes. Meshes are deleted before export; the retargeter only reads bone rotations.

**`aerial.mjs` owns the flight pitch, not the clip.** `SupersonicFly` must not key a Hips X-pitch — the game already pitches `loco.model` ~82°.

**Build rules that are not optional:** pure ES modules, no bundler (only runtime dep is `three@0.187.0` via `/vendor/three/`); no file over 700 lines; zero heap allocation in the frame loop; frame-rate-independent springs only (`1 - Math.exp(-k*dt)`); deterministic worldgen via seeded `mulberry32`/`hash3`, never `Math.random()`; keep the sun rig's shadow texel snapping.

**Verification is the gate, not the claim.** Commit only on green `verify`, quote the real output in the commit body, never force-push, and never weaken a passing check to land a change. Check #7 stays stubbed failing until M8 — do not fake it green.

**Blender MCP runs in safe mode — this bites.** No `os`/`subprocess`/`open`, no lambdas, and you cannot pass a function as an argument (hence `bake_clip` dispatching on a name string). Each `execute_blender_code` call is a fresh namespace, so helpers, the bake loop and the export must live in a single call. The script file itself is ordinary Python and has none of these limits.
