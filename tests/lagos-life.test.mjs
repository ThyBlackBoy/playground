import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COASTAL_STOPS } from '../dist/world/coastal-stops.mjs';
import { NIGERIA_PLACES } from '../dist/world/geo.mjs';
import { ALL_CITY_LIFE_VENUES } from '../dist/world/city-life-venues.mjs';
import { rasterizeWetBeach } from '../dist/world/wet-beach.mjs';
import { PerspectiveCamera, Scene } from 'three';
import { createWaterContactEffects, splashRadius } from '../dist/world/water-contact-fx.mjs';
import { WATER_DRY, WATER_WADE, WATER_SWIM, waterTravelMode } from '../dist/char/water-travel.mjs';
import { chooseBoatStep, hullWave } from '../dist/vehicles/boat-water.mjs';
import { shorelineEdges, buildShorelineRibbon } from '../dist/world/shoreline.mjs';
import { sampleMappedWaterHeight, groupWaterRings, keepNpcOnDryLand } from '../dist/world/water-coverage.mjs';
import { getLivingTier, LAGOS_HUSTLE_GIGS } from '../dist/world/lagos-life-hustle.mjs';
import { NIGERIA_FUEL_STATIONS } from '../dist/world/naija-fuel-stations.mjs';
import { NIGERIA_CIVIC_VENUES } from '../dist/world/naija-civic-kit.mjs';

test('Mainland-to-Island living tiers scale cleanly with Naira wallet', () => {
  assert.equal(getLivingTier(0), 'Agege Self-Contain');
  assert.equal(getLivingTier(12000), 'Yaba Tech Pad');
  assert.equal(getLivingTier(50000), 'Ikeja GRA Duplex');
  assert.equal(getLivingTier(125000), 'Lekki Phase 1 Terrace');
  assert.equal(getLivingTier(300000), 'Banana Island Oga');
});

test('Lagos Hustle Gigs, Petrol Stations, and Civic Venues have valid Nigerian GPS coordinates', () => {
  assert.ok(LAGOS_HUSTLE_GIGS.length >= 6);
  for (const g of LAGOS_HUSTLE_GIGS) {
    assert.ok(g.lat > 6.3 && g.lat < 6.7 && g.lng > 3.1 && g.lng < 3.7, `Bad gig coords: ${g.id}`);
    assert.ok(g.reward >= 4000 && g.xp >= 200);
  }
  assert.ok(NIGERIA_FUEL_STATIONS.length >= 4);
  assert.ok(NIGERIA_CIVIC_VENUES.length >= 6);
  const styles = new Set(NIGERIA_CIVIC_VENUES.map((v) => v.style));
  assert.ok(styles.has('compound') && styles.has('hospital') && styles.has('school'));
});

import { LAGOS_SOCIAL_HUBS } from '../dist/world/naija-social-hubs.mjs';
import { LAGOS_CREWS, LAGOS_RACE_ROUTES } from '../dist/world/naija-social-race.mjs';

test('Lagos Social Hubs, Race Routes, and Crews are validly configured', () => {
  assert.equal(LAGOS_SOCIAL_HUBS.length, 3);
  assert.equal(LAGOS_RACE_ROUTES.length, 3);
  for (const r of LAGOS_RACE_ROUTES) {
    assert.ok(r.checkpoints.length >= 3, `Too few checkpoints in ${r.id}`);
    assert.ok(r.reward >= 7000);
  }
  assert.equal(LAGOS_CREWS.length, 4);
});

import { NIGERIA_MOTOR_PARKS } from '../dist/world/naija-motor-parks.mjs';

test('All 12 Nigerian Motor Parks have valid nationwide GPS coordinates and destination callouts', () => {
  assert.equal(NIGERIA_MOTOR_PARKS.length, 12);
  for (const p of NIGERIA_MOTOR_PARKS) {
    assert.ok(p.lat > 4.2 && p.lat < 13.8 && p.lng > 2.6 && p.lng < 14.5, `Bad park coords: ${p.id}`);
    assert.ok(typeof p.callout === 'string' && p.callout.length > 20, `Missing callout: ${p.id}`);
  }
});


test('mapped water preserves islands and rejects offshore pedestrian steps', () => {
  const ring = (minX, minZ, maxX, maxZ) => ({
    minX, minZ, maxX, maxZ,
    points: [minX, minZ, maxX, minZ, maxX, maxZ, minX, maxZ]
  });
  const water = [{ rings: [ring(0, 0, 10, 10), ring(3, 3, 5, 5)], surfaceY: 2 }];
  const terrain = { isWaterAt: (x, z) => Number.isFinite(sampleMappedWaterHeight(water, x, z)) };
  assert.equal(sampleMappedWaterHeight(water, 2, 2), 2);
  assert.equal(terrain.isWaterAt(2, 2), true);
  assert.equal(terrain.isWaterAt(4, 4), false);
  assert.equal(terrain.isWaterAt(4, 11), false);
  const step = {};
  assert.equal(keepNpcOnDryLand(terrain, undefined, undefined, 2, 2, step), false);
  assert.equal(keepNpcOnDryLand(terrain, -1, 2, 1, 3, step), true);
  assert.deepEqual(step, { x: -1, z: 3 });
  assert.equal(keepNpcOnDryLand(terrain, -1, 2, 11, 2, step), true);
  assert.deepEqual(step, { x: -1, z: 2 });
});

