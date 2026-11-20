// Entry point for Great Wide Naija — M0 Skeleton (§14, §17, §20).
//
// Wires renderer, deterministic heightfield terrain, 128 m cell manager, Ghibli sky
// + texel-snapped shadow sun rig, walkable hilltop capsule, third-person spring camera,
// and window.__gw inspection hooks for `npm run verify`.

import * as THREE from 'three';
import { PALETTE, createRenderer, createToonRimMaterial, getMaterialCount } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED } from './world/terrain.mjs';
import { createSky } from './world/sky.mjs';
import { createWorldCells } from './world/cells.mjs';

const WALK_SPEED = 4.4;
const SPRINT_SPEED = 6.9;
const GRAVITY = -22;
const JUMP_VELOCITY = 7.8;
const CAM_DISTANCE = 6.2;
const CAM_HEIGHT = 1.15;
const PIVOT_HEIGHT = 1.42;
const POS_SPRING_K = 9.0;
const LOOK_SPRING_K = 14.0;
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

// Spawn on the highest gentle summit near the origin (§17 M0: "stand on a hill at golden hour")
const spawnHill = terrain.findHill(520, 16);

// Walkable M0 player capsule (toon-shaded with warm gold crest)
const playerGroup = new THREE.Group();
playerGroup.position.set(spawnHill.x, spawnHill.y, spawnHill.z);
scene.add(playerGroup);

const bodyMat = createToonRimMaterial('playerBody', { color: PALETTE.goldAccent, rimAlpha: 0.6 });
const cloakMat = createToonRimMaterial('playerCloak', { color: 0x2f7a6a, rimAlpha: 0.6 });
const bodyGeo = new THREE.CapsuleGeometry(0.32, 1.05, 6, 12);
bodyGeo.translate(0, 0.85, 0);
const bodyMesh = new THREE.Mesh(bodyGeo, cloakMat);
bodyMesh.castShadow = true;
bodyMesh.receiveShadow = true;
playerGroup.add(bodyMesh);

const headGeo = new THREE.SphereGeometry(0.24, 14, 10);
headGeo.translate(0, 1.58, 0);
const headMesh = new THREE.Mesh(headGeo, bodyMat);
headMesh.castShadow = true;
playerGroup.add(headMesh);

const playerState = {
  position: playerGroup.position,
  yaw: 0.45,
  pitch: 0.16,
  vy: 0,
  grounded: true,
  speed: 0
};

const _lookDelta = { x: 0, y: 0 };
const _groundNormal = [0, 1, 0];
const _camPivot = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

function snapCameraImmediate() {
  _camPivot.set(
    playerState.position.x,
    playerState.position.y + PIVOT_HEIGHT,
    playerState.position.z
  );
  const cosP = Math.cos(playerState.pitch);
  _camDesired.set(
    _camPivot.x + Math.sin(playerState.yaw) * cosP * CAM_DISTANCE,
    _camPivot.y + Math.sin(playerState.pitch) * CAM_DISTANCE + CAM_HEIGHT * 0.35,
    _camPivot.z + Math.cos(playerState.yaw) * cosP * CAM_DISTANCE
  );
  const groundAtCam = terrain.height(_camDesired.x, _camDesired.z) + 0.65;
  if (_camDesired.y < groundAtCam) _camDesired.y = groundAtCam;
  camera.position.copy(_camDesired);
  _camLook.copy(_camPivot);
  camera.lookAt(_camLook);
}

// Initial world warm-up before first frame
cells.update(0, playerState.position);
sky.update(0, time.state, playerState.position);
snapCameraImmediate();

function stepSimulation(dt) {
  input.consumeLookDelta(_lookDelta);
  playerState.yaw -= _lookDelta.x * 0.0045;
  playerState.pitch = THREE.MathUtils.clamp(
    playerState.pitch + _lookDelta.y * 0.0035,
    -0.45,
    0.62
  );

  const inFwd = input.state.forward;
  const inRight = input.state.right;
  const hasMove = inFwd !== 0 || inRight !== 0;

  if (hasMove) {
    _fwd.set(-Math.sin(playerState.yaw), 0, -Math.cos(playerState.yaw));
    _right.set(Math.cos(playerState.yaw), 0, -Math.sin(playerState.yaw));
    const mx = _fwd.x * inFwd + _right.x * inRight;
    const mz = _fwd.z * inFwd + _right.z * inRight;
    const mLen = Math.hypot(mx, mz) || 1;
    const ux = mx / mLen;
    const uz = mz / mLen;

    // Slope tangent clamp (§8: walkable ≤ 42°, blocked > 56°)
    terrain.normalInto(playerState.position.x, playerState.position.z, _groundNormal);
    const targetSpeed = input.state.run ? SPRINT_SPEED : WALK_SPEED;
    const slopeFactor = Math.max(0.25, Math.min(1, _groundNormal[1]));
    const moveSpeed = targetSpeed * slopeFactor;

    playerState.position.x += ux * moveSpeed * dt;
    playerState.position.z += uz * moveSpeed * dt;
    playerState.speed = moveSpeed;

    const targetFacing = Math.atan2(ux, uz);
    let diff = targetFacing - playerGroup.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turnAlpha = 1 - Math.exp(-12 * dt);
    playerGroup.rotation.y += diff * turnAlpha;
  } else {
    playerState.speed = 0;
  }

  const groundY = terrain.height(playerState.position.x, playerState.position.z);
  if (input.state.jump && playerState.grounded) {
    playerState.vy = JUMP_VELOCITY;
    playerState.grounded = false;
  }
  if (!playerState.grounded || playerState.position.y > groundY + 0.01) {
    playerState.vy += GRAVITY * dt;
    playerState.position.y += playerState.vy * dt;
    if (playerState.position.y <= groundY) {
      playerState.position.y = groundY;
      playerState.vy = 0;
      playerState.grounded = true;
    }
  } else {
    playerState.position.y = groundY;
  }

  // Frame-rate independent exponential springs (§7.1, §16: 1 - Math.exp(-k * dt))
  _camPivot.set(
    playerState.position.x,
    playerState.position.y + PIVOT_HEIGHT,
    playerState.position.z
  );
  const cosP = Math.cos(playerState.pitch);
  _camDesired.set(
    _camPivot.x + Math.sin(playerState.yaw) * cosP * CAM_DISTANCE,
    _camPivot.y + Math.sin(playerState.pitch) * CAM_DISTANCE + CAM_HEIGHT * 0.35,
    _camPivot.z + Math.cos(playerState.yaw) * cosP * CAM_DISTANCE
  );
  const minCamY = terrain.height(_camDesired.x, _camDesired.z) + 0.65;
  if (_camDesired.y < minCamY) _camDesired.y = minCamY;

  const posAlpha = 1 - Math.exp(-POS_SPRING_K * dt);
  const lookAlpha = 1 - Math.exp(-LOOK_SPRING_K * dt);
  camera.position.lerp(_camDesired, posAlpha);
  _camLook.lerp(_camPivot, lookAlpha);
  camera.lookAt(_camLook);

  time.update(dt);
  cells.update(dt, playerState.position);
  sky.update(dt, time.state, playerState.position);
}

