// Procedural Nigerian Roof Silhouettes & Rooftop Architectural Details (Milestone 2).
//
// Upgrades flat box buildings with:
//  - Hipped / pitched corrugated roofs for residential & suburban buildings (h <= 11m)
//  - Stepped tower setbacks, rooftop mechanical penthouses & GeePee-style water tanks (h > 11m)
// Merged directly into each tile's existing wallGeos / roofGeos (0 extra draw calls, 0 new materials).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash3, mulberry32 } from './terrain.mjs';
import { latLngToLocal } from './geo.mjs';

const _col = new THREE.Color();

function paintNonIndexed(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.uv) {
    const cnt = nonIdx.attributes.position.count;
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  _col.setHex(hex);
  const count = nonIdx.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = _col.r;
    arr[i * 3 + 1] = _col.g;
    arr[i * 3 + 2] = _col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return nonIdx;
}

/**
 * Appends a hipped/pitched roof (residential) OR rooftop parapet/penthouse/water tank (commercial)
 * directly into the tile's merged wallGeos & roofGeos arrays.
 * Returns true if a pitched roof replaced the flat cap, false if the caller should keep its flat roof.
 */
export function appendBuildingRoofDetails({
  cx,
  cz,
  w,
  d,
  gy,
  h,
  roofHex,
  wallHex,
  seedIdx,
  isLod0,
  isNorthSahel,
  forceGable,
  forceFlat,
  isLuxEstate = false,
  isLocalZone = false,
  wallGeos,
  roofGeos
}) {
  // 1. Pitched / hipped corrugated roofs + Nigerian front porch overhang on local houses across all 36 states
  if (forceFlat && !forceGable) { /* flat commercial slab: fall through to rooftop details */ }
  else if ((!isNorthSahel || forceGable) && h <= (forceGable ? 16 : 11.2) && w >= 4.2 && d >= 4.2 && w <= 34 && d <= 34 && (forceGable || seedIdx % 3 !== 0)) {
    const pitchH = Math.min(3.4, Math.max(1.3, Math.min(w, d) * 0.24));
    const hip = new THREE.ConeGeometry(0.72, pitchH, 4, 1);
    hip.rotateY(Math.PI * 0.25);
    hip.scale(w + 0.72, 1, d + 0.72);
    hip.translate(cx, gy + h + pitchH * 0.5 - 0.15, cz);
    roofGeos.push(paintNonIndexed(hip, roofHex));
    // Clean fascia trim + Nigerian local verandah porch with pillars & roadside kiosk on local houses
    if (isLod0 && w >= 5.5 && d >= 5.5) {
      const eaves = new THREE.BoxGeometry(w + 0.55, 0.28, d + 0.55);
      eaves.translate(cx, gy + h - 0.08, cz);
      wallGeos.push(paintNonIndexed(eaves, isLocalZone ? 0xd9cbb4 : 0xf2eee6));
      const porchW = Math.min(w * 0.56, 5.8);
      const porch = new THREE.BoxGeometry(porchW, 0.22, 1.65);
      porch.translate(cx, gy + 2.95, cz + d * 0.5 + 0.72);
      roofGeos.push(paintNonIndexed(porch, isLocalZone ? 0x7c3e26 : roofHex));
      if (isLocalZone) {
        // Authentic local concrete verandah step + twin timber porch pillars + wooden kiosk stall
        const step = new THREE.BoxGeometry(porchW + 0.4, 0.35, 1.7);
        step.translate(cx, gy + 0.18, cz + d * 0.5 + 0.75);
        wallGeos.push(paintNonIndexed(step, 0x9a948c));
        for (const px of [-porchW * 0.42, porchW * 0.42]) {
          const post = new THREE.BoxGeometry(0.18, 2.75, 0.18);
          post.translate(cx + px, gy + 1.55, cz + d * 0.5 + 1.42);
          wallGeos.push(paintNonIndexed(post, 0x5c3d24));
        }
      }
    }
    return true;
  }

  // 1A. Modern Nigerian parapet bungalow/duplex finish for flat-roofed local residential buildings
  if (!forceFlat && !isLuxEstate && h <= 11.2 && w >= 5.0 && d >= 5.0 && w <= 32 && d <= 32) {
    const parapet = new THREE.BoxGeometry(w + 0.42, 0.75, d + 0.42);
    parapet.translate(cx, gy + h + 0.22, cz);
    wallGeos.push(paintNonIndexed(parapet, 0xf2eee6));
    if (isLod0 && h >= 5.4) {
      const ledge = new THREE.BoxGeometry(w + 0.48, 0.28, d + 0.48);
      ledge.translate(cx, gy + 3.25, cz);
      wallGeos.push(paintNonIndexed(ledge, 0xe8e2d5));
    }
  }

  // 1B. Ultra-Luxury Estate Villas (Banana Island / Ikoyi / VI / Lekki Ph1 / Maitama / PH GRA):
  // crisp white & charcoal architectural framing, cantilevered glass balconies + rooftop sky-pergola
  if (isLuxEstate && w >= 6 && d >= 6 && w <= 42 && d <= 42) {
    const lip = new THREE.BoxGeometry(w + 0.45, 1.15, d + 0.45);
    lip.translate(cx, gy + h + 0.38, cz);
    roofGeos.push(paintNonIndexed(lip, 0xf8f6f0));
    const darkTrim = new THREE.BoxGeometry(w + 0.55, 0.28, d + 0.55);
    darkTrim.translate(cx, gy + h - 0.12, cz);
    wallGeos.push(paintNonIndexed(darkTrim, 0x262e38));
    if (!isLod0 || h < 6) return true;
    const balconyWidth = Math.min(w * 0.68, 10.5);
    const balconyDepth = Math.min(d * 0.42, 3.6);
    const slab = new THREE.BoxGeometry(balconyWidth, 0.42, balconyDepth);
    slab.translate(cx, gy + h * 0.62, cz + d * 0.5 + balconyDepth / 2 - 0.25);
    wallGeos.push(paintNonIndexed(slab, 0xf5f3ee));
    const rail = new THREE.BoxGeometry(balconyWidth, 0.85, 0.14);
    rail.translate(cx, gy + h * 0.62 + 0.62, cz + d * 0.5 + balconyDepth - 0.32);
    roofGeos.push(paintNonIndexed(rail, 0x7ec2e6));
    // Rooftop luxury pergola terrace
    const perg = new THREE.BoxGeometry(w * 0.55, 0.22, d * 0.45);
    perg.translate(cx, gy + h + 3.2, cz);
    wallGeos.push(paintNonIndexed(perg, 0x2a313b));
    return true;
  }

  // 2A. Flashy modern glass skyscraper crown + stepped aluminum sky-deck + spire on ALL tall towers (h >= 24m)
  if (h >= 24.0 && w >= 8.0 && d >= 8.0) {
    const cw = Math.min(w * 0.74, 18);
    const cd = Math.min(d * 0.74, 18);
    const ch = Math.min(9.5, Math.max(4.0, h * 0.14));
    const crownBand = new THREE.BoxGeometry(w + 0.65, 1.0, d + 0.65);
    crownBand.translate(cx, gy + h - 0.3, cz);
    wallGeos.push(paintNonIndexed(crownBand, 0xdce4ec));
    const upperGlass = new THREE.BoxGeometry(cw, ch, cd);
    upperGlass.translate(cx, gy + h + ch * 0.5, cz);
    roofGeos.push(paintNonIndexed(upperGlass, seedIdx % 2 === 0 ? 0x2a668a : 0x245675));
    const topCap = new THREE.BoxGeometry(cw + 0.6, 0.75, cd + 0.6);
    topCap.translate(cx, gy + h + ch + 0.35, cz);
    wallGeos.push(paintNonIndexed(topCap, 0xe8edf2));
    const spireH = Math.min(18, Math.max(7, h * 0.22));
    const spire = new THREE.CylinderGeometry(0.08, 0.32, spireH, 6);
    spire.translate(cx, gy + h + ch + 0.7 + spireH * 0.5, cz);
    roofGeos.push(paintNonIndexed(spire, 0xd4dde6));
    const beacon = new THREE.BoxGeometry(0.85, 0.85, 0.85);
    beacon.translate(cx, gy + h + ch + 0.7 + spireH + 0.4, cz);
    roofGeos.push(paintNonIndexed(beacon, 0xe83b2e));
    return false;
  }

  // 2. Commercial / mid-rise / skyscraper rooftop details at LOD0 (penthouse, GeePee tank, AC units, DStv dish, antennas)
  if (isLod0 && h > 6.8 && w >= 6.0 && d >= 6.0) {
    const style = seedIdx % 3;
    if (style === 0 && h > 11.2) {
      // Stepped upper mechanical penthouse / elevator core + twin rooftop masts
      const pw = Math.min(w * 0.52, 12);
      const pd = Math.min(d * 0.52, 12);
      const ph = Math.min(4.2, Math.max(2.2, h * 0.11));
      const core = new THREE.BoxGeometry(pw, ph, pd);
      core.translate(cx, gy + h + ph * 0.5 - 0.1, cz);
      roofGeos.push(paintNonIndexed(core, 0xd8d2c6));
      const cap = new THREE.BoxGeometry(pw + 0.3, 0.35, pd + 0.3);
      cap.translate(cx, gy + h + ph, cz);
      roofGeos.push(paintNonIndexed(cap, roofHex));
      const mast = new THREE.CylinderGeometry(0.06, 0.09, 4.4, 5);
      mast.translate(cx + pw * 0.32, gy + h + ph + 2.2, cz - pd * 0.28);
      roofGeos.push(paintNonIndexed(mast, 0x9aa3ad));
    } else if (style === 1 || h <= 11.2) {
      // Iconic Nigerian overhead GeePee water tank on steel stand + twin AC condensers + DStv dish
      const stand = new THREE.BoxGeometry(1.4, 0.85, 1.4);
      stand.translate(cx + w * 0.22, gy + h + 0.42, cz - d * 0.18);
      roofGeos.push(paintNonIndexed(stand, 0x3b4048));
      const tank = new THREE.CylinderGeometry(0.85, 0.85, 1.85, 8);
      tank.translate(cx + w * 0.22, gy + h + 1.72, cz - d * 0.18);
      roofGeos.push(paintNonIndexed(tank, seedIdx % 2 === 0 ? 0x1d4e89 : 0x22272c));
      const ac = new THREE.BoxGeometry(1.9, 0.95, 1.25);
      ac.translate(cx - w * 0.2, gy + h + 0.48, cz + d * 0.18);
      roofGeos.push(paintNonIndexed(ac, 0xd4dbe0));
      // Tilted DStv satellite dish on rooftop corner
      const dish = new THREE.CylinderGeometry(0.55, 0.08, 0.16, 8);
      dish.rotateX(0.68);
      dish.rotateY((seedIdx % 4) * 1.1);
      dish.translate(cx - w * 0.28, gy + h + 0.72, cz - d * 0.24);
      roofGeos.push(paintNonIndexed(dish, 0xe8edf2));
    } else {
      // Raised concrete rooftop parapet lip + rooftop AC bank
      const lip = new THREE.BoxGeometry(w + 0.2, 0.85, d + 0.2);
      lip.translate(cx, gy + h + 0.25, cz);
      roofGeos.push(paintNonIndexed(lip, 0xd6cfc2));
      const acBank = new THREE.BoxGeometry(2.4, 0.9, 1.4);
      acBank.translate(cx + w * 0.18, gy + h + 0.45, cz);
      roofGeos.push(paintNonIndexed(acBank, 0xcbd3da));
    }
  }

  // 3. Multi-storey Overture building structural cornice + balcony band & Lagos shopfront awning (0 extra draw calls)
  if (isLod0 && !isLuxEstate && h >= 9.0 && w >= 6.5 && d >= 6.5 && w <= 36 && d <= 36) {
    const cornice = new THREE.BoxGeometry(w + 0.52, 0.36, d + 0.52);
    cornice.translate(cx, gy + h * 0.52, cz);
    wallGeos.push(paintNonIndexed(cornice, 0xede8dc));
    if (h >= 15.0) {
      const upperCornice = new THREE.BoxGeometry(w + 0.52, 0.36, d + 0.52);
      upperCornice.translate(cx, gy + h * 0.78, cz);
      wallGeos.push(paintNonIndexed(upperCornice, 0xede8dc));
    }
  }
  if (isLod0 && !isLuxEstate && h >= 5.2 && w >= 6.0 && d >= 6.0 && w <= 34 && d <= 34 && seedIdx % 2 === 0) {
    const awningColors = [0x0e7c47, 0x1a5ca3, 0xd97706, 0xb91c1c, 0x1565c0];
    const awningHex = awningColors[seedIdx % awningColors.length];
    const awW = Math.min(w * 0.78, 12);
    const awning = new THREE.BoxGeometry(awW, 0.16, 1.95);
    awning.rotateX(0.24);
    awning.translate(cx, gy + 3.25, cz + d * 0.5 + 0.85);
    roofGeos.push(paintNonIndexed(awning, awningHex));
    // White stripe accent & shop signboard fascia above awning
    const fascia = new THREE.BoxGeometry(awW * 0.92, 0.62, 0.22);
    fascia.translate(cx, gy + 3.88, cz + d * 0.5 + 0.14);
    roofGeos.push(paintNonIndexed(fascia, 0xf4f6f8));
  }

  return false;
}

