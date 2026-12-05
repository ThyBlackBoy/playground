import { recordRoadContact } from '../vehicles/road-impact.mjs';
import { keepNpcOnDryLand } from './water-coverage.mjs';
const dryNpcStep = { x: 0, z: 0 };
// Narrowphase Solid-World Collision & Grounding Solvers (§9a–9c, §9f).
//
// Zero per-frame heap allocations: all scratch arrays/objects are module-scoped.
// Push-outs resolve along the shallowest penetration axis across 2 relaxation passes
// and clamp single-frame corrections to <= 0.50 m so entities never teleport or glitch.

import * as THREE from 'three';
import {
  INV_CELL,
  MAX_FRAME_PUSH_M,
  packCellKey,
  hashCell,
  vehicleHalfExtents,
  sampleWorldGroundY,
  sampleFootPlaneY,
  _staticAabbBuckets,
  _staticPropBuckets,
  _gridState,
  _actors,
  _bucketHead,
  _bucketStamp,
  _actorNext
} from './spatial-grid.mjs';

const clamp = THREE.MathUtils.clamp;
const expSpring = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

const _pushTmp = { dx: 0, dz: 0 };
const _extTmp = { halfW: 0.95, halfL: 2.15 };
const _clampOut = { x: 0, z: 0 };
const _queryAabbSeen = new Set();
const _nearAabbList = [];
const EMPTY_COLLIDERS = [];

function gatherNearbyAabbs(x, z, fallbackColliders) {
  if (!_gridState.staticReady || _staticAabbBuckets.size === 0) return fallbackColliders || EMPTY_COLLIDERS;
  _queryAabbSeen.clear();
  _nearAabbList.length = 0;
  const cx = Math.floor(x * INV_CELL);
  const cz = Math.floor(z * INV_CELL);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const arr = _staticAabbBuckets.get(packCellKey(cx + dx, cz + dz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const box = arr[i];
        if (!_queryAabbSeen.has(box)) {
          _queryAabbSeen.add(box);
          _nearAabbList.push(box);
        }
      }
    }
  }
  return _nearAabbList;
}

/** Pushes circle (cx, cz, cr) out of OBB centered at (ox, oz) with basis right=(cosY,-sinY), fwd=(sinY,cosY). */
export function pushCircleFromObb(cx, cz, cr, ox, oz, cosY, sinY, halfW, halfL, out) {
  const rx = cx - ox;
  const rz = cz - oz;
  const u = rx * cosY - rz * sinY;
  const v = rx * sinY + rz * cosY;
  const cu = clamp(u, -halfW, halfW);
  const cv = clamp(v, -halfL, halfL);
  const du = u - cu;
  const dv = v - cv;
  const d2 = du * du + dv * dv;
  if (d2 >= cr * cr) { out.dx = 0; out.dz = 0; return false; }

  let pu = 0, pv = 0;
  if (d2 < 1e-8) {
    const penU = (halfW + cr) - Math.abs(u);
    const penV = (halfL + cr) - Math.abs(v);
    if (penU < penV) pu = u >= 0 ? penU : -penU;
    else pv = v >= 0 ? penV : -penV;
  } else {
    const d = Math.sqrt(d2);
    const s = (cr - d) / d;
    pu = du * s;
    pv = dv * s;
  }
  out.dx = pu * cosY + pv * sinY;
  out.dz = -pu * sinY + pv * cosY;
  return true;
}

