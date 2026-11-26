// Character rig loader, retargeted clip baking (8-clip default set per HANDOFF.md §Blockers),
// and Ghibli-warm palette tinting for Great Wide Naija (GAME-DESIGN §6.1–6.2).
//
// Splits asset loading & appearance away from locomotion.mjs so both files stay well
// under the 700-line ceiling (§16).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { buildRetargeter } from './retarget.mjs';
import { PALETTE, getCategoryRoughnessMap } from '../core/renderer.mjs';

const loader = new GLTFLoader();
const MODEL_BASE = new URL('../assets/models/', import.meta.url);
const loadGltf = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

export const CHARACTER_URL = new URL('player-female.glb', MODEL_BASE).href;
export const CLIP_URL = new URL('clips.glb', MODEL_BASE).href;
export const BLENDER_ANIM_URL = new URL('blender/naija_animations.glb', MODEL_BASE).href;
export const MASK_URL = new URL('player-mask.png', MODEL_BASE).href;

// 8 skin tones and market fabric palette from GAME-DESIGN §5.1
export const RIG_PALETTE = Object.freeze({
  skin: ['#3a2419', '#54301f', '#6b3c26', '#84502f', '#9c6238', '#b47a4a', '#c99664', '#e0b48a'],
  top: ['#d96a2b', '#e8b93a', '#2f7a6a', '#b8334f'],
  trousers: ['#2b3440', '#3d4f60', '#5a4632', '#263829'],
  hair: ['#181412', '#2b1e16', '#4a2e1b'],
  shoes: ['#e8e2d5', '#2a2624', '#9c4f33']
});

let cachePromise = null;
let maskPromise = null;
let sharedGarmentMat = null;

function getSharedGarmentMaterial() {
  if (!sharedGarmentMat) {
    sharedGarmentMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.78,
      roughnessMap: getCategoryRoughnessMap('cloth'),
      metalness: 0.0,
      ior: 1.46,
      specularIntensity: 0.28,
      sheen: 0.68,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0xf5ede0),
      envMapIntensity: 0.70
    });
  }
  return sharedGarmentMat;
}

function loadMask() {
  if (!maskPromise) {
    maskPromise = new Promise((res, rej) => {
      const tex = new THREE.TextureLoader().load(MASK_URL, () => res(tex), undefined, rej);
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.colorSpace = THREE.NoColorSpace;
      tex.generateMipmaps = false;
    });
  }
  return maskPromise;
}

/**
 * Synthesizes distinct TurnLeft90, TurnRight90, JumpStart, JumpAir, and JumpLand clips
 * from the retargeted Walk/Run/Idle clips so all 8 required M1 clips (§17, HANDOFF.md)
 * exist on the AnimationMixer with real bone tracks.
 */
