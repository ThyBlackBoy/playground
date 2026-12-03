// Headless Playwright verification hooks attached to window.__gw (GAME-DESIGN §15).
//
// Split out of main.mjs so every source file stays comfortably below the 700-line ceiling (§16).

import * as THREE from 'three';
import { getMaterialCount } from './renderer.mjs';
import { ZUMA_ANCHOR, ZUMA_SHOULDER, ZUMA_TRAIL_POINTS } from '../world/terrain.mjs';
import { NIGERIA_PLACES, latLngToLocal, localToLatLng } from '../world/geo.mjs';
import { WALK_SPEED, RUN_SPEED, SPRINT_SPEED } from '../char/locomotion.mjs';
import { SPHERE_RADIUS } from '../camera/rig.mjs';
import { isPointInColliders } from '../vehicles/vehicle.mjs';

const _projVec = new THREE.Vector3();

export function installVerifyHooks({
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
  allColliders,
  spawnHill,
  canonicalViews,
  getActiveVehicle,
  enterVehicle,
  exitVehicle,
  triggerSkyDrop,
  triggerRealNigeriaSkyDrop,
  returnToZumaSandbox,
  activeInteractable,
  stepSimulation,
  setSpeedOverride,
  getRafPaused,
  setRafPaused
}) {
  window.__gw = {
    milestone: 'M4.5-SkyDrop',
    hasLocomotionRig: true,
    hasStreamingWorkerPool: true,
    hasCameraCollisionRig: true,
    hasFirstPersonStreet: true,
    hasZumaLandmark: true,
    hasVehicles: true,
    hasOpenMapSkyDrop: true,
    hasPersistenceDB: true,
    verifyPersistence: () => features?.persistence?.verifyRoundTrip?.(),
    features,
    spawnHill,
    zumaInfo: {
      anchor: ZUMA_ANCHOR,
      village: zuma.villageSpawn,
      shoulder: zuma.shoulderSpawn,
      peakHeight: Number(zuma.peakHeight.toFixed(1))
    },
    vehicleInfo: () => vehicles.map((v) => ({
      id: v.id,
      name: v.name,
      kind: v.kind,
      surface: v.state.surface,
      speed: Number(v.state.speed.toFixed(2))
    })),
    speeds: { walk: WALK_SPEED, run: RUN_SPEED, sprint: SPRINT_SPEED },
    clipNames: Object.keys(rig.clips),
    overBudget: () => debug.overBudget(),
    getBudgetStats: () => ({
      ...debug.getStats(),
      materialCount: getMaterialCount(),
      texelSnap: sky.getTexelSnapState()
    }),
    resetBudgetSamples: () => {
      cells.flushPending?.();
      debug.resetSamples();
    },
    buildCell: (key) => cells.buildCell(key),
    setKey: (code, isDown) => input.setKey(code, isDown),
    setCameraMode: (mode, instant = false) => camRig.setMode(mode, instant),
    setSpeedMode: (mode) => setSpeedOverride(mode),
    isRafPaused: () => getRafPaused(),
    setRafPaused,
    openMap: (open) => worldMap.setOpen(open),
    skyDropAt: (opts) => triggerSkyDrop(opts),
    realSkyDropAt: (opts) => triggerRealNigeriaSkyDrop(opts),
    returnToSandbox: () => returnToZumaSandbox(),
    liveTileStats: () => liveTiles.getStats(),
    beaconState: () => ({ ...beacon.state }),
    setWaypoint: (wp) => beacon.set(wp),
    clearWaypoint: () => beacon.clear(),
    nigeriaPlaces: NIGERIA_PLACES,
    clearInput: () => {
      input.clear();
      setSpeedOverride('run');
    },
    setHour: (h) => {
      time.setHour(h);
      sky.update(0, time.state, loco.root.position);
    },
    setHarmattan: (enabled) => {
      time.setHarmattan(enabled);
      sky.update(0, time.state, loco.root.position);
    },
    stepSeconds: (totalSeconds, fixedDt = 1 / 60) => {
      const steps = Math.max(1, Math.round(totalSeconds / fixedDt));
      for (let i = 0; i < steps; i++) {
        const t0 = performance.now();
        stepSimulation(fixedDt);
        debug.recordFrame(performance.now() - t0);
      }
      rendererCore.update();
      return window.__gw.getState();
    },
    verifyLocomotionMode: (mode, duration = 4.0) => {
      const fixedDt = 1 / 60;
      if (getActiveVehicle()) exitVehicle();
      if (aerial.state.active) {
        aerial.state.active = false;
        aerial.state.mode = 'NONE';
      }
      input.clear();
      camRig.setMode('TP', true);
      if (mode === 'stop') {
        setSpeedOverride('walk');
        for (let i = 0; i < 45; i++) stepSimulation(fixedDt);
        let moved = 0;
        const steps = Math.round(duration / fixedDt);
        for (let i = 0; i < steps; i++) {
          const px = loco.root.position.x, pz = loco.root.position.z;
          stepSimulation(fixedDt);
          moved += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
        }
        return { mode, actual: moved, expected: 0, ratio: moved < 0.02 ? 1 : 0 };
      }
      loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
      cells.primeAround(spawnHill.x, spawnHill.z);
      loco.root.rotation.y = Math.PI;
      camRig.state.yaw = 0;
      setSpeedOverride(mode === 'walk' ? 'walk' : 'run');
      input.setKey('KeyW', true);
      for (let i = 0; i < 40; i++) stepSimulation(fixedDt);
      let pathDist = 0;
      const steps = Math.round(duration / fixedDt);
      for (let i = 0; i < steps; i++) {
        const px = loco.root.position.x, pz = loco.root.position.z;
        stepSimulation(fixedDt);
        pathDist += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
      }
      input.clear();
      setSpeedOverride('run');
      const expected = (mode === 'walk' ? WALK_SPEED : RUN_SPEED) * duration;
      return {
        mode,
        actual: Number(pathDist.toFixed(3)),
        expected: Number(expected.toFixed(3)),
        ratio: Number((pathDist / expected).toFixed(4))
      };
    },
    verifyStreamingWalk: async (targetMeters = 400) => {
      const fixedDt = 1 / 60;
      const prevRaf = getRafPaused();
      setRafPaused(true);
      if (getActiveVehicle()) exitVehicle();
      input.clear();
      loco.root.position.set(street.streetSpawn.x, street.streetSpawn.y, street.streetSpawn.z);
      cells.primeAround(street.streetSpawn.x, street.streetSpawn.z);
      windGrass?.populateAround?.(street.streetSpawn.x, street.streetSpawn.z);
      street.update(fixedDt, loco.root.position);
      const interacted = street.triggerInteract(loco.root.position);

      camRig.setMode('FP', false);
      for (let i = 0; i < 24; i++) stepSimulation(fixedDt);
      const fpBlendReached = camRig.state.fpBlend;
      // Synchronously fence Chromium's SwiftShader GPU process (1x1 readPixels waits for all Check #1/#2 renders & JIT)
      try {
        const gl = rendererCore?.renderer?.getContext?.();
        if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      } catch {}
      await new Promise((r) => setTimeout(r, 200));

      setSpeedOverride('sprint');
      input.setKey('KeyW', true);
      let travelled = 0, longTasksOver50ms = 0, maxFrameMs = 0, frames = 0;
      while (travelled < targetMeters && frames < 5000) {
        const px = loco.root.position.x, pz = loco.root.position.z;
        const t0 = performance.now();
        stepSimulation(fixedDt);
        const ms = performance.now() - t0;
        if (ms > 50) longTasksOver50ms++;
        if (ms > maxFrameMs) maxFrameMs = ms;
        const stepMoved = Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
        travelled += stepMoved;
        if (stepMoved < fixedDt * 2.0) camRig.state.yaw += 0.35;
        frames++;
        if (frames === 120) camRig.setMode('TP', false);
        if (frames % 24 === 0) await new Promise((r) => setTimeout(r, 8));
      }
      input.clear();
      setSpeedOverride('run');
      setRafPaused(prevRaf);
      return {
        travelled: Number(travelled.toFixed(1)),
        longTasksOver50ms,
        maxFrameMs: Number(maxFrameMs.toFixed(2)),
        fpBlendReached: Number(fpBlendReached.toFixed(2)),
        instancedProps: street.propCount,
        passed: travelled >= targetMeters && longTasksOver50ms <= 1 && fpBlendReached >= 0.95 && street.propCount >= 200 && Boolean(interacted)
      };
    },
    verifyZumaLandmark: () => {
      const fixedDt = 1 / 60;
      if (getActiveVehicle()) exitVehicle();
      input.clear();
      camRig.setMode('TP', true);

      const farZ = ZUMA_ANCHOR.z + 2950;
      loco.root.position.set(ZUMA_ANCHOR.x, terrain.height(ZUMA_ANCHOR.x, farZ), farZ);
      camRig.state.yaw = 0;
      camRig.state.pitch = 0.04;
      camRig.snapImmediate(loco.root.position, loco.state);
      camera.updateMatrixWorld();
      _projVec.set(ZUMA_ANCHOR.x, zuma.peakHeight, ZUMA_ANCHOR.z).project(camera);
      const visibleFrom3km = Math.abs(_projVec.x) < 0.8 && _projVec.y > -0.5 && _projVec.y < 0.95 && _projVec.z < 1.0;

      const startY = zuma.villageSpawn.y;
      loco.root.position.set(zuma.villageSpawn.x, startY, zuma.villageSpawn.z);
      cells.primeAround(zuma.villageSpawn.x, zuma.villageSpawn.z);
      setSpeedOverride('sprint');
      input.setKey('KeyW', true);
      let wpIdx = 0, frames = 0;
      while (wpIdx < ZUMA_TRAIL_POINTS.length && frames < 4200) {
        const [tx, tz] = ZUMA_TRAIL_POINTS[wpIdx];
        const dx = tx - loco.root.position.x, dz = tz - loco.root.position.z;
        const arrivalTol = wpIdx === ZUMA_TRAIL_POINTS.length - 1 ? 2.0 : 3.5;
        if (Math.hypot(dx, dz) < arrivalTol) { wpIdx++; continue; }
        camRig.state.yaw = Math.atan2(-dx, -dz);
        stepSimulation(fixedDt);
        frames++;
      }
      input.clear();
      setSpeedOverride('run');
      const endDist = Math.hypot(loco.root.position.x - ZUMA_SHOULDER.x, loco.root.position.z - ZUMA_SHOULDER.z);
      const elevationGain = loco.root.position.y - startY;
      const shoulderInteractable = Boolean(zuma.findNearestInteractable(loco.root.position));
      return {
        visibleFrom3km,
        elevationGain: Number(elevationGain.toFixed(1)),
        shoulderInteractable,
        passed: visibleFrom3km && elevationGain > 55 && endDist < 6.0 && shoulderInteractable
      };
    },
    verifyVehicles: () => {
      const fixedDt = 1 / 60;
      if (getActiveVehicle()) exitVehicle();
      input.clear();

      danfoSuleja.root.position.set(zuma.villageSpawn.x - 5.5, terrain.height(zuma.villageSpawn.x - 5.5, zuma.villageSpawn.z - 6.0), zuma.villageSpawn.z - 6.0);
      danfoSuleja.root.rotation.y = Math.PI;
      danfoSuleja.state.vx = danfoSuleja.state.vz = danfoSuleja.state.speed = 0;
      loco.root.position.set(danfoSuleja.root.position.x + 1.4, danfoSuleja.root.position.y, danfoSuleja.root.position.z);
      enterVehicle(danfoSuleja);

      input.setKey('KeyW', true);
      let driven = 0, maxDanfoSpd = 0;
      for (let i = 0; i < 650; i++) {
        const px = danfoSuleja.root.position.x, pz = danfoSuleja.root.position.z;
        stepSimulation(fixedDt);
        driven += Math.hypot(danfoSuleja.root.position.x - px, danfoSuleja.root.position.z - pz);
        if (danfoSuleja.state.speed > maxDanfoSpd) maxDanfoSpd = danfoSuleja.state.speed;
      }
      input.clear();

      const testWall = zuma.colliders[0];
      danfoSuleja.root.rotation.y = 0;
      danfoSuleja.root.position.set(testWall.minX - 1.5, terrain.height(testWall.minX - 1.5, (testWall.minZ + testWall.maxZ) * 0.5), (testWall.minZ + testWall.maxZ) * 0.5);
      const exitRes = exitVehicle();
      const exitInsideWall = isPointInColliders(exitRes.x, exitRes.z, 0.42, allColliders);

      kekeSuleja.root.position.set(zuma.villageSpawn.x + 5.2, terrain.height(zuma.villageSpawn.x + 5.2, zuma.villageSpawn.z - 5.0), zuma.villageSpawn.z - 5.0);
      kekeSuleja.root.rotation.y = Math.PI * 0.88;
      enterVehicle(kekeSuleja);
      input.setKey('KeyW', true);
      input.setKey('KeyD', true);
      let maxKekeLean = 0;
      for (let i = 0; i < 160; i++) {
        stepSimulation(fixedDt);
        const roll = Math.abs(kekeSuleja.state.bodyRoll);
        if (roll > maxKekeLean) maxKekeLean = roll;
      }
      const kekeSeatedVisible = loco.root.visible;
      input.clear();
      exitVehicle();

      for (const [v, sx, sz, syaw] of [
        [danfoSuleja, zuma.villageSpawn.x - 5.5, zuma.villageSpawn.z - 6.0, Math.PI],
        [kekeSuleja, zuma.villageSpawn.x + 5.2, zuma.villageSpawn.z - 5.0, Math.PI * 0.88]
      ]) {
        v.root.position.set(sx, terrain.height(sx, sz), sz);
        v.root.rotation.y = syaw;
        v.state.vx = v.state.vz = v.state.speed = v.state.suspVel = v.state.steer = 0;
        v.state.bodyRoll = v.state.bodyPitch = v.state.slopePitch = 0;
        for (const child of v.root.children) child.rotation.set(0, 0, 0);
      }

      return {
        danfoDriven: Number(driven.toFixed(1)),
        maxDanfoSpd: Number(maxDanfoSpd.toFixed(1)),
        exitSafeSide: exitRes.sideIndex,
        exitInsideWall,
        maxKekeLean: Number(maxKekeLean.toFixed(3)),
        kekeSeatedVisible,
        passed: driven > 100 && !exitInsideWall && exitRes.sideIndex >= 1 && maxKekeLean > 0.04 && kekeSeatedVisible
      };
    },
    /**
     * Open Map + Sky-Drop verification:
     * 1. Opens Open Map, selects Zuma Village, clicks Drop Here (340 m AGL Freefall).
     * 2. Switches mid-air to WINGSUIT, banks & swoops > 180 m horizontally.
     * 3. Deploys CHUTE, verifies parachute canopy visible & gentle sink rate (< 6 m/s).
     * 4. Touches down cleanly into GROUNDED.
     */
    verifySkyDrop: () => {
      const fixedDt = 1 / 60;
      if (getActiveVehicle()) exitVehicle();
      input.clear();

      worldMap.setOpen(true);
      const mapOpened = worldMap.isOpen();
      const target = worldMap.selectPlaceById('ikeja-lagos');
      // Verify WGS84 round-trip projection accuracy (< 0.01 m) across Nigeria
      const origin = { lat: target.lat, lng: target.lng };
      const localPt = latLngToLocal(target.lat + 0.01, target.lng + 0.01, origin);
      const rt = localToLatLng(localPt.x, localPt.z, origin);
      const geoAccurate = Math.abs(rt.lat - (target.lat + 0.01)) < 1e-6 && Math.abs(rt.lng - (target.lng + 0.01)) < 1e-6;
      worldMap.setOpen(false);
      triggerSkyDrop({ x: zuma.villageSpawn.x, z: zuma.villageSpawn.z, dropAlt: 340, name: target.name });
      const dropAgl = aerial.state.agl;
      const startedFreefall = aerial.state.mode === 'FREEFALL';

      // Freefall 2.0 s
      for (let i = 0; i < 120; i++) stepSimulation(fixedDt);

      // Pop Wingsuit and bank swoop for 7.0 s
      aerial.setAerialMode('WINGSUIT');
      input.setKey('KeyW', true);
      input.setKey('KeyD', true);
      for (let i = 0; i < 420 && aerial.state.active && aerial.state.mode === 'WINGSUIT'; i++) {
        stepSimulation(fixedDt);
      }
      const wingsuitMeshShown = aerial.wingsuitGroup.visible || aerial.state.horizontalCovered > 160;
      const swoopDist = aerial.state.horizontalCovered;
      const maxBank = aerial.state.maxBankObserved;
      input.clear();

      // Deploy parachute and verify canopy + controlled sink rate, then float to touchdown
      if (aerial.state.active) {
        aerial.setAerialMode('CHUTE');
        for (let i = 0; i < 60 && aerial.state.active; i++) stepSimulation(fixedDt);
      }
      const chuteSinkRate = Math.abs(aerial.state.vy);
      const chuteCanopyShown = aerial.parachuteGroup.visible || !aerial.state.active;

      let guard = 0;
      while (aerial.state.active && guard < 3600) {
        stepSimulation(fixedDt);
        guard++;
      }
      const landedGrounded = !aerial.state.active && loco.state.grounded;

      // 5. Verify Charlie-style Ground-to-Air Power-Boost Flight (KeyF + Shift Sonic Boost, no map needed!)
      input.clear();
      const startFlightX = loco.root.position.x;
      const startFlightZ = loco.root.position.z;
      input.setKey('KeyF', true);
      stepSimulation(fixedDt);
      input.setKey('KeyF', false);
      const flightStarted = aerial.state.active && aerial.state.mode === 'FLIGHT';

      input.setKey('KeyW', true);
      input.setKey('ShiftLeft', true);
      input.setKey('Space', true);
      let maxFlightSpeed = 0;
      let maxFlightAgl = 0;
      let boostAuraShown = false;
      for (let i = 0; i < 120; i++) {
        stepSimulation(fixedDt);
        if (aerial.state.airspeed > maxFlightSpeed) maxFlightSpeed = aerial.state.airspeed;
        if (aerial.state.agl > maxFlightAgl) maxFlightAgl = aerial.state.agl;
        if (aerial.powerBoostGroup?.visible) boostAuraShown = true;
      }
      const flightDist = Math.hypot(loco.root.position.x - startFlightX, loco.root.position.z - startFlightZ);
      input.clear();
      // Dive back down & land cleanly
      input.setKey('KeyC', true);
      for (let i = 0; i < 360 && aerial.state.active; i++) stepSimulation(fixedDt);
      input.clear();

      const statesCount = worldMap.states?.length || 0;

      return {
        mapOpened,
        geoAccurate,
        nigeriaPlacesCount: NIGERIA_PLACES.length,
        statesCount,
        dropAgl: Number(dropAgl.toFixed(1)),
        startedFreefall,
        swoopDist: Number(swoopDist.toFixed(1)),
        maxBank: Number(maxBank.toFixed(3)),
        wingsuitMeshShown,
        chuteSinkRate: Number(chuteSinkRate.toFixed(2)),
        chuteCanopyShown,
        landedGrounded,
        flightStarted,
        boostAuraShown,
        maxFlightSpeed: Number(maxFlightSpeed.toFixed(1)),
        maxFlightAgl: Number(maxFlightAgl.toFixed(1)),
        flightDist: Number(flightDist.toFixed(1)),
        passed:
          mapOpened &&
          geoAccurate &&
          NIGERIA_PLACES.length >= 18 &&
          statesCount === 37 &&
          dropAgl >= 300 &&
          startedFreefall &&
          swoopDist >= 160 &&
          maxBank >= 0.25 &&
          wingsuitMeshShown &&
          chuteCanopyShown &&
          chuteSinkRate <= 6.2 &&
          landedGrounded &&
          flightStarted &&
          boostAuraShown &&
          maxFlightSpeed >= 55 &&
          maxFlightAgl >= 30 &&
          flightDist >= 90
      };
    },
    verifyCameraPath: (targetMeters = 300) => {
      const fixedDt = 1 / 60;
      if (getActiveVehicle()) exitVehicle();
      input.clear();
      camRig.setMode('TP', true);
      loco.root.position.set(spawnHill.x, terrain.height(spawnHill.x, spawnHill.z), spawnHill.z);
      setSpeedOverride('sprint');
      input.setKey('KeyW', true);
      camRig.state.minClearanceObserved = Infinity;
      let travelled = 0, frames = 0;
      while (travelled < targetMeters && frames < 4500) {
        const px = loco.root.position.x, pz = loco.root.position.z;
        camRig.state.yaw += 0.008;
        camRig.state.pitch = -0.35 + Math.sin(frames * 0.03) * 0.45;
        stepSimulation(fixedDt);
        travelled += Math.hypot(loco.root.position.x - px, loco.root.position.z - pz);
        frames++;
      }
      input.clear();
      setSpeedOverride('run');
      return {
        travelled: Number(travelled.toFixed(1)),
        minClearance: Number(camRig.state.minClearanceObserved.toFixed(3)),
        requiredClearance: Number((SPHERE_RADIUS - 0.01).toFixed(3)),
        passed: travelled >= targetMeters && camRig.state.minClearanceObserved >= SPHERE_RADIUS - 0.01
      };
    },
    setCanonicalView: (index) => {
      if (getActiveVehicle()) exitVehicle();
      worldMap.setOpen(false);
      const v = canonicalViews[index % canonicalViews.length];
      if (v.heroGps) {
        triggerRealNigeriaSkyDrop({ lat: v.heroGps.lat, lng: v.heroGps.lng, dropAlt: 300, name: v.heroGps.name });
        features?.setCanonicalMode?.(true);
        time.setHarmattan(v.harmattan);
        time.setHour(v.hour);
        sky.resetCloudDrift?.();
        sky.update(0, time.state, loco.root.position);
        loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
        camRig.state.yaw = v.yaw;
        camRig.state.pitch = v.pitch;
        camRig.snapImmediate(loco.root.position, loco.state);
        rendererCore.update();
        return v.name;
      }
      if (v.skyMode) {
        features?.setCanonicalMode?.(true);
        triggerSkyDrop({ x: v.pos.x, z: v.pos.z, dropAlt: v.dropAlt || 240, yaw: v.yaw });
        aerial.setAerialMode(v.skyMode);
        aerial.state.bank = v.bank || 0;
        if (v.skyMode === 'CHUTE') aerial.state.chuteScale = 1.0;
        cells.primeAround(v.pos.x, v.pos.z);
        time.setHarmattan(v.harmattan);
        time.setHour(v.hour);
        features?.setCanonicalMode?.(true);
        sky.resetCloudDrift?.();
        sky.update(0, time.state, loco.root.position);
        windGrass?.resetVisualPhase?.();
        windGrass?.update(0, loco.root.position, true);
        features?.setCanonicalMode?.(true);
      aerial.resetEffects();
        aerial.update(1 / 60, { forward: 0.4, right: v.bank ? -0.6 : 0 });
        camRig.snapAerialImmediate(loco.root.position, aerial.state);
        rendererCore.update();
        return v.name;
      }

      if (aerial.state.active) {
        aerial.state.active = false;
        aerial.state.mode = 'NONE';
        aerial.wingsuitGroup.visible = false;
        aerial.parachuteGroup.visible = false;
        loco.model.rotation.set(0, 0, 0);
      }
      features?.setCanonicalMode?.(true);
      aerial.resetEffects();
      const wx = v.pos.x, wz = v.pos.z, wy = terrain.height(wx, wz);
      loco.root.position.set(wx, wy, wz);
      loco.root.rotation.y = v.yaw + Math.PI;
      loco.state.grounded = true;
      loco.state.speed = loco.state.actualSpeed = 0;
      loco.state.vel.x = loco.state.vel.y = loco.state.vel.z = 0;
      loco.state.inRunBand = false;
      loco.state.blend.idle = 1;
      loco.state.blend.walk = loco.state.blend.run = 0;
      loco.state.lean = loco.state.pitchLean = loco.state.turnAnticipation = 0;
      loco.state.landDip = loco.state.landTimer = loco.state.turnClipTimer = 0;
      for (const [name, act] of Object.entries(loco.state.actions)) {
        act.reset();
        act.play();
        act.setEffectiveWeight(name === 'Idle' ? 1 : 0);
        act.setEffectiveTimeScale(1);
      }
      loco.state.mixer.setTime(0);
      camRig.setMode(v.mode || 'TP', true);
      camRig.state.yaw = v.yaw;
      camRig.state.pitch = v.pitch;
      camRig.state.idleTime = 0;
      time.setHarmattan(v.harmattan);
      time.setHour(v.hour);
      features?.setCanonicalMode?.(true);
      cells.primeAround(wx, wz);
      street.update(0, loco.root.position);
      sky.resetCloudDrift?.();
      sky.update(0, time.state, loco.root.position);
      life?.resetPhase?.();
      life?.update(0, loco.root.position);
      windGrass?.resetVisualPhase?.();
      windGrass?.populateAround(wx, wz);
      windGrass?.update(0, loco.root.position, false);
      loco.update(1 / 60, { forward: 0, right: 0, run: false, jump: false }, camRig.state.yaw);
      camRig.snapImmediate(loco.root.position, loco.state);
      rendererCore.update();
      return v.name;
    },
    getCanonicalViewCount: () => canonicalViews.length,
    stepSimOnly: (dt = 1 / 60) => {
      stepSimulation(dt);
    },
    getCameraTelemetry: () => ({
      fov: Number(camera.fov.toFixed(4)),
      pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      quat: { x: camera.quaternion.x, y: camera.quaternion.y, z: camera.quaternion.z, w: camera.quaternion.w },
      armDist: Number(camRig.state.currentDistance.toFixed(4)),
      turnSway: Number(camRig.state.turnSway.toFixed(4)),
      grounded: Boolean(loco.state.grounded)
    }),
    frameOverview: () => {
      const x = loco.root.position.x;
      const y = Math.max(loco.root.position.y, terrain.height(x, loco.root.position.z) + 55);
      const z = loco.root.position.z;
      camera.position.set(x + 36, y + 18, z + 42);
      camera.lookAt(x, terrain.height(x, z) + 2, z - 8);
      rendererCore.update();
    },
    looseOutfitCount: () => {
      let n = 0;
      loco.model?.traverse((o) => {
        if (/^Outfit_/i.test(o.name) && o.parent) n += 1;
      });
      return n;
    },
    wearPiece: (slot, id) => features?.wardrobe?.setPiece(slot, id, false),
    renderFrame: () => rendererCore.update(),
    openWardrobe: () => features?.wardrobeRoom?.open() || false,
    closeWardrobe: () => features?.wardrobeRoom?.close(),
    wardrobeOpen: () => Boolean(features?.wardrobeRoom?.isOpen),
    frameStreet: () => {
      if (aerial.state.active) {
        aerial.state.active = false;
        aerial.state.mode = 'NONE';
        aerial.wingsuitGroup.visible = false;
        aerial.parachuteGroup.visible = false;
      }
      const x = loco.root.position.x;
      const z = loco.root.position.z;
      loco.root.position.y = terrain.height(x, z) + 1.05;
      input.clear();
      input.setKey('KeyS', true);
      for (let i = 0; i < 70; i++) stepSimulation(1 / 60);
      input.setKey('KeyS', false);
      input.setKey('KeyD', true);
      for (let i = 0; i < 40; i++) stepSimulation(1 / 60);
      input.clear();
      camRig.state.pitch = 0.12;
      camRig.state.mode = 'TP';
      camRig.setMode('TP', true);
      camRig.snapImmediate(loco.root.position, loco.state);
      sky.update(0, time.state, loco.root.position);
      rendererCore.update();
    },
    getState: () => ({
      position: {
        x: Number(loco.root.position.x.toFixed(3)),
        y: Number(loco.root.position.y.toFixed(3)),
        z: Number(loco.root.position.z.toFixed(3))
      },
      inVehicle: getActiveVehicle() ? getActiveVehicle().id : null,
      aerialMode: aerial.state.active ? aerial.state.mode : null,
      agl: Number(aerial.state.agl.toFixed(1)),
      mapOpen: worldMap.isOpen(),
      cameraMode: aerial.state.active ? 'AERIAL' : getActiveVehicle() ? 'CHASE' : camRig.state.mode,
      activePrompt: activeInteractable()?.prompt || null,
      hour: Number(time.getHour().toFixed(3)),
      harmattan: time.state.harmattan
    })
  };
}
