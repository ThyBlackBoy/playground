// Luxury Lekki / Victoria Island G-Class Executive SUV (for high-speed Third Mainland & Lekki racing).
//
// Obsidian metallic clearcoat body, chrome slatted grille, glowing white LED DRL rings,
// crimson LED taillight bar, tinted privacy glass, brushed alloy wheels & side exhausts.

import * as THREE from 'three';
import { createVehicle } from './vehicle.mjs';

export function createLuxurySuv({ scene, terrain, colliders = [], spawn, id = 'lekki-suv-1' }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x11161f, roughness: 0.14, metalness: 0.65, envMapIntensity: 1.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.12, metalness: 0.94, envMapIntensity: 1.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b1622, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.65, metalness: 0.25 });
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf8fcff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

  const add = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    body.add(m);
    return m;
  };

  // Sculpted boxy G-Class lower body, hood & cabin
  add(new THREE.BoxGeometry(2.04, 0.84, 4.78), bodyMat, 0, 0.84, 0);
  add(new THREE.BoxGeometry(1.94, 0.78, 2.95), bodyMat, 0, 1.62, -0.45);
  add(new THREE.BoxGeometry(1.88, 0.22, 1.48), bodyMat, 0, 1.32, 1.56);
  // Flared wheel arches + chrome side trim strip + twin side running boards
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.14, 0.34, 0.92), trimMat, s * 1.04, 0.64, 1.48);
    add(new THREE.BoxGeometry(0.14, 0.34, 0.92), trimMat, s * 1.04, 0.64, -1.42);
    add(new THREE.BoxGeometry(0.18, 0.07, 2.05), chromeMat, s * 1.05, 0.44, 0.04);
    add(new THREE.BoxGeometry(0.04, 0.06, 4.45), chromeMat, s * 1.03, 0.96, 0);
    // Tinted executive side windows
    add(new THREE.BoxGeometry(0.05, 0.56, 2.68), glassMat, s * 0.96, 1.64, -0.44);
  }
  // Sloped windshield, rear window & panoramic sunroof
  add(new THREE.BoxGeometry(1.76, 0.64, 0.06), glassMat, 0, 1.64, 1.04, -0.22);
  add(new THREE.BoxGeometry(1.68, 0.56, 0.06), glassMat, 0, 1.64, -1.94);
  add(new THREE.BoxGeometry(1.48, 0.05, 1.85), glassMat, 0, 2.02, -0.42);
  // Signature chrome slatted front grille + twin round LED DRL halo headlights
  add(new THREE.BoxGeometry(1.36, 0.46, 0.12), trimMat, 0, 0.92, 2.38);
  for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.05, 0.42, 0.14), chromeMat, i * 0.22, 0.92, 2.40);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16).rotateX(Math.PI * 0.5), drlMat, s * 0.78, 0.94, 2.38);
    add(new THREE.BoxGeometry(0.36, 0.14, 0.08), tailMat, s * 0.74, 0.88, -2.40);
  }
  // Rear spare-tire carrier with chrome ring
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 18).rotateX(Math.PI * 0.5), bodyMat, 0, 1.15, -2.48);
  add(new THREE.TorusGeometry(0.40, 0.035, 8, 22), chromeMat, 0, 1.15, -2.60);
  // Front & rear sculpted bumpers
  add(new THREE.BoxGeometry(2.12, 0.28, 0.28), trimMat, 0, 0.44, 2.38);
  add(new THREE.BoxGeometry(2.12, 0.26, 0.24), trimMat, 0, 0.44, -2.38);

  // 4 large alloy wheels
  const tyreGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.28, 18).rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.30, 14).rotateZ(Math.PI * 0.5);
  const wheelSpecs = [
    { x: -0.94, y: 0.41, z: 1.48, radius: 0.41, restLength: 0.40, stiffness: 30000, damping: 4000, steer: true, drive: false },
    { x: 0.94, y: 0.41, z: 1.48, radius: 0.41, restLength: 0.40, stiffness: 30000, damping: 4000, steer: true, drive: false },
    { x: -0.94, y: 0.41, z: -1.42, radius: 0.41, restLength: 0.40, stiffness: 30000, damping: 4000, steer: false, drive: true },
    { x: 0.94, y: 0.41, z: -1.42, radius: 0.41, restLength: 0.40, stiffness: 30000, damping: 4000, steer: false, drive: true }
  ];
  const wheelMeshes = [];
  for (const w of wheelSpecs) {
    const hub = new THREE.Group();
    hub.position.set(w.x, w.y, w.z);
    const axle = new THREE.Group();
    const tyre = new THREE.Mesh(tyreGeo, trimMat); tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    axle.add(tyre, rim);
    hub.add(axle);
    hub.userData.axle = axle;
    root.add(hub);
    wheelMeshes.push(hub);
  }

  scene.add(root);

  return createVehicle({
    id,
    name: 'Lekki G-Class SUV',
    kind: 'danfo',
    mesh: root,
    bodyPivot: body,
    wheelMeshes,
    wheels: wheelSpecs,
    terrain,
    colliders,
    spawn,
    maxSpeed: 31.0,
    reverseSpeed: 8.0,
    accelForce: 20.5,
    brakeForce: 28.0,
    turnRate: 1.75,
    rollGain: 0.06,
    leanIntoTurn: false,
    rattleAmp: 0,
    collisionRadius: 1.38,
    exitOffset: 2.3,
    seatOffset: null,
    camBaseDistance: 7.8
  });
}
