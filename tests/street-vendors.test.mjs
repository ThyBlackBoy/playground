import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import { createStreetVendors } from '../dist/world/street-vendors.mjs';
import { buildStreetDetail } from '../dist/world/street-detail.mjs';

const terrain = { realMode: true, height: () => 4 };
const shelter = { x: 0, z: 0, y: 4, dirX: 0, dirZ: 1, sideX: 1, sideZ: 0 };

function makePack(overrides = {}) {
  const scene = new Scene();
  const liveTiles = { roadRevision: 1, busShelters: [shelter] };
  const awards = [];
  const pack = createStreetVendors({
    scene, terrain, liveTiles,
    gameplayPack: { award: (a) => awards.push(a) },
    onToast: () => {},
    ...overrides
  });
  return { pack, awards, scene, liveTiles };
}

test('bus shelters seed a queue, a tray vendor and a roaming hawker', () => {
  const { pack } = makePack();
  pack.update(0.1, { x: 0, z: 0 });
  const s = pack.stats();
  assert.ok(s.queue >= 3, 'a boarding queue formed');
  assert.equal(s.hawkers, 1);
  assert.ok(s.figures >= 5);
  const meshes = pack.group.children.filter((m) => m.isInstancedMesh);
  assert.ok(meshes.length >= 4, 'figures are instanced');
  assert.ok(meshes.every((m) => m.count <= 72));
  pack.dispose();
});

test('queue advances and boarding events fire as the cycle wraps', () => {
  const { pack } = makePack();
  for (let i = 0; i < 60; i++) pack.update(0.1, { x: 0, z: 0 });
  assert.ok(pack.stats().boardingEvents >= 1, 'front rider boarded');
  pack.dispose();
});

test('no streamed shelters means no figures (sandbox mode stays clean)', () => {
  const { pack } = makePack({ liveTiles: { roadRevision: 2, busShelters: [] } });
  pack.update(0.1, { x: 0, z: 0 });
  assert.equal(pack.stats().figures, 0);
  pack.dispose();
});

test('the tile street detail supplies shelter positions for the queue', () => {
  const wideRoad = {
    x1: 0, z1: 0, x2: 0, z2: 120, y1: 4, y2: 4, rw: 12, streetEdges: true
  };
  // Deterministic hash on this road puts a bus bay at mid-street.
  const roads = [];
  for (let i = 0; i < 12; i++) roads.push({ ...wideRoad, x1: i * 3.7, z1: i * 5.3 });
  const detail = buildStreetDetail({
    roads, style: { drain: true }, elevation: terrain, water: [], buildings: [], urban: true
  });
  assert.ok(detail.shelters.length >= 1);
  for (const s of detail.shelters) {
    assert.ok(Math.abs(Math.hypot(s.dirX, s.dirZ) - 1) < 1e-9);
    assert.ok(Math.abs(Math.hypot(s.sideX, s.sideZ) - 1) < 1e-9);
  }
});
