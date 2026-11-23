// Photo-Accurate Walkable & Drivable Lagos Bridges (Third Mainland Bridge & Lekki-Ikoyi Link Bridge).
//
// Matches real Lagos photography (day & night):
//  - Third Mainland Bridge: curved dual-carriageway over Lagos Lagoon, iconic Black-and-White
//    striped concrete median & outer barriers, 8-lane asphalt with white lane arrows & yellow kerbs,
//    twin-column concrete lagoon piers, sweeping Adekunle/Ebute Metta curved interchange ramps,
//    and warm golden night streetlamps casting amber reflections on the water.
//  - Lekki-Ikoyi Link Bridge: iconic Y-split A-frame cable-stayed concrete pylon with night LED
//    uplights (gold/emerald/violet), symmetric white steel fan cables, and glowing golden highway deck.

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { latLngToLocal } from './geo.mjs';

// Real curved GPS centerline of Third Mainland Bridge (Adeniji Adele -> Adekunle -> Unilag -> Oworonshoki)
const THIRD_MAINLAND_WAYPOINTS = [
  { lat: 6.4638, lng: 3.3910 },
  { lat: 6.4725, lng: 3.3932 },
  { lat: 6.4848, lng: 3.3962 }, // Adekunle / Ebute Metta Interchange
  { lat: 6.4985, lng: 3.4018 },
  { lat: 6.5125, lng: 3.4048 }, // Unilag Lagoon Curve
  { lat: 6.5268, lng: 3.4042 },
  { lat: 6.5415, lng: 3.4012 }  // Oworonshoki Approach
];

// Sweeping curved Adekunle / Ebute Metta Interchange Loop Ramps (matching aerial photos!)
const ADEKUNLE_RAMP_WEST = [
  { lat: 6.4850, lng: 3.3960 },
  { lat: 6.4865, lng: 3.3922 },
  { lat: 6.4852, lng: 3.3885 },
  { lat: 6.4832, lng: 3.3852 }
];
const ADEKUNLE_RAMP_LOOP = [
  { lat: 6.4812, lng: 3.3952 },
  { lat: 6.4828, lng: 3.3988 },
  { lat: 6.4864, lng: 3.3992 },
  { lat: 6.4882, lng: 3.3968 }
];

// Real GPS curve of Lekki-Ikoyi Link Bridge across Five Cowries Creek
const LEKKI_IKOYI_WAYPOINTS = [
  { lat: 6.4448, lng: 3.4528 },
  { lat: 6.4472, lng: 3.4576 }, // Cable-stayed Y-Pylon center!
  { lat: 6.4496, lng: 3.4628 }
];

// Major Iconic Bridges Across All of Nigeria (Real GPS!)
const SECOND_NIGER_BRIDGE = [
  { lat: 6.1285, lng: 6.7520 }, // Asaba (Delta)
  { lat: 6.1312, lng: 6.7625 }, // River Niger Span
  { lat: 6.1342, lng: 6.7735 }  // Onitsha (Anambra)
];
const LOKOJA_NIGER_BRIDGE = [
  { lat: 7.7565, lng: 6.7510 },
  { lat: 7.7520, lng: 6.7655 }
];
const MAKURDI_BENUE_BRIDGE = [
  { lat: 7.7345, lng: 8.5340 },
  { lat: 7.7455, lng: 8.5365 }
];

const PED_BRIDGES = [
  { latA: 6.4285, lngA: 3.4210, latB: 6.4285, lngB: 3.4222, width: 4.5, deckY: 5.8, rampLen: 16 },
  { latA: 6.5960, lngA: 3.3410, latB: 6.5960, lngB: 3.3422, width: 4.5, deckY: 5.8, rampLen: 16 }
];

let _roadTex = null;
let _bwBarrierTex = null;

