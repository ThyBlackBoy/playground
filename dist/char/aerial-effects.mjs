// Sky-drop aerial effects: cloud-deck mist, boost contrails and surface wake.
// Kept in their own module so aerial.mjs stays under the 700-line file cap.
// Every buffer, material and scratch object is allocated at construction time;
// the update paths allocate nothing.

import * as THREE from 'three';

const CLOUD_MIST_COUNT = 26;
const CLOUD_MIST_BOTTOM = 220;
const CLOUD_MIST_TOP = 450;
const CLOUD_MIST_RADIUS = 46;
const CLOUD_MIST_VERT = 86;
const CLOUD_MIST_PEAK = 0.30;

const CONTRAIL_COUNT = 48;
const CONTRAIL_EMIT_DT = 0.045;
const CONTRAIL_LIFE = 1.9;
const CONTRAIL_SPAN = 0.92; // metres from body centre to each wingtip

const WAKE_COUNT = 56;
const WAKE_MAX_AGL = 4;
const WAKE_EMIT_DT = 0.028;
const WAKE_LIFE = 0.72;

const clamp = THREE.MathUtils.clamp;
const _dummy = new THREE.Object3D();
const _basis = new THREE.Matrix4();
const _right = new THREE.Vector3();
const _along = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);
const _scale = new THREE.Vector3();

// One draw call per effect, one shader with a radial alpha falloff so the
// particles read as soft vapour rather than a cloud of square billboards.
// Alpha is an instanced attribute; MeshBasicMaterial ignores a 4th colour
// component, which would make the fades snap instead of easing out.
function makeSoftSpriteMaterial(hex, strength) {
  return new THREE.ShaderMaterial({
  uniforms: {
  uColor: { value: new THREE.Color(hex) },
  uStrength: { value: strength }
  },
  vertexShader: `
  attribute float aAlpha;
  varying float vAlpha;
  varying vec2 vUv;
  void main() {
  vAlpha = aAlpha;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
  }
  `,
  fragmentShader: `
  uniform vec3 uColor;
  uniform float uStrength;
  varying float vAlpha;
  varying vec2 vUv;
  void main() {
  float r = length( vUv - 0.5 ) * 2.0;
  float a = ( 1.0 - smoothstep( 0.18, 1.0, r ) ) * vAlpha * uStrength;
  if ( a <= 0.002 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }
  `,
  transparent: true,
  depthWrite: false,
  fog: false,
  side: THREE.DoubleSide
  });
}

function setAlphaAttribute(geo, count) {
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  alpha.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlpha', alpha);
  return alpha;
}

