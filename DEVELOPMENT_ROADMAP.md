# DEVELOPMENT_ROADMAP.md — 100+ Web Realism & Living Nigeria Upgrades

Status key: `[x]` Implemented & verified | `[~]` In progress / partial | `[ ]` Planned

## A. Water, Sky, Atmosphere & Lighting (1–15)
1. [x] 4-octave animated PBR Lagos Lagoon & coastal water shader (Fresnel reflections + sun sparkle)
2. [x] Coastal sea-level lagoon/ocean water plane scoped to Lagos Lagoon, Five Cowries Creek & VI/Lekki
3. [x] Physically-based Rayleigh/Mie atmospheric scattering sky dome
4. [x] 4-octave self-shadowed FBM soft procedural cumulus clouds in Real Nigeria mode
5. [x] Golden-hour, Harmattan haze, tropical rain, and night-cycle lighting transitions
6. [x] Shadow-map texel snapping (`±42 m`, 2048px) for shimmer-free walking shadows
7. [x] Wet-road mirror reflections & animated concentric raindrop puddle ripples
8. [ ] Multi-cascade shadow maps (2–3 cascades: crisp 0–35 m near player, soft 35–300 m skyline)
9. [x] Shoreline & bridge-pier animated water foam collars where piers meet the lagoon
10. [x] Dynamic cloud shadows drifting slowly across terrain and lagoon water
11. [ ] Volumetric-style golden-hour sun shafts through Ikoyi/VI towers and bridge pylons
12. [ ] Real-time moon disc + moonlit water reflection track at night
13. [ ] Heat-shimmer mirage effect over midday asphalt on Third Mainland & Kano roads
14. [ ] Lightning flash illumination that briefly lights up clouds, wet roads & building facades
15. [ ] Local harbour/lagoon morning mist hovering low over Makoko and Five Cowries Creek at dawn

## B. Architecture, Materials & Surface Realism (16–32)
16. [x] OSM building class identity (churches/mosques gabled rust, trade glass, sheds metal)
17. [x] Packed ARM PBR textures (AO, Roughness, Metalness) + normal maps on walls, roofs & asphalt
18. [x] Building window specular sky/sun reflections & subtle interior parallax depth shader
19. [x] Nigerian rooftop clutter (GeePee tanks on steel stands, AC condensers, DStv dishes, masts)
20. [x] Luxury island villa finish (parapet rings, balcony slabs, glass railings in Lekki/VI/Ikoyi)
21. [x] Ground-contact ambient occlusion darkening at base of walls & bridge piers
22. [x] AI 3D landmark `.glb` drop-in slot with normalized PBR roughness/metalness
23. [x] Ground-floor Lagos shopfront awnings/verandas on commercial mainland buildings
24. [x] Nigerian petrol stations (NNPC/Total canopies, fuel pumps, price pylons, interactive refuel)
25. [ ] Gated residential compound perimeter walls with security gatehouses & barbed wire trim
26. [ ] Weathering decals: rain-streak staining under eaves, faded paint & poster patches on walls
27. [ ] Recessed 3D window frames & balconies on LOD0 hero commercial buildings
28. [ ] Distinct regional palettes: Lagos coastal concrete, Ibadan rust-brown roofs, Kano mud-ochre
29. [ ] Offline mesh simplification/compression for AI `.glb` landmarks (28 MB -> ~4 MB)
30. [ ] Enterable ground-floor Nigerian interiors (provision shop, buka/restaurant, barber, church/mosque)
31. [ ] Exterior night window emission variation (warm living rooms, cool office floors, random unlit)
32. [ ] Reflective glass curtain-wall skybox probe updates per time-of-day

## C. Roads, Bridges & Lagos Infrastructure (33–48)
33. [x] Photo-accurate Third Mainland Bridge + Adekunle curved interchange ramps
34. [x] Lekki–Ikoyi Link Bridge cable-stayed Y-pylon with 48 span-aligned left/right stay cables
35. [x] Clear drive-through bridge decks (plinth below deck, A-frame legs outside roadway)
36. [x] Worn twin tire-track lanes, expansion-joint seams & amber cat's-eye studs on bridges
37. [x] Weathered black-and-white Lagos concrete jersey barriers
38. [x] Paved road & bridge grass masking (zero grass poking through asphalt)
39. [x] Stray street-prop & culture-pack exclusion on highway bridge decks
40. [x] Paved sidewalks & yellow-black Nigerian curbs on all real roads
41. [x] GPU-instanced NEPA utility poles & sagging overhead power lines along urban streets
42. [x] Warm additive nighttime streetlamp light pools under bridge & expressway lamps
43. [ ] Overhead Lagos highway gantry signs with real route names (Ikeja / Island / Oworonshoki / Lekki)
44. [ ] Concrete street drainage gutters & pedestrian culvert slabs along mainland roads
45. [ ] Speed bumps (sleeping policemen) with painted yellow/black stripes on estate & campus roads
46. [ ] Pedestrian zebra crossings & BRT dedicated lane markings on Ikorodu Road / Oshodi
47. [ ] Lagos bus-stop lay-bys & blue BRT shelter bays with route boards
48. [ ] Bridge pier concrete fenders & lagoon navigation marker buoys under Third Mainland

