// Sky-Drop aerial traversal physics & state machine: FREEFALL → WINGSUIT → CHUTE → GROUNDED.
// VFX gear & wind-streak meshes split into aerial-meshes.mjs (§1, <= 700 lines, zero behaviour change).

import * as THREE from 'three';
import { createAerialEffects } from './aerial-effects.mjs';
import { createMidAirVehicles } from './air-vehicles.mjs';
import {
  buildWingsuitMesh,
  buildParachuteMesh,
  buildPowerBoostMesh,
  buildWindStreaks
} from './aerial-meshes.mjs';

export const SKY_DROP_ALTITUDE = 340;
export const AUTO_CHUTE_AGL = 18;
const WING_BANK_MAX = 0.72;
const GRAVITY = 9.81;
const AIR_ACTIONS = ['Idle', 'Walk', 'Run', 'JumpAir', 'HoverFly', 'Skydive', 'WingsuitGlide', 'SupersonicFly', 'AfrobeatsDance', 'WaveEmote'];

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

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
    if (loco.state.actions.JumpLand) {
      loco.state.actions.JumpLand.enabled = true;
      loco.state.actions.JumpLand.reset().play();
    }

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
      const isMoving = Math.abs(forward) > 0.05 || Math.abs(right) > 0.05 || jump || descend;
      state.boosting = Boolean(run && (forward >= 0 || jump));
      const wantBank = clamp(-right * 0.76, -0.76, 0.76);
      state.bank = expSpring(state.bank, wantBank, 5.4, safeDt);
      state.yaw += (state.bank * 1.85 - right * 0.65) * safeDt;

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
      const fwdMag = Math.abs(forward);
      const analogCurve = Math.pow(fwdMag, 1.35);
      const targetFwdSpd = forward > 0.05
        ? maxFlightSpd * analogCurve
        : forward < -0.05
          ? -14.0 * analogCurve
          : state.boosting ? gear.boostSpd * 0.85 : (airVehicles.isInAircraft ? gear.cruiseSpd * 0.45 : 0.0);

      const climbLimit = state.boosting ? gear.climbSpd : Math.min(24.0, gear.climbSpd * 0.65);
      let targetVy = state.boosting ? 0 : Math.sin(airClock * 2.6) * 0.35;
      if (jump) targetVy = climbLimit;
      else if (descend) targetVy = -climbLimit;
      else if (Math.abs(targetFwdSpd) > 2.0 && Math.abs(cameraPitch) > 0.20) {
        const effPitch = cameraPitch > 0 ? cameraPitch - 0.20 : cameraPitch + 0.20;
        targetVy = clamp(-effPitch * Math.abs(targetFwdSpd) * 0.45, -climbLimit, climbLimit);
      }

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
      const speed = Math.hypot(state.vx, state.vz);
      const bankLift = Math.cos(state.bank);
      // Coordinated turns widen with speed. The multiplier keeps short turns playable.
      state.yaw += 2.1 * GRAVITY * Math.tan(state.bank) / Math.max(speed, 18) * safeDt;

      const wantPitch = clamp(-0.24 - forward * 0.34, -0.68, 0.14);
      state.pitch = expSpring(state.pitch, wantPitch, 5.5, safeDt);

      const dive = clamp((-state.pitch - 0.24) / 0.34, -1, 1);
      const cruiseSpd = 32 + dive * 10;
      // A dive trades altitude for speed. Banking reduces vertical lift.
      const glideRatio = 4.1 - Math.max(0, dive) * 1.3 - Math.max(0, -dive) * 0.5;
      const sink = clamp(-speed / (glideRatio * bankLift), -18, -3.2);
      state.vx = expSpring(state.vx, Math.sin(state.yaw) * cruiseSpd, 2.2, safeDt);
      state.vz = expSpring(state.vz, Math.cos(state.yaw) * cruiseSpd, 2.2, safeDt);
      state.vy = expSpring(state.vy, sink, 2.6, safeDt);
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
    const targetG = 1.0 + Math.abs(state.bank) * (state.airspeed / 32) * 1.45 + (state.boosting ? 0.9 : 0);
    state.gForce = expSpring(state.gForce, clamp(targetG, 0.6, 4.2), 6.0, safeDt);
    const weatherTurb = Math.max(0, windStrength - 0.30) * 0.65;
    const speedTurb = state.mode === 'CHUTE' ? 0 : clamp((state.airspeed - 45) / 55, 0, 0.45);
    const stallTurb = state.stalling ? 0.55 : 0;
    state.turbulence = expSpring(state.turbulence, clamp(weatherTurb + speedTurb + stallTurb, 0, 1.0), 7.5, safeDt);

    const groundY = terrain.height(pos.x, pos.z);
    state.agl = Math.max(0, pos.y - groundY);

    if (state.mode !== 'CHUTE' && state.mode !== 'FLIGHT' && state.agl <= AUTO_CHUTE_AGL) {
      setAerialMode('CHUTE');
    }

    if (pos.y <= groundY + 0.15) {
      if (state.mode === 'FLIGHT' && state.vy > -1.0 && !descend) {
        pos.y = groundY + 0.35; // feet on deck: 0.85 floated like a giant hovering
        state.vy = Math.max(0, state.vy);
        state.agl = 0.35;
      } else {
        finishLanding(groundY);
        return true;
      }
    }

    loco.root.rotation.set(0, state.yaw, 0);
    const inAircraft = state.mode === 'FLIGHT' && airVehicles.isInAircraft;
    loco.model.visible = !inAircraft;
    airVehicles.update(safeDt, state.mode === 'FLIGHT', state.pitch, state.bank, state.boosting);
    wingsuit.group.visible = state.mode === 'WINGSUIT';
    parachute.group.visible = state.mode === 'CHUTE';
    const horizSpd = Math.hypot(state.vx, state.vz);
    powerBoost.group.visible = state.mode === 'FLIGHT' && !inAircraft;
    if (powerBoost.capePivot) powerBoost.capePivot.visible = true;

    if (state.mode === 'FLIGHT') {
      const flyBlend = clamp((horizSpd - 3.0) / 14.0, 0, 1);
      const lean = Math.PI * (0.30 + 0.14 * clamp((horizSpd - 8) / 45, 0, 1)); // Charlie rocket-lean: 54deg cruise, prone past ~50 m/s
    const pitchBody = flyBlend * (lean - state.pitch * 0.55) + (1 - flyBlend) * 0.10;
      loco.model.rotation.set(pitchBody, 0, state.bank);
      powerBoost.group.rotation.copy(loco.model.rotation);
      const showThrusters = state.boosting || horizSpd > 18; // rocket boots visible through cruise like Charlie
      const pulse = 1.0 + Math.sin(airClock * 36) * 0.22;
      for (let i = 0; i < powerBoost.plumes.length; i++) {
        powerBoost.plumes[i].visible = showThrusters;
        powerBoost.plumes[i].scale.y = state.boosting ? pulse * 1.35 : 0.78;
      }
      powerBoost.ring.visible = state.boosting;
      const billowFreq = 10 + horizSpd * 0.28;
      const billowAmp = 0.08 + clamp(horizSpd / 60, 0, 1) * 0.18;
      for (let i = 0; i < powerBoost.capeSegs.length; i++) {
        const seg = powerBoost.capeSegs[i];
        seg.rotation.x = (i === 0 ? 0.25 + flyBlend * 0.22 : 0) + Math.sin(airClock * billowFreq - i * 0.9) * billowAmp;
        seg.rotation.z = -state.bank * (0.14 + i * 0.04);
      }
    } else if (state.mode === 'FREEFALL') {
      loco.model.rotation.set(Math.PI * 0.46 + state.pitch * 0.25, 0, state.bank);
    } else if (state.mode === 'WINGSUIT') {
      const pitchBody = Math.PI * 0.44 - state.pitch * 0.45;
      loco.model.rotation.set(pitchBody, 0, state.bank);
      wingsuit.group.rotation.copy(loco.model.rotation);
    } else if (state.mode === 'CHUTE') {
      const sway = Math.sin(airClock * 2.3) * 0.042;
      loco.model.rotation.set(state.pitch * 0.5, 0, -state.bank * 0.65 + sway);
      parachute.group.scale.setScalar(state.chuteScale);
      parachute.group.rotation.set(state.pitch * 0.35, 0, -state.bank * 0.75 + sway * 0.8);
    }

    const { actions, bones } = loco.state;
    const wantClip = state.mode === 'WINGSUIT'
      ? 'WingsuitGlide'
      : state.mode === 'FREEFALL'
        ? 'Skydive'
        : state.mode === 'FLIGHT'
          ? (horizSpd > 8 ? 'SupersonicFly' : (actions.HoverFly ? 'HoverFly' : 'JumpAir'))
          : 'JumpAir';
    for (const k of AIR_ACTIONS) {
      if (!actions[k]) continue;
      const targetW = k === wantClip ? 1.0 : 0.0;
      const curW = actions[k].enabled ? actions[k].getEffectiveWeight() : 0.0;
      const nextW = expSpring(curW, targetW, 10, safeDt);
      actions[k].enabled = nextW > 0.002;
      if (actions[k].enabled) actions[k].setEffectiveWeight(nextW);
    }
    loco.state.mixer.update(safeDt);

    const qPress = clamp((state.airspeed * state.airspeed) / 2800, 0, 1.6);
    if (state.mode === 'WINGSUIT') {
      if (bones.head) bones.head.rotation.y += state.bank * 0.35;
      wingsuit.group.scale.set(1 + qPress * 0.04, 1 + Math.sin(airClock * 32) * 0.025 * qPress, 1);
    } else if (state.mode === 'FLIGHT') {
      if (bones.head) bones.head.rotation.y += state.bank * 0.28;
    } else if (state.mode === 'CHUTE') {
      if (bones.leftArm) bones.leftArm.rotation.z += 0.68;
      if (bones.rightArm) bones.rightArm.rotation.z -= 0.68;
      if (bones.leftUpLeg) bones.leftUpLeg.rotation.x -= 0.18;
      if (bones.rightUpLeg) bones.rightUpLeg.rotation.x -= 0.12;
    }

    const streakIntensity = state.mode === 'CHUTE'
      ? 0
      : state.mode === 'FLIGHT' && state.boosting
        ? 1.0
        : clamp((state.airspeed - 16) / 28, 0.0, 1.0);
    windStreaks.update(safeDt, pos, state.vx, state.vy, state.vz, streakIntensity);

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
      powerBoost.setColors?.(mainHex, trimHex);
    },
    setWingsuitColors(mainHex, trimHex) {
      wingsuit.setColors?.(mainHex, trimHex);
    },
    setBoosterColors(mainHex, trimHex) {
      powerBoost.setColors?.(mainHex, trimHex);
      powerBoost.setCapeColors(mainHex, trimHex);
    },
    setGearPreview(mode) {
      if (state.active) return;
      wingsuit.group.visible = mode === 'wing';
      powerBoost.group.visible = mode === 'boost';
      if (powerBoost.capePivot) powerBoost.capePivot.visible = false;
      for (const plume of powerBoost.plumes) plume.visible = mode === 'boost';
      powerBoost.ring.visible = mode === 'boost';
    },
    update,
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
