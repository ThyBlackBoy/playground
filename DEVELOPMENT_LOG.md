# DEVELOPMENT_LOG.md — Project Naija World

## 2026-12-03 — Bridge & Visual Artifact Fixes
- **`95b9633`**: Fixed `latLngToLocal` `out` parameter in `dist/world/geo.mjs`; lowered Lekki–Ikoyi pylon plinth below water datum, widened A-frame legs outside 18 m deck, and aligned all 48 stay cables symmetrically to left/right outer parapets (`±8.85 m`); moved `lekki-ikoyi-bridge` billboard off roadway and fixed sparse-array double comma in `city-life-venues.mjs`. Verified `8/8 PASS` + visual Playwright checks.
- **`ef4dd0a`**: Removed `SMAAPass` from `dist/core/ponlai-pipeline.mjs` (retaining hardware 4× MSAA) to eliminate black jagged outline artifacts on Windows GPUs. Verified `8/8 PASS`.

## 2026-12-04 — Web Realism Waves 1 & 2
- **`d6d650f`**: Upgraded Lagos Lagoon PBR water shader + scoped coastal water plane (`live-tile-materials.mjs`, `live-tiles.mjs`); masked grass off bridges & paved roads (`features-hub.mjs`, `grass.mjs`); added bridge tire-track weathering, expansion joints, cat's eyes & barrier grime (`bridges.mjs`); added GPU-instanced traffic contact shadows & night headlight/taillight pools (`live-traffic.mjs`); added 4-octave FBM soft clouds in Real Nigeria sky (`sky.mjs`); expanded Nigerian rooftop clutter (`building-details.mjs`) and normalized AI `.glb` PBR lighting (`nigeria-heroes.mjs`). Verified `8/8 PASS` + `6/6` road-traffic tests.
- **`23024a9`**: Cleared stray street props & culture-pack fountains/stalls off bridge decks (`street-props.mjs`, `exp-culture-pack.mjs`); upgraded live traffic to glossy PBR materials; added window specular reflections & parallax interior depth + wet-road mirror reflections & animated puddle ripples (`renderer.mjs`); added coastal lagoon surf & night cricket ambient audio (`audio.mjs`); added bridge expansion-joint suspension thump (`vehicle.mjs`). Verified `8/8 PASS` + `6/6` road-traffic tests.

## 2026-12-04 — Autonomous Sprint (Living Lagos & Infrastructure)
- **Permanent Docs Created:** `GAME_VISION.md`, `DEVELOPMENT_ROADMAP.md` (102-item Web Realism & Living Nigeria roadmap), `CURRENT_STATUS.md`, `BUG_TRACKER.md`, `DEVELOPMENT_LOG.md`, `NEXT_TASKS.md`.
- **Bridge Cleanup & Urban Infrastructure:** Hid `env-physics.mjs` rigid-body props on bridge decks (`terrain.isBridgeAt`); added sagging overhead NEPA power lines (`LineSegments`) and additive nighttime streetlamp light pools (`lampPoolInst`) in `dist/world/live-traffic.mjs`.
- **Nigerian Architecture & Petrol Stations:** Added ground-floor Lagos shopfront awnings/verandas on LOD0 mainland commercial buildings (`building-details.mjs`); created `dist/world/naija-fuel-stations.mjs` with 4 interactive NNPC/TotalEnergies/Mobil petrol stations (Oworonshoki/3MB approach, Ikeja Allen, Lekki Phase 1, Abuja Wuse II).
- **Living NPCs & Traffic Simulation:** Upgraded `naija-assigned-life.mjs` with time-of-day activity cycles (night market quiet-down), proximity turn-to-player, weather/time-aware Pidgin/English greetings, and bridge exclusion; added deterministic 24 s NS/EW junction traffic-light phasing (`isJunctionRedLight`) in `traffic-driving.mjs` + Blue Lagos BRT buses & Okada motorcycles in `live-traffic.mjs`.
- **Verification:** `tests/road-traffic.test.mjs` **7/7 PASS** (added traffic-light phase test), `npm run verify` **8/8 PASS** (`jsP95=0.6ms/4.0ms`, `materials=24/28`, `longTasks=0`, `maxDelta=0.00%`).

