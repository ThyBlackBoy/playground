// Entry point for Great Wide Naija — M3 "Landmark 1: Zuma Rock" (§4.5, §10.1, §17).
//
// Wires renderer, deterministic heightfield terrain (with Zuma Rock inselberg & climbable
// shoulder ramp), 3-worker streaming 128 m cell manager + 3.4 km horizon skirt, real Ikeja
// OSM street (~224 instanced props), authored Zuma Rock monolith + Suleja village + distant
// Abuja skyline, Ghibli sky + texel-snapped sun rig, retargeted mocap rig (8 clips), Two-Bone
// Foot IK locomotion, unified TP/FP camera rig, and window.__gw verification hooks.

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

// M3 default spawn: Suleja Village at the foot of Zuma Rock looking north up at the monolith!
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
camRig.state.pitch = -0.14; // Tilt slightly upward to frame Zuma Rock's 240 m crown
const _lookDelta = { x: 0, y: 0 };
const _projVec = new THREE.Vector3();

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
  return zuma.findNearestInteractable(loco.root.position) || street.getActivePrompt();
}

function stepSimulation(dt) {
  if (input.consumeToggleView()) {
    camRig.toggleMode();
  }
  if (input.consumeTeleport()) {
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
    const item = zuma.findNearestInteractable(loco.root.position) || street.triggerInteract(loco.root.position);
    if (item) hud.showToast(item.reply);
  }

  input.consumeLookDelta(_lookDelta);

  const isMoving = input.state.forward !== 0 || input.state.right !== 0;
  const useWalk = speedOverride === 'walk' && !input.state.run;
  const useSprint = speedOverride === 'sprint' || input.state.run;
  const useRun = !useWalk && !useSprint;

  loco.update(
    dt,
    {
      forward: input.state.forward,
      right: input.state.right,
      run: isMoving && useRun,
      sprint: isMoving && useSprint,
      jump: input.state.jump
    },
    camRig.state.yaw
  );

  camRig.update(dt, loco.root.position, loco.state, _lookDelta);
  time.update(dt);
  cells.update(dt, loco.root.position);
  street.update(dt, loco.root.position);
  zuma.update(dt, loco.root.position);
  sky.update(dt, time.state, loco.root.position);
  hud.update(dt, {
    activePrompt: activeInteractable(),
    cameraMode: camRig.state.mode,
    fpBlend: camRig.state.fpBlend
  });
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
  milestone: 'M3',
  hasLocomotionRig: true,
  hasStreamingWorkerPool: true,
  hasCameraCollisionRig: true,
  hasFirstPersonStreet: true,
  hasZumaLandmark: true,
  hasPersistenceDB: false,
  spawnHill,
  zumaInfo: {
    anchor: ZUMA_ANCHOR,
    village: zuma.villageSpawn,
    shoulder: zuma.shoulderSpawn,
    peakHeight: Number(zuma.peakHeight.toFixed(1))
  },
  streetInfo: {
    anchor: street.anchor,
    buildings: street.buildingCount,
    roadSegments: street.roadSegmentCount,
    instancedProps: street.propCount,
    interactables: street.interactables.length
  },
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
  setSpeedMode: (mode) => {
    speedOverride = mode;
  },
  clearInput: () => {
    input.clear();
    speedOverride = 'run';
  },
  setHour: (h) => {
    time.setHour(h);
    sky.update(0, time.state, loco.root.position);
  },
  setHarmattan: (enabled) => {
    time.setHarmattan(enabled);
    sky.update(0, time.state, loco.root.position);
  },
  stepSeconds: (totalSeconds, fixedDt = 1 / 60) => {
    const steps = Math.max(1, Math.round(totalSeconds / fixedDt));
    for (let i = 0; i < steps; i++) {
      const t0 = performance.now();
      stepSimulation(fixedDt);
      const jsMs = performance.now() - t0;
      debug.recordFrame(jsMs);
    }
    rendererCore.update();
    return window.__gw.getState();
  },
  verifyLocomotionMode: (mode, duration = 4.0) => {
    const fixedDt = 1 / 60;
    input.clear();
    camRig.setMode('TP', true);
    if (mode === 'stop') {
      speedOverride = 'walk';
      for (let i = 0; i < 45; i++) stepSimulation(fixedDt);
      let moved = 0;
      const steps = Math.round(duration / fixedDt);
      for (let i = 0; i < steps; i++) {
        const px = loco.root.position.x;
        const pz = loco.root.position.z;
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
      const px = loco.root.position.x;
      const pz = loco.root.position.z;
      stepSimulation(fixedDt);
      pathDist += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
    }

    input.clear();
    speedOverride = 'run';
    const targetSpd = mode === 'walk' ? WALK_SPEED : RUN_SPEED;
    const expected = targetSpd * duration;
    const ratio = pathDist / expected;
    return {
      mode,
      actual: Number(pathDist.toFixed(3)),
      expected: Number(expected.toFixed(3)),
      ratio: Number(ratio.toFixed(4)),
      timeScaleWalk: Number((loco.state.actions.Walk?.getEffectiveTimeScale() || 0).toFixed(3)),
      timeScaleRun: Number((loco.state.actions.Run?.getEffectiveTimeScale() || 0).toFixed(3))
    };
  },
  verifyStreamingWalk: (targetMeters = 400) => {
    const fixedDt = 1 / 60;
    input.clear();
    loco.root.position.set(street.streetSpawn.x, street.streetSpawn.y, street.streetSpawn.z);
    cells.primeAround(street.streetSpawn.x, street.streetSpawn.z);
    street.update(fixedDt, loco.root.position);
    const promptBefore = street.getActivePrompt();
    const interacted = street.triggerInteract(loco.root.position);

    camRig.setMode('FP', false);
    for (let i = 0; i < 24; i++) stepSimulation(fixedDt);
    const fpBlendReached = camRig.state.fpBlend;

    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    let travelled = 0;
    let longTasksOver50ms = 0;
    let maxFrameMs = 0;
    let frames = 0;
    while (travelled < targetMeters && frames < 5000) {
      const px = loco.root.position.x;
      const pz = loco.root.position.z;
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
    }
    input.clear();
    speedOverride = 'run';
    return {
      travelled: Number(travelled.toFixed(1)),
      longTasksOver50ms,
      maxFrameMs: Number(maxFrameMs.toFixed(2)),
      fpBlendReached: Number(fpBlendReached.toFixed(2)),
      promptFound: Boolean(promptBefore),
      interactedReply: interacted ? interacted.reply : null,
      instancedProps: street.propCount,
      passed:
        travelled >= targetMeters &&
        longTasksOver50ms <= 1 &&
        fpBlendReached >= 0.95 &&
        street.propCount >= 200 &&
        Boolean(interacted)
    };
  },
  /**
   * M3 Landmark verification (§17):
   * 1. Projects Zuma Rock's peak from 3 km away and confirms it is inside the camera frustum.
   * 2. Walks continuously from Suleja village at the foot up ZUMA_TRAIL_POINTS onto ZUMA_SHOULDER.
   * 3. Verifies elevation gain > 55 m and shoulder overlook interactable works.
   */
  verifyZumaLandmark: () => {
    const fixedDt = 1 / 60;
    input.clear();
    camRig.setMode('TP', true);

    // 1. Check 3 km visibility
    const farZ = ZUMA_ANCHOR.z + 2950;
    const farY = terrain.height(ZUMA_ANCHOR.x, farZ);
    loco.root.position.set(ZUMA_ANCHOR.x, farY, farZ);
    camRig.state.yaw = 0;
    camRig.state.pitch = 0.04;
    camRig.snapImmediate(loco.root.position, loco.state);
    camera.updateMatrixWorld();
    _projVec.set(ZUMA_ANCHOR.x, zuma.peakHeight, ZUMA_ANCHOR.z).project(camera);
    const visibleFrom3km =
      Math.abs(_projVec.x) < 0.8 && _projVec.y > -0.5 && _projVec.y < 0.95 && _projVec.z < 1.0;

    // 2. Walk from Suleja Village at the foot up the climbable trail to Zuma Shoulder
    const startY = zuma.villageSpawn.y;
    loco.root.position.set(zuma.villageSpawn.x, startY, zuma.villageSpawn.z);
    cells.primeAround(zuma.villageSpawn.x, zuma.villageSpawn.z);
    speedOverride = 'sprint';
    input.setKey('KeyW', true);

    let wpIdx = 0;
    let frames = 0;
    while (wpIdx < ZUMA_TRAIL_POINTS.length && frames < 4200) {
      const [tx, tz] = ZUMA_TRAIL_POINTS[wpIdx];
      const dx = tx - loco.root.position.x;
      const dz = tz - loco.root.position.z;
      const arrivalTol = wpIdx === ZUMA_TRAIL_POINTS.length - 1 ? 2.0 : 3.5;
      if (Math.hypot(dx, dz) < arrivalTol) {
        wpIdx++;
        continue;
      }
      // Aim camera-forward (-sin(yaw), -cos(yaw)) directly at the next trail waypoint
      camRig.state.yaw = Math.atan2(-dx, -dz);
      stepSimulation(fixedDt);
      frames++;
    }
    input.clear();
    speedOverride = 'run';

    const endDistToShoulder = Math.hypot(
      loco.root.position.x - ZUMA_SHOULDER.x,
      loco.root.position.z - ZUMA_SHOULDER.z
    );
    const elevationGain = loco.root.position.y - startY;
    const shoulderPrompt = zuma.findNearestInteractable(loco.root.position);
    return {
      visibleFrom3km,
      projectedPeakNdcY: Number(_projVec.y.toFixed(3)),
      elevationGain: Number(elevationGain.toFixed(1)),
      endDistToShoulder: Number(endDistToShoulder.toFixed(2)),
      shoulderInteractable: Boolean(shoulderPrompt),
      passed:
        visibleFrom3km &&
        elevationGain > 55 &&
        endDistToShoulder < 6.0 &&
        Boolean(shoulderPrompt)
    };
  },
  verifyCameraPath: (targetMeters = 300) => {
    const fixedDt = 1 / 60;
    input.clear();
    camRig.setMode('TP', true);
    loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    camRig.state.minClearanceObserved = Infinity;

    let travelled = 0;
    let frames = 0;
    const maxFrames = 4500;
    while (travelled < targetMeters && frames < maxFrames) {
      const px = loco.root.position.x;
      const pz = loco.root.position.z;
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
    const v = CANONICAL_VIEWS[index % CANONICAL_VIEWS.length];
    const wx = v.pos.x;
    const wz = v.pos.z;
    const wy = terrain.height(wx, wz);
    loco.root.position.set(wx, wy, wz);
    loco.root.rotation.y = v.yaw + Math.PI;
    camRig.setMode(v.mode || 'TP', true);
    camRig.state.yaw = v.yaw;
    camRig.state.pitch = v.pitch;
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
    cameraMode: camRig.state.mode,
    fpBlend: Number(camRig.state.fpBlend.toFixed(3)),
    yaw: Number(camRig.state.yaw.toFixed(4)),
    pitch: Number(camRig.state.pitch.toFixed(4)),
    speed: Number(loco.state.actualSpeed.toFixed(3)),
    mode: loco.state.mode,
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
  debug.update(dt, loco.root.position, time.state);
}

window.__gw.setRafPaused = (p) => {
  rafPaused = Boolean(p);
};

requestAnimationFrame(animate);