function makeCanopyGeometry(palm) {
  if (!palm) {
    const shapes = [];
    for (const [x, y, z, size] of [[0, 3.8, 0, 1.60], [-1.0, 3.3, 0.7, 1.20],
      [1.15, 3.52, -0.32, 1.32], [0.3, 3.62, 1.10, 1.18], [-0.62, 3.29, -1.10, 1.19]]) {
      const crown = new THREE.IcosahedronGeometry(size, 1);
      crown.scale(1.13, 0.73, 0.96);
      crown.translate(x, y, z);
      shapes.push(crown);
    }
    const merged = mergeGeometries(shapes);
    for (const shape of shapes) shape.dispose();
    return merged;
  }
  const positions = [], uvs = [], indices = [];
  for (let frond = 0; frond < 9; frond++) {
    const a = frond * 2.39996;
    const dx = Math.cos(a), dz = Math.sin(a);
    const start = positions.length / 3;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const length = t * (2.6 + (frond % 3) * 0.24);
      const width = Math.sin(Math.PI * t) * 0.38 + 0.012;
      const y = 6.34 + Math.sin(Math.PI * t) * (0.48 + (frond % 4) * 0.18) - t * t * 0.98;
      for (const side of [-1, 0, 1]) {
        positions.push(dx * length - dz * width * side, y - Math.abs(side) * width * 0.34, dz * length + dx * width * side);
        uvs.push(t, (side + 1) * 0.5);
      }
      if (k < 6) {
        const i = start + k * 3;
        indices.push(i, i + 1, i + 3, i + 1, i + 4, i + 3,
          i + 1, i + 2, i + 4, i + 2, i + 5, i + 4);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const back = geo.clone();
  for (let i = 0; i < indices.length; i += 3) {
    back.index.array[i + 1] = indices[i + 2];
    back.index.array[i + 2] = indices[i + 1];
  }
  back.computeVertexNormals();
  const canopy = mergeGeometries([geo, back]);
  geo.dispose();
  back.dispose();
  return canopy;
}

/** Builds park/landcover-weighted instanced trees & coconut palms for a live tile (2 draw calls). */
export function appendTileVegetation({
  tx, ty, layers, bounds, origin, elevation, biome, lagosDist,
  tileColliders, roadSegments, waterBoxes, tileCoordToLocal, trunkMat, canopyMat, maxTrees, tileGroup
}) {
  if (maxTrees <= 0) return;
  const rng = mulberry32(hash3(20261121, tx, ty));
  const isPalm = Boolean(lagosDist && lagosDist.palms);
  const trunkGeo = isPalm
    ? new THREE.CylinderGeometry(0.14, 0.26, 6.4, 6)
    : new THREE.CylinderGeometry(0.22, 0.34, 2.9, 6);
  trunkGeo.translate(0, isPalm ? 3.2 : 1.45, 0);
  const canopyGeo = makeCanopyGeometry(isPalm);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, maxTrees);
  const _dummy = new THREE.Object3D();
  const _tCol = new THREE.Color(biome.tree);
  let tCount = 0;

  const parkBoxes = [];
  for (const pLayer of [layers.park, layers.landcover]) {
    if (!pLayer || !pLayer.features) continue;
    const pExt = pLayer.extent || 4096;
    for (const f of pLayer.features) {
      for (const ring of f.paths) {
        if (ring.length < 6) continue;
        let pMinX = Infinity, pMaxX = -Infinity, pMinZ = Infinity, pMaxZ = -Infinity;
        for (let ri = 0; ri < ring.length; ri += 2) {
          const pt = tileCoordToLocal(ring[ri], ring[ri + 1], pExt, bounds, origin);
          if (pt.x < pMinX) pMinX = pt.x; if (pt.x > pMaxX) pMaxX = pt.x;
          if (pt.z < pMinZ) pMinZ = pt.z; if (pt.z > pMaxZ) pMaxZ = pt.z;
        }
        if (pMaxX - pMinX > 12 && pMaxZ - pMinZ > 12) parkBoxes.push({ minX: pMinX, maxX: pMaxX, minZ: pMinZ, maxZ: pMaxZ });
      }
    }
  }
  const spanX = latLngToLocal(bounds.north, bounds.east, origin).x - latLngToLocal(bounds.north, bounds.west, origin).x;
  const basePt = latLngToLocal(bounds.north, bounds.west, origin);
  const spanZ = latLngToLocal(bounds.south, bounds.west, origin).z - basePt.z;

  for (let i = 0; i < maxTrees * 2 && tCount < maxTrees; i++) {
    let wx, wz;
    if (parkBoxes.length > 0 && tCount < maxTrees * 0.45) {
      const pb = parkBoxes[i % parkBoxes.length];
      wx = pb.minX + rng() * (pb.maxX - pb.minX);
      wz = pb.minZ + rng() * (pb.maxZ - pb.minZ);
    } else {
      wx = basePt.x + rng() * spanX;
      wz = basePt.z + rng() * spanZ;
    }
    let hit = false;
    for (let c = 0; c < tileColliders.length; c++) {
      const b = tileColliders[c];
      if (wx > b.minX - 2.0 && wx < b.maxX + 2.0 && wz > b.minZ - 2.0 && wz < b.maxZ + 2.0) {
        hit = true;
        break;
      }
    }
    if (hit) continue;
    if (waterBoxes.some((box) => wx > box.minX && wx < box.maxX && wz > box.minZ && wz < box.maxZ)) continue;
    for (const road of roadSegments) {
      const dx = road.x2 - road.x1, dz = road.z2 - road.z1;
      const t = THREE.MathUtils.clamp(((wx - road.x1) * dx + (wz - road.z1) * dz) / (dx * dx + dz * dz), 0, 1);
      const clearance = road.rw * 0.5 + (isPalm ? 1 : 1.7);
      if ((wx - road.x1 - dx * t) ** 2 + (wz - road.z1 - dz * t) ** 2 < clearance ** 2) {
        hit = true;
        break;
      }
    }
    if (hit) continue;
    const wy = elevation.height(wx, wz);
    if (wy < -1.5) continue;
    _dummy.position.set(wx, wy, wz);
    _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    _dummy.scale.setScalar(0.8 + rng() * 0.8);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(tCount, _dummy.matrix);
    canopyInst.setMatrixAt(tCount, _dummy.matrix);
    canopyInst.setColorAt(tCount, _tCol);
    const radius = _dummy.scale.x * (isPalm ? 0.26 : 0.34);
    tileColliders.push({ minX: wx - radius, maxX: wx + radius, minZ: wz - radius, maxZ: wz + radius,
      minY: wy, maxY: wy + _dummy.scale.y * (isPalm ? 6.4 : 2.9) });
    tCount++;
  }
  trunkInst.count = tCount;
  canopyInst.count = tCount;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  tileGroup.add(trunkInst, canopyInst);
}
