// Extra Authored Nigerian Landmarks & Wildlife (Feature #9).
//
// Adds:
//  - Olumo Rock (Abeokuta) — terraced granite dome + lookout terrace
//  - Obudu Mountain Cable Car (Cross River) — ridge pylons + animated moving cabin
//  - Idanre Hills (Ondo) — twin dramatic inselberg peaks
//  - Yankari Wildlife (Bauchi) — stylized grazing savanna elephants
//  - Lagos BRT Blue Bus & Lagoon Ferry — animated transit along Lagos corridors
//
// Reuses existing cached toon-rim materials -> 0 new materials added to the pool!

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../../core/renderer.mjs';
import { latLngToLocal } from '../geo.mjs';

const EXTRA_SPOTS = [
  { id: 'olumo', name: 'Olumo Rock', lat: 7.1667, lng: 3.3489 },
  { id: 'obudu', name: 'Obudu Mountain Cable Car', lat: 6.3822, lng: 9.3736 },
  { id: 'idanre', name: 'Idanre Hills', lat: 7.1060, lng: 5.1045 },
  { id: 'yankari', name: 'Yankari Game Reserve', lat: 9.7540, lng: 10.5060 },
  { id: 'lagos-transit', name: 'Lagos BRT & Ferry', lat: 6.4530, lng: 3.4100 }
];

export function createExtraNigerianLandmarks({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'ExtraNigerianLandmarks';
  scene.add(group);

  // Reuse existing cached material keys so total materialCount stays <= 28
  const rockMat = getCachedToonMaterial('zumaHero', { color: 0x7b6a58 });
  const accentMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const concreteMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const blueMat = getCachedToonMaterial('roofPaint', { color: PALETTE.roofPaint });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });

  let builtGroups = [];
  let cableCabin = null;
  let cableSpan = null;
  let brtBus = null;
  let brtBase = null;
  let ferryBoat = null;
  let ferryBase = null;
  let phase = 0;

  const _pt = { x: 0, z: 0 };

  function clear() {
    for (const g of builtGroups) {
      group.remove(g);
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    builtGroups = [];
    cableCabin = null;
    cableSpan = null;
    brtBus = null;
    brtBase = null;
    ferryBoat = null;
    ferryBase = null;
  }

  function buildOlumo(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(46, 1), rockMat);
    base.scale.set(1.25, 0.85, 1.05);
    base.position.y = 26;
    g.add(base);
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(30, 1), rockMat);
    cap.scale.set(1.1, 0.9, 1.0);
    cap.position.set(10, 56, -6);
    g.add(cap);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 52, 5), concreteMat);
    tower.position.set(-34, 26, 18);
    g.add(tower);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 16), accentMat);
    deck.position.set(10, 81, -6);
    g.add(deck);
    return g;
  }

  function buildObudu(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (const px of [-90, 0, 90]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(3.5, 42, 3.5), concreteMat);
      pylon.position.set(px, 21, 0);
      g.add(pylon);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(14, 1.8, 2.2), accentMat);
      arm.position.set(px, 42, 0);
      g.add(arm);
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 180, 6), concreteMat);
    cable.rotation.z = Math.PI * 0.5;
    cable.position.set(0, 41.5, 0);
    g.add(cable);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 3.6), accentMat);
    cabin.position.set(0, 38.5, 0);
    g.add(cabin);
    cableCabin = cabin;
    cableSpan = 82;
    return g;
  }

  function buildIdanre(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const peak1 = new THREE.Mesh(new THREE.ConeGeometry(44, 115, 7), rockMat);
    peak1.position.set(-28, 55, 0);
    g.add(peak1);
    const peak2 = new THREE.Mesh(new THREE.ConeGeometry(36, 95, 7), rockMat);
    peak2.position.set(34, 46, 18);
    g.add(peak2);
    return g;
  }

  function buildYankari(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 4; i++) {
      const e = new THREE.Group();
      const ang = i * 1.6;
      e.position.set(Math.cos(ang) * 26, 0, Math.sin(ang) * 26);
      e.rotation.y = ang + 1.1;
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 5.2), rockMat);
      body.position.y = 3.0;
      e.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), rockMat);
      head.position.set(0, 3.8, 3.1);
      e.add(head);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 2.8, 6), rockMat);
      trunk.position.set(0, 2.4, 4.3);
      trunk.rotation.x = 0.28;
      e.add(trunk);
      g.add(e);
    }
    return g;
  }

  function buildLagosTransit(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Lagos BRT Blue Bus
    const bus = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.6, 11.5), blueMat);
    hull.position.y = 1.6;
    bus.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.45, 11.55), accentMat);
    stripe.position.y = 1.4;
    bus.add(stripe);
    g.add(bus);
    brtBus = bus;
    brtBase = { x: 0, y: 0, z: 0 };

    // Lagos Lagoon Ferry
    const ferry = new THREE.Group();
    const fHull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 16.5), greenMat);
    fHull.position.y = 0.9;
    ferry.add(fHull);
    const fDeck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.1, 10.5), concreteMat);
    fDeck.position.set(0, 2.6, -0.5);
    ferry.add(fDeck);
    ferry.position.set(160, 0, 110);
    g.add(ferry);
    ferryBoat = ferry;
    ferryBase = { x: 160, z: 110 };
    return g;
  }

  function rebuildForOrigin(origin) {
    clear();
    if (!terrain.realMode || !origin) return;

    for (const spot of EXTRA_SPOTS) {
      latLngToLocal(spot.lat, spot.lng, origin, _pt);
      if (Math.hypot(_pt.x, _pt.z) > 26000) continue;
      const y = terrain.height(_pt.x, _pt.z);
      let built = null;
      if (spot.id === 'olumo') built = buildOlumo(_pt.x, y, _pt.z);
      else if (spot.id === 'obudu') built = buildObudu(_pt.x, y, _pt.z);
      else if (spot.id === 'idanre') built = buildIdanre(_pt.x, y, _pt.z);
      else if (spot.id === 'yankari') built = buildYankari(_pt.x, y, _pt.z);
      else if (spot.id === 'lagos-transit') built = buildLagosTransit(_pt.x, y, _pt.z);
      if (built) {
        group.add(built);
        builtGroups.push(built);
      }
    }
  }

  function update(dt) {
    if (builtGroups.length === 0) return;
    phase += dt;
    if (cableCabin && cableSpan) {
      cableCabin.position.x = Math.sin(phase * 0.28) * cableSpan;
      cableCabin.rotation.z = Math.cos(phase * 0.28) * 0.04;
    }
    if (brtBus && brtBase) {
      const zOff = Math.sin(phase * 0.22) * 180;
      brtBus.position.z = zOff;
      brtBus.rotation.y = Math.cos(phase * 0.22) >= 0 ? 0 : Math.PI;
    }
    if (ferryBoat && ferryBase) {
      const ang = phase * 0.14;
      ferryBoat.position.x = ferryBase.x + Math.cos(ang) * 95;
      ferryBoat.position.z = ferryBase.z + Math.sin(ang) * 65;
      ferryBoat.rotation.y = -ang;
      ferryBoat.rotation.z = Math.sin(phase * 2.1) * 0.03;
    }
  }

  return {
    group,
    rebuildForOrigin,
    update,
    dispose() {
      clear();
      scene.remove(group);
    }
  };
}
