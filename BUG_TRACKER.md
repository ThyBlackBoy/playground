# BUG_TRACKER.md — Project Naija World

## Recently Resolved
- **[FIXED `95b9633`]** `latLngToLocal(lat, lng, origin, out)` ignored `out`, collapsing Olumo Rock, Lekki–Ikoyi pylon/cables, and all 150 city venues onto `(0, 0)` in the middle of Third Mainland Bridge.
- **[FIXED `95b9633`]** `buildLekkiPylon` sampled `bridgeAwareHeight` instead of water datum, lifting the concrete foundation plinth onto the roadway and floating all 48 stay cables 12 m above the deck.
- **[FIXED `95b9633`]** Stray double comma (`,,`) in `LAGOS_LIFE_VENUES` (`city-life-venues.mjs`) caused `TypeError` on real-Nigeria venue rebuilds.
- **[FIXED `ef4dd0a`]** `SMAAPass` running on HDR `HalfFloatType` MSAA target before `OutputPass` produced pure black stair-stepped outline artifacts on high-contrast edges.
- **[FIXED `d6d650f`]** Grass blades poked through bridge decks and paved roads in Real Nigeria mode.
- **[FIXED `23024a9`]** Street props & culture pack (fountains, suya stalls, traffic lights, cones) spawned directly on highway bridge decks.
- **[FIXED `23024a9`]** Repeating oval foam dots appeared on Lagos Lagoon water from high altitude.

- **[FIXED]** `dist/world/env-physics.mjs` rigid-body props (ball, cone, bin) hidden on highway bridge decks (`terrain.isBridgeAt`).

## Open Issues
- **[OPEN · Low]** Olumo Rock exists in both `nigeria-heroes.mjs` (`7.1482, 3.3438`) and legacy `nigeria-extra.mjs` (`7.1667, 3.3489`).
- **[OPEN · Low]** Three Hunyuan3D `.glb` landmarks (`abuja-mosque.glb`, `cocoa-house.glb`, `olumo-rock.glb`) are ~28 MB uncompressed; offline mesh simplification recommended.
- **[OPEN · Low]** `dist/main.mjs` and `dist/world/city-life-venues.mjs` exceed the 700-line soft ceiling; new additions should live in clean dedicated modules.