## D. Traffic, Vehicles & Driving Physics (49–64)
49. [x] Connected road network graph with T-junctions, tile seams & at-grade crossings
50. [x] Yielding traffic that stops for players/NPCs and honks before resuming
51. [x] Glossy PBR painted bodies & reflective glass on live traffic vehicles
52. [x] GPU-instanced dark contact shadows under every moving traffic vehicle
53. [x] Nighttime additive headlight beams & red taillight glow pools on live traffic
54. [x] OBB vehicle collisions, suspension roll/pitch & bridge expansion-joint road thump
55. [x] Speed-reactive camera FOV in vehicle chase & cockpit modes
56. [x] Working junction traffic lights (red/amber/green phases that stop & release traffic queues)
57. [x] Blue Lagos BRT buses & nimble Okada motorcycles in the live traffic fleet
58. [ ] Dynamic brake-light flare when traffic vehicles slow down or stop in go-slow
59. [ ] Turn-signal blinkers on traffic vehicles before turning at junctions
60. [ ] Exhaust puff particles from Danfos & trucks when accelerating from a stop
61. [ ] Tire spray mist behind vehicles when driving on wet rainy roads
62. [ ] Working vehicle headlights & interior dashboard gauges in first-person cockpit view
63. [ ] Honk reaction: nearby pedestrians step aside & jammed Danfos honk back
64. [x] Lagoon wooden Makoko canoes & Lagos Ferry (LAGFERRY) commuter boats moving on water

## E. Living NPCs, Daily Routines & Nigerian Street Life (65–78)
65. [x] Rigged Nigerian NPC archetypes (Danfo driver, Agbero, Market Mama, LASTMA, Senator, Chief, Youth)
66. [x] Solid NPC & animal collision solvers (no walking through people)
67. [x] Rain gear & umbrellas for NPCs during tropical rain
68. [x] Time-of-day NPC activity cycles (morning rush, midday market, evening suya, quiet night)
69. [x] Player-proximity NPC awareness (turn toward player + contextual Pidgin/English greetings)
70. [ ] Sidewalk-following pedestrian pathing & zebra-crossing waiting behaviour
71. [ ] Active street hawkers weaving between slow Third Mainland / Oshodi traffic with gala & water
72. [ ] LASTMA traffic officers directing junctions with hand gestures
73. [ ] Bus-stop boarding queues where NPCs wait for and board arriving Danfos/BRTs
74. [ ] Street vendor stalls with animated grilling, serving & customer idle chats
75. [ ] Church/mosque gathering crowds on Sunday mornings & Friday afternoons
76. [ ] Campus student groups walking & chatting at UNILAG, LASU, Covenant & Ijagun
77. [ ] Makoko stilt-village fishermen paddling & mending nets along the lagoon edge
78. [ ] Wildlife realism: soaring lagoon gulls/kites, stray dogs, goats & Agama lizards basking on walls

## F. Character, Gameplay Depth & Everyday Life Loops (79–90)
79. [x] Full-body mocap locomotion (walk/run/sprint/jump/dance) + modular 3D wardrobe room
80. [x] Sky-drop, wingsuit, parachute, supersonic boost & Third Mainland Night Run replay
81. [x] Naija Phone directory, GPS map, radio, photo mode & multiplayer lobbies/emotes
82. [ ] Interactive Petrol Station refueling & Danfo/Keke service interaction
83. [ ] Interactive Food Spots (Suya, Bole, Amala, Jollof) that restore sprint stamina & grant buffs
84. [ ] Danfo Driver / Conductor side-hustle loop: pick up & drop off passengers between real stops for Naira
85. [ ] Dispatch Rider (Okada/Keke) delivery missions across real Lagos districts
86. [ ] Landmark Photography Journal: snap iconic Nigerian landmarks in Photo Mode to stamp Naija Passport
87. [ ] Player stamina & hydration meter tied to sprinting, swimming & street food
88. [ ] Enterable apartments/safe-houses with wardrobe & time-skip sleep bed
89. [ ] Dynamic weather forecast & live traffic alerts in the Naija Phone app
90. [ ] Real-time multiplayer vehicle passenger riding (hop into a friend's Danfo or helicopter)

## G. Audio, Performance, Streaming & Polish (91–102)
91. [x] Procedural WebAudio wind rush, sonic boom, thunder, rain patter, street murmur & horns
92. [x] Spatial coastal lagoon surf swell & dry-night tropical cricket ambience
93. [x] Hardware 4x MSAA post-processing pipeline (removed artifact-prone SMAAPass)
94. [x] Dynamic resolution scaling, gated tile streaming & ~20 Hz minimap redraws
95. [x] Engine RPM pitch synthesis for drivable Danfo, Keke, Boat & Helicopter
96. [x] Surface-dependent footsteps (asphalt tap, dirt crunch, wet puddle splash, wooden jetty creak)
97. [ ] Distance-attenuated roadside Afrobeats speakers outside Lagos shops & lounges
98. [ ] Adaptive LOD distance scaling based on live FPS telemetry (keeps 60fps on Intel UHD & mobile)
99. [ ] IndexedDB tile & elevation cache for instant repeat loads of visited Nigerian cities
100. [x] Smooth fade-in dithering on newly streamed OSM building tiles (eliminates pop-in)
101. [ ] Automated multi-district visual regression tests (Third Mainland, Lekki, Oshodi, Abuja, night, rain)
102. [ ] Clean mobile touch HUD ergonomics & gamepad controller support
