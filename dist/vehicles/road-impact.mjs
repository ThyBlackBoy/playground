export function roadVehicleMass(vehicle) {
  if (!vehicle) return Infinity;
  const kind = vehicle.kind || vehicle.state?.kind;
  if (vehicle.isBrt) return 9300;
  if (vehicle.isDanfo || kind === 'danfo') return 2450;
  if (vehicle.isOkada || kind === 'okada') return 220;
  if (vehicle.isKeke || kind === 'keke') return 480;
  if (kind === 'executive-sedan') return 2580;
  if (kind === 'luxury-suv' || kind === 'suv') return 2550;
  return 1530;
}

export function normalImpactImpulse(closingSpeed, massA, massB, restitution) {
  if (closingSpeed <= 0) return 0;
  return (1 + restitution) * closingSpeed / (1 / massA + 1 / massB);
}

export function recordRoadContact(out, vehicle, other, pushX, pushZ) {
  const length = Math.hypot(pushX, pushZ);
  if (length < 1e-6) return;
  const nx = pushX / length;
  const nz = pushZ / length;
  const yaw = other?.root.rotation.y ?? 0;
  const ovx = other?.state?.vx ?? (other?.speed || 0) * Math.sin(yaw);
  const ovz = other?.state?.vz ?? (other?.speed || 0) * Math.cos(yaw);
  const closing = (ovx - vehicle.state.vx) * nx + (ovz - vehicle.state.vz) * nz;
  if (closing <= out.closing) return;
  out.closing = closing;
  out.normalX = nx;
  out.normalZ = nz;
  out.otherVehicle = other;
}

export function transferRoadImpulse(other, dvx, dvz) {
  if (!other) return;
  if (other.state) {
    other.state.vx += dvx;
    other.state.vz += dvz;
    return;
  }
  const yaw = other.root.rotation.y;
  const along = dvx * Math.sin(yaw) + dvz * Math.cos(yaw);
  other.speed = Math.max(0, Math.min(other.cruise * 1.3, other.speed + along));
  other.impactOffsetX = (other.impactOffsetX || 0) + dvx * 0.07;
  other.impactOffsetZ = (other.impactOffsetZ || 0) + dvz * 0.07;
  const offset = Math.hypot(other.impactOffsetX, other.impactOffsetZ);
  if (offset > 0.85) {
    other.impactOffsetX *= 0.85 / offset;
    other.impactOffsetZ *= 0.85 / offset;
  }
}
