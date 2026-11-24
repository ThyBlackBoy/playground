// Sky-Drop aerial traversal system: FREEFALL → WINGSUIT → CHUTE → GROUNDED.
//
// Inspired by Great Big World's seamless map-to-sky-drop loop:
//   - Drop at ~340 m AGL over any clicked map coordinate
//   - FREEFALL: high-speed vertical dive (-26 to -52 m/s), spread-eagle pose
//   - WINGSUIT (Shift / Q): emerald & gold Nigerian wingsuit pops open, 28–42 m/s
//     forward swoop, ±41° banking turns, controllable glide pitch
//   - CHUTE (Space or auto-flare < 18 m AGL): 3D segmented canopy + lines, gentle
//     -4.8 m/s float down to a clean grounded touchdown with landing dip.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { createAerialEffects } from './aerial-effects.mjs';
import { createMidAirVehicles } from './air-vehicles.mjs';

export const SKY_DROP_ALTITUDE = 340;
export const AUTO_CHUTE_AGL = 18;
const WING_BANK_MAX = 0.72;
const WIND_STREAK_COUNT = 32;

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

const _dummy = new THREE.Object3D();

/** Builds the 3D wingsuit membrane (attaches to character root) reusing cached toon materials. */
function buildWingsuitMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const wingMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.5 });
  const trimMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.55 });

  // Swept delta wing panel spanning arms-to-hips + central leg wing
  const armWingGeo = new THREE.BufferGeometry();
  armWingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    // Left arm-to-hip web
    -0.16, 1.34, 0.02,  -1.08, 1.24, -0.06,  -0.22, 0.72, -0.04,
    -1.08, 1.24, -0.06, -0.82, 0.84, -0.08,  -0.22, 0.72, -0.04,
    // Right arm-to-hip web
    0.16, 1.34, 0.02,    0.22, 0.72, -0.04,   1.08, 1.24, -0.06,
    1.08, 1.24, -0.06,   0.22, 0.72, -0.04,   0.82, 0.84, -0.08,
    // Leg web
    -0.16, 0.74, -0.02,  0.16, 0.74, -0.02,  -0.24, 0.16, -0.04,
    0.16, 0.74, -0.02,   0.24, 0.16, -0.04,  -0.24, 0.16, -0.04
  ], 3));
  armWingGeo.computeVertexNormals();

  const doubleWingMat = wingMat.clone();
  doubleWingMat.side = THREE.DoubleSide;
  const webMesh = new THREE.Mesh(armWingGeo, doubleWingMat);
  webMesh.castShadow = true;

  // Gold leading-edge wing ribs & dorsal pack
  const packGeo = new THREE.BoxGeometry(0.32, 0.48, 0.16);
  const pack = new THREE.Mesh(packGeo, trimMat);
  pack.position.set(0, 1.18, -0.14);
  pack.castShadow = true;

  group.add(webMesh, pack);
  return {
    group,
    dispose() {
      armWingGeo.dispose();
      packGeo.dispose();
      doubleWingMat.dispose();
    }
  };
}

/** Builds a 3D segmented Nigerian parachute canopy + riser lines above the character. */
function buildParachuteMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.5 });
  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.55 });
  const terraMat = createToonRimMaterial('propGen', { color: 0xb8334f, rimAlpha: 0.55 });
  const lineMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.45 });

  // 5 arched ram-air canopy cells spanning 5.2 m across
  const cellGeo = new THREE.BoxGeometry(0.98, 0.24, 1.85);
  const mats = [greenMat, goldMat, terraMat, goldMat, greenMat];
  for (let i = 0; i < 5; i++) {
    const t = i - 2; // -2 .. +2
    const cell = new THREE.Mesh(cellGeo, mats[i]);
    const angle = t * 0.19;
    cell.position.set(Math.sin(angle) * 4.4, 3.65 + (Math.cos(angle) - 1) * 2.4, -0.15);
    cell.rotation.z = -angle;
    cell.castShadow = true;
    group.add(cell);
  }

  // 4 suspension riser lines connecting shoulders to outer/inner canopy
  const lineGeo = new THREE.CylinderGeometry(0.014, 0.014, 2.55, 5);
  const risers = [
    [-0.22, 1.35, -1.65, 3.35],
    [0.22, 1.35, 1.65, 3.35],
    [-0.18, 1.35, -0.55, 3.65],
    [0.18, 1.35, 0.55, 3.65]
  ];
  for (const [x0, y0, x1, y1] of risers) {
    const line = new THREE.Mesh(lineGeo, lineMat);
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    line.position.set(mx, my, -0.10);
    line.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
    group.add(line);
  }

  return {
    group,
    dispose() {
      cellGeo.dispose();
      lineGeo.dispose();
    }
  };
}

