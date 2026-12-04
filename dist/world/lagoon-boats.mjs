// Living Lagos Lagoon Water Craft (Makoko Canoes + LAGFERRY Boats) & Landmark Rooftop Flags.
//
// Zero new cached materials, 3 InstancedMesh draw calls total, zero per-frame allocations.
// Active only in Real Nigeria mode (hidden during canonical sandbox verification).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { latLngToLocal } from './geo.mjs';

const CANOE_COUNT = 10;
const FERRY_COUNT = 4;
const FLAG_SPOTS = Object.freeze([
  { id: 'flag-national-theatre', name: 'National Theatre Roof', lat: 6.4766, lng: 3.3688, h: 36 },
  { id: 'flag-necom', name: 'NECOM House Spire', lat: 6.4531, lng: 3.3895, h: 118 },
  { id: 'flag-lekki-pylon', name: 'Lekki–Ikoyi Link Pylon', lat: 6.4472, lng: 3.4576, h: 64 },
  { id: 'flag-cocoa-house', name: 'Cocoa House Ibadan Roof', lat: 7.3775, lng: 3.9470, h: 98 },
  { id: 'flag-olumo', name: 'Olumo Rock Summit', lat: 7.1482, lng: 3.3438, h: 42 }
]);

const _dummy = new THREE.Object3D();
const _pt = { x: 0, z: 0 };
const _c = new THREE.Color();

