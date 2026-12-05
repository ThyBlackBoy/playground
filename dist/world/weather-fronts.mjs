// Approaching Horizon Weather Fronts, Distant Rain Shafts & Multi-Layer Cloud Deck (Milestone 3).
//
// Renders 3 drifting tropical storm cells (dark anvil clouds + visible translucent rain shafts
// descending to the ground) plus a high-altitude sunlit cloud deck (3 InstancedMesh draw calls
// total, 0 cached materials added). Active in Real Nigeria mode; hidden in canonical views.

import * as THREE from 'three';

const STORM_COUNT = 3;
const PUFFS_PER_STORM = 8;
const HIGH_CLOUD_COUNT = 24;
const _dummy = new THREE.Object3D();

export function createWeatherFronts({ scene }) {
  const group = new THREE.Group();
  group.name = 'approachingWeatherFronts';
  group.visible = false;
  scene.add(group);

  // 1. Storm anvil cloud puffs (1 draw call)
  const stormGeo = new THREE.IcosahedronGeometry(1, 1);
  const stormMat = new THREE.MeshLambertMaterial({
    color: 0x4b5868,
    transparent: true,
    opacity: 0.88
  });
  const stormInst = new THREE.InstancedMesh(stormGeo, stormMat, STORM_COUNT * PUFFS_PER_STORM);
  stormInst.frustumCulled = false;

  // 2. Visible distant rain shafts descending from each storm cell (1 draw call)
  const shaftGeo = new THREE.CylinderGeometry(110, 175, 290, 10, 1, true);
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0x7b93ab,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const shaftInst = new THREE.InstancedMesh(shaftGeo, shaftMat, STORM_COUNT);
  shaftInst.frustumCulled = false;

  // 3. High-altitude sunlit secondary cloud deck for aerial depth (1 draw call)
  const highGeo = new THREE.IcosahedronGeometry(1, 1);
  const highMat = new THREE.MeshBasicMaterial({
    color: 0xf7f2e8,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const highInst = new THREE.InstancedMesh(highGeo, highMat, HIGH_CLOUD_COUNT);
  highInst.frustumCulled = false;

  group.add(stormInst, shaftInst, highInst);

  // Deterministic drifting storm cells around the player (radius 650m–2400m)
  const storms = [
    { ox: 950, oz: -1150, vx: -14, vz: 9, radius: 420, alt: 280 },
    { ox: -1500, oz: -850, vx: 11, vz: 13, radius: 480, alt: 300 },
    { ox: 650, oz: 1550, vx: -12, vz: -10, radius: 440, alt: 270 }
  ];

  // Deterministic puff offsets per storm cell
  const puffOffsets = [];
  for (let i = 0; i < PUFFS_PER_STORM; i++) {
    const a = (i / PUFFS_PER_STORM) * Math.PI * 2;
    const r = i === 0 ? 0 : 95 + (i % 3) * 58;
    puffOffsets.push({
      dx: Math.cos(a) * r,
      dy: i === 0 ? 28 : ((i % 3) - 1) * 18,
      dz: Math.sin(a) * r,
      sx: i === 0 ? 185 : 105 + (i % 4) * 28,
      sy: i === 0 ? 52 : 34 + (i % 3) * 12,
      sz: i === 0 ? 165 : 95 + (i % 3) * 32
    });
  }

  // Deterministic high-altitude cloud offsets
  const highClouds = [];
  for (let i = 0; i < HIGH_CLOUD_COUNT; i++) {
    const a = (i / HIGH_CLOUD_COUNT) * Math.PI * 2 + (i % 3) * 0.25;
    const r = 450 + ((i * 211) % 2400);
    highClouds.push({
      ox: Math.cos(a) * r,
      oz: Math.sin(a) * r,
      alt: 460 + (i % 5) * 65,
      sx: 120 + (i % 4) * 55,
      sy: 24 + (i % 3) * 10,
      sz: 90 + (i % 5) * 40
    });
  }

  let clock = 0;
  let localStormIntensity = 0;
  let canonicalHidden = false;

  function update(dt, focusPos, timeState, isRealNigeria) {
    const shouldShow = !canonicalHidden && Boolean(isRealNigeria);
    if (group.visible !== shouldShow) group.visible = shouldShow;
    if (!shouldShow || !focusPos) {
      localStormIntensity = 0;
      return 0;
    }

    clock += dt;
    const fx = focusPos.x;
    const fz = focusPos.z;
    const rainSeason = timeState?.seasonWeights?.rainy || 0;
    const stormVis = 0.55 + rainSeason * 0.45;
    stormMat.opacity = 0.72 * stormVis;
    // Hide giant conical rain shafts (realistic rain is rendered by ultra-fine falling rain streaks in weather.mjs)
    shaftInst.visible = false;
    shaftMat.opacity = 0;

    let maxLocal = 0;
    let pIdx = 0;
    const WRAP = 3600;

    for (let s = 0; s < STORM_COUNT; s++) {
      const st = storms[s];
      // Wrap storm cell smoothly around the player so approaching weather is always visible on the horizon
      const rx = ((((st.ox + clock * st.vx) % WRAP) + WRAP * 1.5) % WRAP) - WRAP * 0.5;
      const rz = ((((st.oz + clock * st.vz) % WRAP) + WRAP * 1.5) % WRAP) - WRAP * 0.5;
      const wx = fx + rx;
      const wz = fz + rz;

      const dist = Math.hypot(rx, rz);
      const prox = Math.max(0, 1 - dist / st.radius);
      if (prox > maxLocal) maxLocal = prox;

      // Rain shaft cylinder directly beneath storm center
      _dummy.position.set(wx, st.alt * 0.5 - 15, wz);
      _dummy.rotation.set(0, clock * 0.08 + s, 0.06);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      shaftInst.setMatrixAt(s, _dummy.matrix);

      // Storm cloud puffs
      for (let j = 0; j < PUFFS_PER_STORM; j++) {
        const po = puffOffsets[j];
        _dummy.position.set(wx + po.dx, st.alt + po.dy, wz + po.dz);
        _dummy.rotation.set(0, s * 1.1 + j * 0.4, 0);
        _dummy.scale.set(po.sx, po.sy, po.sz);
        _dummy.updateMatrix();
        stormInst.setMatrixAt(pIdx++, _dummy.matrix);
      }
    }
    stormInst.instanceMatrix.needsUpdate = true;
    shaftInst.instanceMatrix.needsUpdate = true;

    // High-altitude secondary cloud deck drifting gently overhead
    for (let i = 0; i < HIGH_CLOUD_COUNT; i++) {
      const hc = highClouds[i];
      const rx = ((((hc.ox + clock * 7.5) % 4800) + 7200) % 4800) - 2400;
      const rz = ((((hc.oz + clock * 3.5) % 4800) + 7200) % 4800) - 2400;
      _dummy.position.set(fx + rx, hc.alt, fz + rz);
      _dummy.rotation.set(0, i * 0.7, 0);
      _dummy.scale.set(hc.sx, hc.sy, hc.sz);
      _dummy.updateMatrix();
      highInst.setMatrixAt(i, _dummy.matrix);
    }
    highInst.instanceMatrix.needsUpdate = true;

    localStormIntensity = maxLocal;
    return localStormIntensity;
  }

  return {
    group,
    get localStormIntensity() { return localStormIntensity; },
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden) group.visible = false;
    },
    update,
    dispose() {
      stormGeo.dispose();
      stormMat.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
      highGeo.dispose();
      highMat.dispose();
      scene.remove(group);
    }
  };
}
