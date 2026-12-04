// Authentic Nigerian Civic & Residential Architecture Kits:
//  - Gated Residential Compound / Estate (Magodo GRA, Festac Town)
//  - Nigerian Teaching Hospital / Clinic (LASUTH Ikeja, LUTH Idi-Araba)
//  - Nigerian Secondary School Block (King's College Island, Queen's College Yaba)
//
// Each builds a single merged 1-draw-call mesh reusing the shared vertex-color kit material (0 new materials).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const NIGERIA_CIVIC_VENUES = Object.freeze([
  { id: 'magodo-compound', city: 'lagos', name: 'Magodo GRA Gated Compound', district: 'Magodo · Mainland', category: 'Estate', lat: 6.6185, lng: 3.3812, style: 'compound', reply: 'Welcome to Magodo GRA! Security gate cleared — quiet interlocking compound & duplexes.' },
  { id: 'festac-estate', city: 'lagos', name: 'Festac Town Residential Close', district: 'Festac · Amuwo-Odofin', category: 'Estate', lat: 6.4664, lng: 3.2835, style: 'compound', reply: 'Historic Festac \'77 close — gated family compounds, palm shade & cool evening breeze.' },
  { id: 'lasuth-ikeja', city: 'lagos', name: 'LASUTH Teaching Hospital', district: 'Ikeja · Oba Akinjobi', category: 'Civic', lat: 6.5892, lng: 3.3422, style: 'hospital', reply: 'Checked in at LASUTH Ikeja! Health & sprint stamina fully restored.' },
  { id: 'luth-idi-araba', city: 'lagos', name: 'LUTH · Idi-Araba', district: 'Surulere · Idi-Araba', category: 'Civic', lat: 6.5176, lng: 3.3536, style: 'hospital', reply: 'Lagos University Teaching Hospital — doctors & ambulances on 24/7 duty!' },
  { id: 'kings-college-lagos', city: 'lagos', name: "King's College · Tafawa Balewa", district: 'Lagos Island', category: 'Civic', lat: 6.4472, lng: 3.4018, style: 'school', reply: "King's College Lagos Island (est. 1909) — historic quadrangle & heritage halls!" },
  { id: 'queens-college-yaba', city: 'lagos', name: "Queen's College · Yaba", district: 'Yaba · Mainland', category: 'Civic', lat: 6.5112, lng: 3.3745, style: 'school', reply: "Queen's College Yaba — bustling classroom verandas & assembly courtyard!" }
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
    arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function finalize(parts, kitMat) {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, kitMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Gated Nigerian Residential Compound: perimeter wall, security gatehouse, duplex, GeePee tank tower. */
export function buildCompoundMesh(kitMat) {
  const cream = 0xefe6d5, trim = 0xd4c3a3, blueRoof = 0x1d4e89, dark = 0x252a30, glass = 0x2f536b, gold = 0xf2b705, paver = 0xb8bec6;
  const parts = [];
  // Interlocking stone courtyard
  parts.push(paintBox(26, 0.3, 24, 0, 0.15, 0, paver));
  // Perimeter security walls (left, right, back, split front with gate opening)
  parts.push(paintBox(0.55, 2.8, 24, -12.8, 1.4, 0, cream));
  parts.push(paintBox(0.55, 2.8, 24, 12.8, 1.4, 0, cream));
  parts.push(paintBox(26, 2.8, 0.55, 0, 1.4, -11.8, cream));
  parts.push(paintBox(9.2, 2.8, 0.55, -8.2, 1.4, 11.8, cream));
  parts.push(paintBox(9.2, 2.8, 0.55, 8.2, 1.4, 11.8, cream));
  // Gate pillars & yellow-black security barrier arm
  parts.push(paintBox(1.1, 3.6, 1.1, -3.4, 1.8, 11.8, trim));
  parts.push(paintBox(1.1, 3.6, 1.1, 3.4, 1.8, 11.8, trim));
  parts.push(paintBox(5.6, 0.18, 0.18, -0.4, 1.25, 12.1, gold));
  // Security gatehouse kiosk
  parts.push(paintBox(3.4, 3.0, 3.0, 5.6, 1.5, 9.8, cream));
  parts.push(paintBox(3.8, 0.45, 3.4, 5.6, 3.2, 9.8, blueRoof));
  parts.push(paintBox(1.5, 1.1, 0.2, 5.6, 1.8, 11.35, glass));
  // Main 2-storey Nigerian duplex inside compound
  parts.push(paintBox(14.5, 7.6, 11.0, -1.2, 3.9, -3.2, cream));
  parts.push(paintBox(15.4, 0.5, 11.8, -1.2, 7.9, -3.2, trim));
  parts.push(paintBox(15.0, 1.4, 11.4, -1.2, 8.7, -3.2, blueRoof));
  // Front balcony & glass windows
  parts.push(paintBox(6.2, 0.35, 2.2, -1.2, 4.1, 3.3, trim));
  for (const wx of [-5.2, -1.2, 2.8]) {
    parts.push(paintBox(2.2, 1.8, 0.22, wx, 2.2, 2.35, glass));
    parts.push(paintBox(2.2, 1.8, 0.22, wx, 5.6, 2.35, glass));
  }
  // Overhead steel water-tank stanchion + twin blue/black GeePee tanks
  parts.push(paintBox(2.6, 5.8, 2.6, 9.2, 2.9, -7.8, dark));
  parts.push(paintBox(1.4, 2.0, 1.4, 8.5, 6.8, -7.8, blueRoof));
  parts.push(paintBox(1.4, 2.0, 1.4, 9.9, 6.8, -7.8, dark));
  return finalize(parts, kitMat);
}

/** Nigerian Teaching Hospital / Clinic: clinical white/emerald facade, red-cross roof sign, ambulance bay. */
export function buildHospitalMesh(kitMat) {
  const white = 0xf4f7fa, emerald = 0x0e7c47, red = 0xd92b2b, glass = 0x2c5268, concrete = 0xcbd2d9;
  const parts = [];
  parts.push(paintBox(32, 0.35, 22, 0, 0.175, 0, concrete));
  // Main 3-storey clinical block
  parts.push(paintBox(26, 11.5, 12, 0, 5.9, -3, white));
  parts.push(paintBox(26.5, 0.9, 12.5, 0, 11.9, -3, emerald));
  // Window rows across 3 floors
  for (let fl = 0; fl < 3; fl++) {
    for (let i = 0; i < 6; i++) {
      parts.push(paintBox(2.6, 1.7, 0.25, -10 + i * 4, 2.5 + fl * 3.4, 3.1, glass));
    }
  }
  // Emergency ambulance canopy + red-cross signboard
  parts.push(paintBox(10, 0.7, 6.2, 0, 4.4, 5.8, white));
  parts.push(paintBox(10.3, 0.35, 6.5, 0, 4.85, 5.8, emerald));
  for (const px of [-4.4, 4.4]) parts.push(paintBox(0.55, 4.2, 0.55, px, 2.1, 8.4, emerald));
  // Iconic Red Cross rooftop beacon sign
  parts.push(paintBox(4.8, 4.8, 0.5, 0, 14.6, 2.9, white));
  parts.push(paintBox(3.0, 0.95, 0.65, 0, 14.6, 2.95, red));
  parts.push(paintBox(0.95, 3.0, 0.65, 0, 14.6, 2.95, red));
  return finalize(parts, kitMat);
}

/** Nigerian Secondary School Block: yellow-and-green L-shaped classroom wings, veranda pillars & flag pole. */
export function buildSchoolMesh(kitMat) {
  const ochre = 0xf2d16b, green = 0x0e7c47, rust = 0x8f3d28, cream = 0xf4f2ec, glass = 0x2a4557, concrete = 0xc5ccd3;
  const parts = [];
  parts.push(paintBox(32, 0.3, 24, 0, 0.15, 0, concrete));
  // Main classroom wing + perpendicular wing (L-shape)
  parts.push(paintBox(26, 7.2, 8.5, 0, 3.7, -6.5, ochre));
  parts.push(paintBox(27, 1.1, 9.6, 0, 7.8, -6.5, rust));
  parts.push(paintBox(8.5, 7.2, 14, -9.5, 3.7, 4.0, ochre));
  parts.push(paintBox(9.6, 1.1, 15, -9.5, 7.8, 4.0, rust));
  // Covered green-trim veranda pillars
  for (let i = 0; i < 6; i++) {
    parts.push(paintBox(0.4, 7.0, 0.4, -11 + i * 4.4, 3.5, -1.6, green));
  }
  for (let i = 0; i < 5; i++) {
    parts.push(paintBox(2.4, 1.5, 0.25, -8.8 + i * 4.4, 2.3, -2.2, glass));
    parts.push(paintBox(2.4, 1.5, 0.25, -8.8 + i * 4.4, 5.4, -2.2, glass));
  }
  // Assembly quadrangle flag pole + Nigerian flag
  parts.push(paintBox(0.18, 9.0, 0.18, 4.5, 4.5, 5.5, cream));
  parts.push(paintBox(0.9, 1.5, 0.12, 5.0, 8.1, 5.5, green));
  parts.push(paintBox(0.9, 1.5, 0.12, 5.9, 8.1, 5.5, cream));
  parts.push(paintBox(0.9, 1.5, 0.12, 6.8, 8.1, 5.5, green));
  return finalize(parts, kitMat);
}
