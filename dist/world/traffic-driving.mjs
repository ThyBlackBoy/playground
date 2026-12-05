import { _actors, _gridState, _staticAabbBuckets, INV_CELL, packCellKey } from './spatial-grid.mjs';
import { nextRoadEdge, sampleTrafficLane } from './road-network.mjs';

const lanePoint = { x: 0, y: 0, z: 0 };
const aheadPoint = { x: 0, y: 0, z: 0 };
const MIN_GAP = 0.8;

export function setTrafficRoute(car, edge, distance) {
  car.edge = edge;
  car.previous = null;
  car.next = nextRoadEdge(edge, car.turnSeed);
  car.distance = distance;
  car.root.rotation.y = edge.yaw;
  sampleTrafficLane(edge, distance, null, car.next, car.root.position);
}

export function trafficLaneOverlapsBuilding(x, y, z, margin, ignoreStreetFurniture = false) {
  const gx = Math.floor(x * INV_CELL), gz = Math.floor(z * INV_CELL);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const boxes = _staticAabbBuckets.get(packCellKey(gx + dx, gz + dz));
      if (!boxes) continue;
      for (const b of boxes) {
        if (ignoreStreetFurniture && b.isStreetFurniture) continue;
        if (y + 0.7 > b.maxY || (b.minY != null && y + 1 < b.minY)) continue;
        if (x + margin > b.minX && x - margin < b.maxX && z + margin > b.minZ && z - margin < b.maxZ) return true;
      }
    }
  }
  return false;
}

/** Deterministic 24 s traffic-light phase at 3+ way urban junctions (12 s NS green / 12 s EW green). */
export function isJunctionRedLight(edge, signalClock) {
  if (signalClock == null || !edge || !edge.b || !edge.b.exits || edge.b.exits.length < 3) return false;
  const hx = Math.round((edge.b.x || 0) / 24);
  const hz = Math.round((edge.b.z || 0) / 24);
  const offset = Math.abs((hx * 7 + hz * 13) % 24);
  const phase = (signalClock + offset) % 24;
  const isNorthSouth = Math.abs(edge.uz || 0) >= Math.abs(edge.ux || 0);
  return isNorthSouth ? phase >= 12 : phase < 12;
}

export function stepTrafficCar(car, dt, wetness, horn, signalClock = null) {
  const edge = car.edge;
  const pos = car.root.position;
  const recover = Math.exp(-4.5 * dt);
  car.impactOffsetX = (car.impactOffsetX || 0) * recover;
  car.impactOffsetZ = (car.impactOffsetZ || 0) * recover;
  const remaining = Math.max(0, edge.len - car.distance);
  const brake = 5.2 - wetness * 1.6;
  const yaw = car.root.rotation.y;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const approach = car.collisionHalfL + 2.8 + car.speed * 1.1;
  let free = car.next ? Infinity : remaining;
  let humanInWay = false;

  // Junction traffic light: brake smoothly behind stop line on red, roll on green
  if (signalClock != null && remaining < 24 && remaining > 1.0 && isJunctionRedLight(edge, signalClock)) {
    free = Math.min(free, Math.max(0, remaining - car.collisionHalfL - 2.2));
  }

  for (let i = 0; i < _gridState.actorCount; i++) {
    const actor = _actors[i];
    if (actor.ref === car || Math.abs(pos.y - actor.y) > 2.05) continue;
    const dx = actor.x - pos.x, dz = actor.z - pos.z;
    const front = dx * fx + dz * fz;
    if (front < -0.25 || front > approach + 3) continue;
    const side = Math.abs(dx * fz - dz * fx);
    const sideSize = actor.kind === 1 ? 0.85 : actor.r + 0.45;
    if (side > car.collisionHalfW + sideSize) continue;
    const actorFront = actor.kind === 1 ? actor.halfL : actor.r;
    free = Math.min(free, front - car.collisionHalfL - actorFront - MIN_GAP);
    if (actor.kind === 0 || actor.kind === 2) {
      if (front < car.collisionHalfL + 8) humanInWay = true;
    }
  }

  const far = Math.min(remaining, car.collisionHalfL + Math.max(1.6, car.speed * 0.55));
  sampleTrafficLane(edge, car.distance + far, car.previous, car.next, aheadPoint);
  if (trafficLaneOverlapsBuilding(aheadPoint.x, aheadPoint.y, aheadPoint.z, car.collisionHalfW * 0.8)) {
    free = Math.min(free, Math.max(0, far - car.collisionHalfL - MIN_GAP));
  }

  const next = car.next;
  const turn = next ? Math.max(0, 1 - (edge.ux * next.ux + edge.uz * next.uz)) : 0;
  const cornerSpeed = turn > 0.14 ? Math.sqrt(12 + 2 * brake * remaining) : Infinity;
  const stopSpeed = Math.sqrt(2 * brake * Math.max(0, free));
  const want = Math.min(car.cruise, edge.speed * (1 - wetness * 0.24), cornerSpeed, stopSpeed);
  car.speed += Math.max(-brake * dt, Math.min(2.6 * dt, want - car.speed));
  car.hornCooldown -= dt;
  if (humanInWay && free < 6 && car.hornCooldown <= 0) {
    horn?.(pos, car.index);
    car.hornCooldown = 3.8 + car.turnSeed * 1.8;
  }

  // Danfo bus-stop dwell: yellow danfos pause periodically to load passengers
  if (car.isDanfo) {
    car.stopTimer = (car.stopTimer || 0) - dt;
    if (car.stopTimer <= -14 - (car.turnSeed || 0) * 8) car.stopTimer = 3.2;
    if (car.stopTimer > 0) {
      car.speed += Math.max(-brake * dt * 2, 0 - car.speed);
      car.distance += Math.min(car.speed * dt, Math.max(0, free));
      sampleTrafficLane(car.edge, car.distance, car.previous, car.next, lanePoint);
      pos.x = lanePoint.x + car.impactOffsetX; pos.y = lanePoint.y; pos.z = lanePoint.z + car.impactOffsetZ;
      return;
    }
  }
  // Keke weave: nimble trikes drift side-to-side through gaps
  let weaveX = 0, weaveZ = 0;
  if (car.isKeke) {
    car.weavePhase = (car.weavePhase || 0) + dt * 1.7;
    const weave = Math.sin(car.weavePhase) * 0.9;
    weaveX = Math.cos(yaw) * weave * 0.4;
    weaveZ = -Math.sin(yaw) * weave * 0.4;
  }
  car.distance += Math.min(car.speed * dt, Math.max(0, free));
  while (car.distance >= car.edge.len && car.next) {
    car.previous = car.edge;
    car.edge = car.next;
    car.distance -= car.previous.len;
    car.turnSeed = (car.turnSeed + 0.414) % 1;
    car.next = nextRoadEdge(car.edge, car.turnSeed);
  }
  car.distance = Math.min(car.distance, car.edge.len);

  sampleTrafficLane(car.edge, car.distance, car.previous, car.next, lanePoint);
  pos.x = lanePoint.x + weaveX + car.impactOffsetX;
  pos.y = lanePoint.y;
  pos.z = lanePoint.z + weaveZ + car.impactOffsetZ;
  const turnDelta = Math.atan2(Math.sin(car.edge.yaw - yaw), Math.cos(car.edge.yaw - yaw));
  car.root.rotation.y += turnDelta * (1 - Math.exp(-8 * dt));
}
