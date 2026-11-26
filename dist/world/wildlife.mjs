// Living Seasonal Nigerian Nature & Wildlife (0 new materials, 4 InstancedMesh draw calls).
//
// Populates parks, beaches, roadsides & Zuma Rock with:
//  1. Seasonal tropical wildflowers & hibiscus blossoms (lush in Rainy Season, dormant in Dry Harmattan!)
//  2. Grazing Nigerian savanna antelope / gazelles with gentle head-bob & walk cycle
//  3. Flocking golden weaver birds & soaring fish eagles
//  4. Fluttering tropical butterflies hovering over blooming flowers

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { pickLodTier, waitForIdleGameplay } from './glb-assets.mjs';
import { resolveAnimalSolidAndGround } from './spatial-grid.mjs';

const ANIMAL_LOD_BASE = new URL('../assets/models/kits/lod/', import.meta.url).href;
const _gltfLoader = new GLTFLoader();

const FLOWER_COUNT = 84;
const ANTELOPE_COUNT = 10;
const BUTTERFLY_COUNT = 26;
const EAGLE_COUNT = 12;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

const FLOWER_COLORS = [0xff4d6d, 0xf2b705, 0xff7b29, 0xd946ef, 0xfef08a, 0xfb7185];
const BUTTERFLY_COLORS = [0xfacc15, 0x38bdf8, 0xfb923c, 0xf472b6, 0xa3e635];

function paintGeo(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Graceful Nigerian savanna gazelle / antelope silhouette (1 vertex-colored geometry). */
function buildAntelopeGeo() {
  const parts = [];
  const TAN = 0xc99252;
  const BELLY = 0xefe3c8;
  const HORN = 0x26201c;

  const torso = new THREE.BoxGeometry(0.42, 0.44, 1.12);
  torso.translate(0, 0.86, 0);
  parts.push(paintGeo(torso, TAN));

  const belly = new THREE.BoxGeometry(0.38, 0.16, 0.96);
  belly.translate(0, 0.62, 0);
  parts.push(paintGeo(belly, BELLY));

  const neck = new THREE.CylinderGeometry(0.11, 0.14, 0.48, 6);
  neck.rotateX(0.35);
  neck.translate(0, 1.18, 0.56);
  parts.push(paintGeo(neck, TAN));

  const head = new THREE.BoxGeometry(0.20, 0.22, 0.36);
  head.translate(0, 1.38, 0.72);
  parts.push(paintGeo(head, TAN));

  for (const hx of [-0.06, 0.06]) {
    const horn = new THREE.CylinderGeometry(0.015, 0.028, 0.34, 5);
    horn.rotateX(-0.32);
    horn.translate(hx, 1.62, 0.62);
    parts.push(paintGeo(horn, HORN));
  }
  for (const [lx, lz] of [[-0.14, 0.40], [0.14, 0.40], [-0.14, -0.40], [0.14, -0.40]]) {
    const leg = new THREE.CylinderGeometry(0.042, 0.032, 0.72, 6);
    leg.translate(lx, 0.36, lz);
    parts.push(paintGeo(leg, TAN));
  }
  return mergeGeometries(parts, false);
}

/** Tropical flower cluster geometry (blossom petals tinted per-instance). */
function buildFlowerGeo() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const petal = new THREE.DodecahedronGeometry(0.16, 0);
    petal.translate(Math.cos(a) * 0.18, 0.28 + (i % 2) * 0.06, Math.sin(a) * 0.18);
    parts.push(petal.index ? petal.toNonIndexed() : petal);
  }
  for (const g of parts) { if (g.attributes.uv) g.deleteAttribute('uv'); }
  return mergeGeometries(parts, false);
}

/** Twin-wing butterfly / bird geometry. */
function buildWingGeo(span = 0.26, len = 0.20) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, len,   -span, 0.08, -len * 0.4,   0, 0, -len,
    0, 0, len,    0, 0, -len,               span, 0.08, -len * 0.4
  ], 3));
  geo.computeVertexNormals();
  return geo;
}

/** Computes Nigerian seasonal lushness [0 = peak Dry Harmattan Dec-Feb, 1 = lush Rainy Season Jun-Sep]. */
export function computeNigerianSeasonLush(month = 3) {
  // Month 1..12: Peak rainy = July/Aug (7.5), Peak dry harmattan = Jan (1.0)
  const rad = ((month - 7.5) / 12) * Math.PI * 2;
  return 0.5 + 0.5 * Math.cos(rad);
}

