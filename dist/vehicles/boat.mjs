// Drivable Lagos Lagoon Speedboat / Ferry (M6 water craft, 0 new materials).
//
// Press E nearby to board; WASD to steer & skim across Lagos Lagoon and Atlantic coast.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { chooseBoatStep, hullWave } from './boat-water.mjs';
import { upgradeVehicleWithGlb } from '../world/glb-assets.mjs';

const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const clamp = THREE.MathUtils.clamp;

export function createLagoonBoat({ id = 'lagos-ferry', scene, terrain, spawn }) {
  const root = new THREE.Group();
  root.position.set(spawn.x, terrain.height(spawn.x, spawn.z) + 0.1, spawn.z);
  root.rotation.y = spawn.yaw || 0;
  scene.add(root);

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const whiteMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: false, rimAlpha: 0.035 });
  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 });
  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const glassMat = createToonRimMaterial('vehGlass', { color: PALETTE.waterSurface, rimAlpha: 0.022 });

  const boatMeshGroup = new THREE.Group();
  hullGroup.add(boatMeshGroup);

  const hullGeo = new THREE.BoxGeometry(2.3, 0.72, 5.4);
  const hull = new THREE.Mesh(hullGeo, whiteMat);
  hull.position.set(0, 0.38, 0);
  hull.castShadow = true;
  boatMeshGroup.add(hull);

  const bowGeo = new THREE.ConeGeometry(1.45, 2.2, 4);
  bowGeo.rotateX(Math.PI * 0.5);
  bowGeo.rotateZ(Math.PI * 0.25);
  const bow = new THREE.Mesh(bowGeo, greenMat);
  bow.position.set(0, 0.42, 3.4);
  boatMeshGroup.add(bow);

  const cabinGeo = new THREE.BoxGeometry(1.9, 1.1, 2.4);
  const cabin = new THREE.Mesh(cabinGeo, goldMat);
  cabin.position.set(0, 1.18, -0.35);
  cabin.castShadow = true;
  boatMeshGroup.add(cabin);

  const windGeo = new THREE.BoxGeometry(1.75, 0.55, 0.2);
  const windshield = new THREE.Mesh(windGeo, glassMat);
  windshield.position.set(0, 1.32, 0.85);
  boatMeshGroup.add(windshield);

  upgradeVehicleWithGlb(boatMeshGroup, 'boat.glb', { targetLength: 5.8, paintHex: 0x2f7a6a });

  // Sporty Lagos Beach Jetski mesh (0 new materials, crisp wave-runner silhouette)
  const jetskiGroup = new THREE.Group();
  jetskiGroup.visible = false;
  hullGroup.add(jetskiGroup);

  const skiBaseGeo = new THREE.BoxGeometry(1.12, 0.44, 2.85);
  const skiBase = new THREE.Mesh(skiBaseGeo, whiteMat);
  skiBase.position.set(0, 0.28, 0);
  skiBase.castShadow = true;
  jetskiGroup.add(skiBase);

  const skiNoseGeo = new THREE.ConeGeometry(0.68, 1.15, 4);
  skiNoseGeo.rotateX(Math.PI * 0.5);
  skiNoseGeo.rotateZ(Math.PI * 0.25);
  const skiNose = new THREE.Mesh(skiNoseGeo, goldMat);
  skiNose.position.set(0, 0.32, 1.85);
  jetskiGroup.add(skiNose);

  const skiDeckGeo = new THREE.BoxGeometry(0.92, 0.28, 1.9);
  const skiDeck = new THREE.Mesh(skiDeckGeo, greenMat);
  skiDeck.position.set(0, 0.56, -0.15);
  jetskiGroup.add(skiDeck);

  const skiSeatGeo = new THREE.BoxGeometry(0.46, 0.26, 1.25);
  const skiSeat = new THREE.Mesh(skiSeatGeo, glassMat);
  skiSeat.position.set(0, 0.78, -0.38);
  jetskiGroup.add(skiSeat);

  const skiStemGeo = new THREE.BoxGeometry(0.24, 0.55, 0.22);
  const skiStem = new THREE.Mesh(skiStemGeo, goldMat);
  skiStem.position.set(0, 0.86, 0.58);
  skiStem.rotation.x = -0.35;
  jetskiGroup.add(skiStem);

  const skiBarGeo = new THREE.BoxGeometry(0.86, 0.08, 0.08);
  const skiBar = new THREE.Mesh(skiBarGeo, whiteMat);
  skiBar.position.set(0, 1.12, 0.48);
  jetskiGroup.add(skiBar);

  let craftMode = 'boat'; // 'boat' | 'jetski'

  const state = {
    occupied: false,
    craftMode: 'boat',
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

  function setCraftMode(mode = 'boat') {
    craftMode = mode === 'jetski' ? 'jetski' : 'boat';
    state.craftMode = craftMode;
    boatMeshGroup.visible = craftMode === 'boat';
    jetskiGroup.visible = craftMode === 'jetski';
    state.camBaseDistance = craftMode === 'jetski' ? 6.2 : 9.2;
    api.name = craftMode === 'jetski' ? 'Lagos Beach Jetski' : 'Lagos Lagoon Boat';
    return craftMode;
  }

  let bobClock = 0;
  const waterStep = { x: 0, z: 0, height: -Infinity };

  function update(dt, inputState) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    bobClock += safeDt;
    const isSki = craftMode === 'jetski';
    const sampleWater = terrain.waterSurfaceAt;
    let surface = sampleWater ? sampleWater(root.position.x, root.position.z) : -Infinity;
    const afloat = !sampleWater || Number.isFinite(surface);

    if (state.occupied && inputState) {
      const { forward = 0, right = 0, run = false } = inputState;
      const maxSpd = isSki ? (run ? 38 : 24) : (run ? 26 : 16);
      state.speed = expSpring(state.speed, forward * (afloat ? maxSpd : 1.8), isSki ? 4.4 : 2.6, safeDt);
      const turnRate = isSki ? (2.1 + Math.min(1, Math.abs(state.speed) / 14) * 1.1) : (1.2 + Math.min(1, Math.abs(state.speed) / 14) * 0.6);
      root.rotation.y -= right * turnRate * safeDt;
      state.vx = Math.sin(root.rotation.y) * state.speed;
      state.vz = Math.cos(root.rotation.y) * state.speed;
      const nextX = root.position.x + state.vx * safeDt;
      const nextZ = root.position.z + state.vz * safeDt;
      if (sampleWater) {
        if (!chooseBoatStep(sampleWater, root.position.x, root.position.z, surface, nextX, nextZ, waterStep)) {
          state.speed = expSpring(state.speed, 0, 12, safeDt);
        }
        root.position.x = waterStep.x;
        root.position.z = waterStep.z;
        surface = waterStep.height;
      } else {
        root.position.x = nextX;
        root.position.z = nextZ;
      }
      state.vx = Math.sin(root.rotation.y) * state.speed;
      state.vz = Math.cos(root.rotation.y) * state.speed;
      const maxRoll = isSki ? 0.42 : 0.26;
      state.bodyRoll = expSpring(state.bodyRoll, clamp(-right * maxRoll, -maxRoll, maxRoll), isSki ? 7.5 : 5.0, safeDt);
      state.slopePitch = expSpring(state.slopePitch, clamp(-state.speed * (isSki ? 0.011 : 0.009), -0.22, 0.08), 5.5, safeDt);
    } else {
      state.speed = expSpring(state.speed, 0, 3.0, safeDt);
      state.bodyRoll = expSpring(state.bodyRoll, 0, 4.0, safeDt);
      state.slopePitch = expSpring(state.slopePitch, 0, 4.0, safeDt);
    }

    const { x, y, z } = root.position;
    if (!sampleWater) {
      root.position.y = terrain.height(x, z) + 0.08 + Math.sin(bobClock * (isSki ? 3.2 : 2.4)) * (isSki ? 0.11 : 0.09);
      hullGroup.rotation.set(state.slopePitch + Math.sin(bobClock * 1.8) * 0.025, 0, state.bodyRoll + Math.cos(bobClock * 2.1) * 0.03);
      return;
    }

    const inWater = Number.isFinite(surface);
    const wave = inWater ? hullWave(x, z, bobClock) : 0;
    const targetY = (inWater ? surface : terrain.height(x, z)) + 0.08 + wave;
    root.position.y = Math.abs(targetY - y) > 3 ? targetY : expSpring(y, targetY, 5.4, safeDt);
    const forwardX = Math.sin(root.rotation.y), forwardZ = Math.cos(root.rotation.y);
    const wavePitch = inWater ? (wave - hullWave(x + 2 * forwardX, z + 2 * forwardZ, bobClock)) * 0.4 : 0;
    const waveRoll = inWater ? (hullWave(x + 1.5 * forwardZ, z - 1.5 * forwardX, bobClock) - wave) * 0.6 : 0;
    hullGroup.rotation.set(state.slopePitch + wavePitch, 0, state.bodyRoll + waveRoll);
    state.surface = inWater ? 'lagoon' : 'shallows';
  }

  function findSafeExitPosition(out) {
    const yaw = root.rotation.y;
    const ex = root.position.x + Math.cos(yaw) * 2.4;
    const ez = root.position.z - Math.sin(yaw) * 2.4;
    out.set(ex, terrain.height(ex, ez), ez);
    return { side: 1, insideWall: false };
  }

  const api = {
    id,
    name: 'Lagos Lagoon Boat',
    root,
    state,
    setCraftMode,
    getCraftMode: () => craftMode,
    findSafeExitPosition,
    update,
    dispose() {
      hullGeo.dispose(); bowGeo.dispose(); cabinGeo.dispose(); windGeo.dispose();
      skiBaseGeo.dispose(); skiNoseGeo.dispose(); skiDeckGeo.dispose();
      skiSeatGeo.dispose(); skiStemGeo.dispose(); skiBarGeo.dispose();
      scene.remove(root);
    }
  };
  return api;
}
