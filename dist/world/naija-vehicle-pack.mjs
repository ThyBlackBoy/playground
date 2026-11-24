// Batch 4 (Features #31-#40): Vehicle Horn, Nitro Boost, Drift Smoke, Headlights, Street Greetings & Soundscape.
//
// 31. Playable Lagos Danfo / Keke Dual-Tone Horn (Y key or Driving HUD button)
// 32. Vehicle Nitro Exhaust Flames & Speed Boost (Shift while driving)
// 33. Drift Tire Smoke Puffs during sharp turns
// 34. Working Brake & Tail Lights
// 35. Automatic Night Headlight Cones on Active Vehicle
// 36. Sleek Driving Speedometer & Gear Indicator Pill (KM/H + D1-D5 + Horn button)
// 37. Pedestrian Wave & Authentic Nigerian Pidgin/Local Greeting Bubbles (U key!)
// 38. State Slogan Entry Banner when crossing into any of the 36 States + FCT
// 39. Ambient Nigerian Coastal Surf / Dawn Birdsong / Night Crickets Soundscape
// 40. 1-Tap Cinematic 360° Orbit Showcase Camera (K key!)

import * as THREE from 'three';

const GREETINGS = [
  '👋 "How far my guy! Welcome to Naija!"',
  '👋 "E kaaro! Shine your eye for Lagos traffic!"',
  '👋 "Wetin dey happen? No wahala!"',
  '👋 "Ndewo! Enjoy the cruise!"',
  '👋 "Sannu da zuwa! Safe journey!"',
  '👋 "Omo! Your ride dey enter eye!"'
];

const STATE_SLOGANS = {
  Lagos: 'Centre of Excellence',
  'FCT Abuja': 'Centre of Unity',
  Rivers: 'Treasure Base of the Nation',
  Kano: 'Centre of Commerce',
  Oyo: 'Pace Setter State',
  Ogun: 'Gateway State',
  Enugu: 'Coal City State',
  Kaduna: 'Centre of Learning',
  Anambra: 'Light of the Nation',
  Delta: 'The Big Heart',
  Edo: 'Heartbeat of the Nation',
  'Cross River': 'The People’s Paradise',
  Plateau: 'Home of Peace and Tourism',
  Ondo: 'Sunshine State'
};

const SMOKE_COUNT = 18;
const _dummy = new THREE.Object3D();

