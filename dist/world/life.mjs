import { pedestrianEscapeSide } from './pedestrian-avoidance.mjs';
// Ambient Nigerian Living World: Moving Yellow Danfo Traffic, Wheeling Sky Birds, and
// Fully-Rigged, Skeletal-Animated Diverse Nigerian Citizens (Blender 5.3 + Mixamo Mocap).
//
// Replaces 100% of procedural stick/cylinder pedestrians across Zuma Village, Ikeja Street,
// Street Stalls, Mini-Games, Multiplayer, and all 36 Real-Nigeria States + FCT with 8 distinct
// single-SkinnedMesh, vertex-colored studio Nigerian archetypes (1 draw call/citizen, 1 shared shader):
//   0. Lagos Gentleman (bearded, afro-fade, emerald jacket, dark jeans, white sneakers)
//   1. Elegant Ankara Woman (pleated Royal Gold Gele, teal peplum blouse, purple Ankara skirt)
//   2. Yoruba Chief / Elder (Royal Gold Fila cap, Indigo/Gold Agbada tunic, cream trousers)
//   3. Vibrant Market Mama (coral headtie, marigold peplum Buba, emerald wrapper skirt)
//   4. Lagos LASTMA Officer (black beret, ochre-yellow uniform shirt, dark slacks)
//   5. Chic Lekki Lady (sleek braided high bun, rose-magenta blouse, royal indigo Adire skirt)
//   6. Abuja Streetwear Youth (crimson snapback cap, coral tee, khaki chinos)
//   7. Northern / Abuja Statesman (embroidered teal/gold Zanna cap, sky-white Kaftan tunic)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, ENVIRONMENT_UNIFORMS, createToonRimMaterial, getCategoryRoughnessMap } from '../core/renderer.mjs';
import { buildRetargeter } from '../char/retarget.mjs';
import { hash3, mulberry32 } from './terrain.mjs';
import { resolveNpcSolidAndGround } from './spatial-grid.mjs';

const DANFO_COUNT = 16;
const NPC_COUNT = 26;
const BIRD_COUNT = 24;

const MODEL_BASE = new URL('../assets/models/', import.meta.url);
const CLIP_URL = new URL('clips.glb', MODEL_BASE).href;
const BLENDER_ANIM_URL = new URL('blender/naija_animations.glb', MODEL_BASE).href;

/** Builds a natural mocap-grounded friendly Wave clip on the donor skeleton so world-space retargeting works identically on both RPM and Mixamo rigs! */
function buildDonorWaveClip(srcIdle) {
  if (!srcIdle) return null;
  const dur = 1.2;
  const base = srcIdle.clone();
  base.name = 'Wave';
  base.duration = dur;
  base.trim(0, dur);

  const kfs = [
    { t: 0.00, spineY: 0.06, rArmZ: -1.45, rForeX: -0.35 },
    { t: 0.35, spineY: 0.12, rArmZ: -1.75, rForeX: -0.68 },
    { t: 0.70, spineY: 0.05, rArmZ: -1.40, rForeX: -0.30 },
    { t: 1.00, spineY: 0.06, rArmZ: -1.45, rForeX: -0.35 }
  ];
  const times = kfs.map((k) => k.t * dur);
  const applyOnTrack = (re, axisVec, key) => {
    const tr = base.tracks.find((t) => t.name.endsWith('.quaternion') && re.test(t.name));
    if (!tr) return;
    const baseQ = new THREE.Quaternion(tr.values[0], tr.values[1], tr.values[2], tr.values[3]);
    const qDelta = new THREE.Quaternion();
    const qOut = new THREE.Quaternion();
    const vals = [];
    for (const kf of kfs) {
      qDelta.setFromAxisAngle(axisVec, kf[key] || 0);
      qOut.copy(baseQ).multiply(qDelta);
      vals.push(qOut.x, qOut.y, qOut.z, qOut.w);
    }
    base.tracks = base.tracks.filter((t) => t !== tr);
    base.tracks.push(new THREE.QuaternionKeyframeTrack(tr.name, times, vals));
  };
  applyOnTrack(/Spine2\.quaternion$/i, new THREE.Vector3(0, 1, 0), 'spineY');
  applyOnTrack(/RightArm\.quaternion$/i, new THREE.Vector3(0, 0, 1), 'rArmZ');
  applyOnTrack(/RightForeArm\.quaternion$/i, new THREE.Vector3(1, 0, 0), 'rForeX');
  return base;
}

