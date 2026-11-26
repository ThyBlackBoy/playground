// Real OSM Lagos street generator + ~220 instanced Nigerian street props (GAME-DESIGN §4.3, §10.2, §11.3, §17 M2).
//
// Loads real Ikeja OSM footprints (`dist/assets/cities/ikeja.json`, Unity Road / Toyin Street /
// Oriyomi Street cluster), stamps them onto the terrain heightfield at STREET_ANCHOR (-120, 24),
// merges all static building walls & roofs into 2 draw calls, and spawns ~220 instanced props
// (trading umbrellas, kiosks, roadside generators with vibration, market tables, streetlights,
// signposts) across 6 InstancedMeshes (≤ 9 draw calls total).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STREET_ANCHOR, STREET_OSM_OFFSET } from '../cell-builder.mjs';
import { hash3, mulberry32 } from '../terrain.mjs';
import { PALETTE, createToonRimMaterial } from '../../core/renderer.mjs';
import {
  getBuildingFacadeTexture,
  getBuildingArmTexture,
  getRoofTexture,
  getRoofArmTexture,
  getRoadTexture,
  getRoadArmTexture,
  applyBuildingBoxUVs,
  applyRoadBoxUVs,
  pickBuildingFacadeVariant
} from '../textures.mjs';

const STREET_RADIUS = 145;
const INTERACT_RADIUS = 2.6;

const FABRIC_COLORS = [0xd96a2b, 0xe8b93a, 0x2f7a6a, 0xb8334f];
const ROOF_COLORS = [PALETTE.roofRust, PALETTE.roofZinc, PALETTE.roofPaint];
const WALL_COLORS = [0xcfc6b4, 0xd8c8a8, 0xc2b292, 0xb99a63];

