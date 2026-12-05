// Solid-World 8 m Uniform Spatial Grid & Road-Surface Grounding (§9b, §9d).
//
// Zero per-frame heap allocations:
//  - Static buckets (building AABBs, street prop cylinders, road surface segments) are built ONLY
//    on sandbox init or live-tile load/eviction — never per frame.
//  - Dynamic actors (player, vehicles, NPCs, street animals) use a fixed-capacity pooled array +
//    Int16Array open-bucket linked list cleared in O(1) via generation stamp.

import * as THREE from 'three';

export const SPATIAL_CELL_M = 8.0;
export const INV_CELL = 1.0 / SPATIAL_CELL_M;
export const MAX_FRAME_PUSH_M = 0.50;

const clamp = THREE.MathUtils.clamp;

// Integer cell key packing (supports ±262 km around origin with zero string allocation!)
export function packCellKey(gx, gz) {
  return (((gx + 32768) & 0xffff) << 16) | ((gz + 32768) & 0xffff);
}

// --- 1. Static Broadphase Spatial Grid (built on sandbox init / tile load only) ---
export const _staticAabbBuckets = new Map();
export const _staticPropBuckets = new Map();
export const _staticRoadBuckets = new Map();
export const _gridState = { staticReady: false, curStamp: 1, actorCount: 0 };

export function rebuildStaticWorld({ colliders = null, propCircles = null, roadSegments = null } = {}) {
  _staticAabbBuckets.clear();
  _staticPropBuckets.clear();
  _staticRoadBuckets.clear();

  if (Array.isArray(colliders)) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const gx0 = Math.floor((c.minX - 0.5) * INV_CELL);
      const gx1 = Math.floor((c.maxX + 0.5) * INV_CELL);
      const gz0 = Math.floor((c.minZ - 0.5) * INV_CELL);
      const gz1 = Math.floor((c.maxZ + 0.5) * INV_CELL);
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const k = packCellKey(gx, gz);
          let arr = _staticAabbBuckets.get(k);
          if (!arr) { arr = []; _staticAabbBuckets.set(k, arr); }
          arr.push(c);
        }
      }
    }
  }

  if (Array.isArray(propCircles)) {
    for (let i = 0; i < propCircles.length; i++) {
      const p = propCircles[i];
      const pad = (p.r || 0.4) + 0.4;
      const gx0 = Math.floor((p.x - pad) * INV_CELL);
      const gx1 = Math.floor((p.x + pad) * INV_CELL);
      const gz0 = Math.floor((p.z - pad) * INV_CELL);
      const gz1 = Math.floor((p.z + pad) * INV_CELL);
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const k = packCellKey(gx, gz);
          let arr = _staticPropBuckets.get(k);
          if (!arr) { arr = []; _staticPropBuckets.set(k, arr); }
          arr.push(p);
        }
      }
    }
  }

  if (Array.isArray(roadSegments)) {
    for (let i = 0; i < roadSegments.length; i++) {
      const r = roadSegments[i];
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.25) continue;
      const halfW = (r.rw ? r.rw * 0.5 : (r.halfW || 3.5));
      const pad = halfW + 0.6;
      const entry = {
        x1: r.x1, z1: r.z1, x2: r.x2, z2: r.z2,
        dx, dz, lenSq, halfW,
        y1: r.y1 != null ? r.y1 : r.topY,
        y2: r.y2 != null ? r.y2 : r.topY
      };
      const gx0 = Math.floor((Math.min(r.x1, r.x2) - pad) * INV_CELL);
      const gx1 = Math.floor((Math.max(r.x1, r.x2) + pad) * INV_CELL);
      const gz0 = Math.floor((Math.min(r.z1, r.z2) - pad) * INV_CELL);
      const gz1 = Math.floor((Math.max(r.z1, r.z2) + pad) * INV_CELL);
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const k = packCellKey(gx, gz);
          let arr = _staticRoadBuckets.get(k);
          if (!arr) { arr = []; _staticRoadBuckets.set(k, arr); }
          arr.push(entry);
        }
      }
    }
  }

  _gridState.staticReady = true;
}

/** §9d: Samples the visible top road surface height at (x, z), or -Infinity where no road exists. */
export function sampleRoadSurfaceY(x, z) {
  if (!_gridState.staticReady || _staticRoadBuckets.size === 0) return -Infinity;
  const k = packCellKey(Math.floor(x * INV_CELL), Math.floor(z * INV_CELL));
  const segs = _staticRoadBuckets.get(k);
  if (!segs) return -Infinity;
  let bestY = -Infinity;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const t = clamp(((x - s.x1) * s.dx + (z - s.z1) * s.dz) / s.lenSq, 0, 1);
    const px = s.x1 + s.dx * t;
    const pz = s.z1 + s.dz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    const outerW = s.halfW + 0.25;
    if (d2 <= outerW * outerW) {
      const roadY = s.y1 + (s.y2 - s.y1) * t;
      if (roadY > bestY) bestY = roadY;
    }
  }
  return bestY;
}

/** §9d: Unified terrain + visible road-surface height query so feet/wheels never sink into asphalt. */
export function sampleWorldGroundY(terrain, x, z) {
  const ty = terrain.height(x, z);
  const ry = sampleRoadSurfaceY(x, z);
  return ry > ty ? ry : ty;
}

const _slopeNorm = [0, 1, 0];

/** §9d: Slope-aware foot-plane height so characters neither sink into roads nor hover on kerbs/slopes. */
export function sampleFootPlaneY(terrain, x, z, stanceRadius = 0.24) {
  const base = sampleWorldGroundY(terrain, x, z);
  terrain.normalInto(x, z, _slopeNorm);
  const ny = clamp(_slopeNorm[1], 0.1, 1.0);
  if (ny > 0.996) return base;
  const sinSlope = Math.sqrt(Math.max(0, 1 - ny * ny));
  const slopeContactDrop = clamp(sinSlope * stanceRadius * 0.42, 0, 0.085);
  return base - slopeContactDrop;
}

