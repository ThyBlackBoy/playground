import { WATER_DRY, WATER_SWIM, waterTravelMode } from './water-travel.mjs';
// M1 Locomotion blend tree, speed-matched stride, Walk↔Run hysteresis, Turn90 transitions,
// 3-stage Jump state machine, hip-pivot foot pinning, and Two-Bone Foot IK (§6.3, §8, §17).
//
// Pre-allocates all scratch vectors at module scope so the frame loop allocates zero garbage (§16).

import * as THREE from 'three';
import { PALETTE } from '../core/renderer.mjs';
import { sampleZumaTrail } from '../world/terrain.mjs';
import {
  resolvePlayerSolid,
  sampleWorldGroundY,
  sampleFootPlaneY
} from '../world/spatial-grid.mjs';

export const WALK_SPEED = 1.45;
export const RUN_SPEED = 4.4;
export const SPRINT_SPEED = 6.9;
export const WALK_STRIDE_SPEED = 1.45;
export const RUN_STRIDE_SPEED = 4.35;
export const HYSTERESIS_RUN_START = 4.0;
export const HYSTERESIS_RUN_STOP = 3.4;
export const GRAVITY = -22.0;
export const MAX_FALL = -55.0;
export const JUMP_VEL = 7.6;
export const COYOTE_TIME = 0.14;
export const JUMP_BUFFER = 0.16;
export const IK_SOLVE_WEIGHT = 0.85;
export const IK_MAX_CORRECTION = 0.42;
const UPPER_LEG_LEN = 0.44;
const LOWER_LEG_LEN = 0.44;
const DUST_POOL_SIZE = 24;

const _footL = new THREE.Vector3();
const _footR = new THREE.Vector3();
const _groundNormal = [0, 1, 0];
const _dustDummy = new THREE.Object3D();

const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const clamp = THREE.MathUtils.clamp;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Analytical 2-bone leg bend (law of cosines) for a vertical foot lift `lift` in meters. */
function solveTwoBoneLegAngles(lift) {
  const full = UPPER_LEG_LEN + LOWER_LEG_LEN;
  const targetDist = clamp(full - lift, 0.24, full - 0.002);
  const cosHip = clamp(
    (UPPER_LEG_LEN * UPPER_LEG_LEN + targetDist * targetDist - LOWER_LEG_LEN * LOWER_LEG_LEN) /
    (2 * UPPER_LEG_LEN * targetDist),
    -1,
    1
  );
  const cosKnee = clamp(
    (UPPER_LEG_LEN * UPPER_LEG_LEN + LOWER_LEG_LEN * LOWER_LEG_LEN - targetDist * targetDist) /
    (2 * UPPER_LEG_LEN * LOWER_LEG_LEN),
    -1,
    1
  );
  const hipBend = Math.acos(cosHip);
  const kneeBend = Math.PI - Math.acos(cosKnee);
  return { hipBend, kneeBend };
}

