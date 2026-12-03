import * as THREE from 'three';

const profiles = {
  lagos: { pavement: 0xa9a39b, curb: 0xbcb4a5, verge: 0x797865, asphalt: 0xa9aeb4, width: 1.65, drain: true },
  abuja: { pavement: 0xbdb8ab, curb: 0xd3cdbd, verge: 0x727b51, asphalt: 0xb8bbc0, width: 2.2, drain: false },
  north: { pavement: 0xb39a7c, curb: 0xc4ae90, verge: 0xa48962, asphalt: 0xb8afa1, width: 1.05, drain: false },
  coast: { pavement: 0x9ea69e, curb: 0xaeb7ad, verge: 0x626e51, asphalt: 0xa0aaad, width: 1.5, drain: true },
  inland: { pavement: 0xa9a295, curb: 0xbcb3a3, verge: 0x85745b, asphalt: 0xafb1b4, width: 1.35, drain: false },
};

export function getRegionalStreetStyle(lagosDistrict, architecture) {
  if (lagosDistrict) return profiles.lagos;
  if (architecture.id?.startsWith('abuja-') || architecture.region === 'fct-abuja') return profiles.abuja;
  if (architecture.region === 'north-sahel') return profiles.north;
  if (architecture.palms) return profiles.coast;
  return profiles.inland;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const CELL = 24;

function indexBounds(items, boundsOf) {
  const cells = new Map();
  for (const item of items) {
    const bounds = boundsOf(item);
    const minX = Math.floor(bounds.minX / CELL);
    const maxX = Math.floor(bounds.maxX / CELL);
    const minZ = Math.floor(bounds.minZ / CELL);
    const maxZ = Math.floor(bounds.maxZ / CELL);
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const key = x + ',' + z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(item);
      }
    }
  }
  return cells;
}

function nearbyAt(cells, x, z) {
  return cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? [];
}

function overlapsAnotherRoad(cells, road, x, z, y) {
  const nearby = nearbyAt(cells, x, z);
  return nearby.some((other) => {
    if (other === road) return false;
    const dx = other.x2 - other.x1;
    const dz = other.z2 - other.z1;
    const f = THREE.MathUtils.clamp(((x - other.x1) * dx + (z - other.z1) * dz) / (dx * dx + dz * dz), 0, 1);
    if (Math.abs(y - THREE.MathUtils.lerp(other.y1, other.y2, f)) > 1.1) return false;
    return Math.hypot(x - other.x1 - dx * f, z - other.z1 - dz * f) < other.rw / 2 + 0.4;
  });
}

export function buildRegionalStreetEdges({ roads, style, water, buildings, elevation, urban, budget }) {
  const cells = indexBounds(roads, (road) => {
    const pad = road.rw / 2 + 0.45;
    return {
      minX: Math.min(road.x1, road.x2) - pad, maxX: Math.max(road.x1, road.x2) + pad,
      minZ: Math.min(road.z1, road.z2) - pad, maxZ: Math.max(road.z1, road.z2) + pad
    };
  });
  const obstacles = indexBounds([...buildings, ...water], (box) => ({
    minX: box.minX - 0.15, maxX: box.maxX + 0.15,
    minZ: box.minZ - 0.15, maxZ: box.maxZ + 0.15
  }));
  const positions = [];
  const colors = [];
  const tint = new THREE.Color();
  const pushStrip = (corners, hex, shade) => {
    tint.setHex(hex).multiplyScalar(shade);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  let pieces = 0;
  for (const road of roads) {
    if (pieces >= budget) break;
    if (!road.streetEdges) continue;
    const dx = road.x2 - road.x1;
    const dz = road.z2 - road.z1;
    const len = Math.hypot(dx, dz);
    if (len < 4.5) continue;
    const halfWidth = road.rw / 2;
    const paved = urban && road.rw >= 6;
    const width = paved ? style.width : 0.58;
    const sections = Math.ceil((len - 3) / 5);
    const blocked = (point) => {
      const [x, y, z] = point;
      const within = (box) => x >= box.minX - 0.15 && x <= box.maxX + 0.15 && z >= box.minZ - 0.15 && z <= box.maxZ + 0.15;
      return overlapsAnotherRoad(cells, road, x, z, y) || nearbyAt(obstacles, x, z).some(within);
    };

    for (let section = 0; section < sections && pieces < budget; section++) {
      const from = (1.5 + section * (len - 3) / sections) / len;
      const to = (1.5 + (section + 1) * (len - 3) / sections) / len;
      for (const side of [-1, 1]) {
        if (pieces >= budget) break;
        const point = (t, offset, rise) => {
          const x = road.x1 + dx * t + dz / len * offset * side;
          const z = road.z1 + dz * t - dx / len * offset * side;
          const y = THREE.MathUtils.lerp(road.y1, road.y2, t);
          return [x, rise === null ? elevation.height(x, z) + 0.055 : y + rise, z];
        };
        const outer = halfWidth + width;
        const safe = [from, (from + to) / 2, to].every((t) =>
          !blocked(point(t, halfWidth + 0.1, 0)) && !blocked(point(t, outer, 0)));
        if (!safe) continue;

        const shade = 0.91 + 0.09 * Math.cos(road.x1 * 0.31 + road.z1 * 0.19 + section);
        const strip = (a, b, low, high, color) => {
          const corners = [point(from, a, low), point(to, a, low), point(to, b, high), point(from, b, high)];
          if (side < 0) corners.reverse();
          pushStrip(corners, color, shade);
        };
        if (!paved) {
          strip(halfWidth, outer, -0.045, null, style.verge);
        } else {
          const curb = halfWidth + 0.16;
          const walk = curb + (style.drain ? 0.35 : 0);
          strip(halfWidth, curb, 0.105, 0.105, style.curb);
          strip(halfWidth, halfWidth, -0.01, 0.105, style.curb);
          if (style.drain) strip(curb, walk, 0.02, 0.02, 0x555b54);
          // Lagos pothole patches: darker asphalt dabs on the carriageway edge
          if ((road.x1 * 0.37 + road.z1 * 0.73 + section * 1.7) % 1 > 0.72) strip(halfWidth - 1.1, halfWidth - 0.2, 0.115, 0.115, 0x3a3f45);
          strip(walk, outer - 0.1, 0.08, 0.075, style.pavement);
          strip(outer - 0.1, outer, 0.075, null, style.verge);
        }
        pieces++;
      }
    }
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Regional street edges';
  mesh.receiveShadow = true;
  return mesh;
}