/** 2D SAT between OBB A and OBB B (or AABB when bCos=1, bSin=0). Writes shallowest push for A into `out`. */
export function resolveObbVsObb(ax, az, aCos, aSin, aHW, aHL, bx, bz, bCos, bSin, bHW, bHL, out) {
  const dx = ax - bx;
  const dz = az - bz;
  let minOverlap = Infinity;
  let bestAxisX = 0;
  let bestAxisZ = 0;

  for (let k = 0; k < 4; k++) {
    let ux, uz;
    if (k === 0) { ux = aCos; uz = -aSin; }
    else if (k === 1) { ux = aSin; uz = aCos; }
    else if (k === 2) { ux = bCos; uz = -bSin; }
    else { ux = bSin; uz = bCos; }

    const projDist = dx * ux + dz * uz;
    const rA = aHW * Math.abs(ux * aCos - uz * aSin) + aHL * Math.abs(ux * aSin + uz * aCos);
    const rB = bHW * Math.abs(ux * bCos - uz * bSin) + bHL * Math.abs(ux * bSin + uz * bCos);
    const overlap = (rA + rB) - Math.abs(projDist);
    if (overlap <= 0) { out.dx = 0; out.dz = 0; return false; }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = projDist >= 0 ? 1 : -1;
      bestAxisX = ux * sign;
      bestAxisZ = uz * sign;
    }
  }
  out.dx = bestAxisX * minOverlap;
  out.dz = bestAxisZ * minOverlap;
  return true;
}

function clampDisplacement(baseX, baseZ, x, z, maxDist = MAX_FRAME_PUSH_M) {
  const dx = x - baseX;
  const dz = z - baseZ;
  const d2 = dx * dx + dz * dz;
  if (d2 > maxDist * maxDist) {
    const s = maxDist / Math.sqrt(d2);
    _clampOut.x = baseX + dx * s;
    _clampOut.z = baseZ + dz * s;
  } else {
    _clampOut.x = x;
    _clampOut.z = z;
  }
  return _clampOut;
}

/**
 * §9a–9b: Solid player horizontal collision resolution (2 relaxation passes, shallowest axis,
 * <= 0.5 m max frame correction) against buildings, street props, vehicles, NPCs & animals.
 */
export function resolvePlayerSolid(nx, nz, prevX, prevZ, curY, radius, fallbackColliders, out, clampStep = true) {
  let x = nx;
  let z = nz;
  const boxes = gatherNearbyAabbs(nx, nz, fallbackColliders);
  const cx = Math.floor(nx * INV_CELL);
  const cz = Math.floor(nz * INV_CELL);
  const stamp = _gridState.curStamp;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const c = boxes[i];
      if (curY >= c.maxY - 0.62) continue;
      if (x + radius < c.minX || x - radius > c.maxX || z + radius < c.minZ || z - radius > c.maxZ) continue;
      const qx = clamp(x, c.minX, c.maxX);
      const qz = clamp(z, c.minZ, c.maxZ);
      const dx = x - qx;
      const dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 < 1e-8) {
        const dL = Math.abs(x - c.minX), dR = Math.abs(c.maxX - x);
        const dB = Math.abs(z - c.minZ), dF = Math.abs(c.maxZ - z);
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) x = c.minX - radius - 0.02;
        else if (m === dR) x = c.maxX + radius + 0.02;
        else if (m === dB) z = c.minZ - radius - 0.02;
        else z = c.maxZ + radius + 0.02;
      } else {
        const d = Math.sqrt(d2);
        const push = (radius - d) / d;
        x += dx * push;
        z += dz * push;
      }
    }

    if (_gridState.staticReady && _staticPropBuckets.size > 0) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const props = _staticPropBuckets.get(packCellKey(cx + dx, cz + dz));
          if (!props) continue;
          for (let i = 0; i < props.length; i++) {
            const p = props[i];
            if (Math.abs(curY - p.y) > 2.2) continue;
            const minR = radius + p.r;
            const rx = x - p.x;
            const rz = z - p.z;
            const d2 = rx * rx + rz * rz;
            if (d2 > 1e-8 && d2 < minR * minR) {
              const d = Math.sqrt(d2);
              const push = (minR - d) / d;
              x += rx * push;
              z += rz * push;
            }
          }
        }
      }
    }

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const h = hashCell(cx + dx, cz + dz);
        if (_bucketStamp[h] !== stamp) continue;
        for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
          const a = _actors[idx];
          if (a.kind === 0 || Math.abs(curY - a.y) > 2.2) continue;
          if (a.kind === 1) {
            if (a.occupied) continue;
            if (pushCircleFromObb(x, z, radius, a.x, a.z, a.cosY, a.sinY, a.halfW, a.halfL, _pushTmp)) {
              x += _pushTmp.dx;
              z += _pushTmp.dz;
            }
          } else {
            const minR = radius + a.r;
            const rx = x - a.x;
            const rz = z - a.z;
            const d2 = rx * rx + rz * rz;
            if (d2 > 1e-8 && d2 < minR * minR) {
              const d = Math.sqrt(d2);
              const push = (minR - d) / d;
              x += rx * push * 0.65;
              z += rz * push * 0.65;
              if (a.kind === 3 && a.ref) {
                a.ref.yaw = Math.atan2(-rx, -rz);
                a.ref.scatterTimer = 1.6;
                a.ref.moving = true;
              }
            }
          }
        }
      }
    }
  }

  if (clampStep) {
    const c = clampDisplacement(prevX, prevZ, x, z, Math.max(MAX_FRAME_PUSH_M, Math.hypot(nx - prevX, nz - prevZ) + 0.35));
    out.x = c.x;
    out.z = c.z;
  } else {
    out.x = x;
    out.z = z;
  }
  return out;
}