/** Builds the 3D Power-Boost Sonic Aura (golden shockwave ring + twin jet cones, 0 new materials). */
function buildPowerBoostMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.55 });
  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.5 });

  // Sonic shockwave ring around torso during Power Boost
  const ringGeo = new THREE.TorusGeometry(0.66, 0.042, 8, 20);
  const ring = new THREE.Mesh(ringGeo, goldMat);
  ring.position.set(0, 1.05, 0);
  ring.rotation.x = Math.PI * 0.5;

  // Twin golden/emerald jet boost plumes trailing behind feet
  const plumeGeo = new THREE.ConeGeometry(0.18, 1.45, 7);
  const leftPlume = new THREE.Mesh(plumeGeo, goldMat);
  leftPlume.position.set(-0.14, -0.45, -0.05);
  leftPlume.rotation.x = Math.PI;
  const rightPlume = new THREE.Mesh(plumeGeo, goldMat);
  rightPlume.position.set(0.14, -0.45, -0.05);
  rightPlume.rotation.x = Math.PI;

  const corePlume = new THREE.Mesh(plumeGeo, greenMat);
  corePlume.position.set(0, -0.25, -0.08);
  corePlume.scale.set(1.3, 1.15, 1.3);
  corePlume.rotation.x = Math.PI;

  // Flowing 4-segment Nigerian emerald-and-gold hero flight cape attached to shoulders
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 1.38, -0.14);
  const segGeo = new THREE.BoxGeometry(0.56, 0.36, 0.025);
  const trimGeo = new THREE.BoxGeometry(0.60, 0.06, 0.032);
  const capeSegs = [];
  const mainMeshes = [];
  const trimMeshes = [];
  let parentNode = capePivot;
  for (let i = 0; i < 4; i++) {
    const joint = new THREE.Group();
    joint.position.set(0, i === 0 ? 0 : -0.34, 0);
    const panel = new THREE.Mesh(segGeo, i === 3 ? goldMat : greenMat);
    panel.userData.isCape = true;
    panel.position.set(0, -0.17, 0);
    panel.scale.set(1 + i * 0.12, 1, 1);
    joint.add(panel);
    if (i === 3) trimMeshes.push(panel);
    else mainMeshes.push(panel);
    if (i === 0) {
      const collar = new THREE.Mesh(trimGeo, goldMat);
      collar.userData.isCape = true;
      collar.position.set(0, 0.0, 0.01);
      joint.add(collar);
      trimMeshes.push(collar);
    }
    parentNode.add(joint);
    capeSegs.push(joint);
    parentNode = joint;
  }

  let capeMainMat = null;
  let capeTrimMat = null;

  group.add(ring, leftPlume, rightPlume, corePlume, capePivot);
  return {
    group,
    ring,
    plumes: [leftPlume, rightPlume, corePlume],
    capeSegs,
    setCapeColors(mainHex, trimHex) {
      if (!capeMainMat) {
        capeMainMat = new THREE.MeshToonMaterial({ color: mainHex });
        capeTrimMat = new THREE.MeshToonMaterial({ color: trimHex });
        for (const m of mainMeshes) m.material = capeMainMat;
        for (const m of trimMeshes) m.material = capeTrimMat;
      } else {
        capeMainMat.color.setHex(mainHex);
        capeTrimMat.color.setHex(trimHex);
      }
    },
    dispose() {
      ringGeo.dispose();
      plumeGeo.dispose();
      segGeo.dispose();
      trimGeo.dispose();
      if (capeMainMat) capeMainMat.dispose();
      if (capeTrimMat) capeTrimMat.dispose();
    }
  };
}

