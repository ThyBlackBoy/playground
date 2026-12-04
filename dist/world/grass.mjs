// GPU-instanced swaying 3-blade wind grass (GAME-DESIGN §4.3: ≤ 4,000 visible blades,
// vertex-shader wind, no shadow casting, 1 draw call, zero per-frame CPU updates).

import * as THREE from 'three';
import { PALETTE, getToonGradientMap } from '../core/renderer.mjs';
import { hash3, mulberry32 } from './terrain.mjs';
import { nigeriaBiomeAt } from './geo.mjs';

const TUFT_COUNT = 2200; // 2,200 3-blade tufts = 19,800 tris, 1 draw call
const PATCH_RADIUS = 62;
const RECENTER_DIST = 24;
const SLICE_BATCH = 20; // Time-sliced repopulation so walking never spikes > 50 ms

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _colBase = new THREE.Color();
const _colLit = new THREE.Color();
const _dryTint = new THREE.Color(0x9aa356); // Guinea-savanna straw olive

// Per-vertex shade within one blade, multiplied over the per-tuft instance colour. Real grass
// self-shades hard at the base and only the tips catch the sun; without this the blades read
// as bright uniform plastic spikes.
// Order matches the 9 vertices pushed below: v0/v1/v3 root, v2/v4..v7 mid, v8 tip.
const BLADE_SHADE = [0.4, 0.4, 0.74, 0.4, 0.74, 0.74, 0.74, 0.74, 1.0];

