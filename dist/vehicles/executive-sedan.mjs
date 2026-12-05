import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createVehicle } from './vehicle.mjs';

const PROFILE = [
  [-1, 0.28], [-1, 0.69], [-0.84, 1], [0.84, 1],
  [1, 0.69], [1, 0.28], [0.79, 0], [-0.79, 0]
];

function loft(sections) {
  const points = [], faces = [];
  const stride = PROFILE.length;
  for (const [z, width, bottom, top] of sections) {
    for (const [x, y] of PROFILE) points.push(x * width, bottom + y * (top - bottom), z);
  }
  for (let ring = 0; ring < sections.length - 1; ring++) {
    for (let j = 0; j < stride; j++) {
      const a = ring * stride + j;
      const b = ring * stride + (j + 1) % stride;
      faces.push(a, a + stride, b, b, a + stride, b + stride);
    }
  }
  const last = (sections.length - 1) * stride;
  for (let i = 1; i < stride - 1; i++) faces.push(0, i, i + 1, last, last + i + 1, last + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

export function createExecutiveSedan({ scene, terrain, colliders, spawn }) {
  const root = new THREE.Group();
  root.name = 'Marina Executive V12';
  const body = new THREE.Group();
  root.add(body);

  const paint = new THREE.MeshPhysicalMaterial({ color: 0x172338, metalness: 0.67, roughness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.19 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc3ccdc, metalness: 0.92, roughness: 0.24 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x101a27, metalness: 0.48, roughness: 0.18, clearcoat: 1 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x16171b, roughness: 0.72 });
  const lights = new THREE.MeshBasicMaterial({ color: 0xfff3de });
  const red = new THREE.MeshStandardMaterial({ color: 0xb31927, emissive: 0x740811, emissiveIntensity: 0.65 });
  const batches = new Map();
  function add(geometry, material) {
    if (!geometry.hasAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    }
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function box(material, w, h, d, x, y, z) {
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), material);
  }

  add(loft([
    [-2.78, 0.85, 0.48, 0.91], [-2.55, 1.01, 0.35, 1.13], [-1.65, 1.04, 0.41, 1.18],
    [0.9, 1.04, 0.40, 1.18], [1.67, 1.01, 0.36, 1.16], [2.59, 0.96, 0.42, 1.18], [2.79, 0.89, 0.47, 1.09]
  ]), paint);
  add(loft([
    [-1.91, 0.86, 1.04, 1.16], [-1.24, 0.83, 1.08, 1.69],
    [-0.86, 0.85, 1.10, 1.74], [0.41, 0.83, 1.12, 1.72], [1.12, 0.87, 1.09, 1.19]
  ]), glass);
  add(loft([
    [-1.24, 0.70, 1.62, 1.69], [-0.86, 0.77, 1.66, 1.77],
    [0.33, 0.75, 1.65, 1.75], [0.51, 0.69, 1.60, 1.69]
  ]), paint);

  // Tall polished grille, inset slats and separate LED strips.
  box(chrome, 0.72, 0.64, 0.13, 0, 0.88, 2.72);
  box(trim, 0.60, 0.53, 0.11, 0, 0.88, 2.80);
  for (let i = -5; i <= 5; i++) box(chrome, 0.013, 0.51, 0.036, i * 0.052, 0.88, 2.865);
  box(chrome, 0.047, 0.10, 0.056, 0, 1.25, 2.69);
  box(trim, 1.63, 0.15, 0.19, 0, 0.47, 2.72);
  for (const side of [-1, 1]) {
    box(trim, 0.39, 0.14, 0.12, side * 0.66, 1.00, 2.70);
    box(lights, 0.34, 0.034, 0.055, side * 0.66, 1.03, 2.77);
    box(red, 0.14, 0.30, 0.07, side * 0.81, 0.86, -2.72);
    box(chrome, 0.035, 0.035, 3.36, side * 1.042, 0.95, 0);
    box(chrome, 0.055, 0.22, 0.038, side * 0.853, 1.39, -0.28);
    box(chrome, 0.035, 0.05, 0.22, side * 1.04, 1.06, -0.66);
    box(chrome, 0.035, 0.05, 0.22, side * 1.04, 1.06, 0.44);
    box(paint, 0.23, 0.10, 0.14, side * 1.00, 1.26, 0.95);
    box(chrome, 0.27, 0.075, 0.18, side * 0.69, 0.48, -2.73);
  }

  for (const [material, pieces] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);
    for (const piece of pieces) piece.dispose();
  }

  const tyreGeometry = new THREE.CylinderGeometry(0.40, 0.40, 0.25, 20).rotateZ(Math.PI * 0.5);
  const wheelSpecs = [], wheelMeshes = [];
  for (const z of [1.69, -1.68]) {
    for (const sign of [-1, 1]) {
      const x = sign * 0.98;
      wheelSpecs.push({ x, y: 0.40, z, radius: 0.4, restLength: 0.35,
        stiffness: 31000, damping: 4200, steer: z > 0, drive: z < 0 });
      const rimParts = [
        new THREE.CylinderGeometry(0.091, 0.091, 0.30, 10).rotateZ(Math.PI * 0.5),
        new THREE.TorusGeometry(0.27, 0.022, 5, 20).rotateY(Math.PI * 0.5).translate(sign * 0.143, 0, 0)
      ];
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5;
        rimParts.push(new THREE.BoxGeometry(0.034, 0.19, 0.028).translate(sign * 0.14, 0.16, 0).rotateX(angle));
      }
      const hub = new THREE.Group();
      hub.position.set(x, 0.40, z);
      const axle = new THREE.Group();
      const tyre = new THREE.Mesh(tyreGeometry, trim);
      tyre.castShadow = true;
      axle.add(tyre, new THREE.Mesh(mergeGeometries(rimParts), chrome));
      for (const geo of rimParts) geo.dispose();
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.12, 0.07), red);
      caliper.position.set(sign * 0.10, 0.14, 0.11);
      hub.add(axle, caliper);
      hub.userData.axle = axle;
      root.add(hub);
      wheelMeshes.push(hub);
    }
  }

  scene.add(root);
  return createVehicle({
    id: 'marina-v12', name: 'Marina Executive V12', kind: 'executive-sedan',
    mesh: root, bodyPivot: body, wheelMeshes, wheels: wheelSpecs,
    terrain, colliders, spawn, maxSpeed: 37, reverseSpeed: 7.6,
    accelForce: 19.5, brakeForce: 27, turnRate: 1.46, rollGain: 0.05,
    collisionRadius: 1.36, exitOffset: 2.4, camBaseDistance: 8.1
  });
}
