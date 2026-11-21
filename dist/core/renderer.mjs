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
  map = null
} = {}) {
  const cacheKey = `${key}:${color}:${rimColor}:${rimAlpha}:${vertexColors}:${flatShading}:${map ? map.uuid : ''}`;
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
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
       uniform vec3 uRimColor;
       uniform float uRimAlpha;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `float ndv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
       float rimEdge = smoothstep(0.32, 0.06, ndv);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimEdge * uRimAlpha);
       #include <dithering_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `toon-rim-${rimAlpha}-${map ? 'map' : 'nomap'}`;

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