function paintGeo(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  _c.setHex(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function buildCanoeGeo() {
  const parts = [];
  const hull = new THREE.BoxGeometry(1.15, 0.45, 5.4);
  hull.translate(0, 0.2, 0);
  parts.push(paintGeo(hull, 0x5c3a21));
  const bow = new THREE.ConeGeometry(0.65, 1.4, 4);
  bow.rotateX(Math.PI * 0.5);
  bow.translate(0, 0.28, 3.1);
  parts.push(paintGeo(bow, 0x4a2e19));
  const fisher = new THREE.BoxGeometry(0.45, 1.05, 0.42);
  fisher.translate(0, 0.85, -0.8);
  parts.push(paintGeo(fisher, 0xd97706));
  const hat = new THREE.ConeGeometry(0.42, 0.25, 7);
  hat.translate(0, 1.5, -0.8);
  parts.push(paintGeo(hat, 0xe8d5a8));
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function buildLagFerryGeo() {
  const parts = [];
  const hull = new THREE.BoxGeometry(4.4, 1.4, 15.0);
  hull.translate(0, 0.5, 0);
  parts.push(paintGeo(hull, 0x1b66c9));
  const cabin = new THREE.BoxGeometry(3.8, 1.8, 10.2);
  cabin.translate(0, 2.0, -0.4);
  parts.push(paintGeo(cabin, 0xf4f6f8));
  const stripe = new THREE.BoxGeometry(3.9, 0.35, 10.3);
  stripe.translate(0, 1.55, -0.4);
  parts.push(paintGeo(stripe, 0xf2b705));
  const windows = new THREE.BoxGeometry(3.88, 0.72, 8.8);
  windows.translate(0, 2.25, -0.3);
  parts.push(paintGeo(windows, 0x1e3a52));
  const roof = new THREE.BoxGeometry(4.0, 0.22, 10.5);
  roof.translate(0, 3.0, -0.4);
  parts.push(paintGeo(roof, 0x0e7c47));
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function buildFlagGeo() {
  const parts = [];
  const pole = new THREE.CylinderGeometry(0.08, 0.1, 7.5, 6);
  pole.translate(0, 3.75, 0);
  parts.push(paintGeo(pole, 0xf1f5f9));
  const g1 = new THREE.BoxGeometry(1.1, 2.1, 0.12); g1.translate(0.65, 6.3, 0);
  const w1 = new THREE.BoxGeometry(1.1, 2.1, 0.12); w1.translate(1.75, 6.3, 0);
  const g2 = new THREE.BoxGeometry(1.1, 2.1, 0.12); g2.translate(2.85, 6.3, 0);
  parts.push(paintGeo(g1, 0x0e7c47), paintGeo(w1, 0xffffff), paintGeo(g2, 0x0e7c47));
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export function createLagoonBoatsAndFlags({ scene, terrain, onClaim }) {
  const group = new THREE.Group();
  group.name = 'LagoonBoatsAndFlags';
  group.visible = false;
  scene.add(group);

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, metalness: 0.12 });
  const canoeGeo = buildCanoeGeo();
  const ferryGeo = buildLagFerryGeo();
  const flagGeo = buildFlagGeo();

  const canoeInst = new THREE.InstancedMesh(canoeGeo, mat, CANOE_COUNT);
  const ferryInst = new THREE.InstancedMesh(ferryGeo, mat, FERRY_COUNT);
  const flagInst = new THREE.InstancedMesh(flagGeo, mat, FLAG_SPOTS.length);
  canoeInst.frustumCulled = false;
  ferryInst.frustumCulled = false;
  flagInst.frustumCulled = false;
  group.add(canoeInst, ferryInst, flagInst);

  const canoes = Array.from({ length: CANOE_COUNT }, (_, i) => ({
    angle: (i / CANOE_COUNT) * Math.PI * 2,
    radius: 75 + (i % 4) * 58,
    speed: (0.045 + (i % 3) * 0.018) * (i % 2 === 0 ? 1 : -1),
    bobPhase: i * 1.1
  }));
  const ferries = Array.from({ length: FERRY_COUNT }, (_, i) => ({
    angle: (i / FERRY_COUNT) * Math.PI * 2 + 0.5,
    radius: 145 + i * 75,
    speed: (0.032 + (i % 2) * 0.012) * (i % 2 === 0 ? 1 : -1),
    bobPhase: i * 1.7
  }));

  const claimed = new Set();
  const flagWorld = FLAG_SPOTS.map(() => ({ x: 0, y: -999, z: 0, active: false }));
  let lastOriginKey = '';
  let canonicalHidden = false;
  let clock = 0;

  function syncFlags() {
    const origin = terrain.origin;
    if (!terrain.realMode || !origin) return;
    for (let i = 0; i < FLAG_SPOTS.length; i++) {
      const f = FLAG_SPOTS[i];
      latLngToLocal(f.lat, f.lng, origin, _pt);
      const dist = Math.hypot(_pt.x, _pt.z);
      const active = dist < 16000 && !claimed.has(f.id);
      flagWorld[i].x = _pt.x;
      flagWorld[i].y = terrain.height(_pt.x, _pt.z) + f.h;
      flagWorld[i].z = _pt.z;
      flagWorld[i].active = active;
    }
  }

  function update(dt, focusPos) {
    if (canonicalHidden || !terrain.realMode || !terrain.origin || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;

    const { lat, lng } = terrain.origin;
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    if (key !== lastOriginKey) {
      lastOriginKey = key;
      syncFlags();
    }

    const isLagoonArea = lat >= 6.36 && lat <= 6.55 && lng >= 3.38 && lng <= 3.58;
    canoeInst.visible = isLagoonArea;
    ferryInst.visible = isLagoonArea;

    if (isLagoonArea) {
      for (let i = 0; i < CANOE_COUNT; i++) {
        const c = canoes[i];
        c.angle += c.speed * dt;
        const x = focusPos.x + Math.cos(c.angle) * c.radius;
        const z = focusPos.z + Math.sin(c.angle) * c.radius;
        const yaw = -c.angle + (c.speed > 0 ? 0 : Math.PI);
        _dummy.position.set(x, 0.04 + Math.sin(clock * 2.4 + c.bobPhase) * 0.07, z);
        _dummy.rotation.set(Math.sin(clock * 2.1 + c.bobPhase) * 0.04, yaw, Math.cos(clock * 1.9 + c.bobPhase) * 0.05);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        canoeInst.setMatrixAt(i, _dummy.matrix);
      }
      canoeInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < FERRY_COUNT; i++) {
        const f = ferries[i];
        f.angle += f.speed * dt;
        const x = focusPos.x + Math.cos(f.angle) * f.radius;
        const z = focusPos.z + Math.sin(f.angle) * f.radius;
        const yaw = -f.angle + (f.speed > 0 ? 0 : Math.PI);
        _dummy.position.set(x, 0.1 + Math.sin(clock * 1.6 + f.bobPhase) * 0.06, z);
        _dummy.rotation.set(Math.sin(clock * 1.4 + f.bobPhase) * 0.02, yaw, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        ferryInst.setMatrixAt(i, _dummy.matrix);
      }
      ferryInst.instanceMatrix.needsUpdate = true;
    }

    // Animate & check hidden rooftop discovery flags
    for (let i = 0; i < FLAG_SPOTS.length; i++) {
      const fw = flagWorld[i];
      if (!fw.active) {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        flagInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      _dummy.position.set(fw.x, fw.y, fw.z);
      _dummy.rotation.set(0, clock * 1.2 + i, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      flagInst.setMatrixAt(i, _dummy.matrix);
      const d = Math.hypot(focusPos.x - fw.x, focusPos.y - fw.y, focusPos.z - fw.z);
      if (d < 22) {
        claimed.add(FLAG_SPOTS[i].id);
        fw.active = false;
        onClaim?.({ naira: 5000, xp: 350, reason: `🚩 Rooftop Flag Claimed: ${FLAG_SPOTS[i].name}!` });
      }
    }
    flagInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      canoeGeo.dispose(); ferryGeo.dispose(); flagGeo.dispose(); mat.dispose();
      scene.remove(group);
    }
  };
}
