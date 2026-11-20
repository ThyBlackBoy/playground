// Entry point for Great Wide Naija — M0–M4 + Open Map Sky-Drop & Wingsuit.
//
// Wires renderer, deterministic terrain (with Zuma Rock & climbable shoulder), 3-worker
// cell streaming + 3.4 km horizon skirt, real Ikeja OSM street (224 instanced props),
// authored Zuma Rock + Suleja village + Abuja skyline, drivable Danfo & Keke Napep,
// Charlie-inspired Open World Map (M key) with Sky-Drop → Freefall → Wingsuit → Parachute
// → Grounded landing, retargeted mocap rig (8 clips), Two-Bone Foot IK, and unified
// TP / FP / Vehicle / Aerial camera rig.

import * as THREE from 'three';
import { createRenderer } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED, ZUMA_ANCHOR } from './world/terrain.mjs';
import { createSky } from './world/sky.mjs';
import { createWorldCells } from './world/cells.mjs';
import { createLagosStreet } from './world/props/street.mjs';
import { createZumaLandmark } from './world/landmarks/zuma.mjs';
import { createCharacterRig } from './char/rig.mjs';
import { createLocomotion } from './char/locomotion.mjs';
import { createAerialController } from './char/aerial.mjs';
import { createCameraRig } from './camera/rig.mjs';
import { createHud } from './ui/hud.mjs';
import { createWorldMap } from './ui/map.mjs';
import { INTERACT_VEHICLE_RADIUS } from './vehicles/vehicle.mjs';
import { createDanfo } from './vehicles/danfo.mjs';
import { createKeke } from './vehicles/keke.mjs';
import { installVerifyHooks } from './core/verify-hooks.mjs';

const MAX_DT = 0.05;

const canvas = document.getElementById('stage');
const hudElement = document.getElementById('budgetHud');
const mapOverlay = document.getElementById('mapOverlay');
const mapCanvas = document.getElementById('mapCanvas');
const viewBadgeBtn = document.getElementById('viewBadge');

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
const zuma = createZumaLandmark({ scene, terrain });
const allColliders = [...street.colliders, ...zuma.colliders];

const danfoSuleja = createDanfo({
  id: 'danfo-suleja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: zuma.villageSpawn.x - 5.5, z: zuma.villageSpawn.z - 6.0, yaw: Math.PI }
});
const kekeSuleja = createKeke({
  id: 'keke-suleja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: zuma.villageSpawn.x + 5.2, z: zuma.villageSpawn.z - 5.0, yaw: Math.PI * 0.88 }
});
const danfoIkeja = createDanfo({
  id: 'danfo-ikeja',
  scene,
  terrain,
  colliders: allColliders,
  spawn: { x: street.streetSpawn.x + 4.0, z: street.streetSpawn.z - 5.0, yaw: street.streetSpawn.yaw }
});
const vehicles = [danfoSuleja, kekeSuleja, danfoIkeja];

const loco = createLocomotion({
  rig,
  terrain,
  spawn: zuma.villageSpawn,
  colliders: allColliders
});
scene.add(loco.root);

const aerial = createAerialController({ scene, loco, terrain });

const camRig = createCameraRig({
  scene,
  camera,
  terrain,
  colliders: allColliders,
  playerRoot: loco.root
});
camRig.state.yaw = zuma.villageSpawn.yaw;
camRig.state.pitch = -0.14;

const _lookDelta = { x: 0, y: 0 };
const _exitPos = new THREE.Vector3();
const _locoInput = { forward: 0, right: 0, run: false, sprint: false, jump: false };
const _hudState = { activePrompt: null, cameraMode: 'TP', fpBlend: 0, aerialState: null, waypoint: null, playerPos: null };
const _vehPrompt = { id: '', prompt: '' };

let activeVehicle = null;
let speedOverride = 'run';
let rafPaused = false;

