// Real-world GPS-anchored Lagos Skyline Hero Towers (Marina, Victoria Island, Ikoyi, Eko Atlantic).
// Each landmark merges all architectural parts into 1 single draw call reusing the shared kit material
// (0 new cached materials, keeping total cached materials safely within budget).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LAGOS_SKYLINE_TOWERS = Object.freeze([
  { id: 'sky-necom-house', city: 'lagos', name: 'NECOM House · Marina (160m)', district: 'Marina · Lagos Island', category: 'Skyline', lat: 6.4508, lng: 3.3941, style: 'necom-house', reply: 'NECOM House (160m) — Nigeria’s iconic Marina skyscraper & communication spire overlooking Lagos Harbour!' },
  { id: 'sky-azuri-towers', city: 'lagos', name: 'Eko Atlantic Azuri Towers', district: 'Eko Atlantic City', category: 'Skyline', lat: 6.4126, lng: 3.4182, style: 'azuri-towers', reply: 'Eko Atlantic Azuri Towers — twin luxury oceanfront high-rises rising over the Atlantic reclamation!' },
  { id: 'sky-civic-towers', city: 'lagos', name: 'Civic Towers · Victoria Island', district: 'Ozumba Mbadiwe · VI', category: 'Skyline', lat: 6.4337, lng: 3.4435, style: 'civic-towers', reply: 'Civic Towers overlooking Five Cowries Creek & Lekki–Ikoyi Link Bridge!' },
  { id: 'sky-union-bank', city: 'lagos', name: 'Union Bank Stallion Plaza', district: 'Marina · Lagos Island', category: 'Skyline', lat: 6.4533, lng: 3.3886, style: 'union-bank', reply: 'Stallion Plaza (124m) — classic Marina financial district skyscraper with rooftop helipad!' },
  { id: 'sky-eko-tower-2', city: 'lagos', name: 'Eko Tower II · VI', district: 'Adeola Odeku · VI', category: 'Skyline', lat: 6.4279, lng: 3.4316, style: 'eko-tower-2', reply: 'Eko Tower II — contemporary glass curtain-wall landmark in the heart of Victoria Island!' },
  { id: 'sky-heritage-place', city: 'lagos', name: 'Heritage Place · Ikoyi', district: 'Alfred Rewane · Ikoyi', category: 'Skyline', lat: 6.4548, lng: 3.4282, style: 'heritage-place', reply: 'Heritage Place Ikoyi — Lagos’s green LEED-certified angled glass tower!' },
  { id: 'sky-kingsway-tower', city: 'lagos', name: 'Kingsway Tower · Ikoyi', district: 'Alfred Rewane · Ikoyi', category: 'Skyline', lat: 6.4526, lng: 3.4342, style: 'kingsway-tower', reply: 'Kingsway Tower — cantilevered Ikoyi glass landmark on the approach to Lekki–Ikoyi Bridge!' }
]);

const _c = new THREE.Color();

function paintGeo(geo, hex) {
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

function box(w, h, d, x, y, z, hex) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paintGeo(g, hex);
}

function cyl(rt, rb, h, seg, x, y, z, hex) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return paintGeo(g, hex);
}

