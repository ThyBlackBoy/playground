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
  loco.root.add(wingsuit.group);
  loco.root.add(parachute.group);

  const windStreaks = buildWindStreaks(scene);

  const state = {
    active: false,
    mode: 'NONE', // 'NONE' | 'FREEFALL' | 'WINGSUIT' | 'CHUTE'
    yaw: 0,
    pitch: 0,
    bank: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    airspeed: 0,
    agl: 0,
    chuteScale: 0,
    chuteSway: 0,
    horizontalCovered: 0,
    maxBankObserved: 0
  };

  function startSkyDrop({ x, z, altitude = SKY_DROP_ALTITUDE, yaw = 0 }) {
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
    state.vx = Math.sin(yaw) * 10;
    state.vy = -12;
    state.vz = Math.cos(yaw) * 10;
    state.airspeed = Math.hypot(state.vx, state.vy, state.vz);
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
    if (nextMode !== 'FREEFALL' && nextMode !== 'WINGSUIT' && nextMode !== 'CHUTE') return false;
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
    state.bank = 0;
    state.pitch = 0;
    wingsuit.group.visible = false;
    parachute.group.visible = false;
    windStreaks.inst.visible = false;
    loco.emitLandingBurst?.(loco.root.position.x, groundY, loco.root.position.z, 8);
  }

  let airClock = 0;

  function update(dt, inputState) {
    if (!state.active) return false;
    const safeDt = clamp(dt, 0.0005, 0.05);
    airClock += safeDt;
    const { forward = 0, right = 0 } = inputState || {};

    const pos = loco.root.position;
    const prevX = pos.x;
    const prevZ = pos.z;

    if (state.mode === 'FREEFALL') {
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

    const groundY = terrain.height(pos.x, pos.z);
    state.agl = Math.max(0, pos.y - groundY);

    // Auto-deploy safety parachute if diving fast below AUTO_CHUTE_AGL so landings feel heroic
    if (state.mode !== 'CHUTE' && state.agl <= AUTO_CHUTE_AGL) {
      setAerialMode('CHUTE');
    }

    if (pos.y <= groundY + 0.15) {
      finishLanding(groundY);
      return true;
    }

    // Visual body orientation & gear meshes
    loco.root.rotation.set(0, state.yaw, 0);
    wingsuit.group.visible = state.mode === 'WINGSUIT';
    parachute.group.visible = state.mode === 'CHUTE';

    if (state.mode === 'FREEFALL') {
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

    // Keep skeleton animated cleanly in JumpAir pose
    const { actions, bones } = loco.state;
    actions.Idle?.setEffectiveWeight(0.1);
    actions.Walk?.setEffectiveWeight(0);
    actions.Run?.setEffectiveWeight(0);
    actions.JumpAir?.setEffectiveWeight(0.9);
    loco.state.mixer.update(safeDt * 0.6);

    // Spread arms outward for wingsuit / skydiving silhouette
    if (state.mode === 'FREEFALL' || state.mode === 'WINGSUIT') {
      if (bones.leftArm) bones.leftArm.rotation.z -= 0.72;
      if (bones.rightArm) bones.rightArm.rotation.z += 0.72;
    } else if (state.mode === 'CHUTE') {
      // Hands up gripping the parachute risers
      if (bones.leftArm) bones.leftArm.rotation.z += 0.65;
      if (bones.rightArm) bones.rightArm.rotation.z -= 0.65;
    }

    // Wind streaks intensity
    const streakIntensity = state.mode === 'CHUTE'
      ? 0
      : clamp((state.airspeed - 16) / 28, 0.15, 1.0);
    windStreaks.update(safeDt, pos, state.vx, state.vy, state.vz, streakIntensity);
    return true;
  }

  return {
    state,
    wingsuitGroup: wingsuit.group,
    parachuteGroup: parachute.group,
    startSkyDrop,
    setAerialMode,
    update,
    dispose() {
      wingsuit.dispose();
      parachute.dispose();
      windStreaks.dispose();
    }
  };
}