function buildDerivedClips(baked, targetScene) {
  const findBoneName = (re) => {
    let found = null;
    targetScene.traverse((o) => {
      if (!found && o.isBone && re.test(o.name)) found = o.name;
    });
    return found;
  };

  const hipsName = findBoneName(/Hips$/i);
  const spine2Name = findBoneName(/Spine2$/i) || findBoneName(/Spine$/i);
  const headName = findBoneName(/Head$/i);
  const lUpLeg = findBoneName(/LeftUpLeg$/i);
  const rUpLeg = findBoneName(/RightUpLeg$/i);
  const lLeg = findBoneName(/LeftLeg$/i);
  const rLeg = findBoneName(/RightLeg$/i);

  // TurnLeft90 & TurnRight90 (0.45 s non-looping step-turn transition clips per §6.2)
  for (const [clipName, dir] of [['TurnLeft90', 1], ['TurnRight90', -1]]) {
    const base = (baked.Walk || baked.Idle).clone();
    base.name = clipName;
    const dur = 0.45;
    const times = [0, 0.22, dur];
    if (headName) {
      const q0 = new THREE.Quaternion();
      const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir * 0.35);
      base.tracks = base.tracks.filter((t) => t.name !== `${headName}.quaternion`);
      base.tracks.push(new THREE.QuaternionKeyframeTrack(
        `${headName}.quaternion`,
        times,
        [...q0.toArray(), ...q1.toArray(), ...q0.toArray()]
      ));
    }
    if (spine2Name) {
      const q0 = new THREE.Quaternion();
      const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir * 0.22);
      base.tracks = base.tracks.filter((t) => t.name !== `${spine2Name}.quaternion`);
      base.tracks.push(new THREE.QuaternionKeyframeTrack(
        `${spine2Name}.quaternion`,
        times,
        [...q0.toArray(), ...q1.toArray(), ...q0.toArray()]
      ));
    }
    base.duration = dur;
    base.trim(0, dur);
    baked[clipName] = base;
  }

  // JumpStart (0.18 s crouch launch), JumpAir (0.55 s airborne tuck), JumpLand (0.24 s landing absorb)
  const makeJumpClip = (name, dur, kneeFlex, hipFlex) => {
    const base = (baked.Run || baked.Idle).clone();
    base.name = name;
    base.duration = dur;
    base.trim(0, dur);
    const addRotX = (boneName, angle) => {
      if (!boneName) return;
      const track = base.tracks.find((t) => t.name === `${boneName}.quaternion`);
      if (!track) return;
      const qDelta = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);
      const qTmp = new THREE.Quaternion();
      for (let i = 0; i < track.values.length; i += 4) {
        qTmp.set(track.values[i], track.values[i + 1], track.values[i + 2], track.values[i + 3]);
        qTmp.multiply(qDelta);
        track.values[i] = qTmp.x;
        track.values[i + 1] = qTmp.y;
        track.values[i + 2] = qTmp.z;
        track.values[i + 3] = qTmp.w;
      }
    };
    addRotX(lUpLeg, hipFlex);
    addRotX(rUpLeg, hipFlex * 0.75);
    addRotX(lLeg, kneeFlex);
    addRotX(rLeg, kneeFlex * 0.8);
    if (hipsName && name === 'JumpLand') {
      addRotX(hipsName, 0.14);
    }
    baked[name] = base;
  };

  makeJumpClip('JumpStart', 0.18, 0.35, -0.25);
  makeJumpClip('JumpAir', 0.55, 0.52, -0.38);
  makeJumpClip('JumpLand', 0.24, 0.38, -0.28);

  // Full-body multi-keyframe skeletal clips for Skydiving, Wingsuit, Supersonic Flight, Afrobeats Dance & Wave!
  const lArm = findBoneName(/LeftArm$/i);
  const rArm = findBoneName(/RightArm$/i);
  const lFore = findBoneName(/LeftForeArm$/i);
  const rFore = findBoneName(/RightForeArm$/i);
  const spineName = findBoneName(/Spine$/i);

  const bakePoseClip = (name, dur, keyframes) => {
    const base = (baked.Idle || baked.Walk).clone();
    base.name = name;
    base.duration = dur;
    base.trim(0, dur);
    const times = keyframes.map((k) => k.t * dur);
    const applyAxis = (boneName, axisVec, keyName) => {
      if (!boneName) return;
      const track = base.tracks.find((t) => t.name === `${boneName}.quaternion`);
      if (!track) return;
      const baseQ = new THREE.Quaternion(track.values[0], track.values[1], track.values[2], track.values[3]);
      const vals = [];
      const qDelta = new THREE.Quaternion();
      const qOut = new THREE.Quaternion();
      for (const kf of keyframes) {
        const ang = kf[keyName] || 0;
        qDelta.setFromAxisAngle(axisVec, ang);
        qOut.copy(baseQ).multiply(qDelta);
        vals.push(qOut.x, qOut.y, qOut.z, qOut.w);
      }
      base.tracks = base.tracks.filter((t) => t.name !== `${boneName}.quaternion`);
      base.tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals));
    };
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    const Z = new THREE.Vector3(0, 0, 1);
    applyAxis(spineName, X, 'spineX');
    applyAxis(spine2Name, Y, 'spineY');
    applyAxis(headName, X, 'headX');
    applyAxis(lArm, Z, 'lArmZ');
    applyAxis(rArm, Z, 'rArmZ');
    applyAxis(lFore, X, 'lForeX');
    applyAxis(rFore, X, 'rForeX');
    applyAxis(lUpLeg, X, 'lHipX');
    applyAxis(rUpLeg, X, 'rHipX');
    applyAxis(lLeg, X, 'lKneeX');
    applyAxis(rLeg, X, 'rKneeX');
    baked[name] = base;
  };

  bakePoseClip('Skydive', 1.2, [
    { t: 0.0, spineX: -0.28, headX: -0.35, lArmZ: -0.82, rArmZ: 0.82, lKneeX: 0.65, rKneeX: 0.58 },
    { t: 0.5, spineX: -0.34, headX: -0.30, lArmZ: -0.72, rArmZ: 0.90, lKneeX: 0.52, rKneeX: 0.72 },
    { t: 1.0, spineX: -0.28, headX: -0.35, lArmZ: -0.82, rArmZ: 0.82, lKneeX: 0.65, rKneeX: 0.58 }
  ]);
  bakePoseClip('WingsuitGlide', 1.0, [
    { t: 0.0, spineX: -0.22, headX: -0.45, lArmZ: -0.96, rArmZ: 0.96, lHipX: 0.14, rHipX: 0.14 },
    { t: 0.5, spineX: -0.26, headX: -0.42, lArmZ: -0.92, rArmZ: 0.92, lHipX: 0.18, rHipX: 0.10 },
    { t: 1.0, spineX: -0.22, headX: -0.45, lArmZ: -0.96, rArmZ: 0.96, lHipX: 0.14, rHipX: 0.14 }
  ]);
  bakePoseClip('SupersonicFly', 0.9, [
    { t: 0.0, spineX: -0.18, headX: -0.52, lArmZ: -0.28, rArmZ: -0.12, lHipX: 0.16, rHipX: 0.12 },
    { t: 0.5, spineX: -0.22, headX: -0.50, lArmZ: -0.22, rArmZ: -0.16, lHipX: 0.10, rHipX: 0.18 },
    { t: 1.0, spineX: -0.18, headX: -0.52, lArmZ: -0.28, rArmZ: -0.12, lHipX: 0.16, rHipX: 0.12 }
  ]);
  bakePoseClip('AfrobeatsDance', 1.4, [
    { t: 0.00, spineY: -0.25, lArmZ: -0.55, rArmZ: 0.85, lHipX: -0.28, rHipX: 0.12, lKneeX: 0.42, rKneeX: 0.12 },
    { t: 0.25, spineY: 0.25,  lArmZ: -0.85, rArmZ: 0.55, lHipX: 0.12,  rHipX: -0.28, lKneeX: 0.12, rKneeX: 0.42 },
    { t: 0.50, spineY: -0.28, lArmZ: -0.45, rArmZ: 0.95, lHipX: -0.32, rHipX: 0.14, lKneeX: 0.48, rKneeX: 0.10 },
    { t: 0.75, spineY: 0.28,  lArmZ: -0.95, rArmZ: 0.45, lHipX: 0.14,  rHipX: -0.32, lKneeX: 0.10, rKneeX: 0.48 },
    { t: 1.00, spineY: -0.25, lArmZ: -0.55, rArmZ: 0.85, lHipX: -0.28, rHipX: 0.12, lKneeX: 0.42, rKneeX: 0.12 }
  ]);
  bakePoseClip('WaveEmote', 1.1, [
    { t: 0.0, spineY: 0.08, rArmZ: -1.45, rForeX: -0.35 },
    { t: 0.35, spineY: 0.12, rArmZ: -1.75, rForeX: -0.65 },
    { t: 0.70, spineY: 0.06, rArmZ: -1.40, rForeX: -0.30 },
    { t: 1.0, spineY: 0.08, rArmZ: -1.45, rForeX: -0.35 }
  ]);
}