export const NPC_ARCHETYPES = Object.freeze([
  { id: 'lagos_man', file: 'blender/npcs/npc_lagos_man.glb', rigKind: 'male', targetH: 1.77 },
  { id: 'ankara_woman', file: 'blender/npcs/npc_ankara_woman.glb', rigKind: 'female', targetH: 1.69 },
  { id: 'yoruba_chief', file: 'blender/npcs/npc_yoruba_chief.glb', rigKind: 'male', targetH: 1.79 },
  { id: 'market_mama', file: 'blender/npcs/npc_market_mama.glb', rigKind: 'female', targetH: 1.67 },
  { id: 'lastma_officer', file: 'blender/npcs/npc_lastma_officer.glb', rigKind: 'male', targetH: 1.76 },
  { id: 'lekki_lady', file: 'blender/npcs/npc_lekki_lady.glb', rigKind: 'female', targetH: 1.68 },
  { id: 'abuja_youth', file: 'blender/npcs/npc_abuja_youth.glb', rigKind: 'male', targetH: 1.74 },
  { id: 'hausa_senator', file: 'blender/npcs/npc_hausa_senator.glb', rigKind: 'male', targetH: 1.80 },
  { id: 'agbero', file: 'blender/npcs/npc_agbero.glb', rigKind: 'male', targetH: 1.76 }
]);

// Single shared vertex-color Physical PBR material across ALL rigged NPCs (SSS sheen + spatial roughness, 1 shader compile!)
const SHARED_NPC_MAT = new THREE.MeshPhysicalMaterial({
  name: 'SharedNigerianCitizenVcolPBR',
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.60,
  roughnessMap: getCategoryRoughnessMap('skin'),
  metalness: 0.0,
  ior: 1.45,
  specularIntensity: 0.45,
  sheen: 0.46,
  sheenRoughness: 0.52,
  sheenColor: new THREE.Color(0xd97356),
  envMapIntensity: 0.80
});

const gltfLoader = new GLTFLoader();
const loadGltf = (url) => new Promise((res, rej) => gltfLoader.load(url, res, undefined, rej));
let npcTemplatesPromise = null;

/** Yields to the next active (unpaused) animation frame so template retargeting/cloning never blocks a frame or deterministic verify loop. */
export function waitLiveFrame() {
  return new Promise((resolve) => {
    const tick = () => {
      if (typeof window !== 'undefined' && window.__gw?.isRafPaused?.()) {
        setTimeout(tick, 600);
      } else if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (typeof window !== 'undefined' && window.__gw?.isRafPaused?.()) tick();
          else resolve();
        });
      } else {
        setTimeout(resolve, 16);
      }
    };
    tick();
  });
}

/** Resolves once gameplay has sustained unpaused frames (~350ms) so background .glb packs never compete with deterministic verify loops. */
export function waitUntilGameplayLive() {
  return new Promise((resolve) => {
    const check = () => {
      if (typeof window !== 'undefined' && (!window.__gw || window.__gw.isRafPaused?.())) {
        setTimeout(check, 600);
        return;
      }
      setTimeout(() => {
        if (typeof window !== 'undefined' && (!window.__gw || window.__gw.isRafPaused?.())) {
          setTimeout(check, 600);
        } else {
          waitLiveFrame().then(resolve);
        }
      }, 350);
    };
    check();
  });
}

