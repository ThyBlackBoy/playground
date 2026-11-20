# Great Wide Naija — Design & Engineering Handoff

Working title. Rename freely. This is **not** `naija-world` — that stays as its own
game. This is a second, separate project that reuses *knowledge* from it (the rig,
the retarget pipeline, the OSM street generator) and none of its current structure.

Written to be decision-complete: every choice another engineer (or a later session
of me) needs to make is already made here, with the number to use.

---

## 1. Vision

A wide-open, warm, painterly Nigeria you can walk, ride, sail and fly across.
Ghibli-warm light, saturated greens, dust in the air at golden hour, a market that
actually feels crowded, a danfo that actually stops for you.

**The three pillars, in priority order. Every build decision gets tested against them:**

| # | Pillar | What it means concretely | What it kills |
|---|--------|--------------------------|----------------|
| 1 | **The world moves without you** | NPCs walk routes, traders haggle, generators rattle, chickens scatter, birds lift off, smoke drifts, keke riders carry passengers, someone crosses the road badly. None of it needs the player. | Static dioramas. Loading screens. Props that are just boxes. |
| 2 | **Your body feels right** | Real mocap locomotion, foot planting, lean, turn anticipation, weight. Walking must be *pleasant* for 60 seconds with nothing to do. | Janky capsule-on-wheels movement. |
| 3 | **Far, not just big** | You can see the rock from the market, walk to it, and it's real when you arrive. Distance is legible, not faked. | Invisible walls. Fog that hides a lie. |

**Anti-pillars** (things we deliberately do NOT do): combat, levelling, inventory
grids, quest logs, currencies, gacha, touch-first UI. This is a *place*, not a
progression system.

---

## 2. Honest scope statement (read this before section 17)

Great Big World is a shipped commercial game built by a team over months. You asked
whether 8 turns of me can do that. **No.** Here is the actual mapping:

| Turn budget | What you get | Honest label |
|---|---|---|
| 8 turns | Engine core, real locomotion, one hand-modelled landmark, a walkable street with ~200 instanced props, day/night, third+first person, one driveable car. | **A convincing vertical slice.** The "oh, this is real" demo. |
| ~25–40 turns | 6–8 landmarks, city generator across 5 cities, vehicles (car, keke, motorbike, boat, small plane), NPC behaviour system, weather, audio, saves. | **A full small game.** |
| 100+ turns | Everything in the doc, polished, 20+ landmarks, full bridging/swimming/flight loop. | **Great Big World parity.** |

I'll deliver the slice in the 8, then keep stacking milestones. Each turn ends with
a live URL you can walk in, not a promise.

**The failure mode I must not repeat:** `HANDOFF.md` in naija-world records an
AppuBot run that died after 32 of 60 turns with ~28 unfinished, because scope was
implicit and verification was deferred. This doc fixes that by making every
milestone have a *machine-checkable acceptance test* — I don't move on because it
looks done, I move on because `npm run verify` passes.

---

## 3. Engine & stack decision

**Rendered in-browser with Three.js. Not Unity, not Unreal.**

*Reasoning:* you iterate by refreshing a tab. No editor, no licence, no platform
build, no asset import pipeline, no 40-minute shader compile. I can change a
constant and you see it in one second. Unity/Unreal would produce a *better* final
game eventually and a *worse* next-8-turns game, and the second is what we're buying.

**Beyond the ceiling**, if we ever hit it: Three.js on WebGPU (`three/webgpu`), not
an engine migration. Same codebase, same shaders.

```
Three.js r170+   — rendering, GLTF, AnimationMixer, instancing
three/addons     — GLTFLoader, SkeletonUtils, Sky, Water, EffectComposer
Vanilla ESM      — no bundler, no build step (matches naija-world; good decision, keep it)
Service Worker   — precache world chunks for offline walking
Web Workers      — all worldgen: OSM parse, mesh assembly, terrain, NPC paths
IndexedDB        — chunk cache + save state (not localStorage)
WebAudio         — positional ambience
```

No framework. No React. The DOM is ~40 lines of HUD overlay and dialogs, same as
naija-world; React would add a build step and buy nothing.

---

## 4. Performance architecture — the part that actually decides whether this works

A painterly world dies in one of two ways: draw calls, or shadow map resolution.
Both are budgeted here, in numbers, before any art exists.

### 4.1 Frame budget (60 fps target, 16.6 ms, 8 ms on a mid laptop)

