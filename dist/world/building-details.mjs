// Procedural Nigerian Roof Silhouettes & Rooftop Architectural Details (Milestone 2).
//
// Upgrades flat box buildings with:
//  - Hipped / pitched corrugated roofs for residential & suburban buildings (h <= 11m)
//  - Stepped tower setbacks, rooftop mechanical penthouses & GeePee-style water tanks (h > 11m)
// Merged directly into each tile's existing wallGeos / roofGeos (0 extra draw calls, 0 new materials).

import * as THREE from 'three';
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
  wallGeos,
  roofGeos
}) {
  // 1. Pitched / hipped corrugated roofs on residential buildings (except flat-roof Sahelian north)
  if (!isNorthSahel && h <= 11.2 && w >= 4.2 && d >= 4.2 && w <= 34 && d <= 34 && (seedIdx % 3 !== 0)) {
    const pitchH = Math.min(3.4, Math.max(1.3, Math.min(w, d) * 0.24));
    const hip = new THREE.ConeGeometry(0.72, pitchH, 4, 1);
    hip.rotateY(Math.PI * 0.25);
    hip.scale(w + 0.55, 1, d + 0.55);
    hip.translate(cx, gy + h + pitchH * 0.5 - 0.15, cz);
    roofGeos.push(paintNonIndexed(hip, roofHex));
    return true;
  }

  // 2. Commercial / mid-rise / skyscraper rooftop details at LOD0 (penthouse, setback, or water tank)
  if (isLod0 && h > 11.2 && w >= 6.5 && d >= 6.5) {
    const style = seedIdx % 3;
    if (style === 0) {
      // Stepped upper mechanical penthouse / elevator core
      const pw = Math.min(w * 0.52, 12);
      const pd = Math.min(d * 0.52, 12);
      const ph = Math.min(4.2, Math.max(2.2, h * 0.11));
      const core = new THREE.BoxGeometry(pw, ph, pd);
      core.translate(cx, gy + h + ph * 0.5 - 0.1, cz);
      roofGeos.push(paintNonIndexed(core, 0xd8d2c6));
      const cap = new THREE.BoxGeometry(pw + 0.3, 0.35, pd + 0.3);
      cap.translate(cx, gy + h + ph, cz);
      roofGeos.push(paintNonIndexed(cap, roofHex));
    } else if (style === 1) {
      // Iconic Nigerian overhead water tank (GeePee-style black/blue cylinder) + AC chiller box
      const tank = new THREE.CylinderGeometry(0.85, 0.85, 1.9, 8);
      tank.translate(cx + w * 0.22, gy + h + 0.95, cz - d * 0.18);
      roofGeos.push(paintNonIndexed(tank, seedIdx % 2 === 0 ? 0x1d4e89 : 0x22272c));
      const ac = new THREE.BoxGeometry(2.1, 1.0, 1.5);
      ac.translate(cx - w * 0.2, gy + h + 0.5, cz + d * 0.18);
      roofGeos.push(paintNonIndexed(ac, 0xd4dbe0));
    } else {
      // Raised concrete rooftop parapet lip
      const lip = new THREE.BoxGeometry(w + 0.2, 0.85, d + 0.2);
      lip.translate(cx, gy + h + 0.25, cz);
      roofGeos.push(paintNonIndexed(lip, 0xd6cfc2));
    }
  }

  return false;
}

/** ez-tree inspired branching trunk & multi-frond palm / layered canopy builder (0 extra draw calls). */
function buildOrganicTreeGeos(isPalm) {
  const trunkParts = [];
  const canopyParts = [];
  if (isPalm) {
    // Curved 3-segment coastal coconut palm trunk
    for (let s = 0; s < 3; s++) {
      const seg = new THREE.CylinderGeometry(0.14 + (2 - s) * 0.035, 0.17 + (2 - s) * 0.04, 2.35, 6);
      seg.rotateZ(0.06 * (s + 1));
      seg.translate(-0.12 * s * s, 1.15 + s * 2.15, 0);
      trunkParts.push(seg.index ? seg.toNonIndexed() : seg);
    }
    // 7 arching coconut palm fronds radiating from crown
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.52, 2.9, 4);
      frond.scale(1.0, 1.0, 0.28);
      frond.rotateX(Math.PI * 0.5 + 0.38);
      frond.translate(0, 0, 1.35);
      frond.rotateY(a);
      frond.translate(-0.48, 6.55, 0);
      canopyParts.push(frond.index ? frond.toNonIndexed() : frond);
    }
  } else {
    // Main trunk + 3 organic splayed branches
    const base = new THREE.CylinderGeometry(0.20, 0.34, 2.8, 6);
    base.translate(0, 1.4, 0);
    trunkParts.push(base.index ? base.toNonIndexed() : base);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.4;
      const br = new THREE.CylinderGeometry(0.08, 0.15, 1.85, 5);
      br.rotateZ(0.52);
      br.translate(0.45, 2.95, 0);
      br.rotateY(a);
      trunkParts.push(br.index ? br.toNonIndexed() : br);
    }
    // 4-cluster lush layered tropical foliage crown
    const crownCfg = [
      [0, 4.15, 0, 1.85, 1.15],
      [1.15, 3.55, 0.55, 1.35, 0.92],
      [-1.05, 3.65, 0.65, 1.30, 0.95],
      [0.10, 3.50, -1.15, 1.40, 0.90]
    ];
    for (const [cx, cy, cz, rx, ry] of crownCfg) {
      const puff = new THREE.IcosahedronGeometry(rx, 1);
      puff.scale(1.0, ry / rx, 1.0);
      puff.translate(cx, cy, cz);
      canopyParts.push(puff.index ? puff.toNonIndexed() : puff);
    }
  }
  for (const g of trunkParts) if (g.attributes.uv) g.deleteAttribute('uv');
  for (const g of canopyParts) if (g.attributes.uv) g.deleteAttribute('uv');
  return {
    trunkGeo: mergeGeometries(trunkParts, false),
    canopyGeo: mergeGeometries(canopyParts, false)
  };
}

/** Builds park/landcover-weighted instanced branching trees & coconut palms for a live tile (2 draw calls). */
export function appendTileVegetation({
  tx, ty, layers, bounds, origin, elevation, biome, lagosDist,
  tileColliders, tileCoordToLocal, trunkMat, canopyMat, maxTrees, tileGroup
}) {
  if (maxTrees <= 0) return;
  const rng = mulberry32(hash3(20261121, tx, ty));
  const isPalm = Boolean(lagosDist && lagosDist.palms);
  const { trunkGeo, canopyGeo } = buildOrganicTreeGeos(isPalm);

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
    const wy = elevation.height(wx, wz);
    if (wy < -1.5) continue;
    _dummy.position.set(wx, wy, wz);
    _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    _dummy.scale.setScalar(0.8 + rng() * 0.8);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(tCount, _dummy.matrix);
    canopyInst.setMatrixAt(tCount, _dummy.matrix);
    canopyInst.setColorAt(tCount, _tCol);
    tCount++;
  }
  trunkInst.count = tCount;
  canopyInst.count = tCount;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  tileGroup.add(trunkInst, canopyInst);
}
