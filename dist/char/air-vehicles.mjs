// Mid-Air Aircraft Switcher & Multi-Stage Supersonic/Hypersonic Boost Gears.
//
// Lets the player morph seamlessly in mid-air (press X or use the Naija Phone) between:
//  1. 🦅 Hero Flight Suit (Superhero flight + cape)
//  2. 🛩️ Naija Bush Plane (High-wing propeller aircraft)
//  3. ✈️ Supersonic Eagle Jet (Swept delta-wing jet with twin afterburners)
//  4. 🚁 Air Chopper (Mid-air rotorcraft)
//
// And switch between 4 variable boost speed gears (press B or 1/2/3/4 or use Phone):
//  - Gear 1: Sonic Boost (110 m/s · ~400 km/h) — city & district flight
//  - Gear 2: Supersonic Mach 2 (680 m/s · ~2,450 km/h) — regional flight
//  - Gear 3: Hypersonic Mach 8 (2,750 m/s · ~9,900 km/h) — cross-state flight
//  - Gear 4: Orbital Warp Mach 18 (6,200 m/s · ~22,300 km/h) — 300+ km across Nigeria in <60s!
//
// Reuses existing cached materials -> 0 new materials added!

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { waitUntilGameplayLive } from '../world/life.mjs';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';

const IWAJU_MODEL_BASE = new URL('../assets/models/blender/iwaju/', import.meta.url);
const gltfLoader = new GLTFLoader();

export const BOOST_GEARS = Object.freeze([
  { id: 1, name: 'SONIC', label: 'Gear 1 · Sonic (400 km/h)', cruiseSpd: 34, boostSpd: 110, climbSpd: 30 },
  { id: 2, name: 'SUPERSONIC', label: 'Gear 2 · Supersonic Mach 2 (2,450 km/h)', cruiseSpd: 180, boostSpd: 680, climbSpd: 95 },
  { id: 3, name: 'HYPERSONIC', label: 'Gear 3 · Hypersonic Mach 8 (9,900 km/h)', cruiseSpd: 650, boostSpd: 2750, climbSpd: 240 },
  { id: 4, name: 'WARP MACH 18', label: 'Gear 4 · Cross-State Warp (22,300 km/h)', cruiseSpd: 1600, boostSpd: 6200, climbSpd: 480 }
]);

export const AIR_MODES = Object.freeze([
  { id: 'hero', name: 'Hero Flight Suit', icon: '🦅', defaultGear: 1 },
  { id: 'hover_danfo', name: 'Iwájú Hover-Danfo', icon: '🚌', defaultGear: 1 },
  { id: 'aero_keke', name: 'Iwájú Flying Aero-Keke', icon: '🛺', defaultGear: 1 },
  { id: 'plane', name: 'Naija Bush Plane', icon: '🛩️', defaultGear: 2 },
  { id: 'jet', name: 'Supersonic Eagle Jet', icon: '✈️', defaultGear: 3 },
  { id: 'chopper', name: 'Naija Air Chopper', icon: '🚁', defaultGear: 1 }
]);