export async function createLagosStreet({ scene, terrain, url = './assets/cities/ikeja.json' }) {
  const group = new THREE.Group();
  scene.add(group);

  const res = await fetch(url);
  const osm = await res.json();

  const ox = STREET_OSM_OFFSET.x;
  const oz = STREET_OSM_OFFSET.z;
  const ax = STREET_ANCHOR.x;
  const az = STREET_ANCHOR.z;

  const toWorldX = (x) => (x - ox) + ax;
  const toWorldZ = (z) => (z - oz) + az;

  const wallGeos = [];
  const roofGeos = [];
  const roadGeos = [];
  const colliders = [];
  const interactables = [];

  const colorAttrForGeo = (geo, hex) => {
    const col = new THREE.Color(hex);
    const count = geo.attributes.position.count;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      arr[i] = col.r;
      arr[i + 1] = col.g;
      arr[i + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  };

  // 1. Filter & extrude real OSM buildings within STREET_RADIUS into 2 merged meshes (walls + roofs)
  let bIndex = 0;
  for (const b of osm.buildings) {
    if (!b.p || b.p.length < 6) continue;
    const cxOsm = b.p[0];
    const czOsm = b.p[1];
    if (Math.hypot(cxOsm - ox, czOsm - oz) > STREET_RADIUS) continue;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < b.p.length; i += 2) {
      const wx = toWorldX(b.p[i]);
      const wz = toWorldZ(b.p[i + 1]);
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
    }
    const w = Math.max(4.5, Math.min(26, maxX - minX));
    const d = Math.max(4.5, Math.min(26, maxZ - minZ));
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const groundY = terrain.height(cx, cz);
    const h = Math.max(3.6, Math.min(13.5, b.h || 5.2));

    const wallColor = WALL_COLORS[bIndex % WALL_COLORS.length];
    const roofColor = ROOF_COLORS[bIndex % ROOF_COLORS.length];
    bIndex++;

    const variantIdx = pickBuildingFacadeVariant(104, 208, bIndex, h, 24);
    const boxGeo = applyBuildingBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d, variantIdx);
    boxGeo.translate(cx, groundY + h * 0.5 - 0.35, cz);
    wallGeos.push(colorAttrForGeo(boxGeo, wallColor));

    const roofGeo = new THREE.ConeGeometry(Math.hypot(w, d) * 0.56, 1.35, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    roofGeo.translate(cx, groundY + h + 0.32, cz);
    roofGeos.push(colorAttrForGeo(roofGeo, roofColor));

    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      maxY: groundY + h
    });
  }

  // 2. Real OSM road ribbons along Unity Road, Toyin Street, Oriyomi Street & Ezekiel Street
  const roadSegments = [];
  const streetJunctions = new Set();
  for (const r of osm.roads) {
    if (!r.p || r.p.length < 4) continue;
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const x1 = toWorldX(r.p[i]);
      const z1 = toWorldZ(r.p[i + 1]);
      const x2 = toWorldX(r.p[i + 2]);
      const z2 = toWorldZ(r.p[i + 3]);
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      if (Math.hypot(mx - ax, mz - az) > STREET_RADIUS) continue;
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 3.5) continue;
      const yaw = Math.atan2(x2 - x1, z2 - z1);
      const rw = Math.min(9.5, Math.max(5.5, r.w || 7.5));
      const my = Math.max(terrain.height(x1, z1), terrain.height(mx, mz), terrain.height(x2, z2)) + 0.14;

      const segGeo = applyRoadBoxUVs(new THREE.BoxGeometry(rw, 0.24, len + 0.6), len + 0.6);
      segGeo.rotateY(yaw);
      segGeo.translate(mx, my - 0.1, mz);
      roadGeos.push(colorAttrForGeo(segGeo, 0xc8ccd2));

      // Seamless rounded ash-grey intersection junction cap at road vertices (deduplicated)
      for (const [jx, jz] of [[x1, z1], [x2, z2]]) {
        const jKey = `${Math.round(jx)},${Math.round(jz)}`;
        if (streetJunctions.has(jKey)) continue;
        streetJunctions.add(jKey);
        const disc = new THREE.CylinderGeometry(rw * 0.5, rw * 0.5, 0.23, 8);
        const uv = disc.attributes.uv;
        if (uv) {
          for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.35, 0.5);
          uv.needsUpdate = true;
        }
        disc.translate(jx, my - 0.105, jz);
        roadGeos.push(colorAttrForGeo(disc, 0xc8ccd2));
      }

      const topY = my + 0.02;
      roadSegments.push({ x1, z1, x2, z2, mx, mz, len, yaw, rw, y1: topY, y2: topY, topY, name: r.n || 'Unity Road' });
    }
  }

  const wallArm = getBuildingArmTexture();
  const roofArm = getRoofArmTexture();
  const roadArm = getRoadArmTexture();
  const wallMat = createToonRimMaterial('streetWall', {
    color: 0xffffff, vertexColors: true, rimAlpha: 0.048,
    map: getBuildingFacadeTexture(), aoMap: wallArm, roughnessMap: wallArm, metalnessMap: wallArm
  });
  const roofMat = createToonRimMaterial('streetRoof', {
    color: 0xffffff, vertexColors: true, rimAlpha: 0.055,
    map: getRoofTexture(), aoMap: roofArm, roughnessMap: roofArm, metalnessMap: roofArm
  });
  const roadMat = createToonRimMaterial('streetRoad', {
    color: 0xffffff, vertexColors: true, rimAlpha: 0.025,
    map: getRoadTexture(), aoMap: roadArm, roughnessMap: roadArm, metalnessMap: roadArm
  });

  if (wallGeos.length > 0) {
    const mergedWalls = mergeGeometries(wallGeos, false);
    const wallMesh = new THREE.Mesh(mergedWalls, wallMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);
  }
  if (roofGeos.length > 0) {
    const mergedRoofs = mergeGeometries(roofGeos, false);
    const roofMesh = new THREE.Mesh(mergedRoofs, roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);
  }
  if (roadGeos.length > 0) {
    const mergedRoads = mergeGeometries(roadGeos, false);
    const roadMesh = new THREE.Mesh(mergedRoads, roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
  }

  // 3. ~220 Deterministic Instanced Nigerian Street Props (§4.3: ≥ 8 instances → InstancedMesh)
  // Categories:
  //   - Trading umbrellas (56)
  //   - Market stall tables & crates (56)
  //   - Roadside lock-up kiosks (36)
  //   - Vibrating Nigerian generators (32)
  //   - Streetlight poles (28)
  //   - Green & white street signposts (16)
  // Total = 224 instanced props across 6 InstancedMeshes!
  const rng = mulberry32(hash3(terrain.seed, 202, 602));
  const insideBuilding = (x, z) => {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x > c.minX - 1.2 && x < c.maxX + 1.2 && z > c.minZ - 1.2 && z < c.maxZ + 1.2) return true;
    }
    return false;
  };

  // Sample 224 roadside verge spots along the real OSM road segments
  const vergeSpots = [];
  for (let i = 0; i < 360 && vergeSpots.length < 224; i++) {
    const seg = roadSegments[i % Math.max(1, roadSegments.length)];
    if (!seg) break;
    const t = rng();
    const side = rng() > 0.5 ? 1 : -1;
    const offset = seg.rw * 0.5 + 1.6 + rng() * 2.4;
    const nx = Math.cos(seg.yaw) * side;
    const nz = -Math.sin(seg.yaw) * side;
    const px = seg.x1 + (seg.x2 - seg.x1) * t + nx * offset;
    const pz = seg.z1 + (seg.z2 - seg.z1) * t + nz * offset;
    if (insideBuilding(px, pz)) continue;
    const py = terrain.height(px, pz);
    vergeSpots.push({ x: px, y: py, z: pz, yaw: seg.yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5), roadName: seg.name });
  }

  // Pad up to 224 around the street plaza if fewer segments matched
  while (vergeSpots.length < 224) {
    const a = rng() * Math.PI * 2;
    const r = 10 + rng() * 85;
    const px = ax + Math.cos(a) * r;
    const pz = az + Math.sin(a) * r;
    if (insideBuilding(px, pz)) continue;
    vergeSpots.push({ x: px, y: terrain.height(px, pz), z: pz, yaw: a, roadName: 'Unity Road' });
  }

  const umbrellaGeo = new THREE.ConeGeometry(1.35, 0.72, 7);
  umbrellaGeo.translate(0, 2.25, 0);
  const tableGeo = new THREE.BoxGeometry(1.5, 0.78, 0.95);
  tableGeo.translate(0, 0.39, 0);
  const kioskGeo = new THREE.BoxGeometry(2.1, 2.25, 1.7);
  kioskGeo.translate(0, 1.12, 0);
  const genGeo = new THREE.BoxGeometry(0.76, 0.62, 0.52);
  genGeo.translate(0, 0.31, 0);
  const lampGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6);
  lampGeo.translate(0, 2.6, 0);
  const signGeo = new THREE.BoxGeometry(1.15, 1.8, 0.12);
  signGeo.translate(0, 0.9, 0);

  const umbrellaMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.05 });
  const tableMat = createToonRimMaterial('propTable', { color: PALETTE.earthWet, rimAlpha: 0.05 });
  const kioskMat = createToonRimMaterial('propKiosk', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const genMat = createToonRimMaterial('propGen', { color: 0xb8334f, rimAlpha: 0.055 });
  const lampMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });
  const signMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 });

  const UMBRELLA_COUNT = 56;
  const TABLE_COUNT = 56;
  const KIOSK_COUNT = 36;
  const GEN_COUNT = 32;
  const LAMP_COUNT = 28;
  const SIGN_COUNT = 16;

  const umbrellaInst = new THREE.InstancedMesh(umbrellaGeo, umbrellaMat, UMBRELLA_COUNT);
  const tableInst = new THREE.InstancedMesh(tableGeo, tableMat, TABLE_COUNT);
  const kioskInst = new THREE.InstancedMesh(kioskGeo, kioskMat, KIOSK_COUNT);
  const genInst = new THREE.InstancedMesh(genGeo, genMat, GEN_COUNT);
  const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, LAMP_COUNT);
  const signInst = new THREE.InstancedMesh(signGeo, signMat, SIGN_COUNT);

  for (const inst of [umbrellaInst, tableInst, kioskInst, genInst, lampInst, signInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  const _dummy = new THREE.Object3D();
  const _col = new THREE.Color();
  const genTransforms = [];
  const propCircles = [];
  let cursor = 0;

  // Populate 56 trading umbrellas + 56 market tables paired under them
  for (let i = 0; i < UMBRELLA_COUNT; i++) {
    const s = vergeSpots[cursor++];
    propCircles.push({ x: s.x, y: s.y, z: s.z, r: 0.58 });
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, s.yaw, 0);
    _dummy.scale.setScalar(0.9 + (i % 3) * 0.1);
    _dummy.updateMatrix();
    umbrellaInst.setMatrixAt(i, _dummy.matrix);
    umbrellaInst.setColorAt(i, _col.setHex(FABRIC_COLORS[i % FABRIC_COLORS.length]));
    tableInst.setMatrixAt(i, _dummy.matrix);
    interactables.push({
      id: `stall-${i}`,
      kind: 'stall',
      x: s.x,
      y: s.y,
      z: s.z,
      prompt: `Press E · Browse ${s.roadName || 'Ikeja'} Market Stall`,
      reply: `Trader at ${s.roadName || 'Unity Road'}: "Fresh smoky jollof spice, cold zobo, and roasted plantain!"`
    });
  }
  umbrellaInst.instanceMatrix.needsUpdate = true;
  if (umbrellaInst.instanceColor) umbrellaInst.instanceColor.needsUpdate = true;
  tableInst.instanceMatrix.needsUpdate = true;

  // Populate 36 lock-up kiosks
  for (let i = 0; i < KIOSK_COUNT; i++) {
    const s = vergeSpots[cursor++];
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, s.yaw, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    kioskInst.setMatrixAt(i, _dummy.matrix);
    colliders.push({ minX: s.x - 1.1, maxX: s.x + 1.1, minZ: s.z - 0.9, maxZ: s.z + 0.9, maxY: s.y + 2.3 });
    interactables.push({
      id: `kiosk-${i}`,
      kind: 'kiosk',
      x: s.x,
      y: s.y,
      z: s.z,
      prompt: `Press E · Check POS & Provision Kiosk`,
      reply: `Kiosk operator: "Network is sharp today — cold malt and recharge cards available."`
    });
  }
  kioskInst.instanceMatrix.needsUpdate = true;

  // Populate 32 vibrating generators (§11.3: sin(t*38)*0.004)
  for (let i = 0; i < GEN_COUNT; i++) {
    const s = vergeSpots[cursor++];
    genTransforms.push(s);
    propCircles.push({ x: s.x, y: s.y, z: s.z, r: 0.42 });
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, s.yaw, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    genInst.setMatrixAt(i, _dummy.matrix);
    interactables.push({
      id: `gen-${i}`,
      kind: 'generator',
      x: s.x,
      y: s.y,
      z: s.z,
      prompt: `Press E · Inspect Tiger Generator`,
      reply: `The small "I-Better-Pass-My-Neighbour" generator rattles steadily at 50 Hz.`
    });
  }
  genInst.instanceMatrix.needsUpdate = true;

  // Populate 28 streetlight poles
  for (let i = 0; i < LAMP_COUNT; i++) {
    const s = vergeSpots[cursor++];
    propCircles.push({ x: s.x, y: s.y, z: s.z, r: 0.22 });
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, s.yaw, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    lampInst.setMatrixAt(i, _dummy.matrix);
  }
  lampInst.instanceMatrix.needsUpdate = true;

  // Populate 16 street signposts
  for (let i = 0; i < SIGN_COUNT; i++) {
    const s = vergeSpots[cursor++];
    propCircles.push({ x: s.x, y: s.y, z: s.z, r: 0.30 });
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(0, s.yaw, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    signInst.setMatrixAt(i, _dummy.matrix);
    interactables.push({
      id: `sign-${i}`,
      kind: 'signpost',
      x: s.x,
      y: s.y,
      z: s.z,
      prompt: `Press E · Read Street Signpost (${s.roadName || 'Unity Road'})`,
      reply: `Signpost: "${s.roadName || 'Unity Road'}, Ikeja — Uphill Trail to Golden Hour Summit →"`
    });
  }
  signInst.instanceMatrix.needsUpdate = true;

  const totalProps = UMBRELLA_COUNT + TABLE_COUNT + KIOSK_COUNT + GEN_COUNT + LAMP_COUNT + SIGN_COUNT;

  // Pick a clean spawn point right on the street facing a stall + signpost so M2 can teleport or walk there
  const firstSpot = vergeSpots[0];
  const streetSpawn = {
    x: firstSpot.x + 1.1,
    y: terrain.height(firstSpot.x + 1.1, firstSpot.z + 1.1),
    z: firstSpot.z + 1.1,
    yaw: firstSpot.yaw
  };

  let clock = 0;
  let activePrompt = null;
  let lastInteractionMsg = '';

  function findNearestInteractable(playerPos) {
    let best = null;
    let bestDist = INTERACT_RADIUS;
    for (let i = 0; i < interactables.length; i++) {
      const item = interactables[i];
      const d = Math.hypot(playerPos.x - item.x, playerPos.z - item.z);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  function triggerInteract(playerPos) {
    const item = findNearestInteractable(playerPos);
    if (!item) return null;
    lastInteractionMsg = item.reply;
    return item;
  }

  function update(dt, playerPos) {
    clock += dt;
    // Animate generator vibration (§11.3: sin(t*38)*0.004) when player is within 90 m of the street
    if (Math.hypot(playerPos.x - ax, playerPos.z - az) < 160) {
      const vib = Math.sin(clock * 38) * 0.004;
      for (let i = 0; i < genTransforms.length; i++) {
        const s = genTransforms[i];
        _dummy.position.set(s.x + vib, s.y + Math.abs(vib), s.z - vib);
        _dummy.rotation.set(0, s.yaw, vib * 2.5);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        genInst.setMatrixAt(i, _dummy.matrix);
      }
      genInst.instanceMatrix.needsUpdate = true;
      activePrompt = findNearestInteractable(playerPos);
    } else {
      activePrompt = null;
    }
  }

  return {
    group,
    anchor: STREET_ANCHOR,
    streetSpawn,
    buildingCount: bIndex,
    roadSegmentCount: roadSegments.length,
    propCount: totalProps,
    colliders,
    propCircles,
    roadSegments,
    interactables,
    getActivePrompt: () => activePrompt,
    getLastInteractionMsg: () => lastInteractionMsg,
    triggerInteract,
    update,
    dispose() {
      scene.remove(group);
    }
  };
}
