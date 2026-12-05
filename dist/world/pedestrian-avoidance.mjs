export function pedestrianEscapeSide(vehicle, x, y, z, preferredSide) {
  if (!vehicle) return 0;
  const p = vehicle.root.position;
  if (Math.abs(p.y - y) > 1.5) return 0;
  const { vx, vz } = vehicle.state;
  const speedSquared = vx * vx + vz * vz;
  if (speedSquared < 30.25) return 0;
  const dx = x - p.x;
  const dz = z - p.z;
  const arrival = (dx * vx + dz * vz) / speedSquared;
  if (arrival < 0 || arrival > 1.15) return 0;
  const lateral = (dx * vz - dz * vx) / Math.sqrt(speedSquared);
  if (Math.abs(lateral) > 2.2) return 0;
  return Math.abs(lateral) < 0.1 ? preferredSide : Math.sign(lateral);
}
