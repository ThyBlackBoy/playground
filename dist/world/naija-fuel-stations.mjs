// Authentic Nigerian Petrol Station Kit (NNPC / TotalEnergies / Mobil).
//
// Merged into 1 draw call using the shared city-life vertex-colored kit material
// (0 new materials): concrete forecourt, branded canopy + columns, twin pump islands,
// illuminated price pylon, and forecourt mini-mart.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const NIGERIA_FUEL_STATIONS = Object.freeze([
  { id: 'nnpc-oworonshoki', city: 'lagos', name: 'NNPC Mega Station · Oworonshoki', district: 'Third Mainland Approach', category: 'Service', lat: 6.5442, lng: 3.3958, style: 'fuel-station', brand: 'nnpc', reply: 'Full tank at NNPC Mega Station! Tyre pressure checked — ready for Third Mainland!' },
  { id: 'total-ikeja-allen', city: 'lagos', name: 'TotalEnergies · Allen Avenue', district: 'Ikeja', category: 'Service', lat: 6.6028, lng: 3.3538, style: 'fuel-station', brand: 'total', reply: 'Refueled at TotalEnergies Allen Avenue! Cold bottle water from the Bonjour mart too.' },
  { id: 'mobil-lekki-p1', city: 'lagos', name: 'Mobil Filling Station · Lekki Phase 1', district: 'Lekki', category: 'Service', lat: 6.4424, lng: 3.4618, style: 'fuel-station', brand: 'mobil', reply: 'Topped up at Mobil Lekki Phase 1! Ready to cruise Admiralty Way and Ikoyi Link.' },
  { id: 'nnpc-wuse-abuja', city: 'abuja', name: 'NNPC Mega Station · Wuse II', district: 'Abuja FCT', category: 'Service', lat: 9.0748, lng: 7.4792, style: 'fuel-station', brand: 'nnpc', reply: 'Refueled at NNPC Wuse II, Abuja! Smooth expressway run ahead.' }
]);

const _c = new THREE.Color();

function paintBox(w, h, d, x, y, z, hex) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  _c.setHex(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Builds a merged 1-draw-call Nigerian petrol station mesh. */
export function buildFuelStationMesh(venue, kitMat) {
  const brand = venue.brand || 'nnpc';
  const primary = brand === 'total' ? 0xd92b2b : brand === 'mobil' ? 0x1d4e89 : 0x0e7c47;
  const accent = brand === 'total' ? 0xf2b705 : brand === 'mobil' ? 0xd92b2b : 0xf2b705;
  const concrete = 0xcfd4d9;
  const white = 0xf4f6f8;
  const dark = 0x252a30;
  const glass = 0x2d4a5e;

  const parts = [];
  // Concrete forecourt pad
  parts.push(paintBox(26, 0.35, 18, 0, 0.175, 0, concrete));
  // Overhead canopy + branded fascia stripe
  parts.push(paintBox(19, 1.1, 10.5, 0, 5.4, 1.2, white));
  parts.push(paintBox(19.3, 0.65, 10.8, 0, 5.75, 1.2, primary));
  parts.push(paintBox(19.4, 0.22, 10.9, 0, 5.2, 1.2, accent));
  // 4 steel canopy columns
  for (const cx of [-7.2, 7.2]) {
    for (const cz of [-2.4, 4.8]) {
      parts.push(paintBox(0.55, 5.2, 0.55, cx, 2.6, cz, white));
      parts.push(paintBox(0.75, 1.2, 0.75, cx, 0.6, cz, primary));
    }
  }
  // 3 fuel pump islands with dispensers + digital price faces
  for (const px of [-4.8, 0, 4.8]) {
    parts.push(paintBox(1.5, 0.35, 4.2, px, 0.45, 1.2, concrete));
    for (const pz of [0.1, 2.3]) {
      parts.push(paintBox(0.75, 1.75, 0.55, px, 1.45, pz, white));
      parts.push(paintBox(0.8, 0.35, 0.6, px, 2.25, pz, primary));
      parts.push(paintBox(0.52, 0.45, 0.6, px, 1.65, pz, dark));
    }
  }
  // Back mini-mart / station office building
  parts.push(paintBox(16, 4.2, 5.0, 0, 2.25, -6.2, white));
  parts.push(paintBox(16.4, 0.7, 5.4, 0, 4.5, -6.2, primary));
  parts.push(paintBox(10.5, 2.2, 0.25, 0, 1.9, -3.65, glass));
  // Tall roadside fuel price pylon
  parts.push(paintBox(1.8, 8.8, 0.6, 11.2, 4.4, 6.8, primary));
  parts.push(paintBox(1.5, 2.4, 0.66, 11.2, 7.2, 6.8, white));
  parts.push(paintBox(1.4, 2.8, 0.66, 11.2, 4.2, 6.8, dark));
  parts.push(paintBox(1.85, 0.35, 0.65, 11.2, 8.8, 6.8, accent));

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, kitMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
