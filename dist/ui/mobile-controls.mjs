// Charlie Chapman-Style Mobile & Aerial Touch Controls + Top-Center Compass & Telemetry HUD.
//
// Features:
//  - Top-center live Compass strip (N/NE/E/SE/S/SW/W/NW + degree badge) + Flight Telemetry pill
//  - Bottom-left translucent Virtual Thumbstick (touch + mouse drag for phone & tablet play)
//  - Bottom-right circular aerial/ground action buttons (Rockets, Wingsuit, Fly/Up, Vehicle/Dash, Chute)
//  - Bottom-center Mode Switcher pill (On foot / Wingsuit / Supersonic / Driving)

export function createMobileControls({ aerial, camRig, loco, getActiveVehicle, onToggleVehicle, onToast }) {
  const virtualInput = { forward: 0, right: 0, jump: false, descend: false, boost: false };
  let canonicalHidden = false;
  let visible = true;

  const style = document.createElement('style');
  style.textContent = `
    #ccCompassWrap{position:fixed;top:52px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;z-index:6;font-family:ui-sans-serif,system-ui,sans-serif}
    #ccCompassWrap[hidden]{display:none}
    .cc-compass{background:rgba(15,23,30,.72);backdrop-filter:blur(8px);color:#f1f5f9;border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:3px 16px;font-size:11px;font-weight:800;letter-spacing:.14em;display:flex;align-items:center;gap:12px}
    .cc-deg{background:rgba(15,23,30,.82);color:#f2b705;border-radius:6px;padding:1px 6px;font-size:10px;font-weight:900;margin-top:-2px}
    .cc-telem{background:rgba(15,23,30,.78);backdrop-filter:blur(8px);color:#f8fafc;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:4px 14px;font-size:11.5px;font-weight:800;display:flex;align-items:center;gap:10px}
    .cc-telem[hidden]{display:none}
    .cc-mode-tag{background:#2563eb;color:#fff;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:900;text-transform:uppercase}
    #ccTouchLayer{position:fixed;inset:0;pointer-events:none;z-index:6;font-family:ui-sans-serif,system-ui,sans-serif}
    #ccTouchLayer[hidden]{display:none}
    #ccStickBase{position:fixed;left:22px;bottom:58px;width:116px;height:116px;border-radius:50%;background:rgba(15,23,30,.36);border:2px solid rgba(255,255,255,.28);backdrop-filter:blur(4px);pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center}
    #ccStickNub{width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.78);box-shadow:0 4px 12px rgba(0,0,0,.3);pointer-events:none;transform:translate(0,0)}
    #ccModePill{position:fixed;left:50%;bottom:54px;transform:translateX(-50%);background:rgba(15,23,30,.8);color:#f8fafc;border:1.5px solid rgba(255,255,255,.22);border-radius:999px;padding:6px 14px;font-size:11.5px;font-weight:800;pointer-events:auto;cursor:pointer;backdrop-filter:blur(6px)}
    #ccModePill:hover{border-color:#f2b705;color:#f2b705}
    .cc-actions{position:fixed;right:20px;bottom:58px;width:176px;height:146px;pointer-events:none}
    .cc-act{position:absolute;width:54px;height:54px;border-radius:50%;background:rgba(15,23,30,.66);color:#f8fafc;border:1.5px solid rgba(255,255,255,.32);backdrop-filter:blur(6px);pointer-events:auto;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:16px;line-height:1;box-shadow:0 6px 18px rgba(0,0,0,.35);touch-action:none}
    .cc-act span{font-size:8.5px;font-weight:800;margin-top:2px;color:#e2e8f0}
    .cc-act:hover,.cc-act.active{background:rgba(242,183,5,.88);color:#101418;border-color:#fff}
    .cc-act:hover span,.cc-act.active span{color:#101418}
    #ccBtnRockets{left:0;top:24px}
    #ccBtnWing{left:62px;top:36px}
    #ccBtnFly{right:0;top:0}
    #ccBtnHop{left:40px;bottom:0}
    #ccBtnChute{right:0;bottom:0}
    @media (max-height: 520px) {
      #ccCompassWrap{top:6px;gap:2px}
      .cc-compass{padding:2px 10px;font-size:9.5px;gap:8px}
      .cc-deg{font-size:8.5px;padding:1px 5px}
      .cc-telem{padding:2px 9px;font-size:9.5px;gap:6px}
      #ccStickBase{left:14px;bottom:14px;width:96px;height:96px}
      #ccStickNub{width:38px;height:38px}
      #ccModePill{bottom:10px;padding:4px 10px;font-size:10px}
      .cc-actions{right:12px;bottom:12px;width:152px;height:126px}
      .cc-act{width:46px;height:46px;font-size:14px}
      .cc-act span{font-size:7.5px}
      #ccBtnRockets{left:0;top:20px}
      #ccBtnWing{left:54px;top:30px}
      #ccBtnFly{right:0;top:0}
      #ccBtnHop{left:34px;bottom:0}
      #ccBtnChute{right:0;bottom:0}
    }
  `;
  document.head.appendChild(style);

  // Top-center Compass + Telemetry HUD (exact Charlie Chapman style)
  const compassWrap = document.createElement('div');
  compassWrap.id = 'ccCompassWrap';
  compassWrap.innerHTML = `
    <div class="cc-compass"><span id="ccCompL">W</span><span id="ccCompC" style="color:#f87171;">N</span><span id="ccCompR">E</span></div>
    <div class="cc-deg" id="ccDeg">000°</div>
    <div class="cc-telem" id="ccTelem" hidden>
      <span class="cc-mode-tag" id="ccTelemMode">FLIGHT</span>
      <span id="ccTelemSpd">0 km/h</span>
      <span id="ccTelemAlt">0 m</span>
      <span id="ccTelemVsi">0 m/s</span>
    </div>
  `;
  document.body.appendChild(compassWrap);

  // Touch & Aerial Action Layer
  const layer = document.createElement('div');
  layer.id = 'ccTouchLayer';
  layer.innerHTML = `
    <div id="ccStickBase"><div id="ccStickNub"></div></div>
    <button id="ccModePill" type="button">🏃 On foot ⌃</button>
    <div class="cc-actions">
      <button class="cc-act" id="ccBtnRockets" type="button">🔥<span>Rockets</span></button>
      <button class="cc-act" id="ccBtnWing" type="button">🦅<span>Wingsuit</span></button>
      <button class="cc-act" id="ccBtnFly" type="button">🚀<span>Fly</span></button>
      <button class="cc-act" id="ccBtnHop" type="button">🚗<span>Ride</span></button>
      <button class="cc-act" id="ccBtnChute" type="button">🪂<span>Chute</span></button>
    </div>
  `;
  document.body.appendChild(layer);

  const stickBase = layer.querySelector('#ccStickBase');
  const stickNub = layer.querySelector('#ccStickNub');
  const modePill = layer.querySelector('#ccModePill');
  const btnRockets = layer.querySelector('#ccBtnRockets');
  const btnWing = layer.querySelector('#ccBtnWing');
  const btnFly = layer.querySelector('#ccBtnFly');
  const btnHop = layer.querySelector('#ccBtnHop');
  const btnChute = layer.querySelector('#ccBtnChute');
  const compL = compassWrap.querySelector('#ccCompL');
  const compC = compassWrap.querySelector('#ccCompC');
  const compR = compassWrap.querySelector('#ccCompR');
  const degEl = compassWrap.querySelector('#ccDeg');
  const telemEl = compassWrap.querySelector('#ccTelem');
  const telemMode = compassWrap.querySelector('#ccTelemMode');
  const telemSpd = compassWrap.querySelector('#ccTelemSpd');
  const telemAlt = compassWrap.querySelector('#ccTelemAlt');
  const telemVsi = compassWrap.querySelector('#ccTelemVsi');

  // Virtual thumbstick pointer handling (works on both mobile touch & Windows mouse!)
  let stickPointerId = null;
  let stickCx = 0;
  let stickCy = 0;
  const MAX_R = 40;

  function updateStick(clientX, clientY) {
    const dx = clientX - stickCx;
    const dy = clientY - stickCy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_R);
    const nx = dist > 0.001 ? (dx / dist) * clamped : 0;
    const ny = dist > 0.001 ? (dy / dist) * clamped : 0;
    stickNub.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
    virtualInput.right = nx / MAX_R;
    virtualInput.forward = -ny / MAX_R;
    window.__gwnSetVirtualStick?.(virtualInput.forward, virtualInput.right);
  }

  function resetStick() {
    stickPointerId = null;
    stickNub.style.transform = 'translate(0,0)';
    virtualInput.forward = 0;
    virtualInput.right = 0;
    window.__gwnSetVirtualStick?.(0, 0);
  }

  stickBase.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    stickPointerId = e.pointerId;
    const r = stickBase.getBoundingClientRect();
    stickCx = r.left + r.width * 0.5;
    stickCy = r.top + r.height * 0.5;
    stickBase.setPointerCapture?.(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });
  stickBase.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickPointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  });
  stickBase.addEventListener('pointerup', (e) => { if (e.pointerId === stickPointerId) resetStick(); });
  stickBase.addEventListener('pointercancel', resetStick);

  // Action button handlers (holdable multi-touch Boost & Climb so you can steer simultaneously with the left thumbstick!)
  let flyPointerId = null;
  let rocketPointerId = null;
  let lastRocketTapMs = 0;

  function syncVirtualActions() {
    window.__gwnSetVirtualActions?.({
      boost: virtualInput.boost,
      jump: virtualInput.jump,
      descend: virtualInput.descend
    });
  }

  // Hold Fly / Up to launch into flight & climb smoothly without dropping back down!
  btnFly.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    flyPointerId = e.pointerId;
    btnFly.setPointerCapture?.(e.pointerId);
    if (!aerial.state.active) {
      aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
      onToast?.('Flight launched! Hold 🔥 Boost or 🚀 Up while steering');
    } else if (aerial.state.mode !== 'FLIGHT') {
      aerial.setAerialMode('FLIGHT');
    }
    virtualInput.jump = true;
    syncVirtualActions();
  });
  function releaseFly(e) {
    if (flyPointerId != null && e && e.pointerId !== flyPointerId) return;
    flyPointerId = null;
    virtualInput.jump = false;
    syncVirtualActions();
  }
  btnFly.addEventListener('pointerup', releaseFly);
  btnFly.addEventListener('pointercancel', releaseFly);

  // Hold Rockets to sustain continuous Supersonic Power-Boost while steering with the left thumbstick!
  // Double-tap quickly to cycle boost gear (MACH 1 / SONIC / HYPER).
  btnRockets.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    rocketPointerId = e.pointerId;
    btnRockets.setPointerCapture?.(e.pointerId);
    const now = performance.now();
    if (!aerial.state.active) aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
    aerial.setAerialMode('FLIGHT');
    if (now - lastRocketTapMs < 320) {
      const gear = aerial.cycleBoostGear?.();
      onToast?.(`Boost Gear: ${gear?.label || 'SUPERSONIC'}`);
    }
    lastRocketTapMs = now;
    virtualInput.boost = true;
    syncVirtualActions();
  });
  function releaseRockets(e) {
    if (rocketPointerId != null && e && e.pointerId !== rocketPointerId) return;
    rocketPointerId = null;
    virtualInput.boost = false;
    syncVirtualActions();
  }
  btnRockets.addEventListener('pointerup', releaseRockets);
  btnRockets.addEventListener('pointercancel', releaseRockets);

  btnWing.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!aerial.state.active) aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
    aerial.setAerialMode('WINGSUIT');
    onToast?.('Wingsuit Glide Active!');
  });

  btnChute.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!aerial.state.active) aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
    aerial.setAerialMode('CHUTE');
    onToast?.('Parachute Deployed!');
  });

  btnHop.addEventListener('click', (e) => {
    e.stopPropagation();
    if (aerial.state.active) {
      // Mid-air: switch between Hero Flight Suit, Prop Plane, Supersonic Jet, and Chopper!
      const next = aerial.airVehicles?.cycleAirCraft?.() || aerial.cycleAirCraft?.();
      if (next) onToast?.(`🛩️ Switched to ${next.name}`);
      return;
    }
    if (onToggleVehicle) onToggleVehicle();
    else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
  });

  modePill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (aerial.state.active) {
      aerial.exitFlight();
    } else {
      aerial.startFlight({ yaw: camRig.state.yaw + Math.PI });
    }
  });

  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let lastShow = null;
  let lastDeg = -1;
  let lastIdx = -1;
  let lastInAir = null;
  let lastTelemMode = '';
  let lastSpd = -1;
  let lastAlt = -1;
  let lastVy = 9999;
  let lastPill = '';
  let lastWing = false;
  let lastChute = false;
  let lastFly = false;
  let lastBoost = false;

  function update() {
    const show = visible && !canonicalHidden;
    if (show !== lastShow) {
      lastShow = show;
      compassWrap.hidden = !show;
      layer.hidden = !show;
    }
    if (!show) return;

    const yaw = aerial.state.active ? aerial.state.yaw : (camRig.state.yaw + Math.PI);
    const deg = ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
    if (deg !== lastDeg) {
      lastDeg = deg;
      degEl.textContent = `${String(deg).padStart(3, '0')}°`;
      const idx = Math.round(deg / 45) % 8;
      if (idx !== lastIdx) {
        lastIdx = idx;
        compL.textContent = DIRS[(idx + 7) % 8];
        compC.textContent = DIRS[idx];
        compR.textContent = DIRS[(idx + 1) % 8];
      }
    }

    const inAir = aerial.state.active;
    const veh = getActiveVehicle?.();
    if (inAir !== lastInAir) {
      lastInAir = inAir;
      telemEl.hidden = !inAir;
      btnHop.innerHTML = inAir ? '🛩️<span>Craft</span>' : '🚗<span>Ride</span>';
    }
    if (inAir) {
      const kph = Math.round((aerial.state.airspeed || 0) * 3.6);
      const alt = Math.max(0, Math.round(aerial.state.agl || 0));
      const vy = Math.round(aerial.state.vy || 0);
      const tMode = aerial.state.mode === 'FLIGHT' && aerial.state.boosting ? 'SUPERSONIC' : aerial.state.mode;
      if (tMode !== lastTelemMode) { lastTelemMode = tMode; telemMode.textContent = tMode; }
      if (kph !== lastSpd) { lastSpd = kph; telemSpd.textContent = `${kph} km/h`; }
      if (alt !== lastAlt) { lastAlt = alt; telemAlt.textContent = `${alt} m`; }
      if (vy !== lastVy) { lastVy = vy; telemVsi.textContent = `${vy >= 0 ? '↑' : '↓'}${Math.abs(vy)} m/s`; }
    }

    const pill = inAir
      ? `✈️ ${aerial.state.mode} ⌃`
      : veh
        ? `🚗 ${veh.name || 'Driving'} ⌃`
        : '🏃 On foot ⌃';
    if (pill !== lastPill) { lastPill = pill; modePill.textContent = pill; }

    const isWing = inAir && aerial.state.mode === 'WINGSUIT';
    const isChute = inAir && aerial.state.mode === 'CHUTE';
    const isFly = (inAir && aerial.state.mode === 'FLIGHT') || virtualInput.jump;
    const isBoost = (inAir && Boolean(aerial.state.boosting)) || virtualInput.boost;
    if (isWing !== lastWing) { lastWing = isWing; btnWing.classList.toggle('active', isWing); }
    if (isChute !== lastChute) { lastChute = isChute; btnChute.classList.toggle('active', isChute); }
    if (isFly !== lastFly) { lastFly = isFly; btnFly.classList.toggle('active', isFly); }
    if (isBoost !== lastBoost) { lastBoost = isBoost; btnRockets.classList.toggle('active', isBoost); }
  }

  return {
    virtualInput,
    setCanonicalHidden(hidden) { canonicalHidden = Boolean(hidden); update(); },
    setVisible(v) { visible = Boolean(v); update(); },
    update,
    dispose() {
      compassWrap.remove();
      layer.remove();
      style.remove();
    }
  };
}
