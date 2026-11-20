// Entry point for Great Wide Naija — M2 "First person + one street" (§4.2, §6, §7.1–7.2, §10.2, §17).
//
// Wires renderer, deterministic heightfield terrain, 3-worker streaming 128 m cell manager,
// real Ikeja OSM Lagos street (~224 instanced props, buildings, laterite road splat, interactables),
// Ghibli sky + texel-snapped shadow sun rig, retargeted mocap character rig (8 clips), locomotion
// blend tree with Two-Bone Foot IK, unified TP/FP camera rig with 0.35 s blend and first-person
// arms/legs rig, DOM interact prompt HUD, and window.__gw inspection hooks for `npm run verify`.

import { getMaterialCount, createRenderer } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED } from './world/terrain.mjs';
import { createSky } from './world/sky.mjs';
import { createWorldCells } from './world/cells.mjs';
import { createLagosStreet } from './world/props/street.mjs';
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

const loco = createLocomotion({
  rig,
  terrain,
  spawn: street.streetSpawn,
  colliders: street.colliders
});
scene.add(loco.root);

const camRig = createCameraRig({
  scene,
  camera,
  terrain,
  colliders: street.colliders,
  playerRoot: loco.root
});
camRig.state.yaw = street.streetSpawn.yaw;
const _lookDelta = { x: 0, y: 0 };

cells.primeAround(loco.root.position.x, loco.root.position.z);
street.update(0, loco.root.position);
sky.update(0, time.state, loco.root.position);
loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
camRig.snapImmediate(loco.root.position, loco.state);

let speedOverride = 'run';

function stepSimulation(dt) {
  if (input.consumeToggleView()) {
    camRig.toggleMode();
  }
  if (input.consumeInteract()) {
    const item = street.triggerInteract(loco.root.position);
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
  sky.update(dt, time.state, loco.root.position);
  hud.update(dt, {
    activePrompt: street.getActivePrompt(),
    cameraMode: camRig.state.mode,
    fpBlend: camRig.state.fpBlend
  });
}

const CANONICAL_VIEWS = [
  { name: 'summit-golden-hour', pos: spawnHill, yaw: 0.45, pitch: 0.16, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-tp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.12, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-fp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.08, hour: 17.5, harmattan: false, mode: 'FP' },
  { name: 'laterite-trail-morning', pos: { x: spawnHill.x + 24, z: spawnHill.z + 64 }, yaw: 2.35, pitch: 0.14, hour: 9.25, harmattan: false, mode: 'TP' },
  { name: 'high-noon-hills', pos: { x: spawnHill.x - 30, z: spawnHill.z - 52 }, yaw: 0.15, pitch: 0.20, hour: 13.0, harmattan: false, mode: 'TP' },
  { name: 'harmattan-dusk', pos: { x: street.anchor.x + 18, z: street.anchor.z - 14 }, yaw: 0.72, pitch: 0.10, hour: 17.85, harmattan: true, mode: 'TP' }
];

window.__gw = {
  milestone: 'M2',
  hasLocomotionRig: true,
  hasStreamingWorkerPool: true,
  hasCameraCollisionRig: true,
  hasFirstPersonStreet: true,
  hasPersistenceDB: false,
  spawnHill,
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

    // Run stride test on the open golden-hour summit plateau away from street building colliders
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
  /**
   * Streaming verification helper (§15 #4):
   * Walks 400 m across cell boundaries while measuring per-frame JS duration so we assert
   * ≤ 1 long task over 50 ms and verify TP↔FP blend + street interaction along the way.
   */
  verifyStreamingWalk: (targetMeters = 400) => {
    const fixedDt = 1 / 60;
    input.clear();
    loco.root.position.set(street.streetSpawn.x, street.streetSpawn.y, street.streetSpawn.z);
    street.update(fixedDt, loco.root.position);
    const promptBefore = street.getActivePrompt();
    const interacted = street.triggerInteract(loco.root.position);

    // Blend TP -> FP over 0.35 s and walk in FP, then blend back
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
      // Steer smoothly around any street building collider if horizontal step was blocked
      if (stepMoved < fixedDt * 2.0) {
        camRig.state.yaw += 0.35;
      }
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
    activePrompt: street.getActivePrompt()?.prompt || null,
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