## 2026-12-04 — `/goal` Autonomous Sprint (Charlie Great Big World + Lagos Life Core)
- **Flight & Traversal Magic:** Added Proximity Flying Thrill (`charlie-aerial-pack.mjs`: < 14 m AGL fast triggers camera micro-shake + `+₦400` bonuses), `0.25×` Cinematic Slow-Mo toggle (`T`), Live Lagos Time WAT UTC+1 sync (`Shift+L`), and "Share My Spot" deep-link URL copy (`Shift+U`) + boot parser (`?lat=&lng=&hour=&name=`) in `dist/main.mjs`.
- **World & Visual Polish:** Added smooth building tile rise-in easing (`live-tile-pool.mjs`), drifting cloud shadows on Lagos Lagoon (`live-tile-materials.mjs`), and translucent water-line foam collars around lagoon bridge piers (`bridges.mjs`).
- **Audio Realism:** Added procedural 4-gear Engine RPM pitch synthesis (Danfo diesel, Keke 2-stroke, Boat, Helicopter) and surface-aware footsteps (asphalt, hollow concrete bridge, wet puddle splash, dirt/grass) in `dist/audio/audio.mjs`.
- **Living Lagos Water & Landmark Collectibles:** Created `dist/world/lagoon-boats.mjs` (10 Makoko wooden canoes, 4 LAGFERRY commuter boats, and 5 hidden landmark rooftop discovery flags at National Theatre, NECOM House, Lekki Pylon, Cocoa House & Olumo Rock — 3 draw calls, 0 new cached materials).
- **Lagos Life Hustle Core & Viral Sharing:** Created `dist/world/lagos-life-hustle.mjs` (Mainland-to-Island living tiers, periodic NEPA Blackout & Lagos Plot-Twist 2-choice cards, 1-click Shareable Lagos Life Card PNG via `Shift+K`) and `dist/ui/clip-recorder.mjs` (10-second WebM stunt clip recorder via `Shift+R`).
- **Verification:** `tests/road-traffic.test.mjs` **7/7 PASS**, `npm run verify` **8/8 PASS** (`materials=24/28`, `jsP95=0.9ms/4.0ms`, `longTasks=0`, `maxDelta=0.04%`), visually verified spotless bridges, silky lagoon water, pier foam collars, and Makoko canoes.

## 2026-12-04 — `/goal` Autonomous Sprint 2 (Civic Architecture, Expressway Gantries, Brake/Exhaust Polish & 3D Hustle Gigs)
- **Nigerian Civic & Residential Kits (`dist/world/naija-civic-kit.mjs`):** Added 1-draw-call merged kits (0 new materials) for Gated Residential Compounds (Magodo GRA, Festac Town), Teaching Hospitals (LASUTH Ikeja, LUTH Idi-Araba), and Secondary Schools (King's College Lagos Island, Queen's College Yaba), wired into `city-life-venues.mjs`.
- **Overhead Lagos Expressway Gantry (`dist/world/bridges.mjs`):** Added `buildHighwayGantry` spanning cleanly outside Third Mainland Bridge's 32 m deck (`7.4 m` clear height) with crisp Nigerian green-white-yellow route signage (`A1 · THIRD MAINLAND BRIDGE (11.8 KM)`).
- **Dynamic Traffic Polish (`dist/world/live-traffic.mjs`):** Added GPU-instanced crimson brake-light flares (`brakeInst`) when vehicles slow/stop in go-slow or at red lights, plus animated Danfo exhaust / wet-road tire spray puffs (`puffInst`).
- **Playable 3D Lagos Life Hustle Gigs (`dist/world/lagos-life-hustle.mjs` + `tests/lagos-life.test.mjs`):** Added `Shift+H` active 3D Lagos Hustle Gigs with glowing GPS destination beacon pillars, `+₦4,000–₦6,500` rewards, and automatic Mainland-to-Island Living Tier upgrades (`Agege Self-Contain` → `Banana Island Oga`).
- **Verification:** `tests/road-traffic.test.mjs` + `tests/lagos-life.test.mjs` **9/9 PASS**, `npm run verify` **8/8 PASS** (`materials=24/28`, `jsP95=0.6ms/4.0ms`, `longTasks=0`, `maxDelta=0.09%`).

## 2026-12-04 — Social Hubs, GTA Fleet (Boxer Okada, Yellow Maruwa, Luxury SUV), Executive Aircraft & Racing/Owambe/Crews
- **Photo-Matched Nigerian Fleet & GTA Vehicle Grabbing:**
  - Created `dist/vehicles/okada.mjs` (Red Bajaj Boxer Okada matching user photo: crimson tank, chrome headlight & amber indicators, telescopic forks, finned silver engine, chrome exhaust, leaning physics).
  - Upgraded `dist/vehicles/keke.mjs` to match user's Yellow Lagos Maruwa photo (dark headlamp grille, yellow front fender, matte black draped canvas soft-top, tubular grab bars & seats).
  - Created `dist/vehicles/luxury-suv.mjs` (Obsidian Lekki G-Class Executive SUV with chrome slatted grille, LED DRL halos, tinted glass, spare-tire carrier, 112 km/h racing pace).
  - Wired GTA-style grabbing of any passing Lagos traffic car (`E` key near traffic) in `dist/main.mjs`.