function createCrossedTuftGeometry() {
  // 3 intersecting tapered blades at 0°, 60°, 120° (9 triangles total)
  const positions = [];
  const normals = [];
  const colors = [];
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  for (let i = 0; i < 3; i++) {
    const a = angles[i];
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const hw = 0.078;
    const midW = 0.05;
    const h1 = 0.3;
    const h2 = 0.6;
    const lean = 0.055 * (i === 0 ? 1 : i === 1 ? -0.8 : 0.6);

    // Lower quad (2 tris)
    positions.push(
      -ca * hw, 0, -sa * hw,
      ca * hw, 0, sa * hw,
      ca * midW + sa * lean * 0.4, h1, sa * midW - ca * lean * 0.4,

      -ca * hw, 0, -sa * hw,
      ca * midW + sa * lean * 0.4, h1, sa * midW - ca * lean * 0.4,
      -ca * midW + sa * lean * 0.4, h1, -sa * midW - ca * lean * 0.4,

      // Upper tip triangle (1 tri)
      -ca * midW + sa * lean * 0.4, h1, -sa * midW - ca * lean * 0.4,
      ca * midW + sa * lean * 0.4, h1, sa * midW - ca * lean * 0.4,
      sa * lean, h2, -ca * lean
    );
    for (let v = 0; v < 9; v++) {
      normals.push(0, 1, 0);
      const s = BLADE_SHADE[v];
      colors.push(s, s, s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export function createWindGrass({ scene, terrain, colliders = [] }) {
  const geo = createCrossedTuftGeometry();
  const windUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.24 }
  };

  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: getToonGradientMap(),
    vertexColors: true,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
       uniform float uTime;
       uniform float uWind;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float swayPhase = uTime * 2.1 + instOrigin.x * 0.14 + instOrigin.z * 0.11;
       float gust = sin(swayPhase) * 0.72 + sin(swayPhase * 2.3 + 1.1) * 0.28;
       float bend = smoothstep(0.04, 0.46, position.y);
       transformed.x += gust * uWind * bend * bend;
       transformed.z += cos(swayPhase * 0.85) * uWind * 0.45 * bend * bend;`
    );
  };
  mat.customProgramCacheKey = () => 'wind-grass-toon';

  const mesh = new THREE.InstancedMesh(geo, mat, TUFT_COUNT);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  let lastCenterX = Infinity;
  let lastCenterZ = Infinity;
  let lastRealMode = false;
  let pendingSlice = null;

  function insideCollider(x, z) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x > c.minX - 1.2 && x < c.maxX + 1.2 && z > c.minZ - 1.2 && z < c.maxZ + 1.2) {
        return true;
      }
    }
    return false;
  }

  function beginSlice(cx, cz) {
    lastCenterX = cx;
    lastCenterZ = cz;
    lastRealMode = Boolean(terrain.realMode);

    if (terrain.realMode && terrain.origin) {
      const biome = nigeriaBiomeAt(terrain.origin.lat);
      _colBase.setHex(biome.grassLit);
    } else {
      _colBase.setHex(PALETTE.foliageLit);
    }
    // Pull both ends toward savanna straw: the reference pack grass reads olive/tan with only
    // the shaded interior staying green, not the saturated lawn green foliage implies.
    _colBase.lerp(_dryTint, 0.46);
    _colLit.setHex(PALETTE.foliageRim).lerp(_dryTint, 0.34);

 const qx = Math.round(cx / RECENTER_DIST);
    const qz = Math.round(cz / RECENTER_DIST);
    pendingSlice = {
      cx,
      cz,
      rng: mulberry32(hash3(918273, qx, qz)),
      attempts: 0,
      placed: 0
    };
  }

  function stepSlice(maxPlacedThisStep) {
    if (!pendingSlice) return;
    const s = pendingSlice;
    const target = Math.min(TUFT_COUNT, s.placed + maxPlacedThisStep);
    const maxAttempts = TUFT_COUNT * 2;
    while (s.attempts < maxAttempts && s.placed < target) {
      s.attempts++;
      const r = Math.sqrt(s.rng()) * PATCH_RADIUS;
      const a = s.rng() * Math.PI * 2;
      const wx = s.cx + Math.cos(a) * r;
      const wz = s.cz + Math.sin(a) * r;
      if (insideCollider(wx, wz)) continue;
      if (terrain.realMode && terrain.isPavedAt?.(wx, wz)) continue;

      const wy = terrain.height(wx, wz);
      if (wy < 0.25 || (!terrain.realMode && wy > 145)) continue;

      const scale = 0.72 + s.rng() * 0.75;
      _dummy.position.set(wx, wy - 0.03, wz);
      _dummy.rotation.set(0, s.rng() * Math.PI * 2, 0);
      _dummy.scale.set(scale, scale * (0.8 + s.rng() * 0.45), scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(s.placed, _dummy.matrix);

      _col.copy(_colBase).lerp(_colLit, 0.28 + s.rng() * 0.44);
 _col.multiplyScalar(0.86 + s.rng() * 0.26);
      mesh.setColorAt(s.placed, _col);
      s.placed++;
    }
    mesh.count = s.placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (s.placed >= TUFT_COUNT || s.attempts >= maxAttempts) {
      pendingSlice = null;
    }
  }

  function populateAround(cx, cz) {
    beginSlice(cx, cz);
    stepSlice(TUFT_COUNT);
  }

  let lastRoadCount = -1;
  function update(dt, focusPos, isAerial = false, windStrength = 0.24) {
    windUniforms.uTime.value += dt;
    windUniforms.uWind.value = windStrength;
    if (isAerial) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const roadCount = terrain.realMode && terrain.getRoadSegCount ? terrain.getRoadSegCount() : 0;
    if (
      lastRealMode !== Boolean(terrain.realMode) ||
      roadCount !== lastRoadCount ||
      Math.hypot(focusPos.x - lastCenterX, focusPos.z - lastCenterZ) > RECENTER_DIST
    ) {
      lastRoadCount = roadCount;
      beginSlice(focusPos.x, focusPos.z);
    }
    if (pendingSlice) {
      stepSlice(SLICE_BATCH);
    }
  }

  return {
    mesh,
    populateAround,
    resetVisualPhase() {
      windUniforms.uTime.value = 0;
    },
    update,
    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(mesh);
    }
  };
}