| Slice | Budget | Enforced by |
|---|---|---|
| Draw calls | **≤ 350 per frame** | `renderer.info.render.calls` asserted in the debug HUD; any system over its share fails the build |
| Triangles | ≤ 1.8 M | per-chunk triangle cap |
| Shadow casters | ≤ 90 objects | shadow flag set per-LOD, not per-material |
| JS per frame | ≤ 4 ms | `performance.measure` ring buffer in the debug overlay |
| Texture memory | ≤ 220 MB | atlas everything; no texture over 2048² |

`window.__gw.overBudget()` returns a list of violations. The M0 harness shows it.

### 4.2 Chunk model — "cells", not tiles

The world is a grid of **cells**, 128 m × 128 m. Each cell is a *pure function of its
integer coordinate plus a seed* — no global state, so any cell can be built, thrown
away and rebuilt identically.

```
cellKey = `${cx},${cz}`
tier 0: |dist| < 160 m   full detail, shadows on, NPCs simulated
tier 1: 160–420 m        60% detail, no shadows, NPCs frozen at last pose
tier 2: 420–1100 m       15% detail, single merged mesh, no NPCs
tier 3: > 1100 m         represented only by the horizon impostor (see 4.5)
```

Cells stream on a **3-worker pool**. A worker builds geometry into flat
`Float32Array` buffers and transfers them back zero-copy; the main thread only
creates `BufferGeometry` and assigns it. Budget: **≤ 6 ms of main-thread block per
frame**, never more, so camera motion never stutters while streaming.

**Never load a cell synchronously** from inside `requestAnimationFrame`. If a cell
isn't ready, the tier-2 merged mesh stays, and it snaps when the tier-0 version
arrives. Popping is a design flaw, not a loading problem — mitigate with distance
fog and by pre-building the next cell in the direction of travel.

### 4.3 Instancing rules

These are hard rules, written down so a future session doesn't "temporarily" break them:

- Any prop appearing **≥ 8 times** in a cell → `InstancedMesh`, one per material.
- Any prop appearing **1–7 times** → merge into the cell's static chunk geometry.
- Any prop **< 30 cm** and non-interactive → bake into the ground texture or skip.
- NPCs → **one** `SkeletonUtils.clone` per NPC but sharing materials; ≤ 28 simulated
  NPCs in tier 0 (see §11). Beyond that, NPCs are billboards.
- Grass → one `InstancedMesh` per cell, ≤ 4000 blades, GPU vertex-shader wind, no
  shadow casting, alpha-test look via a 3-plane card (not a flat quad).

### 4.4 Shadows — one cascade, following the player

One `DirectionalLight`, one shadow map, **2048²**, orthographic box **±42 m**
centred on the player and snapped to whole texels in light space (snapping prevents
shadow shimmer while walking; this is the single most common "why does it shimmer"
bug).

```
sun.shadow.mapSize     = (2048, 2048)
sun.shadow.camera      = (-42, 42, 42, -42, 1, 190)
sun.shadow.bias        = -0.0004
sun.shadow.normalBias  = 0.022
sun.shadow.type        = PCFSoftShadowMap
```

Texel snap, every frame:

```js
const texel = 84 / 2048;
const lx = sun.target.position.x, lz = sun.target.position.z;
sun.target.position.set(Math.round(lx / texel) * texel, 0, Math.round(lz / texel) * texel);
sun.target.updateMatrixWorld();
```

Casting shadows: player, vehicles, NPCs, buildings under ~14 m, trees near player,
large props. **Not**: grass, small props, anything beyond 42 m, distant terrain.
Distant objects lean on **contact darkening** — a multiply-only radial blob baked
into the ground shader per building footprint — which reads as shadow at 1/50 the cost.

### 4.5 Horizon + distance without fog-cheating

`FogExp2`, tuned per biome and per time of day, plus a **skirt**: a single 1100 m
ring mesh of low-poly silhouette terrain that always matches the real heightfield
sampled at 8×8 per cell. When real terrain streams in underneath, the skirt fades
out over 60 m and the silhouettes are the same shape — so nothing *arrives*.

This is the pillar-3 mechanism: you can see Zuma Rock from 3 km because the skirt
has its actual profile, and you can walk there because the heightfield is real.

---

## 5. Art direction — the exact palette and light

"Ghibli-warm" is not a vibe, it's a set of numbers. These are locked so the whole
world is consistent even when different systems are built on different days.

### 5.1 Palette (sRGB hex, sun-high state)