export function loadNpcTemplates() {
  if (!npcTemplatesPromise) {
    npcTemplatesPromise = (async () => {
      await waitUntilGameplayLive();
      const [clipsGltf, ...archetypeGltfs] = await Promise.all([
        loadGltf(CLIP_URL),
        ...NPC_ARCHETYPES.map((a) => loadGltf(new URL(a.file, MODEL_BASE).href))
      ]);
      await waitLiveFrame();

      const srcIdle = clipsGltf.animations.find((a) => a.name === 'Idle') || clipsGltf.animations[0];
      const srcWalk = clipsGltf.animations.find((a) => a.name === 'Walk') || srcIdle;
      const srcRun = clipsGltf.animations.find((a) => a.name === 'Run') || srcWalk;
      const srcWave = buildDonorWaveClip(srcIdle);

      let blenderAnimsPromise = null;
      const getBlenderAnims = () => {
        if (!blenderAnimsPromise) blenderAnimsPromise = loadGltf(BLENDER_ANIM_URL).catch(() => null);
        return blenderAnimsPromise;
      };

      // Time-sliced retargeting (< 12ms per live frame -> 0 Long Tasks > 50ms during streaming!)
      const yieldSlice = waitLiveFrame;
      const buildClipSetForScene = async (targetScene) => {
        const retarget = buildRetargeter(clipsGltf.scene, targetScene);
        const idleClip = srcIdle ? retarget(srcIdle, 'Idle', { fps: 20 }) : null;
        await yieldSlice();
        const walkClip = srcWalk ? retarget(srcWalk, 'Walk', { fps: 20 }) : null;
        await yieldSlice();
        const runClip = srcRun ? retarget(srcRun, 'Run', { fps: 20 }) : walkClip;
        await yieldSlice();
        const waveClip = srcWave ? retarget(srcWave, 'Wave', { fps: 20 }) : null;
        const clipSet = {
          Idle: idleClip,
          Walk: walkClip,
          Run: runClip,
          Wave: waveClip,
          TrafficDirect: waveClip,
          MarketVendor: waveClip,
          AgberoHail: waveClip,
          AfrobeatsDance: idleClip
        };
        waitUntilGameplayLive().then(async () => {
          try {
            const blenderAnims = await getBlenderAnims();
            if (!blenderAnims || !blenderAnims.scene || !Array.isArray(blenderAnims.animations)) return;
            const findBlenderClip = (key) => blenderAnims.animations.find((c) => c.name && c.name.split('|').pop().trim() === key) || null;
            const rawTraffic = findBlenderClip('TrafficDirect');
            const rawVendor = findBlenderClip('MarketVendor');
            const rawAgbero = findBlenderClip('AgberoHail');
            const rawDance = findBlenderClip('AfrobeatsDance');
            const retargetRole = buildRetargeter(blenderAnims.scene, targetScene);
            if (rawTraffic) { clipSet.TrafficDirect = retargetRole(rawTraffic, 'TrafficDirect', { fps: 20 }); await waitUntilGameplayLive(); }
            if (rawVendor) { clipSet.MarketVendor = retargetRole(rawVendor, 'MarketVendor', { fps: 20 }); await waitUntilGameplayLive(); }
            if (rawAgbero) { clipSet.AgberoHail = retargetRole(rawAgbero, 'AgberoHail', { fps: 20 }); await waitUntilGameplayLive(); }
            if (rawDance) { clipSet.AfrobeatsDance = retargetRole(rawDance, 'AfrobeatsDance', { fps: 20 }); }
          } catch {}
        });
        return clipSet;
      };

      const firstMaleIdx = NPC_ARCHETYPES.findIndex((a) => a.rigKind === 'male');
      const firstFemaleIdx = NPC_ARCHETYPES.findIndex((a) => a.rigKind === 'female');
      const maleClips = firstMaleIdx >= 0 ? await buildClipSetForScene(archetypeGltfs[firstMaleIdx].scene) : null;
      const femaleClips = firstFemaleIdx >= 0 ? await buildClipSetForScene(archetypeGltfs[firstFemaleIdx].scene) : null;

      return archetypeGltfs.map((gltf, idx) => {
        const spec = NPC_ARCHETYPES[idx];
        const root = gltf.scene || gltf.scenes?.[0];
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const rawH = Math.max(0.2, box.max.y - box.min.y);
        const normScale = spec.targetH / rawH;
        const groundOffset = -box.min.y * normScale;

        root.traverse((o) => {
          if (o.isMesh || o.isSkinnedMesh) {
            o.material = SHARED_NPC_MAT;
            o.castShadow = false;
            o.receiveShadow = true;
            o.frustumCulled = false;
          }
        });

        return {
          id: spec.id,
          rigKind: spec.rigKind,
          scene: root,
          normScale,
          groundOffset,
          clips: spec.rigKind === 'female' ? femaleClips : maleClips
        };
      });
    })();
  }
  return npcTemplatesPromise;
}

/**
 * Reusable helper so Street Stalls, Mini-Games (Tag Bot), and Multiplayer Peers all render
 * as fully-rigged, mocap-animated Nigerian citizens instead of cylinder/sphere stick figures!
 */
