// Live real-world Nigerian elevation sampler (AWS / Mapzen Terrarium PNG DEM tiles)
// with seamless fallback to the deterministic terrain.mjs heightfield.
//
// In default sandbox mode (realWorld = false), delegates 100% identically to terrain.mjs
// so all deterministic M0–M4 tests and cell hashes remain byte-identical.
// When the player Sky-Drops onto any real GPS (lat, lng) from the Nigeria Overview Map,
// streams z12 AWS Terrarium elevation tiles (CORS-open, free, no API key) and provides
// smooth bilinear elevation sampling in local meters.

import { latLngToTileFrac, localToLatLng } from './geo.mjs';

const DEM_ZOOM = 12;
const DEM_TILE_SIZE = 256;
// Primary: Mapterhorn Terrarium WebP DEM (high-res global Copernicus/Mapterhorn terrain)
// Fallback: AWS Mapzen Terrarium PNG DEM
const MAPTERHORN_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const NORMAL_EPS = 1.5;

export function createElevationService(fallbackTerrain) {
  let realMode = false;
  let origin = { lat: 9.1306, lng: 7.2336, name: 'Zuma Rock' };
  let originBaseASL = 0;

  // Map<"z/tx/ty", Float32Array(256*256) | 'loading' | 'error'>
  const tileCache = new Map();
  const sampleTile = { fx: 0, fy: 0 };
  const sampleGps = { lat: 0, lng: 0 };
  let onDemUpdated = null;

  const decodeCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (decodeCanvas) {
    decodeCanvas.width = DEM_TILE_SIZE;
    decodeCanvas.height = DEM_TILE_SIZE;
  }
  const decodeCtx = decodeCanvas ? decodeCanvas.getContext('2d', { willReadFrequently: true }) : null;

  function loadDemTile(tx, ty) {
    const key = tx * (1 << DEM_ZOOM) + ty;
    if (tileCache.has(key) || !decodeCtx) return;
    tileCache.set(key, 'loading');

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        decodeCtx.clearRect(0, 0, DEM_TILE_SIZE, DEM_TILE_SIZE);
        decodeCtx.drawImage(img, 0, 0, DEM_TILE_SIZE, DEM_TILE_SIZE);
        const pixels = decodeCtx.getImageData(0, 0, DEM_TILE_SIZE, DEM_TILE_SIZE).data;
        const grid = new Float32Array(DEM_TILE_SIZE * DEM_TILE_SIZE);
        for (let i = 0, p = 0; i < grid.length; i++, p += 4) {
          // Terrarium encoding: height (m) = (R * 256 + G + B / 256) - 32768
          grid[i] = pixels[p] * 256 + pixels[p + 1] + pixels[p + 2] / 256 - 32768;
        }
        tileCache.set(key, grid);

        // Update local origin base ASL once the origin tile arrives so local Y stays near 0
        const { fx, fy } = latLngToTileFrac(origin.lat, origin.lng, DEM_ZOOM);
        if (Math.floor(fx) === tx && Math.floor(fy) === ty) {
          const sampled = sampleRealASL(origin.lat, origin.lng);
          if (sampled !== null) originBaseASL = sampled;
        }
        onDemUpdated?.();
      } catch {
        tileCache.set(key, 'error');
      }
    };
    let triedFallback = false;
    img.onerror = () => {
      if (!triedFallback) {
        triedFallback = true;
        img.src = TERRARIUM_URL
          .replace('{z}', String(DEM_ZOOM))
          .replace('{x}', String(tx))
          .replace('{y}', String(ty));
        return;
      }
      tileCache.set(key, 'error');
    };
    img.src = MAPTERHORN_URL
      .replace('{z}', String(DEM_ZOOM))
      .replace('{x}', String(tx))
      .replace('{y}', String(ty));
  }

  function primeRealOrigin(lat, lng) {
    const { fx, fy } = latLngToTileFrac(lat, lng, DEM_ZOOM, sampleTile);
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        loadDemTile(cx + dx, cy + dy);
      }
    }
  }

  /** Bilinear sample of real meters above sea level at (lat, lng); returns null if tile not yet loaded. */
  function sampleRealASL(lat, lng) {
    const { fx, fy } = latLngToTileFrac(lat, lng, DEM_ZOOM, sampleTile);
    const tx = Math.floor(fx);
    const ty = Math.floor(fy);
    const key = tx * (1 << DEM_ZOOM) + ty;
    const grid = tileCache.get(key);
    if (!(grid instanceof Float32Array)) {
      if (!grid) loadDemTile(tx, ty);
      return null;
    }
    const px = Math.min(DEM_TILE_SIZE - 1.001, Math.max(0, (fx - tx) * (DEM_TILE_SIZE - 1)));
    const py = Math.min(DEM_TILE_SIZE - 1.001, Math.max(0, (fy - ty) * (DEM_TILE_SIZE - 1)));
    const x0 = Math.floor(px), y0 = Math.floor(py);
    const x1 = x0 + 1, y1 = y0 + 1;
    const ux = px - x0, uy = py - y0;

    const h00 = grid[y0 * DEM_TILE_SIZE + x0];
    const h10 = grid[y0 * DEM_TILE_SIZE + x1];
    const h01 = grid[y1 * DEM_TILE_SIZE + x0];
    const h11 = grid[y1 * DEM_TILE_SIZE + x1];
    const a = h00 + (h10 - h00) * ux;
    const b = h01 + (h11 - h01) * ux;
    return a + (b - a) * uy;
  }

  function height(x, z) {
    if (!realMode) return fallbackTerrain.height(x, z);
    const { lat, lng } = localToLatLng(x, z, origin, sampleGps);
    const asl = sampleRealASL(lat, lng);
    if (asl === null) {
      // Gentle placeholder surface while the 256×256 Terrarium PNG streams in (< 200 ms)
      return fallbackTerrain.noise(x / 350, z / 350) * 3.0;
    }
    return asl - originBaseASL;
  }

  function elevationASL(x, z) {
    if (!realMode) return fallbackTerrain.height(x, z) + 320;
    const { lat, lng } = localToLatLng(x, z, origin, sampleGps);
    const asl = sampleRealASL(lat, lng);
    return asl !== null ? asl : originBaseASL;
  }

  function normalInto(x, z, out, o = 0, eps = NORMAL_EPS) {
    if (!realMode) return fallbackTerrain.normalInto(x, z, out, o, eps);
    const dx = height(x + eps, z) - height(x - eps, z);
    const dz = height(x, z + eps) - height(x, z - eps);
    const nx = -dx, ny = 2 * eps, nz = -dz;
    const len = Math.hypot(nx, ny, nz) || 1;
    out[o] = nx / len;
    out[o + 1] = ny / len;
    out[o + 2] = nz / len;
    return out;
  }

  return {
    seed: fallbackTerrain.seed,
    get villageBaseY() { return fallbackTerrain.villageBaseY; },
    get realMode() { return realMode; },
    get origin() { return origin; },
    get originBaseASL() { return originBaseASL; },
    setRealOrigin(lat, lng, name = 'Nigeria') {
      realMode = true;
      origin = { lat, lng, name };
      const existing = sampleRealASL(lat, lng);
      originBaseASL = existing !== null ? existing : 0;
      primeRealOrigin(lat, lng);
    },
    setSandboxMode() {
      realMode = false;
    },
    setOnDemUpdated(cb) {
      onDemUpdated = cb;
    },
    noise: fallbackTerrain.noise,
    forest: fallbackTerrain.forest,
    findHill: fallbackTerrain.findHill,
    height,
    elevationASL,
    normalInto,
    loadedDemTileCount() {
      let n = 0;
      for (const v of tileCache.values()) if (v instanceof Float32Array) n++;
      return n;
    }
  };
}
