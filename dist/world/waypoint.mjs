// 3D sky-pillar waypoint beacon + glowing ground route ribbon (§4 polish pass).
//
// Map navigation sets a GPS target (lat, lng). This module anchors that target in the
// local terrain frame relative to the player, erects a vertical light pillar above it,
// and drapes a glowing ribbon along the ground between player and target — so a waypoint
// stays readable at 84 m/s Power-Boost flight, where a flat map marker would be useless.
//
// Frame-loop rules: no object allocation, no geometry reallocation. Positions are written
// in place into one preallocated Float32Array and the ribbon is re-draped at most every
// REBUILD_INTERVAL seconds, and only after the player has actually moved.

import * as THREE from 'three';

const PILLAR_HEIGHT = 135;
const PILLAR_BASE_HALF = 5.2; // Slim, refined light shaft
const PILLAR_TOP_HALF = 1.6;
const PILLAR_ROW_T = [0, 0.55, 1]; // height fractions
const PILLAR_ROW_A = [1, 0.5, 0]; // vertical alpha profile: solid low, gone at the crown
const PILLAR_COL_U = [-1, 0, 1]; // across-shaft position
const PILLAR_COL_A = [0, 1, 0]; // soft edges, bright core
const PILLAR_PEAK_ALPHA = 0.68;
const STATIONS = 65; // 64 quads between player and target
const RIBBON_WIDTH = 2.8; // Sleek 2.8m guide line (never a giant yellow wall)
const RIBBON_LIFT = 2.2;
const RIBBON_START = 14; // metres ahead of the player before the ribbon begins
const VISIBLE_RANGE = 1500000; // Keep beacon & HUD active across the entire width of Nigeria (1,500 km)
const HORIZON_CLAMP_M = 2200; // Clamp 3D pillar & ribbon to 2.2 km ahead along exact bearing when target is far away
const REBUILD_INTERVAL = 0.35;
const REBUILD_MOVE = 12;
const DEG = Math.PI / 180;
const M_PER_DEG = 111320;

export function createWaypointBeacon({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'waypointBeacon';
  group.visible = false;
  group.matrixAutoUpdate = true;
  scene.add(group);

  // --- Sky pillar: two crossed billboard quads, not a cylinder.
  //
  // The tube was wrong twice over. Its near and far walls both contribute, and additive
  // blending pumped the silhouette brighter than the core, so it read as a hollow band
  // with hard edges. And additive blending adds *to* the backdrop: gold (1.0, 0.83, 0.38)
  // over Nigeria's grass (~0.23, 0.48, 0.25) resolves to yellow-green, so the beam
  // dissolved into exactly the terrain it was meant to stand out from.
  //
  // Crossed quads with per-vertex alpha (4-component colour) fix both. Normal blending
  // keeps the hue against any backdrop, and the across-shaft alpha ramp gives a bright
  // core fading to nothing at the edges — a shaft of light seen from any angle, rather
  // than a tube whose back wall is visible. 16 triangles, one draw call.
  const PILLAR_ROWS = PILLAR_ROW_T.length;
  const PILLAR_COLS = PILLAR_COL_U.length;
  const PILLAR_QUAD_VERTS = PILLAR_ROWS * PILLAR_COLS;

  const pillarPositions = new Float32Array(PILLAR_QUAD_VERTS * 2 * 3);
  const pillarColors = new Float32Array(PILLAR_QUAD_VERTS * 2 * 4);
  const pillarIndices = new Uint16Array(2 * (PILLAR_ROWS - 1) * (PILLAR_COLS - 1) * 6);

  for (let q = 0; q < 2; q++) {
    for (let r = 0; r < PILLAR_ROWS; r++) {
      const rowT = PILLAR_ROW_T[r];
      const y = PILLAR_HEIGHT * rowT;
      const half = PILLAR_BASE_HALF + (PILLAR_TOP_HALF - PILLAR_BASE_HALF) * rowT;
      const alpha = PILLAR_ROW_A[r] * PILLAR_PEAK_ALPHA;
      for (let c = 0; c < PILLAR_COLS; c++) {
        const v = q * PILLAR_QUAD_VERTS + r * PILLAR_COLS + c;
        const p = v * 3;
        const u = PILLAR_COL_U[c] * half;
        // Billboard 0 spans ±Z, billboard 1 spans ±X: crossed, so one is always broadside.
        if (q === 0) {
          pillarPositions[p] = u;
          pillarPositions[p + 1] = y;
          pillarPositions[p + 2] = 0;
        } else {
          pillarPositions[p] = 0;
          pillarPositions[p + 1] = y;
          pillarPositions[p + 2] = u;
        }
        const k = v * 4;
        pillarColors[k] = 1.0;
        pillarColors[k + 1] = 0.72;
        pillarColors[k + 2] = 0.18;
        pillarColors[k + 3] = alpha * PILLAR_COL_A[c];
      }
    }
  }

  let ii = 0;
  for (let q = 0; q < 2; q++) {
    const base = q * PILLAR_QUAD_VERTS;
    for (let r = 0; r < PILLAR_ROWS - 1; r++) {
      for (let c = 0; c < PILLAR_COLS - 1; c++) {
        const a = base + r * PILLAR_COLS + c;
        const b = a + 1;
        const d = a + PILLAR_COLS;
        const e = d + 1;
        pillarIndices[ii++] = a; pillarIndices[ii++] = b; pillarIndices[ii++] = d;
        pillarIndices[ii++] = b; pillarIndices[ii++] = e; pillarIndices[ii++] = d;
      }
    }
  }

  const pillarGeo = new THREE.BufferGeometry();
  pillarGeo.setAttribute('position', new THREE.BufferAttribute(pillarPositions, 3));
  pillarGeo.setAttribute('color', new THREE.BufferAttribute(pillarColors, 4));
  pillarGeo.setIndex(new THREE.BufferAttribute(pillarIndices, 1));

  const pillarMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false
  });
  const pillar = new THREE.Mesh(pillarGeo, pillarMat);
  pillar.frustumCulled = false;
  pillar.renderOrder = 3;
  group.add(pillar);

  // --- Core marker + base ring: the readable point when the pillar is edge-on.
  // Normal blending here too, for the same hue reason as the pillar.
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffd873,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    fog: false
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(6.5, 0), coreMat);
  core.position.y = 26;
  core.frustumCulled = false;
  core.renderOrder = 4;
  group.add(core);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(18, 0.9, 6, 28), coreMat);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 1.2;
  ring.frustumCulled = false;
  ring.renderOrder = 3;
  group.add(ring);