/** Instanced high-speed airflow streaks around the player during Freefall & Wingsuit (1 draw call). */
function buildWindStreaks(scene) {
  const geo = new THREE.BoxGeometry(0.025, 0.025, 2.4);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff6df,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const inst = new THREE.InstancedMesh(geo, mat, WIND_STREAK_COUNT);
  inst.visible = false;
  inst.frustumCulled = false;
  scene.add(inst);

  // Deterministic cylindrical offset distribution
  const offsets = [];
  for (let i = 0; i < WIND_STREAK_COUNT; i++) {
    const a = (i / WIND_STREAK_COUNT) * Math.PI * 2 * 3.0;
    const r = 2.6 + ((i * 19) % 10) * 0.65;
    const z = ((i * 37) % 24) - 12;
    offsets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z });
  }

  let phase = 0;
  return {
    inst,
    update(dt, pos, vx, vy, vz, intensity) {
      if (intensity < 0.05) {
        inst.visible = false;
        return;
      }
      inst.visible = true;
      mat.opacity = 0.42 * intensity;
      const spd = Math.hypot(vx, vy, vz) || 1;
      phase = (phase + dt * spd * 1.35) % 24;
      const yaw = Math.atan2(vx, vz);
      const pitch = -Math.asin(clamp(vy / spd, -0.98, 0.98));

      for (let i = 0; i < WIND_STREAK_COUNT; i++) {
        const o = offsets[i];
        const zWrap = ((o.z - phase + 36) % 24) - 12;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const wx = pos.x + o.x * cosY + zWrap * sinY;
        const wz = pos.z - o.x * sinY + zWrap * cosY;
        const wy = pos.y + 1.2 + o.y - zWrap * Math.sin(pitch);
        _dummy.position.set(wx, wy, wz);
        _dummy.rotation.set(pitch, yaw, 0);
        _dummy.scale.set(1, 1, 0.7 + intensity * 0.8);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(inst);
    }
  };
}

