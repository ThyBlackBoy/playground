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
import { resolveAnimalSolidAndGround, sampleRoadSurfaceY } from './spatial-grid.mjs';

const ANIMAL_LOD_BASE = new URL('../assets/models/kits/lod/', import.meta.url).href;
const _gltfLoader = new GLTFLoader();

const FLOWER_COUNT = 84;
const BUTTERFLY_COUNT = 26;
const EAGLE_COUNT = 12;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

const FLOWER_COLORS = [0xff4d6d, 0xf2b705, 0xff7b29, 0xd946ef, 0xfef08a, 0xfb7185];
const BUTTERFLY_COLORS = [0xfacc15, 0x38bdf8, 0xfb923c, 0xf472b6, 0xa3e635];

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

  // Soft skin/fur PBR for street animals (sheen, not rock) + feather-soft eagles.
  const animalMat = createToonRimMaterial('skin', { color: 0xffffff, vertexColors: true, rimAlpha: 0.02 });
  const colorInstMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.045 });
  const eagleMat = createToonRimMaterial('cloth', { color: PALETTE.earthWet, rimAlpha: 0.03 });

  const flowerGeo = buildFlowerGeo();
  const flowerInst = new THREE.InstancedMesh(flowerGeo, colorInstMat, FLOWER_COUNT);
  flowerInst.frustumCulled = false;

  const bflyGeo = buildWingGeo(0.20, 0.14);
  const bflyInst = new THREE.InstancedMesh(bflyGeo, colorInstMat, BUTTERFLY_COUNT);
  bflyInst.frustumCulled = false;

  const eagleGeo = buildWingGeo(1.45, 0.55);
  const eagleInst = new THREE.InstancedMesh(eagleGeo, eagleMat, EAGLE_COUNT);
  eagleInst.frustumCulled = false;

  group.add(flowerInst, bflyInst, eagleInst);

  const flowers = [];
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
    { id: 'chicken', count: 3, radius: 0.24, walkSpd: 1.3, scatterSpd: 4.2 },
    { id: 'kob', count: 4, radius: 0.53, walkSpd: 1.7, scatterSpd: 6.6 }
  ];
  for (let s = 0; s < STREET_SPECIES.length; s++) {
    const spec = STREET_SPECIES[s];
    for (let k = 0; k < spec.count; k++) {
      const idx = streetAnimals.length;
      const ang = idx * 2.39996 + 0.35;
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
        targetYaw: ang + Math.PI * 0.5,
        speed: 0,
        walkWeight: 0,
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
      const walkClip = clips.find((c) => /Walk/i.test(c.name) && c !== idleClip) || null;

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
          const inst = cloneSkeleton(g.scene);
          inst.traverse((o) => {
            if (o.isMesh || o.isSkinnedMesh) {
              if (o.geometry.hasAttribute('color')) o.material = animalMat;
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
            sa.walkAct.setEffectiveWeight(0);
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
    for (let i = 0; i < streetAnimals.length; i++) {
      const animal = streetAnimals[i];
      const rad = (animal.species === 'kob' ? 42 : 11) + (i % 4) * 7.5;
      for (let attempt = 0; attempt < 5; attempt++) {
        const ang = i * 2.39996 + 0.35 + attempt * 0.52;
        animal.x = cx + Math.cos(ang) * rad;
        animal.z = cz + Math.sin(ang) * rad;
        if (!Number.isFinite(sampleRoadSurfaceY(animal.x, animal.z))) break;
      }
      animal.y = terrain.height(animal.x, animal.z);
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

  function update(dt, focusPos, month = 3, vehicles = null, traffic = null) {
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
    bflyInst.visible = !highAlt;
    const savanna = !terrain.realMode || (terrain.origin?.lat >= 8.4 && terrain.origin?.lat < 11.4);
    for (const animal of streetAnimals) {
      if (animal.holder) animal.holder.visible = !highAlt && (animal.species !== 'kob' || savanna);
    }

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
        if (!sa.holder?.visible) continue;
        // Check proximity to player and any nearby vehicle -> scatter away!
        let threatDx = sa.x - focusPos.x;
        let threatDz = sa.z - focusPos.z;
        let threatDistSq = threatDx * threatDx + threatDz * threatDz;
        for (let fleet = 0; fleet < 2; fleet++) {
          const list = fleet === 0 ? vehicles : traffic;
          if (!list) continue;
          for (let v = 0; v < list.length; v++) {
            const veh = list[v];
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
          sa.targetYaw = Math.atan2(threatDx, threatDz);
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
            if (sa.moving) sa.targetYaw += 0.85 + (i % 3) * 0.45;
          }
        }

        const targetSpeed = sa.scatterTimer > 0 ? sa.scatterSpd : (sa.moving ? sa.walkSpd : 0);
        const turn = sa.targetYaw - sa.yaw;
        sa.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-8 * stepDt));
        sa.speed += (targetSpeed - sa.speed) * (1 - Math.exp(-5 * stepDt));
        const prevX = sa.x;
        const prevZ = sa.z;
        sa.x += Math.sin(sa.yaw) * sa.speed * stepDt;
        sa.z += Math.cos(sa.yaw) * sa.speed * stepDt;
        resolveAnimalSolidAndGround(sa, stepDt, terrain, null);
        const alongHeading = (sa.x - prevX) * Math.sin(sa.yaw) + (sa.z - prevZ) * Math.cos(sa.yaw);
        const pace = THREE.MathUtils.clamp(alongHeading / (stepDt * sa.walkSpd), 0, sa.speed / sa.walkSpd);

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
            const wantWalk = Math.min(1, pace * 2.5);
            sa.walkWeight += (wantWalk - sa.walkWeight) * (1 - Math.exp(-9 * stepDt));
            sa.walkAct.setEffectiveWeight(sa.walkWeight);
            sa.walkAct.setEffectiveTimeScale(THREE.MathUtils.clamp(pace, 0.35, 2.8));
            sa.idleAct.setEffectiveWeight(1 - sa.walkWeight);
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
      flowerGeo.dispose(); bflyGeo.dispose(); eagleGeo.dispose();
      scene.remove(group);
    }
  };
}
