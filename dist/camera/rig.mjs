// Third-person camera rig with spherecast collision and all five feel feedbacks (GAME-DESIGN §7.1):
//   - pivot = player + (0, 1.42, 0), distance 6.2 m, height offset 1.15 m
//   - pitch range -0.95 .. +0.62 rad
//   - springs: pos 1 - exp(-9.0 * dt), look 1 - exp(-14.0 * dt)
//   - spherecast collision radius 0.34 m against terrain & obstacles, widen on release at 3 m/s
//   - 5 feedbacks: speed FOV (60° → 66°, spring 6/s), turn sway (-turnRate * 0.09),
//     landing dip (0.06 m), idle drift (0.012 m at 0.15 Hz), shoulder offset (0.55, 0, 0).

import * as THREE from 'three';
import { SPRINT_SPEED } from '../char/locomotion.mjs';

export const PIVOT_OFFSET_Y = 1.42;
export const BASE_DISTANCE = 6.2;
export const HEIGHT_OFFSET = 1.15;
export const PITCH_MIN = -0.95;
export const PITCH_MAX = 0.62;
export const POS_SPRING_K = 9.0;
export const LOOK_SPRING_K = 14.0;
export const FOV_BASE = 60;
export const FOV_SPRINT = 66;
export const FOV_SPRING_K = 6.0;
export const SPHERE_RADIUS = 0.34;
export const WIDEN_SPEED = 3.0;

const _pivot = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _probe = new THREE.Vector3();
const _rightVec = new THREE.Vector3();

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

export function createCameraRig({ camera, terrain, colliders = [] }) {
  camera.fov = FOV_BASE;
  camera.updateProjectionMatrix();

  const state = {
    yaw: 0.45,
    pitch: 0.16,
    currentDistance: BASE_DISTANCE,
    turnSway: 0,
    landingDip: 0,
    idleTime: 0,
    aiming: false,
    currentPos: new THREE.Vector3(),
    currentLook: new THREE.Vector3(),
    minClearanceObserved: Infinity
  };

  /** Spherecast of radius 0.34 m from pivot to desired camera position against terrain + boxes. */
  function spherecastDistance(pivot, desired, maxDist) {
    const steps = 18;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      _probe.lerpVectors(pivot, desired, t);
      const groundH = terrain.height(_probe.x, _probe.z) + SPHERE_RADIUS;
      if (_probe.y < groundH) {
        // Pull distance in so the sphere stays above groundH
        return Math.max(1.1, maxDist * ((i - 1) / steps));
      }
      for (let c = 0; c < colliders.length; c++) {
        const box = colliders[c];
        if (
          _probe.x > box.minX - SPHERE_RADIUS &&
          _probe.x < box.maxX + SPHERE_RADIUS &&
          _probe.z > box.minZ - SPHERE_RADIUS &&
          _probe.z < box.maxZ + SPHERE_RADIUS &&
          _probe.y < box.maxY + SPHERE_RADIUS
        ) {
          return Math.max(1.1, maxDist * ((i - 1) / steps));
        }
      }
    }
    return maxDist;
  }

  function computeRigTargets(playerPos, locoState) {
    const shoulderX = state.aiming ? 0.55 : 0;
    const sway = clamp(-(locoState?.turnRate || 0) * 0.09, -0.28, 0.28);
    const dip = locoState?.landDip || 0;

    // Idle drift: 0.012 m noise at 0.15 Hz when standing still (§7.1)
    const isIdle = (locoState?.actualSpeed || 0) < 0.08;
    const phase = state.idleTime * Math.PI * 2 * 0.15;
    const driftX = isIdle ? Math.sin(phase) * 0.012 : 0;
    const driftY = isIdle ? Math.cos(phase * 1.3) * 0.012 : 0;

    _rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    _pivot.set(
      playerPos.x + _rightVec.x * (shoulderX + sway) + driftX,
      playerPos.y + PIVOT_OFFSET_Y - dip + driftY,
      playerPos.z + _rightVec.z * (shoulderX + sway)
    );

    const cosP = Math.cos(state.pitch);
    _desiredPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * BASE_DISTANCE,
      _pivot.y + HEIGHT_OFFSET * 0.45 + Math.sin(state.pitch) * BASE_DISTANCE,
      _pivot.z + Math.cos(state.yaw) * cosP * BASE_DISTANCE
    );
  }

  function snapImmediate(playerPos, locoState) {
    computeRigTargets(playerPos, locoState);
    const hitDist = spherecastDistance(_pivot, _desiredPos, BASE_DISTANCE);
    state.currentDistance = hitDist;
    const ratio = hitDist / BASE_DISTANCE;
    _desiredPos.lerpVectors(_pivot, _desiredPos, ratio);
    const floorY = terrain.height(_desiredPos.x, _desiredPos.z) + SPHERE_RADIUS + 0.05;
    if (_desiredPos.y < floorY) _desiredPos.y = floorY;

    state.currentPos.copy(_desiredPos);
    state.currentLook.copy(_pivot);
    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
  }

  function update(dt, playerPos, locoState, lookDelta = { x: 0, y: 0 }) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    state.idleTime += safeDt;

    state.yaw -= (lookDelta.x || 0) * 0.0045;
    state.pitch = clamp(state.pitch + (lookDelta.y || 0) * 0.0035, PITCH_MIN, PITCH_MAX);

    // 1. Speed FOV feedback: 60° at rest → 66° at sprint, spring 6/s (§7.1)
    const spd = locoState?.actualSpeed || 0;
    const spdFrac = clamp(spd / SPRINT_SPEED, 0, 1);
    const wantFov = FOV_BASE + (FOV_SPRINT - FOV_BASE) * spdFrac;
    camera.fov = expSpring(camera.fov, wantFov, FOV_SPRING_K, safeDt);
    camera.updateProjectionMatrix();

    computeRigTargets(playerPos, locoState);

    // Spherecast pull-in on hit, widen on release at 3 m/s (§7.1)
    const clearDist = spherecastDistance(_pivot, _desiredPos, BASE_DISTANCE);
    if (clearDist < state.currentDistance) {
      state.currentDistance = clearDist;
    } else {
      state.currentDistance = Math.min(clearDist, state.currentDistance + WIDEN_SPEED * safeDt);
    }

    const ratio = state.currentDistance / BASE_DISTANCE;
    _desiredPos.lerpVectors(_pivot, _desiredPos, ratio);
    const minGroundY = terrain.height(_desiredPos.x, _desiredPos.z) + SPHERE_RADIUS + 0.04;
    if (_desiredPos.y < minGroundY) _desiredPos.y = minGroundY;

    // Frame-rate independent springs (§7.1): pos 1 - exp(-9.0 * dt), look 1 - exp(-14.0 * dt)
    const posAlpha = 1 - Math.exp(-POS_SPRING_K * safeDt);
    const lookAlpha = 1 - Math.exp(-LOOK_SPRING_K * safeDt);
    state.currentPos.lerp(_desiredPos, posAlpha);
    state.currentLook.lerp(_pivot, lookAlpha);

    // Hard sphere floor guard after lerp so camera never clips inside a steep hill
    const postGroundY = terrain.height(state.currentPos.x, state.currentPos.z) + SPHERE_RADIUS;
    if (state.currentPos.y < postGroundY) state.currentPos.y = postGroundY;

    const clearance = state.currentPos.y - terrain.height(state.currentPos.x, state.currentPos.z);
    if (clearance < state.minClearanceObserved) state.minClearanceObserved = clearance;

    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
  }

  return {
    state,
    snapImmediate,
    update,
    dispose() {}
  };
}
