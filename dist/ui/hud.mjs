// Lightweight DOM HUD controller for interact prompts, aerial flight telemetry,
// navigation waypoint readout, and camera view pill (§3, §14).

import * as THREE from 'three';
import { detectNigerianLocation } from '../world/state-identity.mjs';

const _proj = new THREE.Vector3();

// 16-point compass so a bearing reads instantly at a glance mid-flight.
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function compassPoint(bearingDeg) {
  const i = Math.round(((bearingDeg % 360) / 22.5)) % 16;
  return COMPASS[i < 0 ? i + 16 : i];
}

// High-precision live distance formatter: 2 decimals in km so flying visibly ticks down every 10m!
function formatDistance(distM) {
  if (distM < 1000) return `${Math.max(1, Math.round(distM))} m`;
  return `${(distM / 1000).toFixed(2)} km`;
}

function formatEta(distM, speedMps) {
  const spd = Math.max(8, speedMps || 0);
  const sec = Math.round(distM / spd);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m < 60 ? `${m}m ${s}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function waypointText(waypoint, speedMps = 0) {
  return `🧭 ${waypoint.name} · ${formatDistance(waypoint.distM)} · ${compassPoint(waypoint.bearingDeg)} · ETA ${formatEta(waypoint.distM, speedMps)}`;
}

export function createHud({
  promptElement = document.getElementById('interactPrompt'),
  toastElement = document.getElementById('interactToast'),
  viewBadgeElement = document.getElementById('viewBadge'),
  aerialElement = document.getElementById('aerialHud'),
  waypointElement = document.getElementById('waypointHud')
} = {}) {
  let toastTimer = 0;
  let lastPromptId = null;
  let lastStateIso = '';
  let lastAerialText = '';
  let lastWaypointText = '';
  let lastGuideText = '';
  let lastGuideVisible = false;

  // Floating 3D on-screen destination guide badge (follows target in 3D view & shows live ticking km)
  const guideEl = document.createElement('div');
  guideEl.id = 'navTargetGuide';
  guideEl.hidden = true;
  guideEl.style.cssText = [
    'position:fixed', 'left:50%', 'top:50%', 'transform:translate(-50%,-50%)',
    'padding:6px 13px', 'background:rgba(28,31,34,0.88)', 'color:#fff8ea',
    'border:2.5px solid #f2b705', 'border-radius:999px',
    'font:800 12.5px ui-sans-serif,system-ui,sans-serif',
    'box-shadow:0 6px 20px rgba(0,0,0,0.42)', 'pointer-events:none',
    'white-space:nowrap', 'z-index:6'
  ].join(';');
  document.body.appendChild(guideEl);

  function showToast(text, duration = 3.5) {
    if (!toastElement || !text) return;
    toastElement.textContent = text;
    toastElement.hidden = false;
    toastTimer = duration;
  }

  function update(dt, {
    activePrompt = null,
    cameraMode = 'TP',
    fpBlend = 0,
    aerialState = null,
    waypoint = null,
    playerPos = null,
    playerGps = null,
    playerSpeed = 0,
    rainW = 0,
    rainGear = false,
    camera = null
  } = {}) {
    if (viewBadgeElement) {
      const label = aerialState?.active
        ? `SKY: ${aerialState.mode} · MAP (M)`
        : fpBlend > 0.02 && fpBlend < 0.98
          ? `VIEW: BLENDING (${Math.round(fpBlend * 100)}%)`
          : `VIEW: ${cameraMode === 'FP' ? 'FIRST PERSON (V)' : cameraMode === 'CHASE' ? 'CHASE CAM' : 'THIRD PERSON (V)'} · MAP (M)`;
      if (viewBadgeElement.textContent !== label) {
        viewBadgeElement.textContent = label;
      }
    }

    if (aerialElement) {
      if (aerialState && aerialState.active) {
        const craftTag = aerialState.airCraftName && aerialState.airCraftId !== 'hero'
          ? `${aerialState.airCraftName.toUpperCase()} · `
          : '';
        const gearTag = aerialState.boostGearName || 'SONIC';
        const modeLabel = aerialState.mode === 'FLIGHT'
          ? `${craftTag}${aerialState.boosting ? `⚡ ${gearTag} BOOST` : `✈️ ${gearTag} FLIGHT`}`
          : aerialState.mode;
        const controlsLabel = aerialState.mode === 'FLIGHT'
          ? '[Shift] Boost · [B] Speed Gear (Sonic/Supersonic/Warp) · [X] Plane/Jet/Chopper · [F] Land'
          : '[F] Power Flight · [X] Switch to Plane/Jet · [Shift/Q] Wingsuit · [Space] Chute';
        const spdVal = aerialState.airspeed >= 280
          ? `${(aerialState.airspeed * 3.6).toFixed(0)} km/h (Mach ${(aerialState.airspeed / 343).toFixed(1)})`
          : `${Math.round(aerialState.airspeed * 2.237)} mph`;
        const aglFt = Math.round(aerialState.agl * 3.281);
        const vsFpm = Math.round((aerialState.vy || 0) * 196.85);
        const vsTag = vsFpm >= 0 ? `+${vsFpm}` : `${vsFpm}`;
        const rainTag = rainW > 0.35 ? (rainGear ? ' · ☔ RAIN GEAR ON' : ' · 🌧 RAIN') : '';
        const text = `ALT ${aglFt} ft AGL · ${modeLabel} · ${spdVal} · ${vsTag} fpm${rainTag} | ${controlsLabel}`;
        if (text !== lastAerialText) {
          aerialElement.textContent = text;
          lastAerialText = text;
        }
        aerialElement.hidden = false;
      } else {
        aerialElement.hidden = true;
      }
    }

    if (waypointElement) {
      const loc = playerGps ? detectNigerianLocation(playerGps.lat, playerGps.lng) : null;
      if (loc && loc.stateIso !== lastStateIso && !aerialState?.active) {
        lastStateIso = loc.stateIso;
        showToast(loc.welcome, 4.2);
      } else if (!loc) {
        lastStateIso = '';
      }
      const districtLabel = loc ? loc.label : null;
      const spd = aerialState?.active ? aerialState.airspeed : playerSpeed;
      if (waypoint && waypoint.active) {
        const wText = waypointText(waypoint, spd);
        const text = districtLabel
          ? `📍 ${districtLabel}  |  ${wText}`
          : wText;
        if (text !== lastWaypointText) {
          waypointElement.textContent = text;
          lastWaypointText = text;
        }
        waypointElement.hidden = false;
      } else if (districtLabel) {
        const text = `📍 ${districtLabel}`;
        if (text !== lastWaypointText) {
          waypointElement.textContent = text;
          lastWaypointText = text;
        }
        waypointElement.hidden = false;
      } else {
        waypointElement.hidden = true;
        lastWaypointText = '';
      }

      // Update floating 3D screen-projected destination guide marker
      if (waypoint && waypoint.active && camera) {
        _proj.set(waypoint.x, (playerPos ? playerPos.y : 0) + 34, waypoint.z);
        _proj.project(camera);
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 720;
        const behind = _proj.z > 1;
        let sx = ((_proj.x * (behind ? -1 : 1)) * 0.5 + 0.5) * w;
        let sy = ((-_proj.y * (behind ? -1 : 1)) * 0.5 + 0.5) * h;
        const padX = 120, padY = 72;
        let arrow = '🎯';
        if (behind || sx < padX || sx > w - padX || sy < padY || sy > h - padY) {
          if (sx < padX) arrow = '◀ 🎯';
          else if (sx > w - padX) arrow = '🎯 ▶';
          else if (sy < padY) arrow = '▲ 🎯';
          else arrow = '▼ 🎯';
          sx = Math.max(padX, Math.min(w - padX, sx));
          sy = Math.max(padY, Math.min(h - padY, behind ? h - padY : sy));
        }
        guideEl.style.left = `${Math.round(sx)}px`;
        guideEl.style.top = `${Math.round(sy)}px`;
        const gText = `${arrow} ${waypoint.name} · ${formatDistance(waypoint.distM)}`;
        if (gText !== lastGuideText) {
          guideEl.textContent = gText;
          lastGuideText = gText;
        }
        if (!lastGuideVisible) {
          guideEl.hidden = false;
          lastGuideVisible = true;
        }
      } else if (lastGuideVisible) {
        guideEl.hidden = true;
        lastGuideVisible = false;
      }
    }

    if (promptElement) {
      if (activePrompt && !aerialState?.active) {
        if (lastPromptId !== activePrompt.id) {
          promptElement.textContent = activePrompt.prompt;
          lastPromptId = activePrompt.id;
        }
        promptElement.hidden = false;
      } else {
        promptElement.hidden = true;
        lastPromptId = null;
      }
    }

    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      if (toastTimer === 0 && toastElement) {
        toastElement.hidden = true;
      }
    }
  }

  return {
    showToast,
    update,
    dispose() {}
  };
}
