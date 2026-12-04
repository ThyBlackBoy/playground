// Cinematic Lagos Sunset Flyover Camera (Shift+F)
// 24-second continuous Catmull-Rom spline sweeping over Lagos Lagoon, Lekki–Ikoyi Link Bridge,
// Civic Towers VI, Marina / NECOM House skyline, and Eko Atlantic Azuri Towers while smoothly
// advancing sunset (17.5h) into glowing Lagos nightfall (19.6h) so windows ignite floor-by-floor.

import * as THREE from 'three';
import { latLngToLocal, haversineMeters } from '../world/geo.mjs';

const TOUR_DURATION = 24.0;
const LAGOS_ANCHOR = { lat: 6.4478, lng: 3.4492, dropAlt: 120, name: 'Lekki–Ikoyi · Lagos Coast' };

const WAYPOINTS = Object.freeze([
  // 0: Lagoon approach looking toward Lekki-Ikoyi A-frame pylon
  { lat: 6.4530, lng: 3.4575, alt: 46, lookLat: 6.4478, lookLng: 3.4492, lookAlt: 36, label: '01/05 · LAGOS LAGOON' },
  // 1: Dramatic bank right past the 82m Lekki-Ikoyi Link Bridge pylon & cables
  { lat: 6.4488, lng: 3.4508, alt: 68, lookLat: 6.4468, lookLng: 3.4475, lookAlt: 42, label: '02/05 · LEKKI–IKOYI PYLON' },
  // 2: Gliding down Five Cowries Creek past Civic Towers & Ikoyi glass towers
  { lat: 6.4375, lng: 3.4465, alt: 74, lookLat: 6.4337, lookLng: 3.4435, lookAlt: 46, label: '03/05 · VICTORIA ISLAND & CIVIC TOWERS' },
  // 3: Banking across VI & Ikoyi toward Marina / NECOM House (160m)
  { lat: 6.4455, lng: 3.4135, alt: 135, lookLat: 6.4508, lookLng: 3.3941, lookAlt: 82, label: '04/05 · MARINA SKYLINE · NECOM 160M' },
  // 4: Wide oceanfront pullback over Eko Atlantic Azuri Towers at nightfall
  { lat: 6.4055, lng: 3.4285, alt: 148, lookLat: 6.4165, lookLng: 3.4182, lookAlt: 58, label: '05/05 · EKO ATLANTIC · NIGHTFALL' }
]);

export function createLagosFlyover({ camera, terrain, time, hud, triggerRealNigeriaSkyDrop }) {
  const _pos = new THREE.Vector3();
  const _look = new THREE.Vector3();
  const _pt = { x: 0, z: 0 };

  let active = false;
  let elapsed = 0;
  let savedFov = 58;
  let savedHour = 17.5;
  let posCurve = null;
  let lookCurve = null;
  let bannerEl = null;
  let labelEl = null;
  let clockEl = null;

  function ensureBanner() {
    if (bannerEl) return;
    bannerEl = document.createElement('div');
    bannerEl.style.cssText = [
      'position:fixed', 'left:20px', 'bottom:24px', 'z-index:1200', 'pointer-events:none',
      'background:rgba(10,14,22,0.74)', 'backdrop-filter:blur(8px)',
      'border:1px solid rgba(255,204,112,0.38)', 'border-radius:10px',
      'padding:10px 14px', 'color:#f7f2e6', 'font-family:system-ui,-apple-system,sans-serif',
      'display:none', 'min-width:270px', 'box-shadow:0 8px 28px rgba(0,0,0,0.45)'
    ].join(';');
    bannerEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;letter-spacing:0.14em;color:#f5b942;font-weight:700;">
        <span>LAGOS COAST · 1:1 FLYOVER</span>
        <span data-fly-clock>17:30 WAT</span>
      </div>
      <div data-fly-label style="font-size:14px;font-weight:700;margin-top:3px;letter-spacing:0.03em;">01/05 · LAGOS LAGOON</div>
      <div style="font-size:11px;color:rgba(247,242,230,0.72);margin-top:4px;">Shift+R Record 10s Clip · Shift+F or Esc to Exit</div>
    `;
    document.body.appendChild(bannerEl);
    labelEl = bannerEl.querySelector('[data-fly-label]');
    clockEl = bannerEl.querySelector('[data-fly-clock]');
  }

  function buildSplines() {
    if (!terrain.origin) return false;
    const posPts = [];
    const lookPts = [];
    for (let i = 0; i < WAYPOINTS.length; i++) {
      const w = WAYPOINTS[i];
      latLngToLocal(w.lat, w.lng, terrain.origin, _pt);
      posPts.push(new THREE.Vector3(_pt.x, w.alt, _pt.z));
      latLngToLocal(w.lookLat, w.lookLng, terrain.origin, _pt);
      lookPts.push(new THREE.Vector3(_pt.x, w.lookAlt, _pt.z));
    }
    posCurve = new THREE.CatmullRomCurve3(posPts, true, 'catmullrom', 0.45);
    lookCurve = new THREE.CatmullRomCurve3(lookPts, true, 'catmullrom', 0.45);
    return true;
  }

  function start() {
    if (active) return;
    const farFromLagos = !terrain.realMode || !terrain.origin ||
      haversineMeters(terrain.origin.lat, terrain.origin.lng, LAGOS_ANCHOR.lat, LAGOS_ANCHOR.lng) > 9000;
    if (farFromLagos && triggerRealNigeriaSkyDrop) {
      triggerRealNigeriaSkyDrop(LAGOS_ANCHOR);
    }
    if (!buildSplines()) return;
    ensureBanner();
    savedFov = camera.fov;
    savedHour = time.getHour();
    camera.fov = 52;
    camera.updateProjectionMatrix();
    elapsed = 0;
    active = true;
    bannerEl.style.display = 'block';
    hud?.showToast('🎬 Lagos Sunset Flyover active! Press Shift+R to record a clip or Shift+F to exit.', 4.5);
  }

  function stop() {
    if (!active) return;
    active = false;
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
    time.setHour(savedHour);
    if (bannerEl) bannerEl.style.display = 'none';
    hud?.showToast('🎬 Exited Lagos Flyover — back in control!');
  }

  function toggle() {
    if (active) stop();
    else start();
  }

  function update(dt, focusOut) {
    if (!active || !posCurve || !lookCurve) return false;
    elapsed = (elapsed + dt) % TOUR_DURATION;
    const u = elapsed / TOUR_DURATION;

    posCurve.getPoint(u, _pos);
    lookCurve.getPoint(u, _look);
    camera.position.copy(_pos);
    camera.lookAt(_look);

    // Smooth sunset progression: 17.5h (golden hour) -> 19.65h (full glowing Lagos night)
    const hr = 17.5 + 2.15 * Math.min(1, u * 1.08);
    time.setHour(hr);

    if (focusOut) focusOut.copy(_pos);

    if (labelEl && clockEl) {
      const idx = Math.min(WAYPOINTS.length - 1, Math.floor(u * WAYPOINTS.length));
      labelEl.textContent = WAYPOINTS[idx].label;
      const hInt = Math.floor(hr);
      const mInt = Math.floor((hr - hInt) * 60);
      clockEl.textContent = `${String(hInt).padStart(2, '0')}:${String(mInt).padStart(2, '0')} WAT`;
    }
    return true;
  }

  return {
    get active() { return active; },
    start,
    stop,
    toggle,
    update
  };
}
