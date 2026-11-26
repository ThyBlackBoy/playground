// Overture-Style OSM Building Gap-Filler for Great Wide Naija.
//
// OpenFreeMap (OSM) in Nigeria has dense, accurate street networks (120–220+ real roads per z14
// Lagos tile) but major building-outline gaps (often only 3–85 buildings per 6 km² tile).
// This module deterministically lines real OSM streets with district-authentic Nigerian buildings
// (Lagos Island/VI glass towers & commercial plazas, Ikoyi/Lekki duplexes, Mainland compounds,
// Abuja/PH/Kano regional styles) oriented to the exact road angle while avoiding existing OSM
// buildings, road surfaces, and water polygons — merged into the existing tile draw calls (0 extra).

import * as THREE from 'three';
import { applyBuildingBoxUVs, pickBuildingFacadeVariant } from './textures.mjs';
import { hash3, mulberry32 } from './terrain.mjs';

const _col = new THREE.Color();

function paintGeo(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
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
 * Fills OSM building gaps along real street segments in a z14 tile.
 * Returns the number of infill buildings added.
 */
export function appendRoadLinedInfillBuildings({
  tx,
  ty,
  roadSegments,
  waterBoxes,
  tileColliders,
  wallGeos,
  glassGeos,
  roofGeos,
  elevation,
  wallPal,
  roofPal,
  glassThreshold,
  lagosDist,
  existingCount
}) {
  const TARGET_BUILDINGS = lagosDist ? 520 : 320;
  const maxAdd = Math.max(0, TARGET_BUILDINGS - existingCount);
  if (maxAdd <= 0 || !roadSegments || roadSegments.length === 0) return 0;

  const rng = mulberry32(hash3(771239, tx, ty));

  // Fast spatial grid (24 m cells) to prevent overlapping existing buildings or road centers
  const CELL = 24;
  const occupied = new Map();
  const markCell = (x, z, r) => {
    const gx0 = Math.floor((x - r) / CELL);
    const gx1 = Math.floor((x + r) / CELL);
    const gz0 = Math.floor((z - r) / CELL);
    const gz1 = Math.floor((z + r) / CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let list = occupied.get(k);
        if (!list) { list = []; occupied.set(k, list); }
        list.push({ x, z, r });
      }
    }
  };
  const isBlocked = (x, z, r) => {
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = occupied.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          const minD = r + o.r;
          const ddx = x - o.x;
          const ddz = z - o.z;
          if (ddx * ddx + ddz * ddz < minD * minD) return true;
        }
      }
    }
    for (let i = 0; i < waterBoxes.length; i++) {
      const wb = waterBoxes[i];
      if (x >= wb.minX - r && x <= wb.maxX + r && z >= wb.minZ - r && z <= wb.maxZ + r) {
        return true;
      }
    }
    return false;
  };

  // Seed spatial grid with existing OSM buildings & road segments
  for (let i = 0; i < tileColliders.length; i++) {
    const c = tileColliders[i];
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const r = Math.max(c.maxX - c.minX, c.maxZ - c.minZ) * 0.55 + 1.5;
    markCell(cx, cz, r);
  }
  for (let i = 0; i < roadSegments.length; i++) {
    const seg = roadSegments[i];
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const steps = Math.max(1, Math.min(8, Math.ceil(len / 12)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markCell(seg.x1 + (seg.x2 - seg.x1) * t, seg.z1 + (seg.z2 - seg.z1) * t, seg.rw * 0.65 + 2.5);
    }
  }

  // Sort road segments closest to origin (0, 0) first so the player's drop zone is ALWAYS dense!
  const sortedSegs = roadSegments.slice().sort((a, b) => {
    const da = (a.x1 + a.x2) * (a.x1 + a.x2) + (a.z1 + a.z2) * (a.z1 + a.z2);
    const db = (b.x1 + b.x2) * (b.x1 + b.x2) + (b.z1 + b.z2) * (b.z1 + b.z2);
    return da - db;
  });

  const isCbd = lagosDist && (lagosDist.style === 'cbd' || lagosDist.style === 'island');
  let added = 0;

  for (let i = 0; i < sortedSegs.length && added < maxAdd; i++) {
    const seg = sortedSegs[i];
    if (seg.isBridge) continue;
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 10) continue;

    const dirX = dx / len;
    const dirZ = dz / len;
    const perpX = -dirZ;
    const perpZ = dirX;
    const yaw = Math.atan2(dirX, dirZ);

    const lotSpacing = isCbd ? 22 : 18;
    const countAlong = Math.min(6, Math.max(1, Math.floor(len / lotSpacing)));

    for (let k = 0; k < countAlong && added < maxAdd; k++) {
      const t = (k + 0.5) / countAlong;
      const rx = seg.x1 + dx * t;
      const rz = seg.z1 + dz * t;

      for (const side of [-1, 1]) {
        if (added >= maxAdd) break;
        const bw = isCbd ? 11 + rng() * 11 : 8 + rng() * 9;
        const bd = isCbd ? 10 + rng() * 9 : 7 + rng() * 8;
        const setback = seg.rw * 0.5 + bd * 0.5 + 3.2 + rng() * 3.0;
        const bx = rx + perpX * side * setback;
        const bz = rz + perpZ * side * setback;
        const rad = Math.hypot(bw, bd) * 0.48;

        if (isBlocked(bx, bz, rad)) continue;
        const gy = elevation.height(bx, bz);
        if (gy < -1.0) continue;

        const h = isCbd
          ? (rng() < 0.35 ? 20 + rng() * 38 : 9 + rng() * 14)
          : (rng() < 0.22 ? 10 + rng() * 12 : 4.8 + rng() * 6.5);
        const isGlass = h >= glassThreshold;
        const wallHex = isGlass ? 0xffffff : wallPal[(added + i) % wallPal.length];
        const roofHex = roofPal[(added + k) % roofPal.length];
        const variantIdx = pickBuildingFacadeVariant(tx, ty, 1000 + added, h, glassThreshold);

        const box = applyBuildingBoxUVs(new THREE.BoxGeometry(bw, h, bd), bw, h, bd, variantIdx);
        box.rotateY(yaw);
        box.translate(bx, gy + h * 0.5 - 0.4, bz);
        if (isGlass) glassGeos.push(paintGeo(box, 0xffffff));
        else wallGeos.push(paintGeo(box, wallHex));

        const cap = new THREE.BoxGeometry(bw + 0.4, 0.55, bd + 0.4);
        cap.rotateY(yaw);
        cap.translate(bx, gy + h - 0.15, bz);
        roofGeos.push(paintGeo(cap, roofHex));

        const half = Math.max(bw, bd) * 0.5;
        tileColliders.push({
          minX: bx - half,
          maxX: bx + half,
          minZ: bz - half,
          maxZ: bz + half,
          maxY: gy + h
        });
        markCell(bx, bz, rad + 1.5);
        added++;
      }
    }
  }

  return added;
}