export function createAerialController({ scene, loco, terrain }) {
  const wingsuit = buildWingsuitMesh();
  const parachute = buildParachuteMesh();
  const powerBoost = buildPowerBoostMesh();
  const airVehicles = createMidAirVehicles(loco.root);
  loco.root.add(wingsuit.group);
  loco.root.add(parachute.group);
  loco.root.add(powerBoost.group);

  const windStreaks = buildWindStreaks(scene);
  const effects = createAerialEffects(scene);

  const state = {
    active: false,
    mode: 'NONE', // 'NONE' | 'FREEFALL' | 'WINGSUIT' | 'CHUTE' | 'FLIGHT'
    boosting: false,
    yaw: 0,
    pitch: 0,
    bank: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    airspeed: 0,
    agl: 0,
    mistDepth: 0,
    chuteScale: 0,
    chuteSway: 0,
    diveMomentum: 0,
    turbulence: 0,
    gForce: 1.0,
    stalling: false,
    horizontalCovered: 0,
    maxBankObserved: 0,
    boostGear: 1,
    boostGearName: 'SONIC',
    airCraftId: 'hero',
    airCraftName: 'Hero Flight Suit'
  };

  /** Launches straight from the ground or mid-air into Charlie-style Power-Boost Flight (no map needed!). */
  function startFlight({ yaw = loco.root.rotation.y } = {}) {
    const pos = loco.root.position;
    const groundY = terrain.height(pos.x, pos.z);
    const onGround = pos.y <= groundY + 0.5;
    if (onGround) {
      pos.y = groundY + 1.8;
      loco.emitLandingBurst?.(pos.x, groundY, pos.z, 10);
    }
    loco.root.rotation.set(0, yaw, 0);
    loco.model.rotation.set(0, 0, 0);
    loco.model.position.set(0, 0, 0);

    state.active = true;
    state.mode = 'FLIGHT';
    state.boosting = false;
    state.yaw = yaw;
    state.pitch = 0.18;
    state.bank = 0;
    state.vx = Math.sin(yaw) * 14;
    state.vy = onGround ? 15.0 : Math.max(4.0, state.vy);
    state.vz = Math.cos(yaw) * 14;
    state.airspeed = Math.hypot(state.vx, state.vy, state.vz);
    // Opening state: clean 1G, no turbulence. update() springs these toward live
    // values from bank/airspeed/weather on the very next frame.
    state.gForce = 1.0;
    state.turbulence = 0;
    state.agl = Math.max(1.8, pos.y - groundY);

    loco.state.grounded = false;
    loco.state.mode = 'FLIGHT';
    wingsuit.group.visible = false;
    parachute.group.visible = false;
    powerBoost.group.visible = false;
    return true;
  }

  function startSkyDrop({ x, z, altitude = SKY_DROP_ALTITUDE, yaw = 0, gentle = false }) {
    const groundY = terrain.height(x, z);
    loco.root.position.set(x, groundY + altitude, z);
    loco.root.rotation.set(0, yaw, 0);
    loco.model.rotation.set(0, 0, 0);
    loco.model.position.set(0, 0, 0);

    state.active = true;
    state.mode = 'FREEFALL';
    state.yaw = yaw;
    state.pitch = -0.75;
    state.bank = 0;
    const fwdSpd = gentle ? 1.5 : 10;
    state.vx = Math.sin(yaw) * fwdSpd;
    state.vy = -12;
    state.vz = Math.cos(yaw) * fwdSpd;
    state.airspeed = Math.hypot(state.vx, state.vy, state.vz);
    // Opening state: clean 1G, no turbulence. update() springs these toward live
    // values from bank/airspeed/weather on the very next frame.
    state.gForce = 1.0;
    state.turbulence = 0;
    state.agl = altitude;
    state.chuteScale = 0;
    state.horizontalCovered = 0;
    state.maxBankObserved = 0;

    loco.state.grounded = false;
    loco.state.mode = 'FREEFALL';
    wingsuit.group.visible = false;
    parachute.group.visible = false;
  }

  function setAerialMode(nextMode) {
    if (!state.active) return false;
    if (nextMode !== 'FREEFALL' && nextMode !== 'WINGSUIT' && nextMode !== 'CHUTE' && nextMode !== 'FLIGHT') return false;
    state.mode = nextMode;
    loco.state.mode = nextMode;
    if (nextMode === 'CHUTE') {
      state.chuteScale = Math.max(state.chuteScale, 0.15);
    }
    return true;
  }

  function finishLanding(groundY) {
    loco.root.position.y = groundY;
    loco.model.rotation.set(0, 0, 0);
    loco.model.position.set(0, 0, 0);
    loco.root.rotation.set(0, state.yaw, 0);
    loco.state.grounded = true;
    loco.state.mode = 'GROUNDED';
    loco.state.vel.x = 0;
    loco.state.vel.y = 0;
    loco.state.vel.z = 0;
    loco.state.speed = 0;
    loco.state.actualSpeed = 0;
    loco.state.landDip = 0.06;
    loco.state.landTimer = 0.28;
    loco.state.actions.JumpLand?.reset().play();

    state.active = false;
    state.mode = 'NONE';
    state.boosting = false;
    state.bank = 0;
    state.pitch = 0;
    loco.model.visible = true;
    airVehicles.update(0, false, 0, 0, false);
    wingsuit.group.visible = false;
    parachute.group.visible = false;
    powerBoost.group.visible = false;
    windStreaks.inst.visible = false;
    loco.emitLandingBurst?.(loco.root.position.x, groundY, loco.root.position.z, 8);
  }

  let airClock = 0;

  function update(dt, inputState, cameraPitch = 0, windStrength = 0.24) {
    if (!state.active) return false;
    const safeDt = clamp(dt, 0.0005, 0.05);
    airClock += safeDt;
    const { forward = 0, right = 0, run = false, jump = false, descend = false } = inputState || {};

    const pos = loco.root.position;
    const prevX = pos.x;
    const prevZ = pos.z;

    if (state.mode === 'FLIGHT') {
      // Charlie-style Power-Boost Flight with dive-to-speed energy exchange & stall buffet
      const isMoving = Math.abs(forward) > 0.05 || Math.abs(right) > 0.05 || jump || descend;
      state.boosting = Boolean(run && (forward >= 0 || jump));
      const wantBank = clamp(-right * 0.76, -0.76, 0.76);
      state.bank = expSpring(state.bank, wantBank, 7.0, safeDt);
      state.yaw += (state.bank * 1.85 - right * 0.65) * safeDt;

      // Diving converts altitude into bonus swoop momentum; climbing bleeds it smoothly
      if (state.vy < -6) {
        state.diveMomentum = clamp(state.diveMomentum + Math.abs(state.vy) * 0.75 * safeDt, 0, 26);
      } else {
        state.diveMomentum = expSpring(state.diveMomentum, 0, state.vy > 6 ? 2.2 : 0.85, safeDt);
      }

      const gear = airVehicles.currentGear;
      state.boostGear = gear.id;
      state.boostGearName = gear.name;
      state.airCraftId = airVehicles.currentMode.id;
      state.airCraftName = airVehicles.currentMode.name;

      const maxFlightSpd = (state.boosting ? gear.boostSpd : gear.cruiseSpd) + state.diveMomentum;
      // Smooth non-linear analog curve: gentle stick push = slow precise glide, further push = faster cruise, hold Rockets = Supersonic Boost!
      const fwdMag = Math.abs(forward);
      const analogCurve = Math.pow(fwdMag, 1.35);
      const targetFwdSpd = forward > 0.05
        ? maxFlightSpd * analogCurve
        : forward < -0.05
          ? -14.0 * analogCurve
          : state.boosting ? gear.boostSpd * 0.85 : (airVehicles.isInAircraft ? gear.cruiseSpd * 0.45 : 0.0);

      // Vertical climb/dive from Space/Hold-Fly (climb), C/Ctrl (dive), or deliberate steep camera pitch;
      // deadzone around default chase camera tilt keeps level flight rock-steady during Supersonic Boost!
      const climbLimit = state.boosting ? gear.climbSpd : Math.min(24.0, gear.climbSpd * 0.65);
      let targetVy = state.boosting ? 0 : Math.sin(airClock * 2.6) * 0.35;
      if (jump) targetVy = climbLimit;
      else if (descend) targetVy = -climbLimit;
      else if (Math.abs(targetFwdSpd) > 2.0 && Math.abs(cameraPitch) > 0.20) {
        const effPitch = cameraPitch > 0 ? cameraPitch - 0.20 : cameraPitch + 0.20;
        targetVy = clamp(-effPitch * Math.abs(targetFwdSpd) * 0.45, -climbLimit, climbLimit);
      }

      // Aerodynamic stall buffet when climbing steeply without boost at low airspeed
      state.stalling = !state.boosting && jump && state.airspeed < 18 && state.agl > 15;
      if (state.stalling) targetVy *= 0.65;

      const wantPitch = clamp(targetVy / Math.max(18.0, Math.abs(targetFwdSpd) + 8.0), -0.75, 0.75);
      state.pitch = expSpring(state.pitch, wantPitch, 6.5, safeDt);

      const accelK = state.boosting ? 6.0 : isMoving ? 4.8 : 5.5;
      state.vx = expSpring(state.vx, Math.sin(state.yaw) * targetFwdSpd, accelK, safeDt);
      state.vz = expSpring(state.vz, Math.cos(state.yaw) * targetFwdSpd, accelK, safeDt);
      state.vy = expSpring(state.vy, targetVy, 6.0, safeDt);
    } else if (state.mode === 'FREEFALL') {
      state.boosting = false;
      state.stalling = false;
      state.diveMomentum = expSpring(state.diveMomentum, 0, 2.0, safeDt);
      const turnRate = -right * 1.45;
      state.yaw += turnRate * safeDt;
      const wantBank = clamp(-right * 0.42, -0.45, 0.45);
      state.bank = expSpring(state.bank, wantBank, 6.0, safeDt);
      const wantPitch = clamp(-0.95 - forward * 0.32, -1.35, -0.45);
      state.pitch = expSpring(state.pitch, wantPitch, 5.0, safeDt);

      const fwdSpd = 12 + Math.max(0, forward) * 14;
      const targetVy = forward > 0.1 ? -50 : forward < -0.1 ? -26 : -36;
      state.vx = expSpring(state.vx, Math.sin(state.yaw) * fwdSpd, 2.8, safeDt);
      state.vz = expSpring(state.vz, Math.cos(state.yaw) * fwdSpd, 2.8, safeDt);
      state.vy = expSpring(state.vy, targetVy, 1.8, safeDt);
    } else if (state.mode === 'WINGSUIT') {
      const wantBank = clamp(-right * WING_BANK_MAX, -WING_BANK_MAX, WING_BANK_MAX);
      state.bank = expSpring(state.bank, wantBank, 6.5, safeDt);
      state.yaw += state.bank * 1.85 * safeDt;

      // W dives faster for swooping speed; S flares up to stretch glide distance
      const wantPitch = clamp(-0.24 - forward * 0.34, -0.68, 0.14);
      state.pitch = expSpring(state.pitch, wantPitch, 5.5, safeDt);

      const cruiseSpd = clamp(32 + forward * 10 - Math.abs(state.bank) * 4, 22, 44);
      const targetVy = clamp(-6.8 - forward * 7.5 - Math.abs(state.bank) * 2.5, -18, -3.2);
      state.vx = expSpring(state.vx, Math.sin(state.yaw) * cruiseSpd, 4.0, safeDt);
      state.vz = expSpring(state.vz, Math.cos(state.yaw) * cruiseSpd, 4.0, safeDt);
      state.vy = expSpring(state.vy, targetVy, 3.2, safeDt);
    } else if (state.mode === 'CHUTE') {
      state.chuteScale = expSpring(state.chuteScale, 1.0, 7.5, safeDt);
      const wantBank = clamp(-right * 0.26, -0.30, 0.30);
      state.bank = expSpring(state.bank, wantBank, 4.5, safeDt);
      state.yaw -= right * 1.15 * safeDt;
      state.pitch = expSpring(state.pitch, forward * 0.12, 4.0, safeDt);

      const glideSpd = clamp(7.8 + forward * 4.2, 2.8, 12.5);
      const targetVy = forward < -0.2 ? -3.4 : -4.8;
      state.vx = expSpring(state.vx, Math.sin(state.yaw) * glideSpd, 3.5, safeDt);
      state.vz = expSpring(state.vz, Math.cos(state.yaw) * glideSpd, 3.5, safeDt);
      state.vy = expSpring(state.vy, targetVy, 5.5, safeDt);
    }

    pos.x += state.vx * safeDt;
    pos.y += state.vy * safeDt;
    pos.z += state.vz * safeDt;

    state.horizontalCovered += Math.hypot(pos.x - prevX, pos.z - prevZ);
    if (Math.abs(state.bank) > state.maxBankObserved) {
      state.maxBankObserved = Math.abs(state.bank);
    }
    state.airspeed = Math.hypot(state.vx, state.vy, state.vz);
    // Compute live G-force load (banking + boost) & aerodynamic stall/storm turbulence
    const targetG = 1.0 + Math.abs(state.bank) * (state.airspeed / 32) * 1.45 + (state.boosting ? 0.9 : 0);
    state.gForce = expSpring(state.gForce, clamp(targetG, 0.6, 4.2), 6.0, safeDt);
    const weatherTurb = Math.max(0, windStrength - 0.30) * 0.65;
    const speedTurb = state.mode === 'CHUTE' ? 0 : clamp((state.airspeed - 45) / 55, 0, 0.45);
    const stallTurb = state.stalling ? 0.55 : 0;
    state.turbulence = expSpring(state.turbulence, clamp(weatherTurb + speedTurb + stallTurb, 0, 1.0), 7.5, safeDt);

    const groundY = terrain.height(pos.x, pos.z);
    state.agl = Math.max(0, pos.y - groundY);

    // Auto-deploy safety parachute if diving fast below AUTO_CHUTE_AGL in FREEFALL/WINGSUIT
    // (FLIGHT mode can skim right above rooftops/roads without force-deploying a chute!)
    if (state.mode !== 'CHUTE' && state.mode !== 'FLIGHT' && state.agl <= AUTO_CHUTE_AGL) {
      setAerialMode('CHUTE');
    }

    if (pos.y <= groundY + 0.15) {
      if (state.mode === 'FLIGHT' && state.vy > -1.0 && !descend) {
        // Skim cleanly above the terrain while flying horizontally!
        pos.y = groundY + 0.85;
        state.vy = Math.max(0, state.vy);
        state.agl = 0.85;
      } else {
        finishLanding(groundY);
        return true;
      }
    }

    // Visual body orientation & mid-air aircraft meshes
    loco.root.rotation.set(0, state.yaw, 0);
    const inAircraft = state.mode === 'FLIGHT' && airVehicles.isInAircraft;
    loco.model.visible = !inAircraft;
    airVehicles.update(safeDt, state.mode === 'FLIGHT', state.pitch, state.bank, state.boosting);
    wingsuit.group.visible = state.mode === 'WINGSUIT';
    parachute.group.visible = state.mode === 'CHUTE';
    const horizSpd = Math.hypot(state.vx, state.vz);
    powerBoost.group.visible = state.mode === 'FLIGHT' && !inAircraft;

    if (state.mode === 'FLIGHT') {
      const flyBlend = clamp((horizSpd - 3.0) / 14.0, 0, 1);
      const flutter = Math.sin(airClock * (state.boosting ? 34 : 18)) * 0.016;
      const pitchBody = flyBlend * (Math.PI * 0.45 - state.pitch * 0.55) + (1 - flyBlend) * 0.10 + flutter;
      loco.model.rotation.set(pitchBody, 0, state.bank);
      powerBoost.group.rotation.copy(loco.model.rotation);
      const showThrusters = state.boosting || horizSpd > 24;
      const pulse = 1.0 + Math.sin(airClock * 36) * 0.22;
      for (let i = 0; i < powerBoost.plumes.length; i++) {
        powerBoost.plumes[i].visible = showThrusters;
        powerBoost.plumes[i].scale.y = state.boosting ? pulse * 1.35 : 0.78;
      }
      powerBoost.ring.visible = state.boosting;
      // Billow the 4-segment Nigerian hero cape smoothly with airspeed & banking
      const billowFreq = 10 + horizSpd * 0.28;
      const billowAmp = 0.08 + clamp(horizSpd / 60, 0, 1) * 0.18;
      for (let i = 0; i < powerBoost.capeSegs.length; i++) {
        const seg = powerBoost.capeSegs[i];
        seg.rotation.x = (i === 0 ? 0.25 + flyBlend * 0.22 : 0) + Math.sin(airClock * billowFreq - i * 0.9) * billowAmp;
        seg.rotation.z = -state.bank * (0.14 + i * 0.04);
      }
    } else if (state.mode === 'FREEFALL') {
      const flutter = Math.sin(airClock * 22) * 0.025;
      loco.model.rotation.set(Math.PI * 0.46 + state.pitch * 0.25 + flutter, 0, state.bank);
    } else if (state.mode === 'WINGSUIT') {
      const flutter = Math.sin(airClock * 26) * 0.018;
      const pitchBody = Math.PI * 0.44 - state.pitch * 0.45 + flutter;
      loco.model.rotation.set(pitchBody, 0, state.bank);
      wingsuit.group.rotation.copy(loco.model.rotation);
    } else if (state.mode === 'CHUTE') {
      const sway = Math.sin(airClock * 2.3) * 0.042;
      loco.model.rotation.set(state.pitch * 0.5, 0, -state.bank * 0.65 + sway);
      parachute.group.scale.setScalar(state.chuteScale);
      parachute.group.rotation.set(state.pitch * 0.35, 0, -state.bank * 0.75 + sway * 0.8);
    }

    // Smoothly blend real skeletal AnimationClips per aerial mode (Skydive / WingsuitGlide / SupersonicFly)
    const { actions, bones } = loco.state;
    const wantClip = state.mode === 'WINGSUIT'
      ? 'WingsuitGlide'
      : state.mode === 'FREEFALL'
        ? 'Skydive'
        : state.mode === 'FLIGHT' && horizSpd > 8
          ? 'SupersonicFly'
          : 'JumpAir';
    for (const k of ['Idle', 'Walk', 'Run', 'JumpAir', 'Skydive', 'WingsuitGlide', 'SupersonicFly', 'AfrobeatsDance', 'WaveEmote']) {
      if (!actions[k]) continue;
      const targetW = k === wantClip ? 1.0 : 0.0;
      const curW = actions[k].getEffectiveWeight();
      actions[k].setEffectiveWeight(curW + (targetW - curW) * Math.min(1, safeDt * 10));
    }
    loco.state.mixer.update(safeDt);

    // Dynamic aerodynamic air-pressure (q = v^2) drives realistic body buffet, wingsuit flex & limb sweep
    const qPress = clamp((state.airspeed * state.airspeed) / 2800, 0, 1.6);
    const windBuffet = Math.sin(airClock * (18 + qPress * 16)) * (0.014 + qPress * 0.022);

    // Expressive air-pressure limb & spine poses per aerial mode
    if (state.mode === 'FLIGHT') {
      if (horizSpd > 8) {
        if (bones.rightArm) {
          bones.rightArm.rotation.x -= 2.35;
          bones.rightArm.rotation.z -= 0.15 + windBuffet;
        }
        if (bones.leftArm) {
          bones.leftArm.rotation.x += 0.45 + qPress * 0.18;
          bones.leftArm.rotation.z -= 0.25 - windBuffet;
        }
        if (bones.spine) bones.spine.rotation.x -= 0.18 * clamp(qPress, 0, 1);
        if (bones.leftUpLeg) bones.leftUpLeg.rotation.x += 0.12 + windBuffet * 1.4;
        if (bones.rightUpLeg) bones.rightUpLeg.rotation.x += 0.12 - windBuffet * 1.4;
        if (bones.head) {
          bones.head.rotation.x -= 0.55;
          bones.head.rotation.y += state.bank * 0.35;
        }
      } else {
        if (bones.leftArm) bones.leftArm.rotation.z -= 0.35;
        if (bones.rightArm) bones.rightArm.rotation.z += 0.35;
      }
    } else if (state.mode === 'WINGSUIT') {
      // Aerodynamic delta-wing glide: arms swept by dynamic air pressure, arched back, V-legs, membrane flutter
      const sweep = 0.22 + qPress * 0.24;
      if (bones.leftArm) { bones.leftArm.rotation.z -= 0.92; bones.leftArm.rotation.x += sweep + windBuffet; }
      if (bones.rightArm) { bones.rightArm.rotation.z += 0.92; bones.rightArm.rotation.x += sweep - windBuffet; }
      if (bones.spine) bones.spine.rotation.x -= 0.26;
      if (bones.leftUpLeg) { bones.leftUpLeg.rotation.z -= 0.22; bones.leftUpLeg.rotation.x += 0.16 + windBuffet * 1.2; }
      if (bones.rightUpLeg) { bones.rightUpLeg.rotation.z += 0.22; bones.rightUpLeg.rotation.x += 0.16 - windBuffet * 1.2; }
      if (bones.head) { bones.head.rotation.x -= 0.48; bones.head.rotation.y += state.bank * 0.48; }
      wingsuit.group.scale.set(1 + qPress * 0.04, 1 + Math.sin(airClock * 32) * 0.025 * qPress, 1);
    } else if (state.mode === 'FREEFALL') {
      // Belly-to-earth skydiving arch: cupped arms, bent knees pushed up by rushing air column
      if (bones.leftArm) { bones.leftArm.rotation.z -= 0.78; bones.leftArm.rotation.x -= 0.35 - windBuffet * 1.6; }
      if (bones.rightArm) { bones.rightArm.rotation.z += 0.78; bones.rightArm.rotation.x -= 0.35 + windBuffet * 1.6; }
      if (bones.spine) bones.spine.rotation.x -= 0.32;
      if (bones.leftLeg) bones.leftLeg.rotation.x += 0.65 + windBuffet * 1.8;
      if (bones.rightLeg) bones.rightLeg.rotation.x += 0.65 - windBuffet * 1.8;
      if (bones.head) bones.head.rotation.x -= 0.35;
    } else if (state.mode === 'CHUTE') {
      // Hands up gripping the parachute risers, legs dangling gently
      if (bones.leftArm) bones.leftArm.rotation.z += 0.68;
      if (bones.rightArm) bones.rightArm.rotation.z -= 0.68;
      if (bones.leftUpLeg) bones.leftUpLeg.rotation.x -= 0.18;
      if (bones.rightUpLeg) bones.rightUpLeg.rotation.x -= 0.12;
    }

    // Wind streaks intensity
    const streakIntensity = state.mode === 'CHUTE'
      ? 0
      : state.mode === 'FLIGHT' && state.boosting
        ? 1.0
        : clamp((state.airspeed - 16) / 28, 0.0, 1.0);
    windStreaks.update(safeDt, pos, state.vx, state.vy, state.vz, streakIntensity);

    // Cloud-deck mist, boost contrails, and the low-altitude surface wake.
    effects.update(safeDt, pos, state.vx, state.vy, state.vz, state.boosting === true, state.agl, groundY);
    state.mistDepth = effects.state.mistDepth;
    return true;
  }

  return {
    state,
    airVehicles,
    wingsuitGroup: wingsuit.group,
    parachuteGroup: parachute.group,
    powerBoostGroup: powerBoost.group,
    startSkyDrop,
    startFlight,
    setAerialMode,
    exitFlight() {
      if (!state.active) return;
      finishLanding(terrain.height(loco.root.position.x, loco.root.position.z));
    },
    cycleAirCraft: () => airVehicles.cycleAirCraft(),
    cycleBoostGear: () => airVehicles.cycleBoostGear(),
    setCapeColors(mainHex, trimHex) {
      powerBoost.setCapeColors(mainHex, trimHex);
    },
    update,
    // Used by the canonical-view harness so a screenshot never inherits mist
    // drift, live contrails or wake from whatever ran before it.
    resetEffects() {
      effects.reset();
    },
    dispose() {
      wingsuit.dispose();
      parachute.dispose();
      powerBoost.dispose();
      windStreaks.dispose();
      effects.dispose();
    }
  };
}
