// Pure deterministic cell geometry builder shared by Web Workers and the main thread.
//
// Deliberately imports only `./terrain.mjs` (zero Three.js dependency) so worker threads
// start instantaneously and transfer flat Float32Array / Uint16Array buffers zero-copy
// back to the main thread (GAME-DESIGN §4.2, §5.3).

import {
  CELL_SIZE,
  ZUMA_ANCHOR,
  ZUMA_VILLAGE,
  sampleZumaTrail,
  hash3,
  mulberry32
} from './terrain.mjs';

export const TIER0_SEGMENTS = 32;
export const TIER1_SEGMENTS = 16;

// Street anchor in world coordinates: right below the golden-hour spawn hill
// so you can see the hill from Unity Road / Toyin Street and walk between them (§1 Pillar 3).
export const STREET_ANCHOR = Object.freeze({ x: -120, z: 24 });
export const STREET_OSM_OFFSET = Object.freeze({ x: -480, z: -80 });

// sRGB -> linear float RGB helper matching Three.js Color management
function srgbToLinear(hex) {
  const c = (ch) => {
    const s = ch / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [
    c((hex >> 16) & 255),
    c((hex >> 8) & 255),
    c(hex & 255)
  ];
}

const COL_GRASS_LIT = srgbToLinear(0x6aa04a);
const COL_GRASS_MID = srgbToLinear(0x2f6b42);
const COL_EARTH_DRY = srgbToLinear(0xb99a63);
const COL_EARTH_WET = srgbToLinear(0x6b5334);
const COL_LATERITE = srgbToLinear(0x5c6066); // Clean ash-grey asphalt road
const COL_ROAD_LINE = srgbToLinear(0xf4f6f8); // Crisp white center road line
const COL_GRANITE = srgbToLinear(0x7d6b57);
const COL_GRANITE_DARK = srgbToLinear(0x453a2c);

function mix3(out, a, b, t) {
  const u = 1 - t;
  out[0] = a[0] * u + b[0] * t;
  out[1] = a[1] * u + b[1] * t;
  out[2] = a[2] * u + b[2] * t;
}

/** FNV-1a 32-bit hash over a typed array view for deterministic cell verification (§15 #5). */
export function hashFloat32Array(arr) {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 4) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function buildCellData(terrain, cx, cz, segments = TIER0_SEGMENTS) {
  const vertsPerSide = segments + 1;
  const vertexCount = vertsPerSide * vertsPerSide;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(segments * segments * 6);

  const x0 = cx * CELL_SIZE;
  const z0 = cz * CELL_SIZE;
  const step = CELL_SIZE / segments;

  const normScratch = [0, 1, 0];
  const colA = [0, 0, 0];
  const colB = [0, 0, 0];

  let p = 0;
  for (let iz = 0; iz <= segments; iz++) {
    const wz = z0 + iz * step;
    for (let ix = 0; ix <= segments; ix++) {
      const wx = x0 + ix * step;
      const wy = terrain.height(wx, wz);
      terrain.normalInto(wx, wz, normScratch);

      positions[p] = wx;
      positions[p + 1] = wy;
      positions[p + 2] = wz;

      normals[p] = normScratch[0];
      normals[p + 1] = normScratch[1];
      normals[p + 2] = normScratch[2];

      // Slope + elevation + winding laterite road splat (§5.3: painted road on ground shader = 0 draw calls)
      const slope = 1 - Math.max(0, Math.min(1, normScratch[1]));
      const roadWave = Math.sin(wx * 0.0085 + terrain.noise(wx / 180, wz / 180) * 2.2) * 55;
      const roadDist = Math.abs((wz - roadWave) % 260);
      // Secondary laterite connector into the Ikeja street district
      const dxStreet = wx - STREET_ANCHOR.x;
      const dzStreet = wz - STREET_ANCHOR.z;
      const streetRadial = Math.hypot(dxStreet, dzStreet);
      const streetMask = streetRadial < 95 ? Math.max(0, 1 - Math.abs(dzStreet) / 6.5) : 0;
      const zumaTrailDist = Math.hypot(wx - 565, wz - -585) < 185 ? sampleZumaTrail(wx, wz).dist : 999;
      const zumaTrailMask = zumaTrailDist < 9.5 ? Math.max(0, 1 - zumaTrailDist / 9.5) : 0;
      const lateriteMask = Math.max(
        streetMask,
        zumaTrailMask,
        Math.max(0, 1 - roadDist / 4.8) * (slope < 0.22 ? 1 : 0)
      );

      const elevT = Math.min(1, Math.max(0, (wy + 15) / 65));
      mix3(colA, COL_GRASS_MID, COL_GRASS_LIT, elevT);
      if (slope > 0.14) {
        const rockBlend = Math.min(1, (slope - 0.14) * 3.6);
        mix3(colB, colA, COL_EARTH_DRY, rockBlend);
        colA[0] = colB[0]; colA[1] = colB[1]; colA[2] = colB[2];
      }
      if (slope > 0.34) {
        const wetBlend = Math.min(1, (slope - 0.34) * 3.0);
        mix3(colB, colA, COL_EARTH_WET, wetBlend);
        colA[0] = colB[0]; colA[1] = colB[1]; colA[2] = colB[2];
      }
      // Zuma Rock weathered granite: broad bedding planes keyed to height (no vertical
      // smearing), slope-driven shading in the gullies, and warm scrub at the foot.
      const zumaR = Math.hypot((wx - ZUMA_ANCHOR.x) / 170, (wz - ZUMA_ANCHOR.z) / 130);
      const relH = wy - (terrain.villageBaseY || 0);
      if (zumaR < 1.35 && relH > 8) {
        const graniteW = Math.min(1, Math.max(0, (1.35 - zumaR) * 1.4));
        const bedding = 0.5 + 0.5 * Math.sin(relH * 0.17 + terrain.noise(wx / 55, wz / 55) * 1.7);
        const weathered = Math.min(1, Math.max(0, slope * 0.3));
        mix3(colB, COL_GRANITE, COL_GRANITE_DARK, Math.min(1, bedding * 0.4 + weathered * 0.45));
        mix3(colA, colA, colB, graniteW * 0.92);
        if (relH < 30) mix3(colA, colA, COL_GRASS_MID, ((30 - relH) / 30) * 0.32);
      }
      if (lateriteMask > 0.01) {
        const roadEdge = Math.min(1, lateriteMask * 1.45);
        mix3(colB, colA, COL_LATERITE, roadEdge * 0.94);
        colA[0] = colB[0]; colA[1] = colB[1]; colA[2] = colB[2];
        // Crisp dashed white center line along the ash-grey road
        if (lateriteMask > 0.87 && (Math.floor((wx + wz) * 0.16) % 2 === 0)) {
          mix3(colB, colA, COL_ROAD_LINE, 0.85);
          colA[0] = colB[0]; colA[1] = colB[1]; colA[2] = colB[2];
        }
      }

      colors[p] = colA[0];
      colors[p + 1] = colA[1];
      colors[p + 2] = colA[2];
      p += 3;
    }
  }

  let k = 0;
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * vertsPerSide + ix;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }

  const cellSeed = hash3(terrain.seed, cx, cz);
  const rng = mulberry32(cellSeed);
  const trees = [];
  const rocks = [];
  for (let i = 0; i < 16; i++) {
    const tx = x0 + rng() * CELL_SIZE;
    const tz = z0 + rng() * CELL_SIZE;
    // Keep dense trees off the Ikeja street, Suleja village clearing, and Zuma Rock monolith
    if (Math.hypot(tx - STREET_ANCHOR.x, tz - STREET_ANCHOR.z) < 55) continue;
    if (Math.hypot(tx - ZUMA_VILLAGE.x, tz - ZUMA_VILLAGE.z) < 70) continue;
    if (Math.hypot(tx - ZUMA_ANCHOR.x, tz - ZUMA_ANCHOR.z) < 190) continue;
    const ty = terrain.height(tx, tz);
    terrain.normalInto(tx, tz, normScratch);
    const density = terrain.forest(tx, tz);
    const scale = 0.85 + rng() * 0.75;
    const yaw = rng() * Math.PI * 2;
    if (normScratch[1] > 0.88 && density > 0.38) {
      trees.push({ x: tx, y: ty, z: tz, scale, yaw });
    } else if (normScratch[1] > 0.76 && rng() > 0.45) {
      rocks.push({ x: tx, y: ty, z: tz, scale: 0.7 + rng() * 1.1, yaw });
    }
  }

  const hash = hashFloat32Array(positions);
  return {
    key: `${cx},${cz}`,
    cx,
    cz,
    vertexCount,
    triangleCount: segments * segments * 2,
    hash,
    positions,
    normals,
    colors,
    indices,
    trees,
    rocks
  };
}
