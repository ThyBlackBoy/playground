// Keyboard, mouse drag/pointer-lock, and programmatic input driver for Great Wide Naija.
//
// Exposes setKey(code, pressed) so headless Playwright verification can drive 60 s of
// deterministic walking/turning without needing focus hacks.

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyV', 'KeyE', 'KeyT', 'KeyM', 'KeyQ',
  'KeyF', 'KeyC', 'ControlLeft', 'ControlRight', 'KeyG', 'KeyH', 'BracketLeft', 'BracketRight', 'KeyP', 'KeyJ', 'KeyN'
]);

export function createInput({ target = window, canvas = null } = {}) {
  const pressed = new Set();
  const state = {
    forward: 0,
    right: 0,
    run: false,
    jump: false,
    descend: false,
    toggleViewPending: false,
    interactPending: false,
    teleportPending: false,
    heroHopPending: false,
    mapTogglePending: false,
    wingsuitTogglePending: false,
    chuteTogglePending: false,
    flyTogglePending: false,
    weatherPanelPending: false,
    weatherCyclePending: false,
    photoModePending: false,
    timeScrubDir: 0,
    lookDeltaX: 0,
    lookDeltaY: 0
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  let virtForward = 0;
  let virtRight = 0;
  let virtBoost = false;
  let virtJump = false;
  let virtDescend = false;

  function recomputeAxes() {
    const f = (pressed.has('KeyW') || pressed.has('ArrowUp') ? 1 : 0)
            - (pressed.has('KeyS') || pressed.has('ArrowDown') ? 1 : 0);
    const r = (pressed.has('KeyD') || pressed.has('ArrowRight') ? 1 : 0)
            - (pressed.has('KeyA') || pressed.has('ArrowLeft') ? 1 : 0);
    state.forward = Math.abs(f) > 0.01 ? f : virtForward;
    state.right = Math.abs(r) > 0.01 ? r : virtRight;
    // Calibrated: thumbstick alone controls proportional cruise speed; Shift or holding Rockets engages Supersonic Boost!
    state.run = pressed.has('ShiftLeft') || pressed.has('ShiftRight') || virtBoost;
    state.jump = pressed.has('Space') || virtJump;
    state.descend = pressed.has('KeyC') || pressed.has('ControlLeft') || pressed.has('ControlRight') || virtDescend;
    state.timeScrubDir = (pressed.has('BracketRight') ? 1 : 0) - (pressed.has('BracketLeft') ? 1 : 0);
  }

  window.__gwnSetVirtualStick = (f, r) => {
    virtForward = Math.max(-1, Math.min(1, Number(f) || 0));
    virtRight = Math.max(-1, Math.min(1, Number(r) || 0));
    recomputeAxes();
  };

  window.__gwnSetVirtualActions = ({ boost, jump, descend } = {}) => {
    if (boost !== undefined) virtBoost = Boolean(boost);
    if (jump !== undefined) virtJump = Boolean(jump);
    if (descend !== undefined) virtDescend = Boolean(descend);
    recomputeAxes();
  };

  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (MOVE_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyV') state.toggleViewPending = true;
      if (e.code === 'KeyE') state.interactPending = true;
      if (e.code === 'KeyT') state.teleportPending = true;
      if (e.code === 'KeyJ') state.heroHopPending = true;
      if (e.code === 'KeyM' || e.code === 'Escape') state.mapTogglePending = e.code === 'KeyM' ? true : state.mapTogglePending;
      if (e.code === 'KeyQ' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        state.wingsuitTogglePending = true;
        state.lastWingsuitCode = e.code;
      }
      if (e.code === 'Space') state.chuteTogglePending = true;
      if (e.code === 'KeyF') state.flyTogglePending = true;
      if (e.code === 'KeyG') state.weatherPanelPending = true;
      if (e.code === 'KeyH') state.weatherCyclePending = true;
      if (e.code === 'KeyP') state.photoModePending = true;
    }
    pressed.add(e.code);
    recomputeAxes();
  }

  function onKeyUp(e) {
    pressed.delete(e.code);
    recomputeAxes();
  }

  function onPointerDown(e) {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerMove(e) {
    if (document.pointerLockElement === canvas) {
      state.lookDeltaX += e.movementX || 0;
      state.lookDeltaY += e.movementY || 0;
      return;
    }
    if (!dragging) return;
    state.lookDeltaX += e.clientX - lastX;
    state.lookDeltaY += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerUp() {
    dragging = false;
  }

  function onBlur() {
    pressed.clear();
    dragging = false;
    recomputeAxes();
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);
  if (canvas) {
    canvas.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('pointerup', onPointerUp);
  }

  return {
    state,
    setKey(code, isDown) {
      if (isDown) {
        if (!pressed.has(code)) {
          if (code === 'KeyV') state.toggleViewPending = true;
          if (code === 'KeyE') state.interactPending = true;
          if (code === 'KeyM') state.mapTogglePending = true;
          if (code === 'KeyQ' || code === 'ShiftLeft' || code === 'ShiftRight') {
            state.wingsuitTogglePending = true;
            state.lastWingsuitCode = code;
          }
          if (code === 'Space') state.chuteTogglePending = true;
          if (code === 'KeyF') state.flyTogglePending = true;
        }
        pressed.add(code);
      } else {
        pressed.delete(code);
      }
      recomputeAxes();
    },
    consumeFlyToggle() {
      const v = state.flyTogglePending;
      state.flyTogglePending = false;
      return v;
    },
    consumeWeatherPanelToggle() {
      const v = state.weatherPanelPending;
      state.weatherPanelPending = false;
      return v;
    },
    consumeWeatherCycle() {
      const v = state.weatherCyclePending;
      state.weatherCyclePending = false;
      return v;
    },
    consumePhotoModeToggle() {
      const v = state.photoModePending;
      state.photoModePending = false;
      return v;
    },
    consumeMapToggle() {
      const v = state.mapTogglePending;
      state.mapTogglePending = false;
      return v;
    },
    consumeWingsuitToggle() {
      const v = state.wingsuitTogglePending;
      state.wingsuitTogglePending = false;
      return v;
    },
    consumeChuteToggle() {
      const v = state.chuteTogglePending;
      state.chuteTogglePending = false;
      return v;
    },
    consumeToggleView() {
      const v = state.toggleViewPending;
      state.toggleViewPending = false;
      return v;
    },
    consumeInteract() {
      const v = state.interactPending;
      state.interactPending = false;
      return v;
    },
    consumeTeleport() {
      const v = state.teleportPending;
      state.teleportPending = false;
 return v;
 },
 consumeHeroHop() {
 const v = state.heroHopPending;
 state.heroHopPending = false;
      return v;
    },
    clear() {
      pressed.clear();
      recomputeAxes();
    },
    consumeLookDelta(out) {
      out.x = state.lookDeltaX;
      out.y = state.lookDeltaY;
      state.lookDeltaX = 0;
      state.lookDeltaY = 0;
      return out;
    },
    update() {},
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
      if (canvas) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        target.removeEventListener('pointermove', onPointerMove);
        target.removeEventListener('pointerup', onPointerUp);
      }
    }
  };
}