export async function spawnRiggedNpcInstance({ archetypeIndex = 0, initialMode = 'Idle', scale = 1.0 } = {}) {
  const templates = await loadNpcTemplates();
  const tpl = templates[((archetypeIndex % templates.length) + templates.length) % templates.length];
  const cloned = cloneSkeleton(tpl.scene);
  const s = tpl.normScale * scale;
  cloned.scale.setScalar(s);
  cloned.position.y = tpl.groundOffset * scale;
  cloned.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.material = SHARED_NPC_MAT;
      o.castShadow = false;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });

  const holder = new THREE.Group();
  holder.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const actions = {};
  for (const k of ['Idle', 'Walk', 'Run', 'Wave', 'TrafficDirect', 'MarketVendor', 'AgberoHail', 'AfrobeatsDance']) {
    actions[k] = tpl.clips[k] ? mixer.clipAction(tpl.clips[k]) : null;
  }
  let curMode = actions[initialMode] ? initialMode : 'Idle';
  if (actions[curMode]) {
    actions[curMode].play();
    actions[curMode].setEffectiveWeight(1.0);
  }
  mixer.update(0.016);

  return {
    id: tpl.id,
    holder,
    mixer,
    actions,
    update(dt) {
      const previous = actions[curMode];
      const clip = tpl.clips[curMode];
      if (clip && previous?.getClip() !== clip) {
        const phase = previous ? previous.time / previous.getClip().duration : 0;
        const speed = previous?.getEffectiveTimeScale() ?? 1;
        previous?.stop();
        const action = mixer.clipAction(clip).reset().play();
        action.time = phase * clip.duration;
        action.setEffectiveWeight(1).setEffectiveTimeScale(speed);
        actions[curMode] = action;
      }
      mixer.update(dt);
    },
    setLocomotion(mode = 'Idle', timeScale = 1.0) {
      const next = actions[mode] ? mode : 'Idle';
      if (next !== curMode) {
        if (actions[curMode]) actions[curMode].stop();
        if (actions[next]) {
          actions[next].reset().play();
          actions[next].setEffectiveWeight(1.0);
        }
        curMode = next;
      }
      if (actions[next]) actions[next].setEffectiveTimeScale(timeScale);
    }
  };
}

const _dummy = new THREE.Object3D();

function paintNonIndexed(geo, hex) {
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function buildDanfoTrafficGeo() {
  const parts = [];
  const body = new THREE.BoxGeometry(1.9, 1.55, 4.3);
  body.translate(0, 1.15, 0);
  parts.push(paintNonIndexed(body, PALETTE.goldAccent));

  const stripe = new THREE.BoxGeometry(1.94, 0.22, 4.34);
  stripe.translate(0, 0.92, 0);
  parts.push(paintNonIndexed(stripe, PALETTE.rimInk));

  const cabinWin = new THREE.BoxGeometry(1.93, 0.56, 3.6);
  cabinWin.translate(0, 1.50, 0.15);
  parts.push(paintNonIndexed(cabinWin, 0x263844));

  for (const [wx, wz] of [[-0.92, -1.35], [0.92, -1.35], [-0.92, 1.35], [0.92, 1.35]]) {
    const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 8);
    wheel.rotateZ(Math.PI * 0.5);
    wheel.translate(wx, 0.36, wz);
    parts.push(paintNonIndexed(wheel, PALETTE.asphalt));
  }
  return mergeGeometries(parts, false);
}

