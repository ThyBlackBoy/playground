// Renderer, tone mapping, resize, and the shared PBR Material Definition Table (§5.1–5.3, Realism Pass §2).
//
// Enforces <= 28 unique cached materials across the whole game, ACESFilmicToneMapping + SRGBColorSpace,
// spatial roughness maps per category, MeshPhysicalMaterial (IOR, specularIntensity, clearcoat, sheen,
// transmission) on hero surfaces, and depth-aware rim fade so distant buildings never get toon outlines.

import * as THREE from 'three';
import { createPonlaiPipeline } from './ponlai-pipeline.mjs';

export const PALETTE = Object.freeze({
  skyZenith: 0x3f8fd0,
  skyHorizon: 0xd8ecf4,
  skyHazeBand: 0xf6e7c8,
  sunDisk: 0xfff6df,
  cloudLit: 0xffffff,
  cloudShadow: 0xb9cfe0,
  foliageDeep: 0x1f4a33,
  foliageMid: 0x2f6b42,
  foliageLit: 0x6aa04a,
  foliageRim: 0xa8c964,
  earthDry: 0xb99a63,
  earthWet: 0x6b5334,
  lateriteRoad: 0xc0764a,
  asphalt: 0x3a3d40,
  asphaltWarm: 0x4a4642,
  concrete: 0xcfc6b4,
  roofRust: 0x9c4f33,
  roofZinc: 0x8f9285,
  roofPaint: 0x2f5a7a,
  goldAccent: 0xf2b705,
  waterSurface: 0x2e6b7a,
  waterDeep: 0x17414c,
  waterFoam: 0xeaf6f4,
  rimInk: 0x1c1f22
});

export const MAX_MATERIAL_BUDGET = 28;
const DEFAULT_EXPOSURE = 1.05;
const MAX_PIXEL_RATIO = 2;

