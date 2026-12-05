// Distance-attenuated Afrobeats speakers outside Lagos shops and lounges (Roadmap #97).
// City-life venues provide the locations; one stereo pair of instanced cabinets per venue.
// Only the two nearest speakers within 34 m synthesize a beat, so audio cost stays flat.

import * as THREE from 'three';

export const SPEAKER_RADIUS = 34;
const BEAT_SECONDS = 0.29;

/** Square-law attenuation matching audio.playRoadsideBeat. */
export function speakerVolume(distance) {
  const falloff = Math.max(0, 1 - Math.max(0, distance) / SPEAKER_RADIUS);
  return falloff * falloff * 0.13;
}

/** Nearest venues with audible speakers, with their distance in metres. */
export function selectActiveSpeakers(venues, focusPos, max = 2, radius = SPEAKER_RADIUS) {
  return venues
    .map((av) => ({ av, distance: Math.hypot(av.x - focusPos.x, av.z - focusPos.z) }))
    .filter((entry) => entry.distance < radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, max);
}

export function isSpeakerVenue(venue) {
  return venue.city === 'lagos' && ['Food', 'Nightlife', 'Market', 'Shopping', 'Business', 'Leisure', 'Social'].includes(venue.category);
}

export function createRoadsideSpeakers({ scene, cityLife, sound }) {
  const group = new THREE.Group();
  group.name = 'Roadside Afrobeats speakers';
  scene.add(group);

  const cabinetGeo = new THREE.BoxGeometry(0.5, 0.78, 0.38).translate(0, 0.72, 0);
  const hornGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.22, 10).rotateX(Math.PI / 2).translate(0, 1.18, 0.2);
  const cabinet = new THREE.InstancedMesh(cabinetGeo, new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.8 }), 128);
  const horn = new THREE.InstancedMesh(hornGeo, new THREE.MeshStandardMaterial({ color: 0x424a52, metalness: 0.35, roughness: 0.55 }), 128);
  cabinet.count = horn.count = 0;
  cabinet.frustumCulled = horn.frustumCulled = false;
  group.add(cabinet, horn);

  const dummy = new THREE.Object3D();
  let placements = [];
  let placementKey = '';
  let beatClock = 0;
  let beatIndex = 0;
  let beats = 0;
  let lastDistance = Infinity;
  let disposed = false;

  function rebuild() {
    const venues = (cityLife?.venues || []).filter((av) => isSpeakerVenue(av.venue));
    placements = venues.slice(0, 64).map((av, i) => {
      const yaw = Math.atan2(av.x, av.z) + i;
      const ox = Math.cos(yaw) * 4.2, oz = Math.sin(yaw) * 4.2;
      return { ...av, sx: av.x + ox, sz: av.z + oz, yaw, pulse: 0 };
    });
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      for (let side = 0; side < 2; side++) {
        const x = p.sx + (side ? 0.65 : -0.65);
        const z = p.sz;
        dummy.position.set(x, p.y, z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        cabinet.setMatrixAt(i * 2 + side, dummy.matrix);
        horn.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    cabinet.count = horn.count = placements.length * 2;
    cabinet.instanceMatrix.needsUpdate = horn.instanceMatrix.needsUpdate = true;
  }

  function update(dt, focusPos) {
    if (disposed) return;
    const venues = cityLife?.venues || [];
    const key = venues.length + ':' + (venues[0]?.venue?.id || '');
    if (key !== placementKey) {
      placementKey = key;
      rebuild();
    }
    if (!placements.length) return;

    for (const p of placements) p.pulse = Math.max(0, p.pulse - dt * 5);
    const active = selectActiveSpeakers(placements, focusPos);
    lastDistance = active.length ? active[0].distance : Infinity;
    beatClock += dt;
    if (beatClock >= BEAT_SECONDS) {
      beatClock %= BEAT_SECONDS;
      for (let i = 0; i < active.length; i++) {
        sound?.playRoadsideBeat?.(active[i].distance, beatIndex + i);
        active[i].av.pulse = 1;
        beats++;
      }
      beatIndex++;
    }
    // Visible cabinets pulse with the beat: scale the horn pair only.
    for (let i = 0; i < placements.length; i++) {
      const s = 1 + placements[i].pulse * 0.09;
      for (let side = 0; side < 2; side++) {
        const p = placements[i];
        dummy.position.set(p.sx + (side ? 0.65 : -0.65), p.y, p.sz);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        horn.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    horn.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    update,
    setVisible(v) { group.visible = Boolean(v); },
    stats() {
      return {
        venues: placements.length,
        cabinets: cabinet.count,
        beats,
        nearest: lastDistance,
        audibleVolume: speakerVolume(lastDistance)
      };
    },
    dispose() {
      disposed = true;
      scene.remove(group);
      cabinet.geometry.dispose();
      cabinet.material.dispose();
      horn.geometry.dispose();
      horn.material.dispose();
    }
  };
}