```
sky zenith        #3f8fd0    sky horizon      #d8ecf4    sky haze band  #f6e7c8
sun disk          #fff6df    cloud lit        #ffffff    cloud shadow   #b9cfe0
foliage deep      #1f4a33    foliage mid      #2f6b42    foliage lit    #6aa04a
foliage rim       #a8c964
earth dry         #b99a63    earth wet        #6b5334    laterite road  #c0764a
asphalt           #3a3d40    asphalt warm     #4a4642    concrete       #cfc6b4
roof rust         #9c4f33    roof zinc        #8f9285    roof paint     #2f5a7a
market fabric     #d96a2b / #e8b93a / #2f7a6a / #b8334f
skin tones (8)    #3a2419 #54301f #6b3c26 #84502f #9c6238 #b47a4a #c99664 #e0b48a
water surface     #2e6b7a    water deep       #17414c    water foam     #eaf6f4
gold / accent     #f2b705
```

Watercolour edge: every toon material gets a `1.2 px` dark rim (`#1c1f22` at 55%
alpha) in screen space — this is what makes it read as drawn rather than rendered.

### 5.2 Light rig (this is the whole look)

```
HemisphereLight(sky zi/horizon mix, ground #6b5334, intensity 0.55)
DirectionalLight(#fff6df, 2.6)  ← the sun, one only, does all shadows
DirectionalLight(#bcd9ff, 0.30) ← fixed sky fill from opposite horizon, no shadow
```

`ACESFilmicToneMapping`, exposure **1.05** (day) → **1.25** (dusk). `outputColorSpace
= SRGBColorSpace`. Never `LinearToneMapping` — it's what makes WebGL scenes look like
WebGL scenes.

**Time of day** drives 6 keyframes (sun angle, sun colour, hemi colours, fog colour,
fog density, exposure, cloud tint) — `dawn 06:00, morning 09:00, noon 13:00,
goldenHour 17:30, dusk 18:45, night 21:00` — interpolated, **not** a raw solar
function, so the golden hour lasts as long as it should in a game.

Harmattan is a *weather state on top*: fog density ×3, colour `#d8c9a8`, sun
intensity ×0.7, plus 400 instanced dust motes. It's the most Nigerian sky there is
and costs almost nothing.

### 5.3 The three shaders worth writing by hand

1. **Toon + rim.** `MeshToonMaterial` clones with a 3-tone gradient map (generated,
   3×1 texture: `#9a9a9a, #d0d0d0, #ffffff`) and a screen-space rim term. No full
   custom lighting model.
2. **Terrain splat.** One triplanar shader blending 4 ground textures by slope +
   wetness + laterite mask. Laterite *roads without mesh* — a painted road on the
   ground shader costs 0 draw calls and looks better than asphalt geometry at
   distance.
3. **Water.** `Water` addon for the sea/lake/large rivers; custom cheap shader for
   ponds/rivers (2 scrolling normal maps, fresnel, foam line at the vertex-Y
   intersection with the shore). Erin-Ijesha needs the foam line.

Everything else is `MeshStandardMaterial` with sensible roughness. Material count
target: **≤ 28 unique materials in the whole game.**

---

## 6. Character & animation

### 6.1 The rig — reuse what already works

`naija-world/dist/player3d.mjs` + `retarget.mjs` already solve the hardest part:
retargeting mocap onto the target skeleton while preserving vertical/lateral motion.
**Copy those two files into the new project unchanged as the starting point.** They
are the most valuable code you own.

Skeleton must have: Hips, Spine, Spine1, Spine2, Neck, Head, both Shoulder/Arm/
ForeArm/Hand, both UpLeg/Leg/Foot/ToeBase. Bone names matter — the procedural layer
finds them by regex (`/LeftUpLeg$/i` etc.), so any new rig keeps those names.

### 6.2 Clip set (record/retarget these, in this order)

| Clip | Loop | Notes |
|---|---|---|
| Idle | ✓ | weight shift + breathing; 8 s, subtle |
| Walk | ✓ | the most important clip in the game |
| Run | ✓ | |
| Sprint | ✓ | optional, last |
| WalkBack, RunBack | ✓ | disambiguate from reversing Walk via timeScale (reversing looks stiff) |
| TurnLeft90, TurnRight90 | ✗ | played as a transition when heading delta > 55° at low speed |
| JumpStart, JumpAir, JumpLand | ✗ | three clips, not one |
| SitDown, SitIdle, SitStand | ✗ | benches, keke, bike |
| EnterCar, ExitCar | ✗ | per vehicle class |
| SwimIdle, SwimForward | ✓ | |
| Wave, Point, Talk | ✗ | NPC + player expression |
| BoatIdle, BoatSteer | ✓ | |

