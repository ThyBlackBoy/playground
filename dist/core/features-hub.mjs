// Unified coordinator for the 10 Charlie Expansion Features.
//
// Keeps dist/main.mjs lean and well under the 700-line ceiling while wiring:
//  1. First-Person Cockpit / Flight Helmet HUD (V in vehicle/flight)
//  2. Dynamic Night City Lights & Vehicle Headlights
//  3. Walkable & Drivable Bridges + Overhead Pedestrian Footbridges
//  4. Character Wardrobe & Outfits (O key + Phone)
//  5. Sky-Ring Aerial Time Trials & Personal-Best Ghost Trail
//  6. Interactive Street Props (kickable footballs, cones, swaying umbrellas)
//  7. In-Game Naija Phone & Procedural Afrobeats Radio (N key)
//  8. Ground Snow Accumulation & Wet Rain Puddles (shader uniforms)
//  9. Extra Authored Nigerian Landmarks & Wildlife (Olumo, Obudu, Idanre, Yankari, BRT/Ferry)
// 10. IndexedDB Save/Load & GPS Bookmarks (Check #7)

import { updateEnvironmentUniforms, updateRoadWetness, getMaterialCount, ENVIRONMENT_UNIFORMS } from './renderer.mjs';
import { createPersistence } from './persistence.mjs';
import { createQualityManager } from './quality.mjs';
import { createNightLights } from '../world/night-lights.mjs';
import { createWeatherFronts } from '../world/weather-fronts.mjs';
import { createLiveTrafficAndProps } from '../world/live-traffic.mjs';
import { createBridges } from '../world/bridges.mjs';
import { createWardrobe } from '../char/wardrobe.mjs';
import { createWardrobeRoom } from '../ui/wardrobe-room.mjs';
import { createSkyRings } from '../world/sky-rings.mjs';
import { createStreetProps } from '../world/street-props.mjs';
import { createExtraNigerianLandmarks } from '../world/landmarks/nigeria-extra.mjs';
import { createCityLifeVenues } from '../world/city-life-venues.mjs';
import { createRoadsideSpeakers } from '../world/roadside-speakers.mjs';
import { createRadio } from '../audio/radio.mjs';
import { createNaijaPhone } from '../ui/phone.mjs';
import { createLiveMinimap } from '../ui/minimap.mjs';
import { createProfilerOverlay } from '../ui/profiler.mjs';
import { createPhotoMode } from '../ui/photo-mode.mjs';
import { createBuildingInterior } from '../world/building-interior.mjs';
import { createMultiplayer } from './multiplayer.mjs';
import { createMobileControls } from '../ui/mobile-controls.mjs';
import { createWildlifeAndNature, computeNigerianSeasonLush } from '../world/wildlife.mjs';
import { createMiniGames } from '../world/minigames.mjs';
import { createGlbWorldDressings } from '../world/glb-assets.mjs';
import { createContactShadows } from '../world/contact-shadows.mjs';
import { createPhotoreal3DTiles } from '../world/photoreal-3d-tiles.mjs';
import { createCharlieAerialPack } from '../world/charlie-aerial-pack.mjs';
import { createNaijaLivingPack } from '../world/naija-living-pack.mjs';
import { createNaijaGameplayPack } from '../world/naija-gameplay-pack.mjs';
import { createNaijaVehicleAndLifePack } from '../world/naija-vehicle-pack.mjs';
import { createAtmospherePack } from '../world/exp-atmosphere-pack.mjs';
import { createCulturePack } from '../world/exp-culture-pack.mjs';
import { createNaijaAssignedLife } from '../world/naija-assigned-life.mjs';
import { createIwajuPack } from '../world/iwaju-pack.mjs';
import { createRpgPack } from '../world/exp-rpg-pack.mjs';
import { createControlsPack } from '../world/exp-controls-pack.mjs';
import { createEnvironmentPhysics } from '../world/env-physics.mjs';
import { createLagoonBoatsAndFlags } from '../world/lagoon-boats.mjs';
import { createLagosLifeHustle } from '../world/lagos-life-hustle.mjs';
import { createNaijaSocialRace } from '../world/naija-social-race.mjs';
import { createClipRecorder } from '../ui/clip-recorder.mjs';
import { createStreetVendors } from '../world/street-vendors.mjs';
import { createStudioAvatarController } from '../char/studio-avatar.mjs';
import { localToLatLng } from '../world/geo.mjs';

