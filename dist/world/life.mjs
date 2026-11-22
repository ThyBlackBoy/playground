// Ambient Nigerian Living World: Moving Yellow Danfo Traffic, Walking Pedestrians
// & Wheeling Thermal Birds (4 InstancedMesh draw calls, 0 new materials, zero per-frame allocs).
//
// Populates both the Zuma/Ikeja Sandbox AND Live Real-Nigeria GPS tiles automatically.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { hash3, mulberry32 } from './terrain.mjs';

const DANFO_COUNT = 16;
const NPC_COUNT = 48;
const BIRD_COUNT = 24;

const ANKARA_COLORS = [
  0xd96a2b, 0xf2b705, 0x2f7a6a, 0xb8334f,
  0x3b6ea5, 0xe8d8b8, 0x7c3f8a, 0x4b8a42
];

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

function paintNonIndexed(geo, hex) {
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Compact multi-part Lagos Danfo bus silhouette (body + black stripes + dark windows + 4 wheels, 1 draw call). */
function buildDanfoTrafficGeo() {
  const parts = [];
  const body = new THREE.BoxGeometry(1.9, 1.55, 4.3);
  body.translate(0, 1.15, 0);
  parts.push(paintNonIndexed(body, PALETTE.goldAccent));

  const stripe = new THREE.BoxGeometry(1.94, 0.22, 4.34);
  stripe.translate(0, 0.92, 0);
  parts.push(paintNonIndexed(stripe, PALETTE.rimInk));

  const cabinWin = new THREE.BoxGeometry(1.93, 0.56, 3.6);
  cabinWin.translate(0, 1.50, 0.15);
  parts.push(paintNonIndexed(cabinWin, 0x263844));

  for (const [wx, wz] of [[-0.92, -1.35], [0.92, -1.35], [-0.92, 1.35], [0.92, 1.35]]) {
    const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 8);
    wheel.rotateZ(Math.PI * 0.5);
    wheel.translate(wx, 0.36, wz);
    parts.push(paintNonIndexed(wheel, PALETTE.asphalt));
  }
  return mergeGeometries(parts, false);
}

/** Builds the vibrant Ankara tunic + short sleeves + Nigerian Fila cap (tinted per-instance via instanceColor). */
function buildNpcOutfitGeo() {
  const parts = [];
  // Tailored Ankara tunic/shirt (tapered torso)
  const torso = new THREE.CylinderGeometry(0.20, 0.18, 0.56, 8);
  torso.scale(1.15, 1.0, 0.72);
  torso.translate(0, 1.12, 0);
  parts.push(torso.index ? torso.toNonIndexed() : torso);

  // Lower tunic hem / skirt flare
  const hem = new THREE.CylinderGeometry(0.185, 0.21, 0.18, 8);
  hem.scale(1.12, 1.0, 0.76);
  hem.translate(0, 0.78, 0);
  parts.push(hem.index ? hem.toNonIndexed() : hem);

  // Rounded shoulder caps / short sleeves
  for (const sx of [-0.25, 0.25]) {
    const sleeve = new THREE.CylinderGeometry(0.068, 0.075, 0.19, 7);
    sleeve.rotateZ(sx > 0 ? 0.28 : -0.28);
    sleeve.translate(sx, 1.32, 0);
    parts.push(sleeve.index ? sleeve.toNonIndexed() : sleeve);
  }

  // Collar trim
  const collar = new THREE.CylinderGeometry(0.085, 0.11, 0.06, 8);
  collar.translate(0, 1.41, 0);
  parts.push(collar.index ? collar.toNonIndexed() : collar);

  // Traditional Nigerian Fila / Gele headwear accent band
  const cap = new THREE.CylinderGeometry(0.145, 0.158, 0.11, 10);
  cap.rotateX(-0.14);
  cap.translate(0, 1.72, -0.02);
  parts.push(cap.index ? cap.toNonIndexed() : cap);

  for (const g of parts) {
    if (g.attributes.uv) g.deleteAttribute('uv');
  }
  return mergeGeometries(parts, false);
}

