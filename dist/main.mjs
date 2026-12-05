import { createExecutiveSedan } from './vehicles/executive-sedan.mjs';
import { createWaterContactEffects } from './world/water-contact-fx.mjs';
import { NIGHT_BRIDGE_RUN, NIGHT_BRIDGE_CHECKPOINTS } from './world/night-bridge-route.mjs';
import { createFlightReplay } from './camera/flight-replay.mjs';
import { createLagosFlyover } from './camera/lagos-flyover.mjs';
import { ABEOKUTA_ROUTE, ABEOKUTA_WALK, OLUMO, OLUMO_CLIMB, OLUMO_GATE } from './world/abeokuta-route.mjs';
// Entry point for Great Wide Naija — Real Nigeria Overview Map, Live GPS Tile Streaming,
// Sky-Drop Freefall / Wingsuit / Parachute, Zuma Rock, Ikeja Street & Drivable Danfo/Keke.

import * as THREE from 'three';
import { createRenderer } from './core/renderer.mjs';
import { createTime, GOLDEN_HOUR } from './core/time.mjs';
import { createInput } from './core/input.mjs';
import { createDebug } from './core/debug.mjs';
import { createTerrain, SEED, ZUMA_ANCHOR } from './world/terrain.mjs';
import { createElevationService } from './world/real-elevation.mjs';
import { createLiveNigeriaTiles } from './world/live-tiles.mjs';
import { createWaypointBeacon } from './world/waypoint.mjs';
import { latLngToLocal, localToLatLng } from './world/geo.mjs';
import { createSky } from './world/sky.mjs';
import { createWeatherSystem } from './world/weather.mjs';
import { createWindGrass } from './world/grass.mjs';
import { createWorldCells } from './world/cells.mjs';
import { createLagosStreet } from './world/props/street.mjs';
import { createZumaLandmark } from './world/landmarks/zuma.mjs';
import { createNigeriaHeroLandmarks } from './world/landmarks/nigeria-heroes.mjs';
import { createLivingWorld } from './world/life.mjs';
import { createCharacterRig } from './char/rig.mjs';
import { createLocomotion } from './char/locomotion.mjs';
import { createAerialController } from './char/aerial.mjs';
import { createCameraRig } from './camera/rig.mjs';
import { createHud } from './ui/hud.mjs';
import { createWeatherPanel } from './ui/weather-panel.mjs';
import { createSoundEngine } from './audio/audio.mjs';
import { createWorldMap } from './ui/map.mjs';
import { INTERACT_VEHICLE_RADIUS, isPointInColliders } from './vehicles/vehicle.mjs';
import { createDanfo } from './vehicles/danfo.mjs';
import { createKeke } from './vehicles/keke.mjs';
import { createOkada } from './vehicles/okada.mjs';
import { createLuxurySuv } from './vehicles/luxury-suv.mjs';
import { createHelicopter } from './vehicles/heli.mjs';
import { createLagoonBoat } from './vehicles/boat.mjs';
import { createFeaturesHub } from './core/features-hub.mjs';
import { installVerifyHooks } from './core/verify-hooks.mjs';
import { rebuildStaticWorld, syncDynamicActors } from './world/spatial-grid.mjs';

const MAX_DT = 0.033;

const _prevFocus = new THREE.Vector3();
const _focusVel = { x: 0, y: 0, z: 0 };
let _prevFocusValid = false;
let _footstepAccum = 0;

const canvas = document.getElementById('stage');
const hudElement = document.getElementById('budgetHud');
const mapOverlay = document.getElementById('mapOverlay');
const mapContainer = document.getElementById('mapContainer');
const mapFallbackCanvas = document.getElementById('mapFallbackCanvas');
const viewBadgeBtn = document.getElementById('viewBadge');

const rendererCore = createRenderer({ canvas });
const { renderer, scene, camera } = rendererCore;
const time = createTime({ startHour: GOLDEN_HOUR, paused: true });
const input = createInput({ target: window, canvas });
const debug = createDebug({ renderer, hudElement });

// Wrap deterministic terrain with live AWS Terrarium elevation service
const rawTerrain = createTerrain(SEED);
const terrain = createElevationService(rawTerrain);

const sky = createSky({ scene, renderer });
const weather = createWeatherSystem({ scene });
const activeOccluders = [];
const cells = createWorldCells({ scene, terrain: rawTerrain, radiusCells: 2, occluders: activeOccluders });
const liveTiles = createLiveNigeriaTiles({ scene, elevation: terrain });
const hud = createHud();
const sound = createSoundEngine();
const waterEffects = createWaterContactEffects(scene, camera);
let waterActor = null;
let actorWasWet = false;
let waterTrailCooldown = 0;
const weatherPanel = createWeatherPanel({ time, onChanged: () => sky.update(0, time.state, loco.root.position) });
const beacon = createWaypointBeacon({ scene, terrain });
const _playerGps = { lat: 0, lng: 0 };
const spawnHill = rawTerrain.findHill(520, 16);

const [rig, street] = await Promise.all([createCharacterRig(), createLagosStreet({ scene, terrain: rawTerrain })]);
const zuma = createZumaLandmark({ scene, terrain: rawTerrain });
const heroLandmarks = createNigeriaHeroLandmarks({ scene, elevation: terrain });
const activeColliders = [...street.colliders, ...zuma.colliders];
let featureSolidsDirty = false;
let appendFeatureColliders = null;
const life = createLivingWorld({
  scene, terrain, sandboxRoadAnchor: street.streetSpawn, villageAnchor: zuma.villageSpawn, colliders: activeColliders
});

function syncActiveColliders() {
  activeColliders.length = 0;
  featureSolidsDirty = false;
  if (terrain.realMode) {
    for (let i = 0; i < liveTiles.colliders.length; i++) activeColliders.push(liveTiles.colliders[i]);
    appendFeatureColliders?.(activeColliders);
    rebuildStaticWorld({ colliders: activeColliders, propCircles: null, roadSegments: liveTiles.roadSegments });
  } else {
    for (let i = 0; i < street.colliders.length; i++) activeColliders.push(street.colliders[i]);
    for (let i = 0; i < zuma.colliders.length; i++) activeColliders.push(zuma.colliders[i]);
    appendFeatureColliders?.(activeColliders);
    rebuildStaticWorld({ colliders: activeColliders, propCircles: street.propCircles, roadSegments: street.roadSegments });
  }
}
syncActiveColliders();

