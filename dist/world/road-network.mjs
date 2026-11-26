// Drive the same polylines used by the road mesh and surface sampler.
const NODE_TOLERANCE = 1.15;
const HEIGHT_TOLERANCE = 1.25;
const CELL = 16;

const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function buildRoadNetwork(segments, x, z, radius = 330) {
  const nodes = [];
  const edges = new Map();
  const nodeBuckets = new Map();
  const segmentBuckets = new Map();
  const candidates = [];

  function nodeAt(x, y, z) {
    let nearest = null;
    let best = NODE_TOLERANCE ** 2;
    for (let dz = -CELL; dz <= CELL; dz += CELL) {
      for (let dx = -CELL; dx <= CELL; dx += CELL) {
        for (const node of nodeBuckets.get(key(x + dx, z + dz)) || []) {
          const d2 = (x - node.x) ** 2 + (z - node.z) ** 2;
          if (d2 >= best || Math.abs(y - node.y) > HEIGHT_TOLERANCE) continue;
          nearest = node;
          best = d2;
        }
      }
    }
    if (nearest) return nearest;
    const node = { x, y, z, id: nodes.length, exits: [] };
    nodes.push(node);
    const bucketKey = key(x, z);
    if (!nodeBuckets.has(bucketKey)) nodeBuckets.set(bucketKey, []);
    nodeBuckets.get(bucketKey).push(node);
    return node;
  }

  for (const s of segments) {
    if (Math.abs((s.x1 + s.x2) * 0.5 - x) > radius || Math.abs((s.z1 + s.z2) * 0.5 - z) > radius) continue;
    if (s.drivable === false) continue;
    const a = nodeAt(s.x1, s.y1, s.z1);
    const b = nodeAt(s.x2, s.y2, s.z2);
    if (a !== b) candidates.push({ a, b, s });
  }

  for (const candidate of candidates) {
    const { a, b, s } = candidate;
    if (s.connectCrossings === false || s.isBridge) continue;
    const dx = b.x - a.x, dz = b.z - a.z;
    const checked = new Set();
    for (let z = Math.min(a.z, b.z); z < Math.max(a.z, b.z) + CELL; z += CELL) {
      for (let x = Math.min(a.x, b.x); x < Math.max(a.x, b.x) + CELL; x += CELL) {
        const cell = key(x, z);
        let bucket = segmentBuckets.get(cell);
        if (!bucket) {
          bucket = [];
          segmentBuckets.set(cell, bucket);
        }
        for (const other of bucket) {
          if (other === candidate || checked.has(other)) continue;
          checked.add(other);
          const ex = other.b.x - other.a.x, ez = other.b.z - other.a.z;
          const cross = dx * ez - dz * ex;
          if (Math.abs(cross) < 0.01) continue;
          const ux = other.a.x - a.x, uz = other.a.z - a.z;
          const t = (ux * ez - uz * ex) / cross;
          const u = (ux * dz - uz * dx) / cross;
          if (t <= 0.01 || t >= 0.99 || u <= 0.01 || u >= 0.99) continue;
          const ay = a.y + (b.y - a.y) * t;
          const by = other.a.y + (other.b.y - other.a.y) * u;
          if (Math.abs(ay - by) < HEIGHT_TOLERANCE) nodeAt(a.x + dx * t, (ay + by) * 0.5, a.z + dz * t);
        }
        bucket.push(candidate);
      }
    }
  }

  function addEdge(a, b, s) {
    const id = `${a.x},${a.y},${a.z}>${b.x},${b.y},${b.z}`;
    if (edges.has(id)) return;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.35) return;
    const ux = (b.x - a.x) / len;
    const uz = (b.z - a.z) / len;
    const lane = clamp(s.rw * 0.23, 0.75, 2.15);
    const edge = { id, a, b, len, ux, uz, lane, yaw: Math.atan2(ux, uz), speed: s.speed || 9 };
    edges.set(id, edge);
    a.exits.push(edge);
  }

  for (const { a, b, s } of candidates) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const cuts = [{ t: 0, node: a }, { t: 1, node: b }];
    const d2 = dx * dx + dz * dz;
    // A lower-detail map tile can omit the shared vertex of a T junction.
    for (let z = Math.min(a.z, b.z) - NODE_TOLERANCE; z < Math.max(a.z, b.z) + CELL + NODE_TOLERANCE; z += CELL) {
      for (let x = Math.min(a.x, b.x) - NODE_TOLERANCE; x < Math.max(a.x, b.x) + CELL + NODE_TOLERANCE; x += CELL) {
        for (const node of nodeBuckets.get(key(x, z)) || []) {
          if (node === a || node === b) continue;
          const t = ((node.x - a.x) * dx + (node.z - a.z) * dz) / d2;
          if (t <= 0.02 || t >= 0.98) continue;
          if (Math.abs(node.y - (a.y + (b.y - a.y) * t)) > HEIGHT_TOLERANCE) continue;
          if ((node.x - a.x - dx * t) ** 2 + (node.z - a.z - dz * t) ** 2 < NODE_TOLERANCE ** 2) cuts.push({ t, node });
        }
      }
    }
    cuts.sort((a, b) => a.t - b.t);
    for (let i = 1; i < cuts.length; i++) {
      const from = cuts[i - 1].node, to = cuts[i].node;
      if (s.oneway !== -1) addEdge(from, to, s);
      if (s.oneway !== 1) addEdge(to, from, s);
    }
  }
  const links = stitchRoadGaps(edges, nodeBuckets, nodeAt, addEdge);
  return { edges, nodes, links };
}