/** Crisp 8-lane Lagos expressway asphalt texture with white dashed lanes, lane arrows & yellow kerbs. */
function getLagosBridgeRoadTexture() {
  if (_roadTex) return _roadTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Rich dark Lagos highway asphalt
  ctx.fillStyle = '#252a30';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle asphalt aggregate texture
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect((i * 73) % 512, (i * 137) % 512, 2, 2);
  }
  // Yellow edge kerbs (outer edges + center median kerbs)
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(10, 0, 6, 512);
  ctx.fillRect(496, 0, 6, 512);
  ctx.fillRect(236, 0, 6, 512);
  ctx.fillRect(270, 0, 6, 512);
  // Crisp white dashed lane dividers (3 lanes each carriageway)
  ctx.fillStyle = '#f8fafc';
  for (const lx of [84, 160, 352, 428]) {
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(lx - 2, y, 4, 34);
    }
  }
  // White directional lane arrows (matching photo #3!)
  const drawArrow = (x, y, up) => {
    ctx.save();
    ctx.translate(x, y);
    if (!up) ctx.rotate(Math.PI);
    ctx.fillRect(-3, -10, 6, 28);
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(-10, -8); ctx.lineTo(10, -8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  for (const x of [48, 122, 198]) drawArrow(x, 256, false);
  for (const x of [314, 390, 464]) drawArrow(x, 256, true);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _roadTex = tex;
  return tex;
}

/** Iconic Lagos alternating Black-and-White striped concrete jersey barrier texture. */
function getBlackWhiteBarrierTexture() {
  if (_bwBarrierTex) return _bwBarrierTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = ((x / 32) % 2 === 0) ? '#f4f6f8' : '#181c20';
    ctx.fillRect(x, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  _bwBarrierTex = tex;
  return tex;
}

export function createBridges({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'WalkableBridges';
  scene.add(group);

  const concreteMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const steelMat = getCachedToonMaterial('roofZinc', { color: 0xd8dee6 });
  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });

  const texLoader = new THREE.TextureLoader();
  const asphaltNor = texLoader.load(new URL('../assets/textures/asphalt_nor.jpg', import.meta.url).href);
  asphaltNor.wrapS = THREE.RepeatWrapping;
  asphaltNor.wrapT = THREE.RepeatWrapping;
  asphaltNor.repeat.set(2, 6);

  const roadMat = new THREE.MeshStandardMaterial({
    map: getLagosBridgeRoadTexture(),
    normalMap: asphaltNor,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.78,
    metalness: 0.06
  });
  const bwMat = new THREE.MeshStandardMaterial({
    map: getBlackWhiteBarrierTexture(),
    roughness: 0.85,
    metalness: 0.04
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd26a });
  const pylonLedGold = new THREE.MeshBasicMaterial({ color: 0xffc845 });
  const pylonLedGreen = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const waterGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff9d2e, transparent: true, opacity: 0.22, depthWrite: false
  });

  let spans = [];
  const meshes = [];
  const _ptA = { x: 0, z: 0 };
  const _ptB = { x: 0, z: 0 };

  function clearMeshes() {
    for (const m of meshes) {
      group.remove(m);
      m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    meshes.length = 0;
    spans = [];
  }

  /** Builds a realistic curved multi-segment Lagos bridge with B&W barriers, piers & night lamps. */
  function buildWaypointBridge(origin, waypoints, { width = 24, deckY = 11.5, rampLen = 85, hasMedian = true, addPiers = true, addLamps = true, addWaterGlow = false }) {
    const pts = waypoints.map((wp) => {
      const out = { x: 0, z: 0 };
      latLngToLocal(wp.lat, wp.lng, origin, out);
      return out;
    });
    const mid = pts[Math.floor(pts.length / 2)];
    if (Math.hypot(mid.x, mid.z) > 22000) return null;

    const bGroup = new THREE.Group();
    const lampPositions = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.max(8, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      const yaw = Math.atan2(ux, uz);
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const baseYA = terrain.height(a.x, a.z);
      const baseYB = terrain.height(b.x, b.z);
      const deckTop = Math.max(baseYA, baseYB, 0) + deckY;
      const isFirst = i === 0;
      const isLast = i === pts.length - 2;

      spans.push({
        ax: a.x, az: a.z, ux, uz, len,
        halfW: width * 0.5,
        deckTop, baseYA, baseYB,
        rampA: isFirst ? Math.min(rampLen, len * 0.45) : 0,
        rampB: isLast ? Math.min(rampLen, len * 0.45) : 0
      });

      // 1. Textured 8-lane asphalt roadway deck
      const rTex = roadMat.map;
      const deckGeo = new THREE.BoxGeometry(width, 1.05, len + 2.5);
      const uv = deckGeo.attributes.uv;
      const repeatZ = Math.max(1, len / 34);
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * repeatZ);
      const deck = new THREE.Mesh(deckGeo, roadMat);
      deck.position.set(mx, deckTop - 0.525, mz);
      deck.rotation.y = yaw;
      deck.receiveShadow = true;
      bGroup.add(deck);

      // 2. Concrete underside box girder
      const girder = new THREE.Mesh(new THREE.BoxGeometry(width - 2.2, 1.4, len + 1.5), concreteMat);
      girder.position.set(mx, deckTop - 1.65, mz);
      girder.rotation.y = yaw;
      bGroup.add(girder);

      // 3. Signature Lagos Black-and-White striped median & outer guardrails
      const bwRepeat = Math.max(1, len / 18);
      const makeBarrier = (bwW, bwH, offX) => {
        const g = new THREE.BoxGeometry(bwW, bwH, len + 2.0);
        const buv = g.attributes.uv;
        for (let k = 0; k < buv.count; k++) buv.setX(k, buv.getX(k) * bwRepeat);
        const m = new THREE.Mesh(g, bwMat);
        m.position.set(mx - uz * offX, deckTop + bwH * 0.5, mz + ux * offX);
        m.rotation.y = yaw;
        bGroup.add(m);
      };
      if (hasMedian) makeBarrier(1.45, 0.95, 0);
      makeBarrier(0.65, 1.05, -(width * 0.5 - 0.35));
      makeBarrier(0.65, 1.05, (width * 0.5 - 0.35));

      // 4. Twin-column concrete lagoon piers marching down into the water
      if (addPiers) {
        const pierCount = Math.max(1, Math.floor(len / 52));
        for (let p = 0; p <= pierCount; p++) {
          const t = p / pierCount;
          const px = a.x + dx * t;
          const pz = a.z + dz * t;
          const pierH = deckTop + 6;
          for (const side of [-1, 1]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, pierH, 8), concreteMat);
            const off = (width * 0.32) * side;
            col.position.set(px - uz * off, deckTop - 1.8 - pierH * 0.5, pz + ux * off);
            bGroup.add(col);
          }
          const cap = new THREE.Mesh(new THREE.BoxGeometry(width - 1.5, 1.3, 2.8), concreteMat);
          cap.position.set(px, deckTop - 2.3, pz);
          cap.rotation.y = yaw;
          bGroup.add(cap);
        }
      }

      // 5. Collect warm golden streetlamp positions along median/edges
      if (addLamps) {
        const lampStep = 55;
        const nLamps = Math.max(1, Math.floor(len / lampStep));
        for (let l = 0; l < nLamps; l++) {
          const t = (l + 0.5) / nLamps;
          lampPositions.push({ x: a.x + dx * t, y: deckTop, z: a.z + dz * t, yaw });
        }
      }

      // 6. Warm golden night reflection ribbon on Lagos Lagoon water directly under the deck
      if (addWaterGlow) {
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.45, len + 2).rotateX(-Math.PI * 0.5), waterGlowMat);
        glow.position.set(mx, 0.35, mz);
        glow.rotation.y = yaw;
        bGroup.add(glow);
      }
      void rTex;
    }

    // Instanced streetlamp poles + warm golden lamp heads (only 2 draw calls for the whole bridge!)
    if (lampPositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.6, 6);
      poleGeo.translate(0, 3.8, 0);
      const poleInst = new THREE.InstancedMesh(poleGeo, steelMat, lampPositions.length);
      const headGeo = new THREE.BoxGeometry(2.6, 0.28, 0.42);
      headGeo.translate(0, 7.65, 0);
      const headInst = new THREE.InstancedMesh(headGeo, lampGlowMat, lampPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < lampPositions.length; i++) {
        const lp = lampPositions[i];
        dummy.position.set(lp.x, lp.y, lp.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);
        headInst.setMatrixAt(i, dummy.matrix);
      }
      poleInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      bGroup.add(poleInst, headInst);
    }

    group.add(bGroup);
    meshes.push(bGroup);
    return { bGroup, pts };
  }

  /** Builds the iconic Y-split A-frame cable-stayed pylon & fan cables for Lekki-Ikoyi Link Bridge (Photo #1). */
  function buildLekkiPylon(origin, pts, deckY) {
    if (!pts || pts.length < 3) return;
    const mid = pts[1];
    const yaw = Math.atan2(pts[2].x - pts[0].x, pts[2].z - pts[0].z);
    const baseY = Math.max(terrain.height(mid.x, mid.z), 0);
    const deckTop = baseY + deckY;
    const pylonH = 62;

    const pGroup = new THREE.Group();
    pGroup.position.set(mid.x, baseY, mid.z);
    pGroup.rotation.y = yaw;

    // Massive concrete lagoon foundation pier
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(24, 6, 12), concreteMat);
    plinth.position.y = 3;
    pGroup.add(plinth);

    // Iconic angled A-frame legs converging into Y-split crown!
    for (const side of [-1, 1]) {
      const lowerLeg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 44, 3.6), concreteMat);
      lowerLeg.position.set(side * 6.5, 24, 0);
      lowerLeg.rotation.z = side * 0.24;
      pGroup.add(lowerLeg);

      const upperCrown = new THREE.Mesh(new THREE.BoxGeometry(2.2, 20, 3.2), concreteMat);
      upperCrown.position.set(side * 2.4, 52, 0);
      upperCrown.rotation.z = -side * 0.16;
      pGroup.add(upperCrown);

      // Night LED architectural uplight strips (Gold + Nigerian Emerald Green!)
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.45, 42, 3.8), side < 0 ? pylonLedGold : pylonLedGreen);
      led.position.set(side * 6.5, 24, 0);
      led.rotation.z = side * 0.24;
      pGroup.add(led);
    }

    // 16 symmetric white steel stay cables fanning from upper pylon to curved roadway deck
    const cableGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 5);
    const totalCables = 32;
    const cableInst = new THREE.InstancedMesh(cableGeo, steelMat, totalCables);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    let idx = 0;
    for (const endDir of [-1, 1]) {
      for (let c = 0; c < 8; c++) {
        const anchorZ = endDir * (22 + c * 22);
        const topY = pylonH - 4 - c * 2.8;
        for (const side of [-1, 1]) {
          const p0 = new THREE.Vector3(side * 1.6, topY, 0);
          const p1 = new THREE.Vector3(side * 8.2, deckTop - baseY + 0.5, anchorZ);
          dir.subVectors(p1, p0);
          const len = dir.length();
          dummy.position.addVectors(p0, p1).multiplyScalar(0.5);
          dummy.quaternion.setFromUnitVectors(up, dir.normalize());
          dummy.scale.set(1, len, 1);
          dummy.updateMatrix();
          cableInst.setMatrixAt(idx++, dummy.matrix);
        }
      }
    }
    cableInst.instanceMatrix.needsUpdate = true;
    pGroup.add(cableInst);

    // Golden crown beacon at pylon apex
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 3.5), goldMat);
    beacon.position.y = pylonH + 0.5;
    pGroup.add(beacon);

    group.add(pGroup);
    meshes.push(pGroup);
  }

  function rebuildForOrigin(origin) {
    clearMeshes();
    if (!terrain.realMode || !origin) return;

    // 1. Photo-Accurate Third Mainland Bridge + Adekunle Curved Interchange Ramps
    buildWaypointBridge(origin, THIRD_MAINLAND_WAYPOINTS, {
      width: 24, deckY: 11.5, rampLen: 95, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: true
    });
    buildWaypointBridge(origin, ADEKUNLE_RAMP_WEST, {
      width: 12, deckY: 10.0, rampLen: 60, hasMedian: false, addPiers: true, addLamps: true, addWaterGlow: true
    });
    buildWaypointBridge(origin, ADEKUNLE_RAMP_LOOP, {
      width: 11, deckY: 9.2, rampLen: 55, hasMedian: false, addPiers: true, addLamps: true, addWaterGlow: false
    });

    // 2. Photo-Accurate Lekki-Ikoyi Link Bridge + Cable-Stayed Y-Pylon
    const lekki = buildWaypointBridge(origin, LEKKI_IKOYI_WAYPOINTS, {
      width: 18, deckY: 12.0, rampLen: 75, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: true
    });
    if (lekki) buildLekkiPylon(origin, lekki.pts, 12.0);

    // 3. Nationwide Iconic Nigerian Bridges (Second Niger Bridge, Lokoja Niger Bridge, Makurdi Benue Bridge)
    buildWaypointBridge(origin, SECOND_NIGER_BRIDGE, {
      width: 24, deckY: 13.0, rampLen: 90, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: true
    });
    buildWaypointBridge(origin, LOKOJA_NIGER_BRIDGE, {
      width: 18, deckY: 11.0, rampLen: 70, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: true
    });
    buildWaypointBridge(origin, MAKURDI_BENUE_BRIDGE, {
      width: 18, deckY: 11.0, rampLen: 70, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: true
    });

    // 3. Pedestrian overhead footbridges (VI & Ikeja)
    for (const pb of PED_BRIDGES) {
      latLngToLocal(pb.latA, pb.lngA, origin, _ptA);
      latLngToLocal(pb.latB, pb.lngB, origin, _ptB);
      if (Math.hypot((_ptA.x + _ptB.x) * 0.5, (_ptA.z + _ptB.z) * 0.5) > 18000) continue;
      buildWaypointBridge(origin, [{ lat: pb.latA, lng: pb.lngA }, { lat: pb.latB, lng: pb.lngB }], {
        width: pb.width, deckY: pb.deckY, rampLen: pb.rampLen, hasMedian: false, addPiers: false, addLamps: false
      });
    }
  }

  function sampleDeckHeight(x, z, currentY = 9999) {
    let best = -Infinity;
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      const rx = x - s.ax;
      const rz = z - s.az;
      const along = rx * s.ux + rz * s.uz;
      if (along < -3 || along > s.len + 3) continue;
      const across = Math.abs(-rx * s.uz + rz * s.ux);
      if (across > s.halfW + 0.8) continue;

      let y = s.deckTop;
      if (s.rampA > 0 && along < s.rampA) {
        const t = Math.max(0, along / s.rampA);
        y = s.baseYA + (s.deckTop - s.baseYA) * (t * t * (3 - 2 * t));
      } else if (s.rampB > 0 && along > s.len - s.rampB) {
        const t = Math.max(0, (s.len - along) / s.rampB);
        y = s.baseYB + (s.deckTop - s.baseYB) * (t * t * (3 - 2 * t));
      }
      if (currentY >= y - 3.2 && y > best) best = y;
    }
    return best;
  }

  return {
    group,
    rebuildForOrigin,
    sampleDeckHeight,
    get spanCount() { return spans.length; },
    dispose() {
      clearMeshes();
      roadMat.dispose();
      bwMat.dispose();
      lampGlowMat.dispose();
      pylonLedGold.dispose();
      pylonLedGreen.dispose();
      waterGlowMat.dispose();
      scene.remove(group);
    }
  };
}
