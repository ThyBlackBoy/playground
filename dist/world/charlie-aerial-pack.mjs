// Batch 1 (Features #1-#10): Charlie Chapman-Inspired Aerial, Camera & Movement Juice.
//
//  1. Sonic Boom Shockwave Cone + WebAudio Bass Crack at Mach 1 (> 60 m/s)
//  2. Dynamic Speed-Driven Camera FOV Warp (58° -> 82°)
//  3. Wingsuit Emerald-White-Emerald Flag Smoke Trails
//  4. 3D Golden Thermal Updraft Columns (lift wingsuits & chutes!)
//  5. Mid-Air Stunt & Barrel Roll (Z key) with +250 Air Style Score
//  6. Low-Altitude Water Skim / Hydroplane Wake Spray
//  7. Dynamic Wind Gust Vector & Crosswind Feedback
//  8. Altimeter Pull-Chute Warning Beep (< 60m fast freefall)
//  9. Superhero Landing Shockwave Dust Ring + Camera Shake
// 10. Glide Distance & Top Speed Personal-Best Tracker (localStorage)

import * as THREE from 'three';

const TRAIL_POINTS = 28;
const THERMAL_COUNT = 6;
const SPRAY_COUNT = 24;
const PB_KEY = 'gwn_aerial_pb_v1';

const _dummy = new THREE.Object3D();

