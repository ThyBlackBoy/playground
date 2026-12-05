import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import {
  createRoadsideSpeakers, selectActiveSpeakers, speakerVolume, isSpeakerVenue, SPEAKER_RADIUS
} from '../dist/world/roadside-speakers.mjs';

const venue = (id, x, z, category = 'Food') => ({
  venue: { id, city: 'lagos', category }, x, y: 4, z
});

test('speaker venues are Lagos food, market, shopping and nightlife spots', () => {
  assert.ok(isSpeakerVenue({ city: 'lagos', category: 'Nightlife' }));
  assert.ok(isSpeakerVenue({ city: 'lagos', category: 'Market' }));
  assert.ok(!isSpeakerVenue({ city: 'abuja', category: 'Food' }));
  assert.ok(!isSpeakerVenue({ city: 'lagos', category: 'Landmark' }));
});

test('only the two nearest speakers inside the audible radius are selected', () => {
  const venues = [venue('far', 100, 0), venue('near', 3, 4), venue('mid', 9, 0), venue('edge', 40, 0)];
  const active = selectActiveSpeakers(venues, { x: 0, z: 0 });
  assert.deepEqual(active.map((a) => a.av.venue.id), ['near', 'mid']);
  assert.equal(active[0].distance, 5);
  assert.ok(selectActiveSpeakers(venues, { x: 0, z: 0 }, 4).every((a) => a.distance < SPEAKER_RADIUS));
});

test('volume attenuates smoothly to zero at the radius', () => {
  assert.ok(speakerVolume(0) > speakerVolume(5));
  assert.ok(speakerVolume(5) > speakerVolume(20));
  assert.equal(speakerVolume(SPEAKER_RADIUS), 0);
  assert.equal(speakerVolume(100), 0);
});

test('speakers build cabinets and schedule attenuated beats near the player', () => {
  const scene = new Scene();
  const calls = [];
  const pack = createRoadsideSpeakers({
    scene,
    cityLife: { venues: [venue('amala-shitta', 3, 4), venue('shrine', 9, 0)] },
    sound: { playRoadsideBeat: (d, v) => calls.push([d, v]) }
  });
  for (let i = 0; i < 40; i++) pack.update(0.1, { x: 0, z: 0 });
  const s = pack.stats();
  assert.equal(s.venues, 2);
  assert.equal(s.cabinets, 4);
  assert.ok(s.beats >= 2, 'beats were scheduled');
  assert.ok(calls.length >= 2 && calls.every(([d]) => d > 0 && d < SPEAKER_RADIUS));
  assert.ok(s.audibleVolume > 0);
  pack.setVisible(false);
  assert.equal(pack.group.visible, false);
  pack.dispose();
});
