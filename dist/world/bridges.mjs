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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { latLngToLocal } from './geo.mjs';

// Routed carriageway and ramp traces, ? OpenStreetMap contributors via OSRM.
// https://www.openstreetmap.org/copyright
export const THIRD_MAINLAND_WAYPOINTS = [
  { lat: 6.463237, lng: 3.394176 },
  { lat: 6.463478, lng: 3.393924 },
  { lat: 6.464609, lng: 3.392986 },
  { lat: 6.46573, lng: 3.392293 },
  { lat: 6.466437, lng: 3.391943 },
  { lat: 6.467611, lng: 3.391444 },
  { lat: 6.469002, lng: 3.390996 },
  { lat: 6.470033, lng: 3.390749 },
  { lat: 6.471223, lng: 3.39054 },
  { lat: 6.471988, lng: 3.390448 },
  { lat: 6.472976, lng: 3.390394 },
  { lat: 6.473681, lng: 3.390374 },
  { lat: 6.474675, lng: 3.390418 },
  { lat: 6.475927, lng: 3.390563 },
  { lat: 6.477007, lng: 3.390749 },
  { lat: 6.478994, lng: 3.391298 },
  { lat: 6.480073, lng: 3.391718 },
  { lat: 6.480886, lng: 3.392088 },
  { lat: 6.483649, lng: 3.393609 },
  { lat: 6.491652, lng: 3.398278 },
  { lat: 6.493069, lng: 3.398984 },
  { lat: 6.495077, lng: 3.399826 },
  { lat: 6.507193, lng: 3.404237 },
  { lat: 6.507821, lng: 3.404432 },
  { lat: 6.509465, lng: 3.40486 },
  { lat: 6.510771, lng: 3.405145 },
  { lat: 6.513489, lng: 3.405485 },
  { lat: 6.515046, lng: 3.405577 },
  { lat: 6.517382, lng: 3.405543 },
  { lat: 6.518996, lng: 3.405398 },
  { lat: 6.520756, lng: 3.405123 },
  { lat: 6.522399, lng: 3.40477 },
  { lat: 6.523836, lng: 3.404353 },
  { lat: 6.535325, lng: 3.400714 },
  { lat: 6.536003, lng: 3.400552 },
  { lat: 6.537573, lng: 3.400274 },
  { lat: 6.540625, lng: 3.399853 },
  { lat: 6.542375, lng: 3.399442 },
  { lat: 6.543309, lng: 3.399162 },
  { lat: 6.546261, lng: 3.397961 },
  { lat: 6.54666, lng: 3.397844 }
];

const ADEKUNLE_RAMP_WEST = [
  { lat: 6.489121, lng: 3.392044 },
  { lat: 6.487986, lng: 3.393104 },
  { lat: 6.487791, lng: 3.393346 },
  { lat: 6.4875, lng: 3.393988 },
  { lat: 6.487388, lng: 3.394838 },
  { lat: 6.487405, lng: 3.395199 },
  { lat: 6.487494, lng: 3.395751 },
  { lat: 6.487602, lng: 3.396064 },
  { lat: 6.487942, lng: 3.396594 },
  { lat: 6.48815, lng: 3.396823 },
  { lat: 6.48858, lng: 3.397129 },
  { lat: 6.489157, lng: 3.397357 },
  { lat: 6.490038, lng: 3.397531 },
  { lat: 6.491213, lng: 3.398109 },
  { lat: 6.491652, lng: 3.398278 }
];