/** Loads the character GLB and bakes the 8 M1 retargeted clips once per session. */
export function loadRigAssets() {
  if (!cachePromise) {
    cachePromise = (async () => {
      const [body, clips, blenderAnims] = await Promise.all([
        loadGltf(CHARACTER_URL),
        loadGltf(CLIP_URL),
        loadGltf(BLENDER_ANIM_URL).catch(() => null)
      ]);
      const retarget = buildRetargeter(clips.scene, body.scene);
      const baked = {};
      for (const name of ['Idle', 'Walk', 'Run']) {
        const src = clips.animations.find((a) => a.name === name);
        if (src) baked[name] = retarget(src, name, { fps: 30 });
      }
      buildDerivedClips(baked, body.scene);
      // Retarget Blender 5.3 30fps Bezier-baked skeletal clips in world space so bone local axes match 100%!
      if (blenderAnims && blenderAnims.scene && Array.isArray(blenderAnims.animations)) {
        const retargetBlender = buildRetargeter(blenderAnims.scene, body.scene);
        for (const bClip of blenderAnims.animations) {
          if (!bClip || !bClip.name) continue;
          const cleanName = bClip.name.split('|').pop().trim();
          if (['HoverFly', 'Skydive', 'WingsuitGlide', 'SupersonicFly', 'AfrobeatsDance', 'WaveEmote'].includes(cleanName)) {
            const retargeted = retargetBlender(bClip, cleanName, { fps: 30 });
            retargeted.tracks = retargeted.tracks.filter((tr) => tr.name.endsWith('.quaternion'));
            if (retargeted.tracks.length > 0) baked[cleanName] = retargeted;
          }
        }
      }
      body.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(body.scene);
      return { body, clips: baked, height: box.max.y - box.min.y };
    })();
  }
  return cachePromise;
}

