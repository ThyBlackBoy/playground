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
 vec2 wp = vGWWorldPos.xz;
 float gwDist = 1.0 - smoothstep(90.0, 700.0, length(vViewPosition));
 float nBig = gwVNoise(wp * 0.042);
 float nMid = gwVNoise(wp * 0.31);
 float shade = 1.0;
 shade += (nBig - 0.5) * 0.20 * mix(0.5, 1.0, gwDist);
 shade += (nMid - 0.5) * 0.17 * gwDist;
 shade += (gwVNoise(wp * 2.4) - 0.5) * 0.12 * gwDist;
 shade += (gwVNoise(wp * 10.0) - 0.5) * 0.07 * gwDist;
 gl_FragColor.rgb *= shade;
 float gwSlope = 1.0 - clamp(vGWWorldNrm.y, 0.0, 1.0);
 float gwRocky = smoothstep(0.26, 0.66, gwSlope);
 float gwGrain = gwVNoise(wp * 1.6 + vGWWorldPos.y * 0.55) * 0.5
               + gwVNoise(wp * 6.5) * 0.5;
 vec3 gwRockTint = vec3(0.40, 0.375, 0.345) * (0.55 + gwGrain * 0.95);
 gl_FragColor.rgb = mix(gl_FragColor.rgb, gwRockTint, gwRocky * 0.85);
}`;

let sharedGradientMap = null;
const materialCache = new Map();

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
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimVec };
    shader.uniforms.uRimAlpha = { value: rimAlpha };

    if (groundDetail) {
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
       uniform float uRimAlpha;${groundDetail ? GROUND_DETAIL_DECL : ''}`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `float ndv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
       float rimEdge = smoothstep(0.32, 0.06, ndv);${groundDetail ? GROUND_DETAIL_BODY : ''}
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
