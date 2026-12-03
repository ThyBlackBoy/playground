// Iwájú Afrofuturist Expansion Pack (Disney × Kugali Inspired Futuristic Nigeria):
//   1. Otin-inspired Cybernetic Agama Lizard Companion (head-bobs on foot, jets beside you in flight, + "Ija Mode" [K])
//   2. Elevated Sky-Traffic Corridors (Hover-Danfos & Micro-Helicopter Aero-Kekes cruising overhead)
//   3. Futuristic Sky-Traffic Street-Hawker Quad-Drones (mid-air Gala & Cold Zobo drone delivery!)
//   4. Island vs. Mainland Afrofuturist Holographic Billboards, Cyber-Spires & Solar-Mesh Street Arches
//   5. Ground Hover-Pad Showcase + 1-Tap Pilot Hover-Danfo / Flying Aero-Keke (`KeyU` or Phone -> 🦎 Iwájú)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { waitUntilGameplayLive } from './life.mjs';

const MODEL_BASE = new URL('../assets/models/blender/iwaju/', import.meta.url);
const loader = new GLTFLoader();
const loadGltf = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
const _agamaTarget = new THREE.Vector3();

function makeHoloBillboard(line1, line2, accent = '#06f9f9', bg = 'rgba(6, 22, 38, 0.80)', w = 8.8, h = 3.0) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  // Subtle futuristic scanlines
  ctx.fillStyle = 'rgba(6, 249, 249, 0.09)';
  for (let y = 0; y < 192; y += 8) ctx.fillRect(0, y, 512, 3);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = accent;
  ctx.font = '900 38px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 256, 82);

  ctx.fillStyle = '#fef08a';
  ctx.font = '800 24px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(line2, 256, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return { mesh, tex, mat };
}

