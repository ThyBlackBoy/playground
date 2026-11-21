// Lightweight DOM HUD controller for interact prompts, aerial flight telemetry,
// navigation waypoint readout, and camera view pill (§3, §14).

import { getLagosDistrictAt } from '../world/lagos-districts.mjs';
import { detectPortHarcourtDistrict } from '../world/city-life-venues.mjs';

// 16-point compass so a bearing reads instantly at a glance mid-flight.
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function compassPoint(bearingDeg) {
  const i = Math.round(((bearingDeg % 360) / 22.5)) % 16;
  return COMPASS[i < 0 ? i + 16 : i];
}

function formatDistance(distM) {
  if (distM < 1000) return `${Math.max(1, Math.round(distM))} m`;
  if (distM < 10000) return `${(distM / 1000).toFixed(1)} km`;
  return `${Math.round(distM / 1000)} km`;
}

// Live GPS pill: "🧭 Lekki · 1.2 km · NNE". Out of pillar range it adds the honest
// hint that the target is only on the map, not in the scene.
function waypointText(waypoint) {
  const head = `🧭 ${waypoint.name} · ${formatDistance(waypoint.distM)} · ${compassPoint(waypoint.bearingDeg)}`;
  return waypoint.inRange ? head : `${head} · OUT OF RANGE (M)`;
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
  let lastAerialText = '';
  let lastWaypointText = '';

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
    playerGps = null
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
        const modeLabel = aerialState.mode === 'FLIGHT'
          ? (aerialState.boosting ? '⚡ SONIC POWER BOOST' : '✈️ POWER FLIGHT')
          : aerialState.mode;
        const controlsLabel = aerialState.mode === 'FLIGHT'
          ? '[Shift] Power Boost · [Space/C] Climb/Dive · [Q] Wingsuit · [F] Land'
          : '[F] Power Flight · [Shift/Q] Wingsuit · [Space] Parachute';
        const text = `ALT ${Math.round(aerialState.agl)} m · ${modeLabel} · ${Math.round(aerialState.airspeed)} m/s  |  ${controlsLabel}`;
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
      const lagosDist = playerGps ? getLagosDistrictAt(playerGps.lat, playerGps.lng) : null;
      const phDist = !lagosDist && playerGps ? detectPortHarcourtDistrict(playerGps.lat, playerGps.lng) : null;
      const districtLabel = lagosDist
        ? `${lagosDist.name} · ${lagosDist.zone} Lagos`
        : phDist
          ? phDist.name
          : null;
      if (waypoint && waypoint.active) {
        const text = districtLabel
          ? `📍 ${districtLabel}  |  ${waypointText(waypoint)}`
          : waypointText(waypoint);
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