// A ring of soft puffs that only exists while you are punching through the
// 220-450 m deck. Deterministic placement (never Math.random), one shared
// translucent material, one draw call. No fog: the whole point is seeing it
// from inside the cloud layer.
function buildCloudMist(scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const alpha = setAlphaAttribute(geo, CLOUD_MIST_COUNT);
  for (let i = 0; i < CLOUD_MIST_COUNT; i++) alpha.array[i] = 1;
  alpha.needsUpdate = true;
  const mat = makeSoftSpriteMaterial(0xeaf2ff, CLOUD_MIST_PEAK);
  const inst = new THREE.InstancedMesh(geo, mat, CLOUD_MIST_COUNT);
  inst.visible = false;
  inst.frustumCulled = false;
  inst.renderOrder = 1;
  scene.add(inst);

  // Per-puff size / height slot / drift phase. An LCG keeps the ring even but
  // clearly un-manufactured without touching Math.random.
  const puffs = [];
  let seed = 0x9e3779b9;
  for (let i = 0; i < CLOUD_MIST_COUNT; i++) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  const jitter = seed / 4294967296;
  const a = (i / CLOUD_MIST_COUNT) * Math.PI * 2 + jitter * 0.55;
  const r = CLOUD_MIST_RADIUS * (0.55 + jitter * 0.75);
  puffs.push({
  x: Math.cos(a) * r,
  z: Math.sin(a) * r,
  y: ((i * 31) % 11) / 10, // 0..1 slot inside the deck
  size: 42 + jitter * 38,
  phase: jitter * Math.PI * 2
  });
  }

  let t = 0;
  return {
  inst,
  update(dt, pos, agl) {
  // Entering or leaving the deck is a ramp, not a wall. The band edges are
  // clear air, so the first thing met diving in is a wisp, not a full veil.
  const up = clamp((agl - CLOUD_MIST_BOTTOM) / CLOUD_MIST_VERT, 0, 1);
  const down = clamp((CLOUD_MIST_TOP - agl) / CLOUD_MIST_VERT, 0, 1);
  const depth = Math.min(up, down);
  if (depth < 0.02) {
  inst.visible = false;
  return 0;
  }
  inst.visible = true;
  mat.uniforms.uStrength.value = CLOUD_MIST_PEAK * depth;
  t += dt;
  for (let i = 0; i < CLOUD_MIST_COUNT; i++) {
  const p = puffs[i];
  const wx = pos.x + p.x + Math.sin(t * 0.11 + p.phase) * 1.8;
  const wz = pos.z + p.z;
  const wy = CLOUD_MIST_BOTTOM + p.y * (CLOUD_MIST_TOP - CLOUD_MIST_BOTTOM) + Math.sin(t * 0.22 + p.phase) * 2.2;
  _dummy.position.set(wx, wy, wz);
  // Yaw-only billboard: facing the camera outright would make the ring read
  // as a flat sprite sheet wrapped around the player.
  _dummy.rotation.set(0, Math.atan2(pos.x - wx, pos.z - wz), 0);
  _dummy.scale.set(p.size, p.size * 0.62, 1);
  _dummy.updateMatrix();
  inst.setMatrixAt(i, _dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  return depth;
  },
  // The drift clock is the only state that outlives a frame, so rewinding it
  // makes the ring identical to a fresh one.
  reset() {
  t = 0;
  inst.visible = false;
  mat.uniforms.uStrength.value = CLOUD_MIST_PEAK;
  },
  dispose() {
  geo.dispose();
  mat.dispose();
  scene.remove(inst);
  }
  };
}

// Two ribbon trails, one quad per particle. Each particle's long axis follows
// the velocity vector, so boost reads as vapour being dragged off the wings.
function buildContrails(scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const alpha = setAlphaAttribute(geo, CONTRAIL_COUNT);
  const mat = makeSoftSpriteMaterial(0xdbeaff, 0.5);
  const inst = new THREE.InstancedMesh(geo, mat, CONTRAIL_COUNT);
  inst.frustumCulled = false;
  inst.visible = false;
  inst.renderOrder = 2;
  scene.add(inst);

  // Allocated once; the frame loop only reads and writes into these.
  const px = new Float32Array(CONTRAIL_COUNT);
  const py = new Float32Array(CONTRAIL_COUNT);
  const pz = new Float32Array(CONTRAIL_COUNT);
  const age = new Float32Array(CONTRAIL_COUNT);
  for (let i = 0; i < CONTRAIL_COUNT; i++) age[i] = -1;
  let head = 0;
  let emitAcc = 0;

  const writeAlpha = (i, a) => {
  alpha.array[i] = a;
  };

  const hide = (i) => {
  _dummy.position.set(0, -9999, 0);
  _dummy.scale.set(0, 0, 0);
  _dummy.updateMatrix();
  inst.setMatrixAt(i, _dummy.matrix);
  writeAlpha(i, 0);
  };
  for (let i = 0; i < CONTRAIL_COUNT; i++) hide(i);
  alpha.needsUpdate = true;

  return {
  inst,
  update(dt, pos, vx, vy, vz, boosting) {
  const spd = Math.hypot(vx, vy, vz);
  let yaw = 0;
  let rx = 1;
  let rz = 0;
  if (spd > 0.5) {
  yaw = Math.atan2(vx, vz);
  // Perpendicular to heading in the horizontal plane.
  rx = Math.cos(yaw);
  rz = -Math.sin(yaw);
  }
  const hx = Math.sin(yaw);
  const hz = Math.cos(yaw);

  if (boosting && spd > 6) {
  emitAcc += dt;
  // Bounded bursts so one long stall frame cannot dump the whole pool into
  // a single point in space.
  let guard = 3;
  while (emitAcc >= CONTRAIL_EMIT_DT && guard-- > 0) {
  emitAcc -= CONTRAIL_EMIT_DT;
  for (let s = 0; s < 2; s++) {
  const sgn = s === 0 ? 1 : -1;
  const i = head;
  head = (head + 1) % CONTRAIL_COUNT;
  px[i] = pos.x + rx * CONTRAIL_SPAN * sgn;
  py[i] = pos.y + 0.15;
  pz[i] = pos.z + rz * CONTRAIL_SPAN * sgn;
  age[i] = 0;
  }
  }
  if (emitAcc > CONTRAIL_EMIT_DT) emitAcc = CONTRAIL_EMIT_DT;
  } else {
  emitAcc = 0;
  }

  let live = 0;
  for (let i = 0; i < CONTRAIL_COUNT; i++) {
  if (age[i] < 0) continue;
  age[i] += dt;
  const k = age[i] / CONTRAIL_LIFE;
  if (k >= 1) {
  age[i] = -1;
  hide(i);
  continue;
  }
  live++;
  // Thin and swell as it ages so it reads as vapour rather than a stripe.
  const width = 0.22 + k * 0.55;
  const length = 2.4 + k * 3.0;
  _right.set(rx, 0, rz);
  _along.set(hx, 0, hz);
  _basis.makeBasis(_right, _along, _down);
  _scale.set(width, length, 1);
  _basis.scale(_scale);
  _basis.setPosition(px[i], py[i] + k * 0.35, pz[i]);
  inst.setMatrixAt(i, _basis);
  const fade = 1 - k;
  writeAlpha(i, fade * fade);
  }
  inst.visible = live > 0;
  if (live > 0) {
  inst.instanceMatrix.needsUpdate = true;
  alpha.needsUpdate = true;
  }
  },
  reset() {
  head = 0;
  emitAcc = 0;
  for (let i = 0; i < CONTRAIL_COUNT; i++) {
  age[i] = -1;
  hide(i);
  }
  alpha.needsUpdate = true;
  inst.visible = false;
  },
  dispose() {
  geo.dispose();
  mat.dispose();
  scene.remove(inst);
  }
  };
}

// Spray over the lagoon, dust over the savannah: one pale neutral puff colour
// that reads as either. Only lives under WAKE_MAX_AGL, so normal flight pays a
// single comparison.
function buildSurfaceWake(scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const alpha = setAlphaAttribute(geo, WAKE_COUNT);
  for (let i = 0; i < WAKE_COUNT; i++) alpha.array[i] = 1;
  alpha.needsUpdate = true;
  const mat = makeSoftSpriteMaterial(0xe6dfcc, 0.5);
  const inst = new THREE.InstancedMesh(geo, mat, WAKE_COUNT);
  inst.frustumCulled = false;
  inst.visible = false;
  inst.renderOrder = 1;
  scene.add(inst);

  const px = new Float32Array(WAKE_COUNT);
  const py = new Float32Array(WAKE_COUNT);
  const pz = new Float32Array(WAKE_COUNT);
  const age = new Float32Array(WAKE_COUNT);
  const spin = new Float32Array(WAKE_COUNT);

  const hide = (i) => {
  _dummy.position.set(0, -9999, 0);
  _dummy.scale.set(0, 0, 0);
  _dummy.updateMatrix();
  inst.setMatrixAt(i, _dummy.matrix);
  alpha.array[i] = 0;
  };
  for (let i = 0; i < WAKE_COUNT; i++) {
  age[i] = -1;
  spin[i] = ((i * 7) % 10) / 10;
  hide(i);
  }
  alpha.needsUpdate = true;

  let head = 0;
  let emitAcc = 0;

  return {
  inst,
  update(dt, pos, vx, vz, agl, groundY) {
  const spd = Math.hypot(vx, vz);
  if (agl < WAKE_MAX_AGL && spd > 4) {
  emitAcc += dt;
  let guard = 3;
  while (emitAcc >= WAKE_EMIT_DT && guard-- > 0) {
  emitAcc -= WAKE_EMIT_DT;
  const i = head;
  head = (head + 1) % WAKE_COUNT;
  // Trails the velocity vector, so the wake stays behind you.
  px[i] = pos.x - vx * 0.045;
  pz[i] = pos.z - vz * 0.045;
  py[i] = groundY + 0.5;
  age[i] = 0;
  }
  if (emitAcc > WAKE_EMIT_DT) emitAcc = WAKE_EMIT_DT;
  } else {
  emitAcc = 0;
  }

  let live = 0;
  for (let i = 0; i < WAKE_COUNT; i++) {
  if (age[i] < 0) continue;
  age[i] += dt;
  const k = age[i] / WAKE_LIFE;
  if (k >= 1) {
  age[i] = -1;
  hide(i);
  continue;
  }
  live++;
  // Ground-hugging: a flat disc that spreads fast and never climbs away.
  const s = 1.1 + k * 4.2;
  _dummy.position.set(px[i], py[i] + k * 0.9, pz[i]);
  _dummy.rotation.set(-Math.PI * 0.5, 0, spin[i] + k * 0.6);
  _dummy.scale.set(s, s, 1);
  _dummy.updateMatrix();
  inst.setMatrixAt(i, _dummy.matrix);
  }
  inst.visible = live > 0;
  if (live > 0) inst.instanceMatrix.needsUpdate = true;
  },
  reset() {
  head = 0;
  emitAcc = 0;
  for (let i = 0; i < WAKE_COUNT; i++) {
  age[i] = -1;
  hide(i);
  }
  inst.visible = false;
  },
  dispose() {
  geo.dispose();
  mat.dispose();
  scene.remove(inst);
  }
  };
}

export function createAerialEffects(scene) {
  const cloudMist = buildCloudMist(scene);
  const contrails = buildContrails(scene);
  const surfaceWake = buildSurfaceWake(scene);
  // Held on a captured object rather than `this`, so a destructured `update`
  // behaves identically and the frame loop never allocates.
  const state = { mistDepth: 0 };
  return {
  state,
  update(dt, pos, vx, vy, vz, boosting, agl, groundY) {
  state.mistDepth = cloudMist.update(dt, pos, agl);
  contrails.update(dt, pos, vx, vy, vz, boosting);
  surfaceWake.update(dt, pos, vx, vz, agl, groundY);
  },
  // Canonical-view captures run after arbitrary prior simulation, so every
  // pool is emptied before the single settle frame.
  reset() {
  state.mistDepth = 0;
  cloudMist.reset();
  contrails.reset();
  surfaceWake.reset();
  },
  dispose() {
  cloudMist.dispose();
  contrails.dispose();
  surfaceWake.dispose();
  }
  };
}
