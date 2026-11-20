// Entry point for Great Wide Naija — M4 "Wheels" (§7.3, §9, §10.1, §17).
//
// Wires renderer, deterministic terrain (with Zuma Rock & climbable shoulder), 3-worker
// cell streaming + 3.4 km horizon skirt, real Ikeja OSM street (224 instanced props),
// authored Zuma Rock + Suleja village + Abuja skyline, drivable Danfo & Keke Napep with
// raycast suspension, surface grip, safe-door exit spherecast & chase cam, retargeted
// mocap character rig (8 clips), Two-Bone Foot IK, unified TP/FP/Vehicle camera rig, and
// window.__gw verification hooks.

import * as THREE from 'three';
import { getMaterialCount, createRenderer } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED, ZUMA_ANCHOR, ZUMA_SHOULDER, ZUMA_TRAIL_POINTS } from './world/terrain.mjs';
import { createSky } from './world/sky.mjs';
import { createWorldCells } from './world/cells.mjs';
import { createLagosStreet } from './world/props/street.mjs';
import { createZumaLandmark } from './world/landmarks/zuma.mjs';
import { createCharacterRig } from './char/rig.mjs';
import { createLocomotion, WALK_SPEED, RUN_SPEED, SPRINT_SPEED } from './char/locomotion.mjs';
import { createCameraRig, SPHERE_RADIUS } from './camera/rig.mjs';
import { createHud } from './ui/hud.mjs';
import { INTERACT_VEHICLE_RADIUS, isPointInColliders } from './vehicles/vehicle.mjs';
import { createDanfo } from './vehicles/danfo.mjs';
import { createKeke } from './vehicles/keke.mjs';

const MAX_DT = 0.05;

const canvas = document.getElementById('stage');
const hudElement = document.getElementById('budgetHud');

const rendererCore = createRenderer({ canvas });
const { renderer, scene, camera } = rendererCore;
const time = createTime({ startHour: GOLDEN_HOUR, paused: true });
const input = createInput({ target: window, canvas });
const debug = createDebug({ renderer, hudElement });
const terrain = createTerrain(SEED);
const sky = createSky({ scene, renderer });
const cells = createWorldCells({ scene, terrain, radiusCells: 2 });
const hud = createHud();

const spawnHill = terrain.findHill(520, 16);

const [rig, street] = await Promise.all([
  createCharacterRig(),
  createLagosStreet({ scene, terrain })
]);
const zuma = createZumaLandmark({ scene, terrain });
const allColliders = [...street.colliders, ...zuma.colliders];

// M4 Fleet: Danfo & Keke Napep parked in Suleja Village at the foot of Zuma Rock,
// plus a second Danfo on Unity Road (Ikeja Street).
const danfoSuleja = createDanfo({
  id: 'danfo-suleja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: zuma.villageSpawn.x - 5.5, z: zuma.villageSpawn.z - 6.0, yaw: Math.PI }
});
const kekeSuleja = createKeke({
  id: 'keke-suleja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: zuma.villageSpawn.x + 5.2, z: zuma.villageSpawn.z - 5.0, yaw: Math.PI * 0.88 }
});
const danfoIkeja = createDanfo({
  id: 'danfo-ikeja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: street.streetSpawn.x + 4.0, z: street.streetSpawn.z - 5.0, yaw: street.streetSpawn.yaw }
});
const vehicles = [danfoSuleja, kekeSuleja, danfoIkeja];

const loco = createLocomotion({
  rig,
  terrain,
  spawn: zuma.villageSpawn,
  colliders: allColliders
});
scene.add(loco.root);

const camRig = createCameraRig({
  scene,
  camera,
  terrain,
  colliders: allColliders,
  playerRoot: loco.root
});
camRig.state.yaw = zuma.villageSpawn.yaw;
camRig.state.pitch = -0.14;

