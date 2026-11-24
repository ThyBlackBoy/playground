// Expansion Pack D (Features #111-#130): Auto-Pilot, Airbrake, Vehicle Paint/Summon, Selfie Cam, Timelapse & Cheat-Sheet.

import * as THREE from 'three';

export const PAINT_PRESETS = Object.freeze([
  { id: 'danfo', label: '🚌 Lagos Yellow', hex: 0xf2b705 },
  { id: 'eagles', label: '🦅 Super Eagles Green', hex: 0x008751 },
  { id: 'abuja', label: '🔵 Abuja Royal Blue', hex: 0x1d4ed8 },
  { id: 'crimson', label: '🔴 Crimson Sport', hex: 0xdc2626 },
  { id: 'obsidian', label: '🖤 Matte Obsidian', hex: 0x1e293b },
  { id: 'gold', label: '👑 VIP Gold', hex: 0xeab308 }
]);

const TIMELAPSE_MODES = [
  { id: 0, label: '⏸ Paused', mult: 0 },
  { id: 1, label: '⏱ 1× Real', mult: 1 },
  { id: 10, label: '⏩ 10× Fast', mult: 10 },
  { id: 40, label: '🌅 40× Rush', mult: 40 }
];

export function createControlsPack({ aerial, camRig, loco, vehicles, time, terrain, onToast }) {
  let autoPilot = false;
  let selfieMode = false;
  let timelapseIdx = 0;

  // #111 Auto-Pilot Cruise (L key)
  function toggleAutoPilot() {
    autoPilot = !autoPilot;
    if (autoPilot && aerial && !aerial.state.active) {
      aerial.startFlight({ yaw: (camRig?.state?.yaw || 0) + Math.PI });
    }
    onToast?.(autoPilot ? '✈️ Auto-Pilot Cruise ON — Relax & enjoy Nigeria! (Press L to stop)' : '✈️ Auto-Pilot OFF');
    return autoPilot;
  }

  // #112 Airbrake / Instant Hover Freeze (Backspace)
  function triggerAirbrake() {
    if (!aerial?.state?.active) return;
    aerial.state.vx *= 0.1;
    aerial.state.vy = 0;
    aerial.state.vz *= 0.1;
    onToast?.('🛑 Airbrake Engaged — Hovering!');
  }

  // #115 & #116 Summon & Flip-Rescue Vehicle right beside Player anywhere in Nigeria!
  function summonVehicle(index = 0) {
    const v = vehicles?.[index];
    if (!v || !loco?.root) return;
    const p = loco.root.position;
    const yaw = (camRig?.state?.yaw || 0) + Math.PI;
    const sx = p.x + Math.sin(yaw) * 6.5;
    const sz = p.z + Math.cos(yaw) * 6.5;
    const sy = terrain.height(sx, sz) + 0.4;
    v.root.visible = true;
    v.root.position.set(sx, sy, sz);
    v.root.rotation.set(0, yaw, 0);
    if (v.state) v.state.speed = 0;
    onToast?.(`🚗 Summoned ${v.id || 'Vehicle'} right beside you!`);
    try { navigator.vibrate?.(25); } catch {}
  }

  // #117 Live Vehicle Paint Customizer
  function paintVehicles(hex, label) {
    const col = new THREE.Color(hex);
    for (const v of (vehicles || [])) {
      v.root?.traverse?.((o) => {
        if (o.isMesh && o.material && o.material.color && !o.name?.toLowerCase().includes('wheel')) {
          o.material.color.lerp(col, 0.55);
        }
      });
    }
    onToast?.(`🎨 Vehicle Paint: ${label}`);
  }

  // #124 Day/Night Timelapse Speed Cycle
  function cycleTimelapse() {
    timelapseIdx = (timelapseIdx + 1) % TIMELAPSE_MODES.length;
    const m = TIMELAPSE_MODES[timelapseIdx];
    onToast?.(`🕒 Day/Night Cycle: ${m.label}`);
    return m;
  }

  // #125 Quick Selfie Camera Mode
  function toggleSelfie() {
    selfieMode = !selfieMode;
    if (camRig?.state) camRig.state.yaw += Math.PI;
    onToast?.(selfieMode ? '🤳 Selfie Cam ON (Great for Dance & Outfits!)' : '🤳 Selfie Cam OFF');
    return selfieMode;
  }

  // #127 Keyboard Shortcut Cheat-Sheet Overlay (? key)
  const helpBox = document.createElement('div');
  helpBox.id = 'gwnHelpOverlay';
  helpBox.style.cssText = 'position:fixed;inset:0;background:rgba(10,15,20,0.82);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;z-index:35;font-family:ui-sans-serif,system-ui,sans-serif;color:#f8fafc;';
  helpBox.innerHTML = `
    <div style="background:#10161d;border:2px solid #f2b705;border-radius:16px;padding:20px 24px;max-width:440px;width:92%;box-shadow:0 16px 40px rgba(0,0,0,0.6);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="color:#f2b705;font-size:15px;">🎮 Great Wide Naija — Pro Controls</b>
        <button id="gwnHelpClose" type="button" style="background:#f2b705;color:#101418;border:0;border-radius:8px;padding:3px 10px;font-weight:900;cursor:pointer;">✕</button>
      </div>
      <div style="font-size:12px;line-height:1.7;color:#cbd5e1;">
        <b>F</b> Flight · <b>Shift</b> Supersonic Boost · <b>Space/C</b> Climb/Dive<br/>
        <b>X</b> Switch Aircraft · <b>B</b> Speed Gear · <b>Z</b> Barrel Roll Stunt<br/>
        <b>L</b> Auto-Pilot Cruise · <b>Backspace</b> Airbrake Hover · <b>I</b> Fireworks<br/>
        <b>E</b> Enter/Exit Vehicle · <b>Y</b> Danfo Horn · <b>U</b> Pidgin Greeting<br/>
        <b>K</b> 360° Showcase Orbit · <b>J</b> Afrobeats Dance · <b>N</b> Naija Phone<br/>
        <b>M</b> Full Nigeria Map · <b>P</b> Photo Mode · <b>?</b> Toggle Controls
      </div>
    </div>`;
  document.body.appendChild(helpBox);
  helpBox.querySelector('#gwnHelpClose').addEventListener('click', () => { helpBox.style.display = 'none'; });

  function toggleHelp() {
    helpBox.style.display = helpBox.style.display === 'flex' ? 'none' : 'flex';
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyL') toggleAutoPilot();
    else if (e.code === 'Backspace') triggerAirbrake();
    else if (e.key === '?') toggleHelp();
  });

  function update(dt) {
    // #111 Auto-Pilot steady forward cruise
    if (autoPilot && aerial?.state?.active) {
      const a = aerial.state;
      const yaw = a.yaw || 0;
      const spd = 42;
      a.vx += (Math.sin(yaw) * spd - a.vx) * (1 - Math.exp(-3 * dt));
      a.vz += (Math.cos(yaw) * spd - a.vz) * (1 - Math.exp(-3 * dt));
      a.vy *= Math.exp(-4 * dt);
    }

    // #124 Timelapse day/night advancement
    const tl = TIMELAPSE_MODES[timelapseIdx];
    if (tl.mult > 0 && time?.state && time?.setHour) {
      const nextH = (time.state.hour + dt * 0.02 * tl.mult) % 24;
      time.setHour(nextH);
    }
  }

  return {
    get autoPilot() { return autoPilot; },
    get timelapseLabel() { return TIMELAPSE_MODES[timelapseIdx].label; },
    toggleAutoPilot,
    triggerAirbrake,
    summonVehicle,
    paintVehicles,
    cycleTimelapse,
    toggleSelfie,
    toggleHelp,
    update,
    dispose() { helpBox.remove(); }
  };
}
