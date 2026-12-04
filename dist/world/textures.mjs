// Authored 1024px PBR Texture Set Loader + Procedural Fallbacks & 9-Variant Facade Atlases (Realism Pass §3).
//
// Wires the 1024px seamless _rough.jpg, _ao.jpg, and packed _arm.jpg (R=AO, G=Roughness, B=Metalness)
// maps for all 5 surface sets (asphalt, grass, ground_earth, roof_zinc, wall_plaster) while keeping
// deterministic procedural textures as automatic fallbacks.

import * as THREE from 'three';
import {
  getBuildingFacadeAtlasTexture,
  getGlassTowerAtlasTexture,
  getFacadeVariantTexture,
  pickBuildingFacadeVariant,
  encodeFacadeVariantUV
} from './facade-variants.mjs';

export {
  getBuildingFacadeAtlasTexture,
  getGlassTowerAtlasTexture,
  getFacadeVariantTexture,
  pickBuildingFacadeVariant,
  encodeFacadeVariantUV
};

const _texLoader = new THREE.TextureLoader();
const _pbrCache = new Map();

let _roofTex = null;
let _roadTex = null;
let _facadeBumpTex = null;
let _roofBumpTex = null;
let _procFacadeRough = null;
let _procFacadeAO = null;
let _procRoofRough = null;
let _procRoadRough = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hashN(n) {
  let h = n * 374761393 + 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

/**
 * Loads an authored 1024px linear PBR map (roughness/AO/ARM) off-thread via createImageBitmap
 * on live frames, starting immediately with the deterministic procedural fallback so boot and
 * headless deterministic checks never stall or race on async image decode (§3).
 */
const _pbrUpgradeQueue = [];
let _pbrUpgradeScheduled = false;

function schedulePbrUpgradePump() {
  if (_pbrUpgradeScheduled || _pbrUpgradeQueue.length === 0) return;
  _pbrUpgradeScheduled = true;
  const pump = () => {
    _pbrUpgradeScheduled = false;
    if (_pbrUpgradeQueue.length === 0) return;
    if (typeof window !== 'undefined' && (!window.__gw || window.__gw.isRafPaused?.())) {
      _pbrUpgradeScheduled = true;
      setTimeout(pump, 1000);
      return;
    }
    const job = _pbrUpgradeQueue.shift();
    fetch(job.url)
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => (blob && typeof createImageBitmap === 'function'
        ? createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
        : null))
      .then((bmp) => {
        if (bmp) {
          job.tex.image = bmp;
          job.tex.flipY = false;
          job.tex.needsUpdate = true;
        }
      })
      .catch(() => {})
      .finally(() => {
        if (_pbrUpgradeQueue.length > 0) {
          _pbrUpgradeScheduled = true;
          setTimeout(pump, 180);
        }
      });
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(pump);
  }
}

function loadLinearPbrMap(filename, repeat = 2, fallbackFn = null) {
  const key = `${filename}:${repeat}`;
  if (_pbrCache.has(key)) return _pbrCache.get(key);

  const fb = fallbackFn ? fallbackFn() : getProceduralBuildingRoughness();
  const tex = new THREE.Texture(fb.image);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _pbrCache.set(key, tex);

  const url = new URL(`../assets/textures/${filename}`, import.meta.url).href;
  _pbrUpgradeQueue.push({ url, tex });
  schedulePbrUpgradePump();
  return tex;
}

/** Returns the 3x2 (6-variant: 3 residential + 3 commercial) Nigerian building facade atlas. */
export function getBuildingFacadeTexture() {
  return getBuildingFacadeAtlasTexture();
}

/** Returns the 3x1 (3-variant) Lagos/Abuja glass curtain-wall tower atlas. */
export function getGlassTowerTexture() {
  return getGlassTowerAtlasTexture();
}

