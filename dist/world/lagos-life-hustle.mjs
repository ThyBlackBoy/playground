// Lagos Life Hustle Core: Mainland-to-Island Tiers, Active 3D Hustle Gigs (Shift+H),
// NEPA Blackout & Plot-Twist Cards, and Shareable Life Card (Shift+K).
//
// Zero per-frame allocations; only active in live Real Nigeria play (hidden in canonical verify).

import * as THREE from 'three';
import { latLngToLocal } from './geo.mjs';
import { createLagosAgberoChase } from './lagos-agbero.mjs';

const TIERS = [
  { minNaira: 0, label: 'Agege Self-Contain' },
  { minNaira: 10000, label: 'Yaba Tech Pad' },
  { minNaira: 35000, label: 'Ikeja GRA Duplex' },
  { minNaira: 100000, label: 'Lekki Phase 1 Terrace' },
  { minNaira: 250000, label: 'Banana Island Oga' }
];

export const LAGOS_HUSTLE_GIGS = Object.freeze([
  { id: 'gig-yaba', title: 'Tech Parcel to Yaba / Tejuosho', lat: 6.5070, lng: 3.3690, reward: 4000, xp: 280 },
  { id: 'gig-ikeja', title: 'Hot Jollof Delivery to Ikeja Allen', lat: 6.6018, lng: 3.3515, reward: 4500, xp: 320 },
  { id: 'gig-3mb', title: 'Danfo Express Run across Third Mainland', lat: 6.5072, lng: 3.4042, reward: 5500, xp: 380 },
  { id: 'gig-lekki', title: 'VIP Courier to Lekki–Ikoyi Link Bridge', lat: 6.4472, lng: 3.4576, reward: 6500, xp: 420 },
  { id: 'gig-balogun', title: 'Ankara Fabric Pickup at Balogun Market', lat: 6.4549, lng: 3.3886, reward: 4800, xp: 340 },
  { id: 'gig-nnpc', title: 'Fuel & Dispatch Run to NNPC Oworonshoki', lat: 6.5442, lng: 3.3958, reward: 5000, xp: 350 },
  { id: 'gig-iddo', title: 'Ketu → Iddo Motor Park Danfo Express', lat: 6.4718, lng: 3.3822, reward: 5800, xp: 400 },
  { id: 'gig-blueline', title: 'Marina Blue Line Station Commuter Drop', lat: 6.4535, lng: 3.3838, reward: 4600, xp: 330 },
  { id: 'gig-apapa', title: 'Apapa Container Wharf Dispatch Run', lat: 6.4405, lng: 3.3685, reward: 6200, xp: 440 }
]);

const PLOT_TWISTS = [
  {
    id: 'nepa',
    title: '⚡ NEPA Just Took Light!',
    body: 'The whole street just went dark — generators kicking on across Lagos.',
    isBlackout: true,
    a: { label: 'Buy Gen Fuel (-₦800)', naira: -800, xp: 140, toast: '⛽ Gen is humming! Lights back on (+140 XP).' },
    b: { label: 'Wait for NEPA (+₦500)', naira: 500, xp: 80, toast: '🕯️ Saved fuel money! NEPA restored light (+₦500).' }
  },
  {
    id: 'lastma',
    title: '🚨 LASTMA Flagged You Near Oshodi!',
    body: 'Officer is waving your Danfo over by the interchange.',
    a: { label: 'Settle Fine (-₦1,500)', naira: -1500, xp: 120, toast: '🧾 Cleared with LASTMA — smooth road ahead!' },
    b: { label: 'Floor It to 3MB (+₦2,500)', naira: 2500, xp: 200, toast: '💨 Escaped onto Third Mainland Bridge! +₦2,500 Hustle!' }
  },
  {
    id: 'landlord',
    title: '🏠 Landlord Calling: Rent Reminder!',
    body: '"My friend, this month rent don due o!"',
    a: { label: 'Pay Rent (-₦2,000)', naira: -2000, xp: 260, toast: '🔑 Rent paid in full! Landlord is smiling (+260 XP).' },
    b: { label: '"Alert Dey Come" (+₦1,000)', naira: 1000, xp: 90, toast: '📱 Bought 48 hours of Lagos hustle time (+₦1,000).' }
  },
  {
    id: 'suya',
    title: '🍢 Hot Mallam Suya at the Junction!',
    body: 'Fresh peppered beef suya + cold Zobo steaming on the grill.',
    a: { label: 'Buy Suya (-₦500)', naira: -500, xp: 110, toast: '🔥 Suya energy boost! Sprint stamina refreshed!' },
    b: { label: 'Hustle First (+₦800)', naira: 800, xp: 60, toast: '💼 Stayed locked in on the grind (+₦800).' }
  },
  {
    id: 'agbero',
    title: '🏃‍♂️ Agbero Chasing Your Ride!',
    body: '"Owo mi da?! Drop bus-stop booking money before you move!"',
    a: { label: 'Settle Agbero (-₦500)', naira: -500, xp: 130, toast: '🤝 Street cleared! Agbero hailed you "Chairman!" (+130 XP).' },
    b: { label: 'Step on Gas (+₦1,800)', naira: 1800, xp: 220, toast: '💨 Passengers cheering: "No mind them!" Dodged clean (+₦1,800)!' }
  },
  {
    id: 'holdup',
    title: '🚦 Rush-Hour Hold-Up on 3MB!',
    body: 'Bumper-to-bumper Lagos traffic ahead — Gala & LaCasera hawkers weaving through lanes.',
    a: { label: 'Buy Gala & Drink (-₦600)', naira: -600, xp: 120, toast: '🥤 Classic Lagos traffic survival kit! Energy restored (+120 XP).' },
    b: { label: 'Take Shortcut (+₦1,400)', naira: 1400, xp: 180, toast: '🛣️ Smart Lagos driver! Beat the rush-hour hold-up (+₦1,400)!' }
  }
];

