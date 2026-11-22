// GPU-Instanced Live Nigerian Road Traffic & Batched Street Furniture (Milestone 5).
//
// Populates real OpenFreeMap roads across all 36 Nigerian states with:
//  - Up to 64 moving Nigerian vehicles (Yellow Danfos, Green Kekes, Sedans & SUVs — 2 draw calls)
//  - Up to 120 road-shoulder streetlamps & Nigerian traffic signs (2 draw calls)
// Active ONLY in Real Nigeria mode (0 sandbox overhead, 0 cached materials added).

import * as THREE from 'three';

const MAX_TRAFFIC = 64;
const MAX_FURNITURE = 120;
const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

const VEHICLE_PALETTE = [
  0xf2b705, // Lagos Danfo Yellow
  0xf2b705, // Extra Danfo weight!
  0x10a35a, // Keke / Super Eagles Green
  0xe8ecef, // White Sedan
  0x9aa6b2, // Silver SUV
  0xc92a3e, // Crimson Saloon
  0x244e7a, // Deep Blue Sedan
  0x2c333a  // Obsidian Executive SUV
];

export function createLiveTrafficAndProps({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'liveTrafficAndFurniture';
  group.visible = false;
  scene.add(group);

  // 1. GPU-Instanced Traffic Vehicles (body + cabin/glass = 2 draw calls)
  const bodyGeo = new THREE.BoxGeometry(1.9, 1.1, 4.4);
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_TRAFFIC);
  bodyInst.frustumCulled = false;

  const cabinGeo = new THREE.BoxGeometry(1.65, 0.72, 2.5);
  const cabinMat = new THREE.MeshLambertMaterial({ color: 0x1e2c38 });
  const cabinInst = new THREE.InstancedMesh(cabinGeo, cabinMat, MAX_TRAFFIC);
  cabinInst.frustumCulled = false;

  // 2. GPU-Instanced Road-Shoulder Streetlamps & Traffic Signs (pole + lamp/sign head = 2 draw calls)
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.10, 5.4, 6);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x626c76 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, MAX_FURNITURE);
  poleInst.frustumCulled = false;

  const headGeo = new THREE.BoxGeometry(0.95, 0.24, 0.45);
  const headMat = new THREE.MeshLambertMaterial({ color: 0xffe49c, emissive: 0x5c4412 });
  const headInst = new THREE.InstancedMesh(headGeo, headMat, MAX_FURNITURE);
  headInst.frustumCulled = false;

  group.add(bodyInst, cabinInst, poleInst, headInst);

  const cars = [];
  let furnitureCount = 0;
  let lastOriginKey = '';
  let canonicalHidden = false;
  let syncTimer = 0;

  function clear() {
    cars.length = 0;
    furnitureCount = 0;
    bodyInst.count = 0;
    cabinInst.count = 0;
    poleInst.count = 0;
    headInst.count = 0;
  }

  function seedFromRoadSpots(spots) {
    if (!spots || spots.length === 0) return;

    // Seed moving traffic vehicles along newly streamed real OSM roads
    for (let i = 0; i < spots.length && cars.length < MAX_TRAFFIC; i++) {
      const s = spots[i];
      const idx = cars.length;
      const isBus = idx % 3 === 0;
      const hex = VEHICLE_PALETTE[idx % VEHICLE_PALETTE.length];
      _col.setHex(hex);
      bodyInst.setColorAt(idx, _col);
      cars.push({
        baseX: s.x,
        baseZ: s.z,
        yaw: s.yaw || 0,
        dir: idx % 2 === 0 ? 1 : -1,
        offset: ((idx * 17) % 120) - 60,
        speed: isBus ? 7.5 + (idx % 4) * 1.4 : 9.5 + (idx % 5) * 1.8,
        scaleX: isBus ? 1.08 : 0.92,
        scaleY: isBus ? 1.38 : 0.88,
        scaleZ: isBus ? 1.25 : 0.92
      });
    }
    bodyInst.count = cars.length;
    cabinInst.count = cars.length;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;

    // Seed batched streetlamps & signs cleanly along road shoulders
    for (let i = 0; i < spots.length && furnitureCount < MAX_FURNITURE; i++) {
      const s = spots[i];
      const side = furnitureCount % 2 === 0 ? 1 : -1;
      const perpX = Math.cos(s.yaw || 0) * 5.2 * side;
      const perpZ = -Math.sin(s.yaw || 0) * 5.2 * side;
      const wx = s.x + perpX;
      const wz = s.z + perpZ;
      const wy = terrain.height(wx, wz);

      _dummy.position.set(wx, wy + 2.7, wz);
      _dummy.rotation.set(0, s.yaw || 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      poleInst.setMatrixAt(furnitureCount, _dummy.matrix);

      _dummy.position.set(wx - Math.cos(s.yaw || 0) * 0.45 * side, wy + 5.35, wz + Math.sin(s.yaw || 0) * 0.45 * side);
      _dummy.updateMatrix();
      headInst.setMatrixAt(furnitureCount, _dummy.matrix);
      furnitureCount++;
    }
    poleInst.count = furnitureCount;
    headInst.count = furnitureCount;
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
  }

  function update(dt, focusPos, liveTiles, timeState) {
    const shouldShow = !canonicalHidden && Boolean(terrain && terrain.realMode);
    if (group.visible !== shouldShow) group.visible = shouldShow;
    if (!shouldShow) return;

    const originKey = terrain.origin ? `${terrain.origin.lat.toFixed(3)},${terrain.origin.lng.toFixed(3)}` : '';
    if (originKey !== lastOriginKey) {
      lastOriginKey = originKey;
      clear();
      syncTimer = 0;
    }

    // Periodically ingest road spots from newly streamed tiles until pools are filled
    syncTimer -= dt;
    if (syncTimer <= 0 && (cars.length < MAX_TRAFFIC || furnitureCount < MAX_FURNITURE)) {
      const spots = liveTiles?.getAllRoadSpots?.();
      if (spots && spots.length > 0) {
        seedFromRoadSpots(spots);
        syncTimer = 0.6;
      } else {
        syncTimer = 0.1;
      }
    }

    // Brighten streetlamp glow at dusk/night
    const night = timeState && (timeState.hour >= 18.2 || timeState.hour <= 6.2) ? 1 : 0;
    headMat.emissive.setHex(night ? 0xffc65c : 0x443616);

    if (cars.length === 0) return;

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      c.offset += c.speed * c.dir * dt;
      if (c.offset > 95) c.offset = -95;
      else if (c.offset < -95) c.offset = 95;

      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);
      // Slight right-hand lane offset (+1.8m)
      const lane = 1.8 * c.dir;
      const wx = c.baseX + sinY * c.offset + cosY * lane;
      const wz = c.baseZ + cosY * c.offset - sinY * lane;
      const wy = terrain.height(wx, wz) + 0.65;
      const heading = c.dir > 0 ? c.yaw : c.yaw + Math.PI;

      _dummy.position.set(wx, wy + 0.55 * c.scaleY, wz);
      _dummy.rotation.set(0, heading, 0);
      _dummy.scale.set(c.scaleX, c.scaleY, c.scaleZ);
      _dummy.updateMatrix();
      bodyInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(wx, wy + 1.25 * c.scaleY, wz);
      _dummy.scale.set(c.scaleX, c.scaleY, c.scaleZ);
      _dummy.updateMatrix();
      cabinInst.setMatrixAt(i, _dummy.matrix);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    cabinInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    get counts() { return { vehicles: cars.length, furniture: furnitureCount }; },
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden) group.visible = false;
    },
    update,
    dispose() {
      bodyGeo.dispose(); bodyMat.dispose();
      cabinGeo.dispose(); cabinMat.dispose();
      poleGeo.dispose(); poleMat.dispose();
      headGeo.dispose(); headMat.dispose();
      scene.remove(group);
    }
  };
}
