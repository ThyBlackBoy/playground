// Lagos street detail: painted zebra crossings, striped sleeping policemen (speed bumps),
// drainage grate collars and bus-stop lay-bys. Batched into one vertex-coloured mesh per tile
// and, for bumps, a small spatial index the vehicle suspension samples (Roadmap #44–47).

import * as THREE from 'three';

const material = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.8, metalness: 0.02,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
});

const WHITE = 0xe8e6df;
const YELLOW = 0xf2b705;
const BLACK = 0x1d2124;
const GRATE = 0x3b3f42;
const BRT_BLUE = 0x1565c0;
const STEEL = 0x8d9499;

const CELL = 2;

/** Stable pseudo-random 0..1 per road + salt. */
function hashRoad(road, salt) {
  const v = Math.sin(road.x1 * 12.9898 + road.z1 * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** Spatial index of speed bumps for cheap per-frame vehicle lookups. */
export function createSpeedBumpIndex(bumps) {
  const cells = new Map();
  for (const bump of bumps) {
    const r = (bump.halfLength || 1.8) + (bump.halfWidth || 3.6);
    const minX = Math.floor((bump.x - r) / CELL), maxX = Math.floor((bump.x + r) / CELL);
    const minZ = Math.floor((bump.z - r) / CELL), maxZ = Math.floor((bump.z + r) / CELL);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const key = cx + ',' + cz;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(bump);
      }
    }
  }
  return cells;
}

/** Returns the bump under (x, z), or null. Bumps are oriented boxes in the road plane. */
export function querySpeedBump(index, x, z) {
  const list = index.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
  if (!list) return null;
  for (const bump of list) {
    const dx = x - bump.x, dz = z - bump.z;
    const along = dx * bump.dirX + dz * bump.dirZ;
    const across = dx * -bump.dirZ + dz * bump.dirX;
    if (Math.abs(along) <= bump.halfLength && Math.abs(across) <= bump.halfWidth) return bump;
  }
  return null;
}

