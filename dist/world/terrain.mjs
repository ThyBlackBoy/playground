// Deterministic heightfield for Great Wide Naija.
//
// Everything here is a pure function of (seed, x, z) and deliberately has no
// three.js import: the worldgen workers, the main thread and the Node tests all
// sample *exactly* the same ground, which is what lets a cell be thrown away and
// rebuilt identically (verify check #5) and lets the horizon skirt share the real
// silhouette of the hills (GAME-DESIGN §4.5).

export const SEED = 20261120;
export const CELL_SIZE = 128;

// Layer table: wavelength (m) and amplitude (m). Broad hills give the "far" read,
// the ridge layer gives rocky shoulders worth standing on, the small layers stop
// close-up ground looking like a rubber sheet.
const WARP_WAVELENGTH = 900;
const WARP_STRENGTH = 140;
const HILLS = { wavelength: 900, amplitude: 42 };
const RIDGES = { wavelength: 520, amplitude: 26, offset: 8 };
const ROLLING = { wavelength: 240, amplitude: 11 };
const DETAIL = { wavelength: 70, amplitude: 2.4 };
const GRIT = { wavelength: 22, amplitude: 0.55 };
const NORMAL_EPS = 0.75;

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

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);

  /** 2D gradient noise, roughly in [-0.7, 0.7]. */
  function noise(x, z) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const fx = x - x0, fz = z - z0;
    const xi = x0 & 255, zi = z0 & 255;
    const g00 = perm[xi + perm[zi]], g10 = perm[xi + 1 + perm[zi]];
    const g01 = perm[xi + perm[zi + 1]], g11 = perm[xi + 1 + perm[zi + 1]];
    const n00 = gx[g00] * fx + gz[g00] * fz;
    const n10 = gx[g10] * (fx - 1) + gz[g10] * fz;
    const n01 = gx[g01] * fx + gz[g01] * (fz - 1);
    const n11 = gx[g11] * (fx - 1) + gz[g11] * (fz - 1);
    const u = fade(fx), v = fade(fz);
    const a = n00 + (n10 - n00) * u;
    const b = n01 + (n11 - n01) * u;
    return a + (b - a) * v;
  }

  function height(x, z) {
    // A gentle domain warp bends the hills so they read as landscape, not as a grid of bumps.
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
        const y = height(x, z);
        if (y <= best.y) continue;
        normalInto(x, z, n);
        if (n[1] < 0.93) continue; // a summit you can stand on, not a knife edge
        best = { x, z, y };
      }
    }
    return best;
  }

  return { seed, noise, height, normalInto, forest, findHill };
}
