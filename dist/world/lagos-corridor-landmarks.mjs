// Iconic Lagos Corridor Landmarks (real WGS84 GPS coordinates):
//  1. Lagos Blue Line Rail Viaduct + Animated Commuter Train over Lagos Lagoon (Marina)
//  2. Apapa / Tin Can Island Container Port (berthed ship, blue gantry cranes, container stacks)
//  3. Ikorodu Road / Mile 12 – Ketu BRT Terminal & Pedestrian Bridge
//  4. Herbert Macaulay / Palmgrove – Yaba Corridor Checkpoint (striped curbs, awnings, STOP cones)
//  5. Iddo Motor Park & Mainland Terminal
//
// Each merges static parts into 1 single draw call reusing the shared kit material (0 new cached materials).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LAGOS_CORRIDOR_VENUES = Object.freeze([
  { id: 'cor-blue-line', city: 'lagos', name: 'Lagos Blue Line Rail Viaduct · Marina', district: 'Marina Waterfront · Lagoon', category: 'Transit', lat: 6.4535, lng: 3.3838, style: 'blue-line-viaduct', reply: 'LAMATA Blue Line Rail! Elevated electric commuter train gliding over Lagos Lagoon from Marina to Mile 2!' },
  { id: 'cor-apapa-port', city: 'lagos', name: 'Apapa Container Port · Lagos Harbour', district: 'Apapa · Tin Can Wharf', category: 'Waterfront', lat: 6.4405, lng: 3.3685, style: 'apapa-port', reply: 'Apapa Quay & Lagos Container Terminal — West Africa’s busiest maritime gateway!' },
  { id: 'cor-ketu-brt', city: 'lagos', name: 'Ketu / Mile 12 · Ikorodu Rd BRT Hub', district: 'Ikorodu Road · Mainland', category: 'Transit', lat: 6.6018, lng: 3.3878, style: 'ketu-brt', reply: 'Ketu / Mile 12 Bus Stop! "Oshodi! Ojota! CMS! Enter with your change o!"' },
  { id: 'cor-yaba-corridor', city: 'lagos', name: 'Palmgrove / Yaba · Herbert Macaulay', district: 'Yaba · Mainland', category: 'Street', lat: 6.5355, lng: 3.3685, style: 'yaba-corridor', reply: 'Herbert Macaulay Way & Palmgrove — classic Lagos Mainland commercial corridor & checkpoint!' },
  { id: 'cor-iddo-park', city: 'lagos', name: 'Iddo Motor Park & Terminal', district: 'Iddo · Carter Bridge', category: 'Transit', lat: 6.4718, lng: 3.3822, style: 'iddo-park', reply: 'Iddo Motor Park! Open till 5 PM — buses loading for Island, Abeokuta & Ibadan!' }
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

