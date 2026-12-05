export function chooseBoatStep(sampleWater, x, z, surface, nextX, nextZ, out) {
  const nextSurface = sampleWater(nextX, nextZ);
  if (Number.isFinite(nextSurface) || !Number.isFinite(surface)) {
    out.x = nextX;
    out.z = nextZ;
    out.height = nextSurface;
    return true;
  }

  out.x = x;
  out.z = z;
  out.height = surface;
  const acrossX = sampleWater(nextX, z);
  if (Number.isFinite(acrossX) && nextX !== x) {
    out.x = nextX;
    out.height = acrossX;
  } else {
    const acrossZ = sampleWater(x, nextZ);
    if (Number.isFinite(acrossZ)) {
      out.z = nextZ;
      out.height = acrossZ;
    }
  }
  return false;
}

export function hullWave(x, z, time) {
  return Math.sin(x * 0.048 + z * 0.022 + time * 1.15) * 0.12
    + Math.cos(x * 0.036 - z * 0.062 - time * 0.92) * 0.07;
}
