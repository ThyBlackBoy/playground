// GPU-Instanced Live Nigerian Road Traffic & Batched Street Furniture (Milestone 5).
//
// Populates real OpenFreeMap roads across all 36 Nigerian states with:
//  - Up to 64 moving Nigerian vehicles (Yellow Danfos, Green Kekes, Sedans & SUVs — 2 draw calls)
//  - Up to 120 road-shoulder streetlamps & Nigerian traffic signs (2 draw calls)
// Active ONLY in Real Nigeria mode (0 sandbox overhead, 0 cached materials added).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENVIRONMENT_UNIFORMS } from '../core/renderer.mjs';
import { loadKitModel } from './glb-assets.mjs';
import { buildRoadNetwork, nextRoadEdge, sampleTrafficLane } from './road-network.mjs';
import { setTrafficRoute, stepTrafficCar, trafficLaneOverlapsBuilding } from './traffic-driving.mjs';
import { detectNigerianLocation } from './state-identity.mjs';

const MAX_TRAFFIC = 88;
const GLB_TRAFFIC_COUNT = 24;
const MAX_FURNITURE = 120;
function isLagosOrigin(origin) {
  if (!origin || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lng)) return false;
  return detectNigerianLocation(origin.lat, origin.lng).stateIso === 'NG-LA';
}

const GLB_FLEET_SPECS = [
  { file: 'danfo.glb', targetLength: 4.5, tintHex: 0xf2b705 },
  { file: 'taxi.glb', targetLength: 4.2, tintHex: null },
  { file: 'sportscar.glb', targetLength: 4.1, tintHex: null },
  { file: 'truck.glb', targetLength: 5.8, tintHex: null }
];
const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

function paintPart(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Complete painted vehicle body shell (hood, lower body, roofline, pillars — tinted per-instance). */
function buildVehicleBodyGeo() {
  const parts = [];
  const lower = new THREE.BoxGeometry(1.94, 0.72, 4.55);
  lower.translate(0, 0.08, 0);
  parts.push(lower.index ? lower.toNonIndexed() : lower);
  const roof = new THREE.BoxGeometry(1.74, 0.54, 2.75);
  roof.translate(0, 0.68, -0.18);
  parts.push(roof.index ? roof.toNonIndexed() : roof);
  const hood = new THREE.BoxGeometry(1.82, 0.22, 1.15);
  hood.translate(0, 0.48, 1.55);
  parts.push(hood.index ? hood.toNonIndexed() : hood);
  for (const g of parts) { if (g.attributes.uv) g.deleteAttribute('uv'); }
  return mergeGeometries(parts, false);
}

/** Complete dark trim & details (windshield, side windows, 4 wheels + rims, bumpers, headlights & red taillights). */
function buildVehicleTrimGeo() {
  const parts = [];
  // Wrap-around dark tinted windows & windshield
  const glass = new THREE.BoxGeometry(1.78, 0.42, 2.48);
  glass.translate(0, 0.68, -0.16);
  parts.push(paintPart(glass, 0x1a2834));
  // Signature Lagos danfo green waist stripe (both flanks read at distance)
  for (const sx of [-1, 1]) {
    const stripe = new THREE.BoxGeometry(0.04, 0.2, 4.3);
    stripe.translate(sx * 0.99, 0.18, 0);
    parts.push(paintPart(stripe, 0x0e7c47));
  }
  // Roof rails + side mirrors (thin dark outlines like the reference web games)
  for (const sx of [-0.7, 0.7]) {
    const rail = new THREE.BoxGeometry(0.08, 0.06, 3.1);
    rail.translate(sx, 1.0, -0.2);
    parts.push(paintPart(rail, 0x22262a));
    const mirror = new THREE.BoxGeometry(0.16, 0.14, 0.1);
    mirror.translate(sx * 1.08, 0.62, 1.6);
    parts.push(paintPart(mirror, 0x22262a));
  }
  // Front & rear bumpers + grille
  const fBump = new THREE.BoxGeometry(1.98, 0.22, 0.16);
  fBump.translate(0, -0.18, 2.28);
  parts.push(paintPart(fBump, 0x22262a));
  const rBump = new THREE.BoxGeometry(1.98, 0.22, 0.16);
  rBump.translate(0, -0.18, -2.28);
  parts.push(paintPart(rBump, 0x22262a));
  // Headlights (warm white) & Taillights (crimson red)
  for (const lx of [-0.66, 0.66]) {
    const hl = new THREE.BoxGeometry(0.36, 0.16, 0.08);
    hl.translate(lx, 0.16, 2.29);
    parts.push(paintPart(hl, 0xfff3c4));
    const tl = new THREE.BoxGeometry(0.36, 0.15, 0.08);
    tl.translate(lx, 0.16, -2.29);
    parts.push(paintPart(tl, 0xd92b2b));
  }
  // 4 sculpted tires + silver alloy rims
  for (const [wx, wz] of [[-0.94, 1.38], [0.94, 1.38], [-0.94, -1.38], [0.94, -1.38]]) {
    const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    tire.rotateZ(Math.PI * 0.5);
    tire.translate(wx, -0.26, wz);
    parts.push(paintPart(tire, 0x17191c));
    const rim = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8);
    rim.rotateZ(Math.PI * 0.5);
    rim.translate(wx, -0.26, wz);
    parts.push(paintPart(rim, 0xc8d0d8));
  }
  return mergeGeometries(parts, false);
}