function finalize(parts, kitMat) {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, kitMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 1. Lagos Blue Line Rail Viaduct (360m over Lagos Lagoon on T-piers) + animated white-and-blue train. */
export function buildBlueLineViaductGroup(kitMat) {
  const group = new THREE.Group();
  const concrete = 0xd2cec6, pierDark = 0x8e8b84, rail = 0x38424d, blue = 0x1565c0, white = 0xf4f7fa, glass = 0x1e3548, yellow = 0xf2b705;
  const parts = [];
  const spanLen = 360;
  // Elevated concrete deck & twin side parapets
  parts.push(box(11.5, 1.8, spanLen, 0, 12.2, 0, concrete));
  parts.push(box(0.7, 1.4, spanLen, -5.4, 13.7, 0, concrete));
  parts.push(box(0.7, 1.4, spanLen, 5.4, 13.7, 0, concrete));
  // Blue LAMATA accent stripe along viaduct outer fascia
  parts.push(box(0.18, 0.55, spanLen, -5.82, 12.4, 0, blue));
  parts.push(box(0.18, 0.55, spanLen, 5.82, 12.4, 0, blue));
  // Twin steel rail tracks
  for (const rx of [-2.4, -0.8, 0.8, 2.4]) parts.push(box(0.18, 0.22, spanLen, rx, 13.2, 0, rail));
  // Iconic T-shaped concrete piers planted into the lagoon
  for (let z = -160; z <= 160; z += 32) {
    parts.push(box(2.4, 14.5, 2.6, 0, 4.2, z, pierDark));
    parts.push(box(10.8, 1.8, 2.8, 0, 10.6, z, concrete));
    parts.push(box(4.2, 2.0, 4.2, 0, -2.5, z, pierDark));
  }
  // Marina Station elevated glass canopy at z = 0
  parts.push(box(15.5, 0.8, 44, 0, 19.6, 0, blue));
  parts.push(box(14.8, 0.4, 42, 0, 19.1, 0, white));
  for (const sz of [-18, -6, 6, 18]) {
    parts.push(box(0.6, 6.2, 0.6, -6.4, 16.2, sz, white));
    parts.push(box(0.6, 6.2, 0.6, 6.4, 16.2, sz, white));
  }
  group.add(finalize(parts, kitMat));

  // Animated 4-car sleek white-and-blue Lagos Blue Line commuter train
  const trainParts = [];
  for (let c = 0; c < 4; c++) {
    const cz = (c - 1.5) * 14.8;
    trainParts.push(box(3.1, 3.2, 13.8, 0, 1.9, cz, white));
    trainParts.push(box(3.2, 0.72, 13.9, 0, 1.0, cz, blue));
    trainParts.push(box(3.22, 0.95, 11.8, 0, 2.35, cz, glass));
    trainParts.push(box(3.12, 0.25, 13.6, 0, 3.6, cz, blue));
  }
  // Nose warning stripes at front & rear cabs
  trainParts.push(box(2.8, 0.5, 0.3, 0, 1.2, 29.3, yellow));
  trainParts.push(box(2.8, 0.5, 0.3, 0, 1.2, -29.3, yellow));
  const trainMesh = finalize(trainParts, kitMat);
  trainMesh.position.set(1.6, 13.2, 0);
  trainMesh.userData.isBlueLineTrain = true;
  group.add(trainMesh);
  return group;
}

/** 2. Apapa / Tin Can Island Container Port: wharf, berthed cargo vessel, blue gantry cranes & container stacks. */
export function buildApapaPortMesh(kitMat) {
  const wharf = 0x7f848a, craneBlue = 0x1976d2, hull = 0x8b2620, deck = 0x2f3840, white = 0xf2f4f7;
  const cColors = [0xc62828, 0x1565c0, 0x2e7d32, 0xef6c00, 0xf9a825, 0x455a64];
  const parts = [
    // Concrete quay apron
    box(92, 4.5, 42, 0, 1.2, 0, wharf),
    // Berthed cargo container vessel along waterfront edge
    box(68, 7.5, 16, -6, 3.2, 29, hull),
    box(64, 2.0, 15.2, -6, 7.8, 29, deck),
    box(11, 14, 13, 20, 14.5, 29, white),
    box(11.4, 2.2, 13.4, 20, 18.8, 29, 0x1d3448)
  ];
  // Stacked containers on ship deck
  for (let i = 0; i < 12; i++) {
    const col = cColors[i % cColors.length];
    const x = -30 + (i % 4) * 11;
    const y = 10.2 + Math.floor(i / 4) * 2.8;
    parts.push(box(9.6, 2.6, 5.2, x, y, 26.2, col));
    parts.push(box(9.6, 2.6, 5.2, x, y, 31.8, cColors[(i + 2) % cColors.length]));
  }
  // 3 towering blue ship-to-shore gantry cranes
  for (const cx of [-26, 0, 26]) {
    parts.push(box(1.6, 34, 1.6, cx - 5, 20, 12, craneBlue));
    parts.push(box(1.6, 34, 1.6, cx + 5, 20, 12, craneBlue));
    parts.push(box(1.6, 34, 1.6, cx - 5, 20, 2, craneBlue));
    parts.push(box(1.6, 34, 1.6, cx + 5, 20, 2, craneBlue));
    parts.push(box(12, 2.0, 12, cx, 36.5, 7, craneBlue));
    // Horizontal crane boom reaching over ship
    parts.push(box(3.4, 2.2, 46, cx, 31.5, 16, craneBlue));
    parts.push(box(1.0, 10, 1.0, cx, 42, 7, white));
  }
  // Container yard stacks on quay
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const col = cColors[(r * 5 + c) % cColors.length];
      parts.push(box(11, 2.7, 3.2, -32 + c * 12.5, 4.8 + (r % 2) * 2.7, -10 - r * 5.2, col));
    }
  }
  return finalize(parts, kitMat);
}