/** Applies warm Ghibli skin/cloth tinting and subtle rim ink to a cloned character rig. */
export function applyRigAppearance(model, {
  skin = RIG_PALETTE.skin[4],
  top = RIG_PALETTE.top[1],
  trousers = RIG_PALETTE.trousers[1],
  hair = RIG_PALETTE.hair[0]
} = {}) {
  const uniforms = {
    maskMap: { value: null },
    hasMask: { value: 0 },
    skinTint: { value: new THREE.Color(skin) },
    hairTint: { value: new THREE.Color(hair) },
    topTint: { value: new THREE.Color(top) },
    trouserTint: { value: new THREE.Color(trousers) },
    rimColor: { value: new THREE.Color(PALETTE.rimInk) }
  };

  loadMask().then((tex) => {
    uniforms.maskMap.value = tex;
    uniforms.hasMask.value = 1;
  }).catch(() => {});

  const garmentMat = getSharedGarmentMaterial();

  const outfitMeshes = {};
  let primarySkinSkeleton = null;

  model.traverse((o) => {
    if (!o.isSkinnedMesh && !o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;

    if (/^Outfit_/i.test(o.name)) {
      const key = o.name.replace(/^Outfit_/i, '').toLowerCase();
      outfitMeshes[key] = o;
      o.userData.outfitParent = o.parent;
      o.material = garmentMat;
      o.visible = key === 'casual';
      return;
    }
    if (o.isSkinnedMesh && o.skeleton && !primarySkinSkeleton) {
      primarySkinSkeleton = o.skeleton;
    }

    // MeshPhysicalMaterial skin & base with dermal SSS approximation via warm sheenColor + spatial roughness (§2)
    const mat = new THREE.MeshPhysicalMaterial({
      color: o.material?.color ? o.material.color.clone() : new THREE.Color(0xffffff),
      map: o.material?.map || null,
      roughness: 0.56,
      roughnessMap: getCategoryRoughnessMap('skin'),
      metalness: 0.0,
      ior: 1.45,
      specularIntensity: 0.48,
      sheen: 0.42,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color(0xd97356),
      envMapIntensity: 0.78
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.maskMap = uniforms.maskMap;
      shader.uniforms.hasMask = uniforms.hasMask;
      shader.uniforms.skinTint = uniforms.skinTint;
      shader.uniforms.hairTint = uniforms.hairTint;
      shader.uniforms.topTint = uniforms.topTint;
      shader.uniforms.trouserTint = uniforms.trouserTint;
      shader.uniforms.rimColor = uniforms.rimColor;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D maskMap;
          uniform float hasMask;
          uniform vec3 skinTint;
          uniform vec3 hairTint;
          uniform vec3 topTint;
          uniform vec3 trouserTint;
          uniform vec3 rimColor;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (hasMask > 0.5) {
            vec4 m = texture2D(maskMap, vMapUv);
            float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            float shade = clamp(lum / 0.088, 0.55, 1.55);
            vec3 tinted = diffuseColor.rgb;
            if (m.r > 0.2) tinted = mix(tinted, skinTint * shade, m.r * 0.92);
            if (m.g > 0.2) tinted = mix(tinted, topTint * shade, m.g * 0.92);
            if (m.b > 0.2) tinted = mix(tinted, trouserTint * shade, m.b * 0.92);
            diffuseColor.rgb = tinted;
          }`)
        .replace('#include <dithering_fragment>', `
          float ndv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
          float viewZDepth = clamp(length(vViewPosition) / 400.0, 0.0, 1.0);
          float depthRimFade = 1.0 - smoothstep(0.02, 0.25, viewZDepth);
          float rim = smoothstep(0.28, 0.05, ndv) * depthRimFade;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, rimColor, rim * 0.045);
          #include <dithering_fragment>`);
    };
    o.material = mat;
  });

  // Share the single Mixamo THREE.Skeleton across all 5 garments & detach inactive garments from scene graph
  // so updateMatrixWorld() computes bone matrices once per frame instead of 6x!
  for (const [key, gMesh] of Object.entries(outfitMeshes)) {
    if (primarySkinSkeleton && gMesh.isSkinnedMesh && gMesh.skeleton !== primarySkinSkeleton) {
      const oldSkel = gMesh.skeleton;
      gMesh.bind(primarySkinSkeleton, gMesh.bindMatrix);
      oldSkel?.dispose?.();
    }
    if (key !== 'casual' && gMesh.parent) {
      gMesh.parent.remove(gMesh);
    }
  }
  uniforms.outfitMeshes = outfitMeshes;
  return uniforms;
}

export async function createCharacterRig({ appearance = {} } = {}) {
  const [assets] = await Promise.all([loadRigAssets(), loadMask().catch(() => null)]);
  const model = cloneSkeleton(assets.body.scene);
  const appearanceUniforms = applyRigAppearance(model, appearance);
  const outfitMeshes = appearanceUniforms.outfitMeshes || {};

  const bones = {};
  model.traverse((o) => {
    if (!o.isBone) return;
    if (/Hips$/i.test(o.name)) bones.hips = o;
    else if (/Spine$/i.test(o.name)) bones.spine = o;
    else if (/Spine1$/i.test(o.name)) bones.spine1 = o;
    else if (/Spine2$/i.test(o.name)) bones.spine2 = o;
    else if (/Neck$/i.test(o.name)) bones.neck = o;
    else if (/Head$/i.test(o.name)) bones.head = o;
    else if (/LeftArm$/i.test(o.name)) bones.leftArm = o;
    else if (/RightArm$/i.test(o.name)) bones.rightArm = o;
    else if (/LeftForeArm$/i.test(o.name)) bones.leftForeArm = o;
    else if (/RightForeArm$/i.test(o.name)) bones.rightForeArm = o;
    else if (/LeftUpLeg$/i.test(o.name)) bones.leftUpLeg = o;
    else if (/RightUpLeg$/i.test(o.name)) bones.rightUpLeg = o;
    else if (/LeftLeg$/i.test(o.name)) bones.leftLeg = o;
    else if (/RightLeg$/i.test(o.name)) bones.rightLeg = o;
    else if (/LeftFoot$/i.test(o.name)) bones.leftFoot = o;
    else if (/RightFoot$/i.test(o.name)) bones.rightFoot = o;
    else if (/LeftToeBase$/i.test(o.name)) bones.leftToe = o;
    else if (/RightToeBase$/i.test(o.name)) bones.rightToe = o;
  });
  if (!bones.leftToe) bones.leftToe = bones.leftFoot;
  if (!bones.rightToe) bones.rightToe = bones.rightFoot;

  return {
    model,
    bones,
    outfitMeshes,
    appearanceUniforms,
    clips: assets.clips,
    height: assets.height || 1.68,
    update() {},
    dispose() {}
  };
}