function findNearestVehicle(pos) {
  let best = null;
  let bestD = INTERACT_VEHICLE_RADIUS;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const d = Math.hypot(pos.x - v.root.position.x, pos.z - v.root.position.z);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

function enterVehicle(v) {
  if (!v || activeVehicle || aerial.state.active) return false;
  activeVehicle = v;
  v.state.occupied = true;
  loco.root.visible = Boolean(v.state.seatOffset);
  hud.showToast(`Driving ${v.name} — WASD to drive, Space to brake, E to exit`);
  return true;
}

function exitVehicle() {
  if (!activeVehicle) return null;
  const v = activeVehicle;
  const res = v.findSafeExitPosition(_exitPos);
  v.state.occupied = false;
  activeVehicle = null;
  loco.root.visible = true;
  loco.root.position.copy(_exitPos);
  loco.root.rotation.y = v.root.rotation.y;
  camRig.setMode('TP', true);
  camRig.snapImmediate(loco.root.position, loco.state);
  hud.showToast(`Exited ${v.name}`);
  return { ...res, x: _exitPos.x, y: _exitPos.y, z: _exitPos.z };
}

function triggerSkyDrop({ x, z, dropAlt = 340, yaw = 0, name = 'Drop Zone' }) {
  if (activeVehicle) exitVehicle();
  loco.root.visible = true;
  cells.primeAround(x, z);
  aerial.startSkyDrop({ x, z, altitude: dropAlt, yaw });
  camRig.setMode('TP', true);
  sky.update(0, time.state, loco.root.position);
  camRig.snapAerialImmediate(loco.root.position, aerial.state);
  hud.showToast(`Sky-Drop over ${name}! Press Shift/Q for Wingsuit, Space for Parachute`);
}

const worldMap = createWorldMap({
  overlayElement: mapOverlay,
  canvasElement: mapCanvas,
  terrain,
  spawnHill,
  time,
  onSkyDrop: (target) => triggerSkyDrop(target),
  onNavigate: (wp) => hud.showToast(`Navigating to ${wp.name}`),
  onTimeChange: (delta) => {
    if (delta === 'golden') time.setHour(GOLDEN_HOUR);
    else time.setHour(time.getHour() + delta);
    sky.update(0, time.state, loco.root.position);
  },
  onHarmattanToggle: () => {
    time.setHarmattan(!time.state.harmattan);
    sky.update(0, time.state, loco.root.position);
  }
});

viewBadgeBtn?.addEventListener('click', () => worldMap.toggle());

const TELEPORT_STOPS = [
  { label: 'Zuma Village (Suleja)', pos: zuma.villageSpawn, pitch: -0.14 },
  { label: 'Zuma Rock Shoulder Overlook', pos: zuma.shoulderSpawn, pitch: 0.08 },
  { label: 'Ikeja Street (Unity Road)', pos: street.streetSpawn, pitch: 0.12 }
];
let teleportIdx = 0;

function activeInteractable() {
  if (aerial.state.active) return null;
  if (activeVehicle) {
    _vehPrompt.id = 'exit-veh';
    _vehPrompt.prompt = `Press E · Exit ${activeVehicle.name} (${activeVehicle.state.surface})`;
    return _vehPrompt;
  }
  const nearVeh = findNearestVehicle(loco.root.position);
  if (nearVeh) {
    _vehPrompt.id = `enter-${nearVeh.id}`;
    _vehPrompt.prompt = `Press E · Drive ${nearVeh.name}`;
    return _vehPrompt;
  }
  return zuma.findNearestInteractable(loco.root.position) || street.getActivePrompt();
}

function stepSimulation(dt) {
  if (input.consumeMapToggle()) {
    worldMap.toggle();
  }
  if (worldMap.isOpen()) {
    worldMap.update(dt, loco.root.position, camRig.state.yaw);
    return;
  }

  if (input.consumeToggleView() && !activeVehicle && !aerial.state.active) {
    camRig.toggleMode();
  }
  if (input.consumeTeleport()) {
    if (activeVehicle) exitVehicle();
    if (aerial.state.active) {
      aerial.state.active = false;
      aerial.state.mode = 'NONE';
      aerial.wingsuitGroup.visible = false;
      aerial.parachuteGroup.visible = false;
      loco.model.rotation.set(0, 0, 0);
    }
    teleportIdx = (teleportIdx + 1) % TELEPORT_STOPS.length;
    const stop = TELEPORT_STOPS[teleportIdx];
    const py = terrain.height(stop.pos.x, stop.pos.z);
    loco.root.position.set(stop.pos.x, py, stop.pos.z);
    camRig.state.yaw = stop.pos.yaw;
    camRig.state.pitch = stop.pitch;
    cells.primeAround(stop.pos.x, stop.pos.z);
    camRig.snapImmediate(loco.root.position, loco.state);
    hud.showToast(`Arrived: ${stop.label}`);
  }
  if (input.consumeInteract() && !aerial.state.active) {
    if (activeVehicle) {
      exitVehicle();
    } else {
      const nearVeh = findNearestVehicle(loco.root.position);
      if (nearVeh) {
        enterVehicle(nearVeh);
      } else {
        const item = zuma.findNearestInteractable(loco.root.position) || street.triggerInteract(loco.root.position);
        if (item) hud.showToast(item.reply);
      }
    }
  }

  const toggleWingsuit = input.consumeWingsuitToggle();
  const toggleChute = input.consumeChuteToggle();
  input.consumeLookDelta(_lookDelta);

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    v.update(dt, v === activeVehicle ? input.state : null);
  }

  if (aerial.state.active) {
    if (toggleWingsuit) {
      const next = aerial.state.mode === 'WINGSUIT' ? 'FREEFALL' : 'WINGSUIT';
      aerial.setAerialMode(next);
      hud.showToast(next === 'WINGSUIT' ? 'Wingsuit deployed! Bank with A/D, dive/flare with W/S' : 'Wingsuit tucked — Freefall!');
    }
    if (toggleChute) {
      const next = aerial.state.mode === 'CHUTE' ? 'WINGSUIT' : 'CHUTE';
      aerial.setAerialMode(next);
      hud.showToast(next === 'CHUTE' ? 'Parachute deployed!' : 'Cut away — Wingsuit!');
    }
    aerial.update(dt, input.state);
    if (aerial.state.active) {
      camRig.updateAerial(dt, loco.root.position, aerial.state, _lookDelta);
    } else {
      camRig.snapImmediate(loco.root.position, loco.state);
      hud.showToast('Touchdown!');
    }
  } else if (activeVehicle) {
    const v = activeVehicle;
    const vPos = v.root.position;
    if (v.state.seatOffset) {
      const yaw = v.root.rotation.y;
      loco.root.visible = true;
      loco.root.position.set(
        vPos.x + Math.sin(yaw) * v.state.seatOffset.z,
        vPos.y + v.state.seatOffset.y,
        vPos.z + Math.cos(yaw) * v.state.seatOffset.z
      );
      loco.root.rotation.y = yaw;
      loco.updateSeated(dt, v.state.steer);
    } else {
      loco.root.visible = false;
      loco.root.position.copy(vPos);
      loco.root.rotation.y = v.root.rotation.y;
    }
    camRig.updateVehicle(dt, v, _lookDelta);
  } else {
    const isMoving = input.state.forward !== 0 || input.state.right !== 0;
    const useWalk = speedOverride === 'walk' && !input.state.run;
    const useSprint = speedOverride === 'sprint' || input.state.run;
    const useRun = !useWalk && !useSprint;

    _locoInput.forward = input.state.forward;
    _locoInput.right = input.state.right;
    _locoInput.run = isMoving && useRun;
    _locoInput.sprint = isMoving && useSprint;
    _locoInput.jump = input.state.jump;
    loco.update(dt, _locoInput, camRig.state.yaw);
    camRig.update(dt, loco.root.position, loco.state, _lookDelta);
  }

  const focusPos = activeVehicle ? activeVehicle.root.position : loco.root.position;
  time.update(dt);
  cells.update(dt, focusPos);
  street.update(dt, focusPos);
  zuma.update(dt, focusPos);
  sky.update(dt, time.state, focusPos);
  worldMap.update(dt, focusPos, camRig.state.yaw);

  _hudState.activePrompt = activeInteractable();
  _hudState.cameraMode = activeVehicle ? 'CHASE' : camRig.state.mode;
  _hudState.fpBlend = activeVehicle ? 0 : camRig.state.fpBlend;
  _hudState.aerialState = aerial.state;
  _hudState.waypoint = worldMap.getWaypoint();
  _hudState.playerPos = focusPos;
  hud.update(dt, _hudState);
}

