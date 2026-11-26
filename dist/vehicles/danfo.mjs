// Iconic Lagos yellow Danfo minibus (GAME-DESIGN §9.2, §17 M4).
//
// Built with cached toon/rim materials (reusing existing palette materials so total
// material count stays well under the 28-material ceiling) and 4 independent spinning wheels.

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { createVehicle } from './vehicle.mjs';
import { upgradeVehicleWithGlb } from '../world/glb-assets.mjs';

export function createDanfo({ scene, terrain, colliders = [], spawn, id = 'danfo-1' }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const stripeMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });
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

  // Main bus lower hull & upper cabin
  addBox(1.86, 0.88, 4.45, paintMat, 0, 0.78, 0);
  addBox(1.74, 0.82, 4.05, paintMat, 0, 1.60, -0.10);
  // Iconic twin black Danfo stripes along both sides
  for (const s of [-1, 1]) {
    addBox(0.04, 0.14, 4.32, stripeMat, s * 0.935, 0.94, 0);
    addBox(0.04, 0.08, 4.32, stripeMat, s * 0.935, 0.76, 0);
    // Sliding passenger side windows
    addBox(0.04, 0.54, 3.35, glassMat, s * 0.88, 1.58, -0.18);
  }
  // Front windshield, rear window, bumpers & roof destination board
  addBox(1.56, 0.62, 0.06, glassMat, 0, 1.56, 1.94, -0.14);
  addBox(1.50, 0.52, 0.06, glassMat, 0, 1.58, -2.13);
  addBox(1.94, 0.20, 0.24, stripeMat, 0, 0.38, 2.22);
  addBox(1.94, 0.20, 0.24, stripeMat, 0, 0.38, -2.22);
  addBox(0.95, 0.18, 0.08, trimMat, 0, 2.08, 1.82);

  // 4 spinning wheels (front 2 steer) — upgraded in-place with detached Wheel_FL..RR & Door_FL..RR from danfo_lod0.glb (§4c-bis)
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 16).rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12).rotateZ(Math.PI * 0.5);
  const wheelSpecs = [
    { x: -0.82, y: 0.35, z: 1.42, radius: 0.35, restLength: 0.42, stiffness: 26000, damping: 3400, steer: true, drive: false },
    { x: 0.82, y: 0.35, z: 1.42, radius: 0.35, restLength: 0.42, stiffness: 26000, damping: 3400, steer: true, drive: false },
    { x: -0.82, y: 0.35, z: -1.42, radius: 0.35, restLength: 0.42, stiffness: 26000, damping: 3400, steer: false, drive: true },
    { x: 0.82, y: 0.35, z: -1.42, radius: 0.35, restLength: 0.42, stiffness: 26000, damping: 3400, steer: false, drive: true }
  ];

  const wheelMeshes = [];
  for (const w of wheelSpecs) {
    const hub = new THREE.Group();
    hub.position.set(w.x, w.y, w.z);
    const tyre = new THREE.Mesh(wheelGeo, stripeMat);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, trimMat);
    const axle = new THREE.Group();
    axle.add(tyre, rim);
    hub.add(axle);
    hub.userData.axle = axle;
    root.add(hub);
    wheelMeshes.push(hub);
  }

  upgradeVehicleWithGlb(body, 'danfo.glb', { targetLength: 4.68, wheelMeshes, paintHex: PALETTE.goldAccent });

  scene.add(root);

  return createVehicle({
    id,
    name: 'Danfo Minibus',
    kind: 'danfo',
    mesh: root,
    bodyPivot: body,
    wheelMeshes,
    wheels: wheelSpecs,
    terrain,
    colliders,
    spawn,
    maxSpeed: 16.5,
    reverseSpeed: 5.5,
    accelForce: 11.5,
    brakeForce: 20.0,
    turnRate: 1.45,
    rollGain: 0.085,
    leanIntoTurn: false,
    rattleAmp: 0.002,
    collisionRadius: 1.35,
    exitOffset: 2.25,
    seatOffset: null,
    camBaseDistance: 8.2
  });
}
