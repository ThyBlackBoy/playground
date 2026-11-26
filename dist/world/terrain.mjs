// Deterministic heightfield for Great Wide Naija.
//
// Everything here is a pure function of (seed, x, z) and deliberately has no
// three.js import: the worldgen workers, the main thread and the Node tests all
// sample *exactly* the same ground, which is what lets a cell be thrown away and
// rebuilt identically (verify check #5) and lets the horizon skirt share the real
// silhouette of the hills and landmarks (GAME-DESIGN §4.5, §10.1).

export const SEED = 20261120;
export const CELL_SIZE = 128;

// Pinned Landmark #1: Zuma Rock (Suleja, 9.33 N 7.22 E) — §10.1, §17 M3.
// Placed so the monolith rises dramatically on the northern horizon from the village,
// the Ikeja street, and 3 km away on the skirt.
export const ZUMA_ANCHOR = Object.freeze({ x: 520, z: -760 });
export const ZUMA_VILLAGE = Object.freeze({ x: 520, z: -475 });
export const ZUMA_SHOULDER = Object.freeze({ x: 590, z: -658 });

// Climbable switchback waypoints from the village foot up onto Zuma Rock's eastern shoulder.
// Slope between consecutive waypoints stays ≤ 22° so the player walks up naturally (§8).
export const ZUMA_TRAIL_POINTS = Object.freeze([
  [520, -495, 0],
  [545, -535, 10],
  [582, -575, 24],
  [612, -618, 42],
  [598, -648, 56],
  [590, -658, 62]
]);

// Layer table: wavelength (m) and amplitude (m).
const WARP_WAVELENGTH = 900;
const WARP_STRENGTH = 140;
const HILLS = { wavelength: 900, amplitude: 42 };
const RIDGES = { wavelength: 520, amplitude: 26, offset: 8 };
const ROLLING = { wavelength: 240, amplitude: 11 };
const DETAIL = { wavelength: 70, amplitude: 2.4 };
const GRIT = { wavelength: 22, amplitude: 0.55 };
const NORMAL_EPS = 0.75;

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Distance & interpolated elevation boost along the Zuma climbable shoulder trail. */
export function sampleZumaTrail(x, z) {
  let bestDist = Infinity;
  let bestElev = 0;
  for (let i = 0; i < ZUMA_TRAIL_POINTS.length - 1; i++) {
    const [ax, az, ah] = ZUMA_TRAIL_POINTS[i];
    const [bx, bz, bh] = ZUMA_TRAIL_POINTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      bestElev = ah + (bh - ah) * t;
    }
  }
  return { dist: bestDist, elev: bestElev };
}