const GROUND_DETAIL_DECL = `
varying vec3 vGWWorldPos;
varying vec3 vGWWorldNrm;
float gwHash21(vec2 p) {
 p = fract(p * vec2(127.1, 311.7));
 p += dot(p, p + 34.56);
 return fract(p.x * p.y);
}
float gwVNoise(vec2 p) {
 vec2 i = floor(p);
 vec2 f = fract(p);
 f = f * f * (3.0 - 2.0 * f);
 float a = gwHash21(i);
 float b = gwHash21(i + vec2(1.0, 0.0));
 float c = gwHash21(i + vec2(0.0, 1.0));
 float d = gwHash21(i + vec2(1.0, 1.0));
 return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;

const GROUND_DETAIL_BODY = `
{
  vec3 wp = vGWWorldPos;
  vec3 wn = abs(normalize(vGWWorldNrm));
  wn /= max(1e-4, wn.x + wn.y + wn.z);
  float gwDist = 1.0 - smoothstep(90.0, 700.0, length(vViewPosition));

  float nBig = gwVNoise(wp.xz * 0.042);
  float nMid;
  float nFine;
  float nGrain;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  if (wn.y > 0.85) {
    nMid = gwVNoise(rot * wp.xz * 0.24);
    nFine = gwVNoise(wp.xz * 1.45);
    nGrain = gwVNoise(rot * wp.xz * 5.2);
  } else {
    vec2 pZY = rot * wp.zy;
    vec2 pXY = rot * wp.xy;
    vec2 pXZ = rot * wp.xz;
    nMid = gwVNoise(pZY * 0.16) * wn.x + gwVNoise(pXZ * 0.16) * wn.y + gwVNoise(pXY * 0.16) * wn.z;
    nFine = gwVNoise(wp.zy * 0.85) * wn.x + gwVNoise(wp.xz * 0.85) * wn.y + gwVNoise(wp.xy * 0.85) * wn.z;
    nGrain = gwVNoise(pZY * 3.8) * wn.x + gwVNoise(pXZ * 3.8) * wn.y + gwVNoise(pXY * 3.8) * wn.z;
  }

  float fbm = nMid * 0.52 + nFine * 0.32 + nGrain * 0.16;
  float shade = 1.0 + (nBig - 0.5) * 0.16 * mix(0.4, 1.0, gwDist) + (fbm - 0.5) * 0.16 * gwDist;
  gl_FragColor.rgb *= shade;

  float gwSlope = 1.0 - clamp(vGWWorldNrm.y, 0.0, 1.0);
  float gwRocky = smoothstep(0.28, 0.68, gwSlope);
  vec3 gwGrainTint = mix(vec3(0.90, 0.87, 0.83), vec3(1.08, 1.04, 0.98), fbm);
  gl_FragColor.rgb *= mix(vec3(1.0), gwGrainTint, gwRocky * 0.65);
}`;

let sharedGradientMap = null;
const materialCache = new Map();
const roughnessMapCache = new Map();

/** Deterministic tileable 128x128 spatial roughness maps so no surface reads as uniform flat plastic (§2). */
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

/**
 * Authoritative PBR Material Definition Table (§2).
 * Hero surfaces use MeshPhysicalMaterial with explicit IOR, specularIntensity, clearcoat, sheen & transmission.
 */
export const MATERIAL_DEFINITION_TABLE = Object.freeze({
  glassTower: {
    physical: true,
    roughness: 0.09,
    roughKind: 'glass',
    metalness: 0.10,
    ior: 1.52,
    specularIntensity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transmission: 0.36,
    thickness: 0.65,
    attenuationColor: 0x244e6b,
    attenuationDistance: 2.6,
    envMapIntensity: 1.95,
    envReflect: 0.38,
    specStrength: 0.32
  },
  vehGlass: {
    physical: true,
    canonicalColor: 0x385967,
    roughness: 0.05,
    roughKind: 'glass',
    metalness: 0.12,
    ior: 1.52,
    specularIntensity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.90,
    envReflect: 0.38,
    specStrength: 0.32
  },
  vehiclePaint: {
    physical: true,
    roughness: 0.24,
    roughKind: 'paint',
    metalness: 0.30,
    ior: 1.50,
    specularIntensity: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
    envReflect: 0.20,
    specStrength: 0.22
  },
  water: {
    physical: true,
    roughness: 0.06,
    roughKind: 'water',
    metalness: 0.10,
    ior: 1.33,
    specularIntensity: 1.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.95,
    envReflect: 0.38,
    specStrength: 0.32
  },
  skin: {
    physical: true,
    roughness: 0.56,
    roughKind: 'skin',
    metalness: 0.0,
    ior: 1.45,
    specularIntensity: 0.48,
    sheen: 0.42,
    sheenRoughness: 0.48,
    sheenColor: 0xd97356,
    envMapIntensity: 0.78,
    envReflect: 0.05,
    specStrength: 0.06
  },
  asphalt: {
    physical: true,
    roughness: 0.76,
    roughKind: 'asphalt',
    metalness: 0.03,
    ior: 1.33,
    specularIntensity: 0.58,
    envMapIntensity: 0.74,
    envReflect: 0.08,
    specStrength: 0.09
  },
  plaster: {
    physical: true,
    roughness: 0.86,
    roughKind: 'plaster',
    metalness: 0.01,
    ior: 1.50,
    specularIntensity: 0.42,
    envMapIntensity: 0.50,
    envReflect: 0.04,
    specStrength: 0.04
  },
  zincRoof: {
    physical: false,
    roughness: 0.46,
    roughKind: 'zinc',
    metalness: 0.42,
    ior: 1.50,
    specularIntensity: 0.65,
    envMapIntensity: 1.08,
    envReflect: 0.11,
    specStrength: 0.12
  },
  cloth: {
    physical: true,
    roughness: 0.78,
    roughKind: 'cloth',
    metalness: 0.0,
    ior: 1.46,
    specularIntensity: 0.26,
    sheen: 0.68,
    sheenRoughness: 0.60,
    sheenColor: 0xfff3e0,
    envMapIntensity: 0.62,
    envReflect: 0.04,
    specStrength: 0.04
  },
  terrain: {
    physical: false,
    roughness: 0.93,
    roughKind: 'terrain',
    metalness: 0.0,
    ior: 1.42,
    specularIntensity: 0.18,
    envMapIntensity: 0.34,
    envReflect: 0.02,
    specStrength: 0.02
  },
  granite: {
    physical: false,
    roughness: 0.84,
    roughKind: 'rock',
    metalness: 0.03,
    ior: 1.50,
    specularIntensity: 0.36,
    envMapIntensity: 0.50,
    envReflect: 0.04,
    specStrength: 0.05
  },
  foliage: {
    physical: false,
    roughness: 0.74,
    roughKind: 'foliage',
    metalness: 0.0,
    ior: 1.44,
    specularIntensity: 0.30,
    envMapIntensity: 0.58,
    envReflect: 0.04,
    specStrength: 0.04
  },
  wood: {
    physical: false,
    roughness: 0.85,
    roughKind: 'wood',
    metalness: 0.0,
    ior: 1.48,
    specularIntensity: 0.24,
    envMapIntensity: 0.42,
    envReflect: 0.03,
    specStrength: 0.03
  },
  metalProp: {
    physical: false,
    roughness: 0.44,
    roughKind: 'zinc',
    metalness: 0.56,
    ior: 1.50,
    specularIntensity: 0.72,
    envMapIntensity: 1.02,
    envReflect: 0.12,
    specStrength: 0.12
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

export const ENVIRONMENT_UNIFORMS = {
  uSnow: { value: 0 },
  uRain: { value: 0 },
  uNight: { value: 0 },
  uEnvTime: { value: 0 }
};

export function updateEnvironmentUniforms(timeState, elapsedSeconds) {
  if (!timeState) return;
  const sw = timeState.seasonWeights;
  const snowTarget = sw ? (sw.snow || 0) : 0;
  const rainTarget = sw ? (sw.rainy || 0) : 0;
  const hour = timeState.hour ?? 17.5;
  let night = 0;
  if (hour >= 18.2 || hour <= 5.8) {
    if (hour >= 18.2 && hour < 19.6) night = (hour - 18.2) / 1.4;
    else if (hour > 4.6 && hour <= 5.8) night = (5.8 - hour) / 1.2;
    else night = 1.0;
  }
  ENVIRONMENT_UNIFORMS.uSnow.value = snowTarget;
  ENVIRONMENT_UNIFORMS.uRain.value = rainTarget;
  ENVIRONMENT_UNIFORMS.uNight.value = night;
  ENVIRONMENT_UNIFORMS.uEnvTime.value = elapsedSeconds || 0;
}

export function getToonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const N = 64;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const curved = Math.pow(t, 0.82);
    const lum = Math.round((0.46 + 0.54 * curved) * 255);
    data[i * 4] = lum;
    data[i * 4 + 1] = lum;
    data[i * 4 + 2] = lum;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

/**
 * Creates or returns a cached PBR material from MATERIAL_DEFINITION_TABLE with spatial roughness maps,
 * MeshPhysicalMaterial hero optics, and depth-aware rim (`1 - smoothstep(0.02, 0.25, viewZDepth)`).
 * Strictly enforces <= 28 unique cached materials across the entire game.
 */
export function createToonRimMaterial(key, {
  color = PALETTE.foliageMid,
  rimColor = PALETTE.rimInk,
  rimAlpha = 0.05,
  vertexColors = false,
  flatShading = false,
  map = null,
  roughnessMap = null,
  aoMap = null,
  groundDetail = false
} = {}) {
  const slotId = resolveMaterialSlot(key);
  const def = MATERIAL_DEFINITION_TABLE[slotId];
  const resolvedColor = def.canonicalColor !== undefined ? def.canonicalColor : color;
  const colHex = new THREE.Color(resolvedColor).getHex();
  const cacheKey = `${slotId}:${colHex}:${vertexColors ? 1 : 0}:${flatShading ? 1 : 0}:${map ? map.uuid : ''}:${groundDetail ? 1 : 0}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);

  // Enforce strict <= 28 material budget: if full, share closest existing instance in the same slot (or fallback)
  if (materialCache.size >= MAX_MATERIAL_BUDGET) {
    for (const [k, existing] of materialCache.entries()) {
      if (k.startsWith(`${slotId}:`) && Boolean(existing.vertexColors) === Boolean(vertexColors)) {
        return existing;
      }
    }
    for (const existing of materialCache.values()) {
      if (Boolean(existing.vertexColors) === Boolean(vertexColors)) return existing;
    }
  }

  const rimVec = new THREE.Color(rimColor);
  const rMap = roughnessMap || getCategoryRoughnessMap(def.roughKind);
  const baseParams = {
    color: colHex,
    roughness: def.roughness,
    roughnessMap: rMap,
    metalness: def.metalness,
    envMapIntensity: def.envMapIntensity,
    vertexColors,
    flatShading,
    map,
    aoMap,
    transparent: Boolean(def.transparent),
    opacity: def.opacity ?? 1.0
  };

  let mat;
  if (def.physical) {
    const physParams = {
      ...baseParams,
      ior: def.ior,
      specularIntensity: def.specularIntensity
    };
    if (def.clearcoat) {
      physParams.clearcoat = def.clearcoat;
      physParams.clearcoatRoughness = def.clearcoatRoughness ?? 0.05;
    }
    if (def.sheen) {
      physParams.sheen = def.sheen;
      physParams.sheenRoughness = def.sheenRoughness ?? 0.55;
      physParams.sheenColor = new THREE.Color(def.sheenColor ?? 0xffffff);
    }
    if (def.transmission) {
      physParams.transmission = def.transmission;
      physParams.thickness = def.thickness ?? 0.5;
      physParams.attenuationColor = new THREE.Color(def.attenuationColor ?? 0xffffff);
      physParams.attenuationDistance = def.attenuationDistance ?? 2.0;
    }
    mat = new THREE.MeshPhysicalMaterial(physParams);
  } else {
    mat = new THREE.MeshStandardMaterial(baseParams);
  }

  const useEnvFx = Boolean(groundDetail || map);
  const envRefStr = def.envReflect.toFixed(3);
  const specStrStr = def.specStrength.toFixed(3);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimVec };
    shader.uniforms.uRimAlpha = { value: rimAlpha };
    if (useEnvFx) {
      shader.uniforms.uSnow = ENVIRONMENT_UNIFORMS.uSnow;
      shader.uniforms.uRain = ENVIRONMENT_UNIFORMS.uRain;
      shader.uniforms.uNight = ENVIRONMENT_UNIFORMS.uNight;
      shader.uniforms.uEnvTime = ENVIRONMENT_UNIFORMS.uEnvTime;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         varying vec3 vGWWorldPos;
         varying vec3 vGWWorldNrm;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vGWWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vGWWorldNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
       uniform vec3 uRimColor;
       uniform float uRimAlpha;${useEnvFx ? `
       uniform float uSnow;
       uniform float uRain;
       uniform float uNight;
       uniform float uEnvTime;${GROUND_DETAIL_DECL}` : ''}`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `vec3 gwN = normalize(vNormal);
       vec3 gwV = normalize(vViewPosition);
       float ndv = clamp(dot(gwN, gwV), 0.0, 1.0);
       float omNdv = 1.0 - ndv;
       float fresnel = omNdv * omNdv * omNdv;
       vec3 skyEnv = mix(vec3(0.96, 0.89, 0.76), vec3(0.46, 0.68, 0.90), clamp(gwN.y * 0.5 + 0.5, 0.0, 1.0));
       float groundBounce = clamp(-gwN.y * 0.5 + 0.5, 0.0, 1.0) * (1.0 - ndv * 0.35);
       gl_FragColor.rgb += vec3(0.24, 0.17, 0.11) * (groundBounce * 0.14);
       float specBase = clamp(dot(gwN, vec3(0.42, 0.82, 0.38)), 0.0, 1.0) * ndv;
       float specLobe = specBase * specBase * specBase * specBase;
       gl_FragColor.rgb = mix(gl_FragColor.rgb, skyEnv, clamp(fresnel * ${envRefStr}, 0.0, 0.62));
       gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * (specLobe * ${specStrStr});
       gl_FragColor.rgb *= (1.0 - fresnel * omNdv * 0.14);
       // Depth-aware rim (§2): only near objects (< 100 m), zero rim on distant buildings
       float viewZDepth = clamp(length(vViewPosition) / 400.0, 0.0, 1.0);
       float depthRimFade = 1.0 - smoothstep(0.02, 0.25, viewZDepth);
       float rimEdge = smoothstep(0.30, 0.04, ndv) * uRimAlpha * depthRimFade;
       gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimEdge);${groundDetail ? GROUND_DETAIL_BODY : ''}${useEnvFx ? `
       if (abs(vGWWorldNrm.y) < 0.45) {
         gl_FragColor.rgb *= mix(0.76, 1.0, smoothstep(0.0, 3.2, vGWWorldPos.y));
       }
       float aerialDist = smoothstep(180.0, 2400.0, length(vViewPosition));
       if (aerialDist > 0.005) {
         vec3 aerialCol = mix(vec3(0.76, 0.85, 0.94), vec3(0.95, 0.88, 0.75), clamp(1.0 - vGWWorldNrm.y * 0.5, 0.0, 1.0));
         gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialCol, aerialDist * 0.38);
       }
       if (uSnow + uRain + uNight > 0.01) {
         if (uSnow > 0.01) {
           float snowUp = smoothstep(0.50, 0.85, vGWWorldNrm.y);
           float snowDrift = gwVNoise(vGWWorldPos.xz * 0.14);
           float snowCov = clamp(uSnow * snowUp * (0.72 + 0.45 * snowDrift), 0.0, 0.92);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.93, 0.96, 1.0), snowCov);
         }
         if (uRain > 0.01) {
           float rainUp = smoothstep(0.72, 0.95, vGWWorldNrm.y);
           float puddle = smoothstep(0.56, 0.72, gwVNoise(vGWWorldPos.xz * 0.18));
           float wet = uRain * rainUp;
           gl_FragColor.rgb *= mix(1.0, 0.78, wet * 0.65);
           float glint = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.5) * puddle * wet;
           float ripple = 0.85 + 0.15 * sin(uEnvTime * 6.0 + vGWWorldPos.x * 2.1 + vGWWorldPos.z * 2.3);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.66, 0.78, 0.88), clamp(glint * 0.58 * ripple, 0.0, 0.55));
         }
         if (uNight > 0.01 && abs(vGWWorldNrm.y) < 0.35 && vGWWorldPos.y > 2.2) {
           vec2 winCell = vec2(floor((vGWWorldPos.x + vGWWorldPos.z) * 0.38), floor(vGWWorldPos.y * 0.32));
           vec2 winUv = fract(vec2((vGWWorldPos.x + vGWWorldPos.z) * 0.38, vGWWorldPos.y * 0.32));
           float inWin = step(0.24, winUv.x) * step(winUv.x, 0.76) * step(0.26, winUv.y) * step(winUv.y, 0.74);
           float lit = step(0.48, gwHash21(winCell));
           vec3 glowCol = mix(vec3(1.0, 0.82, 0.45), vec3(0.78, 0.92, 1.0), step(0.82, gwHash21(winCell + 7.1)));
           gl_FragColor.rgb = mix(gl_FragColor.rgb, glowCol, inWin * lit * uNight * 0.78);
         }
       }` : ''}
       #include <dithering_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `pbr-def-${slotId}-${map ? 'map' : 'nomap'}-${aoMap ? 'ao' : 'noao'}-${groundDetail ? 'gd' : 'plain'}`;

  materialCache.set(cacheKey, mat);
  return mat;
}

