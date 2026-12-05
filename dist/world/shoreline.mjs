import { BufferAttribute, BufferGeometry } from 'three';

export function shorelineEdges(points, bounds, limit = 512) {
  const edges = [];
  for (let i = 0, j = points.length - 2; i < points.length && edges.length < limit; j = i, i += 2) {
    const ax = points[j], az = points[j + 1];
    const bx = points[i], bz = points[i + 1];
    // Clipped MVT edges lie on or outside the unbuffered tile boundary.
    if ((ax <= bounds.minX + 0.35 && bx <= bounds.minX + 0.35)
      || (ax >= bounds.maxX - 0.35 && bx >= bounds.maxX - 0.35)
      || (az <= bounds.minZ + 0.35 && bz <= bounds.minZ + 0.35)
      || (az >= bounds.maxZ - 0.35 && bz >= bounds.maxZ - 0.35)) continue;
    const dx = bx - ax, dz = bz - az;
    if (dx * dx + dz * dz < 0.2) continue;
    let lo = 0, hi = 1;
    if (Math.abs(dx) > 1e-8) {
      const first = (bounds.minX - ax) / dx, last = (bounds.maxX - ax) / dx;
      lo = Math.max(lo, Math.min(first, last));
      hi = Math.min(hi, Math.max(first, last));
    }
    if (Math.abs(dz) > 1e-8) {
      const first = (bounds.minZ - az) / dz, last = (bounds.maxZ - az) / dz;
      lo = Math.max(lo, Math.min(first, last));
      hi = Math.min(hi, Math.max(first, last));
    }
    if (hi <= lo) continue;
    edges.push([ax + dx * lo, az + dz * lo, ax + dx * hi, az + dz * hi]);
  }
  return edges;
}

export function buildShorelineRibbon(polygon, bounds, y, width, intensity, maxSegments) {
  const outer = polygon[0].points;
  let winding = 0;
  for (let i = 0, j = outer.length - 2; i < outer.length; j = i, i += 2) {
    winding += outer[j] * outer[i + 1] - outer[i] * outer[j + 1];
  }
  const side = Math.sign(winding);
  if (!side) return null;
  const positions = [], normals = [], coast = [], indices = [];
  let remaining = maxSegments;
  for (const ring of polygon) {
    if (remaining <= 0) break;
    for (const [ax, az, bx, bz] of shorelineEdges(ring.points, bounds, remaining)) {
      const dx = bx - ax, dz = bz - az;
      const length = Math.hypot(dx, dz);
      const nx = -dz * side / length, nz = dx * side / length;
      const start = positions.length / 3;
      positions.push(ax, y, az, bx, y, bz, bx + nx * width, y, bz + nz * width, ax + nx * width, y, az + nz * width);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      coast.push(intensity, 0, intensity, 0, intensity, 1, intensity, 1);
      if (side > 0) indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
      else indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      remaining--;
    }
  }
  if (!indices.length) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('shoreData', new BufferAttribute(new Float32Array(coast), 2));
  geometry.setIndex(indices);
  return geometry;
}