const danfoSuleja = createDanfo({
  id: 'danfo-suleja',
  scene,
  terrain,
  colliders: activeColliders,
  spawn: { x: zuma.villageSpawn.x - 5.5, z: zuma.villageSpawn.z - 6.0, yaw: Math.PI }
});
const kekeSuleja = createKeke({
  id: 'keke-suleja',
  scene,
  terrain,
  colliders: activeColliders,
  spawn: { x: zuma.villageSpawn.x + 5.2, z: zuma.villageSpawn.z - 5.0, yaw: Math.PI * 0.88 }
});
const danfoIkeja = createDanfo({
  id: 'danfo-ikeja',
  scene,
  terrain,
  colliders: activeColliders,
  spawn: { x: street.streetSpawn.x + 4.0, z: street.streetSpawn.z - 5.0, yaw: street.streetSpawn.yaw }
});
const heli = createHelicopter({
  id: 'naija-heli',
  scene,
  terrain,
  spawn: { x: zuma.villageSpawn.x + 22.0, z: zuma.villageSpawn.z + 12.0, yaw: Math.PI }
});
const lagoonBoat = createLagoonBoat({
  id: 'lagos-ferry',
  scene,
  terrain,
  spawn: { x: -12, z: 14, yaw: 0 }
});
lagoonBoat.root.visible = false;
const okadaLagos = createOkada({
  id: 'okada-boxer',
  scene,
  terrain,
  colliders: activeColliders,
  spawn: { x: -8, z: 8, yaw: 0 }
});
okadaLagos.root.visible = false;
const luxurySuv = createLuxurySuv({
  id: 'lekki-suv',
  scene,
  terrain,
  colliders: activeColliders,
  spawn: { x: 8, z: 8, yaw: 0 }
});
luxurySuv.root.visible = false;
const executiveSedan = createExecutiveSedan({
  scene, terrain, colliders: activeColliders, spawn: { x: 8, z: 13 }
});
executiveSedan.root.visible = false;
const garageVehicles = [luxurySuv, executiveSedan];
const vehicles = [danfoSuleja, kekeSuleja, danfoIkeja, okadaLagos, luxurySuv, executiveSedan, heli, lagoonBoat];

let parkedAtLiveRoad = false;
liveTiles.setOnTileBuilt(({ buildings, roads, roadSpawn, roadSpots, evicted }) => {
  syncActiveColliders();
  if (evicted) return;
  if (roadSpawn && terrain.realMode && !parkedAtLiveRoad) {
    parkedAtLiveRoad = true;
    const { x, z, yaw, rw } = roadSpawn;
    const shoulder = (rw ?? 7) * 0.5 + 1.25;
    const px = x + Math.cos(yaw) * shoulder, pz = z - Math.sin(yaw) * shoulder;
    const kx = px - Math.sin(yaw) * 6, kz = pz - Math.cos(yaw) * 6;
    for (const [vehicle, sx, sz] of [[danfoSuleja, px, pz], [kekeSuleja, kx, kz]]) {
      if (vehicle === activeVehicle) continue;
      vehicle.root.position.set(sx, terrain.height(sx, sz), sz);
      vehicle.root.rotation.y = yaw;
    }
  }
  if (roadSpots && roadSpots.length > 0 && terrain.realMode) {
    life.seedFromLiveRoads(roadSpots);
  }
  if (terrain.realMode) {
    hud.showToast(`Loaded live Nigeria tile: ${buildings} real buildings, ${roads} roads`);
  }
});

const loco = createLocomotion({
  rig,
  terrain,
  spawn: zuma.villageSpawn,
  colliders: activeColliders,
  scene
});
scene.add(loco.root);

const windGrass = createWindGrass({ scene, terrain, colliders: activeColliders });

const aerial = createAerialController({ scene, loco, terrain });

const camRig = createCameraRig({
  scene,
  camera,
  terrain,
  colliders: activeColliders,
  occluders: activeOccluders,
  playerRoot: loco.root
});
camRig.state.yaw = zuma.villageSpawn.yaw;
camRig.state.pitch = -0.14;

const _lookDelta = { x: 0, y: 0 };
const _exitPos = new THREE.Vector3();
const _locoInput = { forward: 0, right: 0, run: false, sprint: false, jump: false };
const _wardrobeIdle = { forward: 0, right: 0, run: false, sprint: false, jump: false };
const _hudState = { activePrompt: null, rainW: 0, rainGear: false, cameraMode: 'TP', fpBlend: 0, aerialState: null, waypoint: null, playerPos: null };
const _vehPrompt = { id: '', prompt: '' };

let activeVehicle = null;
let speedOverride = 'run';
let rafPaused = false;
let photoMode = false;

function togglePhotoMode() {
  photoMode = !photoMode;
  const hideIds = ['budgetHud', 'viewBadge', 'weatherToggleBtn', 'weatherDrawer', 'phoneToggleBtn', 'naijaPhone', 'aerialHud', 'waypointHud', 'interactPrompt'];
  for (const id of hideIds) {
    const el = document.getElementById(id);
    if (el) el.style.visibility = photoMode ? 'hidden' : '';
  }
  hud.showToast(photoMode ? '📸 Photo Mode — Drag mouse to orbit · W/S to zoom · Space to snap PNG · P to resume' : 'Resumed gameplay', 4.0);
}

function snapPhotoDownload() {
  try {
    const url = canvas.toDataURL('image/png');
    features?.phone?.addPhoto(url);
    const a = document.createElement('a');
    a.href = url;
    a.download = `great-wide-naija-${Date.now()}.png`;
    a.click();
    hud.showToast('📸 Saved snapshot to downloads & Phone Gallery!');
  } catch {}
}

function findNearestTrafficCar(pos) {
  const list = features?.liveTraffic?.activeVehicles;
  if (!list || list.length === 0) return null;
  let best = null, bestD = 5.5;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c?.root?.position) continue;
    const d = Math.hypot(c.root.position.x - pos.x, c.root.position.z - pos.z);
    if (d < bestD && Math.abs(c.root.position.y - pos.y) < 3.0) { bestD = d; best = c; }
  }
  return best;
}

function findNearestVehicle(pos) {
  let best = null;
  let bestD = INTERACT_VEHICLE_RADIUS;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v.root.visible) continue;
    const d = Math.hypot(pos.x - v.root.position.x, pos.z - v.root.position.z);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