export function buildStreetDetail({ roads, style, elevation, water, buildings, urban, budget = 260, bumpBudget = 8, shelterBudget = 6 }) {
  const positions = [];
  const colors = [];
  const bumps = [];
  const shelters = [];
  const tint = new THREE.Color();
  const waterList = water || [];
  const buildingList = buildings || [];

  const quad = (corners, hex, shade = 1) => {
    tint.setHex(hex).multiplyScalar(shade);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      colors.push(tint.r, tint.g, tint.b);
    }
  };

  const pointOn = (road, t, offset, rise) => {
    const dx = road.x2 - road.x1;
    const dz = road.z2 - road.z1;
    const len = Math.hypot(dx, dz) || 1;
    const x = road.x1 + dx * t + dz / len * offset;
    const z = road.z1 + dz * t - dx / len * offset;
    const y = THREE.MathUtils.lerp(road.y1, road.y2, t) + rise;
    return [x, y, z];
  };
  const stripAcross = (road, t, from, to, hex, rise, shade) => {
    quad([pointOn(road, t, from, rise), pointOn(road, t, to, rise),
      pointOn(road, t + 0.004, to, rise), pointOn(road, t + 0.004, from, rise)], hex, shade);
  };
  const blocked = (x, z) => {
    for (const box of waterList) {
      if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ) return true;
    }
    for (const box of buildingList) {
      if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ) return true;
    }
    return false;
  };

  let pieces = 0;
  for (const road of roads) {
    if (pieces >= budget) break;
    if (!road.streetEdges) continue;
    const len = Math.hypot(road.x2 - road.x1, road.z2 - road.z1);
    if (len < 18) continue;
    const paved = urban || road.rw >= 5;
    if (!paved) continue;
    const halfW = road.rw / 2;
    const midT = 0.5;
    const mid = pointOn(road, midT, 0, 0);
    if (blocked(mid[0], mid[2])) continue;
    const shade = 0.93 + 0.07 * Math.cos(road.x1 * 0.21 + road.z1 * 0.13);

    // Zebra crossing near the end of wider streets: five white bars across the carriageway.
    if (road.rw >= 6 && len >= 24 && hashRoad(road, 1) > 0.55) {
      const t = 0.17 + hashRoad(road, 2) * 0.1;
      const centre = pointOn(road, t, 0, 0);
      if (!blocked(centre[0], centre[2])) {
        const bar = 0.6, gap = 0.55;
        let off = -halfW + 0.7;
        while (off + bar < halfW - 0.55 && pieces < budget) {
          stripAcross(road, t, off, off + bar, WHITE, 0.018, shade * 1.06);
          off += bar + gap;
          pieces++;
        }
      }
    }

    // Sleeping policeman every ~46 m on estate/campus roads (narrow, not motorway).
    if (road.rw >= 4 && road.rw <= 9.5 && len >= 16 && bumps.length < bumpBudget) {
      const spacing = 46;
      const count = Math.max(0, Math.floor((len - 12) / spacing));
      for (let i = 0; i <= count && pieces < budget && bumps.length < bumpBudget; i++) {
        const t = (6 + i * spacing + hashRoad(road, 3 + i) * 6) / len;
        if (t >= 0.96) break;
        const x = road.x1 + (road.x2 - road.x1) * t;
        const z = road.z1 + (road.z2 - road.z1) * t;
        if (blocked(x, z)) continue;
        const dirLen = len || 1;
        const dirX = (road.x2 - road.x1) / dirLen;
        const dirZ = (road.z2 - road.z1) / dirLen;
        const halfLength = 1.7;
        const halfWidth = halfW - 0.2;
        // Four alternating bands across the bump so it reads as a painted hump.
        for (let band = 0; band < 4; band++) {
          const f0 = -halfWidth + (band / 4) * halfWidth * 2;
          const f1 = -halfWidth + ((band + 1) / 4) * halfWidth * 2;
          const col = band % 2 ? BLACK : YELLOW;
          quad([pointOn(road, t - halfLength / dirLen, f0, 0.012), pointOn(road, t - halfLength / dirLen, f1, 0.012),
            pointOn(road, t + halfLength / dirLen, f1, 0.11), pointOn(road, t + halfLength / dirLen, f0, 0.11)], col, shade);
        }
        bumps.push({ x, z, dirX, dirZ, halfLength, halfWidth, roadWidth: road.rw });
        pieces++;
      }
    }

    // Drain grate collars along Lagos-style gutters every ~14 m.
    if (style.drain && road.rw >= 5) {
      const grateCount = Math.min(6, Math.floor(len / 14));
      for (let i = 0; i < grateCount && pieces < budget; i++) {
        const t = (6 + i * 14) / len;
        if (t >= 0.97) break;
        for (const side of [-1, 1]) {
          const inner = halfW + 0.18, outer = halfW + 0.5;
          const c = pointOn(road, t, side * (inner + outer) / 2, 0.03);
          if (blocked(c[0], c[2])) continue;
          quad([pointOn(road, t - 0.025, side * inner, 0.03), pointOn(road, t - 0.025, side * outer, 0.03),
            pointOn(road, t + 0.025, side * outer, 0.03), pointOn(road, t + 0.025, side * inner, 0.03)], GRATE, shade * 0.86);
          pieces++;
        }
        if (pieces >= budget) break;
      }
    }

    // Bus-stop lay-by with shelter on wider streets, roughly one per 90 m of road.
    if (road.rw >= 4.5 && len >= 20 && shelters.length < shelterBudget && hashRoad(road, 7) > 0.5) {
      const t = 0.35 + hashRoad(road, 8) * 0.3;
      const side = hashRoad(road, 9) > 0.5 ? 1 : -1;
      const base = pointOn(road, t, side * (halfW + 2.7), 0);
      if (!blocked(base[0], base[2])) {
        const dx = (road.x2 - road.x1) / len, dz = (road.z2 - road.z1) / len;
        const sx = -dz * side, sz = dx * side;
        const gy = elevation.height(base[0], base[2]);
        const at = (u, v, h) => [
          base[0] + dx * u + sx * v, gy + h, base[2] + dz * u + sz * v
        ];
        const roofHex = BRT_BLUE;
        // Four posts
        for (const u of [-2.1, 2.1]) {
          for (const v of [-0.7, 0.7]) {
            const c = [at(u, v, 0), at(u + 0.11, v, 0), at(u + 0.11, v, 2.45), at(u, v, 2.45)];
            quad(c, STEEL, shade);
          }
        }
        // Flat canopy and bench
        const roof = [at(-2.5, -1.05, 2.45), at(-2.5, 1.05, 2.45), at(2.5, 1.05, 2.5), at(2.5, -1.05, 2.5)];
        quad(roof, roofHex, shade);
        shelters.push({ x: base[0], z: base[2], y: gy, dirX: dx, dirZ: dz, sideX: sx, sideZ: sz });
        const bench = [at(-1.6, -0.55, 0.45), at(-1.6, 0.05, 0.45), at(1.6, 0.05, 0.5), at(1.6, -0.55, 0.5)];
        quad(bench, 0x6b4a2f, shade);
        pieces += 3;
      }
    }
  }

  let mesh = null;
  if (positions.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Street detail';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
  }
  return { mesh, bumps, shelters };
}