- **Refined Luxury Aircraft (`dist/char/air-vehicles.mjs`):** Upgraded Bush Plane, Supersonic Eagle Jet, and Mid-Air Chopper to tapered pearl-metallic fuselages, swept wings with winglets, twin turbofan pods, tinted glass canopies, red/green nav lights & blue-cyan afterburners.
- **Photo-Referenced Social Hubs (`dist/world/naija-social-hubs.mjs`):** Built Freedom Park Lagos (brick prison arches, fish pond + timber bridge, amphitheatre, obelisk), Ikeja City Mall (glass atrium, skylight spine, Shoprite/Silverbird fascia, parking forecourt), and Elegushi Royal Beach (golden sand, breakwater boulders, stilt cabanas, thatch bars & beach stage).
- **Racing, Owambe Parties & Crews (`dist/world/naija-social-race.mjs`):** Added 3 checkpoint races (`Shift+1` Third Mainland Drag, `Shift+2` Lekki–Ikoyi Sprint, `Shift+3` Lagoon Boat Race) with route records, Owambe Party Host (`Shift+O`) with 3D Naira money-spraying, and 4 Lagos Crews (`Shift+C`) with district control points.
- **Verification:** `tests/road-traffic.test.mjs` + `tests/lagos-life.test.mjs` **10/10 PASS**, `npm run verify` **8/8 PASS** (`materials=24/28`, `jsP95=1.8ms/4.0ms`, `longTasks=0`, `maxDelta=0.35%`).

## 2026-12-05 - Epic 1: dry pedestrian movement
- Preserve streamed water rings for gameplay, including island holes, and combine them with the Lagos coastal fallback. Ambient and assigned citizens, stall actors, the Agbero chase and the ground tag bot now reject wet placements or steps. Vehicle shoves also respect the shoreline.
- Added a regression for polygon holes, offshore spawns and shoreline sliding. Reused coordinate scratch storage in the DEM query path.

## 2026-12-05 - Epic 1: directional vehicle impacts
- Reused OBB contact normals for relative-speed impulses with class-based masses. Glancing motion survives a scrape, barriers rebound the car, and traffic receives a bounded displacement before recovering its lane.
- Added suspension and camera feedback plus a rate-limited procedural crunch and horn for strong player impacts. Added wall-normal and momentum/restitution regressions.
- Remaining Epic 1 work: predictive pedestrian avoidance, stumble feedback and impact skid/smoke in a live street test.

## 2026-12-05 - Epic 1: pedestrian evasions and impact feedback
- Nearby ambient citizens predict approaching road vehicles and sidestep through the dry-land solver. Contact adds a brief stumble to ambient and assigned citizens, with a cooldown on the player warning and horn.
- Strong impacts reuse the existing dust pool for tyre puffs. Added approach, retreat, slow-speed and stacked-road avoidance regression cases.
- Reference review: sampled all five posts. The PH Lifestyle post supplied a still. Use layered curb/detail zones, time-dependent water glints, readable vehicle silhouettes, terrain-scale vistas and warm lighting around separate furnished room zones as benchmarks for original Nigerian scenes.

## 2026-12-05 - Epic 2: island-aware shoreline meshes
- Triangulate streamed water multipolygons with their island holes, so gameplay water coverage and visible water agree. Preserve the existing water material and tile draw count.
- Added a regression for separate exterior rings and an interior island. Surf, depth tint and water entry effects remain in progress.

## 2026-12-05 - Epic 2: surf on mapped banks
- Added two travelling foam crests and nearshore colour on real polygon banks, with stronger ocean surf and calmer inland/lagoon ripples. Ribbons skip clipped tile edges and merge into each tile water mesh with capped detail and no added draw calls or cached materials.
- Regression checks cover tile clipping and the ribbon budget. Unit suite 17/17, game verification 8/8.

## 2026-12-05 - Epic 2: mapped boat buoyancy
- Share the rendered water height with the boat and jet ski. Add position-dependent bob, pitch and roll, with shoreline sliding and reduced dry-ground launch speed.
- Preserve sandbox boat handling and add regressions for water height, blocked land crossings and re-entry.

## 2026-12-05 - Epic 2: player water traversal
- Replaced the coastal elevation heuristic with mapped surface and support-height checks. Shallow water slows footsteps; deep water supports the character with a procedural swim stroke. Bridge decks stay dry.
- Added water-entry audio and depth-band hysteresis. Regression cases cover bridge clearance, mid-air travel and the swim-to-wade transition.

## 2026-12-05 - Epic 2: water impacts and flooded road grip
- Added a single bounded instance pool for spray, entry rings and moving wakes. It stays off until contact and clears on map-origin changes.
- Flooded roads now reduce grip and driving speed based on depth below the mapped water plane, without affecting bridge decks above it. Unit coverage checks splash growth, capacity and expiry.