export function createFeaturesHub({
  scene,
  rendererCore,
  debug,
  liveTiles,
  heroLandmarks,
  terrain,
  rig,
  loco,
  aerial,
  camRig,
  time,
  hud,
  vehicles,
  sandboxRoads,
  sound,
  onSolidsChanged,
  triggerRealNigeriaSkyDrop,
  garageVehicles,
  summonGarageVehicle,
  getActiveVehicle,
  isRafPaused
}) {
  const persistence = createPersistence();
  const quality = createQualityManager({
    rendererCore,
    onChange: (preset) => {
      liveTiles?.applyQualityBudget?.();
      hud.showToast(`Graphics Quality: ${preset.label}`);
    }
  });
  liveTiles?.setQualityGetter?.(() => quality.get());
  const radio = createRadio();
  const nightLights = createNightLights({ scene, terrain });
  const weatherFronts = createWeatherFronts({ scene });
  const liveTraffic = createLiveTrafficAndProps({
    scene, terrain, onSolidsChanged,
    onHorn: (pos, index) => sound.playTrafficHorn(loco.root.position.distanceTo(pos), index)
  });
  const bridges = createBridges({ scene, terrain });
  const extraLandmarks = createExtraNigerianLandmarks({ scene, terrain });
  const cityLife = createCityLifeVenues({ scene, terrain });
  const roadsideSpeakers = createRoadsideSpeakers({ scene, cityLife, sound });
  const streetProps = createStreetProps({ scene, terrain });
  const wildlife = createWildlifeAndNature({ scene, terrain });
  const contactShadows = createContactShadows({ scene, terrain });
  const photoreal3D = createPhotoreal3DTiles({
    scene,
    camera: rendererCore.camera,
    renderer: rendererCore.renderer,
    terrain,
    onToast: (msg) => hud.showToast(msg)
  });
  const gameplayPack = createNaijaGameplayPack({ scene, terrain, onToast: (msg, d) => hud.showToast(msg, d) });
  const lagoonBoats = createLagoonBoatsAndFlags({ scene, terrain, onClaim: (ev) => gameplayPack.award(ev) });
  const lagosHustle = createLagosLifeHustle({ scene, terrain, gameplayPack, rendererCore, getActiveVehicle, onToast: (msg, d) => hud.showToast(msg, d) });
  const socialRace = createNaijaSocialRace({ scene, terrain, gameplayPack, onToast: (msg, d) => hud.showToast(msg, d) });
  const clipRecorder = createClipRecorder({ canvas: rendererCore?.renderer?.domElement, onToast: (msg, d) => hud.showToast(msg, d) });
  const aerialPack = createCharlieAerialPack({
    scene, camera: rendererCore.camera, aerial, loco, terrain,
    onToast: (msg, d) => hud.showToast(msg, d),
    onScore: (ev) => gameplayPack.award(ev)
  });
  const livingPack = createNaijaLivingPack({ scene, terrain, onThunder: (delay) => sound.triggerThunder(delay) });
  const vehiclePack = createNaijaVehicleAndLifePack({
    scene, camRig, terrain, getActiveVehicle,
    onToast: (msg, d) => hud.showToast(msg, d),
    onStateVisit: (st) => gameplayPack.recordStateVisit(st)
  });
  const atmospherePack = createAtmospherePack({ scene, terrain, onToast: (msg, d) => hud.showToast(msg, d) });
  const culturePack = createCulturePack({ scene, terrain });
  const assignedLife = createNaijaAssignedLife({
    scene,
    terrain,
    liveTiles,
    gameplayPack,
    getActiveVehicle,
    onSolidsChanged,
    onToast: (msg, d) => hud.showToast(msg, d)
  });
  const iwajuPack = createIwajuPack({
    scene,
    terrain,
    loco,
    aerial,
    camRig,
    gameplayPack,
    triggerRealNigeriaSkyDrop,
    onToast: (msg, d) => hud.showToast(msg, d)
  });
  const rpgPack = createRpgPack({ scene, terrain, gameplayPack, aerial, onToast: (msg, d) => hud.showToast(msg, d) });
  const streetVendors = createStreetVendors({
    scene, terrain, liveTiles, gameplayPack,
    onToast: (msg) => hud.showToast(msg)
  });
  const controlsPack = createControlsPack({ aerial, camRig, loco, vehicles, time, terrain, onToast: (msg, d) => hud.showToast(msg, d) });
  const envPhysics = createEnvironmentPhysics({ scene, terrain, loco, vehicles, getActiveVehicle });
  const studioAvatar = createStudioAvatarController({ loco, aerial, onToast: (msg) => hud.showToast(msg) });
  const glbDressings = createGlbWorldDressings({ scene, terrain, onSolidsChanged });
  glbDressings.populateAround(loco.root.position.x, loco.root.position.z, false);
  const mobileControls = createMobileControls({
    aerial,
    camRig,
    loco,
    getActiveVehicle,
    onToast: (msg) => hud.showToast(msg)
  });
  const minimap = createLiveMinimap({
    onOpenFullMap: () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }))
  });
  const profiler = createProfilerOverlay({
    quality,
    photoreal3D,
    gameplayPack,
    aerialPack,
    vehiclePack,
    atmospherePack,
    assignedLife,
    rpgPack,
    controlsPack,
    iwajuPack,
    studioAvatar,
    time,
    getRenderStats: () => ({ ...(debug?.getStats?.() || {}), materialCount: getMaterialCount() }),
    getTileStats: () => liveTiles?.getStats?.() || {},
    onQualityChanged: (preset) => hud.showToast(`Graphics Quality: ${preset.label}`)
  });
  const interior = createBuildingInterior({ scene, loco, camRig, hud });
  const photoMode = createPhotoMode({
    camera: rendererCore?.camera,
    rendererCore,
    onToast: (msg) => hud.showToast(msg)
  });

  // Swap terrain.height ONLY when real-mode bridges actually exist (zero overhead in sandbox!)
  const rawTerrainHeight = terrain.height;
  function bridgeAwareHeight(x, z) {
    const base = rawTerrainHeight(x, z);
    const refY = loco && loco.root ? loco.root.position.y + 1.5 : base + 20;
    const deck = bridges.sampleDeckHeight(x, z, refY);
    return Math.max(base, deck, heroLandmarks.sampleWalkableHeight(x, z, refY));
  }

  const wardrobe = createWardrobe({
    rig,
    aerial,
    onSelect: (outfit, loadout, notify) => {
      persistence.save({ outfit: outfit.id, loadout });
      if (notify) hud.showToast(`Wearing ${outfit.name}`);
    }
  });

  const wardrobeRoom = createWardrobeRoom({
    wardrobe,
    aerial,
    camRig,
    loco,
    onToast: (msg) => hud.showToast(msg),
    canOpen: () => {
      if (aerial.state.active || getActiveVehicle?.()) {
        hud.showToast('Step onto the ground before opening the wardrobe');
        return false;
      }
      return true;
    }
  });

  const skyRings = createSkyRings({
    scene,
    terrain,
    onRingPass: (idx, total, sec) => {
      radio.playRingChime(idx);
      hud.showToast(`Ring ${idx}/${total} · ${sec.toFixed(1)}s`);
    },
    onCourseComplete: (courseId, sec) => {
      radio.playRingChime(8);
      const isPB = persistence.recordRingTime(courseId, sec);
      hud.showToast(`Course Complete (${courseId}): ${sec.toFixed(2)}s${isPB ? ' — NEW PERSONAL BEST!' : ''}`);
    }
  });

  const _gpsTmp = { lat: 6.4281, lng: 3.4219 };
  let phone = null;
  const multiplayer = createMultiplayer({
    scene,
    terrain,
    getLocalOrigin: () => (terrain.realMode ? terrain.origin : null),
    onRemoteChange: () => phone?.refresh?.(),
    onChatMessage: (msg) => {
      if (msg && msg.body) hud.showToast(`💬 ${msg.sender_name}: ${msg.body}`);
      phone?.notifyChat?.();
    }
  });

  function spawnWatercraftAtPlayer(mode = 'jetski') {
    const boat = Array.isArray(vehicles) ? vehicles.find((v) => v && typeof v.setCraftMode === 'function') : null;
    if (!boat) {
      hud.showToast('Watercraft unavailable in this mode.');
      return;
    }
    boat.setCraftMode(mode);
    const p = loco.root.position;
    const yaw = loco.root.rotation.y || 0;
    const sx = p.x + Math.sin(yaw) * 4.5;
    const sz = p.z + Math.cos(yaw) * 4.5;
    boat.root.position.set(sx, terrain.height(sx, sz) + 0.12, sz);
    boat.root.rotation.y = yaw;
    if (aerial.state.active) aerial.exitFlight();
    hud.showToast(`${boat.name} deployed right ahead! Press E to ride.`);
  }

  function startSkyRingsTrial() {
    const p = loco.root.position;
    skyRings.startCourseAtPlayer(p);
    if (!aerial.state.active) {
      aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
      camRig.setMode('TP', true);
    }
    hud.showToast('Sky-Ring Time Trial active! Fly through the golden rings!');
  }

  const miniGames = createMiniGames({
    scene,
    terrain,
    triggerRealNigeriaSkyDrop,
    onSpawnWatercraft: spawnWatercraftAtPlayer,
    onStartRings: startSkyRingsTrial,
    hud
  });

  phone = createNaijaPhone({
    garageVehicles,
    summonGarageVehicle,
    radio,
    wardrobe,
    persistence,
    skyRings,
    aerial,
    multiplayer,
    quality,
    photoreal3D,
    gameplayPack,
    aerialPack,
    vehiclePack,
    atmospherePack,
    assignedLife,
    rpgPack,
    controlsPack,
    iwajuPack,
    studioAvatar,
    wardrobeRoom,
    time,
    miniGames: {
      games: miniGames.games,
      get activeGame() { return miniGames.activeGame; },
      startGame: (id) => miniGames.startGame(id, loco.root.position)
    },
    getCurrentGps: () => {
      if (terrain.realMode && terrain.origin) {
        const p = loco.root.position;
        localToLatLng(p.x, p.z, terrain.origin, _gpsTmp);
        return { lat: _gpsTmp.lat, lng: _gpsTmp.lng, name: terrain.origin.name };
      }
      return { lat: 9.1306, lng: 7.2336, name: 'Zuma Rock' };
    },
    onTeleportBookmark: (bm) => {
      triggerRealNigeriaSkyDrop(bm);
      hud.showToast(`Sky-Dropping into ${bm.name}…`);
    },
    onStartRings: startSkyRingsTrial,
    onSpawnWatercraft: spawnWatercraftAtPlayer,
    onEnsureCharacterVisible: () => {
      // Ensure third-person hero visibility when trying on outfits so player sees the costume change!
      if (aerial?.airVehicles) aerial.airVehicles.setAirCraftMode('hero');
      loco.root.visible = true;
      loco.model.visible = true;
      camRig.setMode('TP', true);
    },
    onToast: (msg) => hud.showToast(msg)
  });

  // Minimal Cockpit / Flight Helmet HUD reticle (only shown when V = FP inside vehicle or flight)
  const cockpitEl = document.createElement('div');
  cockpitEl.id = 'cockpitHud';
  cockpitEl.style.cssText = [
    'position:fixed', 'inset:0', 'pointer-events:none', 'z-index:5',
    'display:none', 'align-items:center', 'justify-content:center'
  ].join(';');
  cockpitEl.innerHTML = `
    <div style="width:120px;height:120px;border:2px solid rgba(242,183,5,0.75);border-radius:50%;position:relative;box-shadow:0 0 18px rgba(0,0,0,0.22);">
      <div style="position:absolute;left:50%;top:50%;width:14px;height:2px;background:#f2b705;transform:translate(-50%,-50%);"></div>
      <div style="position:absolute;left:50%;top:50%;width:2px;height:14px;background:#f2b705;transform:translate(-50%,-50%);"></div>
      <div id="cockpitReadout" style="position:absolute;bottom:-28px;left:50%;transform:translateX(-50%);white-space:nowrap;font:800 11px ui-monospace,monospace;color:#fff8ea;background:rgba(28,31,34,0.78);padding:3px 9px;border-radius:999px;border:1.5px solid #f2b705;"></div>
    </div>`;
  document.body.appendChild(cockpitEl);
  const cockpitReadout = cockpitEl.querySelector('#cockpitReadout');

  // Keyboard shortcuts:
  //  - O: Cycle 3D Nigerian costumes & outfits
  //  - B: Cycle Multi-Stage Boost Speed Gears (Sonic -> Supersonic -> Hypersonic -> Warp Mach 18)
  //  - X: Switch Mid-Air Craft (Hero Flight <-> Bush Plane <-> Supersonic Eagle Jet <-> Air Chopper)
  //  - R: Play / Next Afrobeats Song on Naija FM
  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'Escape' && wardrobeRoom.isOpen) {
      wardrobeRoom.close();
      return;
    }
    if (e.code === 'KeyC' && !aerial.state.active && !getActiveVehicle?.()) {
      wardrobeRoom.toggle();
      return;
    }
    if (e.code === 'KeyO') {
      if (aerial?.airVehicles) aerial.airVehicles.setAirCraftMode('hero');
      loco.root.visible = true;
      loco.model.visible = true;
      camRig.setMode('TP', true);
      wardrobe.cycleOutfit();
      phone.render();
    } else if (e.code === 'KeyB' && aerial?.airVehicles) {
      const g = aerial.airVehicles.cycleBoostGear();
      hud.showToast(`⚡ Speed Gear: ${g.label} (Hold Shift in Flight)`);
      phone.render();
    } else if (e.code === 'KeyX' && aerial?.airVehicles) {
      if (!aerial.state.active) {
        aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
        camRig.setMode('TP', true);
      } else if (aerial.state.mode !== 'FLIGHT') {
        aerial.setAerialMode('FLIGHT');
      }
      const m = aerial.airVehicles.cycleAirCraft();
      hud.showToast(`${m.icon} Mid-Air Switch: ${m.name} (${aerial.airVehicles.currentGear.name} Gear)`);
      phone.render();
    } else if (e.code === 'KeyR') {
      const s = radio.nextSong();
      hud.showToast(`🎵 Naija FM: "${s.title}" — ${s.artist} (${s.bpm} BPM)`);
      phone.render();
    } else if (e.code === 'KeyJ' && !aerial.state.active && !getActiveVehicle?.()) {
      const act = loco.state.actions?.AfrobeatsDance;
      if (act) {
        const playing = act.enabled && act.getEffectiveWeight() > 0.5;
        act.enabled = !playing;
        act.setEffectiveWeight(playing ? 0 : 1);
        if (!playing) act.reset().play();
        hud.showToast(playing ? 'Stopped dancing' : '💃 Afrobeats Dance! (Press J to stop)');
      }
    } else if (e.code === 'KeyI' && terrain.realMode && !aerial.state.active && !getActiveVehicle?.()) {
      const entered = interior.toggle(loco.root.position, liveTiles?.colliders, terrain.origin?.name || 'Nigerian Building');
      if (!entered && !interior.isInside) hud.showToast('Walk up to any building entrance and press I to step inside!');
    }
  });

  // Load saved profile from IndexedDB asynchronously on boot
  persistence.load().then((prof) => {
    if (prof?.loadout) wardrobe.setLoadout(prof.loadout, false);
    else if (prof?.outfit) wardrobe.setOutfitById(prof.outfit, false);
  });

  let envClock = 0;
  let envTick = 0;
  let lastOriginKey = '';
  let canonicalMode = false;
  let lastCockpitHidden = true;

  function onOriginChanged() {
    const key = terrain.realMode && terrain.origin
      ? `${terrain.origin.lat},${terrain.origin.lng}`
      : 'sandbox';
    if (key === lastOriginKey) return;
    lastOriginKey = key;
    terrain.height = rawTerrainHeight;
    bridges.rebuildForOrigin(terrain.origin);
    terrain.height = terrain.realMode ? bridgeAwareHeight : rawTerrainHeight;
    terrain.getRoadSegCount = terrain.realMode ? () => (liveTiles?.roadSegments?.length || 0) : null;
    terrain.waterSurfaceAt = terrain.realMode ? liveTiles.waterSurfaceAt : null;
    terrain.speedBumpAt = terrain.realMode ? liveTiles.speedBumpAt : null;
    terrain.isWaterAt = terrain.realMode ? liveTiles.isWaterAt : null;
    terrain.isBridgeAt = terrain.realMode ? (x, z) => bridges.sampleDeckHeight(x, z, 999) > -1e5 : null;
    terrain.isPavedAt = terrain.realMode ? (x, z) => {
      if (bridges.sampleDeckHeight(x, z, 999) > -1e5) return true;
      const segs = liveTiles?.roadSegments;
      if (!segs || segs.length === 0) return false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const hw = (s.rw || 9) * 0.72 + 2.4;
        const minX = (s.x1 < s.x2 ? s.x1 : s.x2) - hw;
        const maxX = (s.x1 > s.x2 ? s.x1 : s.x2) + hw;
        if (x < minX || x > maxX) continue;
        const minZ = (s.z1 < s.z2 ? s.z1 : s.z2) - hw;
        const maxZ = (s.z1 > s.z2 ? s.z1 : s.z2) + hw;
        if (z < minZ || z > maxZ) continue;
        const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
        const len2 = dx * dx + dz * dz;
        if (len2 < 0.01) continue;
        const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / len2));
        const px = s.x1 + dx * t - x;
        const pz = s.z1 + dz * t - z;
        if (px * px + pz * pz <= hw * hw) return true;
      }
      return false;
    } : null;
    extraLandmarks.rebuildForOrigin(terrain.origin);
    cityLife.rebuildForOrigin(terrain.origin);
    if (terrain.realMode && terrain.origin) {
      glbDressings.populateAround(0, 0, terrain.origin.lat < 6.8);
    } else {
      glbDressings.populateAround(loco.root.position.x, loco.root.position.z, false);
    }
  }

  function update(dt, focusPos, focusVel) {
    envClock += dt;
    envTick = (envTick + 1) | 0;
    const slot4 = envTick & 3;
    const dt2 = dt * 2;
    const dt4 = dt * 4;
    updateEnvironmentUniforms(time.state, envClock);
    const localStorm = weatherFronts.update(dt, focusPos, time.state, terrain.realMode);
    if (localStorm > 0.05) {
      ENVIRONMENT_UNIFORMS.uRain.value = Math.max(ENVIRONMENT_UNIFORMS.uRain.value, localStorm * 0.85);
    }
    if (!canonicalMode) updateRoadWetness(dt);
    onOriginChanged();
    liveTraffic.update(dt, focusPos, liveTiles, sandboxRoads, time.state, ENVIRONMENT_UNIFORMS.uRoadWetness.value);

    interior.update(dt);
    skyRings.update(dt, focusPos);
    controlsPack.update(dt);
    envPhysics.update(dt, focusPos, time.state, localStorm);
    studioAvatar.update(dt);
    if (!canonicalMode) {
      const gps = terrain.realMode && terrain.origin
        ? { ...localToLatLng(focusPos.x, focusPos.z, terrain.origin, _gpsTmp), place: terrain.origin.name }
        : null;
      const aerialInfo = aerial?.state?.active ? { active: true, mode: aerial.state.mode, boosting: aerial.state.boosting } : null;
const nearVenue = (!aerialInfo && terrain.realMode && cityLife?.findNearestInteractable) ? cityLife.findNearestInteractable(focusPos) : null;
const gpsRich = gps ? { ...gps, place: nearVenue?.venue?.name || gps.place } : (nearVenue?.venue ? { place: nearVenue.venue.name } : null);
multiplayer.update(dt, focusPos, loco.root.rotation.y, gpsRich, wardrobe.current?.id || 'explorer', aerialInfo);
    }
    if (!isRafPaused?.()) {
      mobileControls.update();
      // smoothed: minimap redraw at ~20Hz is plenty, saves canvas cost
      if ((envTick % 3) === 0) minimap.update(dt * 3, {
        terrain,
        focusPos,
        headingYaw: aerial.state.active ? aerial.state.yaw : camRig.state.yaw + Math.PI,
        isAerial: aerial.state.active,
        agl: aerial.state.agl || 0
      });
      profiler.update();
    }
    photoreal3D.update();
    liveTiles?.setPhotorealCoverage?.(photoreal3D.hasActiveCoverage, dt);
    const spd = focusVel ? Math.hypot(focusVel.x || 0, focusVel.z || 0) : 0;
    if (slot4 === 0) {
      bridges.setNightStrength(nightLights.update(dt4, focusPos, time.state, vehicles, liveTiles));
      contactShadows.update(focusPos, vehicles);
      aerialPack.update(dt4, focusPos);
      gameplayPack.update(dt4, focusPos, spd);
      extraLandmarks.update(dt4);
    } else if (slot4 === 1) {
      streetProps.update(dt4, focusPos, focusVel, time.state.windStrength, !canonicalMode && terrain.realMode);
      vehiclePack.update(dt4, focusPos, time.state);
      livingPack.update(dt4, focusPos, time.state);
      // Auto rain gear: yellow nylon raincoat + hood + boots when rainy season rain is heavy.
      if (time.state?.seasonWeights?.rainy > 0.35 && wardrobe?.loadout && wardrobe?.setOutfitById) {
        try {
          const cur = wardrobe.getLoadout();
          if (cur && cur.cloth !== 'raincoat' && !wardrobe._rainAuto) {
            wardrobe._rainAuto = true;
            wardrobe._prevCloth = cur.cloth;
            wardrobe.setOutfitById('raincoat', false);
            hud.showToast('Rain falling — yellow nylon raincoat auto-equipped!');
          } else if (cur && cur.cloth === 'raincoat' && time.state.seasonWeights.rainy <= 0.35 && wardrobe._rainAuto) {
            wardrobe._rainAuto = false;
            wardrobe.setOutfitById(wardrobe._prevCloth || 'explorer', false);
          }
        } catch (e) {}
      }
      cityLife.update(dt4);
      streetVendors.update(dt4, focusPos);
      roadsideSpeakers.update(dt4, focusPos);
    } else if (slot4 === 2) {
      wildlife.update(dt4, focusPos, time.state.month, vehicles, liveTraffic.activeVehicles);
      glbDressings.updateLodAround?.(focusPos);
      liveTiles?.setSeasonLush?.(computeNigerianSeasonLush(time.state.month));
      atmospherePack.update(dt4, focusPos, time.state);
      rpgPack.update(dt4, focusPos, spd, time.state);
    } else {
      miniGames.update(dt4, focusPos, aerial.state.active);
      radio.update(dt4);
      culturePack.update(dt4, focusPos);
      assignedLife.update(dt4, focusPos, time.state, localStorm);
      iwajuPack.update(dt4, focusPos, spd);
      lagoonBoats.update(dt4, focusPos);
      lagosHustle.update(dt4, focusPos);
      socialRace.update(dt4, focusPos);
    }

    // First-Person Cockpit / Flight Helmet HUD visibility (only touch DOM on change)
    const veh = getActiveVehicle ? getActiveVehicle() : null;
    const inCockpit = camRig.state.mode === 'FP' && (Boolean(veh) || (aerial.state.active && (aerial.state.mode === 'FLIGHT' || aerial.state.mode === 'WINGSUIT')));
    if (lastCockpitHidden !== !inCockpit) {
      lastCockpitHidden = !inCockpit;
      cockpitEl.style.display = lastCockpitHidden ? 'none' : 'flex';
    }
    if (inCockpit && cockpitReadout) {
      if (veh) {
        const kph = Math.round(Math.abs(veh.state.speed || 0) * 3.6);
        cockpitReadout.textContent = `COCKPIT · ${veh.state.label || 'VEHICLE'} · ${kph} KM/H`;
      } else {
        const kph = Math.round((aerial.state.airspeed || 0) * 3.6);
        const agl = Math.max(0, Math.round(aerial.state.agl || 0));
        cockpitReadout.textContent = `HELMET HUD · ${kph} KM/H · ALT ${agl}m`;
      }
    }
  }

  function setCanonicalMode(isCanonical) {
    canonicalMode = Boolean(isCanonical);
    skyRings.setCanonicalHidden(canonicalMode);
    minimap.setCanonicalHidden(canonicalMode);
    profiler.setCanonicalHidden(canonicalMode);
    weatherFronts.setCanonicalHidden(canonicalMode);
    photoMode.setCanonicalHidden(canonicalMode);
    liveTraffic.setCanonicalHidden(canonicalMode);
    wildlife.setCanonicalHidden(canonicalMode);
    contactShadows.setCanonicalHidden(canonicalMode);
    glbDressings.setCanonicalHidden(canonicalMode);
    mobileControls.setCanonicalHidden(canonicalMode);
    aerialPack.setCanonicalHidden(canonicalMode);
    livingPack.setCanonicalHidden(canonicalMode);
    gameplayPack.setCanonicalHidden(canonicalMode);
    vehiclePack.setCanonicalHidden(canonicalMode);
    atmospherePack.setCanonicalHidden(canonicalMode);
    culturePack.setCanonicalHidden(canonicalMode);
    assignedLife.setCanonicalHidden(canonicalMode);
    iwajuPack.setCanonicalHidden(canonicalMode);
    rpgPack.setCanonicalHidden(canonicalMode);
    envPhysics.setCanonicalHidden(canonicalMode);
    lagoonBoats.setCanonicalHidden(canonicalMode);
    lagosHustle.setCanonicalHidden(canonicalMode);
    socialRace.setCanonicalHidden(canonicalMode);
    streetVendors.group.visible = !canonicalMode;
    roadsideSpeakers.setVisible(!canonicalMode);
    onSolidsChanged();
    if (canonicalMode) {
      envClock = 0;
      updateEnvironmentUniforms(time.state, 0);
      ENVIRONMENT_UNIFORMS.uRoadWetness.value = 0;
      streetProps.group.visible = false;
      nightLights.group.visible = false;
      cockpitEl.hidden = true;
    }
  }

  return {
    appendStaticColliders(out) {
      assignedLife.appendColliders(out);
      cityLife.appendColliders(out);
      glbDressings.appendColliders(out);
      liveTraffic.appendColliders(out);
    },
    persistence,
    quality,
    photoreal3D,
    gameplayPack,
    aerialPack,
    vehiclePack,
    atmospherePack,
    assignedLife,
    rpgPack,
    controlsPack,
    iwajuPack,
    studioAvatar,
    time,
    profiler,
    photoMode,
    interior,
    liveTraffic,
    get localRain() { return weatherFronts.localStormIntensity; },
    radio,
    wardrobe,
    wardrobeRoom,
    skyRings,
    bridges,
    extraLandmarks,
    cityLife,
    lagoonBoats,
    lagosHustle,
    socialRace,
    streetVendors,
    roadsideSpeakers,
    clipRecorder,
    nightLights,
    streetProps,
    wildlife,
    phone,
    onOriginChanged,
    update,
    setCanonicalMode,
    dispose() {
      nightLights.dispose();
      weatherFronts.dispose();
      lagoonBoats.dispose();
      lagosHustle.dispose();
      socialRace.dispose();
      streetVendors.dispose();
      roadsideSpeakers.dispose();
      clipRecorder.dispose();
      liveTraffic.dispose();
      bridges.dispose();
      extraLandmarks.dispose();
      skyRings.dispose();
      streetProps.dispose();
      minimap.dispose();
      profiler.dispose();
      photoMode.dispose();
      interior.dispose();
    }
  };
}