const GAP_MAX = 14;

function hasForwardExit(edge) {
  for (let i = 0; i < edge.b.exits.length; i++) {
    const other = edge.b.exits[i];
    if (other.b === edge.a) continue;
    if (edge.ux * other.ux + edge.uz * other.uz > -0.2) return true;
  }
  return false;
}

function segmentHit(px, pz, dx, dz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const cross = dx * vz - dz * vx;
  if (Math.abs(cross) < 1e-3) return null;
  const ox = ax - px;
  const oz = az - pz;
  const t = (ox * vz - oz * vx) / cross;
  const u = (ox * dz - oz * dx) / cross;
  if (t <= 0.05 || t > 1 || u < -0.02 || u > 1.02) return null;
  return { t, u, x: px + dx * t, z: pz + dz * t };
}

function detachEdge(edges, edge) {
  edges.delete(edge.id);
  edge.a.exits = edge.a.exits.filter((item) => item !== edge);
}

function splitEdge(edges, edge, node, addEdge) {
  const reverseId = `${edge.b.x},${edge.b.y},${edge.b.z}>${edge.a.x},${edge.a.y},${edge.a.z}`;
  const reverse = edges.get(reverseId);
  const spec = { rw: edge.lane / 0.23, speed: edge.speed };
  detachEdge(edges, edge);
  if (reverse) detachEdge(edges, reverse);
  addEdge(edge.a, node, spec);
  addEdge(node, edge.b, spec);
  if (reverse) {
    addEdge(edge.b, node, spec);
    addEdge(node, edge.a, spec);
  }
}

// OSM tiles often leave a few metres between a stem and the road it should meet.
// Bridge those misses so traffic can turn instead of dying at a cut end.
function bucketEdges(edges) {
  const buckets = new Map();
  for (const edge of edges.values()) {
    const minX = Math.min(edge.a.x, edge.b.x);
    const maxX = Math.max(edge.a.x, edge.b.x);
    const minZ = Math.min(edge.a.z, edge.b.z);
    const maxZ = Math.max(edge.a.z, edge.b.z);
    for (let z = minZ; z <= maxZ + 0.01; z += CELL) {
      for (let x = minX; x <= maxX + 0.01; x += CELL) {
        const bucketKey = key(x, z);
        let bucket = buckets.get(bucketKey);
        if (!bucket) buckets.set(bucketKey, bucket = []);
        bucket.push(edge);
      }
    }
  }
  return buckets;
}

function liveEdgeAt(edges, x, y, z) {
  let best = null;
  let bestDist = 0.8;
  for (const edge of edges.values()) {
    const dx = edge.b.x - edge.a.x;
    const dz = edge.b.z - edge.a.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 0.01) continue;
    const t = ((x - edge.a.x) * dx + (z - edge.a.z) * dz) / d2;
    if (t <= 0.02 || t >= 0.98) continue;
    const px = edge.a.x + dx * t;
    const pz = edge.a.z + dz * t;
    const dist = Math.hypot(px - x, pz - z);
    const py = edge.a.y + (edge.b.y - edge.a.y) * t;
    if (dist < bestDist && Math.abs(py - y) < 1.8) {
      best = edge;
      bestDist = dist;
    }
  }
  return best;
}

