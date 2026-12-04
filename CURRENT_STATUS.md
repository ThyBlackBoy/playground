# CURRENT_STATUS.md — Project Naija World

**Updated:** 2026-12-04  
**HEAD:** `23024a9`  
**Verify Gate:** `8/8 PASS` (`npm run verify`) | `6/6 PASS` (`tests/road-traffic.test.mjs`)

## What Works Well
- **Core Engine & Budgets:** Pure ES Modules (`three@0.187.0`), `draws=1/350` (sandbox), `materials=24/28`, `jsP95=0.7ms/4.0ms`, `longTasks=0`, 4× MSAA post-processing (`ponlai-pipeline.mjs`) with zero black outline artifacts.
- **Lagos Bridges & Lagoon:** Third Mainland Bridge + Adekunle ramps & Lekki–Ikoyi Link Bridge (clear drive-through decks, 48 span-aligned left/right stay cables, worn tire tracks, cat's eyes, weathered jersey barriers) over animated 4-octave PBR lagoon water.
- **Real-Nigeria Streaming:** Live MVT + Overture + AWS DEM streaming across all 36 states + FCT, 17 bundled Lagos tiles, 3D overview map, campuses (UNILAG, LASU, Covenant, Ijagun), Abeokuta Olumo trail, and Third Mainland Night Run + cinematic flight replay.
- **Realism Shaders:** Window specular reflections & parallax room depth on OSM facades, wet-road mirror reflections + animated puddle ripples, 4-octave FBM soft sky clouds, traffic contact shadows & night headlight/taillight pools.
- **Simulation & Audio:** Connected road network with yielding traffic & horns, rigged Nigerian NPCs, spatial lagoon surf + night cricket + rain/wind/crowd audio, modular wardrobe, Naija Phone, multiplayer lobbies & IndexedDB persistence.

## Incomplete / Next High-Priority Gaps
- `env-physics.mjs` still spawns a few stray rigid-body props (ball/cone/bin) near bridge decks.
- Urban streets lack NEPA utility poles/power lines and warm nighttime streetlamp light pools.
- Commercial mainland buildings lack ground-floor shopfront awnings/verandas, and Lagos lacks interactive petrol stations (NNPC/Total).
- NPCs need stronger time-of-day activity cycles and contextual player-proximity Pidgin/English greetings.
- Traffic needs working junction traffic-light phases and Lagos BRT / Okada vehicle variety.
- AI `.glb` landmarks (`abuja-mosque.glb`, `cocoa-house.glb`, `olumo-rock.glb`) total ~28 MB uncompressed.
