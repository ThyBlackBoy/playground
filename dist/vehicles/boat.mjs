// Drivable Lagos Lagoon Speedboat / Ferry (M6 water craft, 0 new materials).
//
// Press E nearby to board; WASD to steer & skim across Lagos Lagoon and Atlantic coast.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';

const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const clamp = THREE.MathUtils.clamp;

export function createLagoonBoat({ id = 'lagos-ferry', scene, terrain, spawn }) {
  const root = new THREE.Group();
  root.position.set(spawn.x, terrain.height(spawn.x, spawn.z) + 0.1, spawn.z);
  root.rotation.y = spawn.yaw || 0;
  scene.add(root);

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const whiteMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: false, rimAlpha: 0.35 });
  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.5 });
  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.55 });
  const glassMat = createToonRimMaterial('vehGlass', { color: PALETTE.waterSurface, rimAlpha: 0.22 });

  const hullGeo = new THREE.BoxGeometry(2.3, 0.72, 5.4);
  const hull = new THREE.Mesh(hullGeo, whiteMat);
  hull.position.set(0, 0.38, 0);
  hull.castShadow = true;
  hullGroup.add(hull);

  const bowGeo = new THREE.ConeGeometry(1.45, 2.2, 4);
  bowGeo.rotateX(Math.PI * 0.5);
  bowGeo.rotateZ(Math.PI * 0.25);
  const bow = new THREE.Mesh(bowGeo, greenMat);
  bow.position.set(0, 0.42, 3.4);
  hullGroup.add(bow);

  const cabinGeo = new THREE.BoxGeometry(1.9, 1.1, 2.4);
  const cabin = new THREE.Mesh(cabinGeo, goldMat);
  cabin.position.set(0, 1.18, -0.35);
  cabin.castShadow = true;
  hullGroup.add(cabin);

  const windGeo = new THREE.BoxGeometry(1.75, 0.55, 0.2);
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(0, 1.32, 0.85);
  hullGroup.add(windshield);

  const state = {
    occupied: false,
    speed: 0,
    vx: 0,
    vz: 0,
    steer: 0,
    slopePitch: 0,
    bodyRoll: 0,
    surface: 'lagoon',
    camBaseDistance: 9.2,
    seatOffset: null
  };

  let bobClock = 0;

  function update(dt, inputState) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    bobClock += safeDt;

    if (state.occupied && inputState) {
      const { forward = 0, right = 0, run = false } = inputState;
      const maxSpd = run ? 26 : 16;
      state.speed = expSpring(state.speed, forward * maxSpd, 2.6, safeDt);
      root.rotation.y -= right * (1.2 + Math.min(1, Math.abs(state.speed) / 14) * 0.6) * safeDt;
      state.vx = Math.sin(root.rotation.y) * state.speed;
      state.vz = Math.cos(root.rotation.y) * state.speed;
      root.position.x += state.vx * safeDt;
      root.position.z += state.vz * safeDt;
      state.bodyRoll = expSpring(state.bodyRoll, clamp(-right * 0.24, -0.26, 0.26), 5.0, safeDt);
      state.slopePitch = expSpring(state.slopePitch, clamp(-state.speed * 0.009, -0.18, 0.08), 5.0, safeDt);
    } else {
      state.speed = expSpring(state.speed, 0, 3.0, safeDt);
      state.bodyRoll = expSpring(state.bodyRoll, 0, 4.0, safeDt);
      state.slopePitch = expSpring(state.slopePitch, 0, 4.0, safeDt);
    }

    const wy = terrain.height(root.position.x, root.position.z);
    root.position.y = wy + 0.08 + Math.sin(bobClock * 2.4) * 0.09;
    hullGroup.rotation.set(state.slopePitch + Math.sin(bobClock * 1.8) * 0.025, 0, state.bodyRoll + Math.cos(bobClock * 2.1) * 0.03);
  }

  function findSafeExitPosition(out) {
    const yaw = root.rotation.y;
    const ex = root.position.x + Math.cos(yaw) * 2.4;
    const ez = root.position.z - Math.sin(yaw) * 2.4;
    out.set(ex, terrain.height(ex, ez), ez);
    return { side: 1, insideWall: false };
  }

  return {
    id,
    name: 'Lagos Lagoon Boat',
    root,
    state,
    findSafeExitPosition,
    update,
    dispose() {
      hullGeo.dispose(); bowGeo.dispose(); cabinGeo.dispose(); windGeo.dispose();
      scene.remove(root);
    }
  };
}