16–20 clips. Do **not** ship without TurnLeft/TurnRight — their absence is the #1
cause of "the character slides to face a direction".

### 6.3 The locomotion blend tree (already 80% written in player3d.mjs)

Do not invent a new one. Lift the existing `state.update()` wholesale and keep:

- **skinned-rig speed matching**: `timeScale = actualSpeed / clipStrideSpeed`, so feet
  do not skate — this is the single biggest feel win and it's already coded
- hip-pivot foot pinning (grounds the model against bounce)
- turn anticipation (head leads hips)
- airborne knee tuck, landing squash
- lean proportional to turn rate, capped ±0.22 rad
- Walk↔Run crossfade on a *speed hysteresis band* (start run at 4.6 m/s, return to
  walk at 3.9) so it never flickers

Add in the new build: **IK foot planting.** Two-bone IK on each leg, sampled against
the heightfield under each foot, blended in by `grounded`, solve weight 0.85. On
slopes and on stairs this is the difference between "characters on a plane" and
"characters in a world". Chaos-free: clamp the ankle correction to 0.42 m.

---

## 7. Camera — first and third person, with numbers

One camera object, three rigs, blended by a `mode` enum. **Never two cameras** — you
get double shadow update and double post-processing.

### 7.1 Third person (default)

```
pivot        = player position + (0, 1.42, 0)
distance     6.2 m  (1.6 m inside vehicles' exterior, 9 m in aircraft)
height offset 1.15 m
pitch range  -0.95 .. +0.62 rad
spring: pos  lerp factor 1 - exp(-9.0 * dt)   ← frame-rate independent, never `dt*k`
spring: look lerp factor 1 - exp(-14.0 * dt)
collision    spherecast from pivot to desired pos, radius 0.34, pull in on hit, widen on release at 3 m/s
shoulder offset (0.55, 0, 0) when aiming/interacting, 0 otherwise
```

Feedback the camera must give (cheap, huge feel impact):
- **speed FOV**: 60° at rest → 66° at sprint, spring 6/s
- **turn sway**: lateral offset `-turnRate * 0.09`, clamped
- **landing dip**: 0.06 m on hard land, spring back
- **idle drift**: 0.012 m noise at 0.15 Hz when standing still (never fully still)

### 7.2 First person

Eye at `player + (0, 1.64, 0)`, FOV 72°, a **body-hidden-from-own-camera** trick:
set `player.model.layers` off on the main camera but keep it in the shadow pass, and
render a separate **arms/legs-only** rig in the camera's local space (first-person
readable limbs). Mouse look on pointer-lock, yaw applied to the character root so the
body turns with the view (avoids the "floating head" problem).

Blend TP↔FP over 0.35 s on the same camera: interpolate position, FOV, near plane
(0.1 → 0.05) and arm-rig opacity.

### 7.3 Vehicle / boat / aircraft

Chase cam: distance by speed (`base + speed * 0.35`, clamped), yaw lag `1-exp(-4*dt)`
so the vehicle leads the camera through corners, roll follows 30% of body roll for
bikes (that's the whole joy of a bike cam), and a horizon-lock option (pitch follows
terrain slope at 40%).

---

## 8. Locomotion & traversal states

A single state machine; states may be *blended*, not just switched.

```
GROUNDED ─ walk / run / sprint (speed-scaled blend)
   ├→ JUMP (coyote 0.14 s, jump buffer 0.16 s)
   │    └→ AIR ─ land ─ GROUNDED | WATER (splash) 
   ├→ SWIM   (enter when water depth > 0.9 m; exit when depth < 0.6 m — hysteresis)
   ├→ CLIMB  (only on flagged ledges/rocks; Erin-Ijesha, Ogbunike approach)
   ├→ ENTER_VEHICLE (interact radius 2.4 m, 1.1 s clip, camera blends)
   └→ SIT    (benches, keke passenger seat, stools at a buka)
```

Numbers: walk 1.45 m/s, run 4.4, sprint 6.9, swim 1.1, wade 0.7 (drag 0.45),
gravity −22 m/s² (heavier than real, feels better), max fall 55 m/s.

**Slopes**: walkable ≤ 42°, slide 42–56°, blocked > 56°. Move along the slope tangent,
never up the normal — a 3-line clamp that prevents the classic "running up a cliff".

