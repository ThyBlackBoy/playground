import assert from 'node:assert/strict';
import { test } from 'node:test';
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
