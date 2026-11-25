// Expansion Pack C (Features #91-#110): Upgrades Shop, 12 Achievements, Mystery Crate, Ring-Rush, Odometer & Energy Surge.

import * as THREE from 'three';
import { mulberry32 } from './terrain.mjs';

const _rpgRng = mulberry32(0x91a7c3);

const RPG_SAVE_KEY = 'gwn_rpg_exp_v2';

export const SHOP_ITEMS = Object.freeze([
  { id: 'turbo_wings', name: '⚡ Turbo Wings (+20% Flight)', price: 2000, type: 'upgrade' },
  { id: 'gold_trail', name: '✨ Golden Jet Trail', price: 2000, type: 'upgrade' },
  { id: 'jump_boots', name: '🥾 VIP Super-Jump Boots', price: 1500, type: 'upgrade' },
  { id: 'naira_magnet', name: '🧲 Naira Coin Magnet (3×)', price: 2500, type: 'upgrade' },
  { id: 'danfo_turbo', name: '🚌 Executive Danfo Turbo', price: 2000, type: 'upgrade' },
  { id: 'suya', name: '🍢 Spicy Roadside Suya (30s Surge)', price: 300, type: 'consumable' },
  { id: 'jollof', name: '🍛 Party Jollof Rice (45s Surge)', price: 500, type: 'consumable' }
]);

export const ACHIEVEMENTS_LIST = Object.freeze([
  { id: 'first_flight', title: '🦅 First Flight', desc: 'Take to the Nigerian skies' },
  { id: 'mach1', title: '💥 Mach 1 Club', desc: 'Break 215 km/h in flight' },
  { id: 'high_flyer', title: '☁️ Cloud Piercer', desc: 'Climb above 400 m altitude' },
  { id: 'suya_fan', title: '🍢 Suya Connoisseur', desc: 'Enjoy roadside Suya or Jollof' },
  { id: 'crate_hunter', title: '🎁 Jackpot Hunter', desc: 'Open a Mystery Naira Crate' },
  { id: 'ring_champ', title: '💍 Ring-Rush Champ', desc: 'Clear a 5-Ring Arcade Run' },
  { id: 'daredevil', title: '🔥 Street Daredevil', desc: 'Skim fast < 15 m above ground' },
  { id: 'traveler_5k', title: '🛣️ 5 km Explorer', desc: 'Travel 5 km across Nigeria' },
  { id: 'shopper', title: '🛒 Big Spender', desc: 'Buy any VIP upgrade in the Shop' },
  { id: 'trivia_wiz', title: '🧠 Naija Scholar', desc: 'Answer a Naija Trivia question right' },
  { id: 'bullseye', title: '🎯 Skydiver Pro', desc: 'Land on the Skydive Bullseye Pad' },
  { id: 'night_owl', title: '🌙 Lagos Night Owl', desc: 'Explore Nigeria after 20:00 WAT' }
]);

