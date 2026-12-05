import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import { createExecutiveSedan } from '../dist/vehicles/executive-sedan.mjs';
import { normalImpactImpulse, transferRoadImpulse } from '../dist/vehicles/road-impact.mjs';
import { buildRoadNetwork, sampleTrafficLane } from '../dist/world/road-network.mjs';
import { rebuildStaticWorld, resolveNpcSolidAndGround, resolveVehicleSolid, resolvePlayerSolid, syncDynamicActors } from '../dist/world/spatial-grid.mjs';
import { pedestrianEscapeSide } from '../dist/world/pedestrian-avoidance.mjs';
import { isJunctionRedLight, setTrafficRoute, stepTrafficCar } from '../dist/world/traffic-driving.mjs';

function road(x1, z1, x2, z2, y = 0, options = {}) {
  return { x1, z1, x2, z2, y1: y, y2: y, rw: 7, ...options };
}

test('road segments join at T-junctions and tile seams while overpasses stay separate', () => {
  const network = buildRoadNetwork([
    road(-25, 0, 0, 0), road(0.48, 0.1, 35, 0), road(0, -20, 0, -0.2),
    road(18, 0.8, 18, 22), road(0, -25, 0, 25, 5.6, { oneway: 1 })
  ], 0, 0);
  const seam = network.nodes.find((n) => n.x === 0 && n.y === 0 && n.z === 0);
  const tee = network.nodes.find((n) => n.x === 18 && n.y === 0);
  assert.equal(seam.exits.length, 3);
  assert.equal(tee.exits.length, 3);
  const high = [...network.edges.values()].filter((edge) => edge.a.y > 2);
  assert.equal(high.length, 1);
  assert.equal(high[0].b.exits.length, 0);
  assert.ok([...network.edges.values()].every((edge) => edge.a.y === edge.b.y));
});

test('junction lane positions agree between incoming and outgoing roads', () => {
  const network = buildRoadNetwork([road(0, -15, 0, 0), road(0, 0, 20, 0, 0, { rw: 9 })], 0, 0);
  const incoming = [...network.edges.values()].find((e) => e.a.z === -15);
  const outgoing = incoming.b.exits.find((e) => e.b.x === 20);
  assert.deepEqual(sampleTrafficLane(incoming, incoming.len, null, outgoing, {}),
    sampleTrafficLane(outgoing, 0, incoming, null, {}));
});

test('short gaps and near-miss junctions are bridged, parallel carriageways stay apart', () => {
  const gapped = buildRoadNetwork([road(0, 0, 0, 20), road(0, 26, 0, 50)], 0, 0);
  const end = gapped.nodes.find((n) => n.z === 20);
  assert.ok(end.exits.some((edge) => edge.b.z === 26));
  assert.equal(gapped.links.length, 1);

  const parallel = buildRoadNetwork([road(0, 0, 0, 40), road(6, 0, 6, 40)], 0, 0);
  assert.equal(parallel.links.length, 0);

  const stem = buildRoadNetwork([road(-20, 0, 20, 0), road(0, -24, 0, -5)], 0, 0);
  const join = stem.nodes.find((n) => Math.hypot(n.x, n.z) < 0.2 && n.y === 0);
  assert.ok(join);
  assert.ok(join.exits.length >= 3);
  assert.equal(stem.links.length, 1);
});

test('at-grade crossings are routable even when neither road has a shared source vertex', () => {
  const network = buildRoadNetwork([road(-12, 0, 12, 0), road(0, -12, 0, 12)], 0, 0);
  const crossing = network.nodes.find((n) => n.x === 0 && n.z === 0);
  assert.equal(crossing.exits.length, 4);
});

test('traffic yields and horns once before resuming, and blocks walking through cars', () => {
  rebuildStaticWorld();
  const network = buildRoadNetwork([road(0, 0, 0, 100)], 0, 0);
  const edge = network.edges.values().next().value;
  const car = {
    index: 0, turnSeed: 0.2, speed: 7, cruise: 10, hornCooldown: 0,
    collisionHalfW: 0.95, collisionHalfL: 2.2,
    root: { visible: true, position: {}, rotation: {} }
  };
  setTrafficRoute(car, edge, 5);
  const pos = car.root.position;
  const pedestrian = { x: pos.x, y: pos.y, z: pos.z + 8 };
  let horns = 0;
  for (let i = 0; i < 150; i++) {
    syncDynamicActors({ playerOnFoot: true, playerPos: pedestrian, traffic: [car] });
    stepTrafficCar(car, 1 / 60, 0.6, () => horns++);
  }
  assert.equal(horns, 1);
  assert.ok(car.speed < 0.1);
  assert.ok(pedestrian.z - pos.z >= car.collisionHalfL + 1);
  syncDynamicActors({ traffic: [car] });
  const contact = resolvePlayerSolid(pos.x, pos.z + 2, pos.x, pos.z + 3, pos.y, 0.36, [], {}, false);
  assert.ok(contact.z > pos.z + car.collisionHalfL);
  const stoppedAt = pos.z;
  for (let i = 0; i < 100; i++) {
    syncDynamicActors({ traffic: [car] });
    stepTrafficCar(car, 1 / 60, 0.6);
  }
  assert.ok(pos.z > stoppedAt + 2);
});