/** 3. Ketu / Mile 12 Ikorodu Rd BRT Terminal & Pedestrian Footbridge. */
export function buildKetuBrtMesh(kitMat) {
  const concrete = 0xcac6be, brtBlue = 0x1565c0, white = 0xf4f6f8, yellow = 0xf2b705, black = 0x1c2026;
  const parts = [
    // Raised BRT boarding platform with black-and-yellow striped curb
    box(38, 1.0, 8.5, 0, 0.5, 0, concrete),
    box(38, 0.35, 0.35, 0, 0.9, 4.35, yellow),
    box(38, 0.35, 0.35, 0, 0.9, -4.35, yellow),
    // Iconic blue Lagos BRT roof canopy
    box(36, 0.7, 9.2, 0, 5.4, 0, brtBlue),
    box(36.2, 0.28, 9.4, 0, 5.0, 0, white),
    ...[-14, -5, 5, 14].map((x) => box(0.5, 4.8, 0.5, x, 2.9, 0, white)),
    // Overhead Lagos concrete pedestrian footbridge across Ikorodu Road
    box(4.2, 1.2, 34, 0, 7.6, 0, concrete),
    box(0.4, 1.1, 34, -2.0, 8.6, 0, brtBlue),
    box(0.4, 1.1, 34, 2.0, 8.6, 0, brtBlue),
    box(2.4, 7.6, 2.4, 0, 3.8, -16, black),
    box(2.4, 7.6, 2.4, 0, 3.8, 16, black)
  ];
  return finalize(parts, kitMat);
}

/** 4. Herbert Macaulay / Palmgrove – Yaba Corridor Checkpoint & Striped Awning Shops. */
export function buildYabaCorridorMesh(kitMat) {
  const plaster = 0xe3d5b8, green = 0x1b7a3d, blue = 0x1a5ca3, white = 0xf5f5f5, red = 0xd62828, orange = 0xf77f00, yellow = 0xf2b705, black = 0x1a1e24;
  const parts = [
    // Two-storey Mainland commercial frontage
    box(28, 8.2, 10, 0, 4.1, -9, plaster),
    box(28.6, 0.6, 10.6, 0, 8.4, -9, white),
    // Green-and-white + blue-and-white striped commercial awnings
    box(12, 0.45, 3.2, -7, 3.4, -2.6, green),
    box(12, 0.45, 3.2, 7, 3.4, -2.6, blue),
    ...[-11, -7, -3, 3, 7, 11].map((x) => box(1.2, 0.5, 3.25, x, 3.42, -2.6, white)),
    // Black-and-yellow striped Lagos street curb
    ...[-12, -8, -4, 0, 4, 8, 12].map((x, idx) => box(3.8, 0.35, 0.45, x, 0.18, 1.2, idx % 2 ? yellow : black)),
    // Red STOP checkpoint sign + orange-and-white traffic cones
    box(0.14, 2.6, 0.14, -9, 1.3, 2.6, white),
    box(1.1, 1.1, 0.16, -9, 2.7, 2.6, red),
    ...[-6, -3.5, -1, 1.5, 4].map((x) => box(0.55, 0.95, 0.55, x, 0.48, 3.2, orange)),
    ...[-6, -3.5, -1, 1.5, 4].map((x) => box(0.58, 0.22, 0.58, x, 0.62, 3.2, white))
  ];
  return finalize(parts, kitMat);
}

/** 5. Iddo Motor Park & Mainland Terminal. */
export function buildIddoParkMesh(kitMat) {
  const concrete = 0xc5bfb3, roof = 0x264653, yellow = 0xf2b705, green = 0x1b7a3d, white = 0xf5f5f5;
  const parts = [
    box(44, 0.4, 30, 0, 0.2, 0, concrete),
    // Twin Danfo/Interstate bus loading canopies
    box(36, 0.6, 8, 0, 5.2, -7, roof),
    box(36, 0.6, 8, 0, 5.2, 7, roof),
    ...[-14, 0, 14].map((x) => box(0.6, 5.0, 0.6, x, 2.6, -7, yellow)),
    ...[-14, 0, 14].map((x) => box(0.6, 5.0, 0.6, x, 2.6, 7, yellow)),
    // Iconic Iddo Motor Park entrance arch
    box(1.4, 6.2, 1.4, -7, 3.1, 14.5, green),
    box(1.4, 6.2, 1.4, 7, 3.1, 14.5, green),
    box(16.5, 1.4, 1.5, 0, 6.4, 14.5, green),
    box(14.5, 0.5, 1.55, 0, 6.4, 14.5, white)
  ];
  return finalize(parts, kitMat);
}
