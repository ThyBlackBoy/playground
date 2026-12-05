// Single-camera rig for ground, vehicle, aerial and photo modes.

import * as THREE from 'three';
import { SPRINT_SPEED } from '../char/locomotion.mjs';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';

export const PIVOT_OFFSET_Y = 1.42;
export const FP_EYE_OFFSET_Y = 1.64;
export const BASE_DISTANCE = 6.2;
export const HEIGHT_OFFSET = 1.15;
export const PITCH_MIN = -0.95;
export const PITCH_MAX = 0.62;
export const POS_SPRING_K = 9.0;
export const LOOK_SPRING_K = 14.0;
export const FOV_BASE = 60;
export const FOV_SPRINT = 66;
export const FOV_FP = 72;
export const FOV_SPRING_K = 6.0;
export const SPHERE_RADIUS = 0.34;
export const WIDEN_SPEED = 3.0;
export const BLEND_DURATION = 0.35;
// Orbital → Sky-Drop hand-off: start high above the drop point and let the aerial
// springs swoop the camera down into the chase pose instead of hard-cutting.
export const ORBITAL_INTRO_DURATION = 1.2;
/** Camera altitude (m, absolute) the dive-in starts from — up in the cloud deck, not a short hop. */
export const ORBITAL_ALTITUDE = 1200;
/** Cap on the derived start distance so a very high spawn cannot push the camera past the far plane. */
export const ORBITAL_MAX_DISTANCE = 1600;
/** Floor, so a spawn already near cloud altitude still starts the dive with a real swoop. */
export const ORBITAL_BASE_DISTANCE = 180;
export const ORBITAL_PITCH = 1.02;
export const ORBITAL_YAW_SWEEP = 2.1;
export const ORBITAL_FOV = 58;

const _pivot = new THREE.Vector3();
const _tpDesiredPos = new THREE.Vector3();
const _fpEyePos = new THREE.Vector3();
const _fpLookPos = new THREE.Vector3();
const _probe = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _blendPos = new THREE.Vector3();
const _blendLook = new THREE.Vector3();
const _lookAhead = new THREE.Vector3();

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

/** Builds the lightweight first-person arms & legs rig parented to the camera (§7.2). */
function createFirstPersonLimbs(camera) {
  const group = new THREE.Group();
  group.visible = false;

  const skinMat = new THREE.MeshToonMaterial({
    color: 0x84502f,
    transparent: true,
    opacity: 0,
    depthTest: false
  });
  const sleeveMat = new THREE.MeshToonMaterial({
    color: 0xe8b93a,
    transparent: true,
    opacity: 0,
    depthTest: false
  });
  const trouserMat = createToonRimMaterial('fpTrouser', {
    color: 0x3d4f60,
    rimAlpha: 0.035
  });

  const forearmGeo = new THREE.CapsuleGeometry(0.042, 0.24, 5, 8);
  const handGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.45, 5, 8);

  const leftArm = new THREE.Group();
  const lSleeve = new THREE.Mesh(forearmGeo, sleeveMat);
  lSleeve.position.set(-0.24, -0.22, -0.34);
  lSleeve.rotation.set(0.85, 0.22, -0.18);
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(-0.21, -0.14, -0.46);
  leftArm.add(lSleeve, lHand);

  const rightArm = new THREE.Group();
  const rSleeve = new THREE.Mesh(forearmGeo, sleeveMat);
  rSleeve.position.set(0.24, -0.22, -0.34);
  rSleeve.rotation.set(0.85, -0.22, 0.18);
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0.21, -0.14, -0.46);
  rightArm.add(rSleeve, rHand);

  const leftLeg = new THREE.Mesh(legGeo, trouserMat);
  leftLeg.position.set(-0.12, -0.78, -0.14);
  leftLeg.rotation.x = 0.18;
  const rightLeg = new THREE.Mesh(legGeo, trouserMat);
  rightLeg.position.set(0.12, -0.78, -0.14);
  rightLeg.rotation.x = 0.18;

  group.add(leftArm, rightArm, leftLeg, rightLeg);
  camera.add(group);

  let walkPhase = 0;
  return {
    group,
    setOpacity(alpha) {
      group.visible = alpha > 0.02;
      skinMat.opacity = alpha;
      sleeveMat.opacity = alpha;
    },
    animateSwing(dt, speed) {
      if (!group.visible) return;
      walkPhase += dt * (2.5 + speed * 1.45);
      const amp = clamp(speed / 4.4, 0, 1) * 0.045;
      const s = Math.sin(walkPhase);
      leftArm.position.z = s * amp;
      leftArm.position.y = Math.abs(s) * amp * 0.45;
      rightArm.position.z = -s * amp;
      rightArm.position.y = Math.abs(s) * amp * 0.45;
      leftLeg.position.z = -0.14 - s * amp * 1.2;
      rightLeg.position.z = -0.14 + s * amp * 1.2;
    },
    dispose() {
      forearmGeo.dispose();
      handGeo.dispose();
      legGeo.dispose();
      skinMat.dispose();
      sleeveMat.dispose();
      camera.remove(group);
    }
  };
}

