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

export function createLivingWorld({ scene, terrain, sandboxRoadAnchor, villageAnchor }) {
  const group = new THREE.Group();
  scene.add(group);

  // Reuse existing cached toon/rim materials (0 new materials!)
  const danfoMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: true, rimAlpha: 0.35 });
  const npcBodyMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.5 });
  const npcHeadMat = createToonRimMaterial('propTable', { color: PALETTE.earthWet, rimAlpha: 0.5 });
  const birdMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.45 });

  // 1. Moving Yellow Danfo Bus Traffic (1 draw call)
  const danfoGeo = buildDanfoTrafficGeo();
  const danfoInst = new THREE.InstancedMesh(danfoGeo, danfoMat, DANFO_COUNT);
  danfoInst.castShadow = true;
  danfoInst.receiveShadow = true;
  danfoInst.frustumCulled = false;
  group.add(danfoInst);

  // 2. Walking Nigerian Pedestrians & Market Traders (2 draw calls: colorful Ankara bodies + heads)
  const bodyGeo = new THREE.CapsuleGeometry(0.24, 0.72, 4, 6);
  bodyGeo.translate(0, 0.78, 0);
  const headGeo = new THREE.SphereGeometry(0.17, 7, 6);
  headGeo.translate(0, 1.52, 0);
  const npcBodyInst = new THREE.InstancedMesh(bodyGeo, npcBodyMat, NPC_COUNT);
  const npcHeadInst = new THREE.InstancedMesh(headGeo, npcHeadMat, NPC_COUNT);
  npcBodyInst.castShadow = true;
  npcBodyInst.receiveShadow = true;
  npcBodyInst.frustumCulled = false;
  npcHeadInst.castShadow = true;
  npcHeadInst.frustumCulled = false;
  group.add(npcBodyInst, npcHeadInst);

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

    // 2. Update walking Nigerian pedestrians
    for (let i = 0; i < NPC_COUNT; i++) {
      const n = npcs[i];
      const ang = n.angle + clock * n.angVel;
      const wx = n.cx + Math.cos(ang) * n.radius;
      const wz = n.cz + Math.sin(ang) * n.radius;
      const wy = terrain.height(wx, wz);
      const strideBob = Math.abs(Math.sin(clock * 6.4 + n.bobPhase)) * 0.09;
      const heading = ang + (n.angVel > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      _dummy.position.set(wx, wy + strideBob, wz);
      _dummy.rotation.set(0, heading, Math.sin(clock * 6.4 + n.bobPhase) * 0.04);
      _dummy.scale.setScalar(n.scale);
      _dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, _dummy.matrix);
      npcHeadInst.setMatrixAt(i, _dummy.matrix);
    }
    npcBodyInst.instanceMatrix.needsUpdate = true;
    npcHeadInst.instanceMatrix.needsUpdate = true;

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
      bodyGeo.dispose();
      headGeo.dispose();
      birdGeo.dispose();
      scene.remove(group);
    }
  };
}
