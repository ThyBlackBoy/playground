// Flyable Nigerian Emerald-and-Gold Helicopter (M7 aircraft, 0 new materials).
//
// Press E nearby to board: Space/C for collective climb/dive, W/S for cyclic pitch & speed,
// A/D to bank & turn, Shift for turbo cruise, E to exit safely when landed.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { upgradeVehicleWithGlb } from '../world/glb-assets.mjs';

const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const clamp = THREE.MathUtils.clamp;

export function createHelicopter({ id = 'naija-heli', scene, terrain, spawn }) {
  const root = new THREE.Group();
  const sy = terrain.height(spawn.x, spawn.z);
  root.position.set(spawn.x, sy, spawn.z);
  root.rotation.y = spawn.yaw || 0;
  scene.add(root);

  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Reuse cached toon/rim materials (0 extra materials!)
  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 });
  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const glassMat = createToonRimMaterial('vehGlass', { color: PALETTE.waterSurface, rimAlpha: 0.022 });
  const darkMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });

  // Fuselage cabin
  const cabinGeo = new THREE.BoxGeometry(2.1, 1.55, 3.8);
  const cabin = new THREE.Mesh(cabinGeo, greenMat);
  cabin.position.set(0, 1.45, 0.2);
  cabin.castShadow = true;
  bodyTilt.add(cabin);

  // Gold Nigerian stripe + tinted cockpit canopy
  const stripeGeo = new THREE.BoxGeometry(2.16, 0.26, 3.85);
  const stripe = new THREE.Mesh(stripeGeo, goldMat);
  stripe.position.set(0, 1.12, 0.2);
  bodyTilt.add(stripe);

  const canopyGeo = new THREE.BoxGeometry(1.92, 0.88, 1.55);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 1.62, 1.72);
  bodyTilt.add(canopy);

  // Tail boom & vertical fin
  const boomGeo = new THREE.BoxGeometry(0.45, 0.52, 4.2);
  const boom = new THREE.Mesh(boomGeo, greenMat);
  boom.position.set(0, 1.65, -3.5);
  boom.castShadow = true;
  bodyTilt.add(boom);

  const finGeo = new THREE.BoxGeometry(0.18, 1.45, 0.85);
  const fin = new THREE.Mesh(finGeo, goldMat);
  fin.position.set(0, 2.15, -5.4);
  bodyTilt.add(fin);

  // Twin landing skids
  const skidGeo = new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6);
  skidGeo.rotateX(Math.PI * 0.5);
  for (const sx of [-1.05, 1.05]) {
    const skid = new THREE.Mesh(skidGeo, darkMat);
    skid.position.set(sx, 0.14, 0.2);
    bodyTilt.add(skid);
  }

  // Spinning 4-blade main rotor + tail rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.55, 0.1);
  const bladeGeo = new THREE.BoxGeometry(7.8, 0.05, 0.28);
  const b1 = new THREE.Mesh(bladeGeo, darkMat);
  const b2 = new THREE.Mesh(bladeGeo, darkMat);
  b2.rotation.y = Math.PI * 0.5;
  mainRotor.add(b1, b2);
  bodyTilt.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.24, 2.2, -5.45);
  const tBladeGeo = new THREE.BoxGeometry(0.05, 1.35, 0.14);
  tailRotor.add(new THREE.Mesh(tBladeGeo, darkMat));
  bodyTilt.add(tailRotor);

  upgradeVehicleWithGlb(bodyTilt, 'heli.glb', { targetLength: 8.6, paintHex: 0x2f7a6a });

  const state = {
    occupied: false,
    speed: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    steer: 0,
    slopePitch: 0,
    bodyRoll: 0,
    rpm: 0,
    surface: 'helipad',
    camBaseDistance: 10.5,
    seatOffset: null
  };

  function update(dt, inputState) {
    const safeDt = clamp(dt, 0.0005, 0.05);
    const targetRpm = state.occupied ? 1.0 : 0.0;
    state.rpm = expSpring(state.rpm, targetRpm, 2.5, safeDt);
    mainRotor.rotation.y += safeDt * state.rpm * 24.0;
    tailRotor.rotation.x += safeDt * state.rpm * 34.0;
    const art = bodyTilt.userData?.articulated;
    if (art?.rotorMain) art.rotorMain.rotation.y += safeDt * state.rpm * 24.0;
    if (art?.rotorTail) art.rotorTail.rotation.x += safeDt * state.rpm * 34.0;

    const gy = terrain.height(root.position.x, root.position.z);
    if (!state.occupied || !inputState) {
      // Settle smoothly onto the ground when unoccupied
      if (root.position.y > gy + 0.05) {
        state.vy = Math.max(-14, state.vy - 18 * safeDt);
        root.position.y = Math.max(gy, root.position.y + state.vy * safeDt);
      } else {
        root.position.y = gy;
        state.vy = 0;
      }
      state.vx = expSpring(state.vx, 0, 4.0, safeDt);
      state.vz = expSpring(state.vz, 0, 4.0, safeDt);
      state.speed = Math.hypot(state.vx, state.vz);
      state.bodyRoll = expSpring(state.bodyRoll, 0, 5.0, safeDt);
      state.slopePitch = expSpring(state.slopePitch, 0, 5.0, safeDt);
      bodyTilt.rotation.set(state.slopePitch, 0, state.bodyRoll);
      return;
    }

    const { forward = 0, right = 0, run = false, jump = false, descend = false } = inputState;
    const agl = root.position.y - gy;

    // Collective climb / descend
    let targetVy = 0;
    if (jump) targetVy = run ? 18 : 11;
    else if (descend) targetVy = -11;
    else if (agl > 1.5) targetVy = Math.sin(performance.now() * 0.002) * 0.25;
    state.vy = expSpring(state.vy, targetVy, 4.5, safeDt);

    // Yaw & banking
    root.rotation.y -= right * 1.45 * safeDt;
    const maxSpd = run ? 46 : 26;
    const fwdSpd = agl > 0.6 ? forward * maxSpd : forward * 6;
    state.vx = expSpring(state.vx, Math.sin(root.rotation.y) * fwdSpd, 3.2, safeDt);
    state.vz = expSpring(state.vz, Math.cos(root.rotation.y) * fwdSpd, 3.2, safeDt);

    root.position.x += state.vx * safeDt;
    root.position.z += state.vz * safeDt;
    root.position.y = Math.max(gy, root.position.y + state.vy * safeDt);

    state.speed = Math.hypot(state.vx, state.vz);
    state.surface = root.position.y > gy + 0.8 ? `ALT ${Math.round(root.position.y - gy)} m` : 'helipad';

    const wantPitch = clamp(forward * 0.22, -0.24, 0.24);
    const wantRoll = clamp(-right * 0.28, -0.32, 0.32);
    state.slopePitch = expSpring(state.slopePitch, wantPitch, 5.5, safeDt);
    state.bodyRoll = expSpring(state.bodyRoll, wantRoll, 5.5, safeDt);
    bodyTilt.rotation.set(state.slopePitch, 0, state.bodyRoll);
  }

  function findSafeExitPosition(out) {
    const yaw = root.rotation.y;
    const ex = root.position.x + Math.cos(yaw) * 2.8;
    const ez = root.position.z - Math.sin(yaw) * 2.8;
    out.set(ex, terrain.height(ex, ez), ez);
    return { side: 1, insideWall: false };
  }

  return {
    id,
    name: 'Naija Chopper',
    root,
    state,
    findSafeExitPosition,
    update,
    dispose() {
      cabinGeo.dispose(); stripeGeo.dispose(); canopyGeo.dispose();
      boomGeo.dispose(); finGeo.dispose(); skidGeo.dispose();
      bladeGeo.dispose(); tBladeGeo.dispose();
      scene.remove(root);
    }
  };
}
