// Photo-Accurate Nigerian Red Bajaj Boxer Okada Motorcycle (from user reference photo).
//
// Glossy crimson-red fuel tank, big round chrome-bezel headlight + twin amber indicators,
// telescopic chrome forks, raised handlebars, silver finned engine block, swept chrome muffler,
// flat black 2-person seat, and 2 nimble leaning spinning wheels (0 new cached materials).

import * as THREE from 'three';
import { createVehicle } from './vehicle.mjs';

export function createOkada({ scene, terrain, colliders = [], spawn, id = 'okada-1' }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const redPaint = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.18, metalness: 0.35, envMapIntensity: 1.25 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.92, envMapIntensity: 1.4 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.72, metalness: 0.15 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.36, metalness: 0.78 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    body.add(m);
    return m;
  };

  // Sculpted crimson-red Boxer fuel tank + side stripe
  add(new THREE.BoxGeometry(0.38, 0.28, 0.64), redPaint, 0, 0.88, 0.22, -0.08);
  add(new THREE.BoxGeometry(0.40, 0.06, 0.56), chrome, 0, 0.89, 0.22, -0.08);
  // Long flat black cushioned 2-person Okada seat + rear chrome carrier rack
  add(new THREE.BoxGeometry(0.32, 0.14, 0.88), blackMat, 0, 0.82, -0.44);
  add(new THREE.BoxGeometry(0.36, 0.05, 0.32), chrome, 0, 0.84, -0.96);
  // Side battery panels (red) + rear mudguard & red taillight
  add(new THREE.BoxGeometry(0.32, 0.24, 0.42), redPaint, 0, 0.62, -0.25);
  add(new THREE.BoxGeometry(0.18, 0.08, 0.48), blackMat, 0, 0.66, -0.82, -0.35);
  add(new THREE.BoxGeometry(0.14, 0.09, 0.06), tailMat, 0, 0.78, -1.04);
  // Exposed silver finned Bajaj engine block + crankcase + footpegs
  add(new THREE.BoxGeometry(0.34, 0.36, 0.38), engineMat, 0, 0.48, 0.12);
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 10).rotateZ(Math.PI * 0.5), engineMat, 0, 0.42, 0.05);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.54, 6).rotateZ(Math.PI * 0.5), blackMat, 0, 0.36, 0.02);
  // Swept chrome right-side exhaust pipe + muffler
  add(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 10).rotateX(Math.PI * 0.5), chrome, 0.22, 0.38, -0.38, -0.14);
  // Twin telescopic chrome front forks + front mudguard
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 8), chrome, s * 0.11, 0.72, 0.68, -0.36);
  }
  add(new THREE.BoxGeometry(0.16, 0.06, 0.42), redPaint, 0, 0.58, 0.78, 0.22);
  // Iconic big round chrome-bezel headlight + twin amber turn indicators
  add(new THREE.CylinderGeometry(0.14, 0.13, 0.14, 14).rotateX(Math.PI * 0.5), chrome, 0, 1.02, 0.72);
  add(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 14).rotateX(Math.PI * 0.5), lensMat, 0, 1.02, 0.79);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.07, 0.06, 0.06), amberMat, s * 0.21, 0.98, 0.72);
  }
  // Raised chrome handlebars + black rubber grips + speedometer pod
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.76, 8).rotateZ(Math.PI * 0.5), chrome, 0, 1.18, 0.54);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 8).rotateZ(Math.PI * 0.5), blackMat, s * 0.34, 1.18, 0.54);
  }
  add(new THREE.BoxGeometry(0.22, 0.10, 0.12), blackMat, 0, 1.14, 0.62, -0.25);

  // 2 spinning motorcycle wheels (front steerable, rear drive)
  const tyreGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.12, 16).rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.13, 12).rotateZ(Math.PI * 0.5);
  const wheelSpecs = [
    { x: 0, y: 0.31, z: 0.80, radius: 0.31, restLength: 0.28, stiffness: 36000, damping: 4600, steer: true, drive: false },
    { x: 0, y: 0.31, z: -0.74, radius: 0.31, restLength: 0.28, stiffness: 36000, damping: 4600, steer: false, drive: true }
  ];
  const wheelMeshes = [];
  for (const w of wheelSpecs) {
    const hub = new THREE.Group();
    hub.position.set(w.x, w.y, w.z);
    const axle = new THREE.Group();
    const tyre = new THREE.Mesh(tyreGeo, blackMat); tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chrome);
    axle.add(tyre, rim);
    hub.add(axle);
    hub.userData.axle = axle;
    root.add(hub);
    wheelMeshes.push(hub);
  }

  scene.add(root);

  return createVehicle({
    id,
    name: 'Boxer Okada',
    kind: 'keke',
    mesh: root,
    bodyPivot: body,
    wheelMeshes,
    wheels: wheelSpecs,
    terrain,
    colliders,
    spawn,
    maxSpeed: 24.5,
    reverseSpeed: 3.5,
    accelForce: 22.0,
    brakeForce: 26.0,
    turnRate: 2.35,
    rollGain: 0.26,
    leanIntoTurn: true,
    rattleAmp: 0.0025,
    collisionRadius: 0.72,
    exitOffset: 1.45,
    seatOffset: { y: 0.56, z: -0.18 },
    camBaseDistance: 5.4
  });
}