/** Small, fast, well-distributed PRNG. The only randomness source allowed in worldgen. */
export function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash of (seed, x, z): seeds per-cell and per-NPC generators. */
export function hash3(seed, x, z) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createTerrain(seed = SEED) {
  // Seeded permutation + gradient tables (classic Perlin gradient noise).
  const rnd = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const gx = new Float64Array(256), gz = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    gx[i] = Math.cos(a); gz[i] = Math.sin(a);
  }

  /** 2D gradient noise, roughly in [-0.7, 0.7]. */
  function noise(x, z) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const fx = x - x0, fz = z - z0;
    const xi = x0 & 255, zi = z0 & 255;
    const pz0 = perm[zi], pz1 = perm[zi + 1];
    const g00 = perm[xi + pz0], g10 = perm[xi + 1 + pz0];
    const g01 = perm[xi + pz1], g11 = perm[xi + 1 + pz1];
    const fx1 = fx - 1, fz1 = fz - 1;
    const n00 = gx[g00] * fx + gz[g00] * fz;
    const n10 = gx[g10] * fx1 + gz[g10] * fz;
    const n01 = gx[g01] * fx + gz[g01] * fz1;
    const n11 = gx[g11] * fx1 + gz[g11] * fz1;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = n00 + (n10 - n00) * u;
    const b = n01 + (n11 - n01) * u;
    return a + (b - a) * v;
  }

  function baseHeight(x, z) {
    const wx = x + noise(x / WARP_WAVELENGTH + 11.3, z / WARP_WAVELENGTH - 4.1) * WARP_STRENGTH;
    const wz = z + noise(x / WARP_WAVELENGTH - 7.7, z / WARP_WAVELENGTH + 9.2) * WARP_STRENGTH;
    let h = noise(wx / HILLS.wavelength, wz / HILLS.wavelength) * HILLS.amplitude;
    const r = 1 - Math.abs(noise(wx / RIDGES.wavelength + 3.1, wz / RIDGES.wavelength - 1.7) * 1.4);
    h += r * r * RIDGES.amplitude - RIDGES.offset;
    h += noise(x / ROLLING.wavelength, z / ROLLING.wavelength) * ROLLING.amplitude;
    h += noise(x / DETAIL.wavelength + 5.5, z / DETAIL.wavelength) * DETAIL.amplitude;
    h += noise(x / GRIT.wavelength, z / GRIT.wavelength + 2.2) * GRIT.amplitude;
    return h;
  }

  // Reference plain elevation at Suleja village so Zuma Rock + shoulder trail share one clean datum.
  const villageBaseY = baseHeight(ZUMA_VILLAGE.x, ZUMA_VILLAGE.z);

  function height(x, z) {
    let h = baseHeight(x, z);

    // 1. Gently level the Suleja village clearing at the foot of Zuma Rock
    const dv = Math.hypot(x - ZUMA_VILLAGE.x, z - ZUMA_VILLAGE.z);
    if (dv < 95) {
      const flatW = 1 - smoothstep(42, 95, dv);
      h = h * (1 - flatW) + villageBaseY * flatW;
    }

    // 2. Zuma Rock Monolith silhouette baked directly into the heightfield (§4.5, §10.1):
    // Squat elliptical inselberg (~120 m high, h/r ~0.9) visible from 3 km away on the skirt.
    const dx = (x - ZUMA_ANCHOR.x) / 145;
    const dz = (z - ZUMA_ANCHOR.z) / 108;
    const rEllip = Math.hypot(dx, dz);
    if (rEllip < 2.2) {
      // Subtle organic crag modulation around the monolith perimeter
      const crag = noise(x / 68 + 2.4, z / 68 - 5.1) * 0.14 + noise(x / 26, z / 26) * 0.04;
      const rMod = Math.max(0, rEllip + crag);
      // Inselberg profile: sheer lower walls then a broad convex crown, matching the authored
      // mesh (near-vertical out to ~0.6 radius). Shallow so h/r stays near 0.9.
      const dome = 1 - smoothstep(0.55, 1.15, rMod);
      const skirtApron = (1 - smoothstep(0.95, 2.05, rMod)) * 9;
      // The authored monolith mesh is the rock's silhouette; this bake is only the weathered
      // collar that hides the mesh's foot and gives the walkable apron around it.
      const monolithH = villageBaseY + Math.pow(dome, 1.45) * 19 + skirtApron;
      const blend = 1 - smoothstep(1.35, 2.15, rEllip);
      h = Math.max(h, h * (1 - blend) + monolithH * blend);
    }

    // 3. Climbable shoulder ramp & overlook platform carved smoothly onto the SE flank
    const dTrailCheck = Math.hypot(x - 565, z - -585);
    if (dTrailCheck < 185) {
      const { dist, elev } = sampleZumaTrail(x, z);
      if (dist < 28) {
        const trailW = 1 - smoothstep(9.5, 28, dist);
        const targetTrailY = villageBaseY + elev;
        h = h * (1 - trailW) + targetTrailY * trailW;
      }
      // Broad flat viewing shoulder at ZUMA_SHOULDER (radius 18 m)
      const ds = Math.hypot(x - ZUMA_SHOULDER.x, z - ZUMA_SHOULDER.z);
      if (ds < 32) {
        const shW = 1 - smoothstep(14, 32, ds);
        const shoulderY = villageBaseY + 62;
        h = h * (1 - shW) + shoulderY * shW;
      }
    }

    return h;
  }

  /** Writes the unit surface normal into out[o..o+2]. Central differences, so
   *  shading is seamless across cells of different resolution. */
  function normalInto(x, z, out, o = 0, eps = NORMAL_EPS) {
    const dx = height(x + eps, z) - height(x - eps, z);
    const dz = height(x, z + eps) - height(x, z - eps);
    const nx = -dx, ny = 2 * eps, nz = -dz;
    const len = Math.hypot(nx, ny, nz);
    out[o] = nx / len; out[o + 1] = ny / len; out[o + 2] = nz / len;
    return out;
  }

  /** Forest density in [0, 1]: where trees cluster. */
  function forest(x, z) {
    const f = noise(x / 380 + 40.1, z / 380 - 12.7) * 1.6 + noise(x / 90, z / 90 + 7.3) * 0.35;
    return Math.min(1, Math.max(0, f + 0.25));
  }

  /** Highest gentle spot within `radius` of the origin: where M0 puts you, on a hill. */
  function findHill(radius = 700, step = 16) {
    let best = { x: 0, z: 0, y: -Infinity };
    const n = [0, 0, 0];
    for (let z = -radius; z <= radius; z += step) {
      for (let x = -radius; x <= radius; x += step) {
        // Keep the M0 summit distinct from Zuma Rock itself
        if (Math.hypot(x - ZUMA_ANCHOR.x, z - ZUMA_ANCHOR.z) < 300) continue;
        const y = height(x, z);
        if (y <= best.y) continue;
        normalInto(x, z, n);
        if (n[1] < 0.93) continue;
        best = { x, z, y };
      }
    }
    return best;
  }

  return {
    seed,
    villageBaseY,
    noise,
    height,
    normalInto,
    forest,
    findHill
  };
}
