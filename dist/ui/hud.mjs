// Lightweight DOM HUD controller for interact prompts, aerial flight telemetry,
// navigation waypoint readout, and camera view pill (§3, §14).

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
    playerPos = null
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
      if (waypoint && playerPos) {
        const dist = Math.round(Math.hypot(waypoint.x - playerPos.x, waypoint.z - playerPos.z));
        const text = `🧭 ${waypoint.name} · ${dist} m`;
        if (text !== lastWaypointText) {
          waypointElement.textContent = text;
          lastWaypointText = text;
        }
        waypointElement.hidden = false;
      } else {
        waypointElement.hidden = true;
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