export function createMidAirVehicles(parentGroup) {
  const root = new THREE.Group();
  root.name = 'MidAirVehicles';
  let mounted = false;

  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.16, metalness: 0.48, envMapIntensity: 1.45 });
  const chromeAirMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.12, metalness: 0.9, envMapIntensity: 1.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d1f30, roughness: 0.06, metalness: 0.65, envMapIntensity: 1.6 });
  const darkMat = getCachedToonMaterial('asphalt', { color: PALETTE.asphalt });
  const navRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const navGrnMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
  const burnBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });

  // 1. 🛩️ Luxury Naija Executive Turboprop (Tapered cylindrical fuselage, swept wing, spinner & nav lights)
  const planeGroup = new THREE.Group();
  planeGroup.visible = false;
  const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 5.4, 14).rotateX(Math.PI * 0.5), whiteMat);
  pBody.position.set(0, 1.05, 0.1);
  const pNose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.55, 14).rotateX(Math.PI * 0.5), whiteMat);
  pNose.position.set(0, 1.05, 3.55);
  const pTailCone = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.2, 14).rotateX(-Math.PI * 0.5), whiteMat);
  pTailCone.position.set(0, 1.05, -3.7);
  const pStripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 5.6), greenMat);
  pStripe.position.set(0, 1.02, -0.1);
  const pCabin = new THREE.Mesh(new THREE.SphereGeometry(0.66, 14, 10), glassMat);
  pCabin.scale.set(0.95, 0.68, 2.35);
  pCabin.position.set(0, 1.44, 1.05);
  const pWing = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.14, 1.42), whiteMat);
  pWing.position.set(0, 1.58, 0.45);
  const pWingTips = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.10, 0.34), goldMat);
  pWingTips.position.set(0, 1.60, 0.45);
  const pTailH = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.85), whiteMat);
  pTailH.position.set(0, 1.25, -4.1);
  const pTailV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 1.25), greenMat);
  pTailV.position.set(0, 1.95, -3.95);
  pTailV.rotation.x = -0.22;
  const pProp = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.06), chromeAirMat);
  pProp.position.set(0, 1.05, 4.32);
  const pNavL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), navRedMat); pNavL.position.set(-5.35, 1.60, 0.45);
  const pNavR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), navGrnMat); pNavR.position.set(5.35, 1.60, 0.45);
  planeGroup.add(pBody, pNose, pTailCone, pStripe, pCabin, pWing, pWingTips, pTailH, pTailV, pProp, pNavL, pNavR);
  root.add(planeGroup);

  // 2. ✈️ Luxury Supersonic Eagle Private Jet (Pearl metallic fuselage, swept wings + winglets, twin turbofans)
  const jetGroup = new THREE.Group();
  jetGroup.visible = false;
  const jNose = new THREE.Mesh(new THREE.ConeGeometry(0.76, 3.6, 16).rotateX(Math.PI * 0.5), whiteMat);
  jNose.position.set(0, 1.05, 4.1);
  const jFuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 6.8, 16).rotateX(Math.PI * 0.5), whiteMat);
  jFuselage.position.set(0, 1.05, -1.1);
  const jLivery = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.20, 6.6), greenMat);
  jLivery.position.set(0, 1.02, -1.1);
  const jGoldLine = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 6.6), goldMat);
  jGoldLine.position.set(0, 0.88, -1.1);
  const jCanopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), glassMat);
  jCanopy.scale.set(0.92, 0.62, 2.55);
  jCanopy.position.set(0, 1.44, 1.85);
  // Swept executive wings + upturned winglets + twin rear-mounted turbofan nacelles
  const jWing = new THREE.Mesh(new THREE.ConeGeometry(5.8, 5.2, 3).rotateX(Math.PI * 0.5), whiteMat);
  jWing.scale.set(1.22, 1.0, 0.065);
  jWing.position.set(0, 0.96, -0.9);
  for (const s of [-1, 1]) {
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.95, 0.72), greenMat);
    winglet.position.set(s * 6.0, 1.38, -2.55);
    winglet.rotation.z = -s * 0.25;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.1, 14).rotateX(Math.PI * 0.5), chromeAirMat);
    pod.position.set(s * 1.28, 1.22, -3.2);
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), s < 0 ? navRedMat : navGrnMat);
    nav.position.set(s * 6.1, 1.82, -2.55);
    jetGroup.add(winglet, pod, nav);
  }
  const jFinL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.95, 1.65), greenMat);
  jFinL.position.set(0, 2.05, -3.85);
  jFinL.rotation.x = -0.32;
  const jFinR = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.95), whiteMat);
  jFinR.position.set(0, 2.85, -4.35);
  // Twin glowing blue-cyan turbofan afterburner plumes
  const jBurnL = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.6, 10).rotateX(-Math.PI * 0.5), burnBlueMat);
  jBurnL.position.set(-1.28, 1.22, -5.2);
  const jBurnR = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.6, 10).rotateX(-Math.PI * 0.5), burnBlueMat);
  jBurnR.position.set(1.28, 1.22, -5.2);
  jetGroup.add(jNose, jFuselage, jLivery, jGoldLine, jCanopy, jWing, jFinL, jFinR, jBurnL, jBurnR);
  root.add(jetGroup);

  // 3. 🚁 Executive VIP Chopper (Sleek sculpted fuselage, panoramic glass bubble, skids & twin rotors)
  const chopperGroup = new THREE.Group();
  chopperGroup.visible = false;
  const cBody = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), greenMat);
  cBody.scale.set(0.88, 0.82, 2.15);
  cBody.position.set(0, 1.25, 0.35);
  const cGlass = new THREE.Mesh(new THREE.SphereGeometry(1.06, 14, 10), glassMat);
  cGlass.scale.set(0.84, 0.72, 1.25);
  cGlass.position.set(0, 1.38, 1.45);
  const cBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 4.4, 10).rotateX(Math.PI * 0.5), whiteMat);
  cBoom.position.set(0, 1.38, -3.4);
  const cTailFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.85), goldMat);
  cTailFin.position.set(0, 1.85, -5.35);
  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.8, 8).rotateX(Math.PI * 0.5), chromeAirMat);
    skid.position.set(s * 0.95, 0.25, 0.35);
    chopperGroup.add(skid);
  }
  const cRotor = new THREE.Group();
  cRotor.position.set(0, 2.28, 0.35);
  cRotor.add(
    new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.06, 0.26), darkMat),
    new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 9.2), darkMat)
  );
  chopperGroup.add(cBody, cGlass, cBoom, cTailFin, cRotor);
  root.add(chopperGroup);

  // 4. 🚌 Iwájú Hover-Danfo & 5. 🛺 Iwájú Flying Aero-Keke (Blender 5.3 PBR vertex-color .glb!)
  const hoverDanfoGroup = new THREE.Group();
  hoverDanfoGroup.visible = false;
  root.add(hoverDanfoGroup);

  const aeroKekeGroup = new THREE.Group();
  aeroKekeGroup.visible = false;
  root.add(aeroKekeGroup);

  const iwajuVcolMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.28,
    envMapIntensity: 0.95
  });

  waitUntilGameplayLive().then(() => {
    gltfLoader.load(new URL('iwaju_hover_danfo.glb', IWAJU_MODEL_BASE).href, (gltf) => {
      const s = gltf.scene || gltf.scenes?.[0];
      if (!s) return;
      s.traverse((o) => { if (o.isMesh) { o.material = iwajuVcolMat; o.castShadow = true; } });
      hoverDanfoGroup.add(s);
    });
    gltfLoader.load(new URL('iwaju_aero_keke.glb', IWAJU_MODEL_BASE).href, (gltf) => {
      const s = gltf.scene || gltf.scenes?.[0];
      if (!s) return;
      s.traverse((o) => { if (o.isMesh) { o.material = iwajuVcolMat; o.castShadow = true; } });
      aeroKekeGroup.add(s);
    });
  });

  let modeIndex = 0;
  let gearIndex = 0;

  function setAirCraftMode(id) {
    const idx = AIR_MODES.findIndex((m) => m.id === id);
    modeIndex = idx >= 0 ? idx : 0;
    const mode = AIR_MODES[modeIndex];
    planeGroup.visible = mode.id === 'plane';
    jetGroup.visible = mode.id === 'jet';
    chopperGroup.visible = mode.id === 'chopper';
    hoverDanfoGroup.visible = mode.id === 'hover_danfo';
    aeroKekeGroup.visible = mode.id === 'aero_keke';
    return mode;
  }

  function cycleAirCraft() {
    modeIndex = (modeIndex + 1) % AIR_MODES.length;
    const mode = setAirCraftMode(AIR_MODES[modeIndex].id);
    if (mode.defaultGear - 1 > gearIndex) {
      gearIndex = mode.defaultGear - 1;
    }
    return mode;
  }

  function setBoostGear(gearNum) {
    gearIndex = Math.max(0, Math.min(BOOST_GEARS.length - 1, (gearNum | 0) - 1));
    return BOOST_GEARS[gearIndex];
  }

  function cycleBoostGear() {
    gearIndex = (gearIndex + 1) % BOOST_GEARS.length;
    return BOOST_GEARS[gearIndex];
  }

  function update(dt, active, pitch, bank, boosting) {
    const mode = AIR_MODES[modeIndex];
    const showAny = active && mode.id !== 'hero';
    if (!showAny) {
      if (mounted) {
        parentGroup.remove(root);
        mounted = false;
      }
      return;
    }
    if (!mounted) {
      parentGroup.add(root);
      mounted = true;
    }
    planeGroup.visible = mode.id === 'plane';
    jetGroup.visible = mode.id === 'jet';
    chopperGroup.visible = mode.id === 'chopper';
    hoverDanfoGroup.visible = mode.id === 'hover_danfo';
    aeroKekeGroup.visible = mode.id === 'aero_keke';

    root.rotation.set(-pitch * 0.85, 0, -bank);
    if (mode.id === 'hover_danfo' || mode.id === 'aero_keke') {
      root.position.y = Math.sin(performance.now() * 0.006) * 0.14;
    } else {
      root.position.y = 0;
    }
    if (mode.id === 'plane') {
      pProp.rotation.z += dt * (boosting ? 48 : 26);
    } else if (mode.id === 'jet') {
      const s = boosting ? 1.35 + Math.sin(performance.now() * 0.04) * 0.25 : 0.7;
      jBurnL.scale.set(1, s, 1);
      jBurnR.scale.set(1, s, 1);
    } else if (mode.id === 'chopper') {
      cRotor.rotation.y += dt * 32;
    }
  }

  return {
    root,
    modes: AIR_MODES,
    gears: BOOST_GEARS,
    get currentMode() { return AIR_MODES[modeIndex]; },
    get currentGear() { return BOOST_GEARS[gearIndex]; },
    get isInAircraft() { return AIR_MODES[modeIndex].id !== 'hero'; },
    setAirCraftMode,
    cycleAirCraft,
    setBoostGear,
    cycleBoostGear,
    update
  };
}
