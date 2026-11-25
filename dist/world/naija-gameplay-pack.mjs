// Batch 3 (Features #21-#30): Naira Economy, XP Ranks, 37-State Passport, Collectibles & Missions.
//
// 21. Naira (₦) Wallet & XP Leveling System (persisted in localStorage)
// 22. 37-State Explorer Passport (tracks all 36 States + FCT visited!)
// 23. Spinning Golden Cowrie / Naira Collectibles (₦500 + chime on pickup!)
// 24. Lagos Danfo Express Passenger Missions (pickup & dropoff for ₦2,500!)
// 25. Sky-Courier Express Aerial Delivery Missions (timed checkpoint drops!)
// 26. Photographic Landmark Scavenger Reward hook (₦3,000 per landmark photo!)
// 27. Speed-Trap Radar Gates (clocks your km/h & pays ₦1,000 for 140+ km/h!)
// 28. Daily Naija Explorer Challenges (3 live progress goals with rewards!)
// 29. Combo Multiplier Streak HUD (x2 -> x5 for chaining pickups/stunts/gates!)
// 30. Unlockable VIP Ranks (JJC Explorer -> Lagos Hustler -> Naija Aviator -> Supersonic Chief -> Oga at the Top!)

import * as THREE from 'three';
import { mulberry32 } from './terrain.mjs';

const _gpRng = mulberry32(0x77a219);

const SAVE_KEY = 'gwn_gameplay_save_v1';
const TOKEN_COUNT = 14;
const GATE_COUNT = 4;

const RANKS = [
  { minXp: 0, title: 'JJC Explorer' },
  { minXp: 250, title: 'Lagos Hustler' },
  { minXp: 700, title: 'Naija Aviator' },
  { minXp: 1600, title: 'Supersonic Chief' },
  { minXp: 3200, title: 'Oga at the Top' }
];

const _dummy = new THREE.Object3D();

