// Real Artist-Sculpted CC0 .glb 3D Asset Kit Loader & World Upgrader (Kenney + Quaternius).
//
// Lazily loads & caches real .glb models from ./assets/models/kits/ once per session,
// normalizes ground pivot & scale, and upgrades vehicles, venues, estates, trees,
// and street scenes with real studio-quality 3D geometry (non-blocking, zero boot hitch!).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { waitLiveFrame, waitUntilGameplayLive } from './life.mjs';

const KIT_BASE = new URL('../assets/models/kits/', import.meta.url).href;
const loader = new GLTFLoader();
const cache = new Map(); // filename -> Promise<THREE.Group | null>
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/** Loads a CC0 .glb from kits/, caches the normalized template, and returns a fresh clone. */
export async function loadKitModel(filename, { targetHeight = null, targetLength = null, yawOffset = 0, tintHex = null, castShadow = true } = {}) {
  if (!cache.has(filename)) {
    const url = new URL(filename, KIT_BASE).href;
    cache.set(
      filename,
      waitUntilGameplayLive()
        .then(() => loader.loadAsync(url))
        .then(async (gltf) => {
          await waitUntilGameplayLive();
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
  const tpl = await cache.get(filename);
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

/** Upgrades a drivable vehicle's procedural box mesh with a real sculpted .glb shell in-place. */
export function upgradeVehicleWithGlb(chassisGroup, filename, opts = {}) {
  loadKitModel(filename, opts).then((model) => {
    if (!model || !chassisGroup) return;
    // Hide the placeholder box meshes cleanly once the real sculpted .glb arrives
    for (const child of chassisGroup.children) child.visible = false;
    chassisGroup.add(model);
  });
}

/** Populates a real-world or sandbox cluster with studio-sculpted CC0 .glb buildings, trees, cars & wildlife. */
export function createGlbWorldDressings({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'RealGlbKitDressings';
  scene.add(group);

  let built = [];
  let canonicalHidden = false;

  function clear() {
    for (const m of built) group.remove(m);
    built = [];
  }

  async function spawnAt(filename, x, z, yaw, opts) {
    await waitUntilGameplayLive();
    if (canonicalHidden) return;
    const m = await loadKitModel(filename, opts);
    if (!m || canonicalHidden) return;
    const y = terrain.height(x, z);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    group.add(m);
    built.push(m);
  }

  /** Dresses the Zuma/Suleja spawn village OR a Real Nigeria drop zone with real .glb hero assets. */
  function populateAround(cx, cz, isCoastal = false) {
    clear();
    if (canonicalHidden) return;
    const treeFile = isCoastal ? 'palm.glb' : 'tree.glb';

    // Real artist-sculpted buildings + custom Blender-built Nigerian Duplex Compound (with terracotta roof, gate & blue GeePee tank!)
    spawnAt('../blender/naija_duplex.glb', cx - 22, cz - 20, 0.32, { targetHeight: 9.2 });
    spawnAt('building_columns.glb', cx + 24, cz - 20, -0.4, { targetHeight: 8.2 });
    spawnAt('building_shop.glb', cx - 18, cz + 22, Math.PI * 0.65, { targetHeight: 5.4 });
    spawnAt('../blender/naija_duplex.glb', cx + 28, cz + 18, -Math.PI * 0.72, { targetHeight: 8.6 });
    spawnAt('../blender/naija_palm.glb', cx - 13, cz - 14, 0.5, { targetHeight: 8.8 });
    spawnAt('../blender/naija_palm.glb', cx + 15, cz - 14, -0.8, { targetHeight: 9.2 });

    // Real artist-sculpted Lagos vehicles parked cleanly along the street
    spawnAt('taxi.glb', cx - 10, cz + 11, 0.85, { targetLength: 4.2 });
    spawnAt('sportscar.glb', cx + 12, cz + 9, -0.65, { targetLength: 4.1 });
    spawnAt('truck.glb', cx - 28, cz + 6, 1.5, { targetLength: 6.2 });

    // Real artist-sculpted branching trees / coastal palms & double streetlamps
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const r = 17 + (i % 3) * 9;
      spawnAt(treeFile, cx + Math.cos(a) * r, cz + Math.sin(a) * r, a, { targetHeight: isCoastal ? 9.5 : 7.5 });
    }
    spawnAt('streetlight.glb', cx - 8, cz - 10, 0.2, { targetHeight: 6.8 });
    spawnAt('streetlight.glb', cx + 10, cz - 10, 0.2, { targetHeight: 6.8 });

    // Real sculpted savanna deer near green areas
    spawnAt('deer.glb', cx + 16, cz - 30, 0.9, { targetHeight: 1.65 });
    spawnAt('deer.glb', cx + 20, cz - 33, -0.4, { targetHeight: 1.55 });
  }

  return {
    group,
    populateAround,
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