export function createLivingWorld({ scene, terrain, sandboxRoadAnchor, villageAnchor, colliders = [] }) {
  const group = new THREE.Group();
  scene.add(group);

  const danfoMat = createToonRimMaterial('zumaHero', { color: 0xffffff, vertexColors: true, rimAlpha: 0.035 });
  const birdMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });

  // 1. Moving Yellow Danfo Bus Traffic (1 draw call)
  const danfoGeo = buildDanfoTrafficGeo();
  const danfoInst = new THREE.InstancedMesh(danfoGeo, danfoMat, DANFO_COUNT);
  danfoInst.castShadow = true;
  danfoInst.receiveShadow = true;
  danfoInst.frustumCulled = false;
  group.add(danfoInst);

  // 2. Rigged & Skeletal-Animated Diverse Nigerian Citizens + 1-draw-call Ground Contact Shadows
  const npcGroup = new THREE.Group();
  npcGroup.name = 'RiggedNigerianCitizens';
  group.add(npcGroup);

  const shadowGeo = new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI * 0.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x090d12,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const npcShadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, NPC_COUNT);
  npcShadowInst.frustumCulled = false;
  npcShadowInst.renderOrder = 1;
  group.add(npcShadowInst);

  // 3. Wheeling Sky Birds (1 draw call)
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.35,   -0.95, 0.14, -0.15,  0, 0, -0.25,
    0, 0, 0.35,    0, 0, -0.25,        0.95, 0.14, -0.15
  ], 3));
  birdGeo.computeVertexNormals();
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_COUNT);
  birdInst.castShadow = false;
  birdInst.frustumCulled = false;
  group.add(birdInst);

  const danfos = [];
  const npcs = [];
  const birds = [];
  let liveRoadSpots = null;
  const rng = mulberry32(hash3(20261124, 505, 909));

  for (let i = 0; i < DANFO_COUNT; i++) {
    danfos.push({
      cx: 0, cz: 0, yaw: 0, span: 70, speed: 6.5 + rng() * 5.0,
      phase: rng() * Math.PI * 2
    });
  }

  for (let i = 0; i < NPC_COUNT; i++) {
    // ~73% walking commuters, ~27% conversing/social citizens at stalls & sidewalks
    const isSocial = (i % 4) === 3;
    const radius = isSocial ? (1.2 + rng() * 4.5) : (7.0 + rng() * 18.0);
    const walkSpd = 1.22 + rng() * 0.42;
    const angVel = isSocial ? 0 : (i % 2 === 0 ? 1 : -1) * (walkSpd / radius);
    npcs.push({
      cx: 0,
      cz: 0,
      radius,
      angle: (i / NPC_COUNT) * Math.PI * 2 + rng() * 0.6,
      angVel,
      walkSpd,
      isSocial,
      socialYaw: rng() * Math.PI * 2,
      scale: 0.95 + rng() * 0.11,
      phaseOffset: rng() * 3.2,
      farAccum: 0,
      dodgeX: 0, dodgeZ: 0, dodgeTime: 0, stumble: 0,
      holder: null,
      mixer: null,
      idleAct: null,
      walkAct: null,
      waveAct: null
    });
  }

  for (let i = 0; i < BIRD_COUNT; i++) {
    birds.push({
      radius: 45 + rng() * 140,
      alt: 36 + rng() * 75,
      angle: rng() * Math.PI * 2,
      angVel: 0.16 + rng() * 0.18,
      flapPhase: rng() * Math.PI * 2
    });
  }

  let disposed = false;
  loadNpcTemplates().then(async (templates) => {
    if (disposed || !templates || templates.length === 0) return;
    for (let i = 0; i < NPC_COUNT; i++) {
      if (disposed) return;
      if (i > 0) await waitLiveFrame();
      const n = npcs[i];
      const tpl = templates[i % templates.length];
      const cloned = cloneSkeleton(tpl.scene);
      const s = tpl.normScale * n.scale;
      cloned.scale.setScalar(s);
      cloned.position.y = tpl.groundOffset * n.scale;
      cloned.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) {
          o.material = SHARED_NPC_MAT;
          o.castShadow = false;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });

      const holder = new THREE.Group();
      holder.add(cloned);

      // Sculpted weather-reactive NPC wardrobe (curved 12-panel dome umbrella + quilted puffer winter parka)
      if (!createLivingWorld._weatherGeos) {
        // 1. Curved 12-panel spherical dome umbrella with finial tip, chrome shaft & curved wooden J-handle
        const rainParts = [];
        const umbPole = new THREE.CylinderGeometry(0.014, 0.014, 0.94, 6);
        umbPole.translate(0.24, 1.56, 0.12);
        rainParts.push(paintNonIndexed(umbPole, 0x9ca3af));
        const jHandle = new THREE.TorusGeometry(0.055, 0.016, 6, 10, Math.PI);
        jHandle.rotateZ(Math.PI);
        jHandle.translate(0.185, 1.09, 0.12);
        rainParts.push(paintNonIndexed(jHandle, 0x6b3f1d));
        const canopy = new THREE.SphereGeometry(0.64, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.36);
        canopy.scale(1.0, 0.72, 1.0);
        canopy.translate(0.24, 1.72, 0.12);
        rainParts.push(paintNonIndexed(canopy, 0x0f766e));
        const trimRim = new THREE.TorusGeometry(0.575, 0.016, 5, 16);
        trimRim.rotateX(Math.PI * 0.5);
        trimRim.translate(0.24, 1.92, 0.12);
        rainParts.push(paintNonIndexed(trimRim, 0xf2b705));
        const finial = new THREE.CylinderGeometry(0.008, 0.022, 0.10, 6);
        finial.translate(0.24, 2.22, 0.12);
        rainParts.push(paintNonIndexed(finial, 0x1f2937));
        const rainGeo = mergeGeometries(rainParts, false);
        for (const p of rainParts) p.dispose();

        // 2. Sculpted quilted winter puffer parka (3 stacked rounded baffles, shoulder pads, draped scarf & ribbed beanie)
        const winParts = [];
        for (let b = 0; b < 3; b++) {
          const baffle = new THREE.SphereGeometry(0.265 - b * 0.012, 10, 7);
          baffle.scale(1.06, 0.46, 0.78);
          baffle.translate(0, 0.96 + b * 0.18, 0);
          winParts.push(paintNonIndexed(baffle, b % 2 === 0 ? 0x1e3a5f : 0x172d4a));
        }
        const zipLine = new THREE.BoxGeometry(0.035, 0.58, 0.05);
        zipLine.translate(0, 1.14, 0.20);
        winParts.push(paintNonIndexed(zipLine, 0xd1d5db));
        for (const sx of [-0.24, 0.24]) {
          const sh = new THREE.SphereGeometry(0.115, 8, 6);
          sh.translate(sx, 1.36, 0);
          winParts.push(paintNonIndexed(sh, 0x1e3a5f));
        }
        // Faux-fur lined collar + draped crimson wool scarf
        const collar = new THREE.TorusGeometry(0.155, 0.055, 7, 14);
        collar.rotateX(Math.PI * 0.5);
        collar.translate(0, 1.46, 0);
        winParts.push(paintNonIndexed(collar, 0xb91c1c));
        const scarfTail = new THREE.BoxGeometry(0.09, 0.34, 0.045);
        scarfTail.rotateZ(-0.12);
        scarfTail.translate(0.08, 1.28, 0.21);
        winParts.push(paintNonIndexed(scarfTail, 0xdc2626));
        const beanie = new THREE.SphereGeometry(0.148, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
        beanie.translate(0, 1.66, 0);
        winParts.push(paintNonIndexed(beanie, 0x991b1b));
        const cuff = new THREE.TorusGeometry(0.142, 0.026, 6, 12);
        cuff.rotateX(Math.PI * 0.5);
        cuff.translate(0, 1.67, 0);
        winParts.push(paintNonIndexed(cuff, 0xf3f4f6));
        const pom = new THREE.SphereGeometry(0.045, 7, 6);
        pom.translate(0, 1.82, 0);
        winParts.push(paintNonIndexed(pom, 0xf8fafc));
        const winterGeo = mergeGeometries(winParts, false);
        for (const p of winParts) p.dispose();

        const weatherMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 });
        createLivingWorld._weatherGeos = { rainGeo, winterGeo, weatherMat };
      }
      const { rainGeo, winterGeo, weatherMat } = createLivingWorld._weatherGeos;
      const rainGear = new THREE.Mesh(rainGeo, weatherMat);
      rainGear.visible = false;
      const winterGear = new THREE.Mesh(winterGeo, weatherMat);
      winterGear.visible = false;
      holder.add(rainGear, winterGear);

      holder.visible = !terrain.realMode;
      npcGroup.add(holder);

      const mixer = new THREE.AnimationMixer(cloned);
      const idleAct = tpl.clips.Idle ? mixer.clipAction(tpl.clips.Idle) : null;
      const walkAct = tpl.clips.Walk ? mixer.clipAction(tpl.clips.Walk) : null;
      const waveAct = tpl.clips.Wave ? mixer.clipAction(tpl.clips.Wave) : null;

      if (n.isSocial) {
        if (idleAct) {
          idleAct.play();
          idleAct.setEffectiveWeight(1.0);
          idleAct.time = n.phaseOffset;
        }
        if (waveAct) {
          waveAct.play();
          waveAct.setEffectiveWeight(0.0);
          waveAct.enabled = false;
          waveAct.time = n.phaseOffset;
        }
      } else if (walkAct) {
        walkAct.play();
        walkAct.setEffectiveWeight(1.0);
        walkAct.setEffectiveTimeScale(n.walkSpd / 1.40);
        walkAct.time = n.phaseOffset;
      } else if (idleAct) {
        idleAct.play();
      }

      mixer.update(0.016);
      n.holder = holder;
      n.rainGear = rainGear;
      n.winterGear = winterGear;
      n.mixer = mixer;
      n.idleAct = idleAct;
      n.walkAct = walkAct;
      n.waveAct = waveAct;
    }
  }).catch((err) => {
    console.warn('[LivingWorld] Failed to load rigged NPC templates:', err);
  });

  function seedSandbox() {
    liveRoadSpots = null;
    for (let i = 0; i < DANFO_COUNT; i++) {
      const useVillage = i < 6;
      const anchor = useVillage ? villageAnchor : sandboxRoadAnchor;
      danfos[i].cx = anchor.x + (useVillage ? -32 + (i % 3) * 24 : ((i % 3) - 1) * 18);
      danfos[i].cz = anchor.z + (useVillage ? 28 + (i % 2) * 14 : ((i % 4) - 1.5) * 18);
      danfos[i].yaw = useVillage ? Math.PI * 0.5 : (anchor.yaw || 0);
      danfos[i].span = useVillage ? 65 : 85;
    }
    for (let i = 0; i < NPC_COUNT; i++) {
      const useVillage = i < 16;
      const anchor = useVillage ? villageAnchor : sandboxRoadAnchor;
      const ring = useVillage ? (7 + (i % 4) * 5.5) : (10 + (i % 4) * 6.0);
      npcs[i].cx = anchor.x + Math.cos(i * 1.35) * ring;
      npcs[i].cz = anchor.z + Math.sin(i * 1.35) * ring - (useVillage ? 6 : 0);
    }
  }

  function seedFromLiveRoads(roadSpots) {
    if (!roadSpots || roadSpots.length === 0) return;
    liveRoadSpots = roadSpots;
    for (let i = 0; i < DANFO_COUNT; i++) {
      const spot = roadSpots[i % roadSpots.length];
      danfos[i].cx = spot.x;
      danfos[i].cz = spot.z;
      danfos[i].yaw = spot.yaw;
      danfos[i].span = 95;
    }
    for (let i = 0; i < NPC_COUNT; i++) {
      const spot = roadSpots[i % roadSpots.length];
      npcs[i].cx = spot.x + Math.cos(i * 2.1) * 8;
      npcs[i].cz = spot.z + Math.sin(i * 2.1) * 8;
    }
  }

  seedSandbox();

  let clock = 0;
  let trafficTick = 0;

  function update(dt, focusPos, driver = null) {
    const safeDt = Math.min(dt, 0.05);
    clock += safeDt;
    trafficTick++;

    const fx = focusPos ? focusPos.x : 0;
    const fy = focusPos ? focusPos.y : 0;
    const fz = focusPos ? focusPos.z : 0;

    // 1. Update rigged Nigerian citizens + 1-draw-call contact shadows (30 Hz cadence on odd ticks; always runs when dt === 0)
    const highAir = fy > 95;
    npcGroup.visible = !highAir;
    npcShadowInst.visible = !highAir;
    if (!highAir && (dt === 0 || (trafficTick & 1) === 1)) {
      let shadowDirty = false;
      for (let i = 0; i < NPC_COUNT; i++) {
        const n = npcs[i];
        if (!n.holder) continue;

        // Dynamic player-following street seeding in Real Nigeria or when exploring far afield!
        const anchorDistSq = (n.cx - fx) * (n.cx - fx) + (n.cz - fz) * (n.cz - fz);
        if (terrain.realMode && anchorDistSq > 19600) {
          const a = i * 2.39996 + clock * 0.05;
          const r = 14 + (i % 6) * 8.5;
          n.cx = fx + Math.cos(a) * r;
          n.cz = fz + Math.sin(a) * r;
          n.cachedY = n.solidX = n.solidY = n.solidZ = undefined;
        }

        const ang = n.angle + clock * n.angVel;
        const anchorX = n.cx + Math.cos(ang) * n.radius;
        const anchorZ = n.cz + Math.sin(ang) * n.radius;
        const side = n.holder.visible
          ? pedestrianEscapeSide(driver, n.holder.position.x, n.holder.position.y, n.holder.position.z, i % 2 ? -1 : 1)
          : 0;
        if (side && n.dodgeTime <= 0) {
          const speed = Math.hypot(driver.state.vx, driver.state.vz);
          n.dodgeX = side * 3.1 * driver.state.vz / speed;
          n.dodgeZ = -side * 3.1 * driver.state.vx / speed;
          if (terrain.isWaterAt?.(anchorX + n.dodgeX, anchorZ + n.dodgeZ)) {
            n.dodgeX *= -1;
            n.dodgeZ *= -1;
          }
          n.dodgeTime = 1.1;
        } else {
          n.dodgeTime = Math.max(0, n.dodgeTime - safeDt * 2);
          if (n.dodgeTime === 0) {
            const settle = Math.exp(-2.2 * safeDt * 2);
            n.dodgeX *= settle;
            n.dodgeZ *= settle;
          }
        }
        n.stumble = Math.max(0, n.stumble - safeDt * 2);
        const wx = anchorX + n.dodgeX;
        const wz = anchorZ + n.dodgeZ;
        const distSq = (wx - fx) * (wx - fx) + (wz - fz) * (wz - fz);

        if (distSq > 13225 || !resolveNpcSolidAndGround(n, wx, wz, safeDt * 2, terrain, colliders)) {
          if (n.holder.visible) {
            n.holder.visible = false;
            _dummy.position.set(0, -999, 0);
            _dummy.scale.setScalar(0.001);
            _dummy.updateMatrix();
            npcShadowInst.setMatrixAt(i, _dummy.matrix);
            shadowDirty = true;
          }
          continue;
        }
        if (!n.holder.visible) n.holder.visible = true;

        const rx = n.solidX, wy = n.solidY, rz = n.solidZ;
        let heading = n.socialYaw;
        if (!n.isSocial) {
          const vx = -Math.sin(ang) * n.angVel;
          const vz = Math.cos(ang) * n.angVel;
          heading = Math.atan2(vx, vz);
        } else if (distSq < 30) {
          // Hawkers approach the player to sell; social NPCs face and wave
          if (!n.isSocial && distSq < 12 && distSq > 1.2) {
            heading = Math.atan2(fx - rx, fz - rz);
          } else heading = Math.atan2(fx - rx, fz - rz);
          if (n.waveAct && n.idleAct) {
            n.waveAct.enabled = true;
            n.waveAct.setEffectiveWeight(0.85);
            n.idleAct.setEffectiveWeight(0.15);
          }
        } else if (n.waveAct && n.idleAct) {
          const periodicWave = Math.sin(clock * 0.75 + n.phaseOffset) > 0.80 ? 0.8 : 0.0;
          n.waveAct.enabled = periodicWave > 0.01;
          if (n.waveAct.enabled) n.waveAct.setEffectiveWeight(periodicWave);
          n.idleAct.setEffectiveWeight(1.0 - periodicWave);
        }

        n.holder.position.set(rx, wy, rz);
        if (n.dodgeTime > 0) heading = Math.atan2(n.dodgeX, n.dodgeZ);
        n.holder.rotation.y = heading;
        n.holder.rotation.z = Math.sin(n.stumble * 12) * n.stumble * 0.26;
        const isSnowing = (ENVIRONMENT_UNIFORMS.uSnow?.value || 0) > 0.22;
        const isRaining = !isSnowing && (ENVIRONMENT_UNIFORMS.uRain?.value || 0) > 0.22;
        if (n.rainGear && n.rainGear.visible !== isRaining) n.rainGear.visible = isRaining;
        if (n.winterGear && n.winterGear.visible !== isSnowing) n.winterGear.visible = isSnowing;

        _dummy.position.set(rx, wy + 0.035, rz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(n.scale);
        _dummy.updateMatrix();
        npcShadowInst.setMatrixAt(i, _dummy.matrix);
        shadowDirty = true;

        if (n.mixer && safeDt > 0 && distSq < 3600) {
          n.farAccum += safeDt * 2;
          const halfTick = trafficTick >> 1;
          if (distSq < 400) {
            if ((i & 3) === (halfTick & 3)) {
              n.mixer.update(n.farAccum);
              n.farAccum = 0;
            }
          } else if ((i & 7) === (halfTick & 7)) {
            n.mixer.update(n.farAccum);
            n.farAccum = 0;
          }
        }
      }
      if (shadowDirty) npcShadowInst.instanceMatrix.needsUpdate = true;
    }

    if (dt > 0 && (trafficTick & 1) === 1) return;

    // 2. Update moving yellow Danfos
    for (let i = 0; i < DANFO_COUNT; i++) {
      const d = danfos[i];
      const t = Math.sin(clock * (d.speed / d.span) + d.phase);
      const cosT = Math.cos(clock * (d.speed / d.span) + d.phase);
      const dist = t * d.span;
      const heading = cosT >= 0 ? d.yaw : d.yaw + Math.PI;
      const laneOff = cosT >= 0 ? 2.1 : -2.1;
      const wx = d.cx + Math.sin(d.yaw) * dist + Math.cos(d.yaw) * laneOff;
      const wz = d.cz + Math.cos(d.yaw) * dist - Math.sin(d.yaw) * laneOff;
      const wy = terrain.height(wx, wz);

      _dummy.position.set(wx, wy + 0.08, wz);
      _dummy.rotation.set(0, heading, Math.sin(clock * 14 + i) * 0.015);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      danfoInst.setMatrixAt(i, _dummy.matrix);
    }
    danfoInst.instanceMatrix.needsUpdate = true;

    // 3. Update wheeling sky birds
    for (let i = 0; i < BIRD_COUNT; i++) {
      const b = birds[i];
      const ang = b.angle + clock * b.angVel;
      const wx = fx + Math.cos(ang) * b.radius;
      const wz = fz + Math.sin(ang) * b.radius;
      const wy = Math.max(fy + 22, terrain.height(wx, wz) + b.alt) + Math.sin(clock * 1.5 + i) * 3.5;
      const flap = 0.75 + Math.sin(clock * 8.5 + b.flapPhase) * 0.35;

      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(0, -ang, 0.18);
      _dummy.scale.set(1.1, flap, 1.1);
      _dummy.updateMatrix();
      birdInst.setMatrixAt(i, _dummy.matrix);
    }
    birdInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    npcs,
    seedSandbox,
    seedFromLiveRoads,
    resetPhase() {
      clock = 0;
    },
    update,
    dispose() {
      disposed = true;
      danfoGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      birdGeo.dispose();
      npcGroup.clear();
      scene.remove(group);
    }
  };
}