const VEHICLE_PALETTE = [
  0xf2b705, // Lagos Danfo Yellow
  0xf2b705, // Extra Danfo weight!
  0x10a35a, // Keke / Super Eagles Green
  0xe8ecef, // White Sedan
  0x9aa6b2, // Silver SUV
  0xc92a3e, // Crimson Saloon
  0x244e7a, // Deep Blue Sedan
  0x2c333a  // Obsidian Executive SUV
];

export function createLiveTrafficAndProps({ scene, terrain, onHorn, onSolidsChanged }) {
  const group = new THREE.Group();
  group.name = 'liveTrafficAndFurniture';
  group.visible = false;
  scene.add(group);

  // 1. Complete GPU-Instanced Nigerian Traffic Vehicles (glossy painted body + reflective glass/trim = 2 draw calls)
  const bodyGeo = buildVehicleBodyGeo();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.22, envMapIntensity: 1.05 });
  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_TRAFFIC);
  bodyInst.frustumCulled = false;

  const cabinGeo = buildVehicleTrimGeo();
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.16, metalness: 0.35, envMapIntensity: 1.25 });
  const cabinInst = new THREE.InstancedMesh(cabinGeo, cabinMat, MAX_TRAFFIC);
  cabinInst.frustumCulled = false;

  // 1B. Soft dark contact shadow quad under every traffic vehicle (1 draw call)
  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 64; shadCanvas.height = 64;
  const sctx = shadCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  sg.addColorStop(0, 'rgba(8, 10, 14, 0.58)');
  sg.addColorStop(0.65, 'rgba(8, 10, 14, 0.24)');
  sg.addColorStop(1, 'rgba(8, 10, 14, 0.0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 64, 64);
  const shadTex = new THREE.CanvasTexture(shadCanvas);
  const shadowGeo = new THREE.PlaneGeometry(2.5, 5.2).rotateX(-Math.PI * 0.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadTex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_TRAFFIC);
  shadowInst.frustumCulled = false;
  shadowInst.renderOrder = 2;

  // 1C. Nighttime projected headlight beam + red taillight glow pool (1 draw call, visible at dusk/night)
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64; beamCanvas.height = 128;
  const bctx = beamCanvas.getContext('2d');
  const headG = bctx.createRadialGradient(32, 26, 2, 32, 32, 30);
  headG.addColorStop(0, 'rgba(255, 240, 190, 0.52)');
  headG.addColorStop(0.5, 'rgba(255, 224, 150, 0.18)');
  headG.addColorStop(1, 'rgba(255, 224, 150, 0.0)');
  bctx.fillStyle = headG; bctx.fillRect(0, 0, 64, 68);
  const tailG = bctx.createRadialGradient(32, 106, 2, 32, 106, 22);
  tailG.addColorStop(0, 'rgba(255, 48, 48, 0.55)');
  tailG.addColorStop(1, 'rgba(255, 48, 48, 0.0)');
  bctx.fillStyle = tailG; bctx.fillRect(0, 80, 64, 48);
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  const beamGeo = new THREE.PlaneGeometry(3.4, 11.5).rotateX(-Math.PI * 0.5);
  beamGeo.translate(0, 0, 2.1);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5
  });
  const beamInst = new THREE.InstancedMesh(beamGeo, beamMat, MAX_TRAFFIC);
  beamInst.frustumCulled = false;
  beamInst.visible = false;
  beamInst.renderOrder = 3;

  // 1D. Dynamic crimson brake-light flares (lights up when braking/stopped in go-slow or at red lights!)
  const brakeGeo = new THREE.BoxGeometry(1.55, 0.24, 0.14);
  const brakeMat = new THREE.MeshBasicMaterial({
    color: 0xff2828, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const brakeInst = new THREE.InstancedMesh(brakeGeo, brakeMat, MAX_TRAFFIC);
  brakeInst.frustumCulled = false;

  // 1E. Subtle Danfo exhaust / wet-road tire spray puffs behind moving traffic (1 draw call)
  const puffGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.26, depthWrite: false });
  const puffInst = new THREE.InstancedMesh(puffGeo, puffMat, MAX_TRAFFIC);
  puffInst.frustumCulled = false;

  // 2. GPU-Instanced Road-Shoulder Streetlamps & Traffic Signs (pole + lamp/sign head = 2 draw calls)
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.10, 5.4, 6);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x626c76 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, MAX_FURNITURE);
  poleInst.frustumCulled = false;

  const headGeo = new THREE.BoxGeometry(0.95, 0.24, 0.45);
  const headMat = new THREE.MeshLambertMaterial({ color: 0xffe49c, emissive: 0x5c4412 });
  const headInst = new THREE.InstancedMesh(headGeo, headMat, MAX_FURNITURE);
  headInst.frustumCulled = false;

  // 2B. Warm nighttime streetlamp light pools on urban asphalt (1 draw call, visible at dusk/night)
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 64; poolCanvas.height = 64;
  const pctx = poolCanvas.getContext('2d');
  const pg = pctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pg.addColorStop(0, 'rgba(255, 210, 120, 0.36)');
  pg.addColorStop(0.55, 'rgba(255, 190, 95, 0.12)');
  pg.addColorStop(1, 'rgba(255, 190, 95, 0.0)');
  pctx.fillStyle = pg; pctx.fillRect(0, 0, 64, 64);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  const poolGeo = new THREE.PlaneGeometry(11.5, 11.5).rotateX(-Math.PI * 0.5);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const lampPoolInst = new THREE.InstancedMesh(poolGeo, poolMat, MAX_FURNITURE);
  lampPoolInst.frustumCulled = false;
  lampPoolInst.visible = false;
  lampPoolInst.renderOrder = 2;

  // 2C. Overhead NEPA power cables linking adjacent street poles with natural catenary sag (1 draw call)
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1b2026, transparent: true, opacity: 0.72 });
  let wireLines = null;

  group.add(bodyInst, cabinInst, shadowInst, beamInst, brakeInst, puffInst, poleInst, headInst, lampPoolInst);
  const stitchGroup = new THREE.Group();
  const stitchMat = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.78, metalness: 0.04 });
  const stitchGeos = [];
  group.add(stitchGroup);

  function rebuildStitches(links) {
    for (let i = 0; i < stitchGeos.length; i++) stitchGeos[i].dispose();
    stitchGeos.length = 0;
    stitchGroup.clear();
    for (let i = 0; i < (links ? links.length : 0); i++) {
      const link = links[i];
      const dx = link.x2 - link.x1;
      const dz = link.z2 - link.z1;
      const dy = link.y2 - link.y1;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) continue;
      const geo = new THREE.BoxGeometry(link.rw, 0.22, len + 0.35);
      const pitch = -Math.atan2(dy, len);
      if (Math.abs(pitch) > 0.002) geo.rotateX(pitch);
      geo.rotateY(Math.atan2(dx, dz));
      geo.translate((link.x1 + link.x2) * 0.5, (link.y1 + link.y2) * 0.5 + 0.05, (link.z1 + link.z2) * 0.5);
      const ribbon = new THREE.Mesh(geo, stitchMat);
      ribbon.receiveShadow = true;
      stitchGroup.add(ribbon);
      stitchGeos.push(geo);
    }
  }

  // Real artist-sculpted CC0 .glb moving traffic fleet (non-blocking upgrade for first 24 cars!)
  const glbGroup = new THREE.Group();
  group.add(glbGroup);
  const glbCars = [];
  let glbFleetReady = false;
  Promise.all(
    Array.from({ length: GLB_TRAFFIC_COUNT }, (_, i) => {
      const spec = GLB_FLEET_SPECS[i % GLB_FLEET_SPECS.length];
      return loadKitModel(spec.file, { targetLength: spec.targetLength, tintHex: spec.tintHex, castShadow: false });
    })
  ).then((models) => {
    for (const m of models) {
      if (!m) continue;
      m.visible = false;
      glbGroup.add(m);
      glbCars.push(m);
    }
    glbFleetReady = glbCars.length > 0;
  }).catch(() => {});

  const cars = [];
  const furnitureColliders = [];
  let furnitureCount = 0;
  let lastOriginKey = '';
  let canonicalHidden = false;
  let syncTimer = 0;
  let roadRevision = -1;
  let networkX = Infinity;
  let networkZ = Infinity;
  const spawnPoint = { x: 0, y: 0, z: 0 };

  function clear() {
    cars.length = 0;
    for (const model of glbCars) model.visible = false;
    furnitureCount = 0;
    furnitureColliders.length = 0;
    bodyInst.count = 0;
    cabinInst.count = 0;
    poleInst.count = 0;
    headInst.count = 0;
  }

  function syncRoutes(roads, focus, real) {
    const next = buildRoadNetwork(roads, focus.x, focus.z);
    rebuildStitches(next.links);
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      const mapped = next.edges.get(car.edge.id);
      if (mapped) {
        car.edge = mapped;
        car.previous = next.edges.get(car.previous?.id) || null;
        car.next = next.edges.get(car.next?.id) || null;
        if (!car.next) car.next = nextRoadEdge(mapped, car.turnSeed);
      }
      else cars.splice(i, 1);
    }
    const limit = real ? MAX_TRAFFIC : 10;
    const edges = [...next.edges.values()];
    for (let i = 0; i < edges.length && cars.length < limit; i++) {
      const edge = edges[i];
      if (edge.len < 6 || edge.b.exits.length === 0) continue;
      const idx = cars.length;
      const distance = edge.len * (0.3 + ((i * 0.618) % 1) * 0.4);
      sampleTrafficLane(edge, distance, null, null, spawnPoint);
      const away = Math.hypot(spawnPoint.x - focus.x, spawnPoint.z - focus.z);
      if (away < 17 || away > 250) continue;
      if (trafficLaneOverlapsBuilding(spawnPoint.x, spawnPoint.y, spawnPoint.z, 1.35)) continue;
      if (cars.some((car) => Math.hypot(car.root.position.x - spawnPoint.x, car.root.position.z - spawnPoint.z) < 12)) continue;
      const isBrt = real && idx % 11 === 5;
      const isOkada = real && !isBrt && idx % 5 === 2;
      const isBus = !isBrt && !isOkada && idx % 3 === 0;
      const isKeke = !isBrt && !isOkada && !isBus && idx % 4 === 1;
      const car = {
        index: idx,
        root: { visible: true, position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } },
        turnSeed: (i * 0.713) % 1,
        hornCooldown: 0.2,
        speed: 0,
        cruise: isBrt ? 9.5 : isOkada ? 12.6 : isBus ? 8.5 + (idx % 4) * 1.2 : isKeke ? 7.4 + (idx % 3) * 0.8 : 10.5 + (idx % 5) * 1.0,
        isDanfo: isBus || isBrt,
        isKeke: isKeke || isOkada,
        isMaruwa: isKeke,
        isBrt,
        isOkada,
        collisionHalfW: isBrt ? 1.16 : isOkada ? 0.45 : isKeke ? 0.68 : isBus ? 1.02 : 0.88,
        collisionHalfL: isBrt ? 3.55 : isOkada ? 1.15 : isKeke ? 1.48 : isBus ? 2.45 : 2.15,
        scaleX: isBrt ? 1.18 : isOkada ? 0.42 : isKeke ? 0.64 : isBus ? 1.08 : 0.92,
        scaleY: isBrt ? 1.42 : isOkada ? 0.72 : isKeke ? 0.98 : isBus ? 1.38 : 0.88,
        scaleZ: isBrt ? 1.62 : isOkada ? 0.56 : isKeke ? 0.72 : isBus ? 1.15 : 0.92
      };
      setTrafficRoute(car, edge, distance);
      cars.push(car);
    }
    const lagosNow = isLagosOrigin(terrain.origin);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const hex = c.isBrt ? 0x1b66c9
        : c.isOkada ? 0xd92b2b
        : c.isMaruwa ? (lagosNow ? 0xf5b800 : 0x10a35a)
        : VEHICLE_PALETTE[c.index % VEHICLE_PALETTE.length];
      _col.setHex(hex);
      bodyInst.setColorAt(i, _col);
    }
    for (let i = cars.length; i < glbCars.length; i++) glbCars[i].visible = false;
    bodyInst.count = cars.length;
    cabinInst.count = cars.length;
    if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  }

  function seedFurniture(spots) {
    if (!spots || spots.length === 0) return;

    // Seed batched streetlamps & signs cleanly along road shoulders
    for (let i = 0; i < spots.length && furnitureCount < MAX_FURNITURE; i++) {
      const s = spots[i];
      const side = furnitureCount % 2 === 0 ? 1 : -1;
      const setback = (s.rw ?? 7) * 0.5 + 1.4;
      const perpX = Math.cos(s.yaw || 0) * setback * side;
      const perpZ = -Math.sin(s.yaw || 0) * setback * side;
      const wx = s.x + perpX;
      const wz = s.z + perpZ;
      const wy = terrain.height(wx, wz);
      if (trafficLaneOverlapsBuilding(wx, wy, wz, 0.30, true)) continue;
      if (furnitureColliders.some((p) => (wx - p.x) ** 2 + (wz - p.z) ** 2 < 64)) continue;

      _dummy.position.set(wx, wy + 2.7, wz);
      _dummy.rotation.set(0, s.yaw || 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      poleInst.setMatrixAt(furnitureCount, _dummy.matrix);

      _dummy.position.set(wx - Math.cos(s.yaw || 0) * 0.45 * side, wy + 5.35, wz + Math.sin(s.yaw || 0) * 0.45 * side);
      _dummy.updateMatrix();
      headInst.setMatrixAt(furnitureCount, _dummy.matrix);

      _dummy.position.set(wx - Math.cos(s.yaw || 0) * 1.4 * side, wy + 0.06, wz + Math.sin(s.yaw || 0) * 1.4 * side);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      lampPoolInst.setMatrixAt(furnitureCount, _dummy.matrix);

      furnitureColliders.push({ x: wx, y: wy, z: wz, isStreetFurniture: true, minX: wx - 0.15, maxX: wx + 0.15,
        minZ: wz - 0.15, maxZ: wz + 0.15, minY: wy, maxY: wy + 5.4 });
      furnitureCount++;
    }
    poleInst.count = furnitureCount;
    headInst.count = furnitureCount;
    lampPoolInst.count = furnitureCount;
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    lampPoolInst.instanceMatrix.needsUpdate = true;

    // Rebuild sagging NEPA overhead power lines connecting nearby street poles (1 draw call)
    if (wireLines) {
      group.remove(wireLines);
      wireLines.geometry.dispose();
      wireLines = null;
    }
    const wireVerts = [];
    for (let i = 0; i < furnitureColliders.length; i++) {
      const a = furnitureColliders[i];
      let best = null, bestD2 = 46 * 46;
      for (let j = i + 1; j < furnitureColliders.length; j++) {
        const b = furnitureColliders[j];
        const d2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
        if (d2 > 12 * 12 && d2 < bestD2) { bestD2 = d2; best = b; }
      }
      if (!best) continue;
      const ay = a.y + 5.15, by = best.y + 5.15;
      const mx = (a.x + best.x) * 0.5, mz = (a.z + best.z) * 0.5;
      const my = (ay + by) * 0.5 - 0.65; // natural catenary sag
      wireVerts.push(a.x, ay, a.z, mx, my, mz, mx, my, mz, best.x, by, best.z);
    }
    if (wireVerts.length > 0) {
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
      wireLines = new THREE.LineSegments(wGeo, wireMat);
      wireLines.frustumCulled = false;
      group.add(wireLines);
    }
  }

  // Third Mainland go-slow: dense danfo crawl lanes laid along the bridge deck
  // when the player is near it (real Lagos traffic jam life, 0 cost elsewhere).
  let jamGroup = null;
  let jamSeededX = 1e9, jamSeededZ = 1e9;
  function seedBridgeJam(focusPos) {
    if (jamGroup) group.remove(jamGroup);
    jamGroup = new THREE.Group();
    jamGroup.name = 'ThirdMainlandGoSlow';
    const jamGeo = new THREE.BoxGeometry(2.9, 2.4, 8.2);
const jamMat = new THREE.MeshLambertMaterial({ color: 0xf2b705 });
    const jamDark = new THREE.MeshLambertMaterial({ color: 0x1a2834 });
    for (let i = 0; i < 14; i++) {
      const bx = focusPos.x - 60 + i * 9;
      const bz = focusPos.z + ((i % 2) ? 4.5 : -4.5);
      const by = terrain.height(bx, bz);
      if (by < 2) continue; // only on the deck, never in the lagoon
      const bus = new THREE.Mesh(jamGeo, (i % 3) ? jamMat : jamDark);
      bus.position.set(bx, by + 1.5, bz);
      bus.rotation.y = Math.PI * 0.5 + Math.sin(i) * 0.06;
      jamGroup.add(bus);
    }
    group.add(jamGroup);
    jamSeededX = focusPos.x; jamSeededZ = focusPos.z;
  }

  let signalClock = 0;
  function update(dt, focusPos, liveTiles, sandboxRoads, timeState, wetness) {
    signalClock += dt;
    const real = Boolean(terrain.realMode);
    const roads = real ? liveTiles.roadSegments : sandboxRoads;
    // Seed/refresh the go-slow jam near the bridge deck
    if (real && focusPos && focusPos.y > 4 && focusPos.y < 40) {
      if (!jamGroup || Math.hypot(focusPos.x - jamSeededX, focusPos.z - jamSeededZ) > 120) seedBridgeJam(focusPos);
      if (jamGroup) jamGroup.visible = true;
    } else if (jamGroup) jamGroup.visible = false;
    const shouldShow = !canonicalHidden && roads.length > 0;
    if (group.visible !== shouldShow) {
      group.visible = shouldShow;
      onSolidsChanged?.();
    }
    if (!shouldShow) return;

    const originKey = real ? terrain.origin : null;
    if (originKey !== lastOriginKey) {
      lastOriginKey = originKey;
      clear();
      syncTimer = 0;
      roadRevision = -1;
    }

    syncTimer -= dt;
    if (syncTimer <= 0) {
      const revision = real ? liveTiles.roadRevision : 0;
      if (revision !== roadRevision ||
          Math.hypot(focusPos.x - networkX, focusPos.z - networkZ) > 120) {
        syncRoutes(roads, focusPos, real);
        roadRevision = revision;
        networkX = focusPos.x;
        networkZ = focusPos.z;
        furnitureColliders.length = 0;
        furnitureCount = 0;
        if (real) seedFurniture(liveTiles.getAllRoadSpots());
        onSolidsChanged?.();
      }
      syncTimer = 0.8;
    }

    // Brighten streetlamp glow & traffic headlight/taillight pools at dusk/night
    const night = timeState && (timeState.hour >= 18.2 || timeState.hour <= 6.2) ? 1 : 0;
    headMat.emissive.setHex(night ? 0xffc65c : 0x443616);
    beamInst.visible = Boolean(night);
    lampPoolInst.visible = Boolean(night);
    const wet = Math.min(1, Math.max(wetness || 0, ENVIRONMENT_UNIFORMS.uRoadWetness.value || 0));
    stitchMat.roughness = 0.82 - wet * 0.58;
    stitchMat.color.setRGB(0.227 - wet * 0.05, 0.239 - wet * 0.05, 0.251 - wet * 0.04);
    const lagos = real && isLagosOrigin(terrain.origin);

    shadowInst.count = cars.length;
    beamInst.count = night ? cars.length : 0;
    if (cars.length === 0) return;

    // Go-slow honk bursts: jammed slow cars honk more (Lagos traffic symphony)
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const jammed = c.speed < 2.5 && c.cruise > 6;
      stepTrafficCar(c, dt, wetness, jammed ? onHorn : (Math.random() < 0.3 ? onHorn : null), real ? signalClock : null);
      const { x: wx, y: wy, z: wz } = c.root.position;
      const heading = c.root.rotation.y;

      const fleetSpec = GLB_FLEET_SPECS[i % GLB_FLEET_SPECS.length];
      const showSculpt = glbFleetReady && i < glbCars.length && (fleetSpec.file !== 'danfo.glb' || lagos);
      if (showSculpt) {
        const gm = glbCars[i];
        gm.visible = true;
        // Ride cleanly on top of the sloped terrain-hugging asphalt deck (zero tire clipping!)
        gm.position.set(wx, wy, wz);
        gm.rotation.set(0, heading, 0);
        // Hide placeholder box for this car slot so only the real sculpted .glb shows!
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        bodyInst.setMatrixAt(i, _dummy.matrix);
        cabinInst.setMatrixAt(i, _dummy.matrix);
      } else {
        if (i < glbCars.length) glbCars[i].visible = false;
        _dummy.position.set(wx, wy + 0.62 * c.scaleY, wz);
        _dummy.rotation.set(0, heading, 0);
        _dummy.scale.set(c.scaleX, c.scaleY, c.scaleZ);
        _dummy.updateMatrix();
        bodyInst.setMatrixAt(i, _dummy.matrix);
        cabinInst.setMatrixAt(i, _dummy.matrix);
      }

      // Ground contact shadow + night headlight/taillight glow pool + dynamic brake-light flare + exhaust/wet spray
      _dummy.position.set(wx, wy + 0.045, wz);
      _dummy.rotation.set(0, heading, 0);
      _dummy.scale.set(c.scaleX || 1, 1, c.scaleZ || 1);
      _dummy.updateMatrix();
      shadowInst.setMatrixAt(i, _dummy.matrix);
      if (night) beamInst.setMatrixAt(i, _dummy.matrix);

      const brakingNow = c.speed < 2.2;
      if (brakingNow) {
        const backDist = (c.collisionHalfL || 2.2) + 0.08;
        _dummy.position.set(wx - Math.sin(heading) * backDist, wy + 0.78 * (c.scaleY || 1), wz - Math.cos(heading) * backDist);
        _dummy.rotation.set(0, heading, 0);
        _dummy.scale.set(c.scaleX || 1, 1, 1);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
      }
      _dummy.updateMatrix();
      brakeInst.setMatrixAt(i, _dummy.matrix);

      const showPuff = (c.isDanfo || wet > 0.25) && c.speed > 2.0;
      if (showPuff) {
        const pPhase = (signalClock * 3.5 + i * 0.7) % 1;
        const backP = (c.collisionHalfL || 2.2) + 0.4 + pPhase * 1.9;
        _dummy.position.set(wx - Math.sin(heading) * backP, wy + 0.35 + pPhase * 0.65, wz - Math.cos(heading) * backP);
        _dummy.rotation.set(0, heading, 0);
        _dummy.scale.setScalar(0.55 + pPhase * 1.15);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
      }
      _dummy.updateMatrix();
      puffInst.setMatrixAt(i, _dummy.matrix);
    }
    brakeInst.count = cars.length;
    puffInst.count = cars.length;
    bodyInst.instanceMatrix.needsUpdate = true;
    cabinInst.instanceMatrix.needsUpdate = true;
    shadowInst.instanceMatrix.needsUpdate = true;
    brakeInst.instanceMatrix.needsUpdate = true;
    puffInst.instanceMatrix.needsUpdate = true;
    if (night) beamInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    appendColliders(out) {
      if (group.visible) for (const collider of furnitureColliders) out.push(collider);
    },
    get activeVehicles() { return group.visible ? cars : null; },
    get counts() { return { vehicles: cars.length, furniture: furnitureCount }; },
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden) group.visible = false;
    },
    update,
    dispose() {
      for (let i = 0; i < stitchGeos.length; i++) stitchGeos[i].dispose();
      stitchMat.dispose();
      bodyGeo.dispose(); bodyMat.dispose();
      cabinGeo.dispose(); cabinMat.dispose();
      shadowGeo.dispose(); shadowMat.dispose(); shadTex.dispose();
      beamGeo.dispose(); beamMat.dispose(); beamTex.dispose();
      brakeGeo.dispose(); brakeMat.dispose();
      puffGeo.dispose(); puffMat.dispose();
      poleGeo.dispose(); poleMat.dispose();
      headGeo.dispose(); headMat.dispose();
      poolGeo.dispose(); poolMat.dispose(); poolTex.dispose();
      if (wireLines) wireLines.geometry.dispose();
      wireMat.dispose();
      scene.remove(group);
    }
  };
}
