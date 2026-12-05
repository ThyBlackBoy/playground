import { keepNpcOnDryLand } from './water-coverage.mjs';
const dryChaseStep = { x: 0, z: 0 };
// Physical 3D Articulated Lagos Agbero NPC & Floating Comic Speech Bubbles
// Spawns alongside your vehicle in Real Nigeria mode when you slow down on Lagos streets
// (or when an Agbero street encounter triggers), sprints beside your door waving & shouting
// "Owo mi da?!", while a floating bubble above your ride cheers "No mind them! Step on gas!".
//
// Zero per-frame allocations, 0 new cached materials, hidden during canonical verify.

import * as THREE from 'three';

function makeSpeechSprite(tag, line, bgHex, borderHex) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 92, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = borderHex;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(tag, 32, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText(line, 32, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4.4, 1.1, 1);
  return sp;
}

function buildAgberoRig() {
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x4b2e1e, roughness: 0.78 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.82 });
  const cap = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x3b2d54, roughness: 0.88 });
  const bag = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });

  // Torso + crossbody sling bag
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.24), shirt);
  torso.position.y = 1.16;
  root.add(torso);
  const sling = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.14), bag);
  sling.position.set(0.22, 0.96, 0.12);
  root.add(sling);

  // Head + red knit beanie cap
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skin);
  head.position.y = 1.62;
  root.add(head);
  const beanie = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), cap);
  beanie.position.y = 1.76;
  root.add(beanie);

  // Articulated arms & legs (pivoted at shoulder/hip)
  const makeLimb = (w, h, d, mat, px, py) => {
    const g = new THREE.Group();
    g.position.set(px, py, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h * 0.5;
    g.add(m);
    root.add(g);
    return g;
  };
  const armL = makeLimb(0.13, 0.56, 0.13, skin, -0.31, 1.42);
  const armR = makeLimb(0.13, 0.56, 0.13, skin, 0.31, 1.42);
  const legL = makeLimb(0.16, 0.78, 0.16, pants, -0.13, 0.84);
  const legR = makeLimb(0.16, 0.78, 0.16, pants, 0.13, 0.84);

  const agberoBubble = makeSpeechSprite('AGBERO', '"Owo mi da?! Give me my money!"', 'rgba(15,23,42,0.9)', '#f59e0b');
  agberoBubble.position.set(0, 2.55, 0);
  root.add(agberoBubble);

  return { root, armL, armR, legL, legR };
}

export function createLagosAgberoChase({ scene, terrain, gameplayPack, getActiveVehicle, onToast }) {
  // Lazy-initialize 3D rig & speech-bubble canvases only when first triggered in Real Nigeria Lagos mode
  let rig = null;
  let passengerBubble = null;
  function ensureRig() {
    if (rig) return;
    rig = buildAgberoRig();
    rig.root.visible = false;
    passengerBubble = makeSpeechSprite('PASSENGER', '"No mind them! Step on gas!"', 'rgba(14,124,71,0.92)', '#fde047');
    passengerBubble.visible = false;
    if (scene) {
      scene.add(rig.root);
      scene.add(passengerBubble);
    }
  }

  let active = false;
  let canonicalHidden = false;
  let cooldown = 55;
  let timer = 0;
  let runPhase = 0;

  function spawnNearVehicle(veh) {
    if (!veh || canonicalHidden || !terrain.realMode) return;
    ensureRig();
    const p = veh.root.position;
    const yaw = veh.root.rotation.y;
    const sx = p.x + Math.sin(yaw) * 10 + Math.cos(yaw) * 4.2;
    const sz = p.z + Math.cos(yaw) * 10 - Math.sin(yaw) * 4.2;
    if (terrain.isWaterAt?.(sx, sz)) return;
    const sy = terrain.height(sx, sz);
    rig.root.position.set(sx, sy, sz);
    rig.root.visible = true;
    passengerBubble.visible = true;
    active = true;
    timer = 14.0;
    onToast?.('🏃‍♂️ AGBERO ON FOOT! Accelerate to escape or slow down to settle (₦500)!', 4.5);
  }

  function clear() {
    active = false;
    if (rig) rig.root.visible = false;
    if (passengerBubble) passengerBubble.visible = false;
  }

  function update(dt, focusPos) {
    if (canonicalHidden || !terrain.realMode) {
      if (active) clear();
      return;
    }
    const veh = getActiveVehicle?.();
    if (!active) {
      if (!veh) return;
      cooldown -= dt;
      const spd = Math.abs(veh.state?.speed || 0);
      if (cooldown <= 0 && spd > 1.5 && spd < 10.5 && focusPos.y < 25) {
        cooldown = 85;
        spawnNearVehicle(veh);
      }
      return;
    }

    if (!veh) { clear(); return; }
    timer -= dt;
    const vp = veh.root.position;
    const dx = vp.x - rig.root.position.x;
    const dz = vp.z - rig.root.position.z;
    const dist = Math.hypot(dx, dz);

    // Escaped cleanly!
    if (dist > 34 || timer <= 0) {
      if (dist > 34) {
        gameplayPack?.award?.({ naira: 1200, xp: 160, reason: '' });
        onToast?.('💨 Escaped the Agbero! Passengers cheering (+₦1,200 Hustle Bonus!)', 4.0);
      }
      clear();
      return;
    }

    // Caught up while driver slowed down -> settle ₦500 booking fee
    const vSpd = Math.abs(veh.state?.speed || 0);
    if (dist < 3.4 && vSpd < 4.5 && timer < 12.2) {
      gameplayPack?.award?.({ naira: -500, xp: 110, reason: '' });
      onToast?.('🤝 Settled Agbero (-₦500): "Chairman! Carry go!" (+110 XP)', 4.0);
      clear();
      return;
    }

    // Sprint toward the vehicle's right-side door
    const chaseSpd = 8.4;
    if (dist > 0.1) {
      const { x, z } = rig.root.position;
      if (!keepNpcOnDryLand(terrain, x, z, x + dx / dist * chaseSpd * dt,
        z + dz / dist * chaseSpd * dt, dryChaseStep)) {
        clear();
        return;
      }
      rig.root.position.x = dryChaseStep.x;
      rig.root.position.z = dryChaseStep.z;
      rig.root.rotation.y = Math.atan2(dx, dz);
    }
    rig.root.position.y = terrain.height(rig.root.position.x, rig.root.position.z);

    // Sleek sprint animation + right arm waving for money
    runPhase += dt * 13.5;
    const swing = Math.sin(runPhase) * 0.92;
    rig.legL.rotation.x = swing;
    rig.legR.rotation.x = -swing;
    rig.armL.rotation.x = -swing * 0.85;
    rig.armR.rotation.x = -2.35 + Math.sin(runPhase * 1.4) * 0.35;

    // Keep passenger reaction bubble floating above player's vehicle
    passengerBubble.position.set(vp.x, vp.y + 3.6, vp.z);
  }

  return {
    spawnNearVehicle,
    update,
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden) clear();
    },
    dispose() {
      clear();
      if (scene && rig) { scene.remove(rig.root); scene.remove(passengerBubble); }
    }
  };
}
