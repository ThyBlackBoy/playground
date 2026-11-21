// Character Wardrobe & Outfits (Feature #4).
//
// Lets the player swap between 5 authentic Nigerian & hero outfits on the fly
// (press O or use the Naija Phone). Re-tints existing hero & cape materials
// without allocating any new materials (0 impact on the <= 28 material budget).

import * as THREE from 'three';

export const OUTFITS = Object.freeze([
  {
    id: 'explorer',
    name: 'Naija Explorer',
    desc: 'Classic adventurer tunic & emerald-gold cape',
    bodyTint: 0xffffff,
    capeMain: 0x0e7c47,
    capeTrim: 0xf2b705
  },
  {
    id: 'streetwear',
    name: 'Lagos Streetwear',
    desc: 'Super Eagles emerald jersey & sunlit gold trim',
    bodyTint: 0xb6f2ce,
    capeMain: 0x10a35a,
    capeTrim: 0xffffff
  },
  {
    id: 'agbada',
    name: 'Royal Ankara Agbada',
    desc: 'Deep indigo ceremonial weave & gold embroidery',
    bodyTint: 0xb8c8f5,
    capeMain: 0x1d3573,
    capeTrim: 0xf5c542
  },
  {
    id: 'super-eagle',
    name: 'Super Eagle Flight Suit',
    desc: 'Aerodynamic emerald-white-gold flight armor',
    bodyTint: 0xdff7e8,
    capeMain: 0x096638,
    capeTrim: 0xf2b705
  },
  {
    id: 'harmattan',
    name: 'Harmattan Gold Wings',
    desc: 'Warm savanna terracotta & sunset ochre',
    bodyTint: 0xf7d8b5,
    capeMain: 0xb84a27,
    capeTrim: 0xf4b942
  }
]);

export function createWardrobe({ rig, aerial, onSelect }) {
  let activeIndex = 0;
  const _col = new THREE.Color();
  const originalColors = new WeakMap();

  function applyOutfitByIndex(index, notify = false) {
    activeIndex = ((index % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[activeIndex];

    // Tint hero skinned meshes cleanly (preserving original color for default explorer)
    if (rig && rig.root) {
      rig.root.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.color && !obj.userData.isCape) {
          if (!originalColors.has(obj.material)) {
            originalColors.set(obj.material, obj.material.color.clone());
          }
          if (outfit.id === 'explorer') {
            obj.material.color.copy(originalColors.get(obj.material));
          } else {
            _col.setHex(outfit.bodyTint);
            obj.material.color.copy(_col);
          }
        }
      });
    }

    // Re-tint the hero flight cape if present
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