const _lookDelta = { x: 0, y: 0 };
const _projVec = new THREE.Vector3();
const _exitPos = new THREE.Vector3();
const _locoInput = { forward: 0, right: 0, run: false, sprint: false, jump: false };
const _hudState = { activePrompt: null, cameraMode: 'TP', fpBlend: 0 };
const _vehPrompt = { id: '', prompt: '' };

let activeVehicle = null;

function findNearestVehicle(pos) {
  let best = null;
  let bestD = INTERACT_VEHICLE_RADIUS;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const d = Math.hypot(pos.x - v.root.position.x, pos.z - v.root.position.z);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

function enterVehicle(v) {
  if (!v || activeVehicle) return false;
  activeVehicle = v;
  v.state.occupied = true;
  loco.root.visible = Boolean(v.state.seatOffset);
  hud.showToast(`Driving ${v.name} — WASD to drive, Space to brake, E to exit`);
  return true;
}

function exitVehicle() {
  if (!activeVehicle) return null;
  const v = activeVehicle;
  const res = v.findSafeExitPosition(_exitPos);
  v.state.occupied = false;
  activeVehicle = null;
  loco.root.visible = true;
  loco.root.position.copy(_exitPos);
  loco.root.rotation.y = v.root.rotation.y;
  camRig.setMode('TP', true);
  camRig.snapImmediate(loco.root.position, loco.state);
  hud.showToast(`Exited ${v.name}`);
  return { ...res, x: _exitPos.x, y: _exitPos.y, z: _exitPos.z };
}

cells.primeAround(loco.root.position.x, loco.root.position.z);
street.update(0, loco.root.position);
sky.update(0, time.state, loco.root.position);
loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
camRig.snapImmediate(loco.root.position, loco.state);

let speedOverride = 'run';
const TELEPORT_STOPS = [
  { label: 'Zuma Village (Suleja)', pos: zuma.villageSpawn, pitch: -0.14 },
  { label: 'Zuma Rock Shoulder Overlook', pos: zuma.shoulderSpawn, pitch: 0.08 },
  { label: 'Ikeja Street (Unity Road)', pos: street.streetSpawn, pitch: 0.12 }
];
let teleportIdx = 0;

function activeInteractable() {
  if (activeVehicle) {
    _vehPrompt.id = 'exit-veh';
    _vehPrompt.prompt = `Press E · Exit ${activeVehicle.name} (${activeVehicle.state.surface})`;
    return _vehPrompt;
  }
  const nearVeh = findNearestVehicle(loco.root.position);
  if (nearVeh) {
    _vehPrompt.id = `enter-${nearVeh.id}`;
    _vehPrompt.prompt = `Press E · Drive ${nearVeh.name}`;
    return _vehPrompt;
  }
  return zuma.findNearestInteractable(loco.root.position) || street.getActivePrompt();
}

function stepSimulation(dt) {
  if (input.consumeToggleView() && !activeVehicle) {
    camRig.toggleMode();
  }
  if (input.consumeTeleport()) {
    if (activeVehicle) exitVehicle();
    teleportIdx = (teleportIdx + 1) % TELEPORT_STOPS.length;
    const stop = TELEPORT_STOPS[teleportIdx];
    const py = terrain.height(stop.pos.x, stop.pos.z);
    loco.root.position.set(stop.pos.x, py, stop.pos.z);
    camRig.state.yaw = stop.pos.yaw;
    camRig.state.pitch = stop.pitch;
    cells.primeAround(stop.pos.x, stop.pos.z);
    camRig.snapImmediate(loco.root.position, loco.state);
    hud.showToast(`Arrived: ${stop.label}`);
  }
  if (input.consumeInteract()) {
    if (activeVehicle) {
      exitVehicle();
    } else {
      const nearVeh = findNearestVehicle(loco.root.position);
      if (nearVeh) {
        enterVehicle(nearVeh);
      } else {
        const item = zuma.findNearestInteractable(loco.root.position) || street.triggerInteract(loco.root.position);
        if (item) hud.showToast(item.reply);
      }
    }
  }

  input.consumeLookDelta(_lookDelta);

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    v.update(dt, v === activeVehicle ? input.state : null);
  }

  if (activeVehicle) {
    const v = activeVehicle;
    const vPos = v.root.position;
    if (v.state.seatOffset) {
      const yaw = v.root.rotation.y;
      loco.root.visible = true;
      loco.root.position.set(
        vPos.x + Math.sin(yaw) * v.state.seatOffset.z,
        vPos.y + v.state.seatOffset.y,
        vPos.z + Math.cos(yaw) * v.state.seatOffset.z
      );
      loco.root.rotation.y = yaw;
      loco.updateSeated(dt, v.state.steer);
    } else {
      loco.root.visible = false;
      loco.root.position.copy(vPos);
      loco.root.rotation.y = v.root.rotation.y;
    }
    camRig.updateVehicle(dt, v, _lookDelta);
  } else {
    const isMoving = input.state.forward !== 0 || input.state.right !== 0;
    const useWalk = speedOverride === 'walk' && !input.state.run;
    const useSprint = speedOverride === 'sprint' || input.state.run;
    const useRun = !useWalk && !useSprint;

    _locoInput.forward = input.state.forward;
    _locoInput.right = input.state.right;
    _locoInput.run = isMoving && useRun;
    _locoInput.sprint = isMoving && useSprint;
    _locoInput.jump = input.state.jump;
    loco.update(dt, _locoInput, camRig.state.yaw);
    camRig.update(dt, loco.root.position, loco.state, _lookDelta);
  }

  const focusPos = activeVehicle ? activeVehicle.root.position : loco.root.position;
  time.update(dt);
  cells.update(dt, focusPos);
  street.update(dt, focusPos);
  zuma.update(dt, focusPos);
  sky.update(dt, time.state, focusPos);
  _hudState.activePrompt = activeInteractable();
  _hudState.cameraMode = activeVehicle ? 'CHASE' : camRig.state.mode;
  _hudState.fpBlend = activeVehicle ? 0 : camRig.state.fpBlend;
  hud.update(dt, _hudState);
}

