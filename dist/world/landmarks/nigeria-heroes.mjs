import { OLUMO, OLUMO_CLIMB, OLUMO_STAIR_WIDTH, sampleOlumoClimb } from '../abeokuta-route.mjs';
// Authored 3D Nigerian Hero Landmarks anchored to real WGS84 GPS coordinates.
//
// Modeled directly from Nigeria_Game_References.zip:
//   1. Abuja National Mosque (9.0609°N, 7.4898°E) — golden dome, 4 towering minarets, terraced plaza
//   2. Lekki–Ikoyi Link Bridge (6.4478°N, 3.4492°E) — 82 m white A-frame pylon & 24 fan stay cables
//   3. National Theatre Lagos (6.4766°N, 3.3688°E) — iconic fluted concrete military-cap rotunda
//   4. Kano Emir's Palace Gate (11.9964°N, 8.5167°E) — monumental Hausa earthen arch & zankwaye pinnacles
//
// Reuses existing cached toon/rim materials (0 new materials above budget) and merges static parts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { latLngToLocal, haversineMeters } from '../geo.mjs';
import { PALETTE, createToonRimMaterial } from '../../core/renderer.mjs';

const HERO_LOAD_RADIUS_M = 4500;

function stripUvAndPaint(geo, hex) {
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const g = geo.index ? geo.toNonIndexed() : geo;
  const col = new THREE.Color(hex);
  const count = g.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 3) {
    arr[i] = col.r;
    arr[i + 1] = col.g;
    arr[i + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** 1. Abuja National Mosque (9.0609N, 7.4898E) — photo-matched Dec 2026 from
 *  ref-photos/abuja-mosque.jpg: tan battered walls, giant gilt dome + crescent,
 *  crenellated parapet, 4 pencil minarets, stepped gatehouse, ochre compound wall. */
function buildAbujaMosque(mat) {
const parts = [];
const WALL = 0xc9a06a;
const TRIM = 0xe6d3a8;
const GOLD = PALETTE.goldAccent;
const GREEN = 0x2f7a6a;
const DARK = 0x5a4632;
const OCHRE = 0xd88f2e;

// Ochre compound wall — 4 runs
const wallN = new THREE.BoxGeometry(124, 3.4, 1.6); wallN.translate(0, 1.7, 60);
parts.push(stripUvAndPaint(wallN, OCHRE));
const wallS = new THREE.BoxGeometry(124, 3.4, 1.6); wallS.translate(0, 1.7, -60);
parts.push(stripUvAndPaint(wallS, OCHRE));
const wallE = new THREE.BoxGeometry(1.6, 3.4, 124); wallE.translate(60, 1.7, 0);
parts.push(stripUvAndPaint(wallE, OCHRE));
const wallW = new THREE.BoxGeometry(1.6, 3.4, 124); wallW.translate(-60, 1.7, 0);
parts.push(stripUvAndPaint(wallW, OCHRE));
// Gate pillars along the walls
for (const [px, pz] of [[-60, 60], [60, 60], [-60, -60], [60, -60], [-20, 60], [20, 60], [-20, -60], [20, -60]]) {
const pillar = new THREE.BoxGeometry(2.4, 4.8, 2.4); pillar.translate(px, 2.4, pz);
parts.push(stripUvAndPaint(pillar, TRIM));
}

// Raised courtyard plaza
const plaza = new THREE.BoxGeometry(112, 3.0, 112);
plaza.translate(0, 1.5, 0);
parts.push(stripUvAndPaint(plaza, TRIM));

// Main prayer hall — sun-baked tan volume
const hall = new THREE.BoxGeometry(54, 18, 54);
hall.translate(0, 12, 0);
parts.push(stripUvAndPaint(hall, WALL));

// Tall recessed window strips on all 4 faces (photo grooves)
for (let i = -3; i <= 3; i++) {
const f = new THREE.BoxGeometry(1.0, 13, 0.5); f.translate(i * 6.6, 12, 27.2);
parts.push(stripUvAndPaint(f, DARK));
const b = new THREE.BoxGeometry(1.0, 13, 0.5); b.translate(i * 6.6, 12, -27.2);
parts.push(stripUvAndPaint(b, DARK));
const l = new THREE.BoxGeometry(0.5, 13, 1.0); l.translate(27.2, 12, i * 6.6);
parts.push(stripUvAndPaint(l, DARK));
const r = new THREE.BoxGeometry(0.5, 13, 1.0); r.translate(-27.2, 12, i * 6.6);
parts.push(stripUvAndPaint(r, DARK));
}

// Crenellated stepped parapet along the roof edge
for (let i = -7; i <= 7; i++) {
const n = new THREE.BoxGeometry(1.8, 1.6, 0.8); n.translate(i * 3.5, 21.8, 27);
parts.push(stripUvAndPaint(n, TRIM));
const st = new THREE.BoxGeometry(1.8, 1.6, 0.8); st.translate(i * 3.5, 21.8, -27);
parts.push(stripUvAndPaint(st, TRIM));
const e = new THREE.BoxGeometry(0.8, 1.6, 1.8); e.translate(27, 21.8, i * 3.5);
parts.push(stripUvAndPaint(e, TRIM));
const w = new THREE.BoxGeometry(0.8, 1.6, 1.8); w.translate(-27, 21.8, i * 3.5);
parts.push(stripUvAndPaint(w, TRIM));
}

// Emerald-framed front portal + pale lintel
const portal = new THREE.BoxGeometry(15, 16, 3.5);
portal.translate(0, 11, 27.6);
parts.push(stripUvAndPaint(portal, GREEN));
const lintel = new THREE.BoxGeometry(17, 2.0, 3.7);
lintel.translate(0, 19.6, 27.6);
parts.push(stripUvAndPaint(lintel, TRIM));

// Ribbed drum with arched windows under the great dome
const drum = new THREE.CylinderGeometry(22, 22.8, 6, 24);
drum.translate(0, 24, 0);
parts.push(stripUvAndPaint(drum, WALL));
for (let i = 0; i < 12; i++) {
const a = (i / 12) * Math.PI * 2;
const win = new THREE.BoxGeometry(1.4, 3.0, 0.4);
win.rotateY(-a);
win.translate(Math.cos(a) * 22.6, 24, Math.sin(a) * 22.6);
parts.push(stripUvAndPaint(win, DARK));
}

// The giant gilt dome + crescent finial
const dome = new THREE.SphereGeometry(23, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54);
dome.scale(1, 0.95, 1);
dome.translate(0, 27, 0);
parts.push(stripUvAndPaint(dome, GOLD));
const pole = new THREE.CylinderGeometry(0.3, 0.3, 7, 6);
pole.translate(0, 52, 0);
parts.push(stripUvAndPaint(pole, TRIM));
const crescent = new THREE.TorusGeometry(1.7, 0.32, 6, 14, Math.PI * 1.45);
crescent.rotateZ(Math.PI * 0.78);
crescent.translate(0, 55.8, 0);
parts.push(stripUvAndPaint(crescent, GOLD));

// 4 small gilt corner domes on drums
for (const [cx, cz] of [[-19, -19], [19, -19], [-19, 19], [19, 19]]) {
const ddr = new THREE.CylinderGeometry(4.8, 4.8, 2.2, 12);
ddr.translate(cx, 22, cz);
parts.push(stripUvAndPaint(ddr, TRIM));
const mini = new THREE.SphereGeometry(4.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
mini.translate(cx, 23, cz);
parts.push(stripUvAndPaint(mini, GOLD));
}

// 4 pencil minarets — pale shafts, ring balcony, sharp cone caps
for (const [mx, mz] of [[-31, -31], [31, -31], [-31, 31], [31, 31]]) {
const shaft = new THREE.CylinderGeometry(1.9, 2.6, 62, 10);
shaft.translate(mx, 34, mz);
parts.push(stripUvAndPaint(shaft, TRIM));
const balcony = new THREE.CylinderGeometry(3.4, 2.8, 2.2, 10);
balcony.translate(mx, 60, mz);
parts.push(stripUvAndPaint(balcony, WALL));
const upper = new THREE.CylinderGeometry(1.5, 1.7, 10, 10);
upper.translate(mx, 66, mz);
parts.push(stripUvAndPaint(upper, TRIM));
const cap = new THREE.ConeGeometry(2.0, 9, 10);
cap.translate(mx, 75.5, mz);
parts.push(stripUvAndPaint(cap, TRIM));
}

// Stepped-pyramid gatehouse on the approach road
const gate = new THREE.BoxGeometry(18, 9, 8);
gate.translate(0, 4.5, 70);
parts.push(stripUvAndPaint(gate, WALL));
const gs1 = new THREE.BoxGeometry(14, 2, 6.5); gs1.translate(0, 10, 70);
parts.push(stripUvAndPaint(gs1, TRIM));
const gs2 = new THREE.BoxGeometry(10, 2, 5); gs2.translate(0, 12, 70);
parts.push(stripUvAndPaint(gs2, TRIM));
const gs3 = new THREE.BoxGeometry(6, 2, 3.5); gs3.translate(0, 14, 70);
parts.push(stripUvAndPaint(gs3, TRIM));
const arch = new THREE.BoxGeometry(6, 7, 0.6);
arch.translate(0, 4, 74.2);
parts.push(stripUvAndPaint(arch, DARK));

const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true;
mesh.receiveShadow = true;
return mesh;
}

/** 2. Lekki–Ikoyi Link Bridge: 82 m white concrete A-pylon tower & 24 fan stay cables. */
function buildLekkiBridgePylon(mat) {
  const parts = [];
  const WHITE = 0xf2efe8;
  const CABLE = 0xdbe3ea;
  const DECK = 0x4a4642;

  // Elevated bridge deck section spanning the lagoon channel
  const deck = new THREE.BoxGeometry(22, 2.2, 240);
  deck.translate(0, 12.5, 0);
  parts.push(stripUvAndPaint(deck, DECK));

  // Twin concrete river piers under deck
  for (const pz of [-95, -45, 0, 45, 95]) {
    const pier = new THREE.BoxGeometry(16, 15, 4.2);
    pier.translate(0, 5.0, pz);
    parts.push(stripUvAndPaint(pier, WHITE));
  }

  // Iconic central inverted-Y / A-frame pylon rising 82 m above Lagos Lagoon
  const legL = new THREE.BoxGeometry(3.6, 56, 4.4);
  legL.rotateZ(-0.18);
  legL.translate(-6.2, 34, 0);
  parts.push(stripUvAndPaint(legL, WHITE));

  const legR = new THREE.BoxGeometry(3.6, 56, 4.4);
  legR.rotateZ(0.18);
  legR.translate(6.2, 34, 0);
  parts.push(stripUvAndPaint(legR, WHITE));

  const upperTower = new THREE.BoxGeometry(4.4, 28, 4.6);
  upperTower.translate(0, 72, 0);
  parts.push(stripUvAndPaint(upperTower, WHITE));

  const crossBeam = new THREE.BoxGeometry(17, 3.0, 4.2);
  crossBeam.translate(0, 32, 0);
  parts.push(stripUvAndPaint(crossBeam, WHITE));

  // 24 fan stay cables (12 north, 12 south) connecting upper pylon to bridge deck
  for (let i = 0; i < 6; i++) {
    const anchorY = 62 + i * 3.8;
    const deckZ = 22 + i * 16.5;
    for (const dir of [-1, 1]) {
      for (const side of [-1, 1]) {
        const dx = side * 9.5;
        const dy = anchorY - 13.4;
        const dz = dir * deckZ;
        const len = Math.hypot(dx, dy, dz);
        const cable = new THREE.CylinderGeometry(0.18, 0.18, len, 4);
        const q = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(-dx, dy, -dz).normalize()
        );
        cable.applyQuaternion(q);
        cable.translate(dx * 0.5, 13.4 + dy * 0.5, dz * 0.5);
        parts.push(stripUvAndPaint(cable, CABLE));
      }
    }
  }

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 3. National Theatre Lagos (6.4766N, 3.3688E) — photo-matched Dec 2026 from
 *  ref-photos/national-theatre.jpg: fluted drum ribs, rust-red saucer cap,
 *  rooftop flag mast, red-earth forecourt plaza + entry stairs. */
function buildNationalTheatre(mat) {
const parts = [];
const CONCRETE = 0xe4dfd4;
const ACCENT = 0xb8334f;
const PLAZA = 0xcfc6b4;
const SOIL = 0x9a5a3c;
const DARK = 0x4a4642;

// Red-earth forecourt plaza (photo foreground)
const fore = new THREE.CylinderGeometry(95, 95, 1.2, 28);
fore.translate(0, 0.6, 0);
parts.push(stripUvAndPaint(fore, SOIL));

const base = new THREE.CylinderGeometry(52, 56, 4.5, 24);
base.translate(0, 2.2, 0);
parts.push(stripUvAndPaint(base, PLAZA));

// Entry stairs on the approach side
for (let s = 0; s < 3; s++) {
const step = new THREE.BoxGeometry(30 - s * 4, 1.1, 4);
step.translate(0, 1.4 + s * 1.1, 56 - s * 3.2);
parts.push(stripUvAndPaint(step, PLAZA));
}

const body = new THREE.CylinderGeometry(40, 34, 22, 24);
body.translate(0, 15.0, 0);
parts.push(stripUvAndPaint(body, CONCRETE));

// 28 fluted concrete ribs around the drum (photo signature)
for (let i = 0; i < 28; i++) {
const a = (i / 28) * Math.PI * 2;
const rib = new THREE.BoxGeometry(1.1, 19, 0.9);
rib.rotateY(-a);
rib.translate(Math.cos(a) * 37.9, 15, Math.sin(a) * 37.9);
parts.push(stripUvAndPaint(rib, CONCRETE));
}

// Window band peeking between the ribs
for (let i = 0; i < 16; i++) {
const a = ((i + 0.5) / 16) * Math.PI * 2;
const win = new THREE.BoxGeometry(1.6, 2.4, 0.4);
win.rotateY(-a);
win.translate(Math.cos(a) * 37.4, 21.5, Math.sin(a) * 37.4);
parts.push(stripUvAndPaint(win, DARK));
}

// Flared iconic cap crown + rust-red saucer top
const crown = new THREE.CylinderGeometry(46, 38, 9.5, 24);
crown.translate(0, 29.5, 0);
parts.push(stripUvAndPaint(crown, CONCRETE));

const domeTop = new THREE.CylinderGeometry(28, 42, 6.0, 24);
domeTop.translate(0, 36.5, 0);
parts.push(stripUvAndPaint(domeTop, ACCENT));

// Rooftop flag mast + Naija flag (photo shows mast on cap)
const mast = new THREE.CylinderGeometry(0.22, 0.3, 14, 6);
mast.translate(0, 46.5, 0);
parts.push(stripUvAndPaint(mast, DARK));
const flagW = new THREE.BoxGeometry(4.6, 2.6, 0.18);
flagW.translate(2.5, 51.5, 0);
parts.push(stripUvAndPaint(flagW, 0xf4f2ec));
const flagG = new THREE.BoxGeometry(4.6, 0.9, 0.2);
flagG.translate(2.5, 51.5, 0);
parts.push(stripUvAndPaint(flagG, 0x1f7a3a));

const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true;
mesh.receiveShadow = true;
return mesh;
}

/** 4. Kano Emir's Palace Gate (Gidan Rumfa): Hausa adobe arch & zankwaye pinnacles. */
function buildKanoPalaceGate(mat) {
  const parts = [];
  const OCHRE = 0xd9a86c;
  const EARTH = 0xb87f48;
  const GREEN = 0x2f7a6a;

  // Flanking monumental mud-plaster gatehouse towers
  for (const sx of [-12, 12]) {
    const tower = new THREE.BoxGeometry(10, 13, 8);
    tower.translate(sx, 6.5, 0);
    parts.push(stripUvAndPaint(tower, OCHRE));

    // Iconic pointed Hausa zankwaye rooftop pinnacles
    for (const px of [-3.6, 3.6]) {
      const horn = new THREE.ConeGeometry(1.1, 4.2, 5);
      horn.translate(sx + px, 15.0, 2.8);
      parts.push(stripUvAndPaint(horn, OCHRE));
    }
  }

  // Central arched lintel + painted Hausa relief band
  const lintel = new THREE.BoxGeometry(16, 6.5, 7.5);
  lintel.translate(0, 10.2, 0);
  parts.push(stripUvAndPaint(lintel, OCHRE));

  const frieze = new THREE.BoxGeometry(28, 2.2, 8.2);
  frieze.translate(0, 11.4, 0);
  parts.push(stripUvAndPaint(frieze, GREEN));

  const wallL = new THREE.BoxGeometry(26, 7.5, 3.2);
  wallL.translate(-28, 3.7, 0);
  parts.push(stripUvAndPaint(wallL, EARTH));

  const wallR = new THREE.BoxGeometry(26, 7.5, 3.2);
  wallR.translate(28, 3.7, 0);
  parts.push(stripUvAndPaint(wallR, EARTH));

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 5. NECOM House & Marina CBD Tower (Lagos Island): iconic 140 m ribbed white skyscraper + spire. */
function buildNecomMarinaTower(mat) {
  const parts = [];
  const WHITE = 0xf2efe8;
  const GLASS = 0x3b6482;
  const GOLD = PALETTE.goldAccent;

  const podium = new THREE.BoxGeometry(38, 12, 34);
  podium.translate(0, 6, 0);
  parts.push(stripUvAndPaint(podium, 0xe4dfd4));

  const shaft = new THREE.BoxGeometry(22, 118, 22);
  shaft.translate(0, 71, 0);
  parts.push(stripUvAndPaint(shaft, WHITE));

  // Glass window recessed strips on all 4 facades
  const glassX = new THREE.BoxGeometry(22.6, 108, 14);
  glassX.translate(0, 71, 0);
  parts.push(stripUvAndPaint(glassX, GLASS));
  const glassZ = new THREE.BoxGeometry(14, 108, 22.6);
  glassZ.translate(0, 71, 0);
  parts.push(stripUvAndPaint(glassZ, GLASS));

  // Iconic communications beacon crown + mast
  const crown = new THREE.CylinderGeometry(8.5, 10.5, 9, 12);
  crown.translate(0, 134, 0);
  parts.push(stripUvAndPaint(crown, GOLD));

  const spire = new THREE.CylinderGeometry(0.5, 1.2, 26, 6);
  spire.translate(0, 151, 0);
  parts.push(stripUvAndPaint(spire, WHITE));

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 6. Ikoyi Glass Sail Tower: sculptural tapered blue-glass corporate tower (from Modern_Glass_Building_Ikoyi.jpg). */
function buildIkoyiGlassTower(mat) {
  const parts = [];
  const GLASS = 0x457596;
  const SILVER = 0xdbe3ea;
  const WHITE = 0xf4f2ec;

  const lobby = new THREE.BoxGeometry(34, 8, 28);
  lobby.translate(0, 4, 0);
  parts.push(stripUvAndPaint(lobby, WHITE));

  // Tapered sculptural glass sail core
  const sail = new THREE.CylinderGeometry(11, 17, 74, 6);
  sail.scale(1.15, 1, 0.72);
  sail.translate(0, 45, 0);
  parts.push(stripUvAndPaint(sail, GLASS));

  // Angled architectural silver fin cladding
  const fin = new THREE.BoxGeometry(5.5, 68, 22);
  fin.rotateZ(0.14);
  fin.translate(10.5, 42, 0);
  parts.push(stripUvAndPaint(fin, SILVER));

  const crown = new THREE.ConeGeometry(12.5, 14, 6);
  crown.scale(1.15, 1, 0.72);
  crown.translate(0, 89, 0);
  parts.push(stripUvAndPaint(crown, SILVER));

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 7. Cocoa House Ibadan (7.38786N, 3.87926E) — photo-matched Dec 2026 from
 *  ref-photos/cocoa-house.jpg: 25-storey curved cream slab, wraparound strip
 *  windows, corner louvre blades, roof masts, podium shops. */
function buildCocoaHouse(mat) {
const parts = [];
const CREAM = 0xd8cfb8;
const GLASS = 0x5a7688;
const LOUVER = 0x4a423a;
const GREEN = 0x3f7a4e;
const DARK = 0x3a3630;

// Podium shops at the base
const podium = new THREE.BoxGeometry(46, 7, 34);
podium.translate(0, 3.5, 0);
parts.push(stripUvAndPaint(podium, CREAM));
const shops = new THREE.BoxGeometry(46.6, 3.0, 34.6);
shops.translate(0, 2.6, 0);
parts.push(stripUvAndPaint(shops, DARK));

// Curved 25-storey slab (elliptical tower)
const slab = new THREE.CylinderGeometry(16, 17, 80, 20);
slab.scale(1.35, 1, 0.75);
slab.translate(0, 47, 0);
parts.push(stripUvAndPaint(slab, CREAM));

// Wraparound strip-window bands, floor by floor
for (let i = 0; i < 20; i++) {
const band = new THREE.CylinderGeometry(16.4, 16.4, 1.5, 20);
band.scale(1.35, 1, 0.75);
band.translate(0, 14 + i * 3.4, 0);
parts.push(stripUvAndPaint(band, GLASS));
}

// Corner louvre blades (photo vertical fins)
for (const sx of [-1, 1]) {
const fin = new THREE.BoxGeometry(1.4, 76, 1.6);
fin.translate(sx * 20.5, 46, 0);
parts.push(stripUvAndPaint(fin, LOUVER));
}

// Big green promo banner wrapping the curved end
const banner = new THREE.BoxGeometry(11, 42, 0.7);
banner.translate(0, 48, 12.4);
parts.push(stripUvAndPaint(banner, GREEN));

// Roof cap + comms masts + dish
const cap = new THREE.CylinderGeometry(16.4, 16.8, 2.4, 20);
cap.scale(1.35, 1, 0.75);
cap.translate(0, 88, 0);
parts.push(stripUvAndPaint(cap, CREAM));
for (const mx of [-6, 5]) {
const mast = new THREE.CylinderGeometry(0.3, 0.45, 11, 6);
mast.translate(mx, 94, 0);
parts.push(stripUvAndPaint(mast, DARK));
}
const dish = new THREE.SphereGeometry(2.2, 10, 6);
dish.scale(1, 0.45, 1);
dish.translate(11, 90.5, -3);
parts.push(stripUvAndPaint(dish, 0xf4f2ec));

const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true;
mesh.receiveShadow = true;
return mesh;
}

/** 8. Olumo Rock Abeokuta (7.1672N, 3.3426E) — photo-matched Dec 2026 from
 *  ref-photos/olumo.jpg: granite dome with green patches, tourist stair ramp,
 *  ticket pavilion, forecourt plaza. */

/** C0. UNILAG Akoka main gate (6.5158N, 3.3892E) - photo-matched from the Wikimedia Commons front-gate photo: twin beige pylons, green sign band, barrier arms, Senate tower, Jaja Hall slab, lecture theatre. */

function buildUnilagGate(mat) {
const parts = [];
const WALL = 0xe8dcc0;
const TRIM = 0xf4efe4;
const GREEN = 0x0e7c47;
const GOLD = 0xc79b2e;
const GLASS = 0x3d6b8a;
const ROOF = 0x9c4f33;
const DARK = 0x3a3f45;
const court = new THREE.BoxGeometry(120, 1.0, 60); court.translate(0, 0.5, 30);
parts.push(stripUvAndPaint(court, TRIM));
const lawnL = new THREE.BoxGeometry(34, 1.1, 26); lawnL.translate(-38, 0.55, 8);
parts.push(stripUvAndPaint(lawnL, GREEN));
const lawnR = new THREE.BoxGeometry(34, 1.1, 26); lawnR.translate(38, 0.55, 8);
parts.push(stripUvAndPaint(lawnR, GREEN));
for (const px of [-9, 9]) {
const py = new THREE.BoxGeometry(3.2, 11, 3.2); py.translate(px, 5.5, 30);
parts.push(stripUvAndPaint(py, WALL));
const cap = new THREE.BoxGeometry(3.8, 0.8, 3.8); cap.translate(px, 11.4, 30);
parts.push(stripUvAndPaint(cap, TRIM));
}
const band = new THREE.BoxGeometry(21.5, 2.6, 3.6); band.translate(0, 9.6, 30);
parts.push(stripUvAndPaint(band, GREEN));
const bandTrim = new THREE.BoxGeometry(21.8, 0.5, 3.8); bandTrim.translate(0, 11.0, 30);
parts.push(stripUvAndPaint(bandTrim, GOLD));
for (const px of [-13.5, 13.5]) {
const hut = new THREE.BoxGeometry(4, 3.4, 4); hut.translate(px, 1.7, 30);
parts.push(stripUvAndPaint(hut, WALL));
const hutRoof = new THREE.BoxGeometry(4.6, 0.5, 4.6); hutRoof.translate(px, 3.6, 30);
parts.push(stripUvAndPaint(hutRoof, ROOF));
const arm = new THREE.BoxGeometry(7.5, 0.25, 0.25); arm.translate(px * 0.55, 1.6, 30);
parts.push(stripUvAndPaint(arm, DARK));
}
const senate = new THREE.BoxGeometry(26, 30, 14); senate.translate(0, 15, -18);
parts.push(stripUvAndPaint(senate, WALL));
for (let f = 0; f < 6; f++) {
const strip = new THREE.BoxGeometry(26.4, 1.4, 14.4); strip.translate(0, 5 + f * 4.4, -18);
parts.push(stripUvAndPaint(strip, GLASS));
}
const senRoof = new THREE.BoxGeometry(27, 1.2, 15); senRoof.translate(0, 30.6, -18);
parts.push(stripUvAndPaint(senRoof, TRIM));
const jaja = new THREE.BoxGeometry(52, 12, 10); jaja.translate(-42, 6, -24);
parts.push(stripUvAndPaint(jaja, TRIM));
const jajaRoof = new THREE.BoxGeometry(53, 1.0, 11); jajaRoof.translate(-42, 12.5, -24);
parts.push(stripUvAndPaint(jajaRoof, ROOF));
for (let w = 0; w < 10; w++) {
const win = new THREE.BoxGeometry(1.6, 2.2, 0.4); win.translate(-64 + w * 5, 6.5, -18.8);
parts.push(stripUvAndPaint(win, GLASS));
}
const drum = new THREE.CylinderGeometry(11, 12, 8, 20); drum.translate(34, 4, -16);
parts.push(stripUvAndPaint(drum, WALL));
const cap2 = new THREE.SphereGeometry(12, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
cap2.translate(34, 7.5, -16);
parts.push(stripUvAndPaint(cap2, ROOF));
const pole = new THREE.CylinderGeometry(0.2, 0.2, 14, 6); pole.translate(0, 7, 12);
parts.push(stripUvAndPaint(pole, DARK));
const flag = new THREE.BoxGeometry(3.4, 2.0, 0.15); flag.translate(1.9, 12.6, 12);
parts.push(stripUvAndPaint(flag, GREEN));
for (let t = 0; t < 8; t++) {
const tx = -52 + t * 15;
const trunk = new THREE.CylinderGeometry(0.5, 0.7, 7, 6); trunk.translate(tx, 3.5, 2);
parts.push(stripUvAndPaint(trunk, DARK));
const crown = new THREE.SphereGeometry(2.6, 8, 6); crown.scale(1, 0.75, 1); crown.translate(tx, 7.6, 2);
parts.push(stripUvAndPaint(crown, GREEN));
}
const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true; mesh.receiveShadow = true;
return mesh;
}
function buildOlumoRock(mat) {
  const parts = [];
  const concrete = 0xd0c2ac;
  const red = 0x9d3b32;
  const rock = 0x777478;
  const add = (geometry, color) => parts.push(stripUvAndPaint(geometry, color));
  const box = (w, h, d, x, y, z, color) => add(
    new THREE.BoxGeometry(w, h, d).translate(x, y, z), color
  );

  for (const [x, y, z, rx, ry, rz, color] of [
    [0, 1, 0, 46, 24, 35, rock], [24, 2, -20, 28, 19, 22, 0x625e63],
    [-19, 2, 20, 22, 13, 18, 0x918986], [25, 0, 20, 19, 11, 14, 0x847d78]
  ]) {
    const face = new THREE.SphereGeometry(1, 18, 12).scale(rx, ry, rz).translate(x, y, z);
    add(face, color);
  }
  for (const [x, z, h] of [[-55, 27, 13], [-55, -6, 23]]) {
    box(5.5, h, 6, x, h / 2, z, concrete);
    box(2.5, h - 2, 0.14, x, h / 2, z + 3.08, 0x304552);
    box(6.2, 0.65, 6.7, x, h, z, red);
  }
  box(4.2, 0.45, 27, -55, 9.8, 10.5, concrete);
  box(4.8, 0.3, 28, -55, 12.7, 10.5, red);
  box(11, 0.45, 10, -52, 0.05, 47, concrete);
  const entrance = new THREE.TorusGeometry(4.5, 0.32, 5, 18, Math.PI)
    .rotateY(Math.PI / 2).translate(-110, 3, 63);
  add(entrance, concrete);
  for (const z of [58.5, 67.5]) {
    box(0.65, 3.2, 0.65, -110, 1.6, z, concrete);
    for (let i = 0; i < 12; i++) {
      box(0.1, 2.1, 0.1, -109 + i * 1.05, 1.05, z, 0x343237);
    }
  }
  box(9, 3.2, 5, -61, 1.6, 51, concrete);
  box(10, 0.7, 6, -61, 3.45, 51, red);

  for (let i = 1; i < OLUMO_CLIMB.length; i++) {
    const [ax, ay, az] = OLUMO_CLIMB[i - 1];
    const [bx, by, bz] = OLUMO_CLIMB[i];
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    const rise = by - ay;
    const count = Math.max(1, Math.ceil(rise / 0.19));
    const yaw = Math.atan2(dx, dz);
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      add(new THREE.BoxGeometry(OLUMO_STAIR_WIDTH, 0.42, (length + 0.08) / count)
        .rotateY(yaw).translate(ax + dx * t, ay + rise * t - 0.21, az + dz * t), concrete);
    }
    for (const side of [-1, 1]) {
      const ox = side * Math.cos(yaw) * OLUMO_STAIR_WIDTH / 2;
      const oz = -side * Math.sin(yaw) * OLUMO_STAIR_WIDTH / 2;
      add(new THREE.BoxGeometry(0.12, 0.12, Math.hypot(length, rise))
        .rotateX(-Math.atan2(rise, length)).rotateY(yaw)
        .translate((ax + bx) / 2 + ox, (ay + by) / 2 + 1.05, (az + bz) / 2 + oz), red);
      const posts = Math.ceil(length / 3);
      for (let j = 0; j <= posts; j++) {
        const t = j / posts;
        box(0.12, 1.1, 0.12, ax + dx * t + ox, ay + rise * t + 0.55, az + dz * t + oz, red);
      }
    }
  }

  const geometry = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// AI-model paint: free image-to-3D geometry ships with NO texture/material,
// so we bake per-vertex colours from each landmark's reference photo palette.
// Runs after loadKitModel normalises scale; reuses the shared heroMat (0 new materials).
const _pv = { v: null };
function paintAiModel(model, specId, mat) {
  if (_pv.v === null) _pv.v = { col: null };
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const minY = box.min.y;
  const hRange = Math.max(size.y, 0.001);
  const maxR = Math.max(size.x, size.z) * 0.5;
  const cA = new THREE.Color();
  const tmp = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const n = pos.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      tmp.fromBufferAttribute(pos, i);
      o.localToWorld(tmp);
      const yn = (tmp.y - minY) / hRange;
      const r = Math.hypot(tmp.x - (box.min.x + size.x / 2), tmp.z - (box.min.z + size.z / 2)) / Math.max(maxR, 0.001);
      if (specId === 'abuja-mosque') {
        // Sand base, cream walls, gilt dome + gold caps; minarets stay pale.
        if (yn < 0.10) cA.setHex(0xd6bd8d);
        else if (yn > 0.88) cA.setHex(0xd4a017);
        else if (yn > 0.55 && r > 0.35) cA.setHex(0xd4a017);
        else if (yn > 0.55) cA.setHex(0xe8d9b8);
        else cA.setHex(0xc9a06a).lerp(new THREE.Color(0xe8d9b8), yn / 0.55);
      } else if (specId === 'cocoa-house') {
        // Cream slab with glass strip-window bands + green podium banner zone.
        if (yn < 0.07) cA.setHex(0x3f7a4e);
        else {
          const band = Math.floor(yn * 22) % 2;
          cA.setHex(band === 0 ? 0xd8cfb8 : 0x5a7688);
        }
      } else if (specId === 'olumo-rock') {
        // Granite grey, dark crevices, green vegetation patches up high.
        const patch = Math.sin(tmp.x * 0.35) * Math.cos(tmp.z * 0.42) + Math.sin((tmp.x + tmp.z) * 0.18);
        if (yn > 0.30 && patch > 0.55) cA.setHex(0x3f7a3a);
        else if (patch < -0.9) cA.setHex(0x6f7276);
        else cA.setHex(0x8a8d90);
      } else {
        cA.setHex(0xe4dfd4);
      }
      arr[i * 3] = cA.r;
      arr[i * 3 + 1] = cA.g;
      arr[i * 3 + 2] = cA.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    o.material = mat;
    o.castShadow = true;
    o.receiveShadow = true;
  });
}

// AI-model drop-in slot: place {id}.glb in dist/assets/models/kits/ai/ and it
// auto-loads at its GPS (scaled to footprint) INSTEAD of the procedural build.
// Generate from Google Maps / field photos with any image-to-3D tool, export .glb.
export const AI_MODEL_DIR = 'ai';
const aiCache = new Map();
async function tryAiModel(id, gx, gy, gz, w, h, d) {
  if (aiCache.has(id)) return aiCache.get(id);
  try {
    const m = await import('../glb-assets.mjs');
    const model = await m.loadKitModel(AI_MODEL_DIR + '/' + id + '.glb', { targetHeight: h, castShadow: true });
    if (model) {
      model.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) {
          if (typeof mat.roughness === 'number') mat.roughness = Math.max(mat.roughness, 0.68);
          if (typeof mat.metalness === 'number') mat.metalness = Math.min(mat.metalness, 0.22);
          if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 0.72;
        }
      });
      model.position.set(gx, gy, gz);
      aiCache.set(id, model);
      return model;
    }
  } catch {}
  aiCache.set(id, null);
  return null;
}
export const HERO_SPECS = [
{ id: 'abuja-mosque', name: 'Abuja National Mosque', lat: 9.0609, lng: 7.4898, build: buildAbujaMosque, aiH: 80 },
{ id: 'lekki-bridge', name: 'Lekki–Ikoyi Link Bridge', lat: 6.4478, lng: 3.4492, build: buildLekkiBridgePylon, aiH: 90 },
{ id: 'national-theatre', name: 'National Theatre Lagos', lat: 6.4766, lng: 3.3688, build: buildNationalTheatre, aiH: 55 },
{ id: 'necom-marina', name: 'NECOM House · Marina CBD', lat: 6.4531, lng: 3.3895, build: buildNecomMarinaTower, aiH: 165 },
{ id: 'ikoyi-tower', name: 'Ikoyi Glass Sail Tower', lat: 6.4549, lng: 3.4346, build: buildIkoyiGlassTower, aiH: 95 },
{ id: 'kano-palace', name: "Kano Emir's Palace", lat: 11.9964, lng: 8.5167, build: buildKanoPalaceGate, aiH: 18 },
{ id: 'cocoa-house', name: 'Cocoa House · Ibadan', lat: 7.38786, lng: 3.87926, build: buildCocoaHouse, aiH: 105 },
{ id: 'olumo-rock', name: 'Olumo Rock · Abeokuta', ...OLUMO, build: buildOlumoRock },
{ id: 'unilag-gate', name: 'UNILAG Main Gate', lat: 6.5158, lng: 3.3892, build: buildUnilagGate, aiH: 32 },
{ id: 'lasu-gate', name: 'LASU Main Gate', lat: 6.4641, lng: 3.2033, build: buildLasuGate, aiH: 28 },
{ id: 'covenant-gate', name: 'Covenant Canaanland Gate', lat: 6.6718, lng: 3.1580, build: buildCovenantGate, aiH: 30 }
];

export function createNigeriaHeroLandmarks({ scene, elevation }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  // Real PBR material catching the PMREM sky & golden-hour sun reflections on domes, towers & concrete!
  const heroMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.22
  });

  const baseHeight = elevation.height;
  let activeMeshes = [];
  let olumoMesh = null;
  let generation = 0;
  let resyncTimer = 0;

  function clear() {
    for (const m of activeMeshes) {
      m.traverse((o) => { if (o.isMesh && o.geometry && !o.geometry._shared) o.geometry.dispose(); });
      group.remove(m);
    }
    activeMeshes = [];
    olumoMesh = null;
    generation++;
  }

  async function syncForOrigin(origin) {
    clear();
    if (!origin) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const ticket = generation;
    for (const spec of HERO_SPECS) {
      if (haversineMeters(origin.lat, origin.lng, spec.lat, spec.lng) > HERO_LOAD_RADIUS_M) continue;
      const { x, z } = latLngToLocal(spec.lat, spec.lng, origin);
      const y = baseHeight(x, z);
      if (spec.id === 'olumo-rock') {
        olumoMesh = spec.build(heroMat);
        olumoMesh.name = spec.id;
        olumoMesh.position.set(x, y, z);
        group.add(olumoMesh);
        activeMeshes.push(olumoMesh);
        continue;
      }
      void tryAiModel(spec.id, x, y, z, 0, spec.aiH || 30, 0).catch(() => null).then((ai) => {
        if (generation !== ticket) return;
        const mesh = ai ?? spec.build(heroMat);
        if (ai) paintAiModel(ai, spec.id, heroMat);
        mesh.position.set(x, baseHeight(x, z), z);
        group.add(mesh);
        activeMeshes.push(mesh);
      });
    }
  }

  return {
    group,
    syncForOrigin,
    sampleWalkableHeight(x, z, refY) {
      if (!olumoMesh) return -Infinity;
      const p = olumoMesh.position;
      return p.y + sampleOlumoClimb(x - p.x, z - p.z, refY - p.y);
    },
    deactivate() {
      clear();
      group.visible = false;
    },
    update(dt) {
      if (!group.visible || activeMeshes.length === 0) return;
      resyncTimer += dt;
      if (resyncTimer < 0.8) return;
      resyncTimer = 0;
      for (let i = 0; i < activeMeshes.length; i++) {
        const m = activeMeshes[i];
        m.position.y = baseHeight(m.position.x, m.position.z);
      }
    },
    dispose() {
      clear();
      scene.remove(group);
    }
  };
}