---

## 9. Vehicles

Arcade physics, one shared base. **Not** a physics engine — `cannon`/`rapier` costs
you weeks and buys realism this game doesn't want. Raycast suspension + friction is
enough and it's ~200 lines.

### 9.1 `Vehicle` base class

```
wheels[]   { radius, restLength, stiffness 32000, damping 4200, steer, drive }
each frame, per wheel:
  ray down from attach point, length restLength + radius
  if hit: compression = (restLength - dist) / restLength
          force = stiffness * compression - damping * springVel
  apply along hit normal at attach point
  lateral grip: kill velocity component along wheel right axis, by surface grip
body: chassis rigid-ish integration, roll/pitch faked from suspension asymmetry
```

Grip by surface: asphalt 0.95, laterite 0.72, wet laterite 0.48, grass 0.55,
sand 0.40, water 0.0 (and you sink — boats only).

### 9.2 The fleet (build in this order)

| Vehicle | Why | Character |
|---|---|---|
| **Danfo** (yellow minibus) | the icon. First vehicle to build. | slow, bouncy, big, doors slide, passenger seats are enterable |
| **Keke Napep** (tricycle) | already half-modelled in naija-world; reuse the shape | leans into corners, 3 wheels, rattles |
| **Okada** (motorbike) | the joy. Two-wheeler physics needs lean | lean to 42° from steering input, rider body anim |
| **Korope** (small bus) | variety, same code as danfo | |
| **Speedboat** | river/lagoon traversal | buoyancy: sample 4 hull points, spring to surface, foam by speed |
| **Canoe / Pirogue** | slow, ambient, paddled | player paddles; NPC versions drift |
| **Small prop plane** | pillar-3 payoff, see the whole world | arcade: pitch/roll/yaw + lift curve, no stall modelling |

Boats need **buoyancy, not float-snap**: 4 sample points, each applying upward force
proportional to submerged depth, plus drag. That's what makes a boat feel wet.

### 9.3 Getting in and out

Interact prompt within 2.4 m → 1.1 s `EnterCar` clip → camera blends 0.5 s →
controls swap. Exit reverses. **Always** place the exit point by spherecast to the
driver's door side, so you never exit into a wall or into traffic (and if you would,
exit on the other side).

---

## 10. The world: landmarks are the game

Pillar 3 says far-but-real. So the map is **not** procedural countryside with
nothing in it — it's a handful of authored landmarks connected by generated
countryside. Each landmark is a hand-built mesh + its own micro-systems.

### 10.1 Landmark build order (with what "interactive" means for each)

| # | Landmark | Where | Interactive content | Cost |
|---|---|---|---|---|
| 1 | **Zuma Rock** | Suleja, 9.33 N 7.22 E | climbable base path, village at foot, view of Abuja from the shoulder | L |
| 2 | **Olumo Rock** | Abeokuta, 7.16 N 3.35 E | carved stair route, shrines, market at base, lift | L |
| 3 | **Lekki–Ikoyi Link Bridge** | Lagos, 6.44 N 3.45 E | drive across at golden hour, boats below, toll plaza | M |
| 4 | **Third Mainland Bridge** | Lagos, 6.49 N 3.40 E | long drive, lagoon water, danfos overtaking | M |
| 5 | **Erin-Ijesha Waterfall** | Osun, 7.56 N 4.90 E | swim, the seven-level path, foam, mist particles | M |
| 6 | **Osun-Osogbo Sacred Grove** | Osogbo, 7.75 N 4.55 E | forest walk, shrines, river, drums audio, dusk ritual (ambient NPCs only) | M |
| 7 | **Gurara Falls** | Niger, 9.66 N 7.03 E | cliff walk, swim, viewpoints | S |
| 8 | **Yankari (Wikki warm spring)** | Bauchi, 9.75 N 10.52 E | elephants (rare NPC), warm water swim, savanna biome | M |
| 9 | **Obudu Plateau** | Cross River, 6.39 N 9.38 E | cable car (rideable!), mountain road drive, cold misty biome | L |
| 10 | **Ogbunike Caves** | Anambra, 6.15 N 6.84 E | cave enter with torch at night, echoed audio, bats | M |
| 11 | **Abuja National Mosque / Christian Centre** | Abuja, 9.06 N 7.49 E | landmarks on the skyline, plaza walk | S |
| 12 | **Ikeja / Balogun Market** | Lagos | the dense market: stalls, traders, haggling, generator noise | M |
| 13 | **Idanre Hills** | Ondo, 7.09 N 5.10 E | the 660-step climb (the most-filmed climb in Nigeria) | L |

