// Character Wardrobe & Visible 3D Nigerian Costumes (Feature #4 Upgraded).
//
// Updates the character's live top/shirt & trouser shader uniforms on rig.appearanceUniforms,
// re-tints the hero flight cape, AND attaches distinct 3D wearable headgear & torso
// costume accessories onto the character skeleton so every outfit visibly transforms
// your character immediately! Reuses cached materials (0 new materials added).

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';

export const OUTFITS = Object.freeze([
  {
    id: 'explorer',
    name: 'Naija Explorer',
    desc: 'Golden-ochre adventurer tunic, slate trousers & emerald cape',
    topHex: 0xe8b93a,
    trouserHex: 0x3d4f60,
    capeMain: 0x0e7c47,
    capeTrim: 0xf2b705,
    accessory: 'none'
  },
  {
    id: 'streetwear',
    name: 'Lagos Streetwear',
    desc: 'Super Eagles emerald jersey, white joggers & 3D Snapback Cap',
    topHex: 0x10a35a,
    trouserHex: 0xe8ece9,
    capeMain: 0x10a35a,
    capeTrim: 0xffffff,
    accessory: 'snapback'
  },
  {
    id: 'agbada',
    name: 'Royal Ankara Agbada',
    desc: 'Royal indigo-gold Agbada mantle & 3D Nigerian Fila Cap',
    topHex: 0x1e3f8f,
    trouserHex: 0xf2b705,
    capeMain: 0x1d3573,
    capeTrim: 0xf5c542,
    accessory: 'agbada'
  },
  {
    id: 'super-eagle',
    name: 'Super Eagle Flight Suit',
    desc: 'Crimson-gold aero armor & 3D Golden Flight Visor Helmet',
    topHex: 0xc92a3e,
    trouserHex: 0x1c242b,
    capeMain: 0x096638,
    capeTrim: 0xf2b705,
    accessory: 'helmet'
  },
  {
    id: 'harmattan',
    name: 'Harmattan Gold Royalty',
    desc: 'Warm sunset terracotta tunic, gold trousers & 3D Crown Band',
    topHex: 0xd95929,
    trouserHex: 0xd9a13b,
    capeMain: 0xb84a27,
    capeTrim: 0xf4b942,
    accessory: 'crown'
  }
]);

export function createWardrobe({ rig, aerial, onSelect }) {
  let activeIndex = 0;

  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });
  const blueMat = getCachedToonMaterial('roofPaint', { color: PALETTE.roofPaint });
  const glassMat = getCachedToonMaterial('vehGlass', { color: 0x1d2b36 });

  // Lazily mount 3D wearable costume accessories onto character bones ONLY when worn
  // so updateMatrixWorld() never traverses unused hidden meshes during walking!
  const accMounts = {};
  if (rig && rig.bones) {
    const headParent = rig.bones.head || rig.model;
    const torsoParent = rig.bones.spine2 || rig.bones.spine || rig.model;

    // 1. Lagos Streetwear Snapback Cap
    const snapback = new THREE.Group();
    const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), greenMat);
    capCrown.position.set(0, 0.10, 0);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.14), goldMat);
    capBrim.position.set(0, 0.10, 0.11);
    snapback.add(capCrown, capBrim);
    accMounts.snapback = [{ parent: headParent, node: snapback }];

    // 2. Royal Ankara Agbada (Traditional Fila Cap + Wide Embroidered Shoulder Mantle)
    const fila = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.13, 10), goldMat);
    fila.position.set(0, 0.14, 0);
    fila.rotation.z = 0.14;
    const mantle = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.34), blueMat);
    robe.position.set(0, -0.02, 0);
    const goldChest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.36), goldMat);
    goldChest.position.set(0, 0.0, 0.01);
    mantle.add(robe, goldChest);
    accMounts.agbada = [{ parent: headParent, node: fila }, { parent: torsoParent, node: mantle }];

    // 3. Super Eagle Flight Visor Helmet + Aero Chest Crest
    const helmet = new THREE.Group();
    const helmShell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), goldMat);
    helmShell.position.set(0, 0.08, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), glassMat);
    visor.position.set(0, 0.08, 0.09);
    helmet.add(helmShell, visor);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
    crest.scale.set(1.4, 1.0, 0.5);
    crest.position.set(0, 0.06, 0.15);
    accMounts.helmet = [{ parent: headParent, node: helmet }, { parent: torsoParent, node: crest }];

    // 4. Harmattan Gold Crown Band + Pauldrons
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 14), goldMat);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.set(0, 0.12, 0);
    const pauldrons = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.28), goldMat);
    pauldrons.position.set(0, 0.14, 0);
    accMounts.crown = [{ parent: headParent, node: crown }, { parent: torsoParent, node: pauldrons }];
  }

  function applyOutfitByIndex(index, notify = false) {
    activeIndex = ((index % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[activeIndex];

    // 1. Update live shader uniforms for shirt/top & trousers on the character rig!
    if (rig && rig.appearanceUniforms) {
      rig.appearanceUniforms.topTint.value.setHex(outfit.topHex);
      rig.appearanceUniforms.trouserTint.value.setHex(outfit.trouserHex);
    }

    // 2. Mount only the active 3D wearable headgear & torso accessories
    for (const [key, list] of Object.entries(accMounts)) {
      const show = key === outfit.accessory;
      for (const item of list) {
        if (show) item.parent.add(item.node);
        else item.parent.remove(item.node);
      }
    }

    // 3. Re-tint the hero flight cape
    if (aerial && aerial.setCapeColors) {
      aerial.setCapeColors(outfit.capeMain, outfit.capeTrim);
    }

    if (notify && onSelect) onSelect(outfit);
    return outfit;
  }

  function setOutfitById(id, notify = false) {
    const idx = OUTFITS.findIndex((o) => o.id === id);
    return applyOutfitByIndex(idx >= 0 ? idx : 0, notify);
  }

  function cycleOutfit() {
    return applyOutfitByIndex(activeIndex + 1, true);
  }

  return {
    outfits: OUTFITS,
    get current() { return OUTFITS[activeIndex]; },
    setOutfitById,
    cycleOutfit
  };
}
