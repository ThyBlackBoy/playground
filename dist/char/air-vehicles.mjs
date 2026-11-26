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
  const whiteMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const glassMat = getCachedToonMaterial('vehGlass', { color: 0x1d2b36 });
  const darkMat = getCachedToonMaterial('asphalt', { color: PALETTE.asphalt });

  // 1. 🛩️ Naija Bush Plane (High-wing turboprop)
  const planeGroup = new THREE.Group();
  planeGroup.visible = false;
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 6.2), whiteMat);
  pBody.position.set(0, 1.0, 0);
  const pStripe = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 6.24), greenMat);
  pStripe.position.set(0, 1.0, 0);
  const pCabin = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.72, 2.2), glassMat);
  pCabin.position.set(0, 1.38, 0.6);
  const pWing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 1.45), greenMat);
  pWing.position.set(0, 1.68, 0.5);
  const pWingTips = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.12, 0.32), goldMat);
  pWingTips.position.set(0, 1.70, 0.5);
  const pTailH = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.85), greenMat);
  pTailH.position.set(0, 1.15, -2.85);
  const pTailV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 1.1), goldMat);
  pTailV.position.set(0, 1.75, -2.75);
  const pProp = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.08), darkMat);
  pProp.position.set(0, 1.0, 3.22);
  planeGroup.add(pBody, pStripe, pCabin, pWing, pWingTips, pTailH, pTailV, pProp);
  root.add(planeGroup);

  // 2. ✈️ Supersonic Eagle Jet (Delta-wing supersonic aircraft)
  const jetGroup = new THREE.Group();
  jetGroup.visible = false;
  const jNose = new THREE.Mesh(new THREE.ConeGeometry(0.72, 3.4, 6), whiteMat);
  jNose.rotation.x = Math.PI * 0.5;
  jNose.position.set(0, 1.05, 3.4);
  const jFuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 5.4, 8), whiteMat);
  jFuselage.rotation.x = Math.PI * 0.5;
  jFuselage.position.set(0, 1.05, -0.8);
  const jCanopy = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), glassMat);
  jCanopy.scale.set(0.85, 0.65, 2.4);
  jCanopy.position.set(0, 1.38, 1.1);
  // Swept delta wings
  const jWing = new THREE.Mesh(new THREE.ConeGeometry(5.2, 4.8, 3), greenMat);
  jWing.rotation.x = Math.PI * 0.5;
  jWing.scale.set(1.15, 1.0, 0.08);
  jWing.position.set(0, 1.0, -0.8);
  const jFinL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 1.4), goldMat);
  jFinL.position.set(-0.95, 1.75, -2.9);
  jFinL.rotation.z = 0.22;
  const jFinR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 1.4), goldMat);
  jFinR.position.set(0.95, 1.75, -2.9);
  jFinR.rotation.z = -0.22;
  // Twin glowing afterburner plumes
  const jBurnL = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.4, 8), goldMat);
  jBurnL.rotation.x = -Math.PI * 0.5;
  jBurnL.position.set(-0.42, 1.05, -4.4);
  const jBurnR = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.4, 8), goldMat);
  jBurnR.rotation.x = -Math.PI * 0.5;
  jBurnR.position.set(0.42, 1.05, -4.4);
  jetGroup.add(jNose, jFuselage, jCanopy, jWing, jFinL, jFinR, jBurnL, jBurnR);
  root.add(jetGroup);

  // 3. 🚁 Mid-Air Chopper
  const chopperGroup = new THREE.Group();
  chopperGroup.visible = false;
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 4.2), greenMat);
  cBody.position.set(0, 1.1, 0.3);
  const cGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.92, 1.6), glassMat);
  cGlass.position.set(0, 1.25, 1.65);
  const cBoom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 3.6), goldMat);
  cBoom.position.set(0, 1.25, -3.2);
  const cRotor = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.38), darkMat);
  cRotor.position.set(0, 2.15, 0.3);
  chopperGroup.add(cBody, cGlass, cBoom, cRotor);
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