function summonGarageVehicle(id) {
  const vehicle = garageVehicles.find(entry => entry.id === id);
  if (!vehicle || activeVehicle || aerial.state.active || !loco.state.grounded || loco.state.inWater) {
    hud.showToast('Stand on solid ground to summon a car.');
    return false;
  }
  const p = loco.root.position;
  const yaw = loco.root.rotation.y;
  for (let i = 0; i < 8; i++) {
    const angle = yaw + i * Math.PI / 4;
    const x = p.x + Math.sin(angle) * 5.6;
    const z = p.z + Math.cos(angle) * 5.6;
    if (terrain.isWaterAt?.(x, z) || isPointInColliders(x, z, 3.1, activeColliders)) continue;
    if (vehicles.some(other => other !== vehicle && other.root.visible
      && Math.hypot(other.root.position.x - x, other.root.position.z - z) < 5.7)) continue;
    vehicle.root.position.set(x, terrain.height(x, z), z);
    vehicle.root.rotation.y = yaw;
    vehicle.state.vx = vehicle.state.vz = vehicle.state.speed = 0;
    vehicle.root.visible = true;
    hud.showToast(vehicle.name + ' is parked nearby. Press E to drive.');
    return true;
  }
  hud.showToast('No parking space nearby. Move to an open spot.');
  return false;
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

function setSandboxVisibility(visible) {
  cells.group.visible = visible;
  street.group.visible = visible;
  zuma.group.visible = visible;
  danfoIkeja.root.visible = visible;
}

/** Local sandbox sky-drop (used by deterministic verify hooks & Zuma/Ikeja sandbox). */
function triggerSkyDrop({ x, z, dropAlt = 340, yaw = 0, name = 'Drop Zone' }) {
  if (activeVehicle) exitVehicle();
  terrain.setSandboxMode();
  liveTiles.deactivate();
  heroLandmarks.deactivate();
  life.seedSandbox();
  setSandboxVisibility(true);
  syncActiveColliders();

  loco.root.visible = true;
  cells.primeAround(x, z);
  aerial.startSkyDrop({ x, z, altitude: dropAlt, yaw });
  camRig.setMode('TP', true);
  sky.update(0, time.state, loco.root.position);
  camRig.snapOrbitalIntro(loco.root.position, aerial.state);
  hud.showToast(`Sky-Drop over ${name}! Press Shift/Q for Wingsuit, Space for Parachute`);
}

const bridgeRun = { id: 'lagos-bridge-run', name: 'Lagos Bridge Run', lat: 6.507193, lng: 3.404237, dropAlt: 740 };
const bridgeFinish = { name: 'Adekunle approach', lat: 6.490919, lng: 3.390576 };
let bridgeRunSeconds = null;
let abeokutaStage = null;
let nightRun = null;

function setNightCheckpoint(index) {
  nightRun.index = index;
  const point = NIGHT_BRIDGE_CHECKPOINTS[index];
  beacon.set({ ...point, arrivalRadius: 0 });
  hud.showToast(point.hint, 7);
}

function updateNightRun(dt) {
  const point = NIGHT_BRIDGE_CHECKPOINTS[nightRun.index];
  const position = loco.root.position;
  const target = latLngToLocal(point.lat, point.lng, terrain.origin);
  const near = Math.hypot(position.x - target.x, position.z - target.z) < point.radius;
  const slow = aerial.state.airspeed < 3 && aerial.state.mode === 'FLIGHT';
  nightRun.seconds += dt;
  if (!aerial.state.active) {
    const complete = near && nightRun.index === 2;
    resultLine.textContent = complete
      ? `Night Run complete | ${nightRun.seconds.toFixed(1)} s`
      : `Touchdown | Checkpoint remaining: ${point.name}`;
    flightReplay.record(dt, true);
    replayButton.hidden = !flightReplay.available;
    resultPanel.hidden = false;
    nightRun = null;
    beacon.clear();
    return;
  }
  flightReplay.record(dt);
  if (nightRun.index === 0 && near && aerial.state.agl <= point.maxAgl) setNightCheckpoint(1);
  else if (nightRun.index === 1) {
    const hovering = near && slow && aerial.state.agl >= 8 && aerial.state.agl <= point.maxAgl;
    nightRun.hover = hovering ? nightRun.hover + dt : 0;
    if (nightRun.hover >= 1.15) {
      nightRun.reveal = 1;
      setNightCheckpoint(2);
    }
  }
  if (!slow || Math.abs(_lookDelta.x) + Math.abs(_lookDelta.y) > 1) nightRun.reveal = 0;
}
let abeokutaTurn = 0;

function setAbeokutaStage(stage) {
  abeokutaStage = stage;
  if (stage === 'market') {
    beacon.set({ ...ABEOKUTA_ROUTE, name: 'Itoku Adire Market', arrivalRadius: 0 });
  } else if (stage === 'gate') {
    abeokutaTurn = 0;
    beacon.set(ABEOKUTA_WALK[abeokutaTurn]);
    hud.showToast('Itoku reached. Follow the beacon to the Olumo Rock entrance.', 5);
  } else if (stage === 'stairs') {
    const rock = latLngToLocal(OLUMO.lat, OLUMO.lng, terrain.origin);
    const [x, , z] = OLUMO_CLIMB[0];
    const gps = localToLatLng(rock.x + x, rock.z + z, terrain.origin);
    beacon.set({ ...gps, name: 'Red-railed stairway', arrivalRadius: 4 });
    hud.showToast('Through the entrance, find the red-railed stairs and climb to the lookout.', 6);
  } else if (stage === 'complete') {
    beacon.clear();
    hud.showToast('Abeokuta Lookout Trail complete!', 6);
  }
}

function updateAbeokutaTrail(position) {
  if (!abeokutaStage || abeokutaStage === 'complete' || aerial.state.active || activeVehicle) return;
  const target = abeokutaStage === 'market' ? ABEOKUTA_ROUTE : abeokutaStage === 'gate' ? OLUMO_GATE : OLUMO;
  const point = latLngToLocal(target.lat, target.lng, terrain.origin);
  if (abeokutaStage === 'market' && Math.hypot(position.x - point.x, position.z - point.z) < 62) {
    setAbeokutaStage('gate');
  } else if (abeokutaStage === 'gate' && Math.hypot(position.x - point.x, position.z - point.z) < 26) {
    setAbeokutaStage('stairs');
  } else if (abeokutaStage === 'gate') {
    const next = ABEOKUTA_WALK[abeokutaTurn];
    if (!next) return;
    const turn = latLngToLocal(next.lat, next.lng, terrain.origin);
    if (Math.hypot(position.x - turn.x, position.z - turn.z) < 19) {
      abeokutaTurn++;
      beacon.set(ABEOKUTA_WALK[abeokutaTurn] ?? { ...OLUMO_GATE, arrivalRadius: 0 });
    }
  } else if (abeokutaStage === 'stairs') {
    const [x, , z] = OLUMO_CLIMB.at(-1);
    const summitX = point.x + x;
    const summitZ = point.z + z;
    const support = heroLandmarks.sampleWalkableHeight(summitX, summitZ, position.y + 1.5);
    if (Math.hypot(position.x - summitX, position.z - summitZ) < 3
      && Number.isFinite(support) && Math.abs(position.y - support) < 1.5) {
      setAbeokutaStage('complete');
    }
  }
}
const resultPanel = document.createElement('div');
resultPanel.style.cssText = 'position:fixed;bottom:18%;left:50%;transform:translateX(-50%);z-index:20;background:#142320;color:white;padding:12px;border-radius:8px;text-align:center';
resultPanel.hidden = true;
const resultLine = document.createElement('div');
const retry = document.createElement('button');
retry.textContent = 'Fly again';
let resultRun = bridgeRun;
retry.onclick = () => triggerRealNigeriaSkyDrop(resultRun);
const share = document.createElement('a');
const runUrl = new URL(location.href);
runUrl.searchParams.set('run', bridgeRun.id);
share.href = runUrl.href;
share.textContent = 'Challenge link';
share.style.cssText = 'color:white;margin:0 12px';
share.onclick = async (event) => {
  event.preventDefault();
  try { await navigator.clipboard.writeText(runUrl.href); share.textContent = 'Link copied'; }
  catch { window.prompt('Copy challenge link', runUrl.href); }
};
const closeResult = document.createElement('button');
closeResult.textContent = 'Close';
closeResult.onclick = () => { resultPanel.hidden = true; };
const replayButton = document.createElement('button');
replayButton.textContent = 'Watch replay';
replayButton.hidden = true;
const stopReplay = document.createElement('button');
stopReplay.textContent = 'Exit replay';
stopReplay.style.cssText = 'position:fixed;top:24px;right:24px;z-index:25';
stopReplay.hidden = true;
const flightReplay = createFlightReplay({
  camera, loco, aerial, terrain,
  onRestore() {
    stopReplay.hidden = true;
    document.body.classList.remove('flight-replay');
    resultPanel.hidden = false;
    input.clear();
    _prevFocusValid = false;
    camRig.snapImmediate(loco.root.position, loco.state);
  }
});
replayButton.onclick = () => {
  if (!flightReplay.play()) return;
  resultPanel.hidden = true;
  stopReplay.hidden = false;
  document.body.classList.add('flight-replay');
  document.exitPointerLock?.();
  input.clear();
};
const _flyoverFocus = new THREE.Vector3();
const lagosFlyover = createLagosFlyover({
  camera, terrain, time, hud, triggerRealNigeriaSkyDrop
});
stopReplay.onclick = () => flightReplay.stop();
window.addEventListener('keydown', event => {
  if (event.code === 'Escape' && flightReplay.playing) {
    event.preventDefault();
    event.stopImmediatePropagation();
    flightReplay.stop();
  }
}, true);
document.body.append(stopReplay);
resultPanel.append(resultLine, retry, replayButton, share, closeResult);
document.body.append(resultPanel);

/** Live Real-Nigeria GPS Sky-Drop: streams real AWS DEM + OpenFreeMap buildings/roads/water! */
function triggerRealNigeriaSkyDrop({ id, lat, lng, dropAlt = 340, name = 'Nigeria' }) {
  flightReplay.reset();
  waterEffects.clear();
  waterActor = null;
  actorWasWet = false;
  waterTrailCooldown = 0;
  resultPanel.hidden = true;
  replayButton.hidden = true;
  const night = id === NIGHT_BRIDGE_RUN.id;
  resultRun = night ? NIGHT_BRIDGE_RUN : bridgeRun;
  runUrl.searchParams.set('run', resultRun.id);
  share.href = runUrl.href;
  share.textContent = 'Challenge link';
  const racing = id === bridgeRun.id;
  const abeokuta = id === ABEOKUTA_ROUTE.id;
  if (bridgeRunSeconds !== null || abeokutaStage || nightRun) beacon.clear();
  nightRun = null;
  abeokutaStage = null;
  bridgeRunSeconds = racing ? 0 : null;
  parkedAtLiveRoad = false;
  if (activeVehicle) exitVehicle();
  setSandboxVisibility(false);
  _prevFocusValid = false;
  terrain.setRealOrigin(lat, lng, name);
  liveTiles.activateRealNigeria(lat, lng, name);
  features.onOriginChanged();
  heroLandmarks.syncForOrigin({ lat, lng, name });
  syncActiveColliders();

  danfoSuleja.root.position.set(-5, terrain.height(-5, 6), 6);
  kekeSuleja.root.position.set(5, terrain.height(5, 6), 6);
  okadaLagos.root.visible = true;
  okadaLagos.root.position.set(-8.5, terrain.height(-8.5, 9), 9);
  executiveSedan.root.visible = false;
  luxurySuv.root.visible = true;
  luxurySuv.root.position.set(9.5, terrain.height(9.5, 9), 9);
  heli.root.position.set(14, terrain.height(14, 12), 12);
  lagoonBoat.root.visible = true;
  lagoonBoat.root.position.set(-14, terrain.height(-14, 14), 14);

  loco.root.visible = true;
  aerial.startSkyDrop({ x: 0, z: abeokuta ? -295 : 0, altitude: dropAlt, yaw: racing ? -0.69 : 0, gentle: true });
  camRig.setMode('TP', true);
  if (night) {
    time.setHour(21);
    liveTiles.warmRoute(NIGHT_BRIDGE_CHECKPOINTS);
    const gate = NIGHT_BRIDGE_CHECKPOINTS[0];
    const aim = latLngToLocal(gate.lat, gate.lng, terrain.origin);
    const yaw = Math.atan2(aim.x, aim.z);
    aerial.airVehicles.setAirCraftMode('hero');
    aerial.airVehicles.setBoostGear(1);
    aerial.startSkyDrop({ x: 0, z: 0, altitude: 22, yaw, gentle: true });
    loco.root.position.y = terrain.height(0, 0);
    aerial.startFlight({ yaw });
    camRig.state.yaw = yaw + Math.PI;
    camRig.state.pitch = 0.18;
    camRig.state.flightAimPitch = 0;
    camRig.state.intro = 0;
    camRig.snapImmediate(loco.root.position, loco.state);
    sky.update(0, time.state, loco.root.position, true);
    nightRun = { index: 0, hover: 0, reveal: 0, seconds: 0 };
    setNightCheckpoint(0);
    return;
  }
  sky.update(0, time.state, loco.root.position);
  if (racing) {
    camRig.state.yaw = aerial.state.yaw + Math.PI;
    camRig.state.pitch = 0.32;
    camRig.state.intro = 0;
    camRig.snapImmediate(loco.root.position, loco.state);
    aerial.setAerialMode('WINGSUIT');
    beacon.set(bridgeFinish);
    hud.showToast('Land at the Adekunle beacon. Bank A/D, flare S, chute Space');
    return;
  }
  camRig.snapOrbitalIntro(loco.root.position, aerial.state);
  if (abeokuta) {
    setAbeokutaStage('market');
    hud.showToast('Glide to Itoku Adire Market. Press Space to open your chute.', 5);
    return;
  }
  hud.showToast(`Live Sky-Drop over ${name} (${lat.toFixed(3)}°N, ${lng.toFixed(3)}°E)! Shift/Q: Wingsuit · Space: Chute`);
}

function returnToZumaSandbox() {
  executiveSedan.root.visible = false;
  okadaLagos.root.visible = false;
  luxurySuv.root.visible = false;
  flightReplay.reset();
  waterEffects.clear();
  waterActor = null;
  actorWasWet = false;
  waterTrailCooldown = 0;
  if (bridgeRunSeconds !== null || abeokutaStage || nightRun) beacon.clear();
  nightRun = null;
  abeokutaStage = null;
  bridgeRunSeconds = null;
  resultPanel.hidden = true;
  if (activeVehicle) exitVehicle();
  if (aerial.state.active) {
    aerial.state.active = false;
    aerial.state.mode = 'NONE';
    aerial.wingsuitGroup.visible = false;
    aerial.parachuteGroup.visible = false;
    loco.model.rotation.set(0, 0, 0);
  }
  terrain.setSandboxMode();
  liveTiles.deactivate();
  heroLandmarks.deactivate();
  life.seedSandbox();
  setSandboxVisibility(true);
  syncActiveColliders();

  loco.root.position.set(zuma.villageSpawn.x, zuma.villageSpawn.y, zuma.villageSpawn.z);
  danfoSuleja.root.position.set(zuma.villageSpawn.x - 5.5, rawTerrain.height(zuma.villageSpawn.x - 5.5, zuma.villageSpawn.z - 6.0), zuma.villageSpawn.z - 6.0);
  kekeSuleja.root.position.set(zuma.villageSpawn.x + 5.2, rawTerrain.height(zuma.villageSpawn.x + 5.2, zuma.villageSpawn.z - 5.0), zuma.villageSpawn.z - 5.0);
  heli.root.position.set(zuma.villageSpawn.x + 22.0, rawTerrain.height(zuma.villageSpawn.x + 22.0, zuma.villageSpawn.z + 12.0), zuma.villageSpawn.z + 12.0);
  lagoonBoat.root.visible = false;
  cells.primeAround(zuma.villageSpawn.x, zuma.villageSpawn.z);
  camRig.state.yaw = zuma.villageSpawn.yaw;
  camRig.state.pitch = -0.14;
  camRig.snapImmediate(loco.root.position, loco.state);
  hud.showToast('Returned to Zuma Rock & Ikeja Sandbox');
  beacon.clear();
}

const worldMap = createWorldMap({
  overlayElement: mapOverlay,
  mapContainer,
  fallbackCanvas: mapFallbackCanvas,
  elevation: terrain,
  time,
  onRealSkyDrop: (target) => triggerRealNigeriaSkyDrop(target),
  onSandboxReturn: () => returnToZumaSandbox(),
  onNavigate: (wp) => {
    if (!terrain.realMode) {
      setSandboxVisibility(false);
      terrain.setRealOrigin(9.1306, 7.2336, 'Zuma Rock · Suleja');
      liveTiles.activateRealNigeria(9.1306, 7.2336, 'Zuma Rock · Suleja');
      heroLandmarks.syncForOrigin({ lat: 9.1306, lng: 7.2336, name: 'Zuma Rock · Suleja' });
      syncActiveColliders();
      loco.root.position.set(0, terrain.height(0, 0) + 1.2, 0);
    }
    beacon.set(wp);
    hud.showToast(`🧭 Live Nigeria Route set to ${wp.name} — Press F + B to fly there!`);
  },
  onTimeChange: (delta) => {
    if (delta === 'golden') time.setHour(GOLDEN_HOUR);
    else time.setHour(time.getHour() + delta);
    sky.update(0, time.state, loco.root.position);
  },
  onHarmattanToggle: () => {
    const next = time.cycleSeason();
    sky.update(0, time.state, loco.root.position);
    weatherPanel.syncUi();
    hud.showToast(`Season: ${time.state.monthName} · ${next.toUpperCase()}`);
  }
});

viewBadgeBtn?.addEventListener('click', () => worldMap.toggle());

const HERO_SKY_STOPS = [
  { label: 'Oshodi Interchange', lat: 6.5538, lng: 3.3421, dropAlt: 300 },
  { label: 'Ikeja GRA Allen Avenue', lat: 6.6018, lng: 3.3515, dropAlt: 300 },
  { label: 'Third Mainland Bridge', lat: 6.4848, lng: 3.3962, dropAlt: 340 },
  { label: 'Lekki-Ikoyi Link Bridge', lat: 6.4472, lng: 3.4576, dropAlt: 300 },
  { label: 'Balogun Market', lat: 6.4549, lng: 3.3886, dropAlt: 280 },
  { label: 'Elegushi Beach', lat: 6.4228, lng: 3.4905, dropAlt: 280 },
];
let heroStopIdx = 0;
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
  const nearTraffic = terrain.realMode ? findNearestTrafficCar(loco.root.position) : null;
  if (nearTraffic) {
    _vehPrompt.id = 'grab-traffic';
    _vehPrompt.prompt = `Press E · Grab Passing ${nearTraffic.isOkada ? 'Boxer Okada' : nearTraffic.isKeke ? 'Yellow Maruwa' : nearTraffic.isDanfo ? 'Danfo' : 'Luxury SUV'} (GTA)`;
    return _vehPrompt;
  }
  if (terrain.realMode) return features?.cityLife?.findNearestInteractable(loco.root.position) || null;
  return zuma.findNearestInteractable(loco.root.position) || street.getActivePrompt();
}