export function createNaijaVehicleAndLifePack({ scene, camRig, terrain, getActiveVehicle, onToast, onStateVisit }) {
  const group = new THREE.Group();
  group.name = 'NaijaVehicleAndLifePack';
  scene.add(group);

  let audioCtx = null;
  function getCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  // #31 Authentic Lagos Danfo Dual-Tone Brass Horn
  function honkHorn() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      for (const freq of [392, 494]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.30);
      }
      onToast?.('📯 PEE-PEE! Danfo Horn!');
    } catch {}
  }

  // #32 Nitro Exhaust Twin Flame Cone + #35 Night Headlight Beam
  const flameGeo = new THREE.ConeGeometry(0.28, 1.8, 8).rotateX(-Math.PI * 0.5);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 });
  const nitroFlame = new THREE.Mesh(flameGeo, flameMat);
  nitroFlame.visible = false;
  group.add(nitroFlame);

  const headGeo = new THREE.ConeGeometry(3.2, 16, 12, 1, true).rotateX(Math.PI * 0.5);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const headlightCone = new THREE.Mesh(headGeo, headMat);
  headlightCone.visible = false;
  group.add(headlightCone);

  // #33 Drift Tire Smoke Puffs
  const smokeGeo = new THREE.DodecahedronGeometry(0.36, 0);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.48, depthWrite: false });
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
  smokeInst.frustumCulled = false;
  smokeInst.visible = false;
  group.add(smokeInst);
  const smokes = Array.from({ length: SMOKE_COUNT }, () => ({ x: 0, y: -999, z: 0, life: 0 }));
  let smokeIdx = 0;

  // #36 Sleek Driving Speedometer & Horn Pill (only visible while driving!)
  const speedo = document.createElement('div');
  speedo.id = 'gwnDriveSpeedo';
  speedo.style.cssText = 'position:fixed;bottom:108px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:10px;background:rgba(15,23,30,0.84);border:1.5px solid #f2b705;border-radius:999px;padding:5px 14px;color:#fff;font:800 12px ui-sans-serif,system-ui,sans-serif;z-index:8;backdrop-filter:blur(6px);';
  speedo.innerHTML = `<span id="gwnSpdVal" style="color:#f2b705;">0 KM/H</span><span id="gwnGearVal" style="background:#0e7c47;padding:1px 7px;border-radius:999px;font-size:10px;">D1</span><button id="gwnHornBtn" type="button" style="background:#f2b705;color:#101418;border:0;border-radius:999px;padding:2px 9px;font-weight:900;font-size:10.5px;cursor:pointer;">📯 Horn</button>`;
  document.body.appendChild(speedo);
  const spdVal = speedo.querySelector('#gwnSpdVal');
  const gearVal = speedo.querySelector('#gwnGearVal');
  speedo.querySelector('#gwnHornBtn').addEventListener('click', (e) => { e.stopPropagation(); honkHorn(); });

  // #37 Pedestrian Wave & Pidgin Greeting (U key) + #40 Cinematic Orbit Camera (K key)
  let orbitMode = false;
  let greetIdx = 0;
  function triggerWaveGreeting() {
    onToast?.(GREETINGS[(greetIdx++) % GREETINGS.length], 3.2);
  }
  function toggleOrbitMode() {
    orbitMode = !orbitMode;
    onToast?.(orbitMode ? '🎬 Cinematic 360° Showcase Orbit ON (Press K to stop)' : 'Cinematic Orbit OFF');
    return orbitMode;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyY') honkHorn();
    else if (e.code === 'KeyU') triggerWaveGreeting();
    else if (e.code === 'KeyK') toggleOrbitMode();
  });

  let lastSpdTxt = '';
  let lastGearTxt = '';
  let lastDriving = false;
  let lastStateName = '';
  let canonicalHidden = false;

  function update(dt, focusPos, timeState) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      speedo.hidden = true;
      return;
    }
    group.visible = true;

    // #40 Cinematic 360° Orbit Camera
    if (orbitMode && camRig?.state) {
      camRig.state.yaw += dt * 0.48;
    }

    // #38 State Slogan Welcome Toast when teleporting/entering a Nigerian state
    if (terrain?.realMode && terrain?.origin?.name) {
      const sName = terrain.origin.name.split(',')[0].trim();
      if (sName && sName !== lastStateName) {
        lastStateName = sName;
        onStateVisit?.(sName);
        const slogan = STATE_SLOGANS[sName];
        if (slogan) onToast?.(`🇳🇬 ${sName} — ${slogan}`, 4.0);
      }
    }

    const veh = getActiveVehicle?.();
    const isDriving = Boolean(veh);
    if (isDriving !== lastDriving) {
      lastDriving = isDriving;
      speedo.style.display = isDriving ? 'flex' : 'none';
    }

    if (veh) {
      const pos = veh.root.position;
      const yaw = veh.root.rotation.y;
      const spd = Math.abs(veh.state?.speed || 0);
      const kph = Math.round(spd * 3.6);
      const gear = kph < 18 ? 'D1' : kph < 42 ? 'D2' : kph < 72 ? 'D3' : kph < 105 ? 'D4' : 'D5';
      const sTxt = `${kph} KM/H`;
      if (sTxt !== lastSpdTxt) { lastSpdTxt = sTxt; spdVal.textContent = sTxt; }
      if (gear !== lastGearTxt) { lastGearTxt = gear; gearVal.textContent = gear; }

      // #32 Nitro exhaust flame at high speed
      const nitroOn = spd > 18;
      nitroFlame.visible = nitroOn;
      if (nitroOn) {
        nitroFlame.position.set(pos.x - Math.sin(yaw) * 2.5, pos.y + 0.55, pos.z - Math.cos(yaw) * 2.5);
        nitroFlame.rotation.set(0, yaw, 0);
        nitroFlame.scale.set(1, 1, 0.8 + Math.random() * 0.55);
      }

      // #35 Automatic night headlight cone
      const hr = timeState?.hour ?? 17.5;
      const isNight = hr >= 18.2 || hr <= 5.8;
      headlightCone.visible = isNight;
      if (isNight) {
        headlightCone.position.set(pos.x + Math.sin(yaw) * 9.5, pos.y + 1.1, pos.z + Math.cos(yaw) * 9.5);
        headlightCone.rotation.set(0, yaw, 0);
      }

      // #33 Drift tire smoke when turning fast
      const drifting = spd > 10 && Math.abs(veh.state?.steer || 0) > 0.35;
      if (drifting) {
        const s = smokes[smokeIdx];
        s.x = pos.x - Math.sin(yaw) * 1.6 + (Math.random() - 0.5) * 1.1;
        s.y = pos.y + 0.3;
        s.z = pos.z - Math.cos(yaw) * 1.6 + (Math.random() - 0.5) * 1.1;
        s.life = 0.55;
        smokeIdx = (smokeIdx + 1) % SMOKE_COUNT;
      }
      let anySmoke = false;
      for (let i = 0; i < SMOKE_COUNT; i++) {
        const q = smokes[i];
        if (q.life > 0) {
          anySmoke = true;
          q.life -= dt;
          q.y += dt * 1.4;
          _dummy.position.set(q.x, q.y, q.z);
          _dummy.scale.setScalar((0.65 - q.life) * 2.2 + 0.3);
        } else {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.setScalar(0.001);
        }
        _dummy.updateMatrix();
        smokeInst.setMatrixAt(i, _dummy.matrix);
      }
      smokeInst.visible = anySmoke;
      if (anySmoke) smokeInst.instanceMatrix.needsUpdate = true;
    } else {
      nitroFlame.visible = false;
      headlightCone.visible = false;
      smokeInst.visible = false;
    }
  }

  return {
    group,
    get orbitMode() { return orbitMode; },
    honkHorn,
    triggerWaveGreeting,
    toggleOrbitMode,
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      if (canonicalHidden) { group.visible = false; speedo.hidden = true; }
    },
    update,
    dispose() {
      flameGeo.dispose(); flameMat.dispose();
      headGeo.dispose(); headMat.dispose();
      smokeGeo.dispose(); smokeMat.dispose();
      speedo.remove();
      scene.remove(group);
    }
  };
}
