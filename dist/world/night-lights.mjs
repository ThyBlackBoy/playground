// Dynamic Night City Lights, Glowing Streetlamps & Vehicle Headlights (Feature #2).
//
// Zero new materials (reuses cached `propLamp` & `danfoYellow` toon-rim materials),
// 2 InstancedMesh draw calls total, and completely hidden (0 draws) during daytime
// so canonical golden-hour verification views stay 100% unchanged.

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';

const LAMP_COUNT = 28;
const HEADLIGHT_COUNT = 12;
const NEON_COUNT = 16;

export function createNightLights({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'NightCityLights';
  group.visible = false;
  scene.add(group);

  // Reuse existing cached material keys so materialCount stays <= 28
  const lampMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const coneMat = getCachedToonMaterial('propLamp', { color: PALETTE.goldAccent });

  const orbGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const lampOrbs = new THREE.InstancedMesh(orbGeo, lampMat, LAMP_COUNT);
  lampOrbs.frustumCulled = false;
  group.add(lampOrbs);

  const beamGeo = new THREE.ConeGeometry(1.6, 5.5, 8, 1, true);
  beamGeo.rotateX(Math.PI * 0.5);
  const headBeams = new THREE.InstancedMesh(beamGeo, coneMat, HEADLIGHT_COUNT);
  headBeams.frustumCulled = false;
  group.add(headBeams);
  // Neon venue signs: gold/cyan/magenta glow strips on hero zones at night (0 new materials)
  const neonGeo = new THREE.BoxGeometry(6.0, 0.5, 0.3);
  const neonMat = getCachedToonMaterial('propSign', { color: 0x22d3ee });
  const neonStrips = new THREE.InstancedMesh(neonGeo, neonMat, NEON_COUNT);
  neonStrips.frustumCulled = false;
  group.add(neonStrips);

  const _dummy = new THREE.Object3D();
  let lastCenterX = 1e9;
  let lastCenterZ = 1e9;
  let lastScale = -1;

  function placeStreetLamps(cx, cz, scale) {
    const gridStep = 26;
    const baseX = Math.round(cx / gridStep) * gridStep;
    const baseZ = Math.round(cz / gridStep) * gridStep;
    let idx = 0;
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
    while (idx < LAMP_COUNT) {
      _dummy.position.set(0, -500, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      lampOrbs.setMatrixAt(idx++, _dummy.matrix);
    }
    lampOrbs.instanceMatrix.needsUpdate = true;
  }

  function update(dt, focusPos, timeState, vehicles) {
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
    if (dx * dx + dz * dz > 14 * 14 || Math.abs(orbScale - lastScale) > 0.05) {
      placeStreetLamps(focusPos.x, focusPos.z, orbScale);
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
    // Neon strips ring the player block at sign height
    for (let n = 0; n < NEON_COUNT; n++) {
      const a = (n / NEON_COUNT) * Math.PI * 2;
      const nx = focusPos.x + Math.cos(a) * (18 + (n % 3) * 9);
      const nz = focusPos.z + Math.sin(a) * (18 + (n % 3) * 9);
      _dummy.position.set(nx, terrain.height(nx, nz) + 7.5 + (n % 4), nz);
      _dummy.rotation.set(0, -a, 0);
      _dummy.scale.setScalar(nightFactor);
      _dummy.updateMatrix();
      neonStrips.setMatrixAt(n, _dummy.matrix);
    }
    neonStrips.instanceMatrix.needsUpdate = true;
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
      neonGeo.dispose();
    }
  };
}
