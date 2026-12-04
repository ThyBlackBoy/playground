// Renderer, tone mapping, resize, and the shared PBR Material Factory (§5.1–5.3, Realism Pass §2–§3).
// Material Definition Table lives in material-table.mjs so both files stay well below 700 lines.

import * as THREE from 'three';
import { createPonlaiPipeline } from './ponlai-pipeline.mjs';
import {
  MATERIAL_DEFINITION_TABLE,
  getCategoryRoughnessMap,
  resolveMaterialSlot
} from './material-table.mjs';

export { MATERIAL_DEFINITION_TABLE, getCategoryRoughnessMap, resolveMaterialSlot };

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
const DEFAULT_EXPOSURE = 1.12;
const MAX_PIXEL_RATIO = 1.5; // smoothed: 2x->1.5x fill-rate, keeps screenshot scale near baseline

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

export const ENVIRONMENT_UNIFORMS = {
  uSnow: { value: 0 },
  uRain: { value: 0 },
  uRoadWetness: { value: 0 },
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

export function updateRoadWetness(dt) {
  const wetness = ENVIRONMENT_UNIFORMS.uRoadWetness;
  const rain = THREE.MathUtils.clamp(ENVIRONMENT_UNIFORMS.uRain.value, 0, 1);
  const response = rain > wetness.value ? 0.48 : 0.045;
  wetness.value += (rain - wetness.value) * (1 - Math.exp(-response * dt));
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

export function createToonRimMaterial(key, {
  color = PALETTE.foliageMid,
  rimColor = PALETTE.rimInk,
  rimAlpha = 0.05,
  vertexColors = false,
  flatShading = false,
  map = null,
  roughnessMap = null,
  aoMap = null,
  metalnessMap = null,
  groundDetail = false
} = {}) {
  const slotId = resolveMaterialSlot(key);
  const def = MATERIAL_DEFINITION_TABLE[slotId];
  const resolvedColor = def.canonicalColor !== undefined ? def.canonicalColor : color;
  const colHex = new THREE.Color(resolvedColor).getHex();
  const cacheKey = `${slotId}:${colHex}:${vertexColors ? 1 : 0}:${flatShading ? 1 : 0}:${map ? map.uuid : ''}:${groundDetail ? 1 : 0}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);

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
    metalnessMap,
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
    const physParams = { ...baseParams, ior: def.ior, specularIntensity: def.specularIntensity };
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

  const wetRoad = slotId === 'asphalt';
  const useEnvFx = Boolean(groundDetail || map || wetRoad);
  const facadeGrid = map?.userData?.facadeGrid || null;
  const facadeMaxIdx = map?.userData?.facadeMaxIdx ?? 5;
  const envRefStr = def.envReflect.toFixed(3);
  const specStrStr = def.specStrength.toFixed(3);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimVec };
    shader.uniforms.uRimAlpha = { value: rimAlpha };
    if (facadeGrid) {
      shader.uniforms.uFacadeGrid = { value: new THREE.Vector2(facadeGrid[0], facadeGrid[1]) };
      shader.uniforms.uFacadeMaxIdx = { value: facadeMaxIdx };
    }
    if (wetRoad) shader.uniforms.uRoadWetness = ENVIRONMENT_UNIFORMS.uRoadWetness;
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
       uniform float uRimAlpha;${facadeGrid ? `
       uniform vec2 uFacadeGrid;
       uniform float uFacadeMaxIdx;` : ''}${useEnvFx ? `
       uniform float uSnow;
       uniform float uRain;
       uniform float uNight;
       uniform float uEnvTime;${wetRoad ? '\n       uniform float uRoadWetness;' : ''}${GROUND_DETAIL_DECL}` : ''}`
    );
    if (wetRoad) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float gwWetPool = 0.0;
         if (uRoadWetness > 0.003) {
           vec2 road = vGWWorldPos.xz;
           float distanceFade = 1.0 - smoothstep(70.0, 190.0, length(vViewPosition));
           float roadWet = uRoadWetness * smoothstep(0.68, 0.92, vGWWorldNrm.y);
           float depressions = gwVNoise(road * 0.33) * 0.76 + gwVNoise(road * 1.38) * 0.24;
           float pool = smoothstep(0.50, 0.70, depressions) * distanceFade;
           float pooledWater = pool * smoothstep(0.12, 0.60, roadWet);
           gwWetPool = pooledWater;
           float slick = clamp(roadWet * 0.78 + pooledWater * 0.32, 0.0, 1.0);
           roughnessFactor = mix(roughnessFactor, mix(0.32, 0.06, pooledWater), slick);
           diffuseColor.rgb *= 1.0 - 0.36 * roadWet - 0.16 * pooledWater;
         }`
      );
    }
    if (facadeGrid) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `float gwWindowMask = 0.0;
         #ifdef USE_MAP
          float gwVarIdx = clamp(floor((vMapUv.y + 1.0) / 16.0), 0.0, uFacadeMaxIdx);
          float gwLocalVy = vMapUv.y - gwVarIdx * 16.0;
          vec2 gwContUv = vec2(vMapUv.x, gwLocalVy);
          vec2 gwTileUv = fract(gwContUv);
          vec2 gwCellOrig = vec2(mod(gwVarIdx, uFacadeGrid.x), floor(gwVarIdx / uFacadeGrid.x)) / uFacadeGrid;
          vec2 gwPad = vec2(0.003, 0.003);
          vec2 gwAtlasUv = gwCellOrig + mix(gwPad, (vec2(1.0) / uFacadeGrid) - gwPad, gwTileUv);
          vec4 sampledDiffuseColor = textureGrad( map, gwAtlasUv, dFdx(gwContUv) / uFacadeGrid, dFdy(gwContUv) / uFacadeGrid );
          // Detect glass window panes (cool slate-blue low-luma pixels in facade atlas) for specular sky glint + interior depth
          float gwLum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          gwWindowMask = smoothstep(0.02, 0.08, sampledDiffuseColor.b - sampledDiffuseColor.r) * (1.0 - smoothstep(0.42, 0.62, gwLum));
          if (gwWindowMask > 0.05) {
            // Subtle parallax interior room shading (depth illusion as camera orbits/walks past)
            vec2 parShift = normalize(vViewPosition).xy * 0.16;
            float roomShade = 0.72 + 0.28 * fract(sin(dot(floor(gwContUv * 3.0 + parShift), vec2(12.9898, 78.233))) * 43758.5453);
            sampledDiffuseColor.rgb *= mix(1.0, roomShade, gwWindowMask * 0.55);
          }
          diffuseColor *= sampledDiffuseColor;
         #endif`
      );
    }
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
       gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * (specLobe * ${specStrStr});${facadeGrid ? `
       if (gwWindowMask > 0.05) {
         // Crisp architectural glass reflection on window panes (plaster walls stay matte!)
         vec3 glassSky = mix(vec3(0.45, 0.68, 0.88), vec3(0.98, 0.90, 0.76), fresnel);
         float glassSun = pow(max(dot(reflect(-gwV, gwN), normalize(vec3(0.42, 0.68, 0.58))), 0.0), 28.0);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, glassSky, gwWindowMask * clamp(0.18 + fresnel * 0.62, 0.0, 0.72));
         gl_FragColor.rgb += vec3(1.0, 0.95, 0.82) * (glassSun * gwWindowMask * 0.55);
       }` : ''}${wetRoad ? `
       if (gwWetPool > 0.04) {
         // Wet-road mirror reflections + animated concentric raindrop puddle ripples
         vec2 pCell = fract(vGWWorldPos.xz * 0.55) - 0.5;
         float pDist = length(pCell);
         float pWave = sin(pDist * 38.0 - uEnvTime * 8.5) * exp(-pDist * 5.2) * uRain;
         vec3 wetReflCol = mix(skyEnv * 0.85, vec3(0.95, 0.72, 0.36) * 0.48 + vec3(0.10, 0.14, 0.24), uNight);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, wetReflCol, clamp(gwWetPool * (0.28 + fresnel * 0.58), 0.0, 0.76));
         gl_FragColor.rgb += vec3(0.75, 0.84, 0.92) * (max(0.0, pWave) * gwWetPool * 0.24);
       }` : ''}
       gl_FragColor.rgb *= (1.0 - fresnel * omNdv * 0.14);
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
         }${wetRoad ? '' : `
         if (uRain > 0.01) {
           float rainUp = smoothstep(0.72, 0.95, vGWWorldNrm.y);
           float puddle = smoothstep(0.56, 0.72, gwVNoise(vGWWorldPos.xz * 0.18));
           float wet = uRain * rainUp;
           gl_FragColor.rgb *= mix(1.0, 0.78, wet * 0.65);
           float glint = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.5) * puddle * wet;
           float ripple = 0.85 + 0.15 * sin(uEnvTime * 6.0 + vGWWorldPos.x * 2.1 + vGWWorldPos.z * 2.3);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.66, 0.78, 0.88), clamp(glint * 0.58 * ripple, 0.0, 0.55));
         }`}
         if (uNight > 0.01 && abs(vGWWorldNrm.y) < 0.35 && vGWWorldPos.y > 2.2) {
           // Golden-hour twilight reflection on upper glass/tower facades as sun dips below horizon
           float duskGlow = smoothstep(0.01, 0.28, uNight) * (1.0 - smoothstep(0.50, 0.94, uNight));
           float tallFactor = smoothstep(10.0, 58.0, vGWWorldPos.y);
           gl_FragColor.rgb += vec3(1.0, 0.56, 0.24) * (fresnel * duskGlow * (0.22 + 0.34 * tallFactor));
           // Floor-by-floor progressive window ignition as dusk deepens into Lagos night
           vec2 winCell = vec2(floor((vGWWorldPos.x + vGWWorldPos.z) * 0.38), floor(vGWWorldPos.y * 0.32));
           vec2 winUv = fract(vec2((vGWWorldPos.x + vGWWorldPos.z) * 0.38, vGWWorldPos.y * 0.32));
           float inWin = step(0.22, winUv.x) * step(winUv.x, 0.78) * step(0.24, winUv.y) * step(winUv.y, 0.76);
           float cellRand = gwHash21(winCell);
           float floorWave = gwHash21(vec2(winCell.y * 1.37, floor((vGWWorldPos.x - vGWWorldPos.z) * 0.06)));
           float winThresh = 0.05 + 0.62 * fract(cellRand * 0.65 + floorWave * 0.35);
           float winOn = smoothstep(winThresh - 0.08, winThresh + 0.10, uNight) * step(0.36, cellRand);
           float pal = gwHash21(winCell + 7.1);
           vec3 glowCol = pal > 0.84 ? vec3(0.76, 0.92, 1.0)
                        : pal > 0.52 ? vec3(1.0, 0.82, 0.44)
                        : vec3(1.0, 0.66, 0.28);
           float crownBoost = 1.0 + 0.28 * smoothstep(38.0, 110.0, vGWWorldPos.y);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, glowCol * crownBoost, clamp(inWin * winOn * 0.86, 0.0, 0.92));
           // Pulsing red rooftop aviation beacon glow on skyscrapers > 72m
           if (vGWWorldPos.y > 72.0) {
             float pulse = 0.5 + 0.5 * sin(uEnvTime * 4.2 + floor(vGWWorldPos.x * 0.02));
             float topBand = smoothstep(72.0, 128.0, vGWWorldPos.y);
             gl_FragColor.rgb += vec3(1.0, 0.16, 0.10) * (pulse * topBand * uNight * 0.14);
           }
         }
       }` : ''}
       #include <dithering_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `pbr-def-${slotId}-${facadeGrid ? 'atlas' : map ? 'map' : 'nomap'}-${aoMap ? 'ao' : 'noao'}-${groundDetail ? 'gd' : 'plain'}`;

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
  renderer.shadowMap.type = THREE.PCFShadowMap; // smoothed: PCFSoft filtering is GPU-heavy, PCF looks same at 1024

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
