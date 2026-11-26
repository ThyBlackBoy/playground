// Artist-Sculpted Blender .glb 3D Asset Kit & 3-Tier Distance LOD Loader (Realism Pass §4a–4c).
//
// Picks LOD tier by coarse camera distance (LOD0 < 40 m, LOD1 < 140 m, LOD2 >= 140 m) with zero
// per-frame overhead, wires detached Wheel_FL/FR/RL/RR + hinged Door_FL/FR/RL/RR + cab interiors
// onto drivable vehicles, and reuses shared PBR/toon-rim materials so unique materials stay <= 28.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PALETTE, getCachedToonMaterial } from '../core/renderer.mjs';
import { waitUntilGameplayLive } from './life.mjs';

export const waitForIdleGameplay = waitUntilGameplayLive;

const KIT_BASE = new URL('../assets/models/kits/', import.meta.url).href;
const LOD_BASE = new URL('../assets/models/kits/lod/', import.meta.url).href;
const loader = new GLTFLoader();
const cache = new Map(); // url -> Promise<THREE.Group | null>
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/** §4b: Coarse distance LOD tier selector (< 40 m -> LOD0, < 140 m -> LOD1, >= 140 m -> LOD2). */
export function pickLodTier(distMeters = 0) {
  if (distMeters < 40) return 0;
  if (distMeters < 140) return 1;
  return 2;
}

/** Resolves {category}_{variant}_lod{N}.glb in kits/lod/ when available. */
export function resolveLodUrl(filename, lodTier = 0) {
  const clean = String(filename || '').replace(/\.glb$/i, '');
  if (!clean.includes('/') && !clean.includes('..')) {
    return new URL(`${clean}_lod${lodTier}.glb`, LOD_BASE).href;
  }
  return new URL(filename, KIT_BASE).href;
}

function loadRawGltfCached(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      waitForIdleGameplay()
        .then(() => loader.loadAsync(url))
        .then(async (gltf) => {
          await waitForIdleGameplay();
          const root = gltf.scene || gltf.scenes?.[0];
          if (!root) return null;
          root.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          return root;
        })
        .catch(() => null)
    );
  }
  return cache.get(url);
}

/** Loads a .glb from kits/ (or kits/lod/ when lodTier is given), normalizes pivot/scale, and returns a clone. */
export async function loadKitModel(
  filename,
  { targetHeight = null, targetLength = null, yawOffset = 0, tintHex = null, castShadow = true, lodTier = null } = {}
) {
  const primaryUrl = lodTier !== null ? resolveLodUrl(filename, lodTier) : new URL(filename, KIT_BASE).href;
  let tpl = await loadRawGltfCached(primaryUrl);
  if (!tpl && lodTier !== null) {
    tpl = await loadRawGltfCached(new URL(filename, KIT_BASE).href);
  }
  if (!tpl) return null;

  const clone = tpl.clone(true);
  if (tintHex != null || !castShadow) {
    const tint = tintHex != null ? new THREE.Color(tintHex) : null;
    clone.traverse((o) => {
      if (o.isMesh) {
        if (!castShadow) o.castShadow = false;
        if (tint && o.material) {
          o.material = o.material.clone();
          if (o.material.color) o.material.color.lerp(tint, 0.55);
        }
      }
    });
  }

  _box.setFromObject(clone);
  _box.getSize(_size);
  _box.getCenter(_center);

  let s = 1;
  if (targetHeight && _size.y > 0.001) s = targetHeight / _size.y;
  else if (targetLength && Math.max(_size.x, _size.z) > 0.001) s = targetLength / Math.max(_size.x, _size.z);

  const wrap = new THREE.Group();
  clone.scale.setScalar(s);
  clone.position.set(-_center.x * s, -_box.min.y * s, -_center.z * s);
  if (yawOffset) clone.rotation.y = yawOffset;
  wrap.add(clone);
  return wrap;
}

/** Convenience wrapper picking LOD0/1/2 by distance (§4b). */
export function loadKitModelLod(stem, distMeters = 0, opts = {}) {
  const file = stem.endsWith('.glb') ? stem : `${stem}.glb`;
  return loadKitModel(file, { ...opts, lodTier: pickLodTier(distMeters) });
}