export function createWildlifeAndNature({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'SeasonalWildlifeAndNature';
  scene.add(group);

  // Reuse existing cached materials (0 new materials!)
  const animalMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: true, rimAlpha: 0.035 });
  const colorInstMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.045 });
  const eagleMat = createToonRimMaterial('propTable', { color: PALETTE.earthWet, rimAlpha: 0.045 });

  const flowerGeo = buildFlowerGeo();
  const flowerInst = new THREE.InstancedMesh(flowerGeo, colorInstMat, FLOWER_COUNT);
  flowerInst.frustumCulled = false;

  const antGeo = buildAntelopeGeo();
  const antInst = new THREE.InstancedMesh(antGeo, animalMat, ANTELOPE_COUNT);
  antInst.castShadow = true;
  antInst.frustumCulled = false;

  const bflyGeo = buildWingGeo(0.20, 0.14);
  const bflyInst = new THREE.InstancedMesh(bflyGeo, colorInstMat, BUTTERFLY_COUNT);
  bflyInst.frustumCulled = false;

  const eagleGeo = buildWingGeo(1.45, 0.55);
  const eagleInst = new THREE.InstancedMesh(eagleGeo, eagleMat, EAGLE_COUNT);
  eagleInst.frustumCulled = false;

  group.add(flowerInst, antInst, bflyInst, eagleInst);

  const flowers = [];
  const antelopes = [];
  const butterflies = [];
  const eagles = [];
  const streetAnimals = [];
  let animalsDisposed = false;
  let seededX = 1e9;
  let seededZ = 1e9;
  let clock = 0;
  let canonicalHidden = false;

  // §4c-ter: Rigged Nigerian street animals (goat, cow, dog, chicken) with shared skeleton, Idle/Walk & 3 LODs
  const STREET_SPECIES = [
    { id: 'goat', count: 3, radius: 0.42, walkSpd: 1.5, scatterSpd: 4.8 },
    { id: 'cow', count: 2, radius: 0.72, walkSpd: 1.1, scatterSpd: 3.4 },
    { id: 'dog', count: 2, radius: 0.36, walkSpd: 2.1, scatterSpd: 6.2 },
    { id: 'chicken', count: 3, radius: 0.24, walkSpd: 1.3, scatterSpd: 4.2 }
  ];
  for (let s = 0; s < STREET_SPECIES.length; s++) {
    const spec = STREET_SPECIES[s];
    for (let k = 0; k < spec.count; k++) {
      const idx = streetAnimals.length;
      const ang = (idx / 10) * Math.PI * 2 + 0.35;
      const rad = 11 + (idx % 4) * 7.5;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      streetAnimals.push({
        species: spec.id,
        x,
        y: terrain.height(x, z),
        z,
        yaw: ang + Math.PI * 0.5,
        radius: spec.radius,
        walkSpd: spec.walkSpd,
        scatterSpd: spec.scatterSpd,
        moving: idx % 2 === 0,
        wanderTimer: 1.5 + idx * 0.7,
        scatterTimer: 0,
        lodTier: 0,
        holder: null,
        lodMeshes: [null, null, null],
        mixer: null,
        idleAct: null,
        walkAct: null
      });
    }
  }

  (async () => {
    await waitForIdleGameplay();
    if (animalsDisposed) return;
    for (let s = 0; s < STREET_SPECIES.length; s++) {
      const spec = STREET_SPECIES[s];
      const lodGltfs = await Promise.all([0, 1, 2].map((tier) =>
        _gltfLoader.loadAsync(new URL(`animal_${spec.id}_lod${tier}.glb`, ANIMAL_LOD_BASE).href).catch(() => null)
      ));
      await waitForIdleGameplay();
      if (animalsDisposed || !lodGltfs[0]) continue;
      const clips = lodGltfs[0].animations || [];
      const idleClip = clips.find((c) => /Idle/i.test(c.name)) || clips[0] || null;
      const walkClip = clips.find((c) => /Walk/i.test(c.name)) || clips[1] || idleClip;

      for (let i = 0; i < streetAnimals.length; i++) {
        const sa = streetAnimals[i];
        if (sa.species !== spec.id) continue;
        await waitForIdleGameplay();
        if (animalsDisposed) return;
        const holder = new THREE.Group();
        holder.position.set(sa.x, sa.y, sa.z);
        holder.rotation.y = sa.yaw;
        for (let t = 0; t < 3; t++) {
          const g = lodGltfs[t] || lodGltfs[0];
          if (!g?.scene) continue;
          const inst = t === 0 ? cloneSkeleton(g.scene) : g.scene.clone(true);
          inst.traverse((o) => {
            if (o.isMesh || o.isSkinnedMesh) {
              o.material = animalMat;
              o.castShadow = t === 0;
              o.receiveShadow = true;
              o.frustumCulled = false;
            }
          });
          inst.visible = t === sa.lodTier;
          holder.add(inst);
          sa.lodMeshes[t] = inst;
        }
        if (sa.lodMeshes[0] && (idleClip || walkClip)) {
          const mixer = new THREE.AnimationMixer(sa.lodMeshes[0]);
          sa.mixer = mixer;
          if (idleClip) {
            sa.idleAct = mixer.clipAction(idleClip);
            sa.idleAct.play();
          }
          if (walkClip) {
            sa.walkAct = mixer.clipAction(walkClip);
            sa.walkAct.play();
            sa.walkAct.enabled = sa.moving;
          }
        }
        sa.holder = holder;
        group.add(holder);
      }
    }
  })();

  for (let i = 0; i < FLOWER_COUNT; i++) {
    flowerInst.setColorAt(i, _col.setHex(FLOWER_COLORS[i % FLOWER_COLORS.length]));
    flowers.push({ ox: 0, oy: 0, oz: 0, s: 0.8 + (i % 5) * 0.18, phase: i * 0.7 });
  }
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;

  for (let i = 0; i < ANTELOPE_COUNT; i++) {
    antelopes.push({ cx: 0, cz: 0, rad: 14 + (i % 4) * 9, ang: i * 0.65, spd: (i % 2 === 0 ? 1 : -1) * (0.09 + (i % 3) * 0.04) });
  }

  for (let i = 0; i < BUTTERFLY_COUNT; i++) {
    bflyInst.setColorAt(i, _col.setHex(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]));
    butterflies.push({ ox: 0, oy: 0, oz: 0, alt: 0.9 + (i % 5) * 0.45, phase: i * 1.1 });
  }
  if (bflyInst.instanceColor) bflyInst.instanceColor.needsUpdate = true;

  for (let i = 0; i < EAGLE_COUNT; i++) {
    eagles.push({ rad: 40 + (i % 5) * 28, alt: 28 + (i % 4) * 18, ang: i * 0.55, spd: 0.22 + (i % 3) * 0.07 });
  }

  let updateAccum = 0;
  let seedPending = false;
  let seedCursor = 0;
  let seedTargetX = 0;
  let seedTargetZ = 0;

  function seedAround(cx, cz) {
    seededX = cx;
    seededZ = cz;
    seedTargetX = cx;
    seedTargetZ = cz;
    seedCursor = 0;
    seedPending = true;
    for (let i = 0; i < ANTELOPE_COUNT; i++) {
      const a = (i / ANTELOPE_COUNT) * Math.PI * 2;
      antelopes[i].cx = cx + Math.cos(a) * 42;
      antelopes[i].cz = cz + Math.sin(a) * 42;
    }
    for (let i = 0; i < streetAnimals.length; i++) {
      const ang = (i / streetAnimals.length) * Math.PI * 2 + 0.35;
      const rad = 11 + (i % 4) * 7.5;
      streetAnimals[i].x = cx + Math.cos(ang) * rad;
      streetAnimals[i].z = cz + Math.sin(ang) * rad;
      streetAnimals[i].y = terrain.height(streetAnimals[i].x, streetAnimals[i].z);
    }
    stepSeedSlice(36);
  }

  function stepSeedSlice(batch = 36) {
    if (!seedPending) return;
    const total = FLOWER_COUNT + BUTTERFLY_COUNT;
    const end = Math.min(total, seedCursor + batch);
    for (let k = seedCursor; k < end; k++) {
      if (k < FLOWER_COUNT) {
        const i = k;
        const a = i * 2.39996;
        const r = 6 + Math.sqrt(i / FLOWER_COUNT) * 68;
        flowers[i].ox = seedTargetX + Math.cos(a) * r;
        flowers[i].oz = seedTargetZ + Math.sin(a) * r;
        flowers[i].oy = terrain.height(flowers[i].ox, flowers[i].oz);
      } else {
        const i = k - FLOWER_COUNT;
        const a = i * 2.1;
        const r = 5 + (i / BUTTERFLY_COUNT) * 34;
        butterflies[i].ox = seedTargetX + Math.cos(a) * r;
        butterflies[i].oz = seedTargetZ + Math.sin(a) * r;
        butterflies[i].oy = terrain.height(butterflies[i].ox, butterflies[i].oz);
      }
    }
    seedCursor = end;
    if (seedCursor >= total) seedPending = false;
  }

  function update(dt, focusPos, month = 3, vehicles = null) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;

    // Throttle wildlife matrix rebuilds to ~15 Hz for buttery frame pacing
    updateAccum += dt;
    if (updateAccum < 0.066) return;
    const stepDt = Math.min(0.12, updateAccum);
    updateAccum = 0;

    const highAlt = focusPos.y > 65;
    flowerInst.visible = !highAlt;
    antInst.visible = !highAlt;
    bflyInst.visible = !highAlt;

    if (!highAlt) {
      if (Math.hypot(focusPos.x - seededX, focusPos.z - seededZ) > 85) {
        seedAround(focusPos.x, focusPos.z);
      } else if (seedPending) {
        stepSeedSlice(36);
      }

      const lush = computeNigerianSeasonLush(month);
      const flowerScale = lush < 0.22 ? 0.001 : (0.35 + lush * 0.95);

      // 1. Seasonal Wildflowers (cached ground height — 0 per-frame terrain queries!)
      for (let i = 0; i < FLOWER_COUNT; i++) {
        const f = flowers[i];
        const sway = Math.sin(clock * 2.2 + f.phase) * 0.08;
        _dummy.position.set(f.ox, f.oy, f.oz);
        _dummy.rotation.set(sway, f.phase, 0);
        _dummy.scale.setScalar(f.s * flowerScale);
        _dummy.updateMatrix();
        flowerInst.setMatrixAt(i, _dummy.matrix);
      }
      flowerInst.instanceMatrix.needsUpdate = true;

      // 2. Grazing Nigerian Antelope / Gazelles
      for (let i = 0; i < ANTELOPE_COUNT; i++) {
        const a = antelopes[i];
        const ang = a.ang + clock * a.spd;
        const wx = a.cx + Math.cos(ang) * a.rad;
        const wz = a.cz + Math.sin(ang) * a.rad;
        const wy = terrain.height(wx, wz);
        const vx = -Math.sin(ang) * a.spd;
        const vz = Math.cos(ang) * a.spd;
        const hop = Math.abs(Math.sin(clock * 5.2 + i)) * 0.08;
        _dummy.position.set(wx, wy + hop, wz);
        _dummy.rotation.set(0, Math.atan2(vx, vz), 0);
        _dummy.scale.setScalar(0.95 + (i % 3) * 0.1);
        _dummy.updateMatrix();
        antInst.setMatrixAt(i, _dummy.matrix);
      }
      antInst.instanceMatrix.needsUpdate = true;

      // 3. Tropical Butterflies (cached ground height — 0 per-frame terrain queries!)
      const bScale = lush < 0.28 ? 0.001 : 1.0;
      for (let i = 0; i < BUTTERFLY_COUNT; i++) {
        const b = butterflies[i];
        const wx = b.ox + Math.sin(clock * 1.4 + b.phase) * 2.8;
        const wz = b.oz + Math.cos(clock * 1.2 + b.phase) * 2.8;
        const wy = b.oy + b.alt + Math.sin(clock * 4.5 + b.phase) * 0.35;
        const flap = 0.25 + Math.abs(Math.sin(clock * 16 + b.phase)) * 1.1;
        _dummy.position.set(wx, wy, wz);
        _dummy.rotation.set(0, clock * 1.5 + b.phase, 0);
        _dummy.scale.set(bScale, flap * bScale, bScale);
        _dummy.updateMatrix();
        bflyInst.setMatrixAt(i, _dummy.matrix);
      }
      bflyInst.instanceMatrix.needsUpdate = true;

      // 3B. Rigged Nigerian Street Animals (goat, cow, dog, chicken) + vehicle/player scatter reaction (§4c-ter)
      for (let i = 0; i < streetAnimals.length; i++) {
        const sa = streetAnimals[i];
        // Check proximity to player and any nearby vehicle -> scatter away!
        let threatDx = sa.x - focusPos.x;
        let threatDz = sa.z - focusPos.z;
        let threatDistSq = threatDx * threatDx + threatDz * threatDz;
        if (Array.isArray(vehicles)) {
          for (let v = 0; v < vehicles.length; v++) {
            const veh = vehicles[v];
            if (!veh?.root?.visible) continue;
            const dx = sa.x - veh.root.position.x;
            const dz = sa.z - veh.root.position.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < threatDistSq) {
              threatDistSq = d2;
              threatDx = dx;
              threatDz = dz;
            }
          }
        }
        if (threatDistSq < 64.0) { // < 8.0 m -> scatter!
          sa.yaw = Math.atan2(threatDx, threatDz);
          sa.scatterTimer = 1.6;
          sa.moving = true;
        } else if (sa.scatterTimer > 0) {
          sa.scatterTimer = Math.max(0, sa.scatterTimer - stepDt);
          if (sa.scatterTimer <= 0) sa.moving = false;
        } else {
          sa.wanderTimer -= stepDt;
          if (sa.wanderTimer <= 0) {
            sa.wanderTimer = 3.2 + (i % 4) * 1.4;
            sa.moving = !sa.moving;
            if (sa.moving) sa.yaw += 0.85 + (i % 3) * 0.45;
          }
        }

        const spd = sa.scatterTimer > 0 ? sa.scatterSpd : (sa.moving ? sa.walkSpd : 0);
        if (spd > 0.01) {
          sa.x += Math.sin(sa.yaw) * spd * stepDt;
          sa.z += Math.cos(sa.yaw) * spd * stepDt;
        }
        resolveAnimalSolidAndGround(sa, stepDt, terrain, null);

        if (sa.holder) {
          const dPlayer = Math.hypot(sa.x - focusPos.x, sa.z - focusPos.z);
          const wantTier = pickLodTier(dPlayer);
          if (wantTier !== sa.lodTier) {
            sa.lodTier = wantTier;
            for (let t = 0; t < 3; t++) {
              if (sa.lodMeshes[t]) sa.lodMeshes[t].visible = t === wantTier;
            }
          }
          sa.holder.position.set(sa.x, sa.y, sa.z);
          sa.holder.rotation.y = sa.yaw;
          if (sa.idleAct && sa.walkAct) {
            sa.walkAct.enabled = spd > 0.01;
            sa.idleAct.enabled = spd <= 0.01;
            if (sa.walkAct.enabled) {
              sa.walkAct.setEffectiveWeight(1);
              sa.walkAct.setEffectiveTimeScale(sa.scatterTimer > 0 ? 2.1 : 1.0);
            }
            if (sa.idleAct.enabled) sa.idleAct.setEffectiveWeight(1);
          }
          if (sa.lodTier === 0 && sa.mixer) sa.mixer.update(stepDt);
        }
      }
    }

    // 4. Soaring African Fish Eagles (always visible even when flying!)
    for (let i = 0; i < EAGLE_COUNT; i++) {
      const e = eagles[i];
      const ang = e.ang + clock * e.spd;
      const wx = focusPos.x + Math.cos(ang) * e.rad;
      const wz = focusPos.z + Math.sin(ang) * e.rad;
      const wy = Math.max(focusPos.y + 18, e.alt);
      const flap = 0.55 + Math.sin(clock * 6.5 + i) * 0.45;
      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(0, Math.atan2(-Math.sin(ang), Math.cos(ang)), 0.22);
      _dummy.scale.set(1.1, flap, 1.1);
      _dummy.updateMatrix();
      eagleInst.setMatrixAt(i, _dummy.matrix);
    }
    eagleInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    streetAnimals,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      animalsDisposed = true;
      flowerGeo.dispose(); antGeo.dispose(); bflyGeo.dispose(); eagleGeo.dispose();
      scene.remove(group);
    }
  };
}