const ADEKUNLE_RAMP_LOOP = [
  { lat: 6.482145, lng: 3.392803 },
  { lat: 6.483244, lng: 3.393594 },
  { lat: 6.483934, lng: 3.394374 },
  { lat: 6.484365, lng: 3.394708 },
  { lat: 6.484944, lng: 3.39495 },
  { lat: 6.485201, lng: 3.394999 },
  { lat: 6.48612, lng: 3.394963 },
  { lat: 6.48658, lng: 3.394764 },
  { lat: 6.487313, lng: 3.394341 },
  { lat: 6.488055, lng: 3.393748 },
  { lat: 6.48855, lng: 3.393225 },
  { lat: 6.489147, lng: 3.392458 },
  { lat: 6.490919, lng: 3.390576 }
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

const roadTextures = new Map();
let _bwBarrierTex = null;

/** Crisp 8-lane Lagos expressway asphalt texture with white dashed lanes, lane arrows & yellow kerbs. */
function getLagosBridgeRoadTexture(fourLanes = false) {
  if (roadTextures.has(fourLanes)) return roadTextures.get(fourLanes);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Rich dark Lagos highway asphalt
  ctx.fillStyle = '#252a30';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle asphalt aggregate texture + worn twin tire tracks per lane + expansion-joint seams
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect((i * 73) % 512, (i * 137) % 512, 2, 2);
  }
  const laneCenters = fourLanes ? [40, 96, 152, 208, 302, 358, 414, 470] : [48, 122, 198, 314, 390, 464];
  ctx.fillStyle = 'rgba(10, 12, 15, 0.22)';
  for (const cx of laneCenters) {
    ctx.fillRect(cx - 12, 0, 7, 512);
    ctx.fillRect(cx + 5, 0, 7, 512);
  }
  // Transverse bridge expansion-joint tar seam
  ctx.fillStyle = 'rgba(8, 10, 12, 0.42)';
  ctx.fillRect(0, 0, 512, 3);
  ctx.fillRect(0, 256, 512, 2);
  // Double yellow center lines + black-and-yellow striped outer curbs (authentic Lagos expressway!)
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(10, 0, 6, 512);
  ctx.fillRect(496, 0, 6, 512);
  ctx.fillStyle = '#181c20';
  for (let y = 0; y < 512; y += 48) {
    ctx.fillRect(10, y, 6, 22);
    ctx.fillRect(496, y, 6, 22);
  }
  ctx.fillStyle = '#f5c211';
  ctx.fillRect(231, 0, 4, 512);
  ctx.fillRect(238, 0, 4, 512);
  ctx.fillRect(270, 0, 4, 512);
  ctx.fillRect(277, 0, 4, 512);
  // Reflective amber cat's-eye road studs along inner median kerbs
  ctx.fillStyle = '#ffe580';
  for (let y = 24; y < 512; y += 64) {
    ctx.fillRect(237, y, 4, 6);
    ctx.fillRect(271, y, 4, 6);
  }
  // Crisp white dashed lane dividers (3 lanes each carriageway)
  ctx.fillStyle = '#f8fafc';
  for (const lx of (fourLanes ? [68, 124, 180, 330, 386, 442] : [84, 160, 352, 428])) {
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
  for (const x of (fourLanes ? [40, 96, 152, 208] : [48, 122, 198])) drawArrow(x, 256, false);
  for (const x of (fourLanes ? [302, 358, 414, 470] : [314, 390, 464])) drawArrow(x, 256, true);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  roadTextures.set(fourLanes, tex);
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
    ctx.fillStyle = ((x / 32) % 2 === 0) ? '#eceee9' : '#181c20';
    ctx.fillRect(x, 0, 32, 64);
  }
  // Subtle road-splash weathering along bottom of jersey barrier
  const grime = ctx.createLinearGradient(0, 38, 0, 64);
  grime.addColorStop(0, 'rgba(28, 24, 20, 0.0)');
  grime.addColorStop(1, 'rgba(28, 24, 20, 0.38)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 38, 256, 26);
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
  const mainlandRoadMat = roadMat.clone();
  mainlandRoadMat.map = getLagosBridgeRoadTexture(true);
  const bwMat = new THREE.MeshStandardMaterial({
    map: getBlackWhiteBarrierTexture(),
    roughness: 0.85,
    metalness: 0.04
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd26a });
  // Solar retrofit photographed by JRB Solar on the Third Mainland crossing.
  const ledWhite = new THREE.MeshBasicMaterial({ color: 0xf2f6ff });
  const solarGlass = new THREE.MeshStandardMaterial({ color: 0x253344, roughness: 0.45 });
  const pylonLedGold = new THREE.MeshBasicMaterial({ color: 0xffc845 });
  const pylonLedGreen = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const waterGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff9d2e, transparent: true, opacity: 0.22, depthWrite: false
  });

  const poolPixels = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) {
    const r = Math.hypot((i % 32 - 15.5) / 16, (Math.floor(i / 32) - 15.5) / 16);
    poolPixels.fill(255, i * 4, i * 4 + 3);
    poolPixels[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2);
  }
  const poolTexture = new THREE.DataTexture(poolPixels, 32, 32);
  poolTexture.magFilter = THREE.LinearFilter;
  poolTexture.minFilter = THREE.LinearFilter;
  poolTexture.needsUpdate = true;
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTexture, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });

  let nightStrength = 0;
  const nightMeshes = [];
  let spans = [];
  const meshes = [];
  const _ptA = { x: 0, z: 0 };
  const _ptB = { x: 0, z: 0 };

  function clearMeshes() {
    for (const m of meshes) {
      group.remove(m);
      m.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); });
    }
    meshes.length = 0;
    nightMeshes.length = 0;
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

    // Shared deck datum: max terrain under the whole trace + deckY, computed once
    // so every span sits at exactly the same height (no joint steps).
    let deckDatum = -Infinity;
    for (const wp of pts) deckDatum = Math.max(deckDatum, terrain.height(wp.x, wp.z), 0);
    deckDatum += deckY;
    const bGroup = new THREE.Group();
    const lampPositions = [];
    const mainland = waypoints === THIRD_MAINLAND_WAYPOINTS;
    const pierParts = { columns: [], beams: [], bases: [] };
    const pose = new THREE.Object3D();
    function addPierPart(list, x, y, z, yaw, w, h, depth) {
      pose.position.set(x, y, z);
      pose.rotation.set(0, yaw, 0);
      pose.scale.set(w, h, depth);
      pose.updateMatrix();
      list.push(pose.matrix.clone());
    }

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
      // One shared deck datum per bridge: every span uses the same deckTop, so
      // joints can never step up/down (the "giant step" look). Ramps still ease
      // down at the two ends via rampA/rampB.
      const deckTop = deckDatum;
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
      const surface = waypoints === THIRD_MAINLAND_WAYPOINTS ? mainlandRoadMat : roadMat;
      const deckGeo = new THREE.BoxGeometry(width, 1.05, len + 6); // +6 overlap stitches segment joints: no daylight gaps
      const uv = deckGeo.attributes.uv;
      const repeatZ = Math.max(1, len / 34);
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * repeatZ);
      const deck = new THREE.Mesh(deckGeo, surface);
      deck.position.set(mx, deckTop - 0.525, mz);
      deck.rotation.y = yaw;
      deck.receiveShadow = true;
      bGroup.add(deck);

      // 2. Concrete underside box girder
      const girder = new THREE.Mesh(new THREE.BoxGeometry(width - 2.2, 1.4, len + 5), concreteMat);
      girder.position.set(mx, deckTop - 1.65, mz);
      girder.rotation.y = yaw;
      bGroup.add(girder);

      // 3. Signature Lagos Black-and-White striped median & outer guardrails
      const bwRepeat = Math.max(1, len / 18);
      const makeBarrier = (bwW, bwH, offX) => {
        const g = new THREE.BoxGeometry(bwW, bwH, len + 5.5);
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
        for (let p = 0; p < pierCount + Number(isLast); p++) {
          const t = p / pierCount;
          const px = a.x + dx * t;
          const pz = a.z + dz * t;
          const pierH = deckTop + 6;
          for (const side of [-1, 1]) {
            const off = width * 0.32 * side;
            const x = px - uz * off;
            const z = pz + ux * off;
            addPierPart(pierParts.columns, x, deckTop - 1.8 - pierH * 0.5, z, yaw, 2.4, pierH, 3.2);
            // Broad pile caps visible above the lagoon in S. Aderogba's side elevation.
            if (mainland) addPierPart(pierParts.bases, x, 0.45, z, yaw, 5.2, 1.3, 5.8);
          }
          addPierPart(pierParts.beams, px, deckTop - 2.3, pz, yaw, width - 1.5, 1.3, 2.8);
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
        glow.visible = nightStrength > 0.02;
        nightMeshes.push(glow);
        bGroup.add(glow);
      }
    }

    for (const [kind, transforms] of Object.entries(pierParts)) {
      if (!transforms.length) continue;
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concreteMat, transforms.length);
      transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      bGroup.add(mesh);
      // Translucent white water-line foam collars around lagoon bridge piers (1 draw call)
      if (kind === 'columns' && addPiers) {
        const foamMat = new THREE.MeshBasicMaterial({ color: 0xe6f6fc, transparent: true, opacity: 0.36, depthWrite: false });
        const foamInst = new THREE.InstancedMesh(new THREE.RingGeometry(2.1, 3.6, 14).rotateX(-Math.PI * 0.5), foamMat, transforms.length);
        const fPos = new THREE.Vector3();
        const fQuat = new THREE.Quaternion();
        const fScale = new THREE.Vector3();
        const fDummy = new THREE.Object3D();
        for (let i = 0; i < transforms.length; i++) {
          transforms[i].decompose(fPos, fQuat, fScale);
          fDummy.position.set(fPos.x, 0.14, fPos.z);
          fDummy.rotation.set(0, 0, 0);
          fDummy.scale.set(1, 1, 1);
          fDummy.updateMatrix();
          foamInst.setMatrixAt(i, fDummy.matrix);
        }
        foamInst.instanceMatrix.needsUpdate = true;
        bGroup.add(foamInst);
      }
    }

    // Batch the fixtures and their night-only light pools across the bridge.
    if (lampPositions.length > 0) {
      const solar = waypoints === THIRD_MAINLAND_WAYPOINTS;
      let poleGeo;
      let headGeo;
      if (solar) {
        // Sleek twin curved-arm gooseneck highway poles sweeping over both Third Mainland carriageways
        const shaft = new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6);
        shaft.translate(0, 3.8, 0);
        const armL = new THREE.CylinderGeometry(0.06, 0.08, 2.35, 5);
        armL.rotateZ(1.12);
        armL.translate(-1.05, 7.55, 0);
        const armR = new THREE.CylinderGeometry(0.06, 0.08, 2.35, 5);
        armR.rotateZ(-1.12);
        armR.translate(1.05, 7.55, 0);
        poleGeo = mergeGeometries([shaft, armL, armR], false);
        shaft.dispose(); armL.dispose(); armR.dispose();

        const lampL = new THREE.BoxGeometry(0.85, 0.20, 0.36);
        lampL.translate(-2.05, 7.98, 0);
        const lampR = new THREE.BoxGeometry(0.85, 0.20, 0.36);
        lampR.translate(2.05, 7.98, 0);
        headGeo = mergeGeometries([lampL, lampR], false);
        lampL.dispose(); lampR.dispose();
      } else {
        poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.6, 6);
        poleGeo.translate(0, 3.8, 0);
        headGeo = new THREE.BoxGeometry(2.6, 0.28, 0.42);
        headGeo.translate(0, 7.65, 0);
      }
      const poleInst = new THREE.InstancedMesh(poleGeo, steelMat, lampPositions.length);
      const headInst = new THREE.InstancedMesh(headGeo, solar ? ledWhite : lampGlowMat, lampPositions.length);
      const panels = solar ? new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.6, 0.09, 0.94).rotateZ(0.18).translate(0, 8.15, 0),
        solarGlass, lampPositions.length
      ) : null;
      // Vertical green-white Lagos streetlamp banners along Third Mainland Bridge (1 instanced draw call)
      let bannersL = null, bannersR = null;
      if (solar) {
        const bc = document.createElement('canvas');
        bc.width = 64; bc.height = 128;
        const bctx = bc.getContext('2d');
        bctx.fillStyle = '#0f6d3a'; bctx.fillRect(0, 0, 64, 128);
        bctx.fillStyle = '#f8fafc'; bctx.fillRect(0, 42, 64, 44);
        bctx.fillStyle = '#f2b705'; bctx.fillRect(0, 38, 64, 4); bctx.fillRect(0, 86, 64, 4);
        bctx.fillStyle = '#0f6d3a'; bctx.font = 'bold 13px sans-serif'; bctx.textAlign = 'center';
        bctx.fillText('LAGOS', 32, 62);
        bctx.fillText('EKO', 32, 78);
        const bTex = new THREE.CanvasTexture(bc);
        bTex.colorSpace = THREE.SRGBColorSpace;
        const bannerMat = new THREE.MeshBasicMaterial({ map: bTex, side: THREE.DoubleSide });
        const bGeoL = new THREE.PlaneGeometry(0.75, 1.85);
        bGeoL.translate(-0.52, 5.4, 0);
        const bGeoR = new THREE.PlaneGeometry(0.75, 1.85);
        bGeoR.translate(0.52, 5.4, 0);
        bannersL = new THREE.InstancedMesh(bGeoL, bannerMat, lampPositions.length);
        bannersR = new THREE.InstancedMesh(bGeoR, bannerMat, lampPositions.length);
      }
      const poolGeo = new THREE.PlaneGeometry(width * 1.35, 36).rotateX(-Math.PI / 2);
      const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampPositions.length);
      pools.visible = nightStrength > 0.02;
      const poolColor = new THREE.Color(solar ? 0xd0e6ff : 0xffb84f);
      nightMeshes.push(pools);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < lampPositions.length; i++) {
        const lp = lampPositions[i];
        dummy.position.set(lp.x, lp.y, lp.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);
        headInst.setMatrixAt(i, dummy.matrix);
        panels?.setMatrixAt(i, dummy.matrix);
        bannersL?.setMatrixAt(i, dummy.matrix);
        bannersR?.setMatrixAt(i, dummy.matrix);
        dummy.position.y = lp.y + 0.03;
        dummy.updateMatrix();
        pools.setMatrixAt(i, dummy.matrix);
        pools.setColorAt(i, poolColor);
      }
      poleInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      bGroup.add(poleInst, headInst, pools);
      if (panels) bGroup.add(panels);
      if (bannersL) { bannersL.instanceMatrix.needsUpdate = true; bGroup.add(bannersL); }
      if (bannersR) { bannersR.instanceMatrix.needsUpdate = true; bGroup.add(bannersR); }
    }

    group.add(bGroup);
    meshes.push(bGroup);
    return { bGroup, pts, deckDatum };
  }

  /** Builds the iconic Y-split A-frame cable-stayed pylon & fan cables for Lekki-Ikoyi Link Bridge (Photo #1). */
  function buildLekkiPylon(origin, pts, deckTop, deckY = 12.0) {
    if (!pts || pts.length < 3) return;
    const mid = pts[1];
    const yaw = Math.atan2(pts[2].x - pts[0].x, pts[2].z - pts[0].z);
    // Always anchor the pylon foundation at water/ground datum below deckTop (never on top of bridgeAwareHeight!)
    const baseY = Math.max(0, deckTop - deckY);
    const localDeckY = deckTop - baseY;
    const pylonH = localDeckY + 50;

    const pGroup = new THREE.Group();
    pGroup.position.set(mid.x, baseY, mid.z);
    pGroup.rotation.y = yaw;

    // Massive concrete lagoon foundation pier UNDER the bridge deck (y = 0..6, well below the y = 12 roadway!)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(28, 6, 12), concreteMat);
    plinth.position.y = 3;
    pGroup.add(plinth);

    // Iconic angled A-frame legs straddling OUTSIDE the 18 m bridge deck (clear drive-through!)
    for (const side of [-1, 1]) {
      const lowerLeg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 48, 3.6), concreteMat);
      lowerLeg.position.set(side * 9.8, 26, 0);
      lowerLeg.rotation.z = side * 0.22;
      pGroup.add(lowerLeg);

      const upperCrown = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 3.2), concreteMat);
      upperCrown.position.set(side * 2.8, 56, 0);
      upperCrown.rotation.z = side * 0.14;
      pGroup.add(upperCrown);

      // Night LED architectural uplight strips (Gold + Nigerian Emerald Green!)
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.45, 46, 3.8), side < 0 ? pylonLedGold : pylonLedGreen);
      led.position.set(side * 9.8, 26, 0);
      led.rotation.z = side * 0.22;
      pGroup.add(led);
    }

    // 48 bright steel stay cables fanning symmetrically from upper pylon to LEFT & RIGHT outer edges of the deck.
    const cableGeo = new THREE.CylinderGeometry(0.20, 0.20, 1, 6);
    const totalCables = 48;
    const cableInst = new THREE.InstancedMesh(cableGeo, steelMat, totalCables);
    // Deck anchor sockets: steel blocks mounted on the left & right outer parapet edges.
    const anchorInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 0.9, 0.65), steelMat, totalCables);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // Exact unit directions for the two actual curved spans leaving the pylon (pts[1]->pts[0] and pts[1]->pts[2])
    const d0x = pts[0].x - mid.x, d0z = pts[0].z - mid.z;
    const l0 = Math.max(1, Math.hypot(d0x, d0z));
    const u0x = d0x / l0, u0z = d0z / l0;
    const d2x = pts[2].x - mid.x, d2z = pts[2].z - mid.z;
    const l2 = Math.max(1, Math.hypot(d2x, d2z));
    const u2x = d2x / l2, u2z = d2z / l2;
    let idx = 0;
    for (const endDir of [-1, 1]) {
      const ux = endDir < 0 ? u0x : u2x;
      const uz = endDir < 0 ? u0z : u2z;
      // Right-hand perpendicular to span direction in world XZ (aligns with ±X of deck width = 18 m -> ±8.85 m parapet)
      const rx = endDir < 0 ? -uz : uz;
      const rz = endDir < 0 ? ux : -ux;
      for (let c = 0; c < 12; c++) {
        const distAlong = 16 + c * 13.5;
        const topY = pylonH - 2 - c * 1.9;
        for (const side of [-1, 1]) {
          // Exact world offset from pylon center to outer parapet edge of the actual bridge span
          const wx = ux * distAlong + rx * (side * 8.85);
          const wz = uz * distAlong + rz * (side * 8.85);
          // Transform world offset into pGroup local coordinates (inverse rotation.y = -yaw)
          const lx = wx * cosY - wz * sinY;
          const lz = wx * sinY + wz * cosY;
          const p0 = new THREE.Vector3(side * 2.2, topY, 0);
          const p1 = new THREE.Vector3(lx, localDeckY + 0.35, lz);
          dir.subVectors(p1, p0);
          const len = dir.length();
          dummy.position.addVectors(p0, p1).multiplyScalar(0.5);
          dummy.quaternion.setFromUnitVectors(up, dir.normalize());
          dummy.scale.set(1, len, 1);
          dummy.updateMatrix();
          cableInst.setMatrixAt(idx, dummy.matrix);
          dummy.position.copy(p1);
          dummy.quaternion.identity();
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          anchorInst.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
    }
    cableInst.instanceMatrix.needsUpdate = true;
    anchorInst.instanceMatrix.needsUpdate = true;
    pGroup.add(cableInst);
    pGroup.add(anchorInst);

    // Golden crown beacon at pylon apex
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 3.5), goldMat);
    beacon.position.y = pylonH + 0.5;
    pGroup.add(beacon);

    group.add(pGroup);
    meshes.push(pGroup);
  }

  /** Builds a green Nigerian overhead expressway gantry sign spanning cleanly outside the deck (6.5 m clearance). */
  function buildHighwayGantry(pts, segIdx, deckTop, width, topLine, bottomLine) {
    if (!pts || pts.length < segIdx + 2) return;
    const a = pts[segIdx];
    const b = pts[segIdx + 1];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const gGroup = new THREE.Group();
    gGroup.position.set(mx, deckTop, mz);
    gGroup.rotation.y = yaw;

    const halfSpan = width * 0.5 + 0.9;
    const clearH = 7.4;
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, clearH + 1.4, 0.65), steelMat);
      leg.position.set(side * halfSpan, (clearH + 1.4) * 0.5 - 0.5, 0);
      gGroup.add(leg);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.55, 0.55), steelMat);
    truss.position.set(0, clearH + 0.3, 0);
    gGroup.add(truss);

    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0b6e3f';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(topLine, 256, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(bottomLine, 256, 92);
    const signTex = new THREE.CanvasTexture(c);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const boardW = Math.min(width * 0.72, 18);
    const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, 2.6, 0.22), signMat);
    board.position.set(0, clearH + 0.3, 0);
    gGroup.add(board);

    group.add(gGroup);
    meshes.push(gGroup);
  }

  function rebuildForOrigin(origin) {
    clearMeshes();
    if (!terrain.realMode || !origin) return;

    // 1. Photo-Accurate Third Mainland Bridge + Adekunle Curved Interchange Ramps
    const tmb = buildWaypointBridge(origin, THIRD_MAINLAND_WAYPOINTS, {
      width: 32, deckY: 11.5, rampLen: 95, hasMedian: true, addPiers: true, addLamps: true, addWaterGlow: false
    });
    if (tmb && tmb.pts.length > 22) {
      buildHighwayGantry(tmb.pts, 18, tmb.deckDatum, 32, 'A1 · THIRD MAINLAND BRIDGE (11.8 KM)', '← OWORONSHOKI / IKEJA   |   LAGOS ISLAND / VI →');
    }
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
    if (lekki) buildLekkiPylon(origin, lekki.pts, lekki.deckDatum, 12.0);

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
    setNightStrength(strength) {
      if (strength === nightStrength) return;
      nightStrength = strength;
      poolMat.opacity = 0.9 * strength;
      waterGlowMat.opacity = 0.22 * strength;
      for (const mesh of nightMeshes) mesh.visible = strength > 0.02;
    },
    get spanCount() { return spans.length; },
    dispose() {
      clearMeshes();
      mainlandRoadMat.dispose();
      roadMat.dispose();
      bwMat.dispose();
      lampGlowMat.dispose();
      ledWhite.dispose();
      solarGlass.dispose();
      pylonLedGold.dispose();
      pylonLedGreen.dispose();
      waterGlowMat.dispose();
      poolMat.dispose();
      poolTexture.dispose();
      scene.remove(group);
    }
  };
}
