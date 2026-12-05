import { normalImpactImpulse, roadVehicleMass, transferRoadImpulse } from './road-impact.mjs';
// Shared arcade Vehicle base with raycast suspension & surface grip (GAME-DESIGN §9.1, §9.3).
//
// No external physics engine: 4-point (or 3-point) terrain raycast suspension computes
// height, roll, and pitch from wheel compression, while lateral velocity is damped by
// surface grip (asphalt 0.95, laterite 0.72, grass 0.55, sand 0.40).

import * as THREE from 'three';
import { sampleZumaTrail } from '../world/terrain.mjs';
import { STREET_ANCHOR } from '../world/cell-builder.mjs';
import { resolveVehicleSolid, sampleWorldGroundY } from '../world/spatial-grid.mjs';

export const SURFACE_GRIP = Object.freeze({
  asphalt: 0.95,
  laterite: 0.72,
  grass: 0.55,
  sand: 0.40
});

export const INTERACT_VEHICLE_RADIUS = 2.4;
const EXIT_CLEAR_RADIUS = 0.48;
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wheelWorld = new THREE.Vector3();
const _normalScratch = [0, 1, 0];
const _vehColOut = { x: 0, z: 0, hitHard: false, hitActor: false };

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

/** Fraction of forward speed scrubbed by a sleeping policeman at a crossing speed (Roadmap #45). */
export function speedBumpScrub(crossSpeed) {
  return clamp(0.05 + Math.max(0, crossSpeed) * 0.016, 0.05, 0.34);
}

/** Determines ground surface type at (x, z) for §9.1 surface grip. */
export function sampleSurface(terrain, x, z) {
  if (Math.hypot(x - STREET_ANCHOR.x, z - STREET_ANCHOR.z) < 95) return 'asphalt';
  if (sampleZumaTrail(x, z).dist < 11.5) return 'laterite';
  const roadWave = Math.sin(x * 0.0085 + terrain.noise(x / 180, z / 180) * 2.2) * 55;
  const roadDist = Math.abs((z - roadWave) % 260);
  if (roadDist < 5.5) return 'laterite';
  return 'grass';
}