const _nearVehIdx = [-1, -1, -1];
const _nearVehDist = [Infinity, Infinity, Infinity];

/**
 * §9c: Oriented-box vehicle collision against buildings (stop forward motion + 0.1 bounce, NO rail sliding),
 * nearest 3 vehicles in cell, player on foot, and scattering street animals.
 */
export function resolveVehicleSolid(veh, nextX, nextZ, curY, yaw, fallbackColliders, out, terrain) {
  let x = nextX;
  let z = nextZ;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  vehicleHalfExtents(veh.kind || veh.state?.kind, _extTmp);
  const halfW = _extTmp.halfW;
  const halfL = _extTmp.halfL;
  const stamp = _gridState.curStamp;

  out.hitHard = false;
  out.hitActor = false;
  out.closing = 0;
  out.otherVehicle = null;
  out.pedestrianHit = false;

  const boxes = gatherNearbyAabbs(x, z, fallbackColliders);
  const cx = Math.floor(x * INV_CELL);
  const cz = Math.floor(z * INV_CELL);

  _nearVehIdx[0] = _nearVehIdx[1] = _nearVehIdx[2] = -1;
  _nearVehDist[0] = _nearVehDist[1] = _nearVehDist[2] = Infinity;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hashCell(cx + dx, cz + dz);
      if (_bucketStamp[h] !== stamp) continue;
      for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
        const a = _actors[idx];
        if (a.kind !== 1 || a.ref === veh) continue;
        const d2 = (x - a.x) * (x - a.x) + (z - a.z) * (z - a.z);
        if (d2 < _nearVehDist[0]) {
          _nearVehDist[2] = _nearVehDist[1]; _nearVehIdx[2] = _nearVehIdx[1];
          _nearVehDist[1] = _nearVehDist[0]; _nearVehIdx[1] = _nearVehIdx[0];
          _nearVehDist[0] = d2; _nearVehIdx[0] = idx;
        } else if (d2 < _nearVehDist[1]) {
          _nearVehDist[2] = _nearVehDist[1]; _nearVehIdx[2] = _nearVehIdx[1];
          _nearVehDist[1] = d2; _nearVehIdx[1] = idx;
        } else if (d2 < _nearVehDist[2]) {
          _nearVehDist[2] = d2; _nearVehIdx[2] = idx;
        }
      }
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (curY >= b.maxY - 0.45) continue;
      const bx = (b.minX + b.maxX) * 0.5;
      const bz = (b.minZ + b.maxZ) * 0.5;
      const bHW = (b.maxX - b.minX) * 0.5;
      const bHL = (b.maxZ - b.minZ) * 0.5;
      if (Math.abs(x - bx) > bHW + halfL + 0.5 || Math.abs(z - bz) > bHL + halfL + 0.5) continue;
      if (resolveObbVsObb(x, z, cosY, sinY, halfW, halfL, bx, bz, 1, 0, bHW, bHL, _pushTmp)) {
        x += _pushTmp.dx;
        z += _pushTmp.dz;
        out.hitHard = true;
        recordRoadContact(out, veh, null, _pushTmp.dx, _pushTmp.dz);
      }
    }

    for (let k = 0; k < 3; k++) {
      const vIdx = _nearVehIdx[k];
      if (vIdx < 0) continue;
      const o = _actors[vIdx];
      if (Math.abs(curY - o.y) > 2.4) continue;
      if (resolveObbVsObb(x, z, cosY, sinY, halfW, halfL, o.x, o.z, o.cosY, o.sinY, o.halfW, o.halfL, _pushTmp)) {
        x += _pushTmp.dx;
        z += _pushTmp.dz;
        out.hitHard = true;
        recordRoadContact(out, veh, o.ref, _pushTmp.dx, _pushTmp.dz);
      }
    }
  }

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hashCell(cx + dx, cz + dz);
      if (_bucketStamp[h] !== stamp) continue;
      for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
        const a = _actors[idx];
        if (a.kind === 1 || Math.abs(curY - a.y) > 2.2) continue;
        if (pushCircleFromObb(a.x, a.z, a.r, x, z, cosY, sinY, halfW, halfL, _pushTmp)) {
          if (a.kind === 0) {
            x -= _pushTmp.dx;
            z -= _pushTmp.dz;
            out.hitHard = true;
            recordRoadContact(out, veh, null, -_pushTmp.dx, -_pushTmp.dz);
          } else if (a.kind === 3 && a.ref) {
            const pMag = Math.hypot(_pushTmp.dx, _pushTmp.dz) || 1;
            const cap = Math.min(MAX_FRAME_PUSH_M, pMag);
            a.ref.x += (_pushTmp.dx / pMag) * cap;
            a.ref.z += (_pushTmp.dz / pMag) * cap;
            a.ref.yaw = Math.atan2(_pushTmp.dx, _pushTmp.dz);
            a.ref.scatterTimer = 1.8;
            a.ref.moving = true;
            out.hitActor = true;
          } else if (a.kind === 2 && a.ref?.holder) {
            const pMag = Math.hypot(_pushTmp.dx, _pushTmp.dz) || 1;
            const cap = Math.min(MAX_FRAME_PUSH_M, pMag);
            const position = a.ref.holder.position;
            const nextX = position.x + (_pushTmp.dx / pMag) * cap;
            const nextZ = position.z + (_pushTmp.dz / pMag) * cap;
            if (!terrain || keepNpcOnDryLand(terrain, position.x, position.z, nextX, nextZ, dryNpcStep)) {
              position.x = terrain ? dryNpcStep.x : nextX;
              position.z = terrain ? dryNpcStep.z : nextZ;
              if (a.ref.solidX !== undefined) {
                a.ref.solidX = position.x;
                a.ref.solidZ = position.z;
              }
            }
            if (Math.hypot(veh.state.vx, veh.state.vz) > 4.5) {
              a.ref.stumble = 0.55;
              out.pedestrianHit = true;
            }
            out.hitActor = true;
          }
        }
      }
    }
  }

  const c = clampDisplacement(veh.root.position.x, veh.root.position.z, x, z, Math.max(MAX_FRAME_PUSH_M, Math.hypot(nextX - veh.root.position.x, nextZ - veh.root.position.z) + 0.35));
  out.x = c.x;
  out.z = c.z;
  return out;
}

