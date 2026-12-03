// Dynamic Night City Lights, Glowing Streetlamps & Vehicle Headlights (Feature #2).
//
// Zero new materials (reuses cached `propLamp` & `danfoYellow` toon-rim materials),
// batched with instancing and completely hidden (0 draws) during daytime
// so canonical golden-hour verification views stay 100% unchanged.

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';

const LAMP_COUNT = 28;
const HEADLIGHT_COUNT = 12;

export function createNightLights({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'NightCityLights';
  group.visible = false;
  scene.add(group);

  // Reuse existing cached materials for the street fixtures.
  const lampMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const coneMat = getCachedToonMaterial('propLamp', { color: PALETTE.goldAccent });

  const orbGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const lampOrbs = new THREE.InstancedMesh(orbGeo, lampMat, LAMP_COUNT);
  lampOrbs.frustumCulled = false;
  group.add(lampOrbs);

  const poleGeo = new THREE.CylinderGeometry(0.07, 0.13, 6.4, 5);
  poleGeo.translate(0, -3.2, 0);
  const poles = new THREE.InstancedMesh(poleGeo, coneMat, LAMP_COUNT);
  poles.frustumCulled = false;
  group.add(poles);

  const beamGeo = new THREE.ConeGeometry(1.6, 5.5, 8, 1, true);
  beamGeo.rotateX(Math.PI * 0.5);
  const headBeams = new THREE.InstancedMesh(beamGeo, coneMat, HEADLIGHT_COUNT);
  headBeams.frustumCulled = false;
  group.add(headBeams);
  const _dummy = new THREE.Object3D();
  let lastCenterX = 1e9;
  let lastCenterZ = 1e9;
  let lastScale = -1;
  let lastRoadRevision = -1;

  function placeStreetLamps(cx, cz, scale, liveTiles) {
    let idx = 0;
    if (terrain.realMode) {
      const nearby = liveTiles.getAllRoadSpots()
        .filter((spot) => spot.rw >= 5 && Math.hypot(spot.x - cx, spot.z - cz) < 220)
        .sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - (b.x - cx) ** 2 - (b.z - cz) ** 2);
      const occupied = new Set();
      for (const spot of nearby) {
        const key = `${Math.floor(spot.x / 26)},${Math.floor(spot.z / 26)}`;
        if (occupied.has(key)) continue;
        occupied.add(key);
        const shoulder = spot.rw * 0.5 + 0.8;
        _dummy.position.set(
          spot.x + Math.cos(spot.yaw) * shoulder, spot.y + 6.4,
          spot.z - Math.sin(spot.yaw) * shoulder
        );
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(scale);
        _dummy.updateMatrix();
        lampOrbs.setMatrixAt(idx, _dummy.matrix);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        poles.setMatrixAt(idx++, _dummy.matrix);
        if (idx === LAMP_COUNT) break;
      }
      poles.count = idx;
      poles.instanceMatrix.needsUpdate = true;
    } else {
      poles.count = 0;
      const gridStep = 26;
      const baseX = Math.round(cx / gridStep) * gridStep;
      const baseZ = Math.round(cz / gridStep) * gridStep;
      for (let gx = -2; gx <= 2 && idx < LAMP_COUNT; gx++) {
        for (let gz = -2; gz <= 2 && idx < LAMP_COUNT; gz++) {
          if (gx === 0 && gz === 0) continue;
          const wx = baseX + gx * gridStep;
          const wz = baseZ + gz * gridStep;
          const wy = terrain.height(wx, wz) + 6.4;
          _dummy.position.set(wx, wy, wz);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(scale);
          _dummy.updateMatrix();
          lampOrbs.setMatrixAt(idx++, _dummy.matrix);
        }
      }
    }
    while (idx < LAMP_COUNT) {
      _dummy.position.set(0, -500, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      lampOrbs.setMatrixAt(idx++, _dummy.matrix);
    }
    lampOrbs.instanceMatrix.needsUpdate = true;
  }

  function update(dt, focusPos, timeState, vehicles, liveTiles) {
    const hour = timeState ? timeState.hour : 17.5;
    // Night glow kicks in smoothly after 18:15 or before 06:00 (0.0 at 17:30 canonical views!)
    let nightFactor = 0;
    if (hour >= 18.2 || hour <= 5.8) {
      if (hour >= 18.2 && hour < 19.5) nightFactor = (hour - 18.2) / 1.3;
      else if (hour > 4.6 && hour <= 5.8) nightFactor = (5.8 - hour) / 1.2;
      else nightFactor = 1.0;
    }

    if (nightFactor <= 0.02) {
      group.visible = false;
      return nightFactor;
    }

    group.visible = true;
    const orbScale = 0.65 + nightFactor * 0.75;
    const dx = focusPos.x - lastCenterX;
    const dz = focusPos.z - lastCenterZ;
    const roadRevision = terrain.realMode ? liveTiles.roadRevision : -1;
    if (roadRevision !== lastRoadRevision || dx * dx + dz * dz > 14 * 14 || Math.abs(orbScale - lastScale) > 0.05) {
      placeStreetLamps(focusPos.x, focusPos.z, orbScale, liveTiles);
      lastRoadRevision = roadRevision;
      lastCenterX = focusPos.x;
      lastCenterZ = focusPos.z;
      lastScale = orbScale;
    }

    // Place dual headlight cones on active visible vehicles
    let bIdx = 0;
    if (Array.isArray(vehicles)) {
      for (let i = 0; i < vehicles.length && bIdx + 1 < HEADLIGHT_COUNT; i++) {
        const v = vehicles[i];
        if (!v || !v.root || !v.root.visible) continue;
        const yaw = v.root.rotation.y;
        const fx = Math.sin(yaw);
        const fz = Math.cos(yaw);
        const rx = fz;
        const rz = -fx;
        const px = v.root.position.x + fx * 3.8;
        const py = v.root.position.y + 0.95;
        const pz = v.root.position.z + fz * 3.8;
        for (const side of [-0.62, 0.62]) {
          _dummy.position.set(px + rx * side, py, pz + rz * side);
          _dummy.rotation.set(0.08, yaw, 0);
          _dummy.scale.set(0.75 * nightFactor, 0.75 * nightFactor, nightFactor);
          _dummy.updateMatrix();
          headBeams.setMatrixAt(bIdx++, _dummy.matrix);
        }
      }
    }
    while (bIdx < HEADLIGHT_COUNT) {
      _dummy.position.set(0, -500, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      headBeams.setMatrixAt(bIdx++, _dummy.matrix);
    }
    headBeams.instanceMatrix.needsUpdate = true;
    return nightFactor;
  }

  return {
    group,
    update,
    dispose() {
      scene.remove(group);
      orbGeo.dispose();
      beamGeo.dispose();
      poleGeo.dispose();
      poles.dispose();
      lampOrbs.dispose();
      headBeams.dispose();
    }
  };
}