export function isPointInColliders(x, z, radius, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

export function createVehicle({
  id,
  name,
  kind,
  mesh,
  bodyPivot,
  wheelMeshes = [],
  wheels = [],
  terrain,
  colliders = [],
  spawn = { x: 0, z: 0, yaw: 0 },
  maxSpeed = 16.0,
  reverseSpeed = 5.5,
  accelForce = 12.5,
  brakeForce = 20.0,
  turnRate = 1.65,
  rollGain = 0.08,
  leanIntoTurn = false,
  rattleAmp = 0,
  collisionRadius = 1.25,
  exitOffset = 2.15,
  seatOffset = null,
  camBaseDistance = 7.4
}) {
  const root = mesh;
  const wheelGround = new Float32Array(wheels.length);
  const startY = terrain.height(spawn.x, spawn.z);
  root.position.set(spawn.x, startY, spawn.z);
  root.rotation.y = spawn.yaw || 0;

  const state = {
    id,
    name,
    kind,
    occupied: false,
    speed: 0,
    vx: 0,
    vz: 0,
    steer: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    impactPitch: 0,
    impactYawRate: 0,
    impactShake: 0,
    impactStrength: 0,
    pedestrianHit: false,
    suspBounce: 0,
    suspVel: 0,
    surface: 'grass',
    grip: SURFACE_GRIP.grass,
    waterDepth: 0,
    slopePitch: 0,
    camBaseDistance,
    seatOffset,
    rattleClock: 0,
    doorTimer: 0,
    bumpCooldown: 0,
    wasOccupied: false
  };

  /**
   * Safe-door exit spherecast (§9.3): tests driver's side first, then passenger side,
   * rear, and front so exiting a vehicle NEVER puts the player inside a wall/building.
   */
  function findSafeExitPosition(out) {
    const yaw = root.rotation.y;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);

    const candidates = [
      [root.position.x + rx * exitOffset, root.position.z + rz * exitOffset],       // Driver door
      [root.position.x - rx * exitOffset, root.position.z - rz * exitOffset],       // Passenger door
      [root.position.x - fx * (exitOffset + 1.2), root.position.z - fz * (exitOffset + 1.2)], // Rear
      [root.position.x + fx * (exitOffset + 1.2), root.position.z + fz * (exitOffset + 1.2)]  // Front
    ];

    for (let i = 0; i < candidates.length; i++) {
      const [cx, cz] = candidates[i];
      if (!isPointInColliders(cx, cz, EXIT_CLEAR_RADIUS, colliders)) {
        out.set(cx, sampleWorldGroundY(terrain, cx, cz), cz);
        return { safe: true, sideIndex: i };
      }
    }
    // Fallback: step straight up onto vehicle roof clearing if completely boxed in
    out.set(root.position.x, root.position.y + 2.2, root.position.z);
    return { safe: false, sideIndex: -1 };
  }

  function update(dt, driverInput = null) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    if (state.occupied !== state.wasOccupied) {
      state.wasOccupied = state.occupied;
      state.doorTimer = 0.65;
    }
    if (state.doorTimer > 0) {
      state.doorTimer = Math.max(0, state.doorTimer - safeDt);
      const openAmt = Math.sin((state.doorTimer / 0.65) * Math.PI) * 0.72;
      const doors = bodyPivot?.userData?.articulated?.doors;
      if (doors?.DOOR_FL) doors.DOOR_FL.rotation.y = -openAmt;
      const slider = doors?.DOOR_RR;
      if (slider && kind === 'danfo') {
        slider.position.x = slider.userData.closedX + openAmt * 0.13;
        slider.position.z = slider.userData.closedZ - openAmt * 0.85;
      }
    }
    if (!state.occupied && state.doorTimer <= 0 && Math.abs(state.speed) < 0.01 && Math.abs(state.suspVel) < 0.01 && Math.abs(state.vx) < 0.01 && Math.abs(state.vz) < 0.01 && state.impactShake < 0.005) {
      return;
    }
    state.rattleClock += safeDt;
    state.impactStrength = 0;
    state.pedestrianHit = false;
    state.impactPitch = expSpring(state.impactPitch, 0, 10, safeDt);
    state.impactShake = expSpring(state.impactShake, 0, 10, safeDt);
    state.impactYawRate = expSpring(state.impactYawRate, 0, 7, safeDt);
    root.rotation.y += state.impactYawRate * safeDt;

    const throttle = state.occupied && driverInput ? (driverInput.forward || 0) : 0;
    const steerIn = state.occupied && driverInput ? -(driverInput.right || 0) : 0;
    const braking = state.occupied && driverInput ? Boolean(driverInput.jump) : false;

    state.steer = expSpring(state.steer, steerIn, 9.0, safeDt);

    // Surface grip lookup (§9.1)
    state.surface = sampleSurface(terrain, root.position.x, root.position.z);
    state.grip = SURFACE_GRIP[state.surface] || SURFACE_GRIP.grass;
    const px = root.position.x, pz = root.position.z;
    const waterSurface = terrain.waterSurfaceAt?.(px, pz) ?? -Infinity;
    state.waterDepth = Number.isFinite(waterSurface) ? Math.max(0, waterSurface - terrain.height(px, pz)) : 0;
    const flooding = clamp((state.waterDepth - 0.12) / 0.85, 0, 1);
    if (flooding > 0) {
      state.surface = 'shallows';
      state.grip *= 1 - 0.63 * flooding;
    }

    const yaw = root.rotation.y;
    _fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    _right.set(Math.cos(yaw), 0, -Math.sin(yaw));

    // Decompose current world velocity into forward & lateral components
    let fwdVel = state.vx * _fwd.x + state.vz * _fwd.z;
    let latVel = state.vx * _right.x + state.vz * _right.z;

    const prevFwdVel = fwdVel;
    if (flooding > 0) {
      fwdVel *= Math.exp(-4.8 * flooding * safeDt);
      latVel *= Math.exp(-5.4 * flooding * safeDt);
    }

    // Sleeping policemen (§Roadmap 45): scrub speed, kick the suspension, jolt the body.
    state.bumpCooldown = Math.max(0, state.bumpCooldown - safeDt);
    const bump = terrain.speedBumpAt?.(px, pz);
    if (bump && state.bumpCooldown <= 0) {
      const crossSpeed = Math.abs(fwdVel);
      if (crossSpeed > 0.8) {
        const scrub = speedBumpScrub(crossSpeed);
        fwdVel *= 1 - scrub;
        if (state.occupied) {
          state.suspVel += Math.min(0.6, 0.05 + crossSpeed * 0.05);
          state.impactPitch = clamp(state.impactPitch + (fwdVel >= 0 ? 1 : -1) * Math.min(0.07, crossSpeed * 0.006), -0.16, 0.16);
          state.impactShake = Math.max(state.impactShake, Math.min(0.5, crossSpeed * 0.05));
        }
        state.bumpCooldown = 0.5;
      } else {
        state.bumpCooldown = 0.2;
      }
    }

    if (braking) {
      fwdVel = expSpring(fwdVel, 0, 8.5, safeDt);
    } else if (throttle > 0.05) {
      const waterSpeed = maxSpeed * (1 - 0.83 * flooding);
      fwdVel = Math.min(waterSpeed, fwdVel + accelForce * throttle * state.grip * safeDt);
    } else if (throttle < -0.05) {
      if (fwdVel > 0.4) {
        fwdVel = Math.max(0, fwdVel - brakeForce * (-throttle) * safeDt);
      } else {
        fwdVel = Math.max(-reverseSpeed, fwdVel + accelForce * 0.65 * throttle * safeDt);
      }
    } else {
      // Natural rolling drag
      fwdVel = expSpring(fwdVel, 0, state.occupied ? 1.8 : 4.5, safeDt);
      if (Math.abs(fwdVel) < 0.03) fwdVel = 0;
    }

    // Kill lateral slip proportionally to surface grip (§9.1)
    latVel = expSpring(latVel, 0, 12.0 * state.grip, safeDt);

    // Steering turns heading proportional to forward speed
    const speedFactor = clamp(Math.abs(fwdVel) / 3.8, 0, 1);
    if (speedFactor > 0.02) {
      const dirSign = fwdVel >= 0 ? 1 : -1;
      root.rotation.y += state.steer * dirSign * turnRate * speedFactor * safeDt;
    }

    const newYaw = root.rotation.y;
    _fwd.set(Math.sin(newYaw), 0, Math.cos(newYaw));
    _right.set(Math.cos(newYaw), 0, -Math.sin(newYaw));

    state.vx = _fwd.x * fwdVel + _right.x * latVel;
    state.vz = _fwd.z * fwdVel + _right.z * latVel;
    state.speed = fwdVel;

    // §9c: Oriented Bounding Box (OBB) collision vs buildings, nearest 3 vehicles, player & animals.
    // Normal impulse preserves glancing motion and transfers momentum to the other vehicle.
    const nextX = root.position.x + state.vx * safeDt;
    const nextZ = root.position.z + state.vz * safeDt;
    resolveVehicleSolid(api, nextX, nextZ, root.position.y, newYaw, colliders, _vehColOut, terrain);
    state.pedestrianHit = _vehColOut.pedestrianHit;
    root.position.x = _vehColOut.x;
    root.position.z = _vehColOut.z;
    if (_vehColOut.hitHard && _vehColOut.closing > 0) {
      const other = _vehColOut.otherVehicle;
      const ownMass = roadVehicleMass(api);
      const otherMass = roadVehicleMass(other);
      const impulse = normalImpactImpulse(_vehColOut.closing, ownMass, otherMass, 0.12);
      const nx = _vehColOut.normalX;
      const nz = _vehColOut.normalZ;
      const deltaSpeed = impulse / ownMass;
      state.vx += nx * deltaSpeed;
      state.vz += nz * deltaSpeed;
      fwdVel = state.vx * _fwd.x + state.vz * _fwd.z;
      state.speed = fwdVel;
      state.impactStrength = deltaSpeed;
      if (deltaSpeed > 1.2) {
        state.impactPitch = clamp(-(_fwd.x * nx + _fwd.z * nz) * deltaSpeed * 0.013, -0.16, 0.16);
        state.impactYawRate = clamp((nx * _fwd.z - nz * _fwd.x) * deltaSpeed * 0.12, -1.5, 1.5);
        state.impactShake = Math.min(1, deltaSpeed / 12);
        state.suspVel += Math.min(0.6, deltaSpeed * 0.044);
      }
      transferRoadImpulse(other, -nx * impulse / otherMass, -nz * impulse / otherMass);
    } else if (_vehColOut.hitActor) {
      fwdVel *= 0.85;
      state.vx = _fwd.x * fwdVel + _right.x * latVel;
      state.vz = _fwd.z * fwdVel + _right.z * latVel;
      state.speed = fwdVel;
    }

    // Raycast suspension across wheels (§9.1 & §9d: road-surface aware height)
    let sumY = 0;
    let frontY = 0, frontN = 0;
    let rearY = 0, rearN = 0;
    let leftY = 0, leftN = 0;
    let rightY = 0, rightN = 0;
    const cosY = Math.cos(newYaw);
    const sinY = Math.sin(newYaw);

    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      const wx = root.position.x + w.x * cosY + w.z * sinY;
      const wz = root.position.z - w.x * sinY + w.z * cosY;
      const hitY = sampleWorldGroundY(terrain, wx, wz);
      wheelGround[i] = hitY;
      sumY += hitY;
      if (w.z >= 0) { frontY += hitY; frontN++; } else { rearY += hitY; rearN++; }
      if (w.x < 0) { leftY += hitY; leftN++; } else if (w.x > 0) { rightY += hitY; rightN++; }
    }

    const targetGroundY = wheels.length ? sumY / wheels.length : sampleWorldGroundY(terrain, root.position.x, root.position.z);
    // Spring-damper vertical bounce + bridge expansion-joint road feel every ~18 m at speed
    const stiffnessK = 48.0;
    const dampingK = 9.5;
    const disp = targetGroundY - root.position.y;
    state.suspVel += (disp * stiffnessK - state.suspVel * dampingK) * safeDt;
    if (state.occupied && Math.abs(fwdVel) > 5.5 && terrain.realMode && terrain.isBridgeAt?.(root.position.x, root.position.z)) {
      const jointDist = Math.abs(root.position.x * 0.35 + root.position.z * 0.94);
      const prevJoint = Math.floor((jointDist - Math.abs(fwdVel) * safeDt) / 18);
      const curJoint = Math.floor(jointDist / 18);
      if (curJoint !== prevJoint) state.suspVel += 0.32 * Math.min(1.4, Math.abs(fwdVel) / 18);
    }
    root.position.y += state.suspVel * safeDt;
    if (root.position.y < targetGroundY - 0.18) {
      root.position.y = targetGroundY - 0.18;
      state.suspVel = Math.max(0, state.suspVel);
    }

    // Terrain slope pitch & roll from wheel contact plane
    const slopePitch = frontN && rearN ? clamp(Math.atan2((rearY / rearN) - (frontY / frontN), 2.6), -0.45, 0.45) : 0;
    const slopeRoll = leftN && rightN ? clamp(Math.atan2((leftY / leftN) - (rightY / rightN), 1.5), -0.35, 0.35) : 0;
    state.slopePitch = expSpring(state.slopePitch, slopePitch, 10.0, safeDt);

    const fwdAccel = (fwdVel - prevFwdVel) / safeDt;
    const accelPitch = clamp(-fwdAccel * 0.008, -0.08, 0.08);
    // Keke leans into turns; Danfo rolls outward like a tall bouncy bus (§9.2)
    const turnSign = leanIntoTurn ? -1 : 1;
    const turnRoll = clamp(state.steer * (fwdVel / maxSpeed) * rollGain * turnSign, -0.18, 0.18);

    state.bodyPitch = expSpring(state.bodyPitch, state.slopePitch + accelPitch + state.impactPitch, 9.0, safeDt);
    state.bodyRoll = expSpring(state.bodyRoll, slopeRoll + turnRoll, 9.0, safeDt);

    if (bodyPivot) {
      const rattle = rattleAmp > 0 && state.occupied ? Math.sin(state.rattleClock * 42) * rattleAmp : 0;
      bodyPivot.rotation.x = state.bodyPitch + rattle;
      bodyPivot.rotation.z = state.bodyRoll + rattle * 0.7;
    }

    // Spin & steer 3D wheel hubs
    for (let i = 0; i < wheelMeshes.length; i++) {
      const wm = wheelMeshes[i];
      const spec = wheels[i];
      if (!wm || !spec) continue;
      const travel = spec.restLength * 0.7;
      wm.position.y = spec.y + clamp(wheelGround[i] - root.position.y, -travel, travel);
      const axle = wm.userData.axle || wm;
      axle.rotation.x += (fwdVel * safeDt) / (spec.radius || 0.32);
      if (spec.steer) {
        wm.rotation.y = state.steer * 0.42;
      }
    }
  }

  const api = {
    id,
    name,
    kind,
    root,
    state,
    findSafeExitPosition,
    update,
    dispose() {
      root.parent?.remove(root);
    }
  };
  return api;
}