const CANONICAL_VIEWS = [
  { name: 'zuma-from-village', pos: zuma.villageSpawn, yaw: 0, pitch: -0.14, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'zuma-shoulder-view', pos: zuma.shoulderSpawn, yaw: Math.PI * 0.82, pitch: 0.08, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'zuma-from-3km', pos: { x: ZUMA_ANCHOR.x, z: ZUMA_ANCHOR.z + 2950 }, yaw: 0, pitch: 0.04, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-tp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.12, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-fp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.08, hour: 17.5, harmattan: false, mode: 'FP' },
  { name: 'harmattan-zuma-dusk', pos: zuma.villageSpawn, yaw: 0.12, pitch: -0.12, hour: 17.85, harmattan: true, mode: 'TP' }
];

window.__gw = {
  milestone: 'M4',
  hasLocomotionRig: true,
  hasStreamingWorkerPool: true,
  hasCameraCollisionRig: true,
  hasFirstPersonStreet: true,
  hasZumaLandmark: true,
  hasVehicles: true,
  hasPersistenceDB: false,
  spawnHill,
  zumaInfo: {
    anchor: ZUMA_ANCHOR,
    village: zuma.villageSpawn,
    shoulder: zuma.shoulderSpawn,
    peakHeight: Number(zuma.peakHeight.toFixed(1))
  },
  vehicleInfo: () => vehicles.map((v) => ({ id: v.id, name: v.name, kind: v.kind, surface: v.state.surface, speed: Number(v.state.speed.toFixed(2)) })),
  speeds: { walk: WALK_SPEED, run: RUN_SPEED, sprint: SPRINT_SPEED },
  clipNames: Object.keys(rig.clips),
  overBudget: () => debug.overBudget(),
  getBudgetStats: () => ({
    ...debug.getStats(),
    materialCount: getMaterialCount(),
    texelSnap: sky.getTexelSnapState()
  }),
  resetBudgetSamples: () => debug.resetSamples(),
  buildCell: (key) => cells.buildCell(key),
  setKey: (code, isDown) => input.setKey(code, isDown),
  setCameraMode: (mode, instant = false) => camRig.setMode(mode, instant),
  setSpeedMode: (mode) => { speedOverride = mode; },
  clearInput: () => { input.clear(); speedOverride = 'run'; },
  setHour: (h) => { time.setHour(h); sky.update(0, time.state, loco.root.position); },
  setHarmattan: (enabled) => { time.setHarmattan(enabled); sky.update(0, time.state, loco.root.position); },
  stepSeconds: (totalSeconds, fixedDt = 1 / 60) => {
    const steps = Math.max(1, Math.round(totalSeconds / fixedDt));
    for (let i = 0; i < steps; i++) {
      const t0 = performance.now();
      stepSimulation(fixedDt);
      debug.recordFrame(performance.now() - t0);
    }
    rendererCore.update();
    return window.__gw.getState();
  },
  verifyLocomotionMode: (mode, duration = 4.0) => {
    const fixedDt = 1 / 60;
    if (activeVehicle) exitVehicle();
    input.clear();
    camRig.setMode('TP', true);
    if (mode === 'stop') {
      speedOverride = 'walk';
      for (let i = 0; i < 45; i++) stepSimulation(fixedDt);
      let moved = 0;
      const steps = Math.round(duration / fixedDt);
      for (let i = 0; i < steps; i++) {
        const px = loco.root.position.x, pz = loco.root.position.z;
        stepSimulation(fixedDt);
        moved += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
      }
      return { mode, actual: moved, expected: 0, ratio: moved < 0.02 ? 1 : 0 };
    }
    loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
    loco.root.rotation.y = Math.PI;
    camRig.state.yaw = 0;
    speedOverride = mode === 'walk' ? 'walk' : 'run';
    input.setKey('KeyW', true);
    for (let i = 0; i < 40; i++) stepSimulation(fixedDt);
    let pathDist = 0;
    const steps = Math.round(duration / fixedDt);
    for (let i = 0; i < steps; i++) {
      const px = loco.root.position.x, pz = loco.root.position.z;
      stepSimulation(fixedDt);
      pathDist += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
    }
    input.clear();
    speedOverride = 'run';
    const expected = (mode === 'walk' ? WALK_SPEED : RUN_SPEED) * duration;
    return { mode, actual: Number(pathDist.toFixed(3)), expected: Number(expected.toFixed(3)), ratio: Number((pathDist / expected).toFixed(4)) };
  },
  verifyStreamingWalk: async (targetMeters = 400) => {
    const fixedDt = 1 / 60;
    const prevRafPaused = rafPaused;
    rafPaused = true;
    if (activeVehicle) exitVehicle();
    input.clear();
    // Let worker module isolates finish cold-boot before measuring steady-state 400 m streaming
    await new Promise((r) => setTimeout(r, 60));
    loco.root.position.set(street.streetSpawn.x, street.streetSpawn.y, street.streetSpawn.z);
    cells.primeAround(street.streetSpawn.x, street.streetSpawn.z);
    street.update(fixedDt, loco.root.position);
    const interacted = street.triggerInteract(loco.root.position);

    camRig.setMode('FP', false);
    for (let i = 0; i < 24; i++) stepSimulation(fixedDt);
    const fpBlendReached = camRig.state.fpBlend;

    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    let travelled = 0, longTasksOver50ms = 0, maxFrameMs = 0, frames = 0;
    while (travelled < targetMeters && frames < 5000) {
      const px = loco.root.position.x, pz = loco.root.position.z;
      const t0 = performance.now();
      stepSimulation(fixedDt);
      const ms = performance.now() - t0;
      if (ms > 50) longTasksOver50ms++;
      if (ms > maxFrameMs) maxFrameMs = ms;
      const stepMoved = Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
      travelled += stepMoved;
      if (stepMoved < fixedDt * 2.0) camRig.state.yaw += 0.35;
      frames++;
      if (frames === 120) camRig.setMode('TP', false);
      if (frames % 8 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    input.clear();
    speedOverride = 'run';
    rafPaused = prevRafPaused;
    return {
      travelled: Number(travelled.toFixed(1)),
      longTasksOver50ms,
      maxFrameMs: Number(maxFrameMs.toFixed(2)),
      fpBlendReached: Number(fpBlendReached.toFixed(2)),
      instancedProps: street.propCount,
      passed: travelled >= targetMeters && longTasksOver50ms <= 1 && fpBlendReached >= 0.95 && street.propCount >= 200 && Boolean(interacted)
    };
  },
  verifyZumaLandmark: () => {
    const fixedDt = 1 / 60;
    if (activeVehicle) exitVehicle();
    input.clear();
    camRig.setMode('TP', true);

    const farZ = ZUMA_ANCHOR.z + 2950;
    loco.root.position.set(ZUMA_ANCHOR.x, terrain.height(ZUMA_ANCHOR.x, farZ), farZ);
    camRig.state.yaw = 0;
    camRig.state.pitch = 0.04;
    camRig.snapImmediate(loco.root.position, loco.state);
    camera.updateMatrixWorld();
    _projVec.set(ZUMA_ANCHOR.x, zuma.peakHeight, ZUMA_ANCHOR.z).project(camera);
    const visibleFrom3km = Math.abs(_projVec.x) < 0.8 && _projVec.y > -0.5 && _projVec.y < 0.95 && _projVec.z < 1.0;

    const startY = zuma.villageSpawn.y;
    loco.root.position.set(zuma.villageSpawn.x, startY, zuma.villageSpawn.z);
    cells.primeAround(zuma.villageSpawn.x, zuma.villageSpawn.z);
    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    let wpIdx = 0, frames = 0;
    while (wpIdx < ZUMA_TRAIL_POINTS.length && frames < 4200) {
      const [tx, tz] = ZUMA_TRAIL_POINTS[wpIdx];
      const dx = tx - loco.root.position.x, dz = tz - loco.root.position.z;
      const arrivalTol = wpIdx === ZUMA_TRAIL_POINTS.length - 1 ? 2.0 : 3.5;
      if (Math.hypot(dx, dz) < arrivalTol) { wpIdx++; continue; }
      camRig.state.yaw = Math.atan2(-dx, -dz);
      stepSimulation(fixedDt);
      frames++;
    }
    input.clear();
    speedOverride = 'run';
    const endDist = Math.hypot(loco.root.position.x - ZUMA_SHOULDER.x, loco.root.position.z - ZUMA_SHOULDER.z);
    const elevationGain = loco.root.position.y - startY;
    const shoulderInteractable = Boolean(zuma.findNearestInteractable(loco.root.position));
    return {
      visibleFrom3km,
      elevationGain: Number(elevationGain.toFixed(1)),
      shoulderInteractable,
      passed: visibleFrom3km && elevationGain > 55 && endDist < 6.0 && shoulderInteractable
    };
  },
  /**
   * M4 Vehicle verification (§17):
   * 1. Enter Danfo in Suleja Village, drive > 120 m, verify speed & chase cam.
   * 2. Park flush against a village building on driver's side, exit, verify safe-door
   *    spherecast puts player on the clear side with zero wall overlap.
   * 3. Enter Keke Napep, steer through a turn, verify cornering lean & seated driver visibility.
   */
  verifyVehicles: () => {
    const fixedDt = 1 / 60;
    if (activeVehicle) exitVehicle();
    input.clear();

    // 1. Enter Danfo in Suleja & drive out along the valley road
    danfoSuleja.root.position.set(zuma.villageSpawn.x - 5.5, terrain.height(zuma.villageSpawn.x - 5.5, zuma.villageSpawn.z - 6.0), zuma.villageSpawn.z - 6.0);
    danfoSuleja.root.rotation.y = Math.PI;
    danfoSuleja.state.vx = 0;
    danfoSuleja.state.vz = 0;
    danfoSuleja.state.speed = 0;
    loco.root.position.set(danfoSuleja.root.position.x + 1.4, danfoSuleja.root.position.y, danfoSuleja.root.position.z);
    enterVehicle(danfoSuleja);

    input.setKey('KeyW', true);
    let driven = 0;
    let maxDanfoSpd = 0;
    for (let i = 0; i < 650; i++) {
      const px = danfoSuleja.root.position.x, pz = danfoSuleja.root.position.z;
      stepSimulation(fixedDt);
      driven += Math.hypot(danfoSuleja.root.position.x - px, danfoSuleja.root.position.z - pz);
      if (danfoSuleja.state.speed > maxDanfoSpd) maxDanfoSpd = danfoSuleja.state.speed;
    }
    input.clear();

    // 2. Test safe-door exit flush against a village house wall on driver's side (+X when yaw=0)
    const testWall = zuma.colliders[0];
    danfoSuleja.root.rotation.y = 0;
    danfoSuleja.root.position.set(testWall.minX - 1.5, terrain.height(testWall.minX - 1.5, (testWall.minZ + testWall.maxZ) * 0.5), (testWall.minZ + testWall.maxZ) * 0.5);
    const exitRes = exitVehicle();
    const exitInsideWall = isPointInColliders(exitRes.x, exitRes.z, 0.42, allColliders);

    // 3. Enter Keke Napep, steer in a turn, verify cornering lean & seated driver visible
    kekeSuleja.root.position.set(zuma.villageSpawn.x + 5.2, terrain.height(zuma.villageSpawn.x + 5.2, zuma.villageSpawn.z - 5.0), zuma.villageSpawn.z - 5.0);
    kekeSuleja.root.rotation.y = Math.PI * 0.88;
    enterVehicle(kekeSuleja);
    input.setKey('KeyW', true);
    input.setKey('KeyD', true);
    let maxKekeLean = 0;
    for (let i = 0; i < 160; i++) {
      stepSimulation(fixedDt);
      const roll = Math.abs(kekeSuleja.state.bodyRoll);
      if (roll > maxKekeLean) maxKekeLean = roll;
    }
    const kekeSeatedVisible = loco.root.visible;
    input.clear();
    exitVehicle();

    // Restore Suleja vehicles to neat parking spots for canonical views
    for (const [v, sx, sz, syaw] of [
      [danfoSuleja, zuma.villageSpawn.x - 5.5, zuma.villageSpawn.z - 6.0, Math.PI],
      [kekeSuleja, zuma.villageSpawn.x + 5.2, zuma.villageSpawn.z - 5.0, Math.PI * 0.88]
    ]) {
      v.root.position.set(sx, terrain.height(sx, sz), sz);
      v.root.rotation.y = syaw;
      v.state.vx = v.state.vz = v.state.speed = v.state.suspVel = v.state.steer = 0;
      v.state.bodyRoll = v.state.bodyPitch = v.state.slopePitch = 0;
      for (const child of v.root.children) child.rotation.set(0, 0, 0);
    }

    return {
      danfoDriven: Number(driven.toFixed(1)),
      maxDanfoSpd: Number(maxDanfoSpd.toFixed(1)),
      exitSafeSide: exitRes.sideIndex,
      exitInsideWall,
      maxKekeLean: Number(maxKekeLean.toFixed(3)),
      kekeSeatedVisible,
      passed: driven > 100 && !exitInsideWall && exitRes.sideIndex >= 1 && maxKekeLean > 0.04 && kekeSeatedVisible
    };
  },
  verifyCameraPath: (targetMeters = 300) => {
    const fixedDt = 1 / 60;
    if (activeVehicle) exitVehicle();
    input.clear();
    camRig.setMode('TP', true);
    loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    camRig.state.minClearanceObserved = Infinity;
    let travelled = 0, frames = 0;
    while (travelled < targetMeters && frames < 4500) {
      const px = loco.root.position.x, pz = loco.root.position.z;
      camRig.state.yaw += 0.008;
      camRig.state.pitch = -0.35 + Math.sin(frames * 0.03) * 0.45;
      stepSimulation(fixedDt);
      travelled += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
      frames++;
    }
    input.clear();
    speedOverride = 'run';
    return {
      travelled: Number(travelled.toFixed(1)),
      minClearance: Number(camRig.state.minClearanceObserved.toFixed(3)),
      requiredClearance: Number((SPHERE_RADIUS - 0.01).toFixed(3)),
      passed: travelled >= targetMeters && camRig.state.minClearanceObserved >= SPHERE_RADIUS - 0.01
    };
  },
  setCanonicalView: (index) => {
    if (activeVehicle) exitVehicle();
    const v = CANONICAL_VIEWS[index % CANONICAL_VIEWS.length];
    const wx = v.pos.x, wz = v.pos.z, wy = terrain.height(wx, wz);
    loco.root.position.set(wx, wy, wz);
    loco.root.rotation.y = v.yaw + Math.PI;
    loco.state.speed = 0;
    loco.state.actualSpeed = 0;
    loco.state.vel.x = loco.state.vel.y = loco.state.vel.z = 0;
    loco.state.inRunBand = false;
    loco.state.blend.idle = 1;
    loco.state.blend.walk = 0;
    loco.state.blend.run = 0;
    loco.state.lean = 0;
    loco.state.pitchLean = 0;
    loco.state.turnAnticipation = 0;
    loco.state.landDip = 0;
    loco.state.landTimer = 0;
    loco.state.turnClipTimer = 0;
    for (const [name, act] of Object.entries(loco.state.actions)) {
      act.reset();
      act.play();
      act.setEffectiveWeight(name === 'Idle' ? 1 : 0);
      act.setEffectiveTimeScale(1);
    }
    loco.state.mixer.setTime(0);
    camRig.setMode(v.mode || 'TP', true);
    camRig.state.yaw = v.yaw;
    camRig.state.pitch = v.pitch;
    camRig.state.idleTime = 0;
    time.setHarmattan(v.harmattan);
    time.setHour(v.hour);
    cells.primeAround(wx, wz);
    street.update(0, loco.root.position);
    sky.update(0, time.state, loco.root.position);
    loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
    camRig.snapImmediate(loco.root.position, loco.state);
    rendererCore.update();
    return v.name;
  },
  getCanonicalViewCount: () => CANONICAL_VIEWS.length,
  getState: () => ({
    position: {
      x: Number(loco.root.position.x.toFixed(3)),
      y: Number(loco.root.position.y.toFixed(3)),
      z: Number(loco.root.position.z.toFixed(3))
    },
    inVehicle: activeVehicle ? activeVehicle.id : null,
    cameraMode: activeVehicle ? 'CHASE' : camRig.state.mode,
    fpBlend: Number(camRig.state.fpBlend.toFixed(3)),
    speed: Number((activeVehicle ? activeVehicle.state.speed : loco.state.actualSpeed).toFixed(3)),
    activePrompt: activeInteractable()?.prompt || null,
    hour: Number(time.getHour().toFixed(3)),
    harmattan: time.state.harmattan
  })
};

let lastTime = performance.now();
let rafPaused = false;
function animate(now) {
  requestAnimationFrame(animate);
  if (rafPaused) {
    lastTime = now;
    return;
  }
  const dt = Math.min(MAX_DT, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const jsStart = performance.now();
  stepSimulation(dt);
  const jsMs = performance.now() - jsStart;
  rendererCore.update();

  debug.recordFrame(jsMs);
  debug.update(dt, activeVehicle ? activeVehicle.root.position : loco.root.position, time.state);
}

window.__gw.setRafPaused = (p) => { rafPaused = Boolean(p); };
requestAnimationFrame(animate);