// Initial frame warm-up
cells.primeAround(loco.root.position.x, loco.root.position.z);
street.update(0, loco.root.position);
sky.update(0, time.state, loco.root.position);
loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
camRig.snapImmediate(loco.root.position, loco.state);

const CANONICAL_VIEWS = [
  { name: 'zuma-from-village', pos: zuma.villageSpawn, yaw: 0, pitch: -0.14, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'wingsuit-over-zuma', pos: { x: ZUMA_ANCHOR.x + 120, z: ZUMA_ANCHOR.z + 360 }, yaw: 3.35, dropAlt: 220, bank: 0.45, hour: 17.5, harmattan: false, skyMode: 'WINGSUIT' },
  { name: 'chute-landing-suleja', pos: { x: zuma.villageSpawn.x + 24, z: zuma.villageSpawn.z + 45 }, yaw: 3.14, dropAlt: 65, hour: 17.5, harmattan: false, skyMode: 'CHUTE' },
  { name: 'zuma-from-3km', pos: { x: ZUMA_ANCHOR.x, z: ZUMA_ANCHOR.z + 2950 }, yaw: 0, pitch: 0.04, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-tp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.12, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'harmattan-zuma-dusk', pos: zuma.villageSpawn, yaw: 0.12, pitch: -0.12, hour: 17.85, harmattan: true, mode: 'TP' }
];

installVerifyHooks({
  rendererCore,
  camera,
  time,
  input,
  debug,
  terrain,
  sky,
  cells,
  street,
  zuma,
  rig,
  loco,
  camRig,
  aerial,
  worldMap,
  vehicles,
  danfoSuleja,
  kekeSuleja,
  allColliders,
  spawnHill,
  canonicalViews: CANONICAL_VIEWS,
  getActiveVehicle: () => activeVehicle,
  enterVehicle,
  exitVehicle,
  triggerSkyDrop,
  activeInteractable,
  stepSimulation,
  setSpeedOverride: (m) => { speedOverride = m; },
  getRafPaused: () => rafPaused,
  setRafPaused: (p) => { rafPaused = Boolean(p); }
});

let lastTime = performance.now();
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
  if (!worldMap.isOpen()) rendererCore.update();

  debug.recordFrame(jsMs);
  debug.update(dt, activeVehicle ? activeVehicle.root.position : loco.root.position, time.state);
}

requestAnimationFrame(animate);