// Canonical viewpoints for verify check #8 (6 distinct views around the golden-hour hill)
const CANONICAL_VIEWS = [
  { name: 'summit-golden-hour', dx: 0, dz: 0, yaw: 0.45, pitch: 0.16, hour: 17.5, harmattan: false },
  { name: 'ridge-north', dx: 42, dz: -38, yaw: 1.4, pitch: 0.12, hour: 17.5, harmattan: false },
  { name: 'valley-overlook', dx: -56, dz: 48, yaw: -0.85, pitch: 0.24, hour: 17.5, harmattan: false },
  { name: 'laterite-trail-morning', dx: 24, dz: 64, yaw: 2.35, pitch: 0.14, hour: 9.25, harmattan: false },
  { name: 'high-noon-hills', dx: -30, dz: -52, yaw: 0.15, pitch: 0.20, hour: 13.0, harmattan: false },
  { name: 'harmattan-dusk', dx: 12, dz: -18, yaw: 0.72, pitch: 0.10, hour: 17.85, harmattan: true }
];

// Expose verification API on window.__gw (§4.1, §15)
window.__gw = {
  milestone: 'M0',
  hasLocomotionRig: false,
  hasStreamingWorkerPool: false,
  hasCameraCollisionRig: false,
  hasPersistenceDB: false,
  spawnHill,
  overBudget: () => debug.overBudget(),
  getBudgetStats: () => ({
    ...debug.getStats(),
    materialCount: getMaterialCount(),
    texelSnap: sky.getTexelSnapState()
  }),
  resetBudgetSamples: () => debug.resetSamples(),
  buildCell: (key) => cells.buildCell(key),
  setKey: (code, isDown) => input.setKey(code, isDown),
  clearInput: () => input.clear(),
  setHour: (h) => {
    time.setHour(h);
    sky.update(0, time.state, playerState.position);
  },
  setHarmattan: (enabled) => {
    time.setHarmattan(enabled);
    sky.update(0, time.state, playerState.position);
  },
  stepSeconds: (totalSeconds, fixedDt = 1 / 60) => {
    const steps = Math.max(1, Math.round(totalSeconds / fixedDt));
    for (let i = 0; i < steps; i++) {
      const t0 = performance.now();
      stepSimulation(fixedDt);
      rendererCore.update();
      debug.recordFrame(performance.now() - t0);
    }
    return window.__gw.getState();
  },
  setCanonicalView: (index) => {
    const v = CANONICAL_VIEWS[index % CANONICAL_VIEWS.length];
    const wx = spawnHill.x + v.dx;
    const wz = spawnHill.z + v.dz;
    const wy = terrain.height(wx, wz);
    playerState.position.set(wx, wy, wz);
    playerState.yaw = v.yaw;
    playerState.pitch = v.pitch;
    playerGroup.rotation.y = v.yaw + Math.PI;
    time.setHarmattan(v.harmattan);
    time.setHour(v.hour);
    cells.update(0, playerState.position);
    sky.update(0, time.state, playerState.position);
    snapCameraImmediate();
    rendererCore.update();
    return v.name;
  },
  getCanonicalViewCount: () => CANONICAL_VIEWS.length,
  getState: () => ({
    position: {
      x: Number(playerState.position.x.toFixed(3)),
      y: Number(playerState.position.y.toFixed(3)),
      z: Number(playerState.position.z.toFixed(3))
    },
    yaw: Number(playerState.yaw.toFixed(4)),
    pitch: Number(playerState.pitch.toFixed(4)),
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
  rendererCore.update();
  const jsMs = performance.now() - jsStart;

  debug.recordFrame(jsMs);
  debug.update(dt, playerState.position, time.state);
}

window.__gw.setRafPaused = (p) => {
  rafPaused = Boolean(p);
};

requestAnimationFrame(animate);
