// Nigerian Keke Napep 3-wheeled tricycle (GAME-DESIGN §9.2, §17 M4).
//
// Open-sided cabin so the player remains visibly seated while driving, leans into
// corners like a light 3-wheeler, and rattles gently at idle.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { createVehicle } from './vehicle.mjs';
import { upgradeVehicleWithGlb } from '../world/glb-assets.mjs';

export function createKeke({ scene, terrain, colliders = [], spawn, id = 'keke-1' }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const canopyMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });
  const seatMat = createToonRimMaterial('propTable', { color: PALETTE.earthWet, rimAlpha: 0.05 });
  const glassMat = createToonRimMaterial('vehGlass', { color: 0x385967, rimAlpha: 0.035 });
  const trimMat = createToonRimMaterial('rock', { color: PALETTE.concrete, rimAlpha: 0.045 });

  const addBox = (w, h, l, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    body.add(m);
    return m;
  };

  // Floorpan, curved Lagos yellow Maruwa nose cowl, dark headlight grille, front fender & rear tub (Photo #2)
  addBox(1.32, 0.20, 2.28, paintMat, 0, 0.34, -0.05);
  addBox(1.18, 0.74, 0.56, paintMat, 0, 0.78, 0.92, -0.18);
  addBox(0.92, 0.24, 0.12, canopyMat, 0, 0.76, 1.18, -0.18);
  addBox(0.32, 0.16, 0.48, paintMat, 0, 0.48, 1.06, 0.16);
  addBox(1.32, 0.88, 0.72, paintMat, 0, 0.86, -0.84);
  // Matte charcoal canvas soft-top draping cleanly down rear cab (matching TVS King / Maruwa photo)
  addBox(1.36, 0.78, 0.68, canopyMat, 0, 1.48, -0.82);

  // Side panels, checkered accent stripe & open tubular grab bars
  for (const s of [-1, 1]) {
    addBox(0.06, 0.36, 1.55, paintMat, s * 0.64, 0.62, -0.25);
    addBox(0.07, 0.08, 1.52, canopyMat, s * 0.65, 0.64, -0.25);
    addBox(0.05, 0.94, 0.05, canopyMat, s * 0.58, 1.38, 0.76, -0.15);
    addBox(0.04, 0.94, 0.04, canopyMat, s * 0.59, 1.38, -0.04);
    addBox(0.05, 0.94, 0.05, canopyMat, s * 0.60, 1.38, -0.96);
  }
  // Black canvas roof, curved windshield with yellow frame, handlebar & driver/passenger seats
  addBox(1.36, 0.12, 2.08, canopyMat, 0, 1.86, -0.08);
  addBox(1.14, 0.60, 0.08, paintMat, 0, 1.44, 0.82, -0.18);
  addBox(1.00, 0.50, 0.09, glassMat, 0, 1.44, 0.83, -0.18);
  addBox(0.72, 0.05, 0.05, trimMat, 0, 1.12, 0.62);
  addBox(0.56, 0.14, 0.42, seatMat, 0, 0.56, 0.25);
  addBox(0.56, 0.44, 0.10, seatMat, 0, 0.84, 0.06);
  addBox(1.14, 0.16, 0.48, seatMat, 0, 0.58, -0.58);
  addBox(1.14, 0.52, 0.12, seatMat, 0, 0.88, -0.82);

  // 3 spinning wheels (1 front steerable, 2 rear drive) — bound to detached Wheel_FL/RL/RR from keke_lod0.glb (§4c-bis)
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16).rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.18, 12).rotateZ(Math.PI * 0.5);
  const wheelSpecs = [
    { x: 0, y: 0.24, z: 1.02, radius: 0.24, restLength: 0.32, stiffness: 32000, damping: 4200, steer: true, drive: false },
    { x: -0.62, y: 0.24, z: -0.82, radius: 0.24, restLength: 0.32, stiffness: 32000, damping: 4200, steer: false, drive: true },
    { x: 0.62, y: 0.24, z: -0.82, radius: 0.24, restLength: 0.32, stiffness: 32000, damping: 4200, steer: false, drive: true }
  ];

  const wheelMeshes = [];
  for (const w of wheelSpecs) {
    const hub = new THREE.Group();
    hub.position.set(w.x, w.y, w.z);
    const tyre = new THREE.Mesh(wheelGeo, canopyMat);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, trimMat);
    const axle = new THREE.Group();
    axle.add(tyre, rim);
    hub.add(axle);
    hub.userData.axle = axle;
    root.add(hub);
    wheelMeshes.push(hub);
  }

  upgradeVehicleWithGlb(body, 'keke.glb', { targetLength: 2.48, wheelMeshes, paintHex: PALETTE.goldAccent });

  scene.add(root);

  return createVehicle({
    id,
    name: 'Keke Napep',
    kind: 'keke',
    mesh: root,
    bodyPivot: body,
    wheelMeshes,
    wheels: wheelSpecs,
    terrain,
    colliders,
    spawn,
    maxSpeed: 13.5,
    reverseSpeed: 4.5,
    accelForce: 13.0,
    brakeForce: 18.0,
    turnRate: 2.05,
    rollGain: 0.16,
    leanIntoTurn: true,
    rattleAmp: 0.004,
    collisionRadius: 0.95,
    exitOffset: 1.85,
    seatOffset: { y: 0.36, z: 0.24 },
    camBaseDistance: 6.2
  });
}
