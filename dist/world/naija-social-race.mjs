// Lagos Social Racing, Owambe Money-Spray Parties & District Crews.
//
// Hotkeys (in Real Nigeria mode):
//   Shift+1 : Start Third Mainland Bridge Drag Race (4 checkpoints)
//   Shift+2 : Start Lekki-Ikoyi Link Sprint Race (3 checkpoints)
//   Shift+3 : Start Lagos Lagoon Boat Race (3 checkpoints)
//   Shift+O : Host an Owambe Party with animated 3D Naira money spraying!
//   Shift+C : Join / switch Lagos Crew (Island Sharks, Mainland Kings, 3MB Runners, Eko Flyers)

import * as THREE from 'three';
import { latLngToLocal } from './geo.mjs';

export const LAGOS_CREWS = Object.freeze([
  { id: 'island-sharks', name: 'Island Sharks', color: '#38bdf8', home: 'Lekki & VI' },
  { id: 'mainland-kings', name: 'Mainland Kings', color: '#f2b705', home: 'Ikeja & Oshodi' },
  { id: '3mb-runners', name: '3MB Runners', color: '#10b981', home: 'Third Mainland' },
  { id: 'eko-flyers', name: 'Eko Flyers', color: '#f43f5e', home: 'Lagos Island' }
]);

export const LAGOS_RACE_ROUTES = Object.freeze([
  {
    id: 'race-3mb-drag',
    name: 'Third Mainland Drag Race',
    district: 'Third Mainland',
    reward: 8500,
    xp: 520,
    checkpoints: [
      { lat: 6.4890, lng: 3.3965 },
      { lat: 6.5072, lng: 3.4042 },
      { lat: 6.5260, lng: 3.4055 },
      { lat: 6.5442, lng: 3.3972 }
    ]
  },
  {
    id: 'race-lekki-sprint',
    name: 'Lekki–Ikoyi Link Sprint',
    district: 'Lekki & VI',
    reward: 7500,
    xp: 460,
    checkpoints: [
      { lat: 6.4452, lng: 3.4535 },
      { lat: 6.4472, lng: 3.4576 },
      { lat: 6.4494, lng: 3.4622 }
    ]
  },
  {
    id: 'race-lagoon-boats',
    name: 'Lagos Lagoon Boat Race',
    district: 'Lagos Lagoon',
    reward: 8000,
    xp: 500,
    checkpoints: [
      { lat: 6.4560, lng: 3.4120 },
      { lat: 6.4690, lng: 3.4280 },
      { lat: 6.4840, lng: 3.4150 }
    ]
  }
]);

const RECORD_KEY = 'gwn_race_records_v1';
const CREW_KEY = 'gwn_crew_state_v1';
const NOTE_COUNT = 36;
const _dummy = new THREE.Object3D();
const _pt = { x: 0, z: 0 };