function stitchRoadGaps(edges, nodeBuckets, nodeAt, addEdge) {
  const links = [];
  const joined = new Set();
  const edgeBuckets = bucketEdges(edges);
  const openIds = [];
  for (const edge of edges.values()) {
    if (!hasForwardExit(edge)) openIds.push(edge.id);
  }
  for (let n = 0; n < openIds.length; n++) {
    const edge = edges.get(openIds[n]);
    if (!edge || hasForwardExit(edge)) continue;
    const reachX = edge.ux * GAP_MAX;
    const reachZ = edge.uz * GAP_MAX;
    let best = null;
    for (let dz = -CELL; dz <= CELL; dz += CELL) {
      for (let dx = -CELL; dx <= CELL; dx += CELL) {
        for (const node of nodeBuckets.get(key(edge.b.x + dx, edge.b.z + dz)) || []) {
          if (node === edge.a || node === edge.b) continue;
          const vx = node.x - edge.b.x;
          const vz = node.z - edge.b.z;
          const along = vx * edge.ux + vz * edge.uz;
          const lateral = Math.abs(vx * edge.uz - vz * edge.ux);
          if (along < 1.4 || along > GAP_MAX || lateral > 2.4) continue;
          if (Math.abs(node.y - edge.b.y) > 1.8) continue;
          if (!best || along < best.dist) best = { node, dist: along, y: node.y };
        }
      }
    }
    const seen = new Set();
    for (let step = 0; step <= GAP_MAX; step += 8) {
      const buckets = edgeBuckets.get(key(edge.b.x + edge.ux * step, edge.b.z + edge.uz * step));
      if (!buckets) continue;
      for (let i = 0; i < buckets.length; i++) {
        const other = buckets[i];
        if (seen.has(other) || other.a === edge.b || other.b === edge.b || other.a === edge.a) continue;
        seen.add(other);
        const hit = segmentHit(edge.b.x, edge.b.z, reachX, reachZ, other.a.x, other.a.z, other.b.x, other.b.z);
        if (!hit) continue;
        const y = other.a.y + (other.b.y - other.a.y) * Math.min(1, Math.max(0, hit.u));
        if (Math.abs(y - edge.b.y) > 1.8) continue;
        const dist = hit.t * GAP_MAX;
        if (best && dist >= best.dist) continue;
        const target = hit.u < 0.08 ? other.a : hit.u > 0.92 ? other.b : null;
        best = { node: target, other, hit, dist, y };
      }
    }
    if (!best) continue;
    let target = best.node;
    if (!target) {
      target = nodeAt(best.hit.x, best.y, best.hit.z);
      const host = edges.has(best.other.id) ? best.other : liveEdgeAt(edges, best.hit.x, best.y, best.hit.z);
      if (host && target !== host.a && target !== host.b) splitEdge(edges, host, target, addEdge);
    }
    if (target === edge.a || target === edge.b) continue;
    if (edge.b.exits.some((item) => item.b === target)) continue;
    const pair = edge.b.id < target.id ? `${edge.b.id}:${target.id}` : `${target.id}:${edge.b.id}`;
    if (joined.has(pair)) continue;
    joined.add(pair);
    const spec = { rw: Math.max(5.5, edge.lane / 0.23), speed: Math.min(edge.speed || 9, 9) };
    const reverseId = `${edge.b.x},${edge.b.y},${edge.b.z}>${edge.a.x},${edge.a.y},${edge.a.z}`;
    addEdge(edge.b, target, spec);
    if (edges.has(reverseId)) addEdge(target, edge.b, spec);
    links.push({
      x1: edge.b.x, y1: edge.b.y, z1: edge.b.z,
      x2: target.x, y2: target.y, z2: target.z, rw: spec.rw
    });
  }
  return links;
}

export function nextRoadEdge(edge, turnSeed) {
  const exits = edge.b.exits;
  let next = null, best = -Infinity;
  for (let i = 0; i < exits.length; i++) {
    const other = exits[i];
    const alignment = edge.ux * other.ux + edge.uz * other.uz;
    const score = alignment * 0.64 + ((turnSeed + i * 0.618) % 1) * 0.85;
    if (score > best && alignment > -0.92) {
      next = other;
      best = score;
    }
  }
  return next || exits.find((other) => other.b === edge.a) || null;
}

export function sampleTrafficLane(edge, distance, previous, next, out) {
  const t = clamp(distance / edge.len, 0, 1);
  let nx = edge.uz * edge.lane, nz = -edge.ux * edge.lane;
  // Miter nearby lane centerlines around the shared junction.
  const adjacent = distance < edge.len * 0.5 ? previous : next;
  if (adjacent) {
    const approach = Math.min(distance, edge.len - distance);
    const amount = Math.max(0, 1 - approach / 2.6) * 0.5;
    nx += (adjacent.uz * adjacent.lane - nx) * amount;
    nz += (-adjacent.ux * adjacent.lane - nz) * amount;
  }
  out.x = edge.a.x + (edge.b.x - edge.a.x) * t + nx;
  out.y = edge.a.y + (edge.b.y - edge.a.y) * t;
  out.z = edge.a.z + (edge.b.z - edge.a.z) * t + nz;
  return out;
}