const _nearNpcIdx = [-1, -1, -1];
const _nearNpcDist = [Infinity, Infinity, Infinity];

/**
 * §9a, §9b, §9f: Solid NPC horizontal resolution (buildings, vehicles, player, nearest 3 NPCs in cell)
 * + unified road-surface / slope-normal foot grounding with exponential vertical spring (k = 18).
 */
export function resolveNpcSolidAndGround(npc, wantX, wantZ, dt, terrain, fallbackColliders) {
  const radius = 0.34;
  if (!keepNpcOnDryLand(terrain, npc.solidX, npc.solidZ, wantX, wantZ, dryNpcStep)) return null;
  wantX = dryNpcStep.x;
  wantZ = dryNpcStep.z;
  const prevX = npc.solidX !== undefined ? npc.solidX : wantX;
  const prevZ = npc.solidZ !== undefined ? npc.solidZ : wantZ;
  let x = expSpring(prevX, wantX, 6.0, Math.max(0.016, dt));
  let z = expSpring(prevZ, wantZ, 6.0, Math.max(0.016, dt));
  if (dt === 0 || Math.hypot(wantX - prevX, wantZ - prevZ) > 8.0) {
    x = wantX;
    z = wantZ;
  }

  const curY = npc.solidY !== undefined ? npc.solidY : sampleFootPlaneY(terrain, x, z, 0.22);
  const boxes = gatherNearbyAabbs(x, z, fallbackColliders);
  const cx = Math.floor(x * INV_CELL);
  const cz = Math.floor(z * INV_CELL);
  const stamp = _gridState.curStamp;

  _nearNpcIdx[0] = _nearNpcIdx[1] = _nearNpcIdx[2] = -1;
  _nearNpcDist[0] = _nearNpcDist[1] = _nearNpcDist[2] = Infinity;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hashCell(cx + dx, cz + dz);
      if (_bucketStamp[h] !== stamp) continue;
      for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
        const a = _actors[idx];
        if (a.kind !== 2 || a.ref === npc) continue;
        const d2 = (x - a.x) * (x - a.x) + (z - a.z) * (z - a.z);
        if (d2 < _nearNpcDist[0]) {
          _nearNpcDist[2] = _nearNpcDist[1]; _nearNpcIdx[2] = _nearNpcIdx[1];
          _nearNpcDist[1] = _nearNpcDist[0]; _nearNpcIdx[1] = _nearNpcIdx[0];
          _nearNpcDist[0] = d2; _nearNpcIdx[0] = idx;
        } else if (d2 < _nearNpcDist[1]) {
          _nearNpcDist[2] = _nearNpcDist[1]; _nearNpcIdx[2] = _nearNpcIdx[1];
          _nearNpcDist[1] = d2; _nearNpcIdx[1] = idx;
        } else if (d2 < _nearNpcDist[2]) {
          _nearNpcDist[2] = d2; _nearNpcIdx[2] = idx;
        }
      }
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (curY >= b.maxY - 0.62) continue;
      if (x + radius < b.minX || x - radius > b.maxX || z + radius < b.minZ || z - radius > b.maxZ) continue;
      const qx = clamp(x, b.minX, b.maxX);
      const qz = clamp(z, b.minZ, b.maxZ);
      const dx = x - qx, dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 < 1e-8) {
        const dL = Math.abs(x - b.minX), dR = Math.abs(b.maxX - x);
        const dB = Math.abs(z - b.minZ), dF = Math.abs(b.maxZ - z);
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) x = b.minX - radius - 0.02;
        else if (m === dR) x = b.maxX + radius + 0.02;
        else if (m === dB) z = b.minZ - radius - 0.02;
        else z = b.maxZ + radius + 0.02;
      } else {
        const d = Math.sqrt(d2);
        const p = (radius - d) / d;
        x += dx * p; z += dz * p;
      }
    }

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const h = hashCell(cx + dx, cz + dz);
        if (_bucketStamp[h] !== stamp) continue;
        for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
          const a = _actors[idx];
          if (a.kind === 1) {
            if (pushCircleFromObb(x, z, radius, a.x, a.z, a.cosY, a.sinY, a.halfW, a.halfL, _pushTmp)) {
              x += _pushTmp.dx; z += _pushTmp.dz;
            }
          } else if (a.kind === 0) {
            const minR = radius + a.r;
            const rx = x - a.x, rz = z - a.z;
            const d2 = rx * rx + rz * rz;
            if (d2 > 1e-8 && d2 < minR * minR) {
              const d = Math.sqrt(d2);
              const p = (minR - d) / d;
              x += rx * p; z += rz * p;
            }
          }
        }
      }
    }

    for (let k = 0; k < 3; k++) {
      const nIdx = _nearNpcIdx[k];
      if (nIdx < 0) continue;
      const o = _actors[nIdx];
      const minR = radius + o.r;
      const rx = x - o.x, rz = z - o.z;
      const d2 = rx * rx + rz * rz;
      if (d2 > 1e-8 && d2 < minR * minR) {
        const d = Math.sqrt(d2);
        const p = ((minR - d) / d) * 0.5;
        x += rx * p; z += rz * p;
      }
    }
  }

  if (dt > 0 && npc.solidX !== undefined && Math.hypot(wantX - prevX, wantZ - prevZ) <= 8.0) {
    const c = clampDisplacement(prevX, prevZ, x, z, MAX_FRAME_PUSH_M);
    x = c.x; z = c.z;
  }

  if (!keepNpcOnDryLand(terrain, npc.solidX, npc.solidZ, x, z, dryNpcStep)) return null;
  x = dryNpcStep.x;
  z = dryNpcStep.z;
  const targetY = sampleFootPlaneY(terrain, x, z, 0.22);
  const wy = (dt === 0 || npc.solidY === undefined || Math.abs(targetY - npc.solidY) > 1.2)
    ? targetY
    : expSpring(npc.solidY, targetY, 18.0, dt);

  npc.solidX = x;
  npc.solidZ = z;
  npc.solidY = wy;
  return npc;
}