test('water rendering keeps holes with their own exterior across multipolygons', () => {
  const shore = { points: [0, 0, 10, 0, 10, 10, 0, 10] };
  const island = { points: [2, 2, 2, 5, 5, 5, 5, 2] };
  const river = { points: [30, 30, 40, 30, 40, 40, 30, 40] };
  assert.deepEqual(groupWaterRings([shore, island, river]), [[shore, island], [river]]);
});

test('shoreline foam follows mapped banks and skips tile clipping edges', () => {
  const bounds = { minX: 0, minZ: 0, maxX: 100, maxZ: 100 };
  const points = [0, 0, 50, 35, 50, 65, 0, 100];
  const edges = shorelineEdges(points, bounds);
  assert.equal(edges.length, 3);
  assert.ok(edges.every(([ax, , bx]) => ax > 0 || bx > 0));
  const clipped = shorelineEdges([-15, 40, 15, 35, 15, 55], bounds, 1);
  assert.equal(Math.min(clipped[0][0], clipped[0][2]), 0);
  const surf = buildShorelineRibbon([{ points }], bounds, 0.5, 8, 1, 2);
  assert.equal(surf.index.count, 12);
  assert.equal(surf.getAttribute('shoreData').count, 8);
  surf.dispose();
});

test('boat steps stay on mapped water and can slide along the shore', () => {
  const sample = x => x < 10 ? 2 : -Infinity;
  const step = {};
  assert.equal(chooseBoatStep(sample, 9, 1, 2, 11, 4, step), false);
  assert.deepEqual(step, { x: 9, z: 4, height: 2 });
  assert.equal(chooseBoatStep(sample, 11, 4, -Infinity, 9, 4, step), true);
  assert.deepEqual(step, { x: 9, z: 4, height: 2 });
  assert.notEqual(hullWave(30, 15, 0.2), hullWave(30, 15, 1.7));
});

test('water travel selects wading, swimming and dry bridge clearance', () => {
  assert.equal(waterTravelMode(-Infinity, 0, 0), WATER_DRY);
  assert.equal(waterTravelMode(1, 1.2, 1.2), WATER_DRY);
  assert.equal(waterTravelMode(1, 0, 3), WATER_DRY);
  assert.equal(waterTravelMode(1, 0.5, 0.5), WATER_WADE);
  assert.equal(waterTravelMode(1, -1, 0.1), WATER_SWIM);
  assert.equal(waterTravelMode(1, 0.24, 0.22), WATER_WADE);
  assert.equal(waterTravelMode(1, 0.24, 0.22, true), WATER_SWIM);
});

test('water contact effects are pooled, expand and clear after a burst', () => {
  const scene = new Scene();
  const fx = createWaterContactEffects(scene, new PerspectiveCamera());
  const mesh = scene.children[0];
  assert.equal(mesh.visible, false);
  fx.splash(3, 0, 2, 1);
  fx.update(0.1);
  assert.equal(mesh.count, 8);
  assert.ok(splashRadius(0.6, 1) > splashRadius(0.1, 1));
  for (let i = 0; i < 20; i++) fx.splash(3, 0, 2, 1);
  fx.update(0.2);
  assert.equal(mesh.count, 80);
  fx.update(1);
  assert.equal(mesh.visible, false);
  assert.equal(mesh.count, 0);
});

test('wet beach mask falls inland and leaves sea and tile clipping edges clear', () => {
  const bounds = { minX: 0, minZ: 0, maxX: 100, maxZ: 100 };
  const water = [[{ points: [0, 0, 50, 0, 50, 100, 0, 100] }]];
  const pixels = rasterizeWetBeach(water, bounds, 100);
  const at = (x, z) => pixels[(99 - z) * 100 + x];
  assert.equal(at(40, 50), 0);
  assert.ok(at(52, 50) > at(62, 50));
  assert.equal(at(75, 50), 0);
  assert.equal(at(1, 20), 0);
});

test('seven coastal stops agree in map search and City Life', () => {
  assert.equal(COASTAL_STOPS.length, 7);
  for (const stop of COASTAL_STOPS) {
    const place = NIGERIA_PLACES.find(p => p.id === (stop.placeId || stop.id));
    const venue = ALL_CITY_LIFE_VENUES.find(v => v.id === stop.id);
    assert.deepEqual([place.lat, place.lng], [venue.lat, venue.lng]);
    assert.equal(venue.coastType, stop.coastType);
  }
  assert.equal(ALL_CITY_LIFE_VENUES.find(v => v.id === 'uyo-ibom').name, 'Ibom Plaza');
});