// Horizontal halo rings make the shaft read as a volumetric column: seen from
// above they are circles, from the side ellipses, so the eye reads depth rather
// than a flat screen-space stripe. One shared material, three extra draws.
const haloMat = new THREE.MeshBasicMaterial({
color: 0xffd873,
transparent: true,
opacity: 0.42,
depthWrite: false,
fog: false
});
const halos = [];
const HALO_LEVELS = [0.12, 0.42, 0.72];
for (let i = 0; i < HALO_LEVELS.length; i++) {
const t = HALO_LEVELS[i];
const radius = PILLAR_BASE_HALF + (PILLAR_TOP_HALF - PILLAR_BASE_HALF) * t + 1.8;
const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.55, 6, 24), haloMat);
halo.rotation.x = -Math.PI * 0.5;
halo.position.y = PILLAR_HEIGHT * t;
halo.frustumCulled = false;
halo.renderOrder = 3;
group.add(halo);
halos.push(halo);
}

  // --- Ground route ribbon: one triangle strip, positions rewritten in place.
  // Amber rather than mint: the strip crosses Nigeria's grass, and a green-grey line on
  // green terrain is invisible (the first pass used 0x59f2b8 and vanished completely).
  const ribbonPositions = new Float32Array(STATIONS * 2 * 3);
  const ribbonIndices = new Uint16Array((STATIONS - 1) * 6);
  for (let i = 0; i < STATIONS - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const o = i * 6;
    ribbonIndices[o] = a;
    ribbonIndices[o + 1] = c;
    ribbonIndices[o + 2] = b;
    ribbonIndices[o + 3] = b;
    ribbonIndices[o + 4] = c;
    ribbonIndices[o + 5] = d;
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3));
  ribbonGeo.setIndex(new THREE.BufferAttribute(ribbonIndices, 1));

  const ribbonMat = new THREE.MeshBasicMaterial({
    color: 0xffb01e,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false
  });
  const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 2;
  ribbon.visible = false;
  // Positions are written in world space, so the strip hangs off the scene: parenting
  // it under the moving group would apply the beacon offset a second time.
  scene.add(ribbon);

  // Shared, mutated in place — the caller polls these fields, never allocates them.
  const state = {
    active: false,
    inRange: false,
    name: '',
    lat: 0,
    lng: 0,
    x: 0,
    z: 0,
    distM: 0,
    bearingDeg: 0,
    arrivalRadius: 28
  };

  let dirty = false;
  let sinceRebuild = REBUILD_INTERVAL;
  let rebuiltX = 0;
  let rebuiltZ = 0;
  let coreSpin = 0;

  function set(target) {
    if (!target || !Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return;
    state.active = true;
    state.name = target.name || 'Waypoint';
    state.lat = target.lat;
    state.lng = target.lng;
    state.arrivalRadius = target.arrivalRadius ?? 28;
    dirty = true;
    sinceRebuild = REBUILD_INTERVAL;
    group.visible = true;
  }

  function clear() {
    state.active = false;
    state.inRange = false;
    state.distM = 0;
    group.visible = false;
    ribbon.visible = false;
  }

  function drapeRibbon(px, pz, dx, dz, length) {
    const ux = dx / length;
    const uz = dz / length;
    // Keep the guide line sleek and compact even from high altitude (max 1.35x width)
    const halfW = RIBBON_WIDTH * 0.5 * (1 + Math.min(length / 1800, 0.35));
    const perpX = -uz * halfW;
    const perpZ = ux * halfW;
    // Leave a short gap ahead of the player so the strip never swims under the camera.
    const startT = Math.min(RIBBON_START / length, 0.3);
    const span = 1 - startT;
    let o = 0;
    for (let i = 0; i < STATIONS; i++) {
      const t = startT + span * (i / (STATIONS - 1));
      const x = px + dx * t;
      const z = pz + dz * t;
      const y = terrain.height(x, z) + RIBBON_LIFT;
      ribbonPositions[o++] = x - perpX;
      ribbonPositions[o++] = y;
      ribbonPositions[o++] = z - perpZ;
      ribbonPositions[o++] = x + perpX;
      ribbonPositions[o++] = y;
      ribbonPositions[o++] = z + perpZ;
    }
    ribbonGeo.attributes.position.needsUpdate = true;
  }

  /**
   * @param {number} dt seconds
   * @param {{x:number,z:number}} playerPos local world position
   * @param {number} playerLat player GPS latitude
   * @param {number} playerLng player GPS longitude
   */
  function update(dt, playerPos, playerLat, playerLng) {
    if (!state.active) return;

    // Equirectangular offset from the player to the target, in local metres (+X east, +Z south).
    const cosLat = Math.cos(playerLat * DEG);
    const mx = (state.lng - playerLng) * M_PER_DEG * cosLat;
    const mz = -(state.lat - playerLat) * M_PER_DEG;
    const distM = Math.hypot(mx, mz);

    const px = playerPos.x;
    const pz = playerPos.z;
    // Clamp 3D pillar & route ribbon to HORIZON_CLAMP_M along the exact bearing vector when target is far away
    const visualDist = Math.min(distM, HORIZON_CLAMP_M);
    const scale = distM > 1e-3 ? visualDist / distM : 0;
    const vx = mx * scale;
    const vz = mz * scale;
    state.x = px + vx;
    state.z = pz + vz;
    state.distM = distM;
    state.bearingDeg = ((Math.atan2(mx, -mz) / DEG) + 360) % 360;

    if (state.arrivalRadius > 0 && distM <= state.arrivalRadius) {
      // Reached destination!
      state.arrived = true;
      clear();
      return;
    }
    state.arrived = false;
    const inRange = distM <= VISIBLE_RANGE;
    state.inRange = inRange;
    group.visible = inRange;
    ribbon.visible = inRange;
    if (!inRange) {
      dirty = false;
      return;
    }

    group.position.set(state.x, terrain.height(state.x, state.z), state.z);

    coreSpin += dt * 0.9;
    core.rotation.y = coreSpin;
    core.position.y = 26 + Math.sin(coreSpin * 1.7) * 1.6;
    ring.scale.setScalar(1 + Math.sin(coreSpin * 2.3) * 0.04);
    for (let i = 0; i < halos.length; i++) {
      halos[i].scale.setScalar(1 + Math.sin(coreSpin * 1.6 + i * 1.7) * 0.07);
    }

    sinceRebuild += dt;
    const moved = Math.hypot(px - rebuiltX, pz - rebuiltZ);
    if (dirty || (sinceRebuild >= REBUILD_INTERVAL && moved >= REBUILD_MOVE)) {
      drapeRibbon(px, pz, vx, vz, Math.max(10, visualDist));
      rebuiltX = px;
      rebuiltZ = pz;
      sinceRebuild = 0;
      dirty = false;
    }
  }

  return { state, set, clear, update };
}
