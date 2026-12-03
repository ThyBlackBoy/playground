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

/** 1. Abuja National Mosque: golden central dome + 4 corner domes + 4 tall minarets + terraced plaza. */
function buildAbujaMosque(mat) {
  const parts = [];
  const CREAM = 0xe8d9b8;
  const SAND = 0xd6bd8d;
  const GOLD = PALETTE.goldAccent;
  const EMERALD = 0x2f7a6a;

  // Raised warm sandstone courtyard plaza & entry stairs
  const plaza = new THREE.BoxGeometry(108, 3.2, 108);
  plaza.translate(0, 1.4, 0);
  parts.push(stripUvAndPaint(plaza, SAND));

  // Main prayer hall volume
  const hall = new THREE.BoxGeometry(52, 17, 52);
  hall.translate(0, 11.2, 0);
  parts.push(stripUvAndPaint(hall, CREAM));

  // Decorative emerald-framed front portal arch
  const portal = new THREE.BoxGeometry(14, 15, 3.5);
  portal.translate(0, 10.5, 26.8);
  parts.push(stripUvAndPaint(portal, EMERALD));

  // Iconic central golden dome + ribbed drum + finial spire
  const drum = new THREE.CylinderGeometry(20.5, 21.5, 5.5, 24);
  drum.translate(0, 22.0, 0);
  parts.push(stripUvAndPaint(drum, CREAM));

  const dome = new THREE.SphereGeometry(20.8, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
  dome.scale(1, 0.92, 1);
  dome.translate(0, 24.4, 0);
  parts.push(stripUvAndPaint(dome, GOLD));

  const finial = new THREE.CylinderGeometry(0.35, 0.7, 8.5, 6);
  finial.translate(0, 46.5, 0);
  parts.push(stripUvAndPaint(finial, CREAM));

  // 4 corner golden domes + 4 towering slender minarets (74 m high)
  const corners = [[-22, -22], [22, -22], [-22, 22], [22, 22]];
  for (const [cx, cz] of corners) {
    const miniDome = new THREE.SphereGeometry(4.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    miniDome.translate(cx * 0.85, 20.0, cz * 0.85);
    parts.push(stripUvAndPaint(miniDome, GOLD));

    const mx = cx * 1.42;
    const mz = cz * 1.42;
    const shaft = new THREE.CylinderGeometry(1.75, 2.55, 58, 10);
    shaft.translate(mx, 31.0, mz);
    parts.push(stripUvAndPaint(shaft, CREAM));

    const balcony = new THREE.CylinderGeometry(3.2, 2.7, 2.4, 10);
    balcony.translate(mx, 54.0, mz);
    parts.push(stripUvAndPaint(balcony, SAND));

    const spire = new THREE.ConeGeometry(2.1, 13.5, 10);
    spire.translate(mx, 66.5, mz);
    parts.push(stripUvAndPaint(spire, CREAM));
  }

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

/** 3. National Theatre Lagos: iconic fluted concrete military-cap rotunda. */
function buildNationalTheatre(mat) {
  const parts = [];
  const CONCRETE = 0xe4dfd4;
  const ACCENT = 0xb8334f;
  const PLAZA = 0xcfc6b4;

  const base = new THREE.CylinderGeometry(52, 56, 4.5, 24);
  base.translate(0, 2.2, 0);
  parts.push(stripUvAndPaint(base, PLAZA));

  const body = new THREE.CylinderGeometry(40, 34, 22, 24);
  body.translate(0, 15.0, 0);
  parts.push(stripUvAndPaint(body, CONCRETE));

  // Flared iconic cap crown
  const crown = new THREE.CylinderGeometry(46, 38, 9.5, 24);
  crown.translate(0, 29.5, 0);
  parts.push(stripUvAndPaint(crown, CONCRETE));

  const domeTop = new THREE.CylinderGeometry(28, 42, 6.0, 24);
  domeTop.translate(0, 36.5, 0);
  parts.push(stripUvAndPaint(domeTop, ACCENT));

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
      model.position.set(gx, gy, gz);
      aiCache.set(id, model);
      return model;
    }
  } catch {}
  aiCache.set(id, null);
  return null;
}
const HERO_SPECS = [
  { id: 'abuja-mosque', name: 'Abuja National Mosque', lat: 9.0609, lng: 7.4898, build: buildAbujaMosque },
  { id: 'lekki-bridge', name: 'Lekki–Ikoyi Link Bridge', lat: 6.4478, lng: 3.4492, build: buildLekkiBridgePylon },
  { id: 'national-theatre', name: 'National Theatre Lagos', lat: 6.4766, lng: 3.3688, build: buildNationalTheatre },
  { id: 'necom-marina', name: 'NECOM House · Marina CBD', lat: 6.4531, lng: 3.3895, build: buildNecomMarinaTower },
  { id: 'ikoyi-tower', name: 'Ikoyi Glass Sail Tower', lat: 6.4549, lng: 3.4346, build: buildIkoyiGlassTower },
  { id: 'kano-palace', name: "Kano Emir's Palace", lat: 11.9964, lng: 8.5167, build: buildKanoPalaceGate }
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

  let activeMeshes = [];
  let resyncTimer = 0;

  function clear() {
    for (const m of activeMeshes) {
      if (m.geometry) m.geometry.dispose();
      group.remove(m);
    }
    activeMeshes = [];
  }

  async function syncForOrigin(origin) {
    clear();
    if (!origin) {
      group.visible = false;
      return;
    }
    group.visible = true;
    for (const spec of HERO_SPECS) {
      const dist = haversineMeters(origin.lat, origin.lng, spec.lat, spec.lng);
      if (dist > HERO_LOAD_RADIUS_M) continue;
      const { x, z } = latLngToLocal(spec.lat, spec.lng, origin);
      const y = elevation.height(x, z);
      const ai = await tryAiModel(spec.id, x, y, z, 0, spec.aiH || 30, 0);
      if (ai) { group.add(ai); activeMeshes.push(ai); continue; }
      const mesh = spec.build(heroMat);
      mesh.position.set(x, y, z);
      group.add(mesh);
      activeMeshes.push(mesh);
    }
  }

  return {
    group,
    syncForOrigin,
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
        m.position.y = elevation.height(m.position.x, m.position.z);
      }
    },
    dispose() {
      clear();
      scene.remove(group);
    }
  };
}
