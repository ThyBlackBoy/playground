export function sampleMappedWaterHeight(features, x, z) {
  let height = -Infinity;
  for (let f = 0; f < features.length; f++) {
    let inside = false;
    const { rings, surfaceY } = features[f];
    for (let r = 0; r < rings.length; r++) {
      const { minX, maxX, minZ, maxZ, points } = rings[r];
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const az = points[i + 1];
        const bz = points[j + 1];
        if ((az > z) !== (bz > z) && x < points[i] + (points[j] - points[i]) * (z - az) / (bz - az)) {
          inside = !inside;
        }
      }
    }
    if (inside) height = Math.max(height, surfaceY);
  }
  return height;
}

export function keepNpcOnDryLand(terrain, fromX, fromZ, toX, toZ, out) {
  const water = terrain.isWaterAt;
  if (!water || (!water(toX, toZ) && (fromX === undefined
    || !water((fromX + toX) * 0.5, (fromZ + toZ) * 0.5)))) {
    out.x = toX;
    out.z = toZ;
    return true;
  }
  if (fromX === undefined || water(fromX, fromZ)) return false;
  // Keep the final position on the dry side, even after a solid pushes it.
  out.x = fromX;
  out.z = fromZ;
  if (!water(toX, fromZ) && !water((fromX + toX) * 0.5, fromZ)) out.x = toX;
  else if (!water(fromX, toZ) && !water(fromX, (fromZ + toZ) * 0.5)) out.z = toZ;
  return true;
}

// MVT polygon rings are stored exterior-first, with holes wound the opposite way.
export function groupWaterRings(rings) {
  const polygons = [];
  let exteriorSign = 0;
  for (const ring of rings) {
    const points = ring.points;
    let twiceArea = 0;
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      twiceArea += points[j] * points[i + 1] - points[i] * points[j + 1];
    }
    const sign = Math.sign(twiceArea);
    if (!sign) continue;
    if (!exteriorSign) exteriorSign = sign;
    if (sign === exteriorSign) polygons.push([ring]);
    else polygons.at(-1).push(ring);
  }
  return polygons;
}