export function createNaijaGameplayPack({ scene, terrain, onToast }) {
  const group = new THREE.Group();
  group.name = 'NaijaGameplayEconomyPack';
  scene.add(group);

  let save = {
    naira: 1500,
    xp: 0,
    visitedStates: ['FCT Abuja'],
    tokensCollected: 0,
    missionsDone: 0,
    photosTaken: 0,
    gatesBroken: 0
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) save = { ...save, ...JSON.parse(raw) };
  } catch {}

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
  }

  function getRank() {
    let r = RANKS[0];
    for (const rank of RANKS) if (save.xp >= rank.minXp) r = rank;
    return r;
  }

  // #29 Combo Multiplier
  let combo = 1;
  let comboTimer = 0;

  let audioCtx = null;
  function playCoinChime(freq = 880) {
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!window.__gwnSharedAudioCtx) window.__gwnSharedAudioCtx = new AC();
      audioCtx = window.__gwnSharedAudioCtx;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now);
      o.frequency.setValueAtTime(freq * 1.25, now + 0.08);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now); o.stop(now + 0.28);
    } catch {}
  }

  function award({ naira = 0, xp = 0, reason = '' } = {}) {
    const prevRank = getRank().title;
    combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
    comboTimer = 9.0;
    const totalNaira = Math.round(naira * combo);
    save.naira += totalNaira;
    save.xp += Math.round(xp * combo);
    persist();
    playCoinChime(760 + combo * 80);
    const mult = combo > 1 ? ` (x${combo} COMBO!)` : '';
    if (reason) onToast?.(`${reason} +₦${totalNaira.toLocaleString()}${mult}`);
    const newRank = getRank().title;
    if (newRank !== prevRank) {
      onToast?.(`👑 RANK UP! You are now: ${newRank}!`, 5.0);
    }
  }

  function recordStateVisit(stateName) {
    if (!stateName) return;
    if (!save.visitedStates.includes(stateName)) {
      save.visitedStates.push(stateName);
      award({ naira: 1500, xp: 150, reason: `🛂 Passport Stamp: ${stateName}!` });
    }
  }

  function recordPhotoSnapped() {
    save.photosTaken++;
    award({ naira: 1200, xp: 90, reason: '📸 Landmark Photo Snapped!' });
  }

  // #23 Spinning Golden Naira / Cowrie Tokens
  const tokenGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.24, 14).rotateX(Math.PI * 0.5);
  const tokenMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, metalness: 0.82, roughness: 0.22, emissive: 0x5c3d00 });
  const tokenInst = new THREE.InstancedMesh(tokenGeo, tokenMat, TOKEN_COUNT);
  tokenInst.frustumCulled = false;
  group.add(tokenInst);
  const tokens = Array.from({ length: TOKEN_COUNT }, () => ({ x: 0, y: 0, z: 0, active: false }));
  let tokenSeedX = 1e9, tokenSeedZ = 1e9;

  function seedTokensAround(cx, cz) {
    tokenSeedX = cx; tokenSeedZ = cz;
    for (let i = 0; i < TOKEN_COUNT; i++) {
      const a = i * 2.39996;
      const r = 24 + (i * 22);
      const tx = cx + Math.cos(a) * r;
      const tz = cz + Math.sin(a) * r;
      const ty = terrain.height(tx, tz) + (i % 3 === 0 ? 18 : 2.2);
      tokens[i] = { x: tx, y: ty, z: tz, active: true };
    }
  }

  // #27 Glowing Speed-Trap Radar Gates
  const gateGeo = new THREE.TorusGeometry(9.0, 0.45, 8, 24);
  const gateMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 });
  const gateInst = new THREE.InstancedMesh(gateGeo, gateMat, GATE_COUNT);
  gateInst.frustumCulled = false;
  group.add(gateInst);
  const gates = Array.from({ length: GATE_COUNT }, () => ({ x: 0, y: 0, z: 0, yaw: 0, cd: 0 }));
  let gateSeedX = 1e9, gateSeedZ = 1e9;

  function seedGatesAround(cx, cz) {
    gateSeedX = cx; gateSeedZ = cz;
    for (let i = 0; i < GATE_COUNT; i++) {
      const a = (i / GATE_COUNT) * Math.PI * 2 + 0.4;
      const r = 130 + i * 95;
      const gx = cx + Math.cos(a) * r;
      const gz = cz + Math.sin(a) * r;
      gates[i] = { x: gx, y: terrain.height(gx, gz) + (i % 2 === 0 ? 14 : 42), z: gz, yaw: a + Math.PI * 0.5, cd: 0 };
    }
  }

  // #24 & #25 Active Mission Beacon (Danfo Express / Sky-Courier)
  const beaconGeo = new THREE.CylinderGeometry(3.2, 3.2, 65, 16, 1, true);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
  const missionBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  missionBeacon.visible = false;
  group.add(missionBeacon);

  let activeMission = null; // { type: 'danfo' | 'courier', tx, tz, timeLeft, reward }

  function startMission(type, focusPos) {
    if (!focusPos) return;
    const isCourier = type === 'courier';
    const dist = isCourier ? 520 : 280;
    const ang = _gpRng() * Math.PI * 2;
    const tx = focusPos.x + Math.cos(ang) * dist;
    const tz = focusPos.z + Math.sin(ang) * dist;
    activeMission = {
      type,
      label: isCourier ? '📦 Sky-Courier Parcel Drop' : '🚌 Danfo Express Dropoff',
      tx, tz,
      timeLeft: isCourier ? 45 : 65,
      reward: isCourier ? 3500 : 2500
    };
    beaconMat.color.setHex(isCourier ? 0x38bdf8 : 0x22c55e);
    missionBeacon.position.set(tx, terrain.height(tx, tz) + 32, tz);
    missionBeacon.visible = true;
    onToast?.(`${activeMission.label} started! Reach the glowing pillar (${Math.round(dist)} m) in ${activeMission.timeLeft}s!`, 4.5);
  }

  function cancelMission() {
    activeMission = null;
    missionBeacon.visible = false;
  }

  function getDailyChallenges() {
    return [
      { label: 'Collect 5 Golden Naira Tokens', progress: Math.min(5, save.tokensCollected), target: 5, done: save.tokensCollected >= 5 },
      { label: 'Visit 3 Nigerian States', progress: Math.min(3, save.visitedStates.length), target: 3, done: save.visitedStates.length >= 3 },
      { label: 'Complete 1 Express Mission', progress: Math.min(1, save.missionsDone), target: 1, done: save.missionsDone >= 1 }
    ];
  }

  let clock = 0;
  let canonicalHidden = false;

  function update(dt, focusPos, speedMps = 0) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    // Re-seed collectibles & speed gates around player
    if (Math.hypot(focusPos.x - tokenSeedX, focusPos.z - tokenSeedZ) > 420) {
      seedTokensAround(focusPos.x, focusPos.z);
    }
    if (Math.hypot(focusPos.x - gateSeedX, focusPos.z - gateSeedZ) > 550) {
      seedGatesAround(focusPos.x, focusPos.z);
    }

    // Update & check Golden Naira Collectibles
    for (let i = 0; i < TOKEN_COUNT; i++) {
      const t = tokens[i];
      if (!t.active) {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
      } else {
        const d = Math.hypot(focusPos.x - t.x, focusPos.y + 1 - t.y, focusPos.z - t.z);
        if (d < 4.5) {
          t.active = false;
          save.tokensCollected++;
          award({ naira: 500, xp: 50, reason: '🪙 Golden Naira Collected!' });
          _dummy.position.set(0, -999, 0);
          _dummy.scale.setScalar(0.001);
        } else {
          _dummy.position.set(t.x, t.y + Math.sin(clock * 3.0 + i) * 0.45, t.z);
          _dummy.rotation.set(0, clock * 2.2 + i, 0);
          _dummy.scale.setScalar(1.0);
        }
      }
      _dummy.updateMatrix();
      tokenInst.setMatrixAt(i, _dummy.matrix);
    }
    tokenInst.instanceMatrix.needsUpdate = true;

    // Update & check Speed-Trap Radar Gates
    for (let i = 0; i < GATE_COUNT; i++) {
      const g = gates[i];
      if (g.cd > 0) g.cd -= dt;
      _dummy.position.set(g.x, g.y, g.z);
      _dummy.rotation.set(0, g.yaw, 0);
      _dummy.scale.setScalar(1.0);
      _dummy.updateMatrix();
      gateInst.setMatrixAt(i, _dummy.matrix);

      if (g.cd <= 0 && Math.hypot(focusPos.x - g.x, focusPos.y - g.y, focusPos.z - g.z) < 12) {
        g.cd = 8.0;
        const kph = Math.round(speedMps * 3.6);
        if (kph >= 120) {
          save.gatesBroken++;
          award({ naira: 1000, xp: 110, reason: `⚡ SPEED TRAP: ${kph} km/h!` });
        } else {
          onToast?.(`⚡ Speed Gate: ${kph} km/h (Hit 120+ km/h for ₦1,000 bonus!)`);
        }
      }
    }
    gateInst.instanceMatrix.needsUpdate = true;

    // Active Express Mission update
    if (activeMission) {
      activeMission.timeLeft -= dt;
      missionBeacon.rotation.y += dt * 1.4;
      const dist = Math.hypot(focusPos.x - activeMission.tx, focusPos.z - activeMission.tz);
      if (dist < 14) {
        save.missionsDone++;
        const bonus = Math.round(activeMission.timeLeft * 25);
        const total = activeMission.reward + Math.max(0, bonus);
        const lbl = activeMission.label;
        cancelMission();
        award({ naira: total, xp: 240, reason: `✅ ${lbl} Complete!` });
      } else if (activeMission.timeLeft <= 0) {
        onToast?.(`⏱️ ${activeMission.label} timed out — try again in Phone!`);
        cancelMission();
      }
    }
  }

  return {
    group,
    get save() { return save; },
    get rank() { return getRank(); },
    get activeMission() { return activeMission; },
    get combo() { return combo; },
    award,
    recordStateVisit,
    recordPhotoSnapped,
    startMission,
    cancelMission,
    getDailyChallenges,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      tokenGeo.dispose(); tokenMat.dispose();
      gateGeo.dispose(); gateMat.dispose();
      beaconGeo.dispose(); beaconMat.dispose();
      scene.remove(group);
    }
  };
}