test('walking NPCs stay outside solid fixtures and trigger yielding traffic', () => {
  const terrain = { height: () => 0, normalInto: () => {} };
  rebuildStaticWorld({ colliders: [{ minX: 0, maxX: 2, minZ: 5, maxZ: 8, minY: 0, maxY: 2 }] });
  syncDynamicActors();
  const pedestrian = { solidX: -0.5, solidY: 0, solidZ: 6 };
  for (let i = 0; i < 60; i++) resolveNpcSolidAndGround(pedestrian, 0.7, 6, 1 / 60, terrain, null);
  assert.ok(pedestrian.solidX <= -0.33);

  rebuildStaticWorld();
  const edge = buildRoadNetwork([road(0, 0, 0, 80)], 0, 0).edges.values().next().value;
  const car = {
    index: 1, turnSeed: 0.4, speed: 6, cruise: 9, hornCooldown: 0,
    collisionHalfW: 0.95, collisionHalfL: 2.25,
    root: { visible: true, position: {}, rotation: {} }
  };
  setTrafficRoute(car, edge, 0);
  const npc = { holder: { visible: true, position: { x: car.root.position.x, y: 0, z: 7 } } };
  let horns = 0;
  for (let i = 0; i < 150; i++) {
    syncDynamicActors({ assignedNpcs: [npc], traffic: [car] });
    stepTrafficCar(car, 1 / 60, 0, () => horns++);
  }
  assert.ok(car.speed < 0.1);
  assert.equal(horns, 1);
});


test('junction traffic lights alternate NS and EW phases so cross-traffic never collides', () => {
  const node = { x: 0, z: 0, exits: [{}, {}, {}] };
  const nsEdge = { ux: 0, uz: 1, b: node };
  const ewEdge = { ux: 1, uz: 0, b: node };
  // Phase 0..11: NS green (false), EW red (true)
  assert.equal(isJunctionRedLight(nsEdge, 4), false);
  assert.equal(isJunctionRedLight(ewEdge, 4), true);
  // Phase 12..23: NS red (true), EW green (false)
  assert.equal(isJunctionRedLight(nsEdge, 16), true);
  assert.equal(isJunctionRedLight(ewEdge, 16), false);
});

test('vehicle contact impulses conserve momentum and respect restitution', () => {
  const m1 = 1530, m2 = 2450, before = 14;
  const impulse = normalImpactImpulse(before, m1, m2, 0.12);
  const a = before - impulse / m1;
  const b = impulse / m2;
  assert.ok(Math.abs(a * m1 + b * m2 - before * m1) < 1e-8);
  assert.ok(Math.abs(b - a - before * 0.12) < 1e-8);
  assert.equal(normalImpactImpulse(-3, m1, m2, 0.12), 0);
  const wall = normalImpactImpulse(before, m1, Infinity, 0.12);
  assert.ok(Math.abs(before - wall / m1 + before * 0.12) < 1e-8);
});

test('road solid solver reports the normal and approach speed of a wall impact', () => {
  const wall = { minX: -20, maxX: 20, minZ: 2, maxZ: 3, maxY: 8 };
  rebuildStaticWorld({ colliders: [wall] });
  syncDynamicActors({});
  const vehicle = { kind: 'danfo', state: { vx: 3, vz: 12 }, root: { position: { x: 0, z: -1 } } };
  const result = resolveVehicleSolid(vehicle, 0.3, 0.2, 0, 0, [wall], {});
  assert.equal(result.hitHard, true);
  assert.ok(Math.abs(result.normalX) < 1e-8);
  assert.equal(result.normalZ, -1);
  assert.equal(result.closing, 12);
  const traffic = { root: { rotation: { y: 0 } }, speed: 4, cruise: 10 };
  transferRoadImpulse(traffic, 3, 4);
  assert.equal(traffic.speed, 8);
  assert.ok(traffic.impactOffsetX > 0);
});

test('pedestrians evade an approaching car on their level and side of the lane', () => {
  const car = { root: { position: { x: 0, y: 0, z: 0 } }, state: { vx: 0, vz: 10 } };
  assert.equal(pedestrianEscapeSide(car, -1, 0, 9, 1), -1);
  assert.equal(pedestrianEscapeSide(car, 1, 0, 9, -1), 1);
  assert.equal(pedestrianEscapeSide(car, 0, 5, 9, 1), 0);
  assert.equal(pedestrianEscapeSide(car, 0, 0, -9, 1), 0);
  car.state.vz = 2;
  assert.equal(pedestrianEscapeSide(car, 0, 0, 1, 1), 0);
});

test('executive sedan has four drivable axles and a batched body', () => {
  const scene = new Scene();
  const sedan = createExecutiveSedan({ scene, terrain: { height: () => 0 }, colliders: [], spawn: { x: 0, z: 0 } });
  assert.equal(sedan.kind, 'executive-sedan');
  assert.equal(sedan.root.children.filter(o => o.userData.axle).length, 4);
  assert.ok(sedan.root.children[0].children.length <= 6);
  assert.ok(sedan.root.children[0].children.every(mesh => mesh.geometry?.getAttribute('normal')));
});