/** Corrugated Nigerian roofing sheet texture (zinc/rust ribs). */
export function getRoofTexture() {
  if (_roofTex) return _roofTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8e4dc';
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x, 0, 3, H);
    ctx.fillStyle = 'rgba(40, 32, 26, 0.22)';
    ctx.fillRect(x + 4, 0, 3, H);
  }
  for (let y = 0; y < H; y += 64) {
    ctx.fillStyle = 'rgba(40, 32, 26, 0.16)';
    ctx.fillRect(0, y, W, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _roofTex = tex;
  return tex;
}

/** Clean realistic ash-grey paved road texture with kerbs, shoulder lines & dashed lane dividers. */
export function getRoadTexture() {
  if (_roadTex) return _roadTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#6e7278';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(32, 35, 40, 0.16)';
  ctx.fillRect(68, 0, 24, H);
  ctx.fillRect(W - 92, 0, 24, H);
  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % W;
    const y = (i * 97) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,22,26,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#cfd3d8';
  ctx.fillRect(0, 0, 14, H);
  ctx.fillRect(W - 14, 0, 14, H);
  ctx.fillStyle = '#a9aeb5';
  ctx.fillRect(14, 0, 4, H);
  ctx.fillRect(W - 18, 0, 4, H);
  ctx.fillStyle = 'rgba(60, 65, 72, 0.25)';
  for (let y = 0; y < H; y += 32) {
    ctx.fillRect(0, y, 14, 1);
    ctx.fillRect(W - 14, y, 14, 1);
  }

  ctx.fillStyle = '#f7f9fb';
  ctx.fillRect(20, 0, 6, H);
  ctx.fillRect(W - 26, 0, 6, H);
  ctx.fillStyle = '#f5c542';
  ctx.fillRect(W * 0.5 - 3, 12, 6, 86);
  ctx.fillRect(W * 0.5 - 3, 140, 6, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _roadTex = tex;
  return tex;
}

let _lagosLiveRoadTex = null;
/** Real Nigeria live road texture: dark asphalt, black-and-yellow striped Lagos curbs & zebra crosswalk bars. */
export function getLagosLiveRoadTexture() {
  if (_lagosLiveRoadTex) return _lagosLiveRoadTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5c6066';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(24, 27, 32, 0.20)';
  ctx.fillRect(66, 0, 26, H);
  ctx.fillRect(W - 92, 0, 26, H);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(18,20,24,0.14)';
    ctx.fillRect((i * 53) % W, (i * 97) % H, 2, 2);
  }
  ctx.fillStyle = '#cfd3d8';
  ctx.fillRect(0, 0, 11, H);
  ctx.fillRect(W - 11, 0, 11, H);
  for (let y = 0; y < H; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#f2b705' : '#181c22';
    ctx.fillRect(11, y, 7, 32);
    ctx.fillRect(W - 18, y, 7, 32);
  }
  ctx.fillStyle = '#f7f9fb';
  ctx.fillRect(20, 0, 5, H);
  ctx.fillRect(W - 25, 0, 5, H);
  ctx.fillStyle = '#f5c542';
  ctx.fillRect(W * 0.5 - 3, 12, 6, 86);
  ctx.fillRect(W * 0.5 - 3, 140, 6, 86);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.80)';
  for (let x = 34; x < W - 34; x += 24) ctx.fillRect(x, 2, 12, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _lagosLiveRoadTex = tex;
  return tex;
}

export function applyBuildingBoxUVs(boxGeo, w, h, d, variantIndex = 0) {
  const uv = boxGeo.attributes.uv;
  if (!uv) return boxGeo;
  const storiesV = Math.max(0.25, h / 13.6);
  const baysX = Math.max(0.25, w / 13.6);
  const baysZ = Math.max(0.25, d / 13.6);
  const vOffset = variantIndex * 16.0;
  const scales = [
    [baysZ, storiesV],
    [baysZ, storiesV],
    [0.2, 0.2],
    [0.2, 0.2],
    [baysX, storiesV],
    [baysX, storiesV]
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = scales[face];
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      const idx = base + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv + vOffset);
    }
  }
  uv.needsUpdate = true;
  return boxGeo;
}

export function applyRoadBoxUVs(boxGeo, len) {
  const uv = boxGeo.attributes.uv;
  if (!uv) return boxGeo;
  const repZ = Math.max(0.5, len / 12.0);
  for (let v = 8; v < 12; v++) {
    uv.setXY(v, uv.getX(v), uv.getY(v) * repZ);
  }
  uv.needsUpdate = true;
  return boxGeo;
}

