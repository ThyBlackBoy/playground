// Photo-Referenced Lagos Social Gathering Hubs:
//  - Freedom Park Lagos (Broad St, Lagos Island): colonial brick arches, fish pond + timber bridge, open-air amphitheatre, obelisk
//  - Ikeja City Mall (Alausa, Ikeja): contemporary glass atrium, roof skylight spine, Shoprite/Silverbird fascia, parking forecourt
//  - Elegushi Royal Beach (Ikate, Lekki): golden sand strip, rocky breakwater, wooden stilt cabanas, thatch bars & nightlife stage
//
// Each builds 1 merged draw call reusing the shared vertex-color kit material (0 new cached materials).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LAGOS_SOCIAL_HUBS = Object.freeze([
  { id: 'hub-freedom-park', city: 'lagos', name: 'Freedom Park · Lagos Island', district: 'Broad Street · Island', category: 'Social Hub', lat: 6.4488, lng: 3.3965, style: 'freedom-park', reply: 'Welcome to Freedom Park Lagos! Live Afrobeats at the Amphitheatre — Press Shift+O to host an Owambe!' },
  { id: 'hub-ikeja-city-mall', city: 'lagos', name: 'Ikeja City Mall (ICM)', district: 'Alausa · Ikeja', category: 'Social Hub', lat: 6.6143, lng: 3.3581, style: 'icm-mall', reply: 'Ikeja City Mall (ICM) — Shoprite, Silverbird Cinemas & mainland hangout capital!' },
  { id: 'hub-elegushi-beach', city: 'lagos', name: 'Elegushi Royal Beach', district: 'Ikate · Lekki', category: 'Social Hub', lat: 6.4228, lng: 3.4905, style: 'elegushi-hub', reply: 'Elegushi Royal Beach! Stilt cabanas, Atlantic surf & Lagos nightlife — Press Shift+O for Beach Owambe!' }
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

/** 1. Freedom Park Lagos: historic brick prison perimeter arches, fish pond + timber bridge, amphitheatre & obelisk. */
export function buildFreedomParkMesh(kitMat) {
  const brick = 0x8f432c, stone = 0xc9beab, wood = 0x6b4423, pond = 0x1c758a, stage = 0x252a30, gold = 0xf2b705, green = 0x2f6b3c;
  const parts = [];
  // Courtyard stone plaza + lush lawn pockets
  parts.push(paintBox(38, 0.35, 32, 0, 0.175, 0, stone));
  parts.push(paintBox(10, 0.4, 24, -13, 0.2, 0, green));
  // Historic Broad Street colonial brick perimeter wall & arch pillars
  parts.push(paintBox(38, 3.6, 0.65, 0, 1.8, -15.6, brick));
  parts.push(paintBox(0.65, 3.6, 32, -18.6, 1.8, 0, brick));
  parts.push(paintBox(0.65, 3.6, 32, 18.6, 1.8, 0, brick));
  for (const gx of [-4.2, 4.2]) parts.push(paintBox(1.4, 5.2, 1.4, gx, 2.6, 15.6, brick));
  parts.push(paintBox(10.2, 1.1, 1.4, 0, 5.4, 15.6, brick));
  parts.push(paintBox(8.6, 0.45, 1.45, 0, 5.4, 15.6, gold));
  // Central koi/tilapia fish pond crossed by low timber walkway bridge
  parts.push(paintBox(12, 0.22, 8.5, 4, 0.38, 4.5, pond));
  parts.push(paintBox(2.6, 0.32, 9.6, 4, 0.62, 4.5, wood));
  // Memorial Obelisk in courtyard center
  parts.push(paintBox(2.6, 1.2, 2.6, -3.5, 0.6, 3.5, stone));
  parts.push(paintBox(1.1, 8.5, 1.1, -3.5, 5.2, 3.5, brick));
  parts.push(paintBox(1.3, 0.8, 1.3, -3.5, 9.6, 3.5, gold));
  // Open-air Amphitheatre live music stage + canopy roof
  parts.push(paintBox(15, 1.4, 7.5, 2, 0.85, -9.5, stage));
  parts.push(paintBox(15.6, 0.6, 8.2, 2, 6.2, -9.5, brick));
  for (const sx of [-5.2, 9.2]) for (const sz of [-12.8, -6.2]) parts.push(paintBox(0.55, 5.2, 0.55, sx, 3.4, sz, gold));
  return finalize(parts, kitMat);
}