/** C1. LASU Ojo main gate (6.4641N, 3.2033E) - blue/white arch gate, faculty slabs with blue bands, auditorium dome. */

function buildLasuGate(mat) {
const parts = [];
const WALL = 0xf0ede4;
const BLUE = 0x1f5fa8;
const GOLD = 0xc79b2e;
const GLASS = 0x3d6b8a;
const ROOF = 0x2f4f6e;
const DARK = 0x3a3f45;
const GREEN = 0x2f8a4e;
const court = new THREE.BoxGeometry(120, 1.0, 56); court.translate(0, 0.5, 28);
parts.push(stripUvAndPaint(court, WALL));
const pitch = new THREE.BoxGeometry(56, 1.1, 34); pitch.translate(0, 0.55, -34);
parts.push(stripUvAndPaint(pitch, GREEN));
for (const px of [-11, 11]) {
const tw = new THREE.BoxGeometry(4.5, 14, 4.5); tw.translate(px, 7, 30);
parts.push(stripUvAndPaint(tw, BLUE));
const tc = new THREE.BoxGeometry(5.1, 0.8, 5.1); tc.translate(px, 14.4, 30);
parts.push(stripUvAndPaint(tc, GOLD));
}
const span = new THREE.BoxGeometry(26.5, 3.0, 4.8); span.translate(0, 12.5, 30);
parts.push(stripUvAndPaint(span, BLUE));
const spanT = new THREE.BoxGeometry(26.8, 0.5, 5.0); spanT.translate(0, 14.2, 30);
parts.push(stripUvAndPaint(spanT, GOLD));
for (let i = 0; i < 3; i++) {
const fx = -34 + i * 34;
const blk = new THREE.BoxGeometry(26, 11, 12); blk.translate(fx, 5.5, -8);
parts.push(stripUvAndPaint(blk, WALL));
const band2 = new THREE.BoxGeometry(26.6, 1.6, 12.6); band2.translate(fx, 8.5, -8);
parts.push(stripUvAndPaint(band2, BLUE));
const rf = new THREE.BoxGeometry(27, 1.0, 13); rf.translate(fx, 11.5, -8);
parts.push(stripUvAndPaint(rf, ROOF));
for (let w = 0; w < 5; w++) {
const win = new THREE.BoxGeometry(2.0, 1.8, 0.4); win.translate(fx - 9 + w * 4.5, 4.5, -1.8);
parts.push(stripUvAndPaint(win, GLASS));
}
}
const drum2 = new THREE.CylinderGeometry(13, 14, 9, 20); drum2.translate(0, 4.5, -32);
parts.push(stripUvAndPaint(drum2, WALL));
const dome2 = new THREE.SphereGeometry(13.5, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
dome2.translate(0, 9, -32);
parts.push(stripUvAndPaint(dome2, BLUE));
const pole2 = new THREE.CylinderGeometry(0.2, 0.2, 14, 6); pole2.translate(-20, 7, 18);
parts.push(stripUvAndPaint(pole2, DARK));
const flag2 = new THREE.BoxGeometry(3.4, 2.0, 0.15); flag2.translate(-18.1, 12.6, 18);
parts.push(stripUvAndPaint(flag2, BLUE));
for (let t = 0; t < 8; t++) {
const tx = -52 + t * 15;
const trunk = new THREE.CylinderGeometry(0.5, 0.7, 7, 6); trunk.translate(tx, 3.5, 44);
parts.push(stripUvAndPaint(trunk, DARK));
const crown = new THREE.SphereGeometry(2.6, 8, 6); crown.scale(1, 0.75, 1); crown.translate(tx, 7.6, 44);
parts.push(stripUvAndPaint(crown, GREEN));
}
const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true; mesh.receiveShadow = true;
return mesh;
}

/** C2. Covenant Canaanland gate (6.6718N, 3.1580E) - stone eagle pillars, glass chapel pyramid, faculty tower. */

function buildCovenantGate(mat) {
const parts = [];
const STONE = 0xd9c9a8;
const TRIM = 0xf2ede2;
const GOLD = 0xc79b2e;
const GLASS = 0x7fb2d9;
const GREEN = 0x2f8a4e;
const DARK = 0x3a3f45;
const court = new THREE.BoxGeometry(130, 1.0, 60); court.translate(0, 0.5, 30);
parts.push(stripUvAndPaint(court, TRIM));
const lawn = new THREE.BoxGeometry(90, 1.1, 20); lawn.translate(0, 0.55, 2);
parts.push(stripUvAndPaint(lawn, GREEN));
for (const px of [-12, 12]) {
const py = new THREE.BoxGeometry(4.5, 13, 4.5); py.translate(px, 6.5, 30);
parts.push(stripUvAndPaint(py, STONE));
const cap3 = new THREE.BoxGeometry(5.1, 0.9, 5.1); cap3.translate(px, 13.4, 30);
parts.push(stripUvAndPaint(cap3, GOLD));
const eagle = new THREE.SphereGeometry(1.4, 8, 6); eagle.scale(1, 1.4, 1); eagle.translate(px, 15.2, 30);
parts.push(stripUvAndPaint(eagle, GOLD));
}
const span3 = new THREE.BoxGeometry(28.5, 2.6, 4.6); span3.translate(0, 11.5, 30);
parts.push(stripUvAndPaint(span3, STONE));
const spanT3 = new THREE.BoxGeometry(28.8, 0.5, 4.8); spanT3.translate(0, 13.0, 30);
parts.push(stripUvAndPaint(spanT3, GOLD));
const chap = new THREE.ConeGeometry(16, 18, 4); chap.rotateY(Math.PI / 4); chap.translate(0, 9, -22);
parts.push(stripUvAndPaint(chap, GLASS));
const chapBase = new THREE.BoxGeometry(24, 4, 24); chapBase.translate(0, 2, -22);
parts.push(stripUvAndPaint(chapBase, TRIM));
const tower = new THREE.BoxGeometry(20, 26, 12); tower.translate(-38, 13, -20);
parts.push(stripUvAndPaint(tower, TRIM));
for (let r = 0; r < 5; r++) {
const rib = new THREE.BoxGeometry(1.2, 22, 0.5); rib.translate(-45 + r * 3.6, 12, -13.8);
parts.push(stripUvAndPaint(rib, GLASS));
}
const towerRoof = new THREE.BoxGeometry(21, 1.2, 13); towerRoof.translate(-38, 26.6, -20);
parts.push(stripUvAndPaint(towerRoof, STONE));
const hostel = new THREE.BoxGeometry(34, 13, 10); hostel.translate(36, 6.5, -20);
parts.push(stripUvAndPaint(hostel, STONE));
const hostelRoof = new THREE.BoxGeometry(35, 1.0, 11); hostelRoof.translate(36, 13.5, -20);
parts.push(stripUvAndPaint(hostelRoof, GOLD));
for (let w = 0; w < 7; w++) {
const win = new THREE.BoxGeometry(1.8, 2.0, 0.4); win.translate(24 + w * 4, 6.5, -14.8);
parts.push(stripUvAndPaint(win, GLASS));
}
for (let t = 0; t < 8; t++) {
const tx = -56 + t * 16;
const trunk = new THREE.CylinderGeometry(0.5, 0.7, 7, 6); trunk.translate(tx, 3.5, 48);
parts.push(stripUvAndPaint(trunk, DARK));
const crown = new THREE.SphereGeometry(2.6, 8, 6); crown.scale(1, 0.75, 1); crown.translate(tx, 7.6, 48);
parts.push(stripUvAndPaint(crown, GREEN));
}
const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
mesh.castShadow = true; mesh.receiveShadow = true;
return mesh;
}