13 landmarks. That's a real game. Landmarks 1–4 in the first pass.

### 10.2 Between them: generated, not empty

The connective tissue is **biome-driven procedural terrain + OSM streets**, using the
existing `tools/build-city.mjs` pipeline (which already turns OSM into road/building
geometry — reuse it, it works). Six biomes, each with terrain params, ground palette,
tree species, grass density, ambient sound set, and NPC density:

```
lagoon city · savanna · rainforest · plateau/mountain · riverine/delta · coastal beach
```

Above the generated layer sits **the authored layer**: a landmark's mesh is stamped
into the cell manager as a *pinned* feature that generation never overwrites, and the
surrounding cells get a falloff mask so the town around it belongs to it.

---

## 11. NPCs and ambient life — pillar 1, the thing that sells it

This is where Great Big World wins and most indie worlds lose. It is a behaviour
system, not a spawn system.

### 11.1 NPC archetypes (the shipping set)

| Archetype | Behaviour | Signature detail |
|---|---|---|
| **Walker** | A→B along sidewalk graph, pauses at crossings | shoulder-check before turning |
| **Trader** | stands at a stall, gestures, calls out | arms move; a customer must be able to stop and talk |
| **Customer** | walk to stall → idle 4–12 s → leave | |
| **Keke rider** | idles at rank, picks up a waiting NPC, drives a route, drops off | **passengers actually enter and exit** |
| **Okada rider** | weaves, stops for a flag-down | leans through turns |
| **Danfo conductor** | hangs at the door, waves, calls the route | slaps the side of the bus |
| **Smoker** | sits on a wall, smokes | smoke ribbon + ember + occasional drag animation |
| **Sitter** | bench/stool idle groups, chat | face each other, turn to speaker |
| **Crosser** | crosses road off-marking, dodges traffic | the one that makes a road feel Nigerian |
| **Vendor-with-headload** | walks balancing a tray | tray is a physics-free child with lag |
| **Security / guard** | stands, paces small loop, salutes | |
| **Child running** | fast erratic loops | |
| **Elder sitting**, **Tailor sewing**, **Barber cutting**, **Mechanic under car** | static-with-hands-work | hands animate; adds enormous texture for near-zero cost |

### 11.2 Simulation tiers (this is the trick that makes 90 NPCs affordable)

```
tier A  (< 30 m)   full anim, IK, reactions, speech bubbles   ≤ 10 NPCs
tier B  (30–90 m)  anim at 15 Hz, no IK, no reactions         ≤ 28 NPCs
tier C  (90–220 m) frozen pose, billboarded if facing away    ≤ 60 NPCs
```

NPCs *promote/demote* between tiers. On promote, the animation phase is set from the
NPC's accumulated walk distance so a frozen NPC resumes mid-stride, not mid-pose —
this is the detail that stops it looking like a spawn/despawn flicker.

**Determinism**: every NPC is seeded from `hash(cellKey, index)` so the same people
are in the same places when you come back. Nothing worse than a market that empties.

### 11.3 Ambient props (all instanced, all animated cheaply)

- **Generators** — 1 m box, vibrating mesh offset (`sin(t*38)*0.004`), a smoke sprite,
  a hum audio emitter. The defining Nigerian sound.
- **Smoke** — sprite ribbons (not particles upsized): 6 sprites, alpha gradient,
  rising, drifting with wind. Use for cooking fires, generators, exhaust, cigarettes.
- **Chickens** — 6-frame flipbook texture, hop-peck idle, scatter when player within
  2.5 m. Cheapest delight in the world.
- **Birds** — V-formation flocks, 3-instance circle path, flap via vertex shader.
  Lift off when you sprint nearby.
- **Dogs** — sleep in shade, raise head as you pass.
- **Laundry** — lines of cloth, sinusoidal vertex wind.
- **Radio/stereo** — audio only, with a visual speaker cone pulsing.
- **Traffic** — danfos on a spline along OSM roads, horn audio triggered by player
  proximity, brake lights at night.
- **Puddles after rain**, **harmattan dust motes**, **trading umbrellas**, **signposts**,
  **football on a pitch**, **kiosks**.

Each is a small module with `create()`, `update(dt)`, `setTier(tier)`. The cell manager
owns them; they're never in the main render loop's hot path.