export function getLivingTier(naira = 0) {
  let t = TIERS[0];
  for (const tier of TIERS) if (naira >= tier.minNaira) t = tier;
  return t.label;
}

export function createLagosLifeHustle({ scene, terrain, gameplayPack, rendererCore, getActiveVehicle, onToast }) {
  let canonicalHidden = false;
  let eventTimer = 95;
  let twistIdx = 0;
  let blackoutTimer = 0;
  let cardEl = null;
  const agberoChase = createLagosAgberoChase({ scene, terrain, gameplayPack, getActiveVehicle, onToast });

  // Active 3D Hustle Gig Beacon Pillar (1 mesh, hidden unless a gig is active)
  const beaconGeo = new THREE.CylinderGeometry(1.1, 2.2, 68, 12, 1, true);
  beaconGeo.translate(0, 34, 0);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x10b981, transparent: true, opacity: 0.34,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const gigBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  gigBeacon.visible = false;
  if (scene) scene.add(gigBeacon);

  let activeGig = null;
  let gigIdx = 0;
  const _gigPt = { x: 0, z: 0 };

  function startHustleGig() {
    if (!terrain.realMode || !terrain.origin) {
      onToast?.('🗺️ Open Map (M) & Sky-Drop into Lagos to start a 3D Lagos Hustle Gig!', 4.0);
      return;
    }
    activeGig = LAGOS_HUSTLE_GIGS[gigIdx % LAGOS_HUSTLE_GIGS.length];
    gigIdx++;
    latLngToLocal(activeGig.lat, activeGig.lng, terrain.origin, _gigPt);
    const gy = terrain.height(_gigPt.x, _gigPt.z);
    gigBeacon.position.set(_gigPt.x, gy, _gigPt.z);
    gigBeacon.visible = true;
    const distKm = (Math.hypot(_gigPt.x, _gigPt.z) / 1000).toFixed(1);
    onToast?.(`💼 HUSTLE GIG: ${activeGig.title} (${distKm} km) — Follow the green pillar for +₦${activeGig.reward.toLocaleString()}!`, 5.5);
  }

  function dismissCard() {
    if (cardEl && cardEl.parentNode) cardEl.parentNode.removeChild(cardEl);
    cardEl = null;
  }

  function showTwistCard(twist) {
    if (typeof document === 'undefined' || canonicalHidden) return;
    dismissCard();
    if (twist.isBlackout) blackoutTimer = 18;
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;right:18px;bottom:86px;z-index:1200;max-width:300px;background:rgba(15,23,42,0.92);color:#f8fafc;border:1px solid rgba(242,183,5,0.65);border-radius:12px;padding:12px 14px;font:500 13px/1.35 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,0.45);backdrop-filter:blur(8px);';
    el.innerHTML = `<div style="font-weight:700;color:#fde047;margin-bottom:4px">${twist.title}</div><div style="opacity:0.9;margin-bottom:10px">${twist.body}</div><div style="display:flex;gap:8px"><button data-choice="a" style="flex:1;padding:6px 8px;border:none;border-radius:8px;background:#0e7c47;color:#fff;font-weight:600;cursor:pointer;font-size:12px">${twist.a.label}</button><button data-choice="b" style="flex:1;padding:6px 8px;border:none;border-radius:8px;background:#1e293b;color:#fde047;border:1px solid #f2b705;font-weight:600;cursor:pointer;font-size:12px">${twist.b.label}</button></div>`;
    el.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('button[data-choice]');
      if (!btn) return;
      const pick = btn.dataset.choice === 'a' ? twist.a : twist.b;
      gameplayPack?.award?.({ naira: pick.naira, xp: pick.xp, reason: '' });
      onToast?.(pick.toast, 4.0);
      if (twist.isBlackout) blackoutTimer = 0;
      dismissCard();
    });
    document.body.appendChild(el);
    cardEl = el;
    setTimeout(() => { if (cardEl === el) dismissCard(); }, 18000);
  }

  /** 1-click viral Lagos Life Card PNG export (Shift+K). */
  function exportLagosLifeCard() {
    const srcCanvas = rendererCore?.renderer?.domElement;
    if (!srcCanvas) return;
    const out = document.createElement('canvas');
    out.width = srcCanvas.width || 1280;
    out.height = srcCanvas.height || 720;
    const ctx = out.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, out.width, out.height);
    const barH = Math.round(out.height * 0.14);
    ctx.fillStyle = 'rgba(10, 16, 28, 0.84)';
    ctx.fillRect(0, out.height - barH, out.width, barH);
    ctx.fillStyle = '#0e7c47';
    ctx.fillRect(0, out.height - barH, out.width, 4);
    const st = gameplayPack?.getStats?.() || { naira: 1500, rank: 'JJC Explorer' };
    const place = terrain.realMode && terrain.origin?.name ? terrain.origin.name : 'Zuma Rock · Nigeria';
    const tier = getLivingTier(st.naira || 0);
    ctx.fillStyle = '#fde047';
    ctx.font = `700 ${Math.round(barH * 0.34)}px system-ui, sans-serif`;
    ctx.fillText(`GREAT WIDE NAIJA  ·  ${place}`, 26, out.height - barH * 0.54);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `600 ${Math.round(barH * 0.26)}px system-ui, sans-serif`;
    ctx.fillText(`₦${(st.naira || 0).toLocaleString()}   |   ${st.rank || 'Lagos Hustler'}   |   ${tier}`, 26, out.height - barH * 0.18);
    const a = document.createElement('a');
    a.download = `lagos-life-card-${Date.now()}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
    onToast?.('📸 Lagos Life Card saved! Ready to share on X & TikTok!', 4.0);
  }

  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyK' && e.shiftKey) exportLagosLifeCard();
    else if (e.code === 'KeyH' && e.shiftKey) startHustleGig();
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  function update(dt, focusPos) {
    if (canonicalHidden || !terrain.realMode) {
      dismissCard();
      gigBeacon.visible = false;
      return;
    }
    if (activeGig && focusPos && terrain.origin) {
      latLngToLocal(activeGig.lat, activeGig.lng, terrain.origin, _gigPt);
      const gy = terrain.height(_gigPt.x, _gigPt.z);
      gigBeacon.position.set(_gigPt.x, gy, _gigPt.z);
      gigBeacon.rotation.y += dt * 1.4;
      gigBeacon.visible = true;
      const dist = Math.hypot(focusPos.x - _gigPt.x, focusPos.z - _gigPt.z);
      if (dist < 28) {
        const prevTier = getLivingTier(gameplayPack?.getStats?.()?.naira || 0);
        gameplayPack?.award?.({ naira: activeGig.reward, xp: activeGig.xp, reason: `✅ Gig Complete: ${activeGig.title}!` });
        const nextTier = getLivingTier(gameplayPack?.getStats?.()?.naira || 0);
        if (nextTier !== prevTier) {
          onToast?.(`🏡 LIVING UPGRADE! You moved up to: ${nextTier}!`, 5.0);
        }
        activeGig = null;
        gigBeacon.visible = false;
      }
    }
    if (blackoutTimer > 0) {
      blackoutTimer = Math.max(0, blackoutTimer - dt);
      if (rendererCore?.renderer) rendererCore.renderer.toneMappingExposure = blackoutTimer > 0 ? 0.52 : 1.0;
    }
    agberoChase.update(dt, focusPos);
    eventTimer -= dt;
    if (eventTimer <= 0) {
      eventTimer = 115;
      showTwistCard(PLOT_TWISTS[twistIdx % PLOT_TWISTS.length]);
      twistIdx++;
    }
  }

  return {
    startHustleGig,
    exportLagosLifeCard,
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      agberoChase.setCanonicalHidden(canonicalHidden);
      if (canonicalHidden) { dismissCard(); gigBeacon.visible = false; }
    },
    update,
    dispose() {
      dismissCard();
      agberoChase.dispose();
      beaconGeo.dispose(); beaconMat.dispose();
      if (scene) scene.remove(gigBeacon);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
    }
  };
}
