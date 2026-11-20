// Entry point for Great Wide Naija — M1 "The body" (§6, §7.1, §8, §17).
//
// Wires renderer, deterministic heightfield terrain, 128 m cell manager, Ghibli sky
// + texel-snapped shadow sun rig, retargeted mocap character rig (8 clips), locomotion
// blend tree with Two-Bone Foot IK, third-person camera rig with spherecast collision
// and all 5 feel feedbacks, and window.__gw inspection hooks for `npm run verify`.

import { getMaterialCount, createRenderer } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED } from './world/terrain.mjs';
import { createSky } from './world/sky.mjs';
import { createWorldCells } from './world/cells.mjs';
import { createCharacterRig } from './char/rig.mjs';
import { createLocomotion, WALK_SPEED, RUN_SPEED, SPRINT_SPEED } from './char/locomotion.mjs';
import { createCameraRig, SPHERE_RADIUS } from './camera/rig.mjs';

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

const spawnHill = terrain.findHill(520, 16);

// Boot character rig & locomotion asynchronously before exposing window.__gw
const rig = await createCharacterRig();
const loco = createLocomotion({ rig, terrain, spawn: spawnHill });
scene.add(loco.root);

const camRig = createCameraRig({ camera, terrain });
const _lookDelta = { x: 0, y: 0 };

cells.update(0, loco.root.position);
sky.update(0, time.state, loco.root.position);
loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
camRig.snapImmediate(loco.root.position, loco.state);

let speedOverride = 'run'; // Default keyboard W speed is run (4.4 m/s), Shift is sprint (6.9 m/s), Alt/walk-mode is walk (1.45 m/s)

function stepSimulation(dt) {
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
  sky.update(dt, time.state, loco.root.position);
}

const CANONICAL_VIEWS = [
  { name: 'summit-golden-hour', dx: 0, dz: 0, yaw: 0.45, pitch: 0.16, hour: 17.5, harmattan: false },
  { name: 'ridge-north', dx: 42, dz: -38, yaw: 1.4, pitch: 0.12, hour: 17.5, harmattan: false },
  { name: 'valley-overlook', dx: -56, dz: 48, yaw: -0.85, pitch: 0.24, hour: 17.5, harmattan: false },
  { name: 'laterite-trail-morning', dx: 24, dz: 64, yaw: 2.35, pitch: 0.14, hour: 9.25, harmattan: false },
  { name: 'high-noon-hills', dx: -30, dz: -52, yaw: 0.15, pitch: 0.20, hour: 13.0, harmattan: false },
  { name: 'harmattan-dusk', dx: 12, dz: -18, yaw: 0.72, pitch: 0.10, hour: 17.85, harmattan: true }
];

window.__gw = {
  milestone: 'M1',
  hasLocomotionRig: true,
  hasStreamingWorkerPool: false,
  hasCameraCollisionRig: true,
  hasPersistenceDB: false,
  spawnHill,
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
  /**
   * Deterministic locomotion verification helper (§15 #3):
   * Measures cumulative path distance travelled over `duration` seconds for 'walk', 'run', or 'stop'
   * after a short acceleration settle window, returning actual vs expected distance.
   */
  verifyLocomotionMode: (mode, duration = 4.0) => {
    const fixedDt = 1 / 60;
    input.clear();
    if (mode === 'stop') {
      speedOverride = 'walk';
      // Settle to full stop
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

    // Place character on a gentle level plateau near spawn so slope clamp doesn't skew speed×time
    loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
    loco.root.rotation.y = Math.PI;
    camRig.state.yaw = 0;
    speedOverride = mode === 'walk' ? 'walk' : 'run';
    input.setKey('KeyW', true);

    // 0.65 s warm-up so exponential acceleration reaches steady target speed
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
   * Scripted 300 m camera collision path (§15 #6):
   * Walks/sprints 300+ m across hills while orbiting the camera through low and high pitch angles,
   * asserting that camera clearance above the terrain heightfield never drops below sphere radius.
   */
  verifyCameraPath: (targetMeters = 300) => {
    const fixedDt = 1 / 60;
    input.clear();
    speedOverride = 'sprint';
    input.setKey('KeyW', true);
    camRig.state.minClearanceObserved = Infinity;

    let travelled = 0;
    let frames = 0;
    const maxFrames = 4500;
    while (travelled < targetMeters && frames < maxFrames) {
      const px = loco.root.position.x;
      const pz = loco.root.position.z;
      // Sweep camera pitch and yaw as we traverse ridges and valleys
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
    const wx = spawnHill.x + v.dx;
    const wz = spawnHill.z + v.dz;
    const wy = terrain.height(wx, wz);
    loco.root.position.set(wx, wy, wz);
    loco.root.rotation.y = v.yaw + Math.PI;
    camRig.state.yaw = v.yaw;
    camRig.state.pitch = v.pitch;
    time.setHarmattan(v.harmattan);
    time.setHour(v.hour);
    cells.update(0, loco.root.position);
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
    yaw: Number(camRig.state.yaw.toFixed(4)),
    pitch: Number(camRig.state.pitch.toFixed(4)),
    speed: Number(loco.state.actualSpeed.toFixed(3)),
    mode: loco.state.mode,
    ikLeft: Number(loco.state.ikLeftOffset.toFixed(3)),
    ikRight: Number(loco.state.ikRightOffset.toFixed(3)),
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