let pedestrianWarningCooldown = 0;
let skidCooldown = 0;

function stepSimulation(dt) {
  if (flightReplay.playing) {
    flightReplay.update(dt);
    if (flightReplay.playing) {
      const position = loco.root.position;
      liveTiles.update(dt, position, null, time.state.sunIntensity);
      sky.update(dt, time.state, position, true);
      sound.update(dt, null, time.state, features.localRain);
    }
    return;
  }
  if (input.consumePhotoModeToggle() && !worldMap.isOpen()) {
    togglePhotoMode();
  }
  if (photoMode) {
    input.consumeLookDelta(_lookDelta);
    if (input.consumeChuteToggle()) snapPhotoDownload();
    const focusPos = activeVehicle ? activeVehicle.root.position : loco.root.position;
    camRig.updatePhotoOrbit(dt, focusPos, _lookDelta, input.state);
    hud.update(dt, _hudState);
    return;
  }
  if (features?.wardrobeRoom?.isOpen) {
    input.consumeLookDelta(_lookDelta);
    if (features.wardrobeRoom.autoSpin && Math.abs(_lookDelta.x) < 1) {
      camRig.state.yaw += dt * 0.45;
    }
    loco.update(dt, _wardrobeIdle, camRig.state.yaw);
    camRig.updatePhotoOrbit(dt, loco.root.position, _lookDelta, _wardrobeIdle);
    hud.update(dt, _hudState);
    return;
  }
  if (input.consumeMapToggle()) {
    worldMap.toggle();
  }
  if (input.consumeWeatherPanelToggle()) {
    weatherPanel.toggle();
  }
  if (input.consumeWeatherCycle()) {
    const next = time.cycleSeason();
    weatherPanel.syncUi();
    hud.showToast(`Season: ${time.state.monthName} · ${next.toUpperCase()}`);
  }
  if (input.state.timeScrubDir !== 0) {
    time.setHour(time.getHour() + input.state.timeScrubDir * dt * 4.5);
  }
  if (worldMap.isOpen()) {
    worldMap.update(dt, loco.root.position, camRig.state.yaw);
    return;
  }
  if (features?.photoMode?.isActive) { features.photoMode.update(dt); return; }

  if (input.consumeToggleView()) {
    camRig.toggleMode();
    if (activeVehicle || aerial.state.active) {
      hud.showToast(camRig.state.mode === 'FP' ? 'Cockpit / Helmet First-Person View (V)' : 'Third-Person Chase View (V)');
    }
  }
  if (input.consumeHeroHop()) {
 heroStopIdx = (heroStopIdx + 1) % HERO_SKY_STOPS.length;
 const hs = HERO_SKY_STOPS[heroStopIdx];
 triggerRealNigeriaSkyDrop({ lat: hs.lat, lng: hs.lng, dropAlt: hs.dropAlt, name: hs.label });
 hud.showToast('Sky-drop over ' + hs.label + ' - J for next hero zone!');
}
if (input.consumeTeleport()) {
    if (terrain.realMode) returnToZumaSandbox();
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
      } else if (terrain.realMode) {
        const grabCar = findNearestTrafficCar(loco.root.position);
        if (grabCar) {
          const picked = grabCar.isOkada ? okadaLagos : grabCar.isKeke ? kekeSuleja : grabCar.isDanfo ? danfoSuleja : luxurySuv;
          picked.root.visible = true;
          picked.root.position.set(grabCar.root.position.x, terrain.height(grabCar.root.position.x, grabCar.root.position.z), grabCar.root.position.z);
          picked.root.rotation.y = grabCar.root.rotation.y || 0;
          grabCar.speed = 0;
          enterVehicle(picked);
          hud.showToast(`🔥 Hopped into ${picked.name}! Hit Shift+1/2 for a Lagos Street Race!`);
        } else {
        const venue = features?.cityLife?.findNearestInteractable(loco.root.position);
        if (venue) {
          hud.showToast(venue.reply, 4.5);
          // Fun activities at hero zones: E starts a game matching the venue type.
          const v = venue.venue || {};
          if (v.style === 'motor-park') features?.miniGames?.startGame?.('danfo-rush');
          else if (v.style === 'beach') features?.miniGames?.startGame?.('jetski-slalom');
          else if (v.style === 'market') features?.miniGames?.startGame?.('landmark-hunt');
          else if (v.style === 'pleasure-park' || v.style === 'park') features?.miniGames?.startGame?.('football-rush');
          else if (v.style === 'airport' || v.style === 'billboard') features?.miniGames?.startGame?.('sky-rings');
        }
        }
      } else {
        const item = zuma.findNearestInteractable(loco.root.position) || street.triggerInteract(loco.root.position);
        if (item) hud.showToast(item.reply);
      }
    }
  }

  const toggleFly = input.consumeFlyToggle();
  const toggleWingsuit = input.consumeWingsuitToggle();
  const toggleChute = input.consumeChuteToggle();
  input.consumeLookDelta(_lookDelta);

  // Press F anytime on the ground or in mid-air to launch/toggle Charlie-style Power-Boost Flight!
  if (toggleFly && !activeVehicle) {
    if (!aerial.state.active) {
      aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
      camRig.setMode('TP', true);
      hud.showToast('Power-Boost Flight engaged! Hold Shift for Sonic Boost · Space/C to Climb/Dive · F to land');
    } else if (aerial.state.mode !== 'FLIGHT') {
      aerial.setAerialMode('FLIGHT');
      hud.showToast('Power-Boost Flight engaged! Hold Shift for Sonic Boost');
    } else if (aerial.state.agl < 18) {
      const gy = terrain.height(loco.root.position.x, loco.root.position.z);
      loco.root.position.y = Math.max(gy, loco.root.position.y - 1.2);
      aerial.update(0.016, { descend: true });
      camRig.snapImmediate(loco.root.position, loco.state);
      hud.showToast('Touchdown!');
    } else {
      aerial.setAerialMode('FREEFALL');
      hud.showToast('Flight disengaged — Freefall!');
    }
  }

  if (nightRun && !aerial.state.active) updateNightRun(0);
  if (featureSolidsDirty) syncActiveColliders();
  syncDynamicActors({
    playerPos: loco.root.position,
    playerOnFoot: !activeVehicle && !aerial.state.active,
    vehicles,
    traffic: features?.liveTraffic?.activeVehicles,
    npcs: life.npcs,
    assignedNpcs: features?.assignedLife?.solidNpcs,
    animals: features?.wildlife?.streetAnimals
  });

  pedestrianWarningCooldown = Math.max(0, pedestrianWarningCooldown - dt);
  skidCooldown = Math.max(0, skidCooldown - dt);
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v.root.visible) continue;
    v.update(dt, v === activeVehicle ? input.state : null);
    if (v !== activeVehicle) continue;
    if (v.state.impactStrength >= 2) sound.playVehicleImpact(v.state.impactStrength);
    if (v.state.impactStrength >= 4 && skidCooldown === 0) {
      const p = v.root.position;
      const yaw = v.root.rotation.y;
      const x = p.x - Math.sin(yaw) * 0.8;
      const z = p.z - Math.cos(yaw) * 0.8;
      loco.emitLandingBurst(x, terrain.height(x, z), z, 7);
      skidCooldown = 0.35;
    }
    if (v.state.pedestrianHit && pedestrianWarningCooldown === 0) {
      hud.showToast('Easy! Watch for pedestrians.', 2.5);
      sound.playTrafficHorn(4, 2);
      pedestrianWarningCooldown = 4;
    }
    loco.updateDust(dt);
  }

  if (aerial.state.active) {
    if (toggleWingsuit && (aerial.state.mode !== 'FLIGHT' || input.state.lastWingsuitCode === 'KeyQ')) {
      const next = aerial.state.mode === 'WINGSUIT' ? 'FREEFALL' : 'WINGSUIT';
      aerial.setAerialMode(next);
      hud.showToast(next === 'WINGSUIT' ? 'Wingsuit deployed! Bank with A/D, dive/flare with W/S' : 'Wingsuit tucked — Freefall!');
    }
    if (toggleChute && aerial.state.mode !== 'FLIGHT') {
      const next = aerial.state.mode === 'CHUTE' ? 'WINGSUIT' : 'CHUTE';
      aerial.setAerialMode(next);
      hud.showToast(next === 'CHUTE' ? 'Parachute deployed!' : 'Cut away — Wingsuit!');
    }
    if (bridgeRunSeconds !== null) bridgeRunSeconds += dt;
    aerial.update(dt, input.state, camRig.state.flightAimPitch, time.state.windStrength);
    if (nightRun) updateNightRun(dt);
    if (aerial.state.active) {
      camRig.updateAerial(dt, loco.root.position, aerial.state, _lookDelta, nightRun?.reveal);
    } else {
      camRig.snapImmediate(loco.root.position, loco.state);
      if (bridgeRunSeconds !== null) {
        const gps = {};
        localToLatLng(loco.root.position.x, loco.root.position.z, terrain.origin, gps);
        const miss = Math.round(Math.hypot((gps.lat - bridgeFinish.lat) * 111320, (gps.lng - bridgeFinish.lng) * 110610));
        resultLine.textContent = (miss <= 30 ? 'On target' : 'Touchdown') + ' | ' + miss + ' m from finish | ' + bridgeRunSeconds.toFixed(1) + ' s';
        bridgeRunSeconds = null;
        beacon.clear();
        resultPanel.hidden = false;
      }
      hud.showToast(terrain.realMode ? `Touchdown in ${terrain.origin.name}!` : 'Touchdown!');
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

  const inFlyover = lagosFlyover.active && lagosFlyover.update(dt, _flyoverFocus);
  const focusPos = inFlyover ? _flyoverFocus : (activeVehicle ? activeVehicle.root.position : loco.root.position);
  updateAbeokutaTrail(focusPos);
  time.update(dt);

  if (_prevFocusValid && dt > 0) {
    const invDt = 1 / dt;
    _focusVel.x = (focusPos.x - _prevFocus.x) * invDt;
    _focusVel.y = (focusPos.y - _prevFocus.y) * invDt;
    _focusVel.z = (focusPos.z - _prevFocus.z) * invDt;
  } else {
    _focusVel.x = 0;
    _focusVel.y = 0;
    _focusVel.z = 0;
    _prevFocusValid = true;
  }
  _prevFocus.copy(focusPos);

  if (terrain.realMode) {
    liveTiles.update(dt, focusPos, _focusVel, time.state.sunIntensity);
    heroLandmarks.update(dt);
  } else {
    cells.update(dt, focusPos);
    street.update(dt, focusPos);
    zuma.update(dt, focusPos);
  }
  sky.update(dt, time.state, focusPos, terrain.realMode);
  life.update(dt, focusPos, activeVehicle);
  windGrass.update(dt, focusPos, aerial.state.active, time.state.windStrength);
  features.update(dt, focusPos, _focusVel);
  weather.update(dt, focusPos, time.state, features.localRain);
  const onBridgeNow = Boolean(terrain.realMode && terrain.isBridgeAt?.(focusPos.x, focusPos.z));
  sound.update(dt, aerial.state, time.state, features.localRain, Boolean(nightRun), onBridgeNow);
  sound.updateVehicleEngine?.(activeVehicle);
  if (terrain.realMode) {
    const actor = activeVehicle || loco;
    const p = actor.root.position;
    const waterY = terrain.waterSurfaceAt?.(p.x, p.z) ?? -Infinity;
    const inWater = Number.isFinite(waterY) && (activeVehicle
      ? p.y < waterY + (actor === lagoonBoat ? 0.42 : 0.08)
      : aerial.state.active ? p.y < waterY + 0.12 : loco.state.inWater);
    const speed = activeVehicle ? Math.abs(actor.state.speed) : Math.hypot(loco.state.vel.x, loco.state.vel.z);
    const wetStroke = inWater && speed > (actor === lagoonBoat ? 3.5 : 0.7);
    waterTrailCooldown = Math.max(0, waterTrailCooldown - dt);
    if (inWater && (actor !== waterActor || !actorWasWet)) {
      waterEffects.splash(p.x, waterY, p.z, Math.min(1.8, 0.75 + speed * 0.07));
      waterTrailCooldown = 0.2;
    } else if (wetStroke && waterTrailCooldown === 0) {
      waterEffects.splash(p.x, waterY, p.z, actor === lagoonBoat ? 1.15 : 0.62, false);
      waterTrailCooldown = actor === lagoonBoat ? 0.2 : 0.36;
    }
    waterActor = actor;
    actorWasWet = inWater;
    waterEffects.update(dt);
  }
  if (!activeVehicle && !aerial.state.active && loco.state.grounded) {
    if (loco.state.enteredWater) {
      sound.playFootstep?.('wet', true);
      _footstepAccum = 0;
    }
    const moveSpd = Math.hypot(loco.state.vel?.x || 0, loco.state.vel?.z || 0);
    if (moveSpd > 0.6) {
      _footstepAccum += dt * moveSpd;
      const stride = moveSpd > 5.5 ? 2.4 : 1.75;
      if (_footstepAccum >= stride) {
        _footstepAccum = 0;
        const surf = loco.state.inWater || features.localRain > 0.25 ? 'wet' : onBridgeNow ? 'bridge' : (terrain.realMode && terrain.isPavedAt?.(focusPos.x, focusPos.z)) ? 'asphalt' : 'dirt';
        sound.playFootstep?.(surf, moveSpd > 5.5);
      }
    }
  }
  weatherPanel.update();
  worldMap.update(dt, focusPos, camRig.state.yaw);

  _hudState.activePrompt = activeInteractable();
  _hudState.cameraMode = activeVehicle ? 'CHASE' : camRig.state.mode;
  _hudState.fpBlend = activeVehicle ? 0 : camRig.state.fpBlend;
  _hudState.aerialState = aerial.state;
  _hudState.rainW = time.state?.seasonWeights?.rainy || 0;
  _hudState.rainGear = (features?.wardrobe?.loadout?.cloth === 'raincoat');
  _hudState.waypoint = null;
  _hudState.playerGps = null;
  _hudState.playerSpeed = Math.hypot(_focusVel.x, _focusVel.z);
  _hudState.camera = camera;
  if (terrain.realMode || beacon.state.active) {
    localToLatLng(focusPos.x, focusPos.z, terrain.origin, _playerGps);
    if (terrain.realMode) _hudState.playerGps = _playerGps;
    if (beacon.state.active) {
      beacon.update(dt, focusPos, _playerGps.lat, _playerGps.lng);
      if (beacon.state.arrived) {
        beacon.state.arrived = false;
        hud.showToast(`🎯 Arrived at ${beacon.state.name}!`, 4.5);
      } else if (beacon.state.active) {
        _hudState.waypoint = beacon.state;
      }
    }
  }
  _hudState.playerPos = focusPos;
  hud.update(dt, _hudState);
}

const features = createFeaturesHub({
  scene, rendererCore, debug, liveTiles, heroLandmarks, terrain, rig, loco, aerial, camRig, time, hud, vehicles, sandboxRoads: street.roadSegments, sound,
  onSolidsChanged: () => { featureSolidsDirty = true; },
  triggerRealNigeriaSkyDrop, garageVehicles, summonGarageVehicle, getActiveVehicle: () => activeVehicle, isRafPaused: () => rafPaused
});
appendFeatureColliders = features.appendStaticColliders;

cells.primeAround(loco.root.position.x, loco.root.position.z);
street.update(0, loco.root.position);
sky.update(0, time.state, loco.root.position);
windGrass.populateAround(loco.root.position.x, loco.root.position.z);
loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
camRig.snapImmediate(loco.root.position, loco.state);

const CANONICAL_VIEWS = [
  { name: 'zuma-from-village', pos: zuma.villageSpawn, yaw: 0, pitch: -0.14, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'wingsuit-over-zuma', pos: { x: ZUMA_ANCHOR.x + 120, z: ZUMA_ANCHOR.z + 360 }, yaw: 3.35, dropAlt: 220, bank: 0.45, hour: 17.5, harmattan: false, skyMode: 'WINGSUIT' },
  { name: 'chute-landing-suleja', pos: { x: zuma.villageSpawn.x + 24, z: zuma.villageSpawn.z + 45 }, yaw: 3.14, dropAlt: 65, hour: 17.5, harmattan: false, skyMode: 'CHUTE' },
  { name: 'zuma-from-3km', pos: { x: ZUMA_ANCHOR.x, z: ZUMA_ANCHOR.z + 2950 }, yaw: 0, pitch: 0.04, hour: 17.5, harmattan: false, mode: 'TP' },
  { name: 'lagos-street-tp', pos: street.streetSpawn, yaw: street.streetSpawn.yaw, pitch: 0.12, hour: 17.5, harmattan: false, mode: 'TP' },
 { name: 'oshodi-hero-zone', heroGps: { lat: 6.5538, lng: 3.3421, name: 'Oshodi Interchange' }, yaw: 0.4, pitch: 0.18, hour: 17.5, harmattan: false, mode: 'TP' },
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
  life,
  windGrass,
  features,
  cells,
  street,
  zuma,
  rig,
  loco,
  camRig,
  aerial,
  worldMap,
  liveTiles,
  beacon,
  vehicles,
  danfoSuleja,
  kekeSuleja,
  allColliders: activeColliders,
  spawnHill,
  canonicalViews: CANONICAL_VIEWS,
  getActiveVehicle: () => activeVehicle,
  enterVehicle,
  exitVehicle,
  triggerSkyDrop,
  triggerRealNigeriaSkyDrop,
  returnToZumaSandbox,
  activeInteractable,
  stepSimulation,
  setSpeedOverride: (m) => { speedOverride = m; },
  getRafPaused: () => rafPaused,
  setRafPaused: (p) => { rafPaused = Boolean(p); }
});

