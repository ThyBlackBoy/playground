// Authoritative PBR Material Definition Table & Spatial Roughness Generators (Realism Pass §2).
// Split out of renderer.mjs so both modules stay comfortably under the 700-line ceiling (§10).

import * as THREE from 'three';

const roughnessMapCache = new Map();

function detNoise2D(x, y, period, seed) {
  const ix = ((x % period) + period) % period;
  const iy = ((y % period) + period) % period;
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothTileNoise(u, v, cells, seed) {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = detNoise2D(x0, y0, cells, seed);
  const b = detNoise2D(x0 + 1, y0, cells, seed);
  const c = detNoise2D(x0, y0 + 1, cells, seed);
  const d = detNoise2D(x0 + 1, y0 + 1, cells, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

/** Deterministic tileable 128x128 spatial roughness maps so no surface reads as uniform flat plastic (§2). */
export function getCategoryRoughnessMap(kind = 'plaster') {
  if (roughnessMapCache.has(kind)) return roughnessMapCache.get(kind);
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const cfg = {
    glass:   { base: 0.48, amp: 0.28, streak: 0.08, seed: 11, rep: 2 },
    paint:   { base: 0.56, amp: 0.24, streak: 0.06, seed: 23, rep: 3 },
    water:   { base: 0.45, amp: 0.30, streak: 0.12, seed: 37, rep: 4 },
    skin:    { base: 0.78, amp: 0.22, streak: 0.04, seed: 53, rep: 4 },
    asphalt: { base: 0.76, amp: 0.34, streak: 0.18, seed: 71, rep: 4 },
    plaster: { base: 0.82, amp: 0.32, streak: 0.10, seed: 89, rep: 3 },
    zinc:    { base: 0.68, amp: 0.26, streak: 0.22, seed: 103, rep: 4 },
    cloth:   { base: 0.86, amp: 0.24, streak: 0.14, seed: 131, rep: 6 },
    rock:    { base: 0.80, amp: 0.36, streak: 0.08, seed: 157, rep: 3 },
    wood:    { base: 0.82, amp: 0.28, streak: 0.24, seed: 179, rep: 3 },
    foliage: { base: 0.78, amp: 0.30, streak: 0.06, seed: 199, rep: 4 },
    terrain: { base: 0.88, amp: 0.26, streak: 0.05, seed: 223, rep: 6 }
  }[kind] || { base: 0.80, amp: 0.28, streak: 0.08, seed: 97, rep: 3 };

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const n1 = smoothTileNoise(u, v, 8, cfg.seed);
      const n2 = smoothTileNoise(u, v, 24, cfg.seed + 7);
      const n3 = smoothTileNoise(u, v, 64, cfg.seed + 19);
      const band = Math.sin(u * Math.PI * 16) * 0.5 + 0.5;
      const fbm = n1 * 0.50 + n2 * 0.32 + n3 * 0.18;
      const val = Math.max(0.08, Math.min(1.0, cfg.base + (fbm - 0.5) * cfg.amp + (band - 0.5) * cfg.streak));
      const byte = Math.round(val * 255);
      const idx = (y * S + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(cfg.rep, cfg.rep);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  roughnessMapCache.set(kind, tex);
  return tex;
}

export const MATERIAL_DEFINITION_TABLE = Object.freeze({
  glassTower: {
    physical: true, roughness: 0.09, roughKind: 'glass', metalness: 0.10, ior: 1.52, specularIntensity: 1.0,
    clearcoat: 1.0, clearcoatRoughness: 0.04, transmission: 0.36, thickness: 0.65,
    attenuationColor: 0x244e6b, attenuationDistance: 2.6, envMapIntensity: 1.95, envReflect: 0.38, specStrength: 0.32
  },
  vehGlass: {
    physical: true, canonicalColor: 0x385967, roughness: 0.05, roughKind: 'glass', metalness: 0.12, ior: 1.52,
    specularIntensity: 1.0, clearcoat: 1.0, clearcoatRoughness: 0.04, transparent: true, opacity: 0.78,
    envMapIntensity: 1.90, envReflect: 0.38, specStrength: 0.32
  },
  vehiclePaint: {
    physical: true, roughness: 0.24, roughKind: 'paint', metalness: 0.30, ior: 1.50, specularIntensity: 0.92,
    clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.35, envReflect: 0.20, specStrength: 0.22
  },
  water: {
    physical: true, roughness: 0.06, roughKind: 'water', metalness: 0.10, ior: 1.33, specularIntensity: 1.0,
    clearcoat: 0.65, clearcoatRoughness: 0.04, envMapIntensity: 1.95, envReflect: 0.38, specStrength: 0.32
  },
  skin: {
    physical: true, roughness: 0.56, roughKind: 'skin', metalness: 0.0, ior: 1.45, specularIntensity: 0.48,
    sheen: 0.42, sheenRoughness: 0.48, sheenColor: 0xd97356, envMapIntensity: 0.78, envReflect: 0.05, specStrength: 0.06
  },
  asphalt: {
    physical: true, roughness: 0.76, roughKind: 'asphalt', metalness: 0.03, ior: 1.33, specularIntensity: 0.58,
    envMapIntensity: 0.74, envReflect: 0.08, specStrength: 0.09
  },
  plaster: {
    physical: true, roughness: 0.86, roughKind: 'plaster', metalness: 0.01, ior: 1.50, specularIntensity: 0.42,
    envMapIntensity: 0.50, envReflect: 0.04, specStrength: 0.04
  },
  zincRoof: {
    physical: false, roughness: 0.46, roughKind: 'zinc', metalness: 0.42, ior: 1.50, specularIntensity: 0.65,
    envMapIntensity: 1.08, envReflect: 0.11, specStrength: 0.12
  },
  cloth: {
    physical: true, roughness: 0.78, roughKind: 'cloth', metalness: 0.0, ior: 1.46, specularIntensity: 0.26,
    sheen: 0.68, sheenRoughness: 0.60, sheenColor: 0xfff3e0, envMapIntensity: 0.62, envReflect: 0.04, specStrength: 0.04
  },
  terrain: {
    physical: false, roughness: 0.93, roughKind: 'terrain', metalness: 0.0, ior: 1.42, specularIntensity: 0.18,
    envMapIntensity: 0.34, envReflect: 0.02, specStrength: 0.02
  },
  granite: {
    physical: false, roughness: 0.84, roughKind: 'rock', metalness: 0.03, ior: 1.50, specularIntensity: 0.36,
    envMapIntensity: 0.50, envReflect: 0.04, specStrength: 0.05
  },
  foliage: {
    physical: false, roughness: 0.74, roughKind: 'foliage', metalness: 0.0, ior: 1.44, specularIntensity: 0.30,
    envMapIntensity: 0.58, envReflect: 0.04, specStrength: 0.04
  },
  wood: {
    physical: false, roughness: 0.85, roughKind: 'wood', metalness: 0.0, ior: 1.48, specularIntensity: 0.24,
    envMapIntensity: 0.42, envReflect: 0.03, specStrength: 0.03
  },
  metalProp: {
    physical: false, roughness: 0.44, roughKind: 'zinc', metalness: 0.56, ior: 1.50, specularIntensity: 0.72,
    envMapIntensity: 1.02, envReflect: 0.12, specStrength: 0.12
  }
});

const KEY_TO_SLOT = Object.freeze({
  lagosglasstower: 'glassTower',
  glasstower: 'glassTower',
  vehglass: 'vehGlass',
  water: 'water',
  danfoyellow: 'vehiclePaint',
  vehiclepaint: 'vehiclePaint',
  propkiosk: 'vehiclePaint',
  skin: 'skin',
  streetroad: 'asphalt',
  asphalt: 'asphalt',
  streetwall: 'plaster',
  plaster: 'plaster',
  streetroof: 'zincRoof',
  zincroof: 'zincRoof',
  propumbrella: 'cloth',
  propsign: 'cloth',
  fptrouser: 'cloth',
  cloth: 'cloth',
  terrain: 'terrain',
  zumamonolith: 'granite',
  zumahero: 'granite',
  rock: 'granite',
  canopy: 'foliage',
  trunk: 'wood',
  proptable: 'wood',
  proplamp: 'metalProp',
  propgen: 'metalProp'
});

export function resolveMaterialSlot(key = '') {
  const norm = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (KEY_TO_SLOT[norm]) return KEY_TO_SLOT[norm];
  if (norm.includes('tower') || (norm.includes('glass') && !norm.includes('veh'))) return 'glassTower';
  if (norm.includes('glass')) return 'vehGlass';
  if (norm.includes('water')) return 'water';
  if (norm.includes('skin')) return 'skin';
  if (norm.includes('danfo') || norm.includes('keke') || norm.includes('paint')) return 'vehiclePaint';
  if (norm.includes('road') || norm.includes('asphalt')) return 'asphalt';
  if (norm.includes('roof') || norm.includes('zinc')) return 'zincRoof';
  if (norm.includes('wall') || norm.includes('plaster')) return 'plaster';
  if (norm.includes('cloth') || norm.includes('trouser') || norm.includes('umbrella')) return 'cloth';
  if (norm.includes('terrain') || norm.includes('grass') || norm.includes('earth')) return 'terrain';
  if (norm.includes('canopy') || norm.includes('leaf')) return 'foliage';
  if (norm.includes('trunk') || norm.includes('table') || norm.includes('wood')) return 'wood';
  if (norm.includes('lamp') || norm.includes('gen') || norm.includes('metal')) return 'metalProp';
  return 'granite';
}
