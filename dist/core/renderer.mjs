// Renderer, tone mapping, resize, and the shared Toon + Rim material factory (§5.1–5.3).
//
// Keeps the material pool capped (target ≤ 28 unique materials across the whole game)
// and enforces ACESFilmicToneMapping + SRGBColorSpace so golden hour never washes out.

import * as THREE from 'three';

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

const DEFAULT_EXPOSURE = 1.05;
const MAX_PIXEL_RATIO = 2;

// World-space ground detail: laterite/savanna grain plus a slope-driven granite tint.
// Evaluated in the fragment shader from world position, so it needs no UVs, no texture
// upload, no extra draw call, and it is identical on the heightfield cells and the
// 3.4 km horizon skirt (which carry no uv attribute at all).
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
  // Triplanar weights from the world normal so detail never stretches on steep faces.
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
    // Rotated triplanar FBM eliminates axis-aligned grid blocks on vertical granite cliffs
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

/** Shared dynamic environment shader uniforms (Snow frost, Rain wet puddles, Night glow). */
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

/** 3×1 toon step gradient texture (#9a9a9a, #d0d0d0, #ffffff) per §5.3. */
export function getToonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    0x9a, 0x9a, 0x9a, 255,
    0xd0, 0xd0, 0xd0, 255,
    0xff, 0xff, 0xff, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

/**
 * Creates or returns a cached MeshToonMaterial with the 3-step gradient map and
 * a watercolour dark rim + warm sun highlight edge injected via onBeforeCompile (§5.1, §5.3).
 */
export function createToonRimMaterial(key, {
  color = PALETTE.foliageMid,
  rimColor = PALETTE.rimInk,
  rimAlpha = 0.55,
  vertexColors = false,
  flatShading = false,
  map = null,
  groundDetail = false
} = {}) {
  const cacheKey = `${key}:${color}:${rimColor}:${rimAlpha}:${vertexColors}:${flatShading}:${map ? map.uuid : ''}:${groundDetail}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);

  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    vertexColors,
    flatShading,
    map
  });

  const rimVec = new THREE.Color(rimColor);
  const useEnvFx = Boolean(groundDetail || map);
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
      `float ndv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
       float rimEdge = smoothstep(0.32, 0.06, ndv);${groundDetail ? GROUND_DETAIL_BODY : ''}${useEnvFx ? `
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
       gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimEdge * uRimAlpha);
       #include <dithering_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `toon-rim-${rimAlpha}-${map ? 'map' : 'nomap'}-${groundDetail ? 'gd' : 'plain'}`;

  materialCache.set(cacheKey, mat);
  return mat;
}

export function getMaterialCount() {
  return materialCache.size;
}

/**
 * Returns an existing cached toon-rim material matching the given key prefix
 * (so expansion modules reuse materials and stay strictly under the <= 28 budget).
 */
export function getCachedToonMaterial(keyPrefix, fallbackOpts = {}) {
  const prefix = `${keyPrefix}:`;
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

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4200);

  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    renderer.setPixelRatio(Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    resize,
    update() {
      renderer.render(scene, camera);
    },
    dispose() {
      window.removeEventListener('resize', resize);
      renderer.dispose();
    }
  };
}
