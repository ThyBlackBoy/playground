import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { latLngToLocal } from './geo.mjs';
import { paintGeometry } from './real-geometry.mjs';

// Building centres and headings read from the Ijagun satellite view. The
// university's clip supplies the elevations, roof profiles and facade finishes.
const sites = [
  { name: 'Twin round halls', lat: 6.78677, lng: 3.93058, width: 84, depth: 55, yaw: -0.23, kind: 'round' },
  { name: 'Red roof lecture block', lat: 6.78748, lng: 3.92974, width: 49, depth: 27, yaw: 0.64, kind: 'lecture' },
  { name: 'College of Humanities', lat: 6.78612, lng: 3.93079, width: 52, depth: 22, yaw: 0.30, kind: 'humanities' },
  { name: 'Academic block', lat: 6.78680, lng: 3.92898, width: 85, depth: 18, yaw: -0.12, kind: 'academic' }
];

export function ijagunSitesInWorld(origin) {
  return sites.map(site => ({ ...site, ...latLngToLocal(site.lat, site.lng, origin) }));
}

export function replacesIjagunBuilding(sites, x, z) {
  return sites.some(site => {
    const dx = x - site.x;
    const dz = z - site.z;
    const cos = Math.cos(site.yaw);
    const sin = Math.sin(site.yaw);
    return Math.abs(dx * cos - dz * sin) < site.width / 2
      && Math.abs(dx * sin + dz * cos) < site.depth / 2;
  });
}

export function buildIjagunCampus(group, terrain, material, colliders) {
  const ochre = 0xe8b747;
  const russet = 0x9d493a;
  const cream = 0xf1dfb0;
  const glass = 0x25485b;
  const paving = 0x99958a;

  for (const site of ijagunSitesInWorld(terrain.origin)) {
    const parts = [];
    const base = terrain.height(site.x, site.z);
    const frame = new THREE.Matrix4().makeRotationY(site.yaw).setPosition(site.x, base, site.z);
    const add = (geo, x, y, z, color) => {
      geo.translate(x, y, z).applyMatrix4(frame);
      parts.push(paintGeometry(geo, color));
      geo.dispose();
    };
    const box = (w, h, d, x, y, z, color) => add(new THREE.BoxGeometry(w, h, d), x, y, z, color);
    const cylinder = (top, bottom, h, x, y, z, color) =>
      add(new THREE.CylinderGeometry(top, bottom, h, 28), x, y, z, color);
    const solid = (w, h, d, x, z) => {
      // Use an inscribed bound for rotated meshes, leaving the outside paths clear.
      const p = new THREE.Vector3(x, 0, z).applyMatrix4(frame);
      const halfWidth = w / 2 / (1 + Math.abs(Math.sin(site.yaw)));
      const halfDepth = d / 2 / (1 + Math.abs(Math.sin(site.yaw)));
      colliders.push({ minX: p.x - halfWidth, maxX: p.x + halfWidth,
        minZ: p.z - halfDepth, maxZ: p.z + halfDepth, maxY: base + h });
    };

    if (site.kind === 'round') {
      box(21, 8.4, 28, 0, 4.2, -3, ochre);
      box(22, 1.7, 30, 0, 9, -3, russet);
      solid(20, 9, 25, 0, -3);
      for (const x of [-23, 23]) {
        cylinder(18, 18, 8, x, 4, 8, ochre);
        cylinder(6, 19, 4, x, 10, 8, russet);
        cylinder(6, 6, 0.8, x, 12.1, 8, 0x704137);
        solid(24, 9, 24, x, 8);
        for (let bay = 0; bay < 12; bay++) {
          const angle = bay * Math.PI / 6;
          for (const y of [2.7, 6]) {
            const window = new THREE.BoxGeometry(2.5, 1.25, 0.15).rotateY(angle);
            add(window, x + 17.99 * Math.sin(angle), y, 8 + 17.99 * Math.cos(angle), glass);
          }
        }
      }
      for (let step = 0; step < 5; step++) {
        box(10, 0.24 * (step + 1), 1.1, 0, 0.12 * (step + 1), 23 - step, cream);
      }
      box(3.8, 3, 0.25, 0, 2.5, 11.1, glass);
      box(10, 0.3, 7, 0, 4.2, 14.2, 0x338179);
      for (const x of [-4.4, 4.4]) box(0.5, 4.1, 0.5, x, 2.05, 17, cream);
    } else {
      const { width: w, depth: d } = site;
      const h = site.kind === 'humanities' ? 9 : 6.8;
      const wall = site.kind === 'humanities' ? 0xbb8875 : ochre;
      box(w, h + 1, d, 0, (h - 1) / 2, 0, wall);
      solid(w, h, d, 0, 0);
      const roof = new THREE.CylinderGeometry(0.27, 0.72, 2.4, 4, 1)
        .rotateY(Math.PI / 4).scale(w + 1.1, 1, d + 1.1);
      add(roof, 0, h + 1.2, 0, site.kind === 'lecture' ? russet : 0xa29782);
      box(w + 0.35, 0.65, d + 0.35, 0, 0.7, 0, russet);
      for (const side of [-1, 1]) {
        for (let x = -w / 2 + 3; x < w / 2 - 2; x += 4.5) {
          box(0.24, h - 0.7, 0.18, x + 1.8, h / 2, side * d / 2, russet);
          for (const y of [2.4, h - 1.6]) box(2.75, 1.35, 0.22, x, y, side * d / 2, glass);
        }
      }
      box(w + 1.5, 0.15, 2.4, 0, 0.08, d / 2 + 1, paving);
      box(2.4, 3, 0.28, 0, 1.52, d / 2, glass);
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = site.name;
    mesh.position.copy(group.position).negate();
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    for (const part of parts) part.dispose();
  }
}