## 2026-12-05 - Epic 2: wet Atlantic beach surfaces
- Rasterize landward strips from Ocean/Sea shoreline edges on near tiles. Darken the existing satellite sand and add a grazing-angle sheen as each wash reaches shore, without an overlay draw call.
- Keep masks across tile upgrades, account for their bytes, and dispose them on eviction. Unit coverage checks inland falloff and excludes artificial tile boundaries.

## 2026-12-05 - Epic 2: mapped coast destinations
- Share seven coastal stops between map search and City Life. Check landward anchors against the game water polygons and replace old flat water/sand props with dry-side shelters and viewpoints.
- Split Ibeno from inland Ibom Plaza and add Lekki and Finima. Retain Kuramo as a historic shore and give Eko Atlantic a separate landfall at the present seawall.
- Geographic references: [Lagos beach survey](https://www.longdom.org/pdfdownload.php?aid=100591&download=open-access%2Fspatial-assessment-of-the-textural-characteristics-and-sorting-of-beach-deposits-on-the-barrier-lagoon-coastal-complex-lagos-niger-2381-8719-1000334.pdf), [Great Wall of Lagos](https://ekoatlantic.com/about/facts), [Bonny Explorer](https://explorer.discoverbonny.com/places/finima-beach), [Tarkwa Bay](https://www.wikidata.org/wiki/Q25042468), [Ibeno field survey](https://archive.mundusmaris.org/images/stories/projects/2018/WOD2018/Winners/EN_CalabarUnivTeam_21-24ys_Nigeria.pdf).

## 2026-12-05 - Epic 3: executive sedan and phone garage
- Built the Marina Executive V12 with original lofted bodywork, clearcoat, grille slats, LED strips, rotating alloy spokes and fixed calipers. It uses the common driving, suspension, crash and water response systems and a dedicated engine tone.
- Added Phone Garage summons for the Marina V12 and existing G-Class. Check solid ground and nearby vehicles before parking. Hidden models no longer offer a driving prompt.
- Reviewed the [Khronos CC0 Toy Car](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar), [Kenney CC0 Car Kit](https://kenney.nl/assets/car-kit), and [Quaternius CC0 Cars Pack](https://quaternius.com/packs/cars.html). The original batched mesh keeps the required silhouette and avoids a runtime asset download.

## 2026-12-05 - Epic 4: Lagos street furniture (Roadmap #44–47)
- Added batched street detail per streamed tile: zebra bars on wider streets, drainage grate collars on Lagos gutters, and blue-roofed bus-stop shelters with benches on arterial roads.
- Painted striped sleeping policemen on estate/campus streets, capped at eight per tile. A spatial index streams with tile residency; vehicles scrub speed and kick the suspension/body on crossing, with a short debounce.
- Verified in-browser at Ikeja: one street-detail mesh with 1,344 painted vertices, eight registered bumps, correct hit/miss lookup and terrain hook. All 28 unit tests pass and no page/shader errors appeared.

## 2026-12-05 - Epic 5: active street life (Roadmap #71, #73)
- Bus bays now stream their positions with the tile data. Up to three nearby shelters seed a four-to-six-person boarding queue, a tray vendor under a parasol and a patrolling hawker.
- The queue shuffles toward the kerb and boards on a 4-second cycle; hawkers approach the player and award ₦350/30 XP for a suya/zobo purchase once every 45 seconds. All figures are five instanced meshes.
- Verified live in Ikeja: six figures, four in a queue, one hawker, no page/shader errors. All 32 unit tests pass.

## 2026-12-05 - Epic 6: roadside Afrobeats speakers (Roadmap #97)
- Exposed city-life venue positions and placed instanced speaker cabinets/horns outside 16 qualifying Lagos food, market, shopping, business and nightlife venues.
- Added a synthesized kick/hat/mallet beat with square-law attenuation over 34 m. Only the two nearest audible venues play; cabinets pulse in time. Audio cost is flat and the pack hides with canonical/photo mode.
- Verified at Ikeja City Mall: 16 venues, 32 cabinets, beats scheduled at 8.5 m with volume 0.073. All 36 unit tests pass and no page/shader errors appeared.

## 2026-12-05 - Epics 1–6 final regression gate
- `node tests/verify.mjs`: 8/8 browser checks PASS — no console errors, frame budget (1 draw / 1.8M tris / 1 ms p95), locomotion, streaming/sky-drop, deterministic cells, camera clearance, persistence and 0.35% max screenshot delta.
- `node --test tests/*.test.mjs`: 36/36 unit tests PASS. All six epics committed locally; no push performed.