/** §9a: Solid street animal horizontal resolution against buildings, vehicles & player + road grounding. */
export function resolveAnimalSolidAndGround(sa, dt, terrain, fallbackColliders) {
  const prevX = sa.x;
  const prevZ = sa.z;
  let x = sa.x;
  let z = sa.z;
  const radius = sa.radius || 0.42;
  const boxes = gatherNearbyAabbs(x, z, fallbackColliders);
  const cx = Math.floor(x * INV_CELL);
  const cz = Math.floor(z * INV_CELL);
  const stamp = _gridState.curStamp;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (sa.y >= b.maxY - 0.5) continue;
      if (x + radius < b.minX || x - radius > b.maxX || z + radius < b.minZ || z - radius > b.maxZ) continue;
      const qx = clamp(x, b.minX, b.maxX);
      const qz = clamp(z, b.minZ, b.maxZ);
      const dx = x - qx, dz = z - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1e-8 && d2 < radius * radius) {
        const d = Math.sqrt(d2);
        const p = (radius - d) / d;
        x += dx * p; z += dz * p;
        sa.yaw = Math.atan2(dx, dz);
      }
    }
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const h = hashCell(cx + dx, cz + dz);
        if (_bucketStamp[h] !== stamp) continue;
        for (let idx = _bucketHead[h]; idx !== -1; idx = _actorNext[idx]) {
          const a = _actors[idx];
          if (a.kind === 1) {
            if (pushCircleFromObb(x, z, radius, a.x, a.z, a.cosY, a.sinY, a.halfW, a.halfL, _pushTmp)) {
              x += _pushTmp.dx; z += _pushTmp.dz;
            }
          } else if (a.kind === 0) {
            const minR = radius + a.r;
            const rx = x - a.x, rz = z - a.z;
            const d2 = rx * rx + rz * rz;
            if (d2 > 1e-8 && d2 < minR * minR) {
              const d = Math.sqrt(d2);
              const p = (minR - d) / d;
              x += rx * p; z += rz * p;
            }
          }
        }
      }
    }
  }

  const c = clampDisplacement(prevX, prevZ, x, z, MAX_FRAME_PUSH_M);
  sa.x = c.x;
  sa.z = c.z;
  const gy = sampleWorldGroundY(terrain, sa.x, sa.z);
  sa.y = Math.abs(gy - sa.y) < 1.0 ? expSpring(sa.y, gy, 18.0, Math.max(0.016, dt)) : gy;
}