const _urlParams = new URLSearchParams(location.search);
const requestedRun = _urlParams.get('run');
if (requestedRun === bridgeRun.id) triggerRealNigeriaSkyDrop(bridgeRun);
else if (requestedRun === NIGHT_BRIDGE_RUN.id) triggerRealNigeriaSkyDrop(NIGHT_BRIDGE_RUN);
else if (requestedRun === ABEOKUTA_ROUTE.id) triggerRealNigeriaSkyDrop(ABEOKUTA_ROUTE);
else if (_urlParams.has('lat') && _urlParams.has('lng')) {
  const lat = parseFloat(_urlParams.get('lat'));
  const lng = parseFloat(_urlParams.get('lng'));
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const spotName = _urlParams.get('name') || 'Shared Naija Spot';
    const hr = parseFloat(_urlParams.get('hour'));
    if (Number.isFinite(hr)) time.setHour(hr);
    triggerRealNigeriaSkyDrop({ lat, lng, dropAlt: 220, name: spotName });
  }
}

let slowMo = false;
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyT' && !e.ctrlKey && !e.altKey) {
    slowMo = !slowMo;
    hud.showToast(slowMo ? '⏱️ Cinematic Slow-Mo (0.25×) — Press T to resume' : '▶ Normal Speed');
  } else if (e.code === 'KeyF' && e.shiftKey) {
    lagosFlyover.toggle();
  } else if (e.code === 'Escape' && lagosFlyover.active) {
    lagosFlyover.stop();
  } else if (e.code === 'KeyL' && e.shiftKey) {
    // Sync game sun/moon to real live Nigeria time (WAT = UTC+1)
    const wat = new Date(Date.now() + 3600000);
    const liveH = wat.getUTCHours() + wat.getUTCMinutes() / 60;
    time.setHour(liveH);
    hud.showToast(`🕐 Live Lagos Time (WAT): ${String(wat.getUTCHours()).padStart(2, '0')}:${String(wat.getUTCMinutes()).padStart(2, '0')}`);
  } else if (e.code === 'KeyU' && e.shiftKey && terrain.realMode && terrain.origin) {
    const p = activeVehicle ? activeVehicle.root.position : loco.root.position;
    const g = localToLatLng(p.x, p.z, terrain.origin, {});
    const shareUrl = `${location.origin}${location.pathname}?lat=${g.lat.toFixed(5)}&lng=${g.lng.toFixed(5)}&hour=${time.getHour().toFixed(1)}&name=${encodeURIComponent(terrain.origin.name || 'Lagos')}`;
    navigator.clipboard?.writeText(shareUrl).then(
      () => hud.showToast('🔗 Share My Spot link copied! Send it to friends!'),
      () => hud.showToast(`🔗 ${shareUrl}`)
    );
  }
});

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  if (rafPaused) {
    lastTime = now;
    return;
  }
  const rawDt = Math.max(0.001, (now - lastTime) / 1000);
  lastTime = now;
  // smoothed: ignore huge tab-switch gaps so physics never explodes on return
  const dt = Math.min(MAX_DT, rawDt) * (slowMo ? 0.25 : 1.0);

  const jsStart = performance.now();
  stepSimulation(dt);
  const jsMs = performance.now() - jsStart;
  if (!worldMap.isOpen()) rendererCore.update();

  debug.recordFrame(jsMs);
  debug.update(dt, activeVehicle ? activeVehicle.root.position : loco.root.position, time.state);
}

requestAnimationFrame(animate);