function applySharedVehiclePbrSlots(model, paintHex = PALETTE.goldAccent) {
  const paintMat = paintHex === PALETTE.goldAccent
    ? getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent })
    : getCachedToonMaterial('propSign', { color: 0x2f7a6a });
  const glassMat = getCachedToonMaterial('vehGlass', { color: 0x385967 });
  const trimMat = getCachedToonMaterial('propLamp', { color: PALETTE.asphalt });
  const chromeMat = getCachedToonMaterial('rock', { color: PALETTE.concrete });

  model.traverse((o) => {
    if (!o.isMesh) return;
    const mName = o.material?.name || '';
    if (/Glass/i.test(mName) || /Glass|Windshield|Window/i.test(o.name)) {
      o.material = glassMat;
    } else if (/Chrome|Rim|Mullion/i.test(mName)) {
      o.material = chromeMat;
    } else if (/Tire|Rubber|Trim|Stripe|Upholstery/i.test(mName)) {
      o.material = trimMat;
    } else if (/VehiclePaint/i.test(mName)) {
      o.material = paintMat;
    }
  });
}

/**
 * §4c-bis: Upgrades a drivable vehicle's procedural placeholder with an articulated Blender .glb,
 * binding detached Wheel_FL/FR/RL/RR into live spinning/steering wheel hubs and hinged Door_FL..RR
 * + Rotor_Main/Rotor_Tail onto chassisGroup.userData.articulated!
 */
export function upgradeVehicleWithGlb(chassisGroup, filename, opts = {}) {
  const { wheelMeshes = null, paintHex = PALETTE.goldAccent, lodTier = 0 } = opts;
  loadKitModel(filename, { ...opts, lodTier }).then(async (model) => {
    await waitForIdleGameplay();
    if (!model || !chassisGroup) return;
    applySharedVehiclePbrSlots(model, paintHex);

    const doors = {};
    const wheels = {};
    let rotorMain = null;
    let rotorTail = null;
    model.traverse((o) => {
      if (/^Door_(FL|FR|RL|RR)$/i.test(o.name)) {
        o.userData.closedX = o.position.x;
        o.userData.closedZ = o.position.z;
        doors[o.name.toUpperCase()] = o;
      }
      else if (/^Wheel_(FL|FR|RL|RR)$/i.test(o.name)) wheels[o.name.toUpperCase()] = o;
      else if (/^Rotor_Main$/i.test(o.name)) rotorMain = o;
      else if (/^Rotor_Tail$/i.test(o.name)) rotorTail = o;
    });

    // Bind detached .glb wheels directly into the vehicle's live spinning/steering wheelMeshes hubs!
    if (Array.isArray(wheelMeshes) && wheelMeshes.length > 0) {
      const order = wheelMeshes.length === 3
        ? ['WHEEL_FL', 'WHEEL_RL', 'WHEEL_RR']
        : ['WHEEL_FL', 'WHEEL_FR', 'WHEEL_RL', 'WHEEL_RR'];
      for (let i = 0; i < order.length && i < wheelMeshes.length; i++) {
        const wNode = wheels[order[i]];
        const hub = wheelMeshes[i];
        if (wNode && hub) {
          const axle = hub.userData.axle || hub;
          for (const child of axle.children) child.visible = false;
          wNode.position.set(0, 0, 0);
          axle.add(wNode);
        }
      }
      if (wheels.WHEEL_FR && wheelMeshes.length === 3) wheels.WHEEL_FR.visible = false;
    }

    for (const child of chassisGroup.children) child.visible = false;
    chassisGroup.add(model);
    chassisGroup.userData.articulated = { doors, rotorMain, rotorTail };
  });
}