export function createLocomotion({ rig, terrain, spawn, colliders = [], scene = null }) {
  const root = new THREE.Group();
  root.position.set(spawn.x, spawn.y, spawn.z);
  root.add(rig.model);

  // Lightweight instanced footstep & landing dust puff pool (1 draw call, zero per-frame alloc)
  let dustInst = null;
  const dustParticles = [];
  let dustCursor = 0;
  let stepDustTimer = 0;
  let breathClock = 0;
  if (scene) {
    const dustGeo = new THREE.IcosahedronGeometry(0.16, 1);
    const dustMat = new THREE.MeshBasicMaterial({
      color: PALETTE.earthDry,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    dustInst = new THREE.InstancedMesh(dustGeo, dustMat, DUST_POOL_SIZE);
    dustInst.castShadow = false;
    dustInst.receiveShadow = false;
    dustInst.frustumCulled = false;
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      dustParticles.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0.5 });
      _dustDummy.position.set(0, -999, 0);
      _dustDummy.scale.setScalar(0.001);
      _dustDummy.updateMatrix();
      dustInst.setMatrixAt(i, _dustDummy.matrix);
    }
    dustInst.instanceMatrix.needsUpdate = true;
    scene.add(dustInst);
  }

  function spawnDust(x, y, z, vx, vy, vz, life = 0.48) {
    if (!dustInst) return;
    const p = dustParticles[dustCursor];
    dustCursor = (dustCursor + 1) % DUST_POOL_SIZE;
    p.x = x; p.y = y + 0.08; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0; p.life = life;
  }

  function emitLandingBurst(x, y, z, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (dustCursor * 0.5);
      spawnDust(x + Math.cos(a) * 0.25, y, z + Math.sin(a) * 0.25, Math.cos(a) * 1.4, 0.75, Math.sin(a) * 1.4, 0.55);
    }
  }

  function updateDust(dt) {
    if (!dustInst) return;
    let dirty = false;
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      const p = dustParticles[i];
      if (p.age >= p.life) continue;
      p.age += dt;
      dirty = true;
      if (p.age >= p.life) {
        _dustDummy.position.set(0, -999, 0);
        _dustDummy.scale.setScalar(0.001);
      } else {
        const t = p.age / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= 0.94;
        p.vz *= 0.94;
        const s = (0.55 + t * 1.35) * (1 - t);
        _dustDummy.position.set(p.x, p.y, p.z);
        _dustDummy.scale.setScalar(Math.max(0.01, s));
      }
      _dustDummy.updateMatrix();
      dustInst.setMatrixAt(i, _dustDummy.matrix);
    }
    if (dirty) dustInst.instanceMatrix.needsUpdate = true;
  }

  const mixer = new THREE.AnimationMixer(rig.model);
  const actions = {};
  for (const [name, clip] of Object.entries(rig.clips)) {
    const act = mixer.clipAction(clip);
    if (name === 'TurnLeft90' || name === 'TurnRight90' || name.startsWith('Jump')) {
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
    }
    act.play();
    const isIdle = name === 'Idle';
    act.setEffectiveWeight(isIdle ? 1 : 0);
    act.enabled = isIdle;
    actions[name] = act;
  }

  const { bones } = rig;
  const PLAYER_RADIUS = 0.36;
  const _colOut = { x: 0, z: 0 };
  function findSupportY(x, z, curY) {
    let bestY = sampleFootPlaneY(terrain, x, z, 0.24);
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x >= c.minX - 0.15 && x <= c.maxX + 0.15 && z >= c.minZ - 0.15 && z <= c.maxZ + 0.15) {
        // Allow smooth auto step-up onto curbs/ledges <= 0.62m AND rooftop/bridge standing (§9e)!
        if (curY >= c.maxY - 0.62 && c.maxY > bestY) {
          bestY = c.maxY;
        }
      }
    }
    return bestY;
  }

  function hasVaultableLedgeAhead(x, z, yaw, curY) {
    const px = x + Math.sin(yaw) * 0.85;
    const pz = z + Math.cos(yaw) * 0.85;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (px >= c.minX - 0.25 && px <= c.maxX + 0.25 && pz >= c.minZ - 0.25 && pz <= c.maxZ + 0.25) {
        const delta = c.maxY - curY;
        if (delta > 0.5 && delta <= 2.65) return true;
      }
    }
    return false;
  }

  function resolveHorizontalColliders(nx, nz, prevX = nx, prevZ = nz, clampStep = true) {
    return resolvePlayerSolid(nx, nz, prevX, prevZ, root.position.y, PLAYER_RADIUS, colliders, _colOut, clampStep);
  }
  const state = {
    root,
    model: rig.model,
    mixer,
    actions,
    bones,
    height: rig.height,
    mode: 'GROUNDED',
    inRunBand: false,
    speed: 0,
    actualSpeed: 0,
    vel: { x: 0, y: 0, z: 0 },
    turnRate: 0,
    turnAnticipation: 0,
    lean: 0,
    pitchLean: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    airTime: 0,
    landDip: 0,
    landTimer: 0,
    turnClipTimer: 0,
    turnClipName: null,
    footOffsetY: 0,
    ikLeftOffset: 0,
    ikRightOffset: 0,
    blend: { idle: 1, walk: 0, run: 0 },
    timing: {
      walk: actions.Walk?.getClip().duration || 1.0,
      run: actions.Run?.getClip().duration || 0.7
    }
  };

  function triggerTurnClip(diff) {
    if (state.turnClipTimer > 0 || state.actualSpeed > 1.8) return;
    if (Math.abs(diff) > 0.96) { // > 55° heading delta at low speed (§6.2)
      const name = diff > 0 ? 'TurnLeft90' : 'TurnRight90';
      if (actions[name]) {
        actions[name].enabled = true;
        actions[name].reset().play();
        state.turnClipName = name;
        state.turnClipTimer = 0.42;
      }
    }
  }

  function update(dt, inputState, cameraYaw = 0) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    if (bones.leftUpLeg) bones.leftUpLeg.scale.setScalar(1);
    if (bones.rightUpLeg) bones.rightUpLeg.scale.setScalar(1);
    const { forward = 0, right = 0, run = false, sprint = false, jump = false } = inputState || {};

    if (jump) state.jumpBufferTimer = JUMP_BUFFER;
    else state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - safeDt);

    if (state.grounded) state.coyoteTimer = COYOTE_TIME;
    else state.coyoteTimer = Math.max(0, state.coyoteTimer - safeDt);

    // Target speed from §8: walk 1.45 m/s, run 4.4 m/s, sprint 6.9 m/s
    const mag = Math.min(1, Math.hypot(forward, right));
    const wasSwimming = state.swimming === true;
    const sampleWater = terrain.waterSurfaceAt;
    const startingWater = sampleWater?.(root.position.x, root.position.z) ?? -Infinity;
    const startMode = Number.isFinite(startingWater) && root.position.y <= startingWater + 0.12
      ? waterTravelMode(startingWater, findSupportY(root.position.x, root.position.z, root.position.y),
        root.position.y, wasSwimming)
      : WATER_DRY;
    const maxSpd = startMode === WATER_SWIM ? 2.15 : sprint ? SPRINT_SPEED : run ? RUN_SPEED : WALK_SPEED;
    const wantSpeed = mag * maxSpd;

    const prevSpeed = state.speed;
    const accelK = wantSpeed > state.speed ? 14.0 : 18.0;
    state.speed = expSpring(state.speed, wantSpeed, accelK, safeDt);
    if (wantSpeed === 0 && state.speed < 0.01) state.speed = 0;
    const accel = (state.speed - prevSpeed) / safeDt;

    const prevX = root.position.x;
    const prevZ = root.position.z;
    let turnDiff = 0;
    state.turnRate = 0;

    // Sample live terrain slope normal & coastal water wading state for physical movement response (§9e)
    terrain.normalInto(prevX, prevZ, _groundNormal);
    const ny = clamp(_groundNormal[1], 0, 1);
    const slopeAngleDeg = Math.acos(ny) * (180 / Math.PI);
    const wadeScale = startMode !== WATER_DRY && startMode !== WATER_SWIM ? 0.68 : 1.0;
    const onCarvedTrail = !terrain.realMode && sampleZumaTrail(prevX, prevZ).dist < 5.0;
    state.slopeDeg = slopeAngleDeg;
    state.sliding = state.grounded && slopeAngleDeg > 40.0 && !onCarvedTrail && startMode !== WATER_SWIM;

    if (mag > 0.02) {
      const dirX = -Math.sin(cameraYaw) * forward + Math.cos(cameraYaw) * right;
      const dirZ = -Math.cos(cameraYaw) * forward - Math.sin(cameraYaw) * right;
      const len = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / len;
      const uz = dirZ / len;
      const wantYaw = Math.atan2(ux, uz);
      let diff = wantYaw - root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turnDiff = diff;
      triggerTurnClip(diff);

      const turnK = state.speed > 2.5 ? 10.5 : 14.5;
      const dYaw = diff * (1 - Math.exp(-turnK * safeDt));
      root.rotation.y += dYaw;
      state.turnRate = dYaw / safeDt;

      // §9e: Project movement onto slope tangent plane when grounded (no artificial uphill slowdown,
      // no cross-slope sliding), and block uphill stand/climb when slope > 40°!
      let moveX = ux;
      let moveZ = uz;
      const slopeDot = ux * _groundNormal[0] + uz * _groundNormal[2];
      if (state.sliding && slopeDot < 0) {
        const nHorizSq = _groundNormal[0] * _groundNormal[0] + _groundNormal[2] * _groundNormal[2];
        if (nHorizSq > 1e-5) {
          moveX -= (slopeDot / nHorizSq) * _groundNormal[0];
          moveZ -= (slopeDot / nHorizSq) * _groundNormal[2];
        }
      } else if (state.grounded && ny < 0.999) {
        const dDotN = ux * _groundNormal[0] + uz * _groundNormal[2];
        const tx = ux - dDotN * _groundNormal[0];
        const tz = uz - dDotN * _groundNormal[2];
        const tHoriz = Math.hypot(tx, tz);
        if (tHoriz > 1e-4) {
          moveX = tx / tHoriz;
          moveZ = tz / tHoriz;
        }
      }

      const step = state.speed * wadeScale * safeDt;
      const res = resolveHorizontalColliders(prevX + moveX * step, prevZ + moveZ * step, prevX, prevZ, true);
      root.position.x = res.x;
      root.position.z = res.z;
    } else if (state.speed > 0.01) {
      const step = state.speed * wadeScale * safeDt;
      const res = resolveHorizontalColliders(
        prevX + Math.sin(root.rotation.y) * step,
        prevZ + Math.cos(root.rotation.y) * step,
        prevX,
        prevZ,
        true
      );
      root.position.x = res.x;
      root.position.z = res.z;
    } else {
      // Always eject from walls/vehicles/actors smoothly even when standing still
      const res = resolveHorizontalColliders(prevX, prevZ, prevX, prevZ, true);
      root.position.x = res.x;
      root.position.z = res.z;
    }

    // Steep slope (> 40°) sliding (§9e): slide smoothly downhill without allowing steep cliff standing
    if (state.sliding) {
      const slideSpd = clamp((slopeAngleDeg - 40.0) * 0.30, 0.85, 7.5);
      const sx = _groundNormal[0] * slideSpd * safeDt;
      const sz = _groundNormal[2] * slideSpd * safeDt;
      const sRes = resolveHorizontalColliders(root.position.x + sx, root.position.z + sz, root.position.x, root.position.z, true);
      root.position.x = sRes.x;
      root.position.z = sRes.z;
      if (((Math.floor(breathClock * 60)) & 3) === 0) {
        spawnDust(root.position.x, root.position.y, root.position.z, -_groundNormal[0] * 1.2, 0.6, -_groundNormal[2] * 1.2, 0.42);
      }
    }

    // §9d: Road-surface + slope foot-plane grounding + exponential vertical spring (k = 18)
    const surfY = sampleFootPlaneY(terrain, root.position.x, root.position.z, 0.24);
    const groundY = Math.max(surfY, findSupportY(root.position.x, root.position.z, root.position.y));
    const waterY = root.position.x === prevX && root.position.z === prevZ
      ? startingWater : sampleWater?.(root.position.x, root.position.z) ?? -Infinity;
    const travelMode = waterTravelMode(waterY, groundY, root.position.y, wasSwimming);
    const swimming = travelMode === WATER_SWIM;
    state.enteredWater = !state.inWater && travelMode !== WATER_DRY;
    state.inWater = travelMode !== WATER_DRY;
    state.swimming = swimming;
    if (!swimming && root.position.y < surfY - 0.35) {
      root.position.y = surfY;
      if (state.vel.y < 0) state.vel.y = 0;
      state.grounded = true;
    }
    if (!swimming && state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
      state.grounded = false;
      state.coyoteTimer = 0;
      state.jumpBufferTimer = 0;
      const isVault = hasVaultableLedgeAhead(root.position.x, root.position.z, root.rotation.y, root.position.y);
      state.vel.y = isVault ? JUMP_VEL * 1.24 : JUMP_VEL;
      state.airTime = 0;
      state.mode = 'JUMP';
      if (actions.JumpStart) { actions.JumpStart.enabled = true; actions.JumpStart.reset().play(); }
      if (actions.JumpAir) { actions.JumpAir.enabled = true; actions.JumpAir.reset().play(); }
    }

    const stickTol = state.grounded && state.vel.y <= 0 ? 0.26 : 0.02;
    if (swimming) {
      const floatY = Math.max(groundY, waterY - 0.95 + Math.sin(breathClock * 3.1) * 0.045);
      root.position.y = expSpring(root.position.y, floatY, 11.0, safeDt);
      state.grounded = true;
      state.vel.y = 0;
      state.jumpBufferTimer = 0;
      state.coyoteTimer = 0;
      state.airTime = 0;
      state.mode = 'SWIM';
    } else if (!state.grounded || root.position.y > groundY + stickTol) {
      state.grounded = false;
      state.airTime += safeDt;
      state.vel.y = Math.max(MAX_FALL, state.vel.y + GRAVITY * safeDt);
      root.position.y += state.vel.y * safeDt;
      if (state.airTime > 0.14) state.mode = 'AIR';
      if (root.position.y <= groundY) {
        const impact = clamp(Math.abs(state.vel.y) / 11.0, 0, 1);
        root.position.y = groundY;
        state.vel.y = 0;
        state.grounded = true;
        state.mode = 'GROUNDED';
        state.landDip = Math.max(state.landDip, impact * 0.06);
        state.landTimer = 0.22;
        if (actions.JumpLand) { actions.JumpLand.enabled = true; actions.JumpLand.reset().play(); }
        if (impact > 0.25) emitLandingBurst(root.position.x, groundY, root.position.z, 5);
      }
    } else {
      root.position.y = Math.abs(groundY - root.position.y) < 0.65
        ? expSpring(root.position.y, groundY, 18.0, safeDt)
        : groundY;
      state.mode = state.inWater ? 'WADE' : 'GROUNDED';
    }

    state.landDip = expSpring(state.landDip, 0, 11.0, safeDt);
    state.landTimer = Math.max(0, state.landTimer - safeDt);
    state.turnClipTimer = Math.max(0, state.turnClipTimer - safeDt);

    const dx = root.position.x - prevX;
    const dz = root.position.z - prevZ;
    const rawSpd = Math.hypot(dx, dz) / safeDt;
    state.actualSpeed = expSpring(state.actualSpeed, rawSpd, 18.0, safeDt);
    state.vel.x = dx / safeDt;
    state.vel.z = dz / safeDt;

    // Walk↔Run hysteresis band (§6.3): enter run at ≥ 4.0 m/s (or 4.6 on sprint), exit below 3.4 m/s
    if (!state.inRunBand && state.actualSpeed >= HYSTERESIS_RUN_START) state.inRunBand = true;
    else if (state.inRunBand && state.actualSpeed <= HYSTERESIS_RUN_STOP) state.inRunBand = false;

    const s = state.actualSpeed;
    const moveFactor = smoothstep(0.05, 0.35, s);
    const runTarget = state.inRunBand ? smoothstep(2.6, 4.1, s) : smoothstep(2.2, 3.8, s) * 0.35;
    const idleW = swimming ? 1 : state.grounded ? 1 - moveFactor : 0.15;
    const walkW = swimming ? 0 : state.grounded ? moveFactor * (1 - runTarget) : 0.2;
    const runW = swimming ? 0 : state.grounded ? moveFactor * runTarget : 0.65;

    state.blend.idle = expSpring(state.blend.idle, idleW, 14.0, safeDt);
    state.blend.walk = expSpring(state.blend.walk, walkW, 14.0, safeDt);
    state.blend.run = expSpring(state.blend.run, runW, 14.0, safeDt);

    if (actions.Walk && actions.Run && state.blend.walk > 0.05 && state.blend.run > 0.05) {
      const walkPhase = (actions.Walk.time % state.timing.walk) / state.timing.walk;
      actions.Run.time = walkPhase * state.timing.run;
    }

    // Skinned-rig speed matching (§6.3): timeScale = actualSpeed / clipStrideSpeed
    const setActW = (act, w) => {
      if (!act) return;
      act.enabled = w > 0.002;
      if (act.enabled) act.setEffectiveWeight(w);
    };
    setActW(actions.Idle, state.blend.idle);
    if (actions.Walk) {
      setActW(actions.Walk, state.blend.walk);
      if (actions.Walk.enabled) actions.Walk.setEffectiveTimeScale(clamp(s / WALK_STRIDE_SPEED, 0.35, 1.85));
    }
    if (actions.Run) {
      setActW(actions.Run, state.blend.run);
      if (actions.Run.enabled) actions.Run.setEffectiveTimeScale(clamp(s / RUN_STRIDE_SPEED, 0.55, 1.75));
    }

    // Turn90 & JumpStart/JumpAir/JumpLand clip weights
    for (const tName of ['TurnLeft90', 'TurnRight90']) {
      const w = state.turnClipName === tName && state.turnClipTimer > 0 ? 0.45 : 0;
      setActW(actions[tName], w);
    }
    setActW(actions.JumpStart, !state.grounded && state.airTime < 0.15 ? 0.65 : 0);
    setActW(actions.JumpAir, !state.grounded && state.airTime >= 0.15 ? 0.75 : 0);
    setActW(actions.JumpLand, state.grounded && state.landTimer > 0 ? 0.55 : 0);
    for (const airKey of ['HoverFly', 'Skydive', 'WingsuitGlide', 'SupersonicFly']) {
      if (actions[airKey]?.enabled) {
        actions[airKey].setEffectiveWeight(0);
        actions[airKey].enabled = false;
      }
    }

    mixer.update(safeDt);

    // Lean proportional to turn rate, capped ±0.22 rad (§6.3)
    const wantLean = clamp(-state.turnRate * s * 0.025, -0.22, 0.22);
    state.lean = expSpring(state.lean, wantLean, 10.0, safeDt);
    rig.model.rotation.z = state.lean;
    if (swimming) {
      const stroke = Math.sin(breathClock * (s > 0.35 ? 6.3 : 3.5));
      if (bones.leftArm) bones.leftArm.rotation.x += -0.5 + stroke * 0.65;
      if (bones.rightArm) bones.rightArm.rotation.x += -0.5 - stroke * 0.65;
      if (bones.leftLeg) bones.leftLeg.rotation.x += stroke * 0.18;
      if (bones.rightLeg) bones.rightLeg.rotation.x -= stroke * 0.18;
    }

    // Forward sprint lean, braking counter-lean, subtle idle breathing & turn anticipation
    const brakeLean = accel < -6.5 && s > 1.5 ? clamp((accel + 6.5) * 0.02, -0.14, 0) : 0;
    const wantPitch = clamp((s / SPRINT_SPEED) * 0.26 + accel * 0.016 + brakeLean + state.landDip * 2.2, -0.14, 0.34);
    state.pitchLean = expSpring(state.pitchLean, wantPitch, 9.5, safeDt);
    breathClock += safeDt;
    const breath = state.grounded && s < 0.35 ? Math.sin(breathClock * 2.2) * 0.022 : 0;
    if (bones.spine) bones.spine.rotation.x += state.pitchLean * 0.52;
    if (bones.spine1) bones.spine1.rotation.x += state.pitchLean * 0.48 + breath;

    // Subtle Iwájú (Disney × Kugali) expressive elastic squash-and-stretch on jump/landing & brisk turn follow-through!
    const airStretch = !state.grounded ? clamp(state.vel.y * 0.008, -0.04, 0.06) : 0;
    const squash = state.landDip * 0.45 - airStretch;
    rig.model.scale.set(1 + squash * 0.65, 1 - squash, 1 + squash * 0.65);

    const wantLook = clamp(turnDiff * 0.68, -0.48, 0.48);
    state.turnAnticipation = expSpring(state.turnAnticipation, wantLook, 11.0, safeDt);
    if (bones.head) bones.head.rotation.y += state.turnAnticipation * 0.72;
    if (bones.spine2) bones.spine2.rotation.y += state.turnAnticipation * 0.32;

    // Sprint / braking footstep dust puffs
    if (state.grounded && !state.inWater && s > 3.6) {
      stepDustTimer -= safeDt;
      if (stepDustTimer <= 0) {
        stepDustTimer = s > 5.5 ? 0.16 : 0.24;
        spawnDust(root.position.x, groundY, root.position.z, -state.vel.x * 0.12, 0.45, -state.vel.z * 0.12, 0.42);
      }
    }
    updateDust(safeDt);

    // Analytical Two-Bone Leg IK (Law of Cosines) + Hip-pivot foot pinning (§6.3):
    // Sample heightfield directly under each foot, clamp ankle correction to ±0.42 m,
    // blend by grounded with solve weight 0.85, and solve both thigh (UpLeg) & knee (Leg).
    if (state.grounded && !swimming && bones.leftToe && bones.rightToe) {
      rig.model.position.y = 0;
      rig.model.updateMatrixWorld(true);
      bones.leftToe.getWorldPosition(_footL);
      bones.rightToe.getWorldPosition(_footR);

      const hL = sampleWorldGroundY(terrain, _footL.x, _footL.z);
      const hR = sampleWorldGroundY(terrain, _footR.x, _footR.z);
      const corrL = clamp((hL - groundY) * IK_SOLVE_WEIGHT, -IK_MAX_CORRECTION, IK_MAX_CORRECTION);
      const corrR = clamp((hR - groundY) * IK_SOLVE_WEIGHT, -IK_MAX_CORRECTION, IK_MAX_CORRECTION);

      state.ikLeftOffset = expSpring(state.ikLeftOffset, corrL, 16.0, safeDt);
      state.ikRightOffset = expSpring(state.ikRightOffset, corrR, 16.0, safeDt);

      // Analytical 2-bone thigh + knee bend on the uphill leg so the foot plants flush on slopes
      const liftL = Math.max(0, state.ikLeftOffset - state.ikRightOffset);
      const liftR = Math.max(0, state.ikRightOffset - state.ikLeftOffset);
      if (liftL > 0.015) {
        const angL = solveTwoBoneLegAngles(liftL);
        if (bones.leftUpLeg) bones.leftUpLeg.rotation.x -= angL.hipBend * 0.65;
        if (bones.leftLeg) bones.leftLeg.rotation.x += angL.kneeBend * 0.65;
      }
      if (liftR > 0.015) {
        const angR = solveTwoBoneLegAngles(liftR);
        if (bones.rightUpLeg) bones.rightUpLeg.rotation.x -= angR.hipBend * 0.65;
        if (bones.rightLeg) bones.rightLeg.rotation.x += angR.kneeBend * 0.65;
      }

      const lowestFootRel = Math.min(_footL.y - hL, _footR.y - hR);
      const desiredPin = clamp(0.012 - lowestFootRel, -0.14, 0.14) - state.landDip * 1.5;
      state.footOffsetY = expSpring(state.footOffsetY, desiredPin, 18.0, safeDt);
      rig.model.position.y = state.footOffsetY;
    } else {
      state.footOffsetY = expSpring(state.footOffsetY, 0, 12.0, safeDt);
      rig.model.position.y = state.footOffsetY;
    }
  }

  /** Procedural seated driving pose for open-cabin vehicles like Keke Napep (§9.2). */
  function updateSeated(dt, steer = 0) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    actions.Idle?.setEffectiveWeight(1);
    actions.Walk?.setEffectiveWeight(0);
    actions.Run?.setEffectiveWeight(0);
    mixer.update(safeDt * 0.45);
    rig.model.position.y = -0.34;
    rig.model.rotation.z = clamp(steer * 0.09, -0.12, 0.12);
    if (bones.leftUpLeg) bones.leftUpLeg.scale.setScalar(0.001);
    if (bones.rightUpLeg) bones.rightUpLeg.scale.setScalar(0.001);
    if (bones.spine) bones.spine.rotation.x += 0.14;
    if (bones.head) bones.head.rotation.y += steer * 0.28;
  }

  return {
    state,
    root,
    model: rig.model,
    emitLandingBurst,
    updateDust,
    update,
    updateSeated,
    dispose() {
      mixer.stopAllAction();
      if (dustInst) {
        dustInst.geometry.dispose();
        dustInst.material.dispose();
        scene?.remove(dustInst);
      }
    }
  };
}