export function createCameraRig({
 scene,
 camera,
 terrain,
 colliders = [],
 occluders = [],
 playerRoot = null
}) {
  camera.fov = FOV_BASE;
  camera.near = 0.1;
  camera.updateProjectionMatrix();
  if (scene && !camera.parent) scene.add(camera);

  const fpLimbs = createFirstPersonLimbs(camera);
  let mountedFirstPerson = false;

  const state = {
    mode: 'TP', // 'TP' | 'FP'
    fpBlend: 0, // 0 = pure TP, 1 = pure FP (blends over 0.35 s per §7.2)
    yaw: 0.45,
    pitch: 0.16,
    currentDistance: BASE_DISTANCE,
    turnSway: 0,
    landingDip: 0,
    flightAimPitch: 0,
    roll: 0,
    idleTime: 0,
    aiming: false,
    intro: 0, // 1 → 0 over ORBITAL_INTRO_DURATION, eases the aerial springs during the dive-in
    currentPos: new THREE.Vector3(),
    currentLook: new THREE.Vector3(),
    minClearanceObserved: Infinity
  };

  function setBodyShadowOnly(shadowOnly) {
    if (!playerRoot) return;
    playerRoot.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      // Keep shadow casting active in first person while hiding the body mesh from main camera
      if (shadowOnly) {
        if (!o.userData._origColorWrite) {
          o.userData._origColorWrite = true;
        }
        o.material.colorWrite = false;
        o.material.depthWrite = false;
      } else if (o.userData._origColorWrite) {
        o.material.colorWrite = true;
        o.material.depthWrite = true;
      }
    });
  }

  const _nearColliders = [];
  const _nearOccluders = [];

  function isProbeBlocked(px, py, pz, nc, no) {
    if (py < terrain.height(px, pz) + SPHERE_RADIUS) return true;
    for (let c = 0; c < nc; c++) {
      const box = _nearColliders[c];
      if (
        px > box.minX - SPHERE_RADIUS && px < box.maxX + SPHERE_RADIUS &&
        pz > box.minZ - SPHERE_RADIUS && pz < box.maxZ + SPHERE_RADIUS &&
        py < box.maxY + SPHERE_RADIUS
      ) return true;
    }
    for (let o = 0; o < no; o++) {
      const occ = _nearOccluders[o];
      if (
        px > occ.minX - SPHERE_RADIUS && px < occ.maxX + SPHERE_RADIUS &&
        pz > occ.minZ - SPHERE_RADIUS && pz < occ.maxZ + SPHERE_RADIUS &&
        py > occ.minY - SPHERE_RADIUS && py < occ.maxY + SPHERE_RADIUS
      ) return true;
    }
    return false;
  }

  function spherecastDistance(pivot, desired, maxDist, ignorePos = null) {
    const pad = SPHERE_RADIUS + 0.05;
    const minX = (pivot.x < desired.x ? pivot.x : desired.x) - pad;
    const maxX = (pivot.x > desired.x ? pivot.x : desired.x) + pad;
    const minZ = (pivot.z < desired.z ? pivot.z : desired.z) - pad;
    const maxZ = (pivot.z > desired.z ? pivot.z : desired.z) + pad;

    let nc = 0;
    for (let c = 0; c < colliders.length; c++) {
      const box = colliders[c];
      if (box.maxX < minX || box.minX > maxX || box.maxZ < minZ || box.minZ > maxZ) continue;
      if (ignorePos) {
        const bx = (box.minX + box.maxX) * 0.5;
        const bz = (box.minZ + box.maxZ) * 0.5;
        if (Math.abs(bx - ignorePos.x) < 2.2 && Math.abs(bz - ignorePos.z) < 2.2) continue;
      }
      _nearColliders[nc++] = box;
    }
    let no = 0;
    for (let o = 0; o < occluders.length; o++) {
      const occ = occluders[o];
      if (occ.maxX < minX || occ.minX > maxX || occ.maxZ < minZ || occ.minZ > maxZ) continue;
      _nearOccluders[no++] = occ;
    }

    const steps = 18;
    for (let i = 1; i <= steps; i++) {
      const tHit = i / steps;
      _probe.lerpVectors(pivot, desired, tHit);
      if (isProbeBlocked(_probe.x, _probe.y, _probe.z, nc, no)) {
        // Bisect [tLo, tHi] 5x (~1 cm precision) to eliminate 34 cm step-quantization camera chatter
        let lo = (i - 1) / steps;
        let hi = tHit;
        for (let b = 0; b < 5; b++) {
          const mid = (lo + hi) * 0.5;
          _probe.lerpVectors(pivot, desired, mid);
          if (isProbeBlocked(_probe.x, _probe.y, _probe.z, nc, no)) hi = mid;
          else lo = mid;
        }
        return Math.max(1.1, maxDist * lo);
      }
    }
    return maxDist;
  }

  function computeTpTargets(playerPos) {
    const shoulderX = state.aiming ? 0.55 : 0;
    const sway = state.turnSway;
    const dip = state.landingDip;

    _rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    _pivot.set(
      playerPos.x + _rightVec.x * (shoulderX + sway),
      playerPos.y + PIVOT_OFFSET_Y - dip,
      playerPos.z + _rightVec.z * (shoulderX + sway)
    );

    const cosP = Math.cos(state.pitch);
    _tpDesiredPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * BASE_DISTANCE,
      _pivot.y + HEIGHT_OFFSET * 0.45 + Math.sin(state.pitch) * BASE_DISTANCE,
      _pivot.z + Math.cos(state.yaw) * cosP * BASE_DISTANCE
    );
  }

  function computeFpTargets(playerPos) {
    const dip = state.landingDip;
    _fpEyePos.set(playerPos.x, playerPos.y + FP_EYE_OFFSET_Y - dip, playerPos.z);
    const cosP = Math.cos(state.pitch);
    // In first person, look along (-sin(yaw), -sin(pitch), -cos(yaw)) matching W movement direction
    _fpLookPos.set(
      _fpEyePos.x - Math.sin(state.yaw) * cosP * 8.0,
      _fpEyePos.y - Math.sin(state.pitch) * 8.0,
      _fpEyePos.z - Math.cos(state.yaw) * cosP * 8.0
    );
  }

  function setMode(nextMode, instant = false) {
    state.mode = nextMode === 'FP' ? 'FP' : 'TP';
    if (instant) {
      state.fpBlend = state.mode === 'FP' ? 1 : 0;
      setBodyShadowOnly(state.fpBlend > 0.72);
      fpLimbs.setOpacity(state.fpBlend);
    }
  }

  function toggleMode() {
    setMode(state.mode === 'TP' ? 'FP' : 'TP', false);
    return state.mode;
  }

  function snapImmediate(playerPos, locoState) {
    mountedFirstPerson = false;
    state.turnSway = 0;
    state.landingDip = locoState?.landDip || 0;
    state.flightAimPitch = 0;
    state.roll = 0;
    state.intro = 0;
    computeTpTargets(playerPos);
    const hitDist = spherecastDistance(_pivot, _tpDesiredPos, BASE_DISTANCE);
    state.currentDistance = hitDist;
    const ratio = hitDist / BASE_DISTANCE;
    _tpDesiredPos.lerpVectors(_pivot, _tpDesiredPos, ratio);
    const floorY = terrain.height(_tpDesiredPos.x, _tpDesiredPos.z) + SPHERE_RADIUS + 0.05;
    if (_tpDesiredPos.y < floorY) _tpDesiredPos.y = floorY;

    state.currentPos.copy(_tpDesiredPos);
    state.currentLook.copy(_pivot);

    computeFpTargets(playerPos);
    const b = state.fpBlend;
    _blendPos.lerpVectors(state.currentPos, _fpEyePos, b);
    _blendLook.lerpVectors(state.currentLook, _fpLookPos, b);
    camera.position.copy(_blendPos);
    camera.lookAt(_blendLook);
    camera.fov = FOV_BASE + (FOV_FP - FOV_BASE) * b;
    camera.near = 0.1 - 0.05 * b;
    camera.updateProjectionMatrix();
    setBodyShadowOnly(b > 0.72);
    fpLimbs.setOpacity(b);
  }

  function update(dt, playerPos, locoState, lookDelta = { x: 0, y: 0 }) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    state.idleTime += safeDt;

    state.yaw -= (lookDelta.x || 0) * 0.0045;
    state.pitch = clamp(state.pitch + (lookDelta.y || 0) * 0.0035, PITCH_MIN, PITCH_MAX);

    // Linear 0.35 s TP↔FP blend (§7.2)
    const targetBlend = state.mode === 'FP' ? 1 : 0;
    if (state.fpBlend !== targetBlend) {
      const step = safeDt / BLEND_DURATION;
      if (state.fpBlend < targetBlend) state.fpBlend = Math.min(1, state.fpBlend + step);
      else state.fpBlend = Math.max(0, state.fpBlend - step);
    }
    const b = state.fpBlend;

    // In first person, yaw is applied to the character root so the body turns with the view (§7.2)
    if (b > 0.5 && playerRoot) {
      playerRoot.rotation.y = state.yaw + Math.PI;
    }

    const spd = locoState?.actualSpeed || 0;
    const spdFrac = clamp(spd / SPRINT_SPEED, 0, 1);
    const tpWantFov = FOV_BASE + (FOV_SPRINT - FOV_BASE) * spdFrac;
    const tpFov = expSpring(camera.fov, tpWantFov, FOV_SPRING_K, safeDt);
    camera.fov = tpFov * (1 - b) + FOV_FP * b;
    camera.near = 0.1 * (1 - b) + 0.05 * b;
    camera.updateProjectionMatrix();

    const wantTurnSway = clamp(-(locoState?.turnRate || 0) * 0.035, -0.09, 0.09);
    state.turnSway = expSpring(state.turnSway, wantTurnSway, 7.5, safeDt);
    state.landingDip = expSpring(state.landingDip, locoState?.landDip || 0, 13, safeDt);
    computeTpTargets(playerPos);
    const clearDist = spherecastDistance(_pivot, _tpDesiredPos, BASE_DISTANCE);
    const distSpringK = clearDist < state.currentDistance ? 28.0 : 5.5;
    state.currentDistance = expSpring(state.currentDistance, clearDist, distSpringK, safeDt);
    const ratio = state.currentDistance / BASE_DISTANCE;
    _tpDesiredPos.lerpVectors(_pivot, _tpDesiredPos, ratio);
    const minGroundY = terrain.height(_tpDesiredPos.x, _tpDesiredPos.z) + SPHERE_RADIUS + 0.06;
    if (_tpDesiredPos.y < minGroundY) _tpDesiredPos.y = minGroundY;

    const posAlpha = 1 - Math.exp(-POS_SPRING_K * safeDt);
    const lookAlpha = 1 - Math.exp(-LOOK_SPRING_K * safeDt);
    state.currentPos.lerp(_tpDesiredPos, posAlpha);
    const velocity = locoState?.vel;
    _lookAhead.set(
      _pivot.x + clamp((velocity?.x || 0) * 0.09, -0.6, 0.6),
      _pivot.y,
      _pivot.z + clamp((velocity?.z || 0) * 0.09, -0.6, 0.6)
    );
    state.currentLook.lerp(_lookAhead, lookAlpha);

    const postGroundY = terrain.height(state.currentPos.x, state.currentPos.z) + SPHERE_RADIUS;
    if (state.currentPos.y < postGroundY) state.currentPos.y = postGroundY;

    const clearance = state.currentPos.y - terrain.height(state.currentPos.x, state.currentPos.z);
    if (clearance < state.minClearanceObserved) state.minClearanceObserved = clearance;

    computeFpTargets(playerPos);
    setBodyShadowOnly(b > 0.72);
    fpLimbs.setOpacity(b);
    fpLimbs.animateSwing(safeDt, spd);

    _blendPos.lerpVectors(state.currentPos, _fpEyePos, b);
    _blendLook.lerpVectors(state.currentLook, _fpLookPos, b);
    camera.position.copy(_blendPos);
    camera.lookAt(_blendLook);
  }

  /** Vehicle chase and cockpit camera (§7.3). */
  function updateVehicle(dt, vehicle, lookDelta = { x: 0, y: 0 }) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    const vPos = vehicle.root.position;
    const vState = vehicle.state;
    const spd = Math.abs(vState.speed);
    const cockpit = state.mode === 'FP';
    const impact = (vState.impactShake || 0) * Math.sin((vState.rattleClock || 0) * 46);
    state.roll = expSpring(state.roll, vState.bodyRoll * (cockpit ? 0.45 : 0.30) + impact * 0.035, 7.5, safeDt);

    if (cockpit) {
      mountedFirstPerson = true;
      setBodyShadowOnly(true);
      fpLimbs.setOpacity(0);
      const vYaw = vehicle.root.rotation.y;
      const fx = Math.sin(vYaw);
      const fz = Math.cos(vYaw);
      const seatY = vState.kind === 'heli' ? 1.85 : vState.kind === 'boat' ? 1.35 : 1.72;
      const fwdOff = vState.kind === 'heli' ? 0.85 : vState.kind === 'keke' ? 0.45 : 0.95;
      camera.fov = expSpring(camera.fov, clamp(72 + (spd / 22) * 10, 72, 84), FOV_SPRING_K, safeDt);
      camera.near = 0.08;
      camera.updateProjectionMatrix();
      camera.position.set(vPos.x + fx * fwdOff, vPos.y + seatY, vPos.z + fz * fwdOff);
      state.currentLook.set(
        camera.position.x + fx * 30,
        camera.position.y - Math.sin(vState.slopePitch || 0) * 14,
        camera.position.z + fz * 30
      );
      camera.lookAt(state.currentLook);
      camera.rotateZ(state.roll);
      return;
    }

    setBodyShadowOnly(false);
    fpLimbs.setOpacity(0);

    // Yaw lag behind vehicle heading (§7.3: 1 - exp(-4 * dt))
    const targetYaw = vehicle.root.rotation.y + Math.PI;
    let diff = targetYaw - state.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(lookDelta.x || 0) > 0.5) {
      state.yaw -= lookDelta.x * 0.0045;
    } else {
      state.yaw += diff * (1 - Math.exp(-4.0 * safeDt));
    }

    // Pitch follows terrain slope at 40%
    const targetPitch = clamp(0.18 + vState.slopePitch * 0.40, -0.25, 0.55);
    state.pitch = expSpring(state.pitch, targetPitch, 5.0, safeDt);

    // Distance by speed: base + speed * 0.35, clamped (§7.3)
    const wantDist = clamp(vState.camBaseDistance + spd * 0.35, vState.camBaseDistance, vState.camBaseDistance + 5.0);
    const wantFov = clamp(FOV_BASE + (spd / 16.5) * 9.0, FOV_BASE, 70);
    camera.fov = expSpring(camera.fov, wantFov, FOV_SPRING_K, safeDt);
    camera.near = 0.1;
    camera.updateProjectionMatrix();

    _pivot.set(vPos.x, vPos.y + 1.55 + impact * 0.07, vPos.z);
    const cosP = Math.cos(state.pitch);
    _tpDesiredPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * wantDist,
      _pivot.y + 1.15 + Math.sin(state.pitch) * wantDist,
      _pivot.z + Math.cos(state.yaw) * cosP * wantDist
    );

    const clearDist = spherecastDistance(_pivot, _tpDesiredPos, wantDist, vPos);
    const vehDistK = clearDist < state.currentDistance ? 28.0 : 5.5;
    state.currentDistance = expSpring(state.currentDistance, clearDist, vehDistK, safeDt);

    const ratio = state.currentDistance / wantDist;
    _tpDesiredPos.lerpVectors(_pivot, _tpDesiredPos, ratio);
    const floorY = terrain.height(_tpDesiredPos.x, _tpDesiredPos.z) + SPHERE_RADIUS + 0.15;
    if (_tpDesiredPos.y < floorY) _tpDesiredPos.y = floorY;

    const lead = clamp(vState.speed * 0.13, -1.3, 2.8);
    _lookAhead.set(
      _pivot.x + Math.sin(vehicle.root.rotation.y) * lead,
      _pivot.y,
      _pivot.z + Math.cos(vehicle.root.rotation.y) * lead
    );
    updateChasePose(safeDt, POS_SPRING_K, LOOK_SPRING_K);

    const postGroundY = terrain.height(state.currentPos.x, state.currentPos.z) + SPHERE_RADIUS;
    if (state.currentPos.y < postGroundY) state.currentPos.y = postGroundY;

    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
    camera.rotateZ(state.roll);
  }

  function updateChasePose(dt, posK, lookK) {
    // Re-anchor when leaving a cockpit or helmet after travelling.
    state.currentPos.lerp(_tpDesiredPos, mountedFirstPerson ? 1 : 1 - Math.exp(-posK * dt));
    state.currentLook.lerp(_lookAhead, mountedFirstPerson ? 1 : 1 - Math.exp(-lookK * dt));
    mountedFirstPerson = false;
  }

  /** Aerial chase and helmet camera. */
  function updateAerial(dt, playerPos, aerialState, lookDelta = { x: 0, y: 0 }, reveal = 0) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    setBodyShadowOnly(false);
    fpLimbs.setOpacity(0);

    // Orbital intro: 1 the instant the map hands off, 0 once the swoop lands.
    // Scaling every spring by it makes the camera *arrive* at the chase pose
    // instead of hard-cutting into it.
    if (state.intro > 0) state.intro = Math.max(0, state.intro - safeDt / ORBITAL_INTRO_DURATION);
    const introEase = state.intro * state.intro;
    const slow = 1 - introEase * 0.72;
    const mode = aerialState.mode;
    const helmet = state.mode === 'FP' && (mode === 'FLIGHT' || mode === 'WINGSUIT');
    state.flightAimPitch = mode === 'FLIGHT'
      ? clamp(state.flightAimPitch + (lookDelta.y || 0) * 0.0035, -0.55, 0.55)
      : 0;
    state.roll = expSpring(state.roll, aerialState.bank * (helmet ? 0.42 : 0.28), 6.2, safeDt);

    const targetYaw = aerialState.yaw + Math.PI;
    let diff = targetYaw - state.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (helmet) {
      aerialState.yaw -= (lookDelta.x || 0) * 0.0042;
      state.yaw = aerialState.yaw + Math.PI;
    } else if (Math.abs(lookDelta.x || 0) > 0.5) {
      state.yaw -= lookDelta.x * 0.0045;
    } else {
      // Hold the chosen orbit while hovering. Blend back behind the flight
      // direction as horizontal speed builds; looking never steers the body.
      const follow = mode === 'FLIGHT'
        ? clamp((Math.hypot(aerialState.vx, aerialState.vz) - 1) / 9, 0, 1)
        : 1;
      state.yaw += (diff * (1 - Math.exp(-4.5 * follow * slow * safeDt))) + reveal * 0.26 * safeDt;
    }

    if (helmet) {
      mountedFirstPerson = true;
      setBodyShadowOnly(true);
      fpLimbs.setOpacity(0);
      const fYaw = aerialState.yaw;
      const fx = Math.sin(fYaw);
      const fz = Math.cos(fYaw);
      const wantFov = aerialState.boosting ? 86 : 74 + clamp((aerialState.airspeed - 12) / 50, 0, 1) * 10;
      camera.fov = expSpring(camera.fov, wantFov, 7.0, safeDt);
      camera.near = 0.08;
      camera.updateProjectionMatrix();
      camera.position.set(playerPos.x + fx * 0.65, playerPos.y + 1.52, playerPos.z + fz * 0.65);
      state.currentLook.set(
        camera.position.x + fx * 40,
        camera.position.y + Math.sin(aerialState.pitch || 0) * 28,
        camera.position.z + fz * 40
      );
      camera.lookAt(state.currentLook);
      camera.rotateZ(state.roll);
      return;
    }

    const spdFrac = clamp((aerialState.airspeed - 12) / 48, 0, 1);
    const wantPitch = mode === 'FREEFALL'
      ? 0.56
      : mode === 'FLIGHT'
        ? clamp(0.14 + state.flightAimPitch - aerialState.pitch * 0.25, -0.55, 0.55)
        : mode === 'CHUTE' ? 0.18 : 0.16;
    // Side-front chase like Charlie's night clips: the camera sits ahead-side of the
    // hero and looks back at him against the skyline, not tail-chase behind him.
    const wantDist = mode === 'CHUTE'
      ? 9.6
      : mode === 'FLIGHT'
        ? (aerialState.boosting ? 6.4 : 5.6 + spdFrac * 1.0)
        : mode === 'FREEFALL' ? 7.8 + spdFrac * 1.4 : 6.8 + spdFrac * 2.4;
    const wantFov = mode === 'CHUTE'
      ? 64
      : mode === 'FLIGHT'
        ? (aerialState.boosting ? 79 : 63 + spdFrac * 11)
        : 66 + spdFrac * 12;

    state.pitch = expSpring(state.pitch, wantPitch + reveal * 0.19, 4.5 * slow, safeDt);
    state.currentDistance = expSpring(state.currentDistance, wantDist + reveal * 19, 5.0 * slow, safeDt);
    camera.fov = expSpring(camera.fov, wantFov + reveal * 11, 5.5 * slow, safeDt);
    camera.near = 0.1;
    camera.updateProjectionMatrix();

    const pivotY = mode === 'CHUTE' ? playerPos.y + 2.3 : playerPos.y + 1.0;
    _pivot.set(playerPos.x, pivotY, playerPos.z);

    const cosP = Math.cos(state.pitch);
    _tpDesiredPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * state.currentDistance,
      _pivot.y + Math.sin(state.pitch) * state.currentDistance + 0.85,
      _pivot.z + Math.cos(state.yaw) * cosP * state.currentDistance
    );

    const minGroundY = terrain.height(_tpDesiredPos.x, _tpDesiredPos.z) + SPHERE_RADIUS + 0.35;
    if (_tpDesiredPos.y < minGroundY) _tpDesiredPos.y = minGroundY;

    const posK = (mode === 'FLIGHT' ? 26.0 : 10.0) * slow;
    const lookK = (mode === 'FLIGHT' ? 30.0 : 14.0) * slow;
    const lead = mode === 'CHUTE' ? 0.035 : 0.055;
    _lookAhead.set(
      _pivot.x + clamp(aerialState.vx * lead, -2.4, 2.4),
      _pivot.y + clamp(aerialState.vy * lead * 0.5, -0.9, 0.7),
      _pivot.z + clamp(aerialState.vz * lead, -2.4, 2.4)
    );
    updateChasePose(safeDt, posK, lookK);

    const postGroundY = terrain.height(state.currentPos.x, state.currentPos.z) + SPHERE_RADIUS;
    if (state.currentPos.y < postGroundY) state.currentPos.y = postGroundY;

    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
    // The extra roll unwinds as intro decays, so the swoop settles level without synthetic shake.
    camera.rotateZ(state.roll + state.intro * 0.38);
  }

  /** Free-orbit Photo Mode camera around the frozen character (drag mouse to orbit, W/S to dolly). */
  function updatePhotoOrbit(dt, focusPos, lookDelta = { x: 0, y: 0 }, inputState = null) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    state.yaw -= (lookDelta.x || 0) * 0.005;
    state.pitch = clamp(state.pitch + (lookDelta.y || 0) * 0.004, -0.85, 0.85);
    const fwd = inputState?.forward || 0;
    state.currentDistance = clamp(state.currentDistance - fwd * safeDt * 12.0, 2.2, 28.0);
    _pivot.set(focusPos.x, focusPos.y + 1.2, focusPos.z);
    const cosP = Math.cos(state.pitch);
    camera.position.set(
      _pivot.x + Math.sin(state.yaw) * cosP * state.currentDistance,
      _pivot.y + Math.sin(state.pitch) * state.currentDistance,
      _pivot.z + Math.cos(state.yaw) * cosP * state.currentDistance
    );
    camera.lookAt(_pivot);
  }

  /** Drops the camera high on the orbital axis and hands the pose to updateAerial to swoop down from. */
  function snapOrbitalIntro(playerPos, aerialState) {
    mountedFirstPerson = false;
    setBodyShadowOnly(false);
    fpLimbs.setOpacity(0);
    state.yaw = aerialState.yaw + Math.PI + ORBITAL_YAW_SWEEP;
    state.pitch = ORBITAL_PITCH;
    state.currentDistance = Math.min(
      ORBITAL_MAX_DISTANCE,
      Math.max(ORBITAL_BASE_DISTANCE, (ORBITAL_ALTITUDE - (playerPos.y + 1.0)) / Math.sin(ORBITAL_PITCH))
    );
    state.intro = 1;
    state.flightAimPitch = 0;
    state.roll = 0;
    camera.fov = ORBITAL_FOV;
    camera.near = 0.1;
    camera.updateProjectionMatrix();

    _pivot.set(playerPos.x, playerPos.y + 1.0, playerPos.z);
    const cosP = Math.cos(state.pitch);
    state.currentPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * state.currentDistance,
      _pivot.y + Math.sin(state.pitch) * state.currentDistance + 0.85,
      _pivot.z + Math.cos(state.yaw) * cosP * state.currentDistance
    );
    state.currentLook.copy(_pivot);
    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
    camera.rotateZ(state.intro * 0.38);
  }

  /** Instantly snaps the aerial chase camera behind the player at Sky-Drop spawn (no ground-to-sky lerp lag). */
  function snapAerialImmediate(playerPos, aerialState) {
    mountedFirstPerson = false;
    setBodyShadowOnly(false);
    fpLimbs.setOpacity(0);
    const mode = aerialState.mode;
    state.intro = 0;
    state.flightAimPitch = 0;
    state.roll = aerialState.bank * 0.28;
    state.yaw = aerialState.yaw + Math.PI;
    state.pitch = mode === 'FREEFALL' ? 0.56 : mode === 'CHUTE' ? 0.22 : 0.20;
    state.currentDistance = mode === 'CHUTE' ? 9.6 : mode === 'FREEFALL' ? 8.2 : 7.6;
    camera.fov = mode === 'CHUTE' ? 64 : 72;
    camera.near = 0.1;
    camera.updateProjectionMatrix();

    const pivotY = mode === 'CHUTE' ? playerPos.y + 2.3 : playerPos.y + 1.0;
    _pivot.set(playerPos.x, pivotY, playerPos.z);
    const cosP = Math.cos(state.pitch);
    state.currentPos.set(
      _pivot.x + Math.sin(state.yaw) * cosP * state.currentDistance,
      _pivot.y + Math.sin(state.pitch) * state.currentDistance + 0.85,
      _pivot.z + Math.cos(state.yaw) * cosP * state.currentDistance
    );
    state.currentLook.copy(_pivot);
    camera.position.copy(state.currentPos);
    camera.lookAt(state.currentLook);
    camera.rotateZ(state.roll);
  }

  return {
    state,
    setMode,
    toggleMode,
    snapImmediate,
    snapAerialImmediate,
    snapOrbitalIntro,
    update,
    updateVehicle,
    updateAerial,
    updatePhotoOrbit,
    dispose() {
      fpLimbs.dispose();
    }
  };
}