export function getBuildingBumpTexture() {
  if (_facadeBumpTex) return _facadeBumpTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(0, 0, W, H);
  const sh = H / 4, cw = W / 4;
  for (let r = 0; r < 4; r++) {
    const sy = r * sh;
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, sy, W, 5);
    for (let c = 0; c < 4; c++) {
      const sx = c * cw;
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(sx, sy + 5, 4, sh - 5);
      ctx.fillStyle = '#282828';
      ctx.fillRect(sx + 12, sy + 13, cw - 24, sh - 23);
      ctx.fillStyle = '#f4f4f4';
      ctx.fillRect(sx + 9, sy + sh - 10, cw - 18, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _facadeBumpTex = tex;
  return tex;
}

export function getRoofBumpTexture() {
  if (_roofBumpTex) return _roofBumpTex;
  const W = 128, H = 128;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 4) {
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x, 0, 2, H);
    ctx.fillStyle = '#303030';
    ctx.fillRect(x + 2, 0, 2, H);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _roofBumpTex = tex;
  return tex;
}

// --- Procedural Fallbacks (kept intact per §3) ---
function getProceduralBuildingRoughness() {
  if (_procFacadeRough) return _procFacadeRough;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const base = 0.82 - hashN(x * 31 + y * 101) * 0.35;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _procFacadeRough = tex;
  return tex;
}

function getProceduralBuildingAO() {
  if (_procFacadeAO) return _procFacadeAO;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  for (let s = 0; s < 4; s++) {
    ctx.fillStyle = 'rgba(80,68,52,0.28)';
    ctx.fillRect(0, s * 64 + 8, W, 10);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _procFacadeAO = tex;
  return tex;
}

function getProceduralRoofRoughness() {
  if (_procRoofRough) return _procRoofRough;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const base = 0.55 - (Math.floor(y / 16) % 2) * 0.12 - hashN(x * 17 + y * 59) * 0.18;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _procRoofRough = tex;
  return tex;
}

function getProceduralRoadRoughness() {
  if (_procRoadRough) return _procRoadRough;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const base = 0.88 - hashN(x * 43 + y * 7) * 0.22;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _procRoadRough = tex;
  return tex;
}

// --- Authored 1024px Seamless PBR Sets (with procedural fallback) ---
export function getBuildingRoughnessTexture() {
  return loadLinearPbrMap('wall_plaster_rough.jpg', 2, getProceduralBuildingRoughness);
}
export function getBuildingAOTex() {
  return loadLinearPbrMap('wall_plaster_ao.jpg', 2, getProceduralBuildingAO);
}
export function getBuildingArmTexture() {
  return loadLinearPbrMap('wall_plaster_arm.jpg', 2, getProceduralBuildingRoughness);
}
export function getRoofRoughnessTexture() {
  return loadLinearPbrMap('roof_zinc_rough.jpg', 2, getProceduralRoofRoughness);
}
export function getRoofAOTex() {
  return loadLinearPbrMap('roof_zinc_ao.jpg', 2, null);
}
export function getRoofArmTexture() {
  return loadLinearPbrMap('roof_zinc_arm.jpg', 2, getProceduralRoofRoughness);
}
export function getRoadRoughnessTexture() {
  return loadLinearPbrMap('asphalt_rough.jpg', 1, getProceduralRoadRoughness);
}
export function getRoadAOTex() {
  return loadLinearPbrMap('asphalt_ao.jpg', 1, null);
}
export function getRoadArmTexture() {
  return loadLinearPbrMap('asphalt_arm.jpg', 1, getProceduralRoadRoughness);
}
export function getGrassRoughnessTexture(rep = 14) {
  return loadLinearPbrMap('grass_rough.jpg', rep, null);
}
export function getGrassAOTex(rep = 14) {
  return loadLinearPbrMap('grass_ao.jpg', rep, null);
}
export function getEarthRoughnessTexture(rep = 6) {
  return loadLinearPbrMap('ground_earth_rough.jpg', rep, null);
}
export function getEarthAOTex(rep = 6) {
  return loadLinearPbrMap('ground_earth_ao.jpg', rep, null);
}
