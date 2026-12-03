# AI Landmark Models — photo → 3D drop-in slot

Procedural OSM buildings cover the whole country. For HERO landmarks
(Abuja Mosque, Lekki Bridge, National Theatre, NECOM, Kano Palace, ...),
a photo-generated model beats procedural every time. This folder is the slot.

## How to add one (5 minutes per landmark)

1. **Grab reference photos** — Google Maps / Street View / field photos of the
   landmark. Front + side + 3/4 angle is enough (2–4 screenshots).
2. **Image-to-3D** — feed them into any of: Meshy, TripoSR/Tripo AI, Stability
   AI 3D, Rodin, Spline AI. Export as **.glb**.
3. **Name it by hero id** and drop it here:
   - `abuja-mosque.glb`, `lekki-bridge.glb`, `national-theatre.glb`,
     `necom-marina.glb`, `ikoyi-tower.glb`, `kano-palace.glb`
4. **Done** — the game auto-loads it at its real GPS (scaled to height) instead
   of the procedural build. No code changes. Missing file = procedural fallback.

## Tips from what works in-game

- Keep models under ~2 MB (LOD0 only shows within 4.5 km; the loader has
  `_lod0/1/2` variants support — export decimated copies as
  `{id}_lod1.glb`, `{id}_lod2.glb` for free distance scaling).
- Y-up, meters scale. The loader auto-normalizes height via `aiH` anyway.
- Vertex colours or a single 1K texture max — keeps the 28-material budget safe.
- New landmark? Add one line to `HERO_SPECS` in
  `dist/world/landmarks/nigeria-heroes.mjs` with its real lat/lng.

## Priority list (most visible first)

1. National Theatre Lagos (most photographed, most iconic silhouette)
2. Abuja National Mosque (dome + minarets read badly as boxes)
3. Third Mainland / Lekki-Ikoyi pylons (already procedural — AI cables win)
4. Kano Emir Palace gate (earthen texture impossible procedurally)
5. Cocoa House Ibadan, NECOM Marina, Olumo Rock pavilion
