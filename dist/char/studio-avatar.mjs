// Studio-Rigged Mixamo PBR .glb Character & Mocap Animation Controller for Great Wide Naija.
//
// Supports instant 1-tap switching between:
//  - 'default'  : Customisable Naija Explorer (supports all Nigerian outfits & Male/Female)
//  - 'soldier'  : Photorealistic Mixamo PBR Tactical Hero (soldier.glb with embedded mocap Idle/Walk/Run)
//  - 'michelle' : Photorealistic Mixamo PBR Urban Hero (michelle.glb with embedded mocap animation)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const STORAGE_KEY = 'gwn_studio_avatar_v1';
const STUDIO_BASE = new URL('../assets/models/studio/', import.meta.url).href;
const loader = new GLTFLoader();

export const STUDIO_AVATARS = Object.freeze([
  { id: 'default', label: '🇳🇬 Naija Custom', desc: 'All Nigerian outfits & wardrobe' },
  { id: 'soldier', label: '🪖 Tactical PBR (.glb)', desc: 'Studio Mixamo PBR + Mocap Idle/Walk/Run' },
  { id: 'michelle', label: '👩 Urban PBR (.glb)', desc: 'Studio Mixamo PBR + Mocap Rig' }
]);

export function createStudioAvatarController({ loco, aerial, onToast }) {
  const holder = new THREE.Group();
  holder.name = 'StudioPbrAvatarHolder';
  holder.visible = false;
  loco.root.add(holder);

  const loaded = new Map(); // id -> { group, mixer, actions: { idle, walk, run } }
  let activeId = 'default';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && STUDIO_AVATARS.some((a) => a.id === saved)) activeId = saved;
  } catch {}

  let activeEntry = null;
  let loadingId = null;

  async function loadAvatar(id) {
    if (loaded.has(id)) return loaded.get(id);
    const file = id === 'soldier' ? 'soldier.glb' : 'michelle.glb';
    const url = new URL(file, STUDIO_BASE).href;
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene || gltf.scenes?.[0];
    if (!root) return null;

    // Normalize height to 1.76m & face forward (+Z in Three.js locomotion space)
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const s = size.y > 0.01 ? 1.76 / size.y : 1.0;

    const wrap = new THREE.Group();
    root.scale.setScalar(s);
    root.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    // Mixamo Soldier faces -Z by default; flip 180° so character faces travel direction (+Z)
    if (id === 'soldier') root.rotation.y = Math.PI;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material && 'envMapIntensity' in o.material) {
          o.material.envMapIntensity = 1.05;
        }
      }
    });
    wrap.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = { idle: null, walk: null, run: null };
    const clips = gltf.animations || [];
    for (const clip of clips) {
      const n = clip.name.toLowerCase();
      if (n.includes('tpose') || n.includes('t-pose')) continue;
      const act = mixer.clipAction(clip);
      if (n.includes('idle')) actions.idle = act;
      else if (n.includes('run')) actions.run = act;
      else if (n.includes('walk')) actions.walk = act;
      else if (!actions.idle) actions.idle = act;
    }
    if (!actions.walk) actions.walk = actions.idle;
    if (!actions.run) actions.run = actions.walk || actions.idle;
    // Play ONLY the matched mocap clips with clean initial weights (never T-pose!)
    if (actions.idle) { actions.idle.play(); actions.idle.setEffectiveWeight(1); }
    if (actions.walk && actions.walk !== actions.idle) { actions.walk.play(); actions.walk.setEffectiveWeight(0); }
    if (actions.run && actions.run !== actions.idle && actions.run !== actions.walk) { actions.run.play(); actions.run.setEffectiveWeight(0); }

    const entry = { group: wrap, mixer, actions };
    loaded.set(id, entry);
    return entry;
  }

  async function setAvatar(id) {
    if (!STUDIO_AVATARS.some((a) => a.id === id)) return;
    activeId = id;
    try { localStorage.setItem(STORAGE_KEY, id); } catch {}

    if (id === 'default') {
      holder.clear();
      holder.visible = false;
      activeEntry = null;
      loco.model.visible = !(aerial?.airVehicles?.isInAircraft && aerial?.state?.active);
      onToast?.('Avatar: 🇳🇬 Naija Custom');
      return;
    }

    loadingId = id;
    try {
      const entry = await loadAvatar(id);
      if (!entry || loadingId !== id || activeId !== id) return;
      holder.clear();
      holder.add(entry.group);
      holder.visible = true;
      activeEntry = entry;
      loco.model.visible = false;
      const meta = STUDIO_AVATARS.find((a) => a.id === id);
      onToast?.(`✨ Studio Mocap Avatar Active: ${meta?.label || id}`);
    } catch {
      onToast?.('Failed to load studio .glb avatar');
      activeId = 'default';
      loco.model.visible = true;
    }
  }

  if (activeId !== 'default') {
    setAvatar(activeId);
  }

  function update(dt) {
    if (!activeEntry || activeId === 'default') return;

    const inAircraft = Boolean(aerial?.state?.active && aerial?.airVehicles?.isInAircraft);
    const showStudio = loco.root.visible && !inAircraft;
    holder.visible = showStudio;
    if (showStudio && loco.model.visible) loco.model.visible = false;
    if (!showStudio) return;

    const spd = loco.state?.actualSpeed || 0;
    const inAir = Boolean(aerial?.state?.active);
    const { idle, walk, run } = activeEntry.actions;

    if (idle && walk && run && idle !== walk) {
      const wIdle = inAir ? 0 : Math.max(0, 1 - spd / 1.4);
      const wRun = inAir ? 1 : Math.min(1, Math.max(0, (spd - 2.4) / 2.2));
      const wWalk = inAir ? 0 : Math.max(0, 1 - wIdle - wRun);
      idle.setEffectiveWeight(wIdle);
      walk.setEffectiveWeight(wWalk);
      run.setEffectiveWeight(wRun);
      walk.setEffectiveTimeScale(Math.max(0.6, Math.min(1.8, spd / 1.6)));
      run.setEffectiveTimeScale(inAir ? 0.55 : Math.max(0.7, Math.min(1.6, spd / 4.2)));
    }

    // Smooth forward dive pitch in mid-air flight
    holder.rotation.x = inAir ? 0.55 : 0;
    activeEntry.mixer.update(Math.min(dt, 0.033));
  }

  return {
    avatars: STUDIO_AVATARS,
    get currentId() { return activeId; },
    setAvatar,
    update,
    dispose() {
      holder.clear();
      loco.root.remove(holder);
    }
  };
}