/** Builds lifelike sculpted head, expressive face (eyes, pupils, brows, nose, smile), hair, neck & trousers pelvis. */
function buildNpcHeadPelvisGeo() {
  const parts = [];
  const SKIN = 0x5c3824;
  const SKIN_SHADE = 0x472919;
  const HAIR = 0x181312;
  const EYE_WHITE = 0xf4f2ec;
  const PUPIL = 0x120e0d;
  const LIPS = 0x3b1f19;
  const TROUSER = 0x26313d;
  const BELT = 0x1a1512;

  // Neck
  const neck = new THREE.CylinderGeometry(0.062, 0.072, 0.13, 8);
  neck.translate(0, 1.46, 0);
  parts.push(paintNonIndexed(neck, SKIN_SHADE));

  // Sculpted slightly oval head
  const head = new THREE.SphereGeometry(0.152, 12, 10);
  head.scale(0.92, 1.08, 0.98);
  head.translate(0, 1.61, 0);
  parts.push(paintNonIndexed(head, SKIN));

  // Hair / low-fade afro crown (back & sides, leaving face cleanly visible)
  const hair = new THREE.SphereGeometry(0.156, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hair.scale(0.96, 1.02, 1.02);
  hair.rotateX(-0.22);
  hair.translate(0, 1.63, -0.015);
  parts.push(paintNonIndexed(hair, HAIR));

  // Ears
  for (const ex of [-0.14, 0.14]) {
    const ear = new THREE.SphereGeometry(0.032, 6, 5);
    ear.scale(0.55, 1.15, 0.85);
    ear.translate(ex, 1.60, -0.005);
    parts.push(paintNonIndexed(ear, SKIN_SHADE));
  }

  // Expressive Eyes (white sclera + dark pupils + eyebrows) facing +Z
  for (const ex of [-0.048, 0.048]) {
    const eyeW = new THREE.SphereGeometry(0.022, 6, 5);
    eyeW.scale(1.15, 0.85, 0.55);
    eyeW.translate(ex, 1.625, 0.132);
    parts.push(paintNonIndexed(eyeW, EYE_WHITE));

    const pupil = new THREE.SphereGeometry(0.012, 6, 5);
    pupil.translate(ex, 1.625, 0.143);
    parts.push(paintNonIndexed(pupil, PUPIL));

    const brow = new THREE.BoxGeometry(0.042, 0.011, 0.014);
    brow.rotateZ(ex < 0 ? 0.08 : -0.08);
    brow.translate(ex, 1.654, 0.136);
    parts.push(paintNonIndexed(brow, HAIR));
  }

  // Nose bridge & tip
  const nose = new THREE.BoxGeometry(0.026, 0.044, 0.032);
  nose.translate(0, 1.592, 0.145);
  parts.push(paintNonIndexed(nose, SKIN_SHADE));

  // Warm lips / smile
  const mouth = new THREE.BoxGeometry(0.052, 0.016, 0.018);
  mouth.translate(0, 1.545, 0.136);
  parts.push(paintNonIndexed(mouth, LIPS));

  // Belt & trouser hips/pelvis
  const belt = new THREE.CylinderGeometry(0.186, 0.186, 0.055, 8);
  belt.scale(1.12, 1.0, 0.76);
  belt.translate(0, 0.85, 0);
  parts.push(paintNonIndexed(belt, BELT));

  const pelvis = new THREE.CylinderGeometry(0.18, 0.17, 0.14, 8);
  pelvis.scale(1.1, 1.0, 0.74);
  pelvis.translate(0, 0.76, 0);
  parts.push(paintNonIndexed(pelvis, TROUSER));

  return mergeGeometries(parts, false);
}

/** Articulated leg (thigh + calf + shoe), pivoted at hip origin (0, 0, 0). */
function buildNpcLegGeo() {
  const parts = [];
  const TROUSER = 0x26313d;
  const SHOE = 0x1b1918;
  const SOLE = 0xdcd8ce;

  const thigh = new THREE.CylinderGeometry(0.072, 0.060, 0.36, 7);
  thigh.translate(0, -0.18, 0);
  parts.push(paintNonIndexed(thigh, TROUSER));

  const calf = new THREE.CylinderGeometry(0.056, 0.048, 0.34, 7);
  calf.translate(0, -0.52, 0);
  parts.push(paintNonIndexed(calf, TROUSER));

  const shoe = new THREE.BoxGeometry(0.095, 0.075, 0.19);
  shoe.translate(0, -0.72, 0.035);
  parts.push(paintNonIndexed(shoe, SHOE));

  const sole = new THREE.BoxGeometry(0.10, 0.024, 0.20);
  sole.translate(0, -0.765, 0.035);
  parts.push(paintNonIndexed(sole, SOLE));

  return mergeGeometries(parts, false);
}

/** Articulated arm (upper arm + forearm + hand), pivoted at shoulder origin (0, 0, 0). */
function buildNpcArmGeo() {
  const parts = [];
  const SKIN = 0x5c3824;
  const SKIN_SHADE = 0x472919;

  const upper = new THREE.CylinderGeometry(0.050, 0.044, 0.26, 7);
  upper.translate(0, -0.15, 0);
  parts.push(paintNonIndexed(upper, SKIN));

  const forearm = new THREE.CylinderGeometry(0.042, 0.035, 0.25, 7);
  forearm.translate(0, -0.38, 0.015);
  parts.push(paintNonIndexed(forearm, SKIN));

  const hand = new THREE.SphereGeometry(0.042, 7, 6);
  hand.scale(0.85, 1.15, 0.9);
  hand.translate(0, -0.53, 0.025);
  parts.push(paintNonIndexed(hand, SKIN_SHADE));

  return mergeGeometries(parts, false);
}

export function createLivingWorld({ scene, terrain, sandboxRoadAnchor, villageAnchor }) {
  const group = new THREE.Group();
  scene.add(group);

  // Reuse existing cached toon/rim materials (0 new materials!)
  const danfoMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: true, rimAlpha: 0.35 });
  const npcBodyMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.5 });
  const birdMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.45 });

  // 1. Moving Yellow Danfo Bus Traffic (1 draw call)
  const danfoGeo = buildDanfoTrafficGeo();
  const danfoInst = new THREE.InstancedMesh(danfoGeo, danfoMat, DANFO_COUNT);
  danfoInst.castShadow = true;
  danfoInst.receiveShadow = true;
  danfoInst.frustumCulled = false;
  group.add(danfoInst);

  // 2. Lifelike Articulated Walking Nigerian Pedestrians (6 instanced draw calls, 0 new materials)
  const npcBodyInst = new THREE.InstancedMesh(buildNpcOutfitGeo(), npcBodyMat, NPC_COUNT);
  const npcHeadInst = new THREE.InstancedMesh(buildNpcHeadPelvisGeo(), danfoMat, NPC_COUNT);
  const legGeo = buildNpcLegGeo();
  const armGeo = buildNpcArmGeo();
  const npcLegLInst = new THREE.InstancedMesh(legGeo, danfoMat, NPC_COUNT);
  const npcLegRInst = new THREE.InstancedMesh(legGeo, danfoMat, NPC_COUNT);
  const npcArmLInst = new THREE.InstancedMesh(armGeo, danfoMat, NPC_COUNT);
  const npcArmRInst = new THREE.InstancedMesh(armGeo, danfoMat, NPC_COUNT);

  for (const inst of [npcBodyInst, npcHeadInst, npcLegLInst, npcLegRInst, npcArmLInst, npcArmRInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
  }
  group.add(npcBodyInst, npcHeadInst, npcLegLInst, npcLegRInst, npcArmLInst, npcArmRInst);

  // 3. Wheeling Sky Birds (1 draw call)
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.35,   -0.95, 0.14, -0.15,  0, 0, -0.25,
    0, 0, 0.35,    0, 0, -0.25,        0.95, 0.14, -0.15
  ], 3));
  birdGeo.computeVertexNormals();
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_COUNT);
  birdInst.castShadow = false;
  birdInst.frustumCulled = false;
  group.add(birdInst);

  // Deterministic entity pools (allocated once)
  const danfos = [];
  const npcs = [];
  const birds = [];
  const rng = mulberry32(hash3(20261121, 505, 909));

  for (let i = 0; i < DANFO_COUNT; i++) {
    danfos.push({
      cx: 0, cz: 0, yaw: 0, span: 70, speed: 6.5 + rng() * 5.0,
      phase: rng() * Math.PI * 2, dir: i % 2 === 0 ? 1 : -1
    });
  }

  for (let i = 0; i < NPC_COUNT; i++) {
    npcs.push({
      cx: 0, cz: 0, radius: 8 + rng() * 24, angle: rng() * Math.PI * 2,
      angVel: (rng() > 0.5 ? 1 : -1) * (0.08 + rng() * 0.14),
      bobPhase: rng() * Math.PI * 2,
      scale: 0.92 + rng() * 0.18
    });
    npcBodyInst.setColorAt(i, _col.setHex(ANKARA_COLORS[i % ANKARA_COLORS.length]));
  }
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;

  for (let i = 0; i < BIRD_COUNT; i++) {
    birds.push({
      radius: 45 + rng() * 140,
      alt: 36 + rng() * 75,
      angle: rng() * Math.PI * 2,
      angVel: 0.16 + rng() * 0.18,
      flapPhase: rng() * Math.PI * 2
    });
  }

  function seedSandbox() {
    for (let i = 0; i < DANFO_COUNT; i++) {
      const useVillage = i < 6;
      const anchor = useVillage ? villageAnchor : sandboxRoadAnchor;
      // Keep ambient Suleja road traffic well clear of the village spawn clearing
      danfos[i].cx = anchor.x + (useVillage ? -32 + (i % 3) * 24 : ((i % 3) - 1) * 18);
      danfos[i].cz = anchor.z + (useVillage ? 28 + (i % 2) * 14 : ((i % 4) - 1.5) * 18);
      danfos[i].yaw = useVillage ? Math.PI * 0.5 : (anchor.yaw || 0);
      danfos[i].span = useVillage ? 65 : 85;
    }
    for (let i = 0; i < NPC_COUNT; i++) {
      const useVillage = i < 20;
      const anchor = useVillage ? villageAnchor : sandboxRoadAnchor;
      npcs[i].cx = anchor.x + Math.cos(i * 1.7) * 18;
      npcs[i].cz = anchor.z + Math.sin(i * 1.7) * 18;
    }
  }

  /** Re-anchors moving Danfos & pedestrians onto real Nigerian road spots when live tiles load. */
  function seedFromLiveRoads(roadSpots) {
    if (!roadSpots || roadSpots.length === 0) return;
    for (let i = 0; i < DANFO_COUNT; i++) {
      const spot = roadSpots[i % roadSpots.length];
      danfos[i].cx = spot.x;
      danfos[i].cz = spot.z;
      danfos[i].yaw = spot.yaw;
      danfos[i].span = 95;
    }
    for (let i = 0; i < NPC_COUNT; i++) {
      const spot = roadSpots[i % roadSpots.length];
      npcs[i].cx = spot.x + Math.cos(i * 2.1) * 10;
      npcs[i].cz = spot.z + Math.sin(i * 2.1) * 10;
    }
  }

  seedSandbox();

  let clock = 0;
  let frameTick = 0;

  function update(dt, focusPos) {
    clock += dt;
    frameTick++;
    // Throttle ambient matrix upload to every 2nd frame (~30 Hz) to save 50% CPU during cell streaming
    if (dt > 0 && (frameTick & 1) === 1) return;

    // 1. Update moving yellow Danfos (back-and-forth street loop)
    for (let i = 0; i < DANFO_COUNT; i++) {
      const d = danfos[i];
      const t = Math.sin(clock * (d.speed / d.span) + d.phase);
      const cosT = Math.cos(clock * (d.speed / d.span) + d.phase);
      const dist = t * d.span;
      const heading = cosT >= 0 ? d.yaw : d.yaw + Math.PI;
      const laneOff = cosT >= 0 ? 2.1 : -2.1;
      const wx = d.cx + Math.sin(d.yaw) * dist + Math.cos(d.yaw) * laneOff;
      const wz = d.cz + Math.cos(d.yaw) * dist - Math.sin(d.yaw) * laneOff;
      const wy = terrain.height(wx, wz);

      _dummy.position.set(wx, wy + 0.08, wz);
      _dummy.rotation.set(0, heading, Math.sin(clock * 14 + i) * 0.015);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      danfoInst.setMatrixAt(i, _dummy.matrix);
    }
    danfoInst.instanceMatrix.needsUpdate = true;

    // 2. Update lifelike articulated walking Nigerian pedestrians
    _dummy.rotation.order = 'YXZ';
    for (let i = 0; i < NPC_COUNT; i++) {
      const n = npcs[i];
      const ang = n.angle + clock * n.angVel;
      const wx = n.cx + Math.cos(ang) * n.radius;
      const wz = n.cz + Math.sin(ang) * n.radius;
      const wy = terrain.height(wx, wz);

      // Exact tangent heading so face (+Z) always points in walking direction
      const vx = -Math.sin(ang) * n.angVel;
      const vz = Math.cos(ang) * n.angVel;
      const heading = Math.atan2(vx, vz);
      const stride = Math.sin(clock * 6.2 + n.bobPhase);
      const strideBob = Math.abs(stride) * 0.055;
      const s = n.scale;
      const rightX = Math.cos(heading);
      const rightZ = -Math.sin(heading);

      // Torso, Ankara tunic, sculpted head, face, hair & Fila cap
      _dummy.position.set(wx, wy + strideBob, wz);
      _dummy.rotation.set(0.03, heading, stride * 0.03);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, _dummy.matrix);
      npcHeadInst.setMatrixAt(i, _dummy.matrix);

      // Articulated swinging legs (pivoted at hips)
      const hipY = wy + strideBob + 0.78 * s;
      const hipW = 0.105 * s;
      _dummy.position.set(wx - rightX * hipW, hipY, wz - rightZ * hipW);
      _dummy.rotation.set(stride * 0.48, heading, 0);
      _dummy.updateMatrix();
      npcLegLInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(wx + rightX * hipW, hipY, wz + rightZ * hipW);
      _dummy.rotation.set(-stride * 0.48, heading, 0);
      _dummy.updateMatrix();
      npcLegRInst.setMatrixAt(i, _dummy.matrix);

      // Articulated swinging arms (opposite phase to legs, pivoted at shoulders)
      const shY = wy + strideBob + 1.34 * s;
      const shW = 0.265 * s;
      _dummy.position.set(wx - rightX * shW, shY, wz - rightZ * shW);
      _dummy.rotation.set(-stride * 0.42, heading, 0.06);
      _dummy.updateMatrix();
      npcArmLInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(wx + rightX * shW, shY, wz + rightZ * shW);
      _dummy.rotation.set(stride * 0.42, heading, -0.06);
      _dummy.updateMatrix();
      npcArmRInst.setMatrixAt(i, _dummy.matrix);
    }
    _dummy.rotation.order = 'XYZ';
    npcBodyInst.instanceMatrix.needsUpdate = true;
    npcHeadInst.instanceMatrix.needsUpdate = true;
    npcLegLInst.instanceMatrix.needsUpdate = true;
    npcLegRInst.instanceMatrix.needsUpdate = true;
    npcArmLInst.instanceMatrix.needsUpdate = true;
    npcArmRInst.instanceMatrix.needsUpdate = true;

    // 3. Update wheeling sky birds centered lazily near player
    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;
    const fy = focusPos ? focusPos.y : 0;
    for (let i = 0; i < BIRD_COUNT; i++) {
      const b = birds[i];
      const ang = b.angle + clock * b.angVel;
      const wx = fx + Math.cos(ang) * b.radius;
      const wz = fz + Math.sin(ang) * b.radius;
      const wy = Math.max(fy + 22, terrain.height(wx, wz) + b.alt) + Math.sin(clock * 1.5 + i) * 3.5;
      const flap = 0.75 + Math.sin(clock * 8.5 + b.flapPhase) * 0.35;

      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(0, -ang, 0.18);
      _dummy.scale.set(1.1, flap, 1.1);
      _dummy.updateMatrix();
      birdInst.setMatrixAt(i, _dummy.matrix);
    }
    birdInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    seedSandbox,
    seedFromLiveRoads,
    resetPhase() {
      clock = 0;
    },
    update,
    dispose() {
      danfoGeo.dispose();
      npcBodyInst.geometry.dispose();
      npcHeadInst.geometry.dispose();
      legGeo.dispose();
      armGeo.dispose();
      birdGeo.dispose();
      scene.remove(group);
    }
  };
}