export function createIwajuPack({
  scene,
  terrain,
  loco,
  aerial,
  camRig,
  gameplayPack,
  triggerRealNigeriaSkyDrop,
  onToast
}) {
  const group = new THREE.Group();
  group.name = 'IwajuAfrofuturistPack';
  scene.add(group);

  const sharedVcolMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.28,
    envMapIntensity: 0.95
  });
  const holoCyanMat = new THREE.MeshBasicMaterial({
    color: 0x06f9f9,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const holoGoldMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const darkPylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.32 });

  // 1. Cybernetic Agama Lizard Companion (Otin-inspired!) + Toggleable "Ija Mode" Shield
  const agamaHolder = new THREE.Group();
  agamaHolder.visible = false;
  agamaHolder.name = 'IwajuCyberAgama';
  scene.add(agamaHolder);

  const ijaShield = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 8, 24).rotateX(Math.PI * 0.5), holoCyanMat);
  ijaShield.position.y = 0.22;
  ijaShield.visible = false;
  agamaHolder.add(ijaShield);

  const ijaPlayerAura = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 8, 28).rotateX(Math.PI * 0.5), holoCyanMat);
  ijaPlayerAura.visible = false;
  scene.add(ijaPlayerAura);

  let agamaMesh = null;
  let agamaFollow = false;
  let agamaDismissedToastShown = false;
  let ijaMode = false;
  let ijaBonusTimer = 0;
  const agamaPos = new THREE.Vector3();
  let agamaInit = false;

  // 2. Ground Hover-Pads (Parked Hover-Danfo & Flying Aero-Keke you can board with U or Phone!)
  const dockGroup = new THREE.Group();
  group.add(dockGroup);

  const padDanfo = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.3, 24).rotateX(-Math.PI * 0.5), holoCyanMat);
  padDanfo.position.set(-4.2, 0.06, 0);
  const padKeke = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.8, 24).rotateX(-Math.PI * 0.5), holoGoldMat);
  padKeke.position.set(4.2, 0.06, 0);
  const dockSign = makeHoloBillboard('IWÁJÚ HOVER-TRANSIT PAD', 'PRESS [U] TO PILOT HOVER-DANFO / AERO-KEKE', '#06f9f9', 'rgba(8,24,38,0.86)', 5.6, 1.35);
  dockSign.mesh.position.set(0, 3.6, -2.2);
  dockGroup.add(padDanfo, padKeke, dockSign.mesh);

  const parkedHoverDanfo = new THREE.Group();
  parkedHoverDanfo.position.set(-4.2, 0.55, 0);
  const parkedAeroKeke = new THREE.Group();
  parkedAeroKeke.position.set(4.2, 0.55, 0);
  dockGroup.add(parkedHoverDanfo, parkedAeroKeke);

  // 3. Elevated Sky-Traffic Corridors (6 Hover-Vehicles + 4 Street-Hawker Quad-Drones!)
  const skyTrafficGroup = new THREE.Group();
  group.add(skyTrafficGroup);
  const skyCruisers = [];
  const hawkerDrones = [];
  const disposableResources = [dockSign];

  // 4. Island vs. Mainland Holographic District Architecture
  const districtGroup = new THREE.Group();
  group.add(districtGroup);

  const islandSpireGroup = new THREE.Group();
  const spireCore = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.6, 36, 8), darkPylonMat);
  spireCore.position.y = 18;
  const spireHalo1 = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.16, 8, 28).rotateX(Math.PI * 0.5), holoCyanMat);
  spireHalo1.position.y = 26;
  const spireHalo2 = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.14, 8, 24).rotateX(Math.PI * 0.5), holoGoldMat);
  spireHalo2.position.y = 33;
  const islandBoard = makeHoloBillboard('IWÁJÚ · EKO ISLAND SKYLINE', 'IKOYI · VICTORIA ISLAND · CLEAN TECH', '#06f9f9');
  islandBoard.mesh.position.set(0, 21, 3.2);
  disposableResources.push(islandBoard);
  islandSpireGroup.add(spireCore, spireHalo1, spireHalo2, islandBoard.mesh);
  districtGroup.add(islandSpireGroup);

  const mainlandArchGroup = new THREE.Group();
  const archPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11, 0.65), darkPylonMat);
  archPillarL.position.set(-6.5, 5.5, 0);
  const archPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11, 0.65), darkPylonMat);
  archPillarR.position.set(6.5, 5.5, 0);
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.55, 0.85), darkPylonMat);
  archBeam.position.set(0, 11.1, 0);
  const mainlandBoard = makeHoloBillboard('MAINLAND INNOVATION HUB', 'YABA SILICON LAGOON · KOLE LABS · DRONE NET', '#facc15', 'rgba(28, 16, 8, 0.84)');
  mainlandBoard.mesh.position.set(0, 13.0, 0);
  disposableResources.push(mainlandBoard);
  mainlandArchGroup.add(archPillarL, archPillarR, archBeam, mainlandBoard.mesh);
  districtGroup.add(mainlandArchGroup);

  let disposed = false;

  // Load all 4 Blender-sculpted Iwájú .glb assets in parallel on live gameplay frames!
  waitUntilGameplayLive().then(() => Promise.all([
    loadGltf(new URL('iwaju_cyber_agama.glb', MODEL_BASE).href),
    loadGltf(new URL('iwaju_hover_danfo.glb', MODEL_BASE).href),
    loadGltf(new URL('iwaju_aero_keke.glb', MODEL_BASE).href),
    loadGltf(new URL('iwaju_hawker_drone.glb', MODEL_BASE).href)
  ])).then(async ([agamaGltf, danfoGltf, kekeGltf, droneGltf]) => {
    await waitUntilGameplayLive();
    if (disposed) return;
    const prep = (gltf) => {
      const root = gltf.scene || gltf.scenes?.[0];
      root.traverse((o) => {
        if (o.isMesh) {
          o.material = sharedVcolMat;
          o.castShadow = false;
          o.receiveShadow = true;
        }
      });
      return root;
    };

    agamaMesh = prep(agamaGltf);
    agamaMesh.scale.setScalar(1.25);
    agamaHolder.add(agamaMesh);

    const danfoProto = prep(danfoGltf);
    const kekeProto = prep(kekeGltf);
    const droneProto = prep(droneGltf);

    parkedHoverDanfo.add(danfoProto.clone(true));
    parkedAeroKeke.add(kekeProto.clone(true));

    // 6 Elevated Sky-Traffic Cruisers (3 Hover-Danfos + 3 Aero-Kekes)
    for (let i = 0; i < 6; i++) {
      const isDanfo = i % 2 === 0;
      const m = (isDanfo ? danfoProto : kekeProto).clone(true);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.4, 16).rotateX(-Math.PI * 0.5), holoCyanMat);
      ring.position.y = 0.25;
      m.add(ring);
      skyTrafficGroup.add(m);
      skyCruisers.push({
        mesh: m,
        radius: 52 + (i % 3) * 28,
        alt: 32 + (i % 2) * 18,
        angle: (i / 6) * Math.PI * 2,
        angVel: (i % 2 === 0 ? 1 : -1) * (0.20 + (i % 3) * 0.05)
      });
    }

    // 4 Sky-Traffic Hawker Quad-Drones selling Gala & Cold Zobo in the sky lanes!
    for (let i = 0; i < 4; i++) {
      const dm = droneProto.clone(true);
      dm.scale.setScalar(1.55);
      if (i === 0) {
        const sign = makeHoloBillboard('SKY-GALA & COLD ZOBO', 'HAWKER DRONE · FLY CLOSE +₦200', '#4ade80', 'rgba(6,36,24,0.85)', 3.2, 0.9);
        sign.mesh.position.set(0, 1.45, 0);
        disposableResources.push(sign);
        dm.add(sign.mesh);
      }
      skyTrafficGroup.add(dm);
      hawkerDrones.push({
        mesh: dm,
        angle: (i / 4) * Math.PI * 2 + 0.4,
        radius: 28 + i * 14,
        alt: 22 + (i % 2) * 14,
        cooldown: 0
      });
    }
  }).catch((err) => {
    console.warn('[IwajuPack] Asset load warning:', err);
  });

  function pilotIwajuCraft(craftId = 'hover_danfo') {
    if (!aerial?.airVehicles) return;
    if (!aerial.state.active) {
      aerial.startFlight({ yaw: (camRig?.state?.yaw || 0) + Math.PI });
      camRig?.setMode?.('TP', true);
    } else if (aerial.state.mode !== 'FLIGHT') {
      aerial.setAerialMode('FLIGHT');
    }
    const mode = aerial.airVehicles.setAirCraftMode(craftId);
    onToast?.(`${mode.icon} Piloting ${mode.name}! WASD to fly · Space/C to climb/descend · Shift to boost!`);
  }

  function setAgamaFollow(v) {
    agamaFollow = Boolean(v);
    if (agamaFollow) agamaDismissedToastShown = false;
    else if (!agamaDismissedToastShown) { agamaDismissedToastShown = true; onToast?.('Agama companion dismissed - rejoin anytime from Phone Iwaju.'); }
  }

  function toggleIjaMode() {
    ijaMode = !ijaMode;
    ijaShield.visible = ijaMode;
    ijaPlayerAura.visible = ijaMode;
    if (agamaMesh) agamaMesh.scale.setScalar(ijaMode ? 1.75 : 1.25);
    onToast?.(
      ijaMode
        ? '🦎 OTIN "IJA MODE" ENGAGED! Cyber-Agama Protector Shield & Naira Scanner Active!'
        : '🦎 Cyber-Agama returned to Companion Mode.'
    );
    return ijaMode;
  }

  function jumpToIwajuDistrict(kind = 'island') {
    if (kind === 'island') {
      triggerRealNigeriaSkyDrop?.({ lat: 6.4315, lng: 3.4325, dropAlt: 165, name: 'Iwájú Island Skyline · VI & Ikoyi' });
    } else {
      triggerRealNigeriaSkyDrop?.({ lat: 6.5095, lng: 3.3711, dropAlt: 145, name: 'Iwájú Mainland Tech Hub · Yaba' });
    }
  }

  // Keyboard shortcuts:
  //  - U: Launch / Cycle between Iwájú Hover-Danfo & Flying Aero-Keke!
  //  - K: Toggle Otin Cyber-Agama "Ija Mode" Protector Shield!
  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyU') {
      const cur = aerial?.airVehicles?.currentMode?.id;
      const next = cur === 'hover_danfo' ? 'aero_keke' : 'hover_danfo';
      pilotIwajuCraft(next);
    } else if (e.code === 'KeyK') {
      toggleIjaMode();
    }
  });

  let enabled = true;
  let canonicalHidden = false;
  let seededX = 1e9;
  let seededZ = 1e9;
  let clock = 0;

  function placeDistrictLandmarks(cx, cz) {
    seededX = cx;
    seededZ = cz;

    const place = (g, ox, oz, yaw = 0) => {
      const x = cx + ox;
      const z = cz + oz;
      g.position.set(x, terrain.height(x, z), z);
      g.rotation.y = yaw;
    };

    place(dockGroup, 14, 12, -0.45);

    // Determine Island vs Mainland emphasis from GPS (in Lagos: Island lng > 3.40 & lat < 6.475; Abuja Maitama lat > 9.06)
    const isIsland = Boolean(
      terrain.realMode && terrain.origin &&
      ((terrain.origin.lat < 6.475 && terrain.origin.lng > 3.395) || (terrain.origin.lat > 9.065 && terrain.origin.lng > 7.47))
    );
    place(islandSpireGroup, isIsland ? 34 : 78, isIsland ? -38 : -84, 0.3);
    place(mainlandArchGroup, isIsland ? -62 : -26, isIsland ? 54 : -24, 0.25);
  }

  function update(dt, focusPos, speedMps = 0) {
    const show = enabled && !canonicalHidden && Boolean(focusPos);
    group.visible = show;
    agamaHolder.visible = show && agamaFollow;
    ijaPlayerAura.visible = show && ijaMode;
    if (!show) return;

    const safeDt = Math.min(dt, 0.05);
    clock += safeDt;

    if (Math.hypot(focusPos.x - seededX, focusPos.z - seededZ) > 320) {
      placeDistrictLandmarks(focusPos.x, focusPos.z);
    }

    // 1. Update loyal Otin-inspired Cyber-Agama companion beside the player!
    const inAir = Boolean(aerial?.state?.active);
    const pYaw = inAir ? (aerial.state.yaw || 0) : (loco?.root?.rotation?.y || 0);
    const sideX = Math.cos(pYaw) * 1.25 - Math.sin(pYaw) * 0.45;
    const sideZ = -Math.sin(pYaw) * 1.25 - Math.cos(pYaw) * 0.45;
    const targetX = focusPos.x + sideX;
    const targetZ = focusPos.z + sideZ;
    const targetY = inAir
      ? focusPos.y + 0.85 + Math.sin(clock * 5.5) * 0.16
      : terrain.height(targetX, targetZ) + (ijaMode ? 0.28 + Math.sin(clock * 6) * 0.08 : 0.02);

    if (!agamaInit) {
      agamaPos.set(targetX, targetY, targetZ);
      agamaInit = true;
    } else {
      _agamaTarget.set(targetX, targetY, targetZ);
      agamaPos.lerp(_agamaTarget, 1 - Math.exp(-9.5 * safeDt));
    }
    agamaHolder.position.copy(agamaPos);
    agamaHolder.rotation.y = pYaw;

    // Signature Nigerian Agama double head-bob when player stands still on foot!
    if (agamaMesh) {
      if (!inAir && speedMps < 0.4) {
        const bobWave = Math.sin(clock * 7.5);
        agamaMesh.position.y = bobWave > 0.2 ? (bobWave - 0.2) * 0.09 : 0;
        agamaMesh.rotation.x = bobWave > 0.2 ? -0.14 * bobWave : 0;
      } else {
        agamaMesh.position.y = 0;
        agamaMesh.rotation.x = inAir ? 0.12 : Math.sin(clock * 14) * 0.05;
      }
    }

    if (ijaMode) {
      ijaShield.rotation.y += safeDt * 3.2;
      ijaPlayerAura.position.set(focusPos.x, focusPos.y + 0.15, focusPos.z);
      ijaPlayerAura.rotation.y -= safeDt * 2.4;
      ijaBonusTimer += safeDt;
      if (ijaBonusTimer >= 18) {
        ijaBonusTimer = 0;
        gameplayPack?.award?.({ naira: 250, xp: 35, reason: '🦎 Otin Ija-Mode Cyber Scan Bonus!' });
      }
    }

    // Gentle hover bob on parked showroom Hover-Danfo & Aero-Keke
    parkedHoverDanfo.position.y = 0.52 + Math.sin(clock * 2.8) * 0.14;
    parkedAeroKeke.position.y = 0.56 + Math.cos(clock * 3.1) * 0.14;
    spireHalo1.rotation.z += safeDt * 0.8;
    spireHalo2.rotation.z -= safeDt * 1.1;

    // 2. Update Elevated Sky-Traffic Cruisers
    for (let i = 0; i < skyCruisers.length; i++) {
      const c = skyCruisers[i];
      c.angle += c.angVel * safeDt;
      const wx = focusPos.x + Math.cos(c.angle) * c.radius;
      const wz = focusPos.z + Math.sin(c.angle) * c.radius;
      const wy = Math.max(terrain.height(wx, wz) + c.alt, focusPos.y * 0.35 + c.alt);
      const vx = -Math.sin(c.angle) * c.angVel;
      const vz = Math.cos(c.angle) * c.angVel;
      c.mesh.position.set(wx, wy + Math.sin(clock * 3 + i) * 0.4, wz);
      c.mesh.rotation.set(0, Math.atan2(vx, vz), -c.angVel * 0.45);
    }

    // 3. Update Hovering Sky-Traffic Street-Hawker Drones (+ mid-air fly-by snack delivery!)
    for (let i = 0; i < hawkerDrones.length; i++) {
      const d = hawkerDrones[i];
      if (d.cooldown > 0) d.cooldown -= safeDt;
      const a = d.angle + clock * 0.14;
      const wx = focusPos.x + Math.cos(a) * d.radius;
      const wz = focusPos.z + Math.sin(a) * d.radius;
      const wy = terrain.height(wx, wz) + d.alt + Math.sin(clock * 2.4 + i) * 1.2;
      d.mesh.position.set(wx, wy, wz);
      d.mesh.rotation.y = clock * 0.6 + i;

      if (inAir && d.cooldown <= 0 && Math.hypot(focusPos.x - wx, focusPos.y - wy, focusPos.z - wz) < 9.5) {
        d.cooldown = 16;
        gameplayPack?.award?.({ naira: 200, xp: 30, reason: '🚁 Iwájú Sky-Hawker Drone Delivery (Hot Gala & Cold Zobo)!' });
      }
    }
  }

  return {
    group,
    get enabled() { return enabled; },
    get ijaMode() { return ijaMode; },
    get agamaFollow() { return agamaFollow; },
    setAgamaFollow,
    setEnabled(v) {
      enabled = Boolean(v);
      onToast?.(enabled ? '✨ Iwájú Afrofuturist Mode: ON' : 'Iwájú Afrofuturist Mode: OFF');
    },
    pilotIwajuCraft,
    toggleIjaMode,
    jumpToIwajuDistrict,
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      if (canonicalHidden) {
        group.visible = false;
        agamaHolder.visible = false;
        ijaPlayerAura.visible = false;
      }
    },
    update,
    dispose() {
      disposed = true;
      for (const r of disposableResources) {
        r.tex.dispose();
        r.mat.dispose();
      }
      sharedVcolMat.dispose();
      holoCyanMat.dispose();
      holoGoldMat.dispose();
      darkPylonMat.dispose();
      scene.remove(group);
      scene.remove(agamaHolder);
      scene.remove(ijaPlayerAura);
    }
  };
}