export function getMaterialCount() {
  return materialCache.size;
}

export function getCachedToonMaterial(keyPrefix, fallbackOpts = {}) {
  const slotId = resolveMaterialSlot(keyPrefix);
  const prefix = `${slotId}:`;
  for (const [k, mat] of materialCache.entries()) {
    if (k.startsWith(prefix)) return mat;
  }
  return createToonRimMaterial(keyPrefix, fallbackOpts);
}

export function createRenderer({ canvas }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = DEFAULT_EXPOSURE;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.skyHorizon);
  scene.fog = new THREE.FogExp2(PALETTE.skyHazeBand, 0.00115);

  let envRT = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vD; void main(){
          float h = clamp(vD.y, -1.0, 1.0);
          vec3 zenith = vec3(0.24, 0.56, 0.88);
          vec3 horizon = vec3(0.98, 0.86, 0.68);
          vec3 ground = vec3(0.42, 0.30, 0.19);
          vec3 col = h >= 0.0 ? mix(horizon, zenith, pow(h, 0.55)) : mix(horizon * 0.72, ground, clamp(-h * 2.2, 0.0, 1.0));
          float sun = pow(max(dot(vD, normalize(vec3(0.45, 0.32, 0.83))), 0.0), 32.0);
          col += vec3(2.2, 1.85, 1.25) * sun;
          gl_FragColor = vec4(col, 1.0);
        }`
      })
    );
    envScene.add(skyDome);
    envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.88;
    skyDome.geometry.dispose();
    skyDome.material.dispose();
    pmrem.dispose();
  } catch { /* fallback cleanly on software GPUs */ }

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4200);
  const pipeline = createPonlaiPipeline({
    renderer,
    scene,
    camera,
    environmentUniforms: ENVIRONMENT_UNIFORMS
  });

  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    renderer.setPixelRatio(Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pipeline.setSize(w, h);
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    pipeline,
    resize,
    update() {
      pipeline.render();
    },
    dispose() {
      window.removeEventListener('resize', resize);
      pipeline.dispose();
      renderer.dispose();
    }
  };
}