function finalize(parts, kitMat) {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, kitMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 1. NECOM House (160m): iconic Marina white concrete finned tower + crown + communication spire. */
export function buildNecomHouseMesh(kitMat) {
  const concrete = 0xe4e0d8, glass = 0x26445c, dark = 0x1e2832, crown = 0xf0ece2, beacon = 0xe83b2e;
  const parts = [
    box(38, 12, 34, 0, 6, 0, concrete),
    box(34, 2.2, 30, 0, 12.6, 0, glass),
    // Main tall shaft (12m -> 124m)
    box(22, 112, 20, 0, 68, 0, glass),
    // Signature vertical white concrete structural fins around all 4 facades
    ...[-9, -3, 3, 9].map((x) => box(1.8, 114, 21.4, x, 68, 0, concrete)),
    ...[-7.5, 0, 7.5].map((z) => box(23.4, 114, 1.8, 0, 68, z, concrete)),
    // Recessed horizontal mechanical floors
    box(23.8, 3.2, 21.8, 0, 56, 0, dark),
    box(23.8, 3.2, 21.8, 0, 96, 0, dark),
    // Iconic octagonal-stepped observation crown + communication spire to 160m
    cyl(10.5, 11.5, 10, 8, 0, 129, 0, crown),
    cyl(7.2, 8.2, 6, 8, 0, 137, 0, glass),
    cyl(1.4, 2.8, 12, 8, 0, 146, 0, concrete),
    cyl(0.28, 0.75, 16, 6, 0, 156, 0, dark),
    box(1.4, 1.4, 1.4, 0, 164.2, 0, beacon)
  ];
  return finalize(parts, kitMat);
}

/** 2. Eko Atlantic Azuri Towers: twin luxury oceanfront glass skyscrapers + podium + sky terraces. */
export function buildAzuriTowersMesh(kitMat) {
  const glassA = 0x2f5f7d, glassB = 0x3b7292, trim = 0xdce4ea, podium = 0xc9c3b6, gold = 0xd9a84e, beacon = 0xe83b2e;
  const parts = [
    // Luxury oceanfront podium & landscaped deck
    box(66, 14, 34, 0, 7, 0, podium),
    box(64, 1.8, 32, 0, 14.9, 0, trim),
    // West Tower (136m stepped glass silhouette)
    box(22, 84, 22, -17, 56, 0, glassA),
    box(19, 32, 19, -17, 114, 0, glassB),
    box(15, 10, 15, -17, 134, 0, trim),
    // East Tower (122m companion tower)
    box(21, 74, 21, 17, 51, 0, glassB),
    box(18, 28, 18, 17, 102, 0, glassA),
    box(14, 9, 14, 17, 120, 0, trim),
    // Horizontal sky-terrace bands
    ...[34, 62, 90, 116].map((y) => box(23.2, 1.4, 23.2, -17, y, 0, trim)),
    ...[34, 60, 86, 106].map((y) => box(22.2, 1.4, 22.2, 17, y, 0, trim)),
    // Penthouse golden accent crowns + spires
    box(15.6, 1.8, 15.6, -17, 139.2, 0, gold),
    box(14.6, 1.8, 14.6, 17, 124.8, 0, gold),
    cyl(0.25, 0.55, 12, 6, -17, 146, 0, trim),
    box(1.2, 1.2, 1.2, -17, 152.2, 0, beacon),
    cyl(0.25, 0.55, 10, 6, 17, 130, 0, trim),
    box(1.2, 1.2, 1.2, 17, 135.2, 0, beacon)
  ];
  return finalize(parts, kitMat);
}

/** 3. Civic Towers (VI): signature waterfront sail-stepped glass & steel tower overlooking Five Cowries Creek. */
export function buildCivicTowersMesh(kitMat) {
  const glass = 0x2a5673, steel = 0xcfd7de, base = 0x3b434c, accent = 0x6ba8c9, beacon = 0xe83b2e;
  const parts = [
    box(34, 9, 26, 0, 4.5, 0, base),
    box(26, 62, 18, 0, 40, 0, glass),
    // Stepped sail-blade steel crown
    box(20, 14, 15, -3, 76, 0, accent),
    box(12, 8, 13, -7, 85, 0, steel),
    // Brushed steel exoskeleton mullions
    ...[-12.5, -6, 0, 6, 12.5].map((x) => box(0.9, 64, 18.8, x, 40, 0, steel)),
    ...[22, 38, 54, 70].map((y) => box(27.2, 1.1, 19.0, 0, y, 0, steel)),
    cyl(0.22, 0.45, 9, 6, -7, 93.5, 0, steel),
    box(1.0, 1.0, 1.0, -7, 98.2, 0, beacon)
  ];
  return finalize(parts, kitMat);
}

/** 4. Union Bank Stallion Plaza (124m): Marina modernist ribbed skyscraper + rooftop helipad. */
export function buildUnionBankMesh(kitMat) {
  const bronze = 0x5c4c3d, glass = 0x2b3c4a, stone = 0xd6cfc2, helipad = 0x3c434a, ring = 0xf2c14e, beacon = 0xe83b2e;
  const parts = [
    box(36, 10, 30, 0, 5, 0, stone),
    box(24, 106, 22, 0, 63, 0, glass),
    // Vertical modernist bronze ribs
    ...[-10, -5, 0, 5, 10].map((x) => box(1.5, 108, 23.2, x, 63, 0, bronze)),
    // Top mechanical penthouse + helipad deck
    box(25, 6, 23, 0, 119, 0, stone),
    cyl(9.2, 9.6, 1.2, 16, 0, 122.8, 0, helipad),
    cyl(7.0, 7.0, 0.25, 16, 0, 123.5, 0, ring),
    cyl(0.24, 0.5, 10, 6, 8, 127, 8, stone),
    box(1.1, 1.1, 1.1, 8, 132.2, 8, beacon)
  ];
  return finalize(parts, kitMat);
}

/** 5. Eko Tower II (112m): sleek VI glass curtain-wall skyscraper with horizontal louvers. */
export function buildEkoTower2Mesh(kitMat) {
  const glass = 0x2e6485, trim = 0xdbe3e8, core = 0x2b343e, beacon = 0xe83b2e;
  const parts = [
    box(32, 10, 26, 0, 5, 0, core),
    box(24, 96, 19, 0, 58, 0, glass),
    // Architectural sun-louver floor bands
    ...[20, 34, 48, 62, 76, 90, 104].map((y) => box(25.4, 1.2, 20.4, 0, y, 0, trim)),
    box(18, 7, 14, 0, 109.5, 0, trim),
    cyl(0.22, 0.45, 9, 6, 0, 117.5, 0, trim),
    box(1.0, 1.0, 1.0, 0, 122.2, 0, beacon)
  ];
  return finalize(parts, kitMat);
}

/** 6. Heritage Place Ikoyi (82m) & 7. Kingsway Tower Ikoyi (74m): contemporary Ikoyi glass landmarks. */
export function buildIkoyiGlassTowerMesh(kitMat, isKingsway = false) {
  const glass = isKingsway ? 0x355e78 : 0x2c6872;
  const trim = isKingsway ? 0xd9d2c5 : 0xd5e3dc;
  const green = 0x3b7a4a;
  const beacon = 0xe83b2e;
  const h = isKingsway ? 66 : 74;
  const parts = [
    box(32, 8, 24, 0, 4, 0, trim),
    box(30, 1.2, 22, 0, 8.6, 0, green),
    box(22, h, 18, 0, 8 + h * 0.5, 0, glass),
    // Cantilevered upper glass offset volume
    box(24, 16, 19, isKingsway ? 3.2 : -2.5, 8 + h * 0.62, 0, trim),
    box(23, 14.2, 18.2, isKingsway ? 3.2 : -2.5, 8 + h * 0.62, 0, glass),
    ...[24, 42, 60].map((y) => box(23.2, 1.0, 19.2, 0, y, 0, trim)),
    cyl(0.2, 0.4, 8, 6, 0, 8 + h + 4, 0, trim),
    box(1.0, 1.0, 1.0, 0, 8 + h + 8.2, 0, beacon)
  ];
  return finalize(parts, kitMat);
}
