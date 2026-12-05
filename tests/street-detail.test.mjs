import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStreetDetail, createSpeedBumpIndex, querySpeedBump } from '../dist/world/street-detail.mjs';
import { speedBumpScrub } from '../dist/vehicles/vehicle.mjs';

const elevation = { height: () => 4.2 };
const baseRoad = {
  x1: 0, z1: 0, x2: 0, z2: 60, y1: 4.2, y2: 4.2, rw: 7, streetEdges: true
};

test('narrow Lagos roads get painted zebra crossings, speed bumps, grates and a shelter', () => {
  const style = { drain: true };
  const { mesh, bumps } = buildStreetDetail({
    roads: [baseRoad], style, elevation, water: [], buildings: [], urban: true, budget: 200
  });
  assert.ok(mesh, 'street detail mesh built');
  const positions = mesh.geometry.getAttribute('position');
  assert.ok(positions.count >= 6 * 4, 'painted quads exist');
  assert.equal(positions.count % 6, 0, 'quads are two triangles each');
  // 60 m road, hash may or may not place zebra/bay; bumps are deterministic on this road.
  assert.ok(bumps.length >= 1, 'at least one sleeping policeman on an estate road');
  for (const b of bumps) {
    assert.ok(Math.abs(Math.hypot(b.dirX, b.dirZ) - 1) < 1e-9, 'unit direction');
    assert.ok(b.halfWidth > 0 && b.halfLength > 0);
    assert.ok(b.z > 6 && b.z < 58, 'bump sits on the road, not at its ends');
  }
});

test('speed bumps are skipped inside water and building footprints', () => {
  const water = [{ minX: -4, maxX: 4, minZ: 0, maxZ: 60 }];
  const { bumps } = buildStreetDetail({
    roads: [baseRoad], style: { drain: true }, elevation, water, buildings: [], urban: true
  });
  assert.equal(bumps.length, 0);
});

test('speed bump index finds a bump inside its footprint and not outside it', () => {
  const { bumps } = buildStreetDetail({
    roads: [baseRoad], style: { drain: true }, elevation, water: [], buildings: [], urban: true
  });
  const index = createSpeedBumpIndex(bumps);
  const bump = bumps[0];
  const hit = querySpeedBump(index, bump.x + bump.dirX * 0.4, bump.z + bump.dirZ * 0.4);
  assert.equal(hit, bump);
  const miss = querySpeedBump(index, bump.x + bump.dirX * (bump.halfLength + 4), bump.z + bump.dirZ * (bump.halfLength + 4));
  assert.equal(miss, null);
});

test('wide motorways get no sleeping policemen', () => {
  const motorway = { x1: 0, z1: 0, x2: 0, z2: 120, y1: 4.2, y2: 4.2, rw: 12, streetEdges: true };
  const { bumps } = buildStreetDetail({
    roads: [motorway], style: { drain: true }, elevation, water: [], buildings: [], urban: true
  });
  assert.equal(bumps.length, 0);
});

test('a sleeping policeman scrubs more speed the faster the car crosses it', () => {
  assert.ok(speedBumpScrub(2) > 0.05 && speedBumpScrub(2) < 0.1);
  assert.ok(speedBumpScrub(20) > speedBumpScrub(6));
  assert.ok(speedBumpScrub(60) <= 0.34);
  assert.equal(speedBumpScrub(-5), speedBumpScrub(0));
});
