// Renderer, tone mapping, resize, and the shared Toon + Rim material factory (§5.1–5.3).
//
// Keeps the material pool capped (target ≤ 28 unique materials across the whole game)
// and enforces ACESFilmicToneMapping + SRGBColorSpace so golden hour never washes out.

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

/**
 * 64×1 smooth physically-curved PBR diffuse wrap gradient (LinearFilter).
 * Replaces the old 3-step cartoon cel-shader bands with continuous physical shading
 * and soft shadow penumbra falloff while keeping 100% compatibility with all materials.
 */
export function getToonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const N = 64;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    // Physically-inspired wrapped Oren-Nayar / half-Lambert diffuse curve with deep ambient shadow floor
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

function inferPbrProfile(key = '') {
  const k = String(key).toLowerCase();
  if (k.includes('glass')) return { roughness: 0.08, metalness: 0.72, envMapIntensity: 1.85, envReflect: 0.42, specPower: 64.0, specStrength: 0.35 };
  if (k.includes('water')) return { roughness: 0.10, metalness: 0.25, envMapIntensity: 1.65, envReflect: 0.36, specPower: 48.0, specStrength: 0.30 };
  if (k.includes('danfo') || k.includes('keke') || k.includes('veh')) {
    return { roughness: 0.28, metalness: 0.42, envMapIntensity: 1.25, envReflect: 0.18, specPower: 32.0, specStrength: 0.18 };
  }
  if (k.includes('roof')) {
    return { roughness: 0.46, metalness: 0.36, envMapIntensity: 1.05, envReflect: 0.10, specPower: 18.0, specStrength: 0.12 };
  }
  if (k.includes('road') || k.includes('asphalt')) {
    return { roughness: 0.74, metalness: 0.04, envMapIntensity: 0.72, envReflect: 0.08, specPower: 14.0, specStrength: 0.08 };
  }
  if (k.includes('terrain') || k.includes('ground') || k.includes('grass') || k.includes('earth')) {
    return { roughness: 0.94, metalness: 0.0, envMapIntensity: 0.32, envReflect: 0.02, specPower: 6.0, specStrength: 0.02 };
  }
  if (k.includes('wall') || k.includes('concrete') || k.includes('zuma')) {
    return { roughness: 0.88, metalness: 0.02, envMapIntensity: 0.45, envReflect: 0.04, specPower: 8.0, specStrength: 0.04 };
  }
  if (k.includes('skin') || k.includes('char') || k.includes('cloth') || k.includes('shirt') || k.includes('pants')) {
    return { roughness: 0.64, metalness: 0.02, envMapIntensity: 0.78, envReflect: 0.06, specPower: 12.0, specStrength: 0.06 };
  }
  return { roughness: 0.80, metalness: 0.02, envMapIntensity: 0.72, envReflect: 0.06, specPower: 10.0, specStrength: 0.05 };
}

/**
 * Creates or returns a cached true-PBR MeshStandardMaterial with PMREM sky reflections,
 * real roughness/metalness, ground-bounce radiance, aerial perspective, rain puddles & night windows.
 */
export function createToonRimMaterial(key, {
  color = PALETTE.foliageMid,
  rimColor = PALETTE.rimInk,
  rimAlpha = 0.05,
  vertexColors = false,
  flatShading = false,
  map = null,
  groundDetail = false
} = {}) {
  const cacheKey = `${key}:${color}:${rimColor}:${rimAlpha}:${vertexColors}:${flatShading}:${map ? map.uuid : ''}:${groundDetail}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);

  const rimVec = new THREE.Color(rimColor);
  const pbr = inferPbrProfile(key);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    envMapIntensity: pbr.envMapIntensity,
    vertexColors,
    flatShading,
    map
  });
  const useEnvFx = Boolean(groundDetail || map);
  const envRefStr = pbr.envReflect.toFixed(3);
  const specPowStr = pbr.specPower.toFixed(1);
  const specStrStr = pbr.specStrength.toFixed(3);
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
       // Ponlai-inspired warm terracotta ground-bounce radiance on downward/side-facing surfaces
       float groundBounce = clamp(-gwN.y * 0.5 + 0.5, 0.0, 1.0) * (1.0 - ndv * 0.35);
       gl_FragColor.rgb += vec3(0.24, 0.17, 0.11) * (groundBounce * 0.14);
       float specBase = clamp(dot(gwN, vec3(0.42, 0.82, 0.38)), 0.0, 1.0) * ndv;
       float specLobe = specBase * specBase * specBase * specBase;
       gl_FragColor.rgb = mix(gl_FragColor.rgb, skyEnv, clamp(fresnel * ${envRefStr}, 0.0, 0.62));
       gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * (specLobe * ${specStrStr});
       gl_FragColor.rgb *= (1.0 - fresnel * omNdv * 0.14);${groundDetail ? GROUND_DETAIL_BODY : ''}${useEnvFx ? `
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
  mat.customProgramCacheKey = () => `pbr-rim-${rimAlpha}-${map ? 'map' : 'nomap'}-${groundDetail ? 'gd' : 'plain'}`;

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

  // Real Sky & Golden-Hour Sun PMREM Environment Reflection Map (lights all PBR .glb cars, glass & buildings!)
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