/** 2. Ikeja City Mall (ICM): wide contemporary retail complex, glass atrium entrance, skylight spine & parking lot. */
export function buildIcmMallMesh(kitMat) {
  const cladding = 0xe4e8ee, steel = 0x475569, glass = 0x265470, red = 0xd92b2b, gold = 0xf2b705, asphalt = 0x2a2f36;
  const parts = [];
  // Sprawling structured asphalt parking forecourt
  parts.push(paintBox(56, 0.3, 44, 0, 0.15, 6, asphalt));
  // Main 2-storey contemporary corporate retail shell
  parts.push(paintBox(46, 12.5, 24, 0, 6.4, -8, cladding));
  parts.push(paintBox(47, 1.1, 25, 0, 12.8, -8, steel));
  // Continuous central roof skylight daylighting spine
  parts.push(paintBox(38, 1.4, 5.2, 0, 13.6, -8, glass));
  // Prominent glass curtain-wall atrium entrance facing Awolowo Way
  parts.push(paintBox(18, 11.2, 3.5, 0, 5.8, 5.5, glass));
  parts.push(paintBox(20, 1.2, 4.4, 0, 11.6, 5.8, steel));
  for (const ax of [-8.8, -3.0, 3.0, 8.8]) parts.push(paintBox(0.45, 11.2, 0.55, ax, 5.8, 7.2, steel));
  // Anchor tenant corporate signage fascias (Shoprite red + Silverbird gold)
  parts.push(paintBox(11.5, 2.4, 0.5, -14.5, 9.8, 4.2, red));
  parts.push(paintBox(11.5, 2.4, 0.5, 14.5, 9.8, 4.2, gold));
  // Covered entrance drop-off canopy
  parts.push(paintBox(16, 0.45, 4.2, 0, 4.2, 9.2, cladding));
  return finalize(parts, kitMat);
}

/** 3. Elegushi Royal Beach: golden Atlantic sand strip, rocky breakwater, stilt cabanas, thatch bars & concert stage. */
export function buildElegushiHubMesh(kitMat) {
  const sand = 0xe2c78f, wood = 0x6e4726, thatch = 0xb88b4a, rock = 0x5c6166, neon = 0xf2b705, teal = 0x0e7c47, pink = 0xe11d48;
  const parts = [];
  // Wide golden beach shoreline pad + coastal breakwater boulders
  parts.push(paintBox(52, 0.35, 34, 0, 0.175, 0, sand));
  for (let i = 0; i < 6; i++) {
    parts.push(paintBox(3.4, 1.6 + (i % 2) * 0.7, 2.8, -20 + i * 8, 0.85, 15.5, rock));
  }
  // Row of stilt-supported wooden beachfront cabanas & thatch-roofed bars
  for (let i = 0; i < 4; i++) {
    const cx = -18 + i * 12;
    parts.push(paintBox(7.2, 0.35, 5.8, cx, 1.4, -7.5, wood));
    for (const px of [-3.2, 3.2]) for (const pz of [-2.4, 2.4]) parts.push(paintBox(0.32, 4.2, 0.32, cx + px, 2.1, -7.5 + pz, wood));
    parts.push(paintBox(8.0, 1.1, 6.6, cx, 4.5, -7.5, thatch));
    parts.push(paintBox(6.8, 0.45, 0.35, cx, 3.85, -4.4, i % 2 === 0 ? neon : pink));
  }
  // Open-air Atlantic Nightlife / Owambe Beach Stage
  parts.push(paintBox(14, 1.2, 7.2, 0, 0.75, 4.5, wood));
  parts.push(paintBox(14.6, 0.65, 7.6, 0, 5.6, 4.5, teal));
  parts.push(paintBox(14.8, 0.25, 7.8, 0, 5.15, 4.5, neon));
  for (const sx of [-6.6, 6.6]) parts.push(paintBox(0.45, 5.0, 0.45, sx, 3.1, 1.2, wood));
  return finalize(parts, kitMat);
}