// --- 2. Zero-Allocation Dynamic Actor Spatial Hash (Player, Vehicles, NPCs, Animals) ---
const MAX_DYNAMIC_ACTORS = 224;
const HASH_SIZE = 512;
const HASH_MASK = HASH_SIZE - 1;

export const _actors = Array.from({ length: MAX_DYNAMIC_ACTORS }, () => ({
  kind: 0,
  x: 0, y: 0, z: 0,
  r: 0.36,
  cosY: 1, sinY: 0,
  halfW: 0.9, halfL: 2.1,
  occupied: false,
  ref: null
}));
export const _bucketHead = new Int16Array(HASH_SIZE);
export const _bucketStamp = new Int32Array(HASH_SIZE);
export const _actorNext = new Int16Array(MAX_DYNAMIC_ACTORS);

export function hashCell(gx, gz) {
  return (((gx * 73856093) ^ (gz * 19349663)) >>> 0) & HASH_MASK;
}

function insertActorToCell(idx, gx, gz) {
  const h = hashCell(gx, gz);
  if (_bucketStamp[h] !== _gridState.curStamp) {
    _bucketStamp[h] = _gridState.curStamp;
    _bucketHead[h] = -1;
  }
  _actorNext[idx] = _bucketHead[h];
  _bucketHead[h] = idx;
}

export function vehicleHalfExtents(kind, out) {
  if (kind === 'danfo') { out.halfW = 0.96; out.halfL = 2.28; }
  else if (kind === 'keke') { out.halfW = 0.70; out.halfL = 1.24; }
  else if (kind === 'executive-sedan') { out.halfW = 1.06; out.halfL = 2.8; }
  else if (kind === 'heli') { out.halfW = 1.08; out.halfL = 2.05; }
  else if (kind === 'boat') { out.halfW = 1.15; out.halfL = 2.70; }
  else { out.halfW = 0.95; out.halfL = 2.15; }
}

const _extTmp = { halfW: 0.95, halfL: 2.15 };

export function syncDynamicActors({
  playerPos = null,
  playerOnFoot = false,
  vehicles = null,
  traffic = null,
  npcs = null,
  assignedNpcs = null,
  animals = null
} = {}) {
  _gridState.curStamp = (_gridState.curStamp + 1) | 0;
  if (_gridState.curStamp <= 0) {
    _bucketStamp.fill(0);
    _gridState.curStamp = 1;
  }
  let count = 0;

  if (playerOnFoot && playerPos && count < MAX_DYNAMIC_ACTORS) {
    const idx = count++;
    const a = _actors[idx];
    a.kind = 0;
    a.x = playerPos.x; a.y = playerPos.y; a.z = playerPos.z;
    a.r = 0.36;
    a.ref = null;
    insertActorToCell(idx, Math.floor(a.x * INV_CELL), Math.floor(a.z * INV_CELL));
  }

  for (let fleet = 0; fleet < 2; fleet++) {
    const list = fleet === 0 ? vehicles : traffic;
    if (!list) continue;
    for (let i = 0; i < list.length && count < MAX_DYNAMIC_ACTORS; i++) {
      const v = list[i];
      if (!v?.root?.visible) continue;
      const idx = count++;
      const a = _actors[idx];
      const yaw = v.root.rotation.y || 0;
      vehicleHalfExtents(v.kind || v.state?.kind, _extTmp);
      a.kind = 1;
      a.x = v.root.position.x;
      a.y = v.root.position.y;
      a.z = v.root.position.z;
      a.cosY = Math.cos(yaw);
      a.sinY = Math.sin(yaw);
      a.halfW = v.collisionHalfW ?? _extTmp.halfW;
      a.halfL = v.collisionHalfL ?? _extTmp.halfL;
      a.r = Math.hypot(a.halfW, a.halfL);
      a.occupied = Boolean(v.state?.occupied);
      a.ref = v;
      insertActorToCell(idx, Math.floor(a.x * INV_CELL), Math.floor(a.z * INV_CELL));
    }
  }

  for (let group = 0; group < 2; group++) {
    const list = group === 0 ? npcs : assignedNpcs;
    if (!list) continue;
    for (let i = 0; i < list.length && count < MAX_DYNAMIC_ACTORS; i++) {
      const n = list[i];
      if (!n?.holder?.visible) continue;
      const idx = count++;
      const a = _actors[idx];
      a.kind = 2;
      a.x = n.holder.position.x;
      a.y = n.holder.position.y;
      a.z = n.holder.position.z;
      a.r = 0.34;
      a.ref = n;
      insertActorToCell(idx, Math.floor(a.x * INV_CELL), Math.floor(a.z * INV_CELL));
    }
  }

  if (Array.isArray(animals)) {
    for (let i = 0; i < animals.length && count < MAX_DYNAMIC_ACTORS; i++) {
      const sa = animals[i];
      if (!sa?.holder?.visible) continue;
      const idx = count++;
      const a = _actors[idx];
      a.kind = 3;
      a.x = sa.x; a.y = sa.y; a.z = sa.z;
      a.r = sa.radius || 0.42;
      a.ref = sa;
      insertActorToCell(idx, Math.floor(a.x * INV_CELL), Math.floor(a.z * INV_CELL));
    }
  }

  _gridState.actorCount = count;
}

export {
  pushCircleFromObb,
  resolveObbVsObb,
  resolvePlayerSolid,
  resolveVehicleSolid,
  resolveNpcSolidAndGround,
  resolveAnimalSolidAndGround
} from './solid-solvers.mjs';
