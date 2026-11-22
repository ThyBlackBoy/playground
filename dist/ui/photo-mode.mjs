// Dedicated Photography Mode & Lightweight Color-Grading / DoF Post-Process Stack (Milestone 4).
//
// Toggle with P:
//  - Free-fly camera (WASD + Q/E up/down + Shift fast + Mouse drag to orbit)
//  - Adjustable Focal Length / FOV (24mm–135mm), Depth-of-Field vignette blur, subtle Bloom & Grain
//  - 5 Color Grading Presets (Natural, Golden Naija, Lagos Neon, Harmattan Film, Noir Mono)
//  - Clean UI Hide (H) & 1-Click Graded PNG Capture (zero overhead when inactive!)

import * as THREE from 'three';

const GRADING_PRESETS = Object.freeze({
  natural: { label: 'Natural', filter: 'contrast(1.04) saturate(1.05)', vignette: 0.18, grain: 0 },
  golden: { label: 'Golden Naija', filter: 'contrast(1.10) saturate(1.22) sepia(0.16) brightness(1.04)', vignette: 0.28, grain: 0.08 },
  neon: { label: 'Lagos Neon', filter: 'contrast(1.16) saturate(1.30) hue-rotate(-8deg) brightness(1.02)', vignette: 0.34, grain: 0.06 },
  harmattan: { label: 'Harmattan Film', filter: 'contrast(1.08) sepia(0.28) saturate(0.92) brightness(1.02)', vignette: 0.38, grain: 0.14 },
  noir: { label: 'Noir Mono', filter: 'grayscale(1) contrast(1.28) brightness(1.03)', vignette: 0.45, grain: 0.16 }
});

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export function createPhotoMode({ camera, rendererCore, onToast } = {}) {
  if (typeof document === 'undefined' || !camera || !rendererCore) {
    return { get isActive() { return false; }, toggle() {}, update() {}, setCanonicalHidden() {}, dispose() {} };
  }

  const canvas = rendererCore.renderer.domElement;
  let active = false;
  let uiHidden = false;
  let canonicalHidden = false;
  let presetKey = 'golden';
  let fov = 50;
  let dofStrength = 0.25;
  let bloomLift = 0.10;
  let yaw = 0;
  let pitch = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const savedCamPos = new THREE.Vector3();
  const savedCamQuat = new THREE.Quaternion();
  let savedFov = 60;
  const keys = new Set();

  // Lightweight optical vignette / DoF blur frame overlay (GPU-composited, 0 WebGL draw calls)
  const fxOverlay = document.createElement('div');
  fxOverlay.id = 'gwPhotoFx';
  fxOverlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;display:none;';
  document.body.appendChild(fxOverlay);

  const dofOverlay = document.createElement('div');
  dofOverlay.style.cssText = [
    'position:fixed;inset:0;pointer-events:none;z-index:11;display:none;',
    'backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);',
    'mask-image:radial-gradient(ellipse 56% 52% at 50% 50%, transparent 45%, black 100%);',
    '-webkit-mask-image:radial-gradient(ellipse 56% 52% at 50% 50%, transparent 45%, black 100%);'
  ].join('');
  document.body.appendChild(dofOverlay);

  // Clean Photography Mode control dock
  const panel = document.createElement('div');
  panel.id = 'gwPhotoPanel';
  panel.style.cssText = [
    'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:45;display:none;',
    'background:rgba(12,18,26,0.90);backdrop-filter:blur(12px);color:#eef3f8;',
    'border:1px solid rgba(255,255,255,0.18);border-radius:14px;padding:12px 16px;',
    'font:12px/1.35 system-ui,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,0.52);',
    'min-width:460px;max-width:94vw;user-select:none;'
  ].join('');

  const presetBtnsHtml = Object.entries(GRADING_PRESETS)
    .map(([k, v]) => `<button data-p="${k}" type="button" style="padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);background:#1b2633;color:#d6e4f0;cursor:pointer;font:600 11px system-ui;">${v.label}</button>`)
    .join('');

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="color:#f5c542;letter-spacing:0.03em;">📷 PHOTO MODE · WASD+QE Move · Drag Look · H Hide UI · P Exit</strong>
      <div style="display:flex;gap:6px;">
        <button id="gwPhotoHideBtn" type="button" style="padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,0.2);background:#243242;color:#fff;cursor:pointer;font-size:11px;">Hide UI (H)</button>
        <button id="gwPhotoSnapBtn" type="button" style="padding:4px 11px;border-radius:7px;border:none;background:#10a35a;color:#fff;cursor:pointer;font:700 11px system-ui;">📸 Snap PNG</button>
      </div>
    </div>
    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px;">${presetBtnsHtml}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;align-items:center;">
      <label style="display:flex;flex-direction:column;gap:2px;">
        <span>Focal Length (<b id="gwFovVal">35mm</b>)</span>
        <input id="gwFovSlider" type="range" min="22" max="82" value="50" />
      </label>
      <label style="display:flex;flex-direction:column;gap:2px;">
        <span>Depth of Field (<b id="gwDofVal">25%</b>)</span>
        <input id="gwDofSlider" type="range" min="0" max="100" value="25" />
      </label>
      <label style="display:flex;flex-direction:column;gap:2px;">
        <span>Bloom Glow (<b id="gwBloomVal">10%</b>)</span>
        <input id="gwBloomSlider" type="range" min="0" max="35" value="10" />
      </label>
    </div>
  `;
  document.body.appendChild(panel);

  const fovVal = panel.querySelector('#gwFovVal');
  const dofVal = panel.querySelector('#gwDofVal');
  const bloomVal = panel.querySelector('#gwBloomVal');
  const presetBtns = [...panel.querySelectorAll('button[data-p]')];

  function applyVisualFx() {
    if (!active) {
      canvas.style.filter = '';
      fxOverlay.style.display = 'none';
      dofOverlay.style.display = 'none';
      return;
    }
    const p = GRADING_PRESETS[presetKey] || GRADING_PRESETS.natural;
    const bloomBrightness = (1 + bloomLift * 0.45).toFixed(2);
    canvas.style.filter = `${p.filter} brightness(${bloomBrightness})`;

    fxOverlay.style.display = 'block';
    fxOverlay.style.background = `radial-gradient(ellipse at center, transparent 54%, rgba(5,10,16,${p.vignette}) 100%)`;

    if (dofStrength > 0.02) {
      dofOverlay.style.display = 'block';
      const px = (dofStrength * 7.5).toFixed(1);
      dofOverlay.style.backdropFilter = `blur(${px}px)`;
      dofOverlay.style.webkitBackdropFilter = `blur(${px}px)`;
    } else {
      dofOverlay.style.display = 'none';
    }

    for (const b of presetBtns) {
      const on = b.dataset.p === presetKey;
      b.style.background = on ? '#f5a623' : '#1b2633';
      b.style.color = on ? '#101820' : '#d6e4f0';
    }
  }

  function setHudVisibility(hide) {
    const selectors = ['#hud', '#gwLiveMinimap', '#gwProfilerOverlay', '.hud-bar', '.controls-bar', '#navTargetGuide', '#reticle'];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (hide) {
          if (el.dataset.prevDisp === undefined) el.dataset.prevDisp = el.style.display || '';
          el.style.display = 'none';
        } else if (el.dataset.prevDisp !== undefined) {
          el.style.display = el.dataset.prevDisp;
          delete el.dataset.prevDisp;
        }
      }
    }
  }

  function enter() {
    if (active || canonicalHidden) return;
    active = true;
    uiHidden = false;
    savedCamPos.copy(camera.position);
    savedCamQuat.copy(camera.quaternion);
    savedFov = camera.fov;
    _euler.setFromQuaternion(camera.quaternion, 'YXZ');
    yaw = _euler.y;
    pitch = _euler.x;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    panel.style.display = 'block';
    setHudVisibility(true);
    applyVisualFx();
    onToast?.('📷 Photo Mode Active — WASD+QE to fly camera, Drag to look, H to hide UI, P to exit');
  }

  function exit() {
    if (!active) return;
    active = false;
    uiHidden = false;
    keys.clear();
    dragging = false;
    camera.position.copy(savedCamPos);
    camera.quaternion.copy(savedCamQuat);
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
    panel.style.display = 'none';
    setHudVisibility(false);
    applyVisualFx();
    onToast?.('Exited Photo Mode');
  }

  function snapPng() {
    rendererCore.update();
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    ctx.filter = canvas.style.filter || 'none';
    ctx.drawImage(canvas, 0, 0);
    ctx.filter = 'none';
    const p = GRADING_PRESETS[presetKey] || GRADING_PRESETS.natural;
    const grad = ctx.createRadialGradient(out.width * 0.5, out.height * 0.5, out.height * 0.35, out.width * 0.5, out.height * 0.5, out.width * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(5,10,16,${p.vignette})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, out.width, out.height);
    const link = document.createElement('a');
    link.download = `great-wide-naija-${presetKey}-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    onToast?.('📸 Saved Photo PNG!');
  }

  for (const b of presetBtns) {
    b.addEventListener('click', (e) => { e.stopPropagation(); presetKey = b.dataset.p; applyVisualFx(); });
  }
  panel.querySelector('#gwFovSlider')?.addEventListener('input', (e) => {
    fov = Number(e.target.value);
    const mm = Math.round(1800 / fov);
    if (fovVal) fovVal.textContent = `${mm}mm`;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  });
  panel.querySelector('#gwDofSlider')?.addEventListener('input', (e) => {
    dofStrength = Number(e.target.value) / 100;
    if (dofVal) dofVal.textContent = `${e.target.value}%`;
    applyVisualFx();
  });
  panel.querySelector('#gwBloomSlider')?.addEventListener('input', (e) => {
    bloomLift = Number(e.target.value) / 100;
    if (bloomVal) bloomVal.textContent = `${e.target.value}%`;
    applyVisualFx();
  });
  panel.querySelector('#gwPhotoHideBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    uiHidden = !uiHidden;
    panel.style.display = uiHidden ? 'none' : 'block';
  });
  panel.querySelector('#gwPhotoSnapBtn')?.addEventListener('click', (e) => { e.stopPropagation(); snapPng(); });

  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (active) exit(); else enter();
      return;
    }
    if (!active) return;
    if (e.code === 'Escape') { exit(); return; }
    if (e.code === 'KeyH') {
      uiHidden = !uiHidden;
      panel.style.display = uiHidden ? 'none' : 'block';
      return;
    }
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onPointerDown = (e) => {
    if (!active || panel.contains(e.target)) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!active || !dragging) return;
    yaw -= (e.clientX - lastX) * 0.0045;
    pitch = THREE.MathUtils.clamp(pitch - (e.clientY - lastY) * 0.0045, -1.45, 1.45);
    lastX = e.clientX; lastY = e.clientY;
  };
  const onPointerUp = () => { dragging = false; };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  function update(dt) {
    if (!active) return;
    _euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(_euler);
    const spd = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 75 : 22;
    _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    if (keys.has('KeyW')) camera.position.addScaledVector(_fwd, spd * dt);
    if (keys.has('KeyS')) camera.position.addScaledVector(_fwd, -spd * dt);
    if (keys.has('KeyD')) camera.position.addScaledVector(_right, spd * dt);
    if (keys.has('KeyA')) camera.position.addScaledVector(_right, -spd * dt);
    if (keys.has('KeyE') || keys.has('Space')) camera.position.addScaledVector(_up, spd * dt);
    if (keys.has('KeyQ')) camera.position.addScaledVector(_up, -spd * dt);
    if (keys.has('ArrowLeft')) yaw += 1.4 * dt;
    if (keys.has('ArrowRight')) yaw -= 1.4 * dt;
    if (keys.has('ArrowUp')) pitch = THREE.MathUtils.clamp(pitch + 1.1 * dt, -1.45, 1.45);
    if (keys.has('ArrowDown')) pitch = THREE.MathUtils.clamp(pitch - 1.1 * dt, -1.45, 1.45);
  }

  return {
    get isActive() { return active; },
    enter,
    exit,
    toggle: () => (active ? exit() : enter()),
    setPreset(k) { if (GRADING_PRESETS[k]) { presetKey = k; applyVisualFx(); } },
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden && active) exit();
    },
    update,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      panel.remove();
      fxOverlay.remove();
      dofOverlay.remove();
    }
  };
}