export function createNaijaSocialRace({ scene, terrain, gameplayPack, onToast }) {
  const group = new THREE.Group();
  group.name = 'NaijaSocialRaceAndOwambe';
  scene.add(group);

  // 1. Glowing Checkpoint Race Ring Gate (1 mesh)
  const gateGeo = new THREE.TorusGeometry(9.5, 0.55, 8, 28);
  const gateMat = new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.85 });
  const gateMesh = new THREE.Mesh(gateGeo, gateMat);
  gateMesh.visible = false;
  group.add(gateMesh);

  // 2. Owambe 3D Floating Naira Money-Spray Particles (1 InstancedMesh draw call)
  const noteGeo = new THREE.BoxGeometry(0.42, 0.02, 0.22);
  const noteMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const noteInst = new THREE.InstancedMesh(noteGeo, noteMat, NOTE_COUNT);
  noteInst.frustumCulled = false;
  noteInst.visible = false;
  group.add(noteInst);

  let records = {};
  let crewState = { crewIdx: 0, points: {} };
  try {
    const rRaw = localStorage.getItem(RECORD_KEY);
    if (rRaw) records = JSON.parse(rRaw);
    const cRaw = localStorage.getItem(CREW_KEY);
    if (cRaw) crewState = { ...crewState, ...JSON.parse(cRaw) };
  } catch {}

  function saveState() {
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(records));
      localStorage.setItem(CREW_KEY, JSON.stringify(crewState));
    } catch {}
  }

  let activeRace = null;
  let cpIdx = 0;
  let raceSeconds = 0;
  let owambeTimer = 0;
  let owambeCenter = { x: 0, y: 0, z: 0 };
  let canonicalHidden = false;
  let clock = 0;

  function startRace(routeIndex = 0) {
    if (!terrain.realMode || !terrain.origin) {
      onToast?.('🗺️ Open Map (M) & Sky-Drop into Lagos to start a Race!', 4.0);
      return;
    }
    const route = LAGOS_RACE_ROUTES[routeIndex % LAGOS_RACE_ROUTES.length];
    activeRace = route;
    cpIdx = 0;
    raceSeconds = 0;
    const best = records[route.id] ? ` (Record: ${records[route.id].toFixed(1)}s)` : '';
    onToast?.(`🏁 ${route.name} STARTED! Hit all ${route.checkpoints.length} gold rings!${best}`, 5.0);
  }

  function hostOwambe(focusPos) {
    if (!focusPos) return;
    owambeTimer = 22;
    owambeCenter.x = focusPos.x;
    owambeCenter.y = focusPos.y;
    owambeCenter.z = focusPos.z;
    const crew = LAGOS_CREWS[crewState.crewIdx % LAGOS_CREWS.length];
    gameplayPack?.award?.({ naira: 2500, xp: 180, reason: `🎉 OWAMBE PARTY (${crew.name} Aso-Ebi Bonus!)` });
    onToast?.(`💃 OWAMBE LIVE! Spraying Naira at ${terrain.origin?.name || 'Lagos'} — Press J to Dance!`, 5.0);
  }

  function cycleCrew() {
    crewState.crewIdx = (crewState.crewIdx + 1) % LAGOS_CREWS.length;
    saveState();
    const crew = LAGOS_CREWS[crewState.crewIdx];
    const pts = crewState.points[crew.id] || 0;
    onToast?.(`🛡️ Joined Crew: ${crew.name} (${crew.home} · ${pts} District Pts)`, 4.0);
  }

  let latestFocus = null;
  const onKeyDown = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (!e.shiftKey) return;
    if (e.code === 'Digit1') startRace(0);
    else if (e.code === 'Digit2') startRace(1);
    else if (e.code === 'Digit3') startRace(2);
    else if (e.code === 'KeyO') hostOwambe(latestFocus);
    else if (e.code === 'KeyC') cycleCrew();
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  function update(dt, focusPos) {
    latestFocus = focusPos;
    if (canonicalHidden || !terrain.realMode || !focusPos) {
      gateMesh.visible = false;
      noteInst.visible = false;
      return;
    }
    clock += dt;

    // 1. Active Checkpoint Race update
    if (activeRace && terrain.origin) {
      raceSeconds += dt;
      const cp = activeRace.checkpoints[cpIdx];
      latLngToLocal(cp.lat, cp.lng, terrain.origin, _pt);
      const gy = terrain.height(_pt.x, _pt.z);
      gateMesh.position.set(_pt.x, gy + 7.5, _pt.z);
      gateMesh.rotation.y = clock * 1.4;
      gateMesh.visible = true;

      if (Math.hypot(focusPos.x - _pt.x, focusPos.z - _pt.z) < 28) {
        cpIdx++;
        if (cpIdx >= activeRace.checkpoints.length) {
          const prevBest = records[activeRace.id];
          const isNewBest = !prevBest || raceSeconds < prevBest;
          if (isNewBest) records[activeRace.id] = Number(raceSeconds.toFixed(2));
          const crew = LAGOS_CREWS[crewState.crewIdx % LAGOS_CREWS.length];
          crewState.points[crew.id] = (crewState.points[crew.id] || 0) + 100;
          saveState();
          gameplayPack?.award?.({
            naira: activeRace.reward,
            xp: activeRace.xp,
            reason: `🏆 ${activeRace.name} Finished in ${raceSeconds.toFixed(1)}s${isNewBest ? ' (NEW RECORD!)' : ''}!`
          });
          onToast?.(`🛡️ ${crew.name} gained +100 District Control Pts in ${activeRace.district}!`, 4.5);
          activeRace = null;
          gateMesh.visible = false;
        } else {
          onToast?.(`⚡ Checkpoint ${cpIdx}/${activeRace.checkpoints.length} — ${raceSeconds.toFixed(1)}s! Keep pushing!`, 2.5);
        }
      }
    } else {
      gateMesh.visible = false;
    }

    // 2. Owambe 3D Naira Money-Spray animation
    if (owambeTimer > 0) {
      owambeTimer = Math.max(0, owambeTimer - dt);
      noteInst.visible = true;
      for (let i = 0; i < NOTE_COUNT; i++) {
        const a = (i / NOTE_COUNT) * Math.PI * 2 + clock * (1.2 + (i % 3) * 0.4);
        const r = 1.4 + (i % 5) * 1.1;
        const h = ((clock * 2.2 + i * 0.37) % 5.5);
        _dummy.position.set(
          owambeCenter.x + Math.cos(a) * r,
          owambeCenter.y + 0.5 + h,
          owambeCenter.z + Math.sin(a) * r
        );
        _dummy.rotation.set(clock * 3.1 + i, a, clock * 2.3);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        noteInst.setMatrixAt(i, _dummy.matrix);
      }
      noteInst.instanceMatrix.needsUpdate = true;
    } else {
      noteInst.visible = false;
    }
  }

  return {
    group,
    startRace,
    hostOwambe,
    cycleCrew,
    getRecords: () => ({ ...records }),
    getActiveCrew: () => LAGOS_CREWS[crewState.crewIdx % LAGOS_CREWS.length],
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      if (canonicalHidden) { gateMesh.visible = false; noteInst.visible = false; }
    },
    update,
    dispose() {
      gateGeo.dispose(); gateMat.dispose();
      noteGeo.dispose(); noteMat.dispose();
      scene.remove(group);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
    }
  };
}
