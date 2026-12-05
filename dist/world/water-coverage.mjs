export function containsMappedWater(features, x, z) {
  for (let f = 0; f < features.length; f++) {
    let inside = false;
    const rings = features[f];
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
    if (inside) return true;
  }
  return false;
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
