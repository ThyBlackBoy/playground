# GAME_VISION.md — Project Naija World (Great Wide Naija)

## Vision
Build an ambitious, browser-native, open-world Nigerian life simulation starting with Lagos and spanning all 36 states + FCT Abuja. Players explore authentic Nigerian neighbourhoods, drive Danfos, Kekes, and boats across real GPS roads and bridges, fly over real terrain and skylines, interact with living NPCs following daily routines, and experience everyday Nigerian culture — all running smoothly in pure ES Modules + Three.js (`three@0.187.0`) with zero bundler.

## Core Design Pillars
1. **Unmistakably Nigerian Identity:** Real GPS geography (Lagos Island, VI, Ikoyi, Lekki, Third Mainland Bridge, Oshodi, Ikeja, Yaba, Surulere, Abeokuta, Ibadan, Abuja, Kano, Port Harcourt), Nigerian architecture (GeePee tanks, DStv dishes, shopfront awnings, yellow-black curbs, NEPA poles, NNPC/Total petrol stations), and authentic street life.
2. **Living Open-World Simulation:** Autonomous road traffic with yielding/horns/signals, NPCs with time-of-day routines and contextual Pidgin/English dialogue, dynamic weather (Harmattan, tropical rain, golden hour, night), and spatial ambient soundscapes.
3. **Web-Native Photorealism Within Strict Budgets:** Visual depth through lighting, PBR shaders, reflections, animated lagoon water, soft atmospheric clouds, weathering, and GPU instancing — never raw polygon bloat.
4. **Non-Negotiable Engineering Budgets:**
   - Draw calls `<= 350`
   - Triangles `<= 1.8 M`
   - Unique cached materials `<= 28`
   - JS frame time `p95 <= 4.0 ms`, `longTasks = 0`
   - Pure ES Modules, zero per-frame heap allocations, seeded PRNG, `8/8 npm run verify` green on every commit.