---

## 12. Time, weather, audio

- **Clock**: 1 real second = 40 game seconds (a 24-min day). Player can sleep to skip.
- **Weather states**, blended over 45 s: `clear, hazy/harmattan, overcast, light rain,
  heavy rain + thunder, night clear`. Rain = 2 scrolling rain shaders (near/far) + wet
  ground roughness shift + puddle decals + rain audio bed. Lightning = 0.09 s
  `ambient → #cfd8ff` flash + delayed thunder (delay = distance / 340).
- **Audio**: WebAudio, positional. Beds per biome + per time; ducked by shelter.
  Landmark audio signatures (drums at Osogbo, waterfall roar at Erin-Ijesha, traffic
  hum in Lagos). One music track is enough — warm, sparse, ~90 bpm.
- **Audio is 40% of the "alive" feeling and 2% of the code.** Build it early, in M5,
  not at the end.

---

## 13. Persistence

IndexedDB (`naijawide` DB, `saves` store). Schema versioned. Autosave every 20 s and
on cell transition. Store: position/heading, camera mode, appearance, vehicle id+state,
clock, weather seed, discovered landmarks, settings. **Never** store generated cells
(they're a pure function — regenerate them). Save file ≤ 6 KB.

---

## 14. Repo layout

```
dist/
  index.html
  main.mjs                 entry: renderer, loops, wiring
  core/
    renderer.mjs           renderer, tone mapping, resize, post
    time.mjs               clock, day/night keyframes, weather
    input.mjs              keyboard/mouse/gamepad/pointer-lock, action mapping
    debug.mjs              budget HUD, wireframe, cell visualiser (dev only)
  world/
    cells.mjs              chunk manager, worker pool, LOD tiers
    worker-worldgen.mjs    OSM + biome → geometry buffers
    terrain.mjs            heightfield sample fn (shared, deterministic)
    biomes.mjs             6 biome parameter sets
    landmarks/             zuma.mjs, olumo.mjs, bridge.mjs, ... (one file each)
    props/                 instanced prop factories
    water.mjs, sky.mjs, grass.mjs
  char/
    rig.mjs                assets, clone, appearance
    locomotion.mjs         blend tree, IK, state machine
    npc.mjs                archetypes, tier simulation
  vehicles/
    vehicle.mjs            base + suspension
    danfo.mjs keke.mjs okada.mjs boat.mjs plane.mjs
  camera/
    rig.mjs                TP/FP/vehicle rigs
  audio/
    audio.mjs beds, emitters, ducking
  ui/
    hud.mjs, dialogs.mjs, map.mjs
  assets/  (models, clips, textures, atlases)
tools/     (reused from naija-world: build-city, build-cities, build-capitals)
tests/     (headless verification — see §15)
serve.mjs  (static server, port 8801)
```

No build step. `node serve.mjs` and open the tab.

---

## 15. Verification — how each milestone is proven, not claimed

`npm run verify` runs headless (Playwright) and asserts:

1. **no console errors** on boot and after 60 s of simulated input
2. **budget**: `renderer.info.render.calls ≤ 350`, triangles ≤ 1.8 M, JS frame ≤ 4 ms
   (measured over 300 frames after warm-up, 95th percentile)
3. **locomotion**: for each of walk/run/stop, player travels within ±6% of
   `speed × time` (catches foot slide and stutter)
4. **streaming**: walking 400 m fires ≤ 1 long task over 50 ms
5. **determinism**: rebuild cell `("12,-4")` twice → identical vertex count and hash
6. **camera**: never inside geometry over a 300 m scripted path (spherecast assert)
7. **save/load**: state round-trips byte-identical
8. **screenshot diff**: 6 canonical viewpoints, < 2% pixel delta vs the accepted
   baseline (catches "I broke the lighting in an unrelated change")

A milestone is done when `verify` is green. That's the rule that prevents the
naija-world handoff situation.

---

## 16. Coding standards (short, because they matter)

- ES modules, no bundler, no dependencies except `three`.
- **No file over 700 lines.** If it grows, split — `player3d.mjs` at 730 is already
  at the limit and is exactly why it's hard to modify.
- Every module exports a `create...()` returning `{ update(dt), dispose() }`.
- No allocation in the frame loop: pre-allocate vectors, reuse; `_tmp` module-level
  scratch objects (naija-world does this well — keep the habit).
- Frame-rate independent springs only: `1 - Math.exp(-k * dt)`, never `1 - k * dt`.
- Deterministic worldgen: no `Math.random()` outside a seeded PRNG, ever.
- Comment *why*, not what. Constants get a name and live at the top of their file.
- Commit per milestone, to `origin/main`, with the verification output quoted in the
  commit body.

---

## 17. Milestones

Each is one working turn, ends live, ends committed and verified.

| # | Name | Deliverable | Done when |
|---|---|---|---|
| **M0** | Skeleton | repo, server, renderer, toon+rim materials, sky, sun+shadows with texel snap, terrain heightfield, budget HUD, verify harness, walkable capsule | you can stand on a hill at golden hour at 60 fps and `verify` is green |
| **M1** | The body | retargeted mocap, Idle/Walk/Run/Turn×2/Jump×3, blend tree, foot pinning + IK, camera TP with all five feel feedbacks | walking in a circle for 30 s is *pleasant*; no foot slide (verify #3) |
| **M2** | First person + one street | FP rig, arms, TP↔FP blend, one OSM street with ~200 instanced props, buildings, laterite shader, interact prompt | you can walk a real Lagos street in both views; budget holds |
| **M3** | Landmark 1 | Zuma Rock: authored mesh, climbable path, village at foot, skirt silhouette visible from 3 km | you can see it from the village, walk to the shoulder, and it's the same rock |
| **M4** | Wheels | `Vehicle` base, Danfo, Keke, enter/exit, chase cam, surface grip | drive from Zuma to Suleja and back; exit never puts you in a wall |
| **M5** | Life & sound | 10 NPC archetypes, 3-tier sim, generators/smoke/chickens/birds/traffic, positional audio beds | you can stand still in a market for 60 s and just watch |
| **M6** | Water | Sea + river water, swim state, speedboat with buoyancy, canoe | swim across a creek, board a boat, ride it to the other bank |
| **M7** | Sky & air | Full day/night, harmattan + rain + lightning, small plane, Erun-Ijesha waterfall | fly over the waterfall at golden hour in the rain |
| **M8** | Content | Landmarks 2–8, two more cities, saves, map screen, music | 30 minutes of new places to go |

**Mapping to your 8 turns: M0–M7.** M8 onward is the stacking.

---

## 18. Risks

| Risk | Why it bites | Mitigation |
|---|---|---|
| **Draw-call explosion from NPCs** | 60 clothed characters × 6 meshes = 360 calls | capsule-billboard beyond 40 m, merge outfit layers per NPC to 1–2 meshes |
| **Shadow shimmer while walking** | ortho shadow box moving continuously | texel snapping (§4.4) — non-negotiable |
| **Chunk pop** | streaming arrives after you see it | skirt silhouettes, pre-load along velocity, fog curve tuned to 420 m |
| **Mocap acquisition** | you need the clips before M1 is real | you already have a retarget pipeline and an mp4→clip workflow — use it for 20 clips; if a clip is missing, ship `Idle/Walk/Run/Turn×2/Jump×3` and add later |
| **Scope creep from "just one more landmark"** | each is 2–10k lines | landmarks are *data* (`landmarks/*.mjs`) behind one interface; a new one is ~200 lines of shapes + props, not a new system |
| **Turn limits mid-build** | long files, no checkpoint | commit at every green `verify`; each milestone is independently shippable |
| **Copying Great Big World** | style and assets | we take *ambition* (a living world, far horizons), not assets or gear. Everything placed is Nigerian and modelled from references. |

---

## 19. What I need from you

Nothing blocks M0. To keep going I need, eventually:

1. **Clip set** — 20 mocap clips (or tell me to start with 8 and grow).
2. **Landmark preference order** — I default to Zuma → Olumo → Lekki bridge → Third
   Mainland. Say if you'd rather lead with the Sacred Grove or the waterfall.
3. **Feel over fidelity** — I'm choosing arcade vehicles, stylised foliage, no
   physics engine. Say now if you want sim-leaning cars instead.

---

## 20. Immediate next step

M0. Concretely, on the next turn I will:

- create the project skeleton in `dist/` and `tools/`
- write `core/renderer.mjs`, `core/time.mjs`, `core/input.mjs`, `core/debug.mjs`
- write `world/terrain.mjs` (deterministic heightfield) + `world/sky.mjs`
- stand up the toon/rim material factory and the sun rig with texel snapping
- add the verify harness and a green first run
- serve it, show you a live URL of a hill at golden hour, and commit

Then M1 puts the body in it.