/** Populates a real-world or sandbox cluster with 3-tier LOD .glb buildings, trees, cars & animals (§4b). */
export function createGlbWorldDressings({ scene, terrain, onSolidsChanged }) {
  const group = new THREE.Group();
  group.name = 'RealGlbKitDressings';
  scene.add(group);

  let entries = []; // { stem, x, z, yaw, opts, tier, obj }
  let canonicalHidden = false;
  let lastLodX = 1e9;
  let lastLodZ = 1e9;
  let generation = 0;
  const bounds = new THREE.Box3();

  function clear() {
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].obj) group.remove(entries[i].obj);
    }
    entries = [];
    generation++;
    onSolidsChanged?.();
  }

  async function applyEntryLod(entry, tier) {
    const ticket = generation;
    entry.tier = tier;
    await waitForIdleGameplay();
    if (canonicalHidden) return;
    const m = await loadKitModel(entry.stem, { ...entry.opts, lodTier: tier });
    if (!m || canonicalHidden || entry.tier !== tier || ticket !== generation) return;
    if (entry.obj) group.remove(entry.obj);
    m.position.set(entry.x, terrain.height(entry.x, entry.z), entry.z);
    m.rotation.y = entry.yaw;
    group.add(m);
    entry.obj = m;
    if (!entry.collider) {
      bounds.setFromObject(m);
      if (entry.stem === 'tree.glb' || entry.stem === 'palm.glb' || entry.stem === 'streetlight.glb') {
        const radius = entry.stem === 'tree.glb' ? 0.46 : 0.29;
        bounds.min.set(entry.x - radius, m.position.y, entry.z - radius);
        bounds.max.set(entry.x + radius, m.position.y + 2.3, entry.z + radius);
      }
      entry.collider = { minX: bounds.min.x, minY: bounds.min.y, minZ: bounds.min.z,
        maxX: bounds.max.x, maxY: bounds.max.y, maxZ: bounds.max.z };
      onSolidsChanged?.();
    }
  }

  function spawnAt(stem, x, z, yaw, opts, refX, refZ) {
    const dist = Math.hypot(x - refX, z - refZ);
    const tier = pickLodTier(dist);
    const entry = { stem, x, z, yaw, opts, tier, obj: null };
    entries.push(entry);
    applyEntryLod(entry, tier);
  }

  function populateAround(cx, cz, isCoastal = false) {
    clear();
    if (canonicalHidden) return;
    lastLodX = cx;
    lastLodZ = cz;
    const treeStem = isCoastal ? 'palm.glb' : 'tree.glb';

    spawnAt('../blender/naija_duplex.glb', cx - 22, cz - 20, 0.32, { targetHeight: 9.2 }, cx, cz);
    spawnAt('building_columns.glb', cx + 24, cz - 20, -0.4, { targetHeight: 8.2 }, cx, cz);
    spawnAt('building_shop.glb', cx - 18, cz + 22, Math.PI * 0.65, { targetHeight: 5.4 }, cx, cz);
    spawnAt('building_balcony.glb', cx + 28, cz + 18, -Math.PI * 0.72, { targetHeight: 9.8 }, cx, cz);
    spawnAt('building_tower.glb', cx + 62, cz - 58, 0.15, { targetHeight: 28.0 }, cx, cz);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const r = 17 + (i % 3) * 18;
      spawnAt(treeStem, cx + Math.cos(a) * r, cz + Math.sin(a) * r, a, { targetHeight: isCoastal ? 9.2 : 7.5 }, cx, cz);
    }
    spawnAt('streetlight.glb', cx - 8, cz - 10, 0.2, { targetHeight: 6.8 }, cx, cz);
    spawnAt('streetlight.glb', cx + 10, cz - 10, 0.2, { targetHeight: 6.8 }, cx, cz);
  }

  /** Coarse camera-distance LOD refresh (runs only when player moves > 35 m, zero per-frame work!). */
  function updateLodAround(focusPos) {
    if (canonicalHidden || !focusPos || entries.length === 0) return;
    if (Math.hypot(focusPos.x - lastLodX, focusPos.z - lastLodZ) < 35) return;
    lastLodX = focusPos.x;
    lastLodZ = focusPos.z;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const nextTier = pickLodTier(Math.hypot(e.x - focusPos.x, e.z - focusPos.z));
      if (nextTier !== e.tier) applyEntryLod(e, nextTier);
    }
  }

  return {
    group,
    populateAround,
    updateLodAround,
    appendColliders(out) {
      if (canonicalHidden) return;
      for (const entry of entries) if (entry.collider) out.push(entry.collider);
    },
    clear,
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      group.visible = !canonicalHidden;
    },
    dispose() {
      clear();
      scene.remove(group);
    }
  };
}