export function createCharlieAerialPack({ scene, camera, aerial, loco, terrain, onToast, onScore }) {
  const group = new THREE.Group();
  group.name = 'CharlieAerialJuicePack';
  scene.add(group);

  function getCtx() {
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return null;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!window.__gwnSharedAudioCtx) window.__gwnSharedAudioCtx = new AC();
    const ctx = window.__gwnSharedAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  // #1 Sonic Boom Shockwave Ring + Bass Crack
  const boomGeo = new THREE.RingGeometry(0.6, 2.4, 28);
  const boomMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
  });
  const boomRing = new THREE.Mesh(boomGeo, boomMat);
  boomRing.visible = false;
  group.add(boomRing);
  let boomTimer = 0;
  let wasSupersonic = false;

  function playSonicBoom() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.45);
    } catch {}
  }

  // #3 Wingsuit Twin Nigerian-Flag Smoke Trails (2 instanced particle streams)
  const smokeGeo = new THREE.SphereGeometry(0.18, 6, 5);
  const smokeMatL = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55, depthWrite: false });
  const smokeMatR = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  const trailL = new THREE.InstancedMesh(smokeGeo, smokeMatL, TRAIL_POINTS);
  const trailR = new THREE.InstancedMesh(smokeGeo, smokeMatR, TRAIL_POINTS);
  trailL.frustumCulled = false;
  trailR.frustumCulled = false;
  trailL.visible = false;
  trailR.visible = false;
  group.add(trailL, trailR);
  const trailPtsL = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3(0, -999, 0));
  const trailPtsR = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3(0, -999, 0));
  let trailHead = 0;
  let trailAccum = 0;

  // #4 3D Golden Thermal Updraft Columns
  const thermalGeo = new THREE.TorusGeometry(6.5, 0.22, 6, 20);
  thermalGeo.rotateX(Math.PI * 0.5);
  const thermalMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.32, depthWrite: false });
  const thermalInst = new THREE.InstancedMesh(thermalGeo, thermalMat, THERMAL_COUNT * 3);
  thermalInst.frustumCulled = false;
  group.add(thermalInst);
  const thermals = Array.from({ length: THERMAL_COUNT }, (_, i) => ({
    x: Math.cos(i * 1.05) * (160 + i * 75),
    z: Math.sin(i * 1.05) * (160 + i * 75),
    phase: i * 1.3
  }));
  let thermalSeedX = 1e9, thermalSeedZ = 1e9;

  // #6 Low-Altitude Water Skim Spray & Proximity Flying Thrill
  let proxTimer = 0;
  const sprayGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const sprayMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.6, depthWrite: false });
  const sprayInst = new THREE.InstancedMesh(sprayGeo, sprayMat, SPRAY_COUNT);
  sprayInst.frustumCulled = false;
  sprayInst.visible = false;
  group.add(sprayInst);
  const sprayPts = Array.from({ length: SPRAY_COUNT }, () => ({ x: 0, y: -999, z: 0, vy: 0, life: 0 }));
  let sprayCursor = 0;

  // #9 Superhero Landing Shockwave Ring
  const landGeo = new THREE.RingGeometry(0.5, 1.8, 24);
  landGeo.rotateX(-Math.PI * 0.5);
  const landMat = new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const landRing = new THREE.Mesh(landGeo, landMat);
  landRing.visible = false;
  group.add(landRing);
  let landTimer = 0;
  let wasInAir = false;
  let peakAgl = 0;

  // #5 Mid-Air Barrel Roll Stunt (Z key)
  let rollTimer = 0;
  let rollCooldown = 0;
  function triggerBarrelRoll() {
    if (!aerial?.state?.active || rollCooldown > 0) return false;
    rollTimer = 0.65;
    rollCooldown = 1.8;
    onScore?.({ naira: 250, xp: 40, reason: '🌀 Mid-Air Barrel Roll!' });
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyZ') triggerBarrelRoll();
  });

  // #8 Altimeter Warning Beep
  let beepAccum = 0;
  function playAltBeep() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(920, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.1);
    } catch {}
  }

  // #10 Personal-Best Tracker
  let pb = { topKph: 0, bestGlideM: 0 };
  try {
    const raw = localStorage.getItem(PB_KEY);
    if (raw) pb = { ...pb, ...JSON.parse(raw) };
  } catch {}
  let pbSaveAccum = 0;
  let lastPbToastMs = 0;
  let clock = 0;
  let canonicalHidden = false;

  function update(dt, focusPos) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;
    if (rollCooldown > 0) rollCooldown -= dt;

    const aState = aerial?.state;
    const inAir = Boolean(aState && aState.active);
    const spd = inAir ? (aState.airspeed || 0) : 0;

    // Camera FOV is owned exclusively by camRig (§8c) so staggered 15 Hz pack updates
    // never fight camRig.update() and cause FOV pumping/shake!

    // #1 Sonic Boom Shockwave Ring when crossing Mach 1 (> 60 m/s)
    const isSupersonic = inAir && spd > 60;
    if (isSupersonic && !wasSupersonic) {
      boomTimer = 0.65;
      boomRing.visible = true;
      boomRing.position.copy(focusPos);
      boomRing.rotation.set(0, aState.yaw || 0, 0);
      playSonicBoom();
      onToast?.('💥 SONIC BOOM! Mach 1 Broken!');
    }
    wasSupersonic = isSupersonic;
    if (boomTimer > 0) {
      boomTimer -= dt;
      const t = 1 - Math.max(0, boomTimer / 0.65);
      boomRing.scale.setScalar(1 + t * 11);
      boomMat.opacity = (1 - t) * 0.72;
      if (boomTimer <= 0) boomRing.visible = false;
    }

    // #3 Wingsuit / Boost Flag Smoke Trails
    const showTrails = inAir && (aState.mode === 'WINGSUIT' || (aState.mode === 'FLIGHT' && aState.boosting));
    trailL.visible = showTrails;
    trailR.visible = showTrails;
    if (showTrails) {
      trailAccum += dt;
      if (trailAccum >= 0.03) {
        trailAccum = 0;
        const yaw = aState.yaw || 0;
        const rx = Math.cos(yaw) * 0.95;
        const rz = -Math.sin(yaw) * 0.95;
        trailPtsL[trailHead].set(focusPos.x - rx, focusPos.y + 0.9, focusPos.z - rz);
        trailPtsR[trailHead].set(focusPos.x + rx, focusPos.y + 0.9, focusPos.z + rz);
        trailHead = (trailHead + 1) % TRAIL_POINTS;
        for (let i = 0; i < TRAIL_POINTS; i++) {
          const age = ((trailHead - 1 - i + TRAIL_POINTS) % TRAIL_POINTS) / TRAIL_POINTS;
          const s = (1 - age) * 1.4 + 0.15;
          _dummy.position.copy(trailPtsL[i]);
          _dummy.scale.setScalar(s);
          _dummy.updateMatrix();
          trailL.setMatrixAt(i, _dummy.matrix);
          _dummy.position.copy(trailPtsR[i]);
          _dummy.updateMatrix();
          trailR.setMatrixAt(i, _dummy.matrix);
        }
        trailL.instanceMatrix.needsUpdate = true;
        trailR.instanceMatrix.needsUpdate = true;
      }
    }

    // #4 3D Golden Thermal Updraft Columns (only active when airborne)
    thermalInst.visible = inAir;
    if (inAir) {
      if (Math.hypot(focusPos.x - thermalSeedX, focusPos.z - thermalSeedZ) > 650) {
        thermalSeedX = focusPos.x;
        thermalSeedZ = focusPos.z;
        for (let i = 0; i < THERMAL_COUNT; i++) {
          const ang = i * 1.05 + clock * 0.01;
          const r = 140 + (i % 3) * 160;
          thermals[i].x = focusPos.x + Math.cos(ang) * r;
          thermals[i].z = focusPos.z + Math.sin(ang) * r;
        }
      }
      let idx = 0;
      for (let i = 0; i < THERMAL_COUNT; i++) {
        const th = thermals[i];
        const gy = terrain.height(th.x, th.z);
        for (let k = 0; k < 3; k++) {
          const lift = ((clock * 14 + th.phase * 25 + k * 28) % 85);
          _dummy.position.set(th.x, gy + 8 + lift, th.z);
          _dummy.rotation.set(0, clock * 0.9 + k, 0);
          _dummy.scale.setScalar(0.8 + (lift / 85) * 0.5);
          _dummy.updateMatrix();
          thermalInst.setMatrixAt(idx++, _dummy.matrix);
        }
        if (Math.hypot(focusPos.x - th.x, focusPos.z - th.z) < 14 && focusPos.y < gy + 110) {
          aState.vy = Math.min(26, (aState.vy || 0) + 22 * dt);
        }
      }
      thermalInst.instanceMatrix.needsUpdate = true;
    }

    // #5 Mid-Air Barrel Roll Animation
    if (rollTimer > 0 && loco?.model) {
      rollTimer -= dt;
      const p = 1 - Math.max(0, rollTimer / 0.65);
      loco.model.rotation.z = p * Math.PI * 2;
    }

    // #6 Water Skim Hydroplane Wake Spray & Proximity Flying Thrill (< 14 m AGL fast!)
    const proximityFly = inAir && (aState.agl || 99) < 14 && (aState.agl || 99) > 1.2 && spd > 24;
    if (proximityFly) {
      proxTimer += dt;
      if (camera) camera.position.y += Math.sin(clock * 48) * 0.045;
      if (proxTimer >= 3.2) {
        proxTimer = 0;
        onScore?.({ naira: 400, xp: 55, reason: '🔥 PROXIMITY FLYING!' });
      }
    } else {
      proxTimer = Math.max(0, proxTimer - dt * 1.5);
    }
    const skimming = inAir && (aState.agl || 99) < 10 && spd > 22;
    sprayInst.visible = skimming;
    if (skimming) {
      const sp = sprayPts[sprayCursor];
      const ph = clock * 17.3 + sprayCursor * 2.39996;
      sp.x = focusPos.x + Math.sin(ph) * 1.25;
      sp.y = focusPos.y - (aState.agl || 1) + 0.5;
      sp.z = focusPos.z + Math.cos(ph * 1.31) * 1.25;
      sp.vy = 4 + (0.5 + 0.5 * Math.sin(ph * 2.1)) * 4;
      sp.life = 0.6;
      sprayCursor = (sprayCursor + 1) % SPRAY_COUNT;
      for (let i = 0; i < SPRAY_COUNT; i++) {
        const q = sprayPts[i];
        if (q.life > 0) {
          q.life -= dt;
          q.y += q.vy * dt;
          q.vy -= 9 * dt;
          _dummy.position.set(q.x, q.y, q.z);
          _dummy.scale.setScalar(Math.max(0.01, q.life * 2.2));
        } else {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.setScalar(0.001);
        }
        _dummy.updateMatrix();
        sprayInst.setMatrixAt(i, _dummy.matrix);
      }
      sprayInst.instanceMatrix.needsUpdate = true;
    }

    // #8 Altimeter Pull-Chute Warning Beep
    if (inAir && aState.mode === 'FREEFALL' && aState.agl < 65 && aState.agl > 18 && aState.vy < -22) {
      beepAccum += dt;
      if (beepAccum >= 0.45) {
        beepAccum = 0;
        playAltBeep();
      }
    }

    // #9 Superhero Landing Shockwave Dust Ring
    if (inAir) {
      peakAgl = Math.max(peakAgl, aState.agl || 0);
    } else if (wasInAir && peakAgl > 25) {
      landTimer = 0.55;
      landRing.visible = true;
      landRing.position.set(focusPos.x, terrain.height(focusPos.x, focusPos.z) + 0.25, focusPos.z);
      peakAgl = 0;
    }
    wasInAir = inAir;
    if (landTimer > 0) {
      landTimer -= dt;
      const t = 1 - Math.max(0, landTimer / 0.55);
      landRing.scale.setScalar(1 + t * 9);
      landMat.opacity = (1 - t) * 0.65;
      if (landTimer <= 0) landRing.visible = false;
    }

    // #10 Personal-Best Speed & Glide Tracker
    if (inAir) {
      const kph = Math.round(spd * 3.6);
      const glideM = Math.round(aState.horizontalCovered || 0);
      let beat = false;
      if (kph > pb.topKph + 15) {
        pb.topKph = kph;
        beat = true;
        if (performance.now() - lastPbToastMs > 12000 && kph >= 120) {
          lastPbToastMs = performance.now();
          onToast?.(`🏆 New Personal Best Speed: ${kph} km/h!`);
        }
      }
      if (glideM > pb.bestGlideM + 200) {
        pb.bestGlideM = glideM;
        beat = true;
      }
      if (beat) {
        pbSaveAccum += dt;
        if (pbSaveAccum > 2.0) {
          pbSaveAccum = 0;
          try { localStorage.setItem(PB_KEY, JSON.stringify(pb)); } catch {}
        }
      }
    }
  }

  return {
    group,
    get personalBests() { return pb; },
    triggerBarrelRoll,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      boomGeo.dispose(); boomMat.dispose();
      smokeGeo.dispose(); smokeMatL.dispose(); smokeMatR.dispose();
      thermalGeo.dispose(); thermalMat.dispose();
      sprayGeo.dispose(); sprayMat.dispose();
      landGeo.dispose(); landMat.dispose();
      scene.remove(group);
    }
  };
}