export function createRpgPack({ scene, terrain, gameplayPack, aerial, onToast }) {
  const group = new THREE.Group();
  group.name = 'NaijaRpgExpansion';
  scene.add(group);

  let state = {
    owned: [],
    achievements: [],
    totalKm: 0,
    peakAltM: 0,
    lastLoginDay: '',
    toastLog: []
  };
  try {
    const raw = localStorage.getItem(RPG_SAVE_KEY);
    if (raw) state = { ...state, ...JSON.parse(raw) };
  } catch {}

  function persist() {
    try { localStorage.setItem(RPG_SAVE_KEY, JSON.stringify(state)); } catch {}
  }

  // #109 Floating "+₦" Reward Popup + #139 Notification History Log
  function showFloatingPopup(text) {
    if (!text) return;
    state.toastLog.unshift({ text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    if (state.toastLog.length > 10) state.toastLog.length = 10;
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'position:fixed;left:50%;top:38%;transform:translate(-50%,0);color:#fde047;font:900 15px ui-sans-serif,system-ui,sans-serif;text-shadow:0 2px 10px rgba(0,0,0,0.85);pointer-events:none;z-index:20;transition:transform 1.1s ease-out,opacity 1.1s ease-out;';
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%,-54px)';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 1150);
  }

  function unlockAchievement(id) {
    if (state.achievements.includes(id)) return;
    const def = ACHIEVEMENTS_LIST.find((a) => a.id === id);
    if (!def) return;
    state.achievements.push(id);
    persist();
    gameplayPack?.award?.({ naira: 1000, xp: 120, reason: `🏅 Achievement: ${def.title}` });
    showFloatingPopup(`🏅 ${def.title} +₦1,000`);
    try { navigator.vibrate?.(30); } catch {}
  }

  // #103 Daily Login Bonus (₦1,000 once per day)
  const todayStr = new Date().toISOString().slice(0, 10);
  if (state.lastLoginDay !== todayStr) {
    state.lastLoginDay = todayStr;
    persist();
    setTimeout(() => {
      gameplayPack?.award?.({ naira: 1000, xp: 100, reason: '🎁 Daily Naija Login Bonus!' });
    }, 3500);
  }

  // #101 Suya / Jollof Energy Surge Timer
  let surgeTimer = 0;

  function buyItem(itemId) {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || !gameplayPack) return { ok: false, msg: 'Item not found' };
    if (item.type === 'upgrade' && state.owned.includes(item.id)) return { ok: false, msg: 'Already owned!' };
    if (gameplayPack.save.naira < item.price) return { ok: false, msg: `Need ₦${item.price.toLocaleString()}` };

    gameplayPack.save.naira -= item.price;
    if (item.type === 'upgrade') {
      state.owned.push(item.id);
      unlockAchievement('shopper');
    } else {
      surgeTimer = item.id === 'jollof' ? 45 : 30;
      unlockAchievement('suya_fan');
    }
    persist();
    showFloatingPopup(`Bought ${item.name}!`);
    onToast?.(`✅ Purchased: ${item.name}!`);
    return { ok: true };
  }

  // #102 Lucky Purple Mystery Jackpot Crate
  const crateGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x4c1d95, metalness: 0.5, roughness: 0.25 });
  const crateMesh = new THREE.Mesh(crateGeo, crateMat);
  crateMesh.visible = false;
  group.add(crateMesh);
  let cratePos = null;

  function spawnMysteryCrate(focusPos) {
    if (!focusPos) return;
    const a = _rpgRng() * Math.PI * 2;
    const r = 45 + _rpgRng() * 65;
    const x = focusPos.x + Math.cos(a) * r;
    const z = focusPos.z + Math.sin(a) * r;
    const y = terrain.height(x, z) + 1.4;
    cratePos = { x, y, z };
    crateMesh.position.set(x, y, z);
    crateMesh.visible = true;
    onToast?.('🎁 Purple Mystery Naira Crate spawned nearby! Find it for ₦1,000–₦5,000!');
  }

  // #97 Timed 5-Ring Arcade Rush Challenge
  const ringGeo = new THREE.TorusGeometry(6.5, 0.45, 8, 20);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 });
  const rushRing = new THREE.Mesh(ringGeo, ringMat);
  rushRing.visible = false;
  group.add(rushRing);
  let rush = null; // { left, target: {x,y,z}, timeLeft }

  function startRingRush(focusPos) {
    if (!focusPos) return;
    const nextPt = () => {
      const a = _rpgRng() * Math.PI * 2;
      const r = 85 + _rpgRng() * 60;
      const x = focusPos.x + Math.cos(a) * r;
      const z = focusPos.z + Math.sin(a) * r;
      return { x, y: terrain.height(x, z) + 26 + _rpgRng() * 35, z };
    };
    const pt = nextPt();
    rush = { left: 5, target: pt, timeLeft: 40, nextPt };
    rushRing.position.set(pt.x, pt.y, pt.z);
    rushRing.visible = true;
    onToast?.('💍 5-Ring Arcade Rush! Fly through 5 crimson hoops in 40s for ₦4,000!');
  }

  // #107 Skydive Accuracy Bullseye Pad
  const padGeo = new THREE.RingGeometry(1.5, 9.5, 28).rotateX(-Math.PI * 0.5);
  const padMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  const bullseyePad = new THREE.Mesh(padGeo, padMat);
  bullseyePad.visible = false;
  group.add(bullseyePad);
  let bullseyePos = null;

  function startBullseyeDrop(focusPos) {
    if (!focusPos) return;
    const x = focusPos.x + 55;
    const z = focusPos.z - 55;
    const y = terrain.height(x, z) + 0.35;
    bullseyePos = { x, y, z };
    bullseyePad.position.set(x, y, z);
    bullseyePad.visible = true;
    onToast?.('🎯 Skydive Bullseye Pad placed nearby! Land inside for ₦2,000!');
  }

  let clock = 0;
  let hasLastPos = false;
  let lastPosX = 0;
  let lastPosZ = 0;
  let speedStreak = 0;
  let daredevilStreak = 0;
  let saveTimer = 0;
  let canonicalHidden = false;

  function update(dt, focusPos, speedMps = 0, timeState = null) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;
    if (surgeTimer > 0) surgeTimer = Math.max(0, surgeTimer - dt);

    // #100 Lifetime Odometer & #99 Altitude Record (zero heap allocation!)
    if (hasLastPos) {
      const stepM = Math.hypot(focusPos.x - lastPosX, focusPos.z - lastPosZ);
      if (stepM < 400) state.totalKm += stepM / 1000;
    }
    lastPosX = focusPos.x;
    lastPosZ = focusPos.z;
    hasLastPos = true;
    const altM = Math.max(0, Math.round(focusPos.y));
    if (altM > state.peakAltM) state.peakAltM = altM;

    // Achievement triggers
    const inAir = Boolean(aerial?.state?.active);
    const kph = speedMps * 3.6;
    if (inAir) unlockAchievement('first_flight');
    if (inAir && kph >= 215) unlockAchievement('mach1');
    if (altM >= 400) unlockAchievement('high_flyer');
    if (state.totalKm >= 5) unlockAchievement('traveler_5k');
    if (timeState && (timeState.hour >= 20 || timeState.hour <= 4)) unlockAchievement('night_owl');

    // #105 Speed Demon Streak & #106 Low-Altitude Daredevil Bonus
    if (inAir && kph >= 180) {
      speedStreak += dt;
      if (speedStreak >= 8) {
        speedStreak = 0;
        gameplayPack?.award?.({ naira: 1500, xp: 140, reason: '⚡ Speed Demon Streak!' });
        showFloatingPopup('⚡ Speed Demon +₦1,500');
      }
    } else speedStreak = 0;

    if (inAir && (aerial.state.agl || 99) < 15 && kph >= 95) {
      daredevilStreak += dt;
      if (daredevilStreak >= 5) {
        daredevilStreak = 0;
        unlockAchievement('daredevil');
        gameplayPack?.award?.({ naira: 1200, xp: 110, reason: '🔥 Low-Alt Daredevil!' });
      }
    } else daredevilStreak = 0;

    // #102 Mystery Crate pickup check
    if (cratePos) {
      crateMesh.rotation.y += dt * 1.8;
      crateMesh.position.y = cratePos.y + Math.sin(clock * 3) * 0.4;
      if (Math.hypot(focusPos.x - cratePos.x, focusPos.z - cratePos.z) < 5.5) {
        const prize = (1 + Math.floor(_rpgRng() * 5)) * 1000;
        cratePos = null;
        crateMesh.visible = false;
        unlockAchievement('crate_hunter');
        gameplayPack?.award?.({ naira: prize, xp: 180, reason: '🎁 Mystery Crate Jackpot!' });
        showFloatingPopup(`🎁 JACKPOT +₦${prize.toLocaleString()}!`);
      }
    }

    // #97 Ring-Rush update
    if (rush) {
      rush.timeLeft -= dt;
      rushRing.rotation.y += dt * 1.5;
      const d = Math.hypot(focusPos.x - rush.target.x, focusPos.y - rush.target.y, focusPos.z - rush.target.z);
      if (d < 10) {
        rush.left--;
        if (rush.left <= 0) {
          rush = null;
          rushRing.visible = false;
          unlockAchievement('ring_champ');
          gameplayPack?.award?.({ naira: 4000, xp: 300, reason: '💍 5-Ring Arcade Rush Cleared!' });
        } else {
          rush.target = rush.nextPt();
          rushRing.position.set(rush.target.x, rush.target.y, rush.target.z);
          onToast?.(`💍 ${rush.left} rings left! (${Math.round(rush.timeLeft)}s)`);
        }
      } else if (rush.timeLeft <= 0) {
        rush = null;
        rushRing.visible = false;
        onToast?.('⏱️ Ring-Rush timed out!');
      }
    }

    // #107 Skydive Bullseye Pad check
    if (bullseyePos && !inAir && Math.hypot(focusPos.x - bullseyePos.x, focusPos.z - bullseyePos.z) < 10) {
      bullseyePos = null;
      bullseyePad.visible = false;
      unlockAchievement('bullseye');
      gameplayPack?.award?.({ naira: 2000, xp: 200, reason: '🎯 Skydive Bullseye Landing!' });
    }

    saveTimer += dt;
    if (saveTimer > 8) { saveTimer = 0; persist(); }
  }

  return {
    group,
    get state() { return state; },
    get surgeActive() { return surgeTimer > 0; },
    hasUpgrade: (id) => state.owned.includes(id),
    buyItem,
    unlockAchievement,
    spawnMysteryCrate,
    startRingRush,
    startBullseyeDrop,
    showFloatingPopup,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      crateGeo.dispose(); crateMat.dispose();
      ringGeo.dispose(); ringMat.dispose();
      padGeo.dispose(); padMat.dispose();
      scene.remove(group);
    }
  };
}
