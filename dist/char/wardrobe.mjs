// Character Wardrobe & Visible 3D Nigerian Costumes (Feature #4 Upgraded).
//
// Lazily paints top/shirt (Green) and trouser (Blue) UV zones into rig.appearanceUniforms.maskMap
// and mounts tailored 3D headwear & back/shoulder accessories (compensated for Mixamo's 0.01 cm
// bone scale) on first outfit selection — keeping boot & streaming 100% zero-overhead while
// vividly transforming the character without ever mutating vehicle materials!

import * as THREE from 'three';
import { PALETTE } from '../core/renderer.mjs';

export const OUTFITS = Object.freeze([
  {
    id: 'explorer',
    garmentKey: 'casual',
    aliases: ['casual', 'explorer'],
    name: 'Lagos Modern Casual',
    desc: 'Tailored Lagos cropped utility jacket, streetwear joggers & explorer pack',
    topHex: 0xe8b93a,
    trouserHex: 0x3d4f60,
    capeMain: 0x0e7c47,
    capeTrim: 0xf2b705,
    accessory: 'explorer'
  },
  {
    id: 'streetwear',
    garmentKey: 'dashiki',
    aliases: ['dashiki', 'streetwear'],
    name: 'Embroidered Dashiki',
    desc: 'Emerald & gold geometric embroidered West African Dashiki tunic & 3D Snapback',
    topHex: 0x10a35a,
    trouserHex: 0x293848,
    capeMain: 0x10a35a,
    capeTrim: 0xffffff,
    accessory: 'snapback'
  },
  {
    id: 'agbada',
    garmentKey: 'agbada',
    aliases: ['agbada'],
    name: 'Royal Indigo Agbada',
    desc: 'Flowing Royal Indigo & gold-embroidered Agbada grand robe & 3D Fila Cap',
    topHex: 0x1e3f8f,
    trouserHex: 0xf2b705,
    capeMain: 0x1d3573,
    capeTrim: 0xf5c542,
    accessory: 'agbada'
  },
  {
    id: 'super-eagle',
    garmentKey: 'aso_oke',
    aliases: ['aso-oke', 'aso_oke', 'super-eagle'],
    name: 'Royal Woven Aso-Oke',
    desc: 'Hand-woven burgundy & gold-striped Aso-Oke buba, shoulder ipele & aero visor',
    topHex: 0x941a38,
    trouserHex: 0x1c242b,
    capeMain: 0x096638,
    capeTrim: 0xf2b705,
    accessory: 'helmet'
  },
  {
    id: 'harmattan',
    garmentKey: 'ankara',
    aliases: ['ankara', 'harmattan'],
    name: 'Vibrant Wax-Print Ankara',
    desc: 'Sculpted Nigerian Ankara peplum buba, pleated wrapper skirt & Royal Crown',
    topHex: 0xd95929,
    trouserHex: 0x84248f,
    capeMain: 0xb84a27,
    capeTrim: 0xf4b942,
    accessory: 'crown'
  }
]);

/**
 * Stamps the shirt/top (G channel) and trouser (B channel) UV zones into the character's
 * maskMap texture once when an outfit is selected so the existing rig.mjs shader tints
 * the sculpted shirt and trousers directly without any extra shader branching.
 */
function upgradeClothingMaskOnce(rig) {
  const tex = rig?.appearanceUniforms?.maskMap?.value;
  if (!tex || !tex.image || tex.userData?.clothingUpgraded) return;
  let mesh = null;
  rig.model?.traverse((o) => {
    if (!mesh && (o.isSkinnedMesh || o.isMesh) && o.geometry?.attributes?.uv) mesh = o;
  });
  if (!mesh) return;

  const img = tex.image;
  const w = img.width || 512;
  const h = img.height || 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const pos = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.uv;
  const index = mesh.geometry.index;

  const drawTri = (i0, i1, i2) => {
    const yAvg = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const xAvg = (Math.abs(pos.getX(i0)) + Math.abs(pos.getX(i1)) + Math.abs(pos.getX(i2))) / 3;
    if (yAvg >= 0.95 && yAvg < 1.39 && xAvg < 0.38) {
      ctx.fillStyle = '#00fa00'; // Green channel -> topTint
    } else if (yAvg >= 0.18 && yAvg < 0.95) {
      ctx.fillStyle = '#0000fa'; // Blue channel -> trouserTint
    } else {
      return;
    }
    ctx.beginPath();
    ctx.moveTo(uv.getX(i0) * w, (1 - uv.getY(i0)) * h);
    ctx.lineTo(uv.getX(i1) * w, (1 - uv.getY(i1)) * h);
    ctx.lineTo(uv.getX(i2) * w, (1 - uv.getY(i2)) * h);
    ctx.closePath();
    ctx.fill();
  };

  // Also paint both UV V-orientations (flipY=false vs flipY=true) at each vertex
  const stampPoints = () => {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = Math.abs(pos.getX(i));
      if (y >= 0.95 && y < 1.39 && x < 0.38) ctx.fillStyle = '#00fa00';
      else if (y >= 0.18 && y < 0.95) ctx.fillStyle = '#0000fa';
      else continue;
      const u = uv.getX(i) * w;
      const v = uv.getY(i) * h;
      ctx.fillRect(u - 3, v - 3, 7, 7);
    }
  };

  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      drawTri(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
  }
  stampPoints();

  tex.image = canvas;
  tex.userData = { ...(tex.userData || {}), clothingUpgraded: true };
  tex.needsUpdate = true;
}

export function createWardrobe({ rig, aerial, onSelect }) {
  let activeIndex = 0;
  let accMounts = null;

  function ensureAccessoriesBuilt() {
    if (accMounts) return accMounts;
    accMounts = {};
    if (!rig || !rig.bones) return accMounts;

    const goldMat = new THREE.MeshToonMaterial({ color: PALETTE.goldAccent });
    const greenMat = new THREE.MeshToonMaterial({ color: 0x10a35a });
    const whiteMat = new THREE.MeshToonMaterial({ color: 0xf4f7f5 });
    const blueMat = new THREE.MeshToonMaterial({ color: 0x1e3f8f });
    const crimsonMat = new THREE.MeshToonMaterial({ color: 0xc92a3e });
    const terraMat = new THREE.MeshToonMaterial({ color: 0xd95929 });
    const glassMat = new THREE.MeshToonMaterial({ color: 0x1a2632 });

    const headParent = rig.bones.head || rig.model;
    const torsoParent = rig.bones.spine2 || rig.bones.spine || rig.model;
    const BONE_SCALE_FIX = rig.bones.head ? 100 : 1;

    const makeBoneGroup = () => {
      const g = new THREE.Group();
      g.scale.setScalar(BONE_SCALE_FIX);
      return g;
    };

    // 0. Naija Explorer: Sleek Field Backpack behind shoulders
    const explorerPack = makeBoneGroup();
    const packBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.10), greenMat);
    packBox.position.set(0, 0.02, -0.14);
    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.07, 0.11), goldMat);
    packFlap.position.set(0, 0.13, -0.14);
    explorerPack.add(packBox, packFlap);
    accMounts.explorer = [{ parent: torsoParent, node: explorerPack }];

    // 1. Lagos Streetwear: Tailored Super Eagles Snapback Cap on top of head
    const snapback = makeBoneGroup();
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      greenMat
    );
    capCrown.position.set(0, 0.21, 0.01);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.014, 0.10), whiteMat);
    capBrim.position.set(0, 0.21, 0.09);
    snapback.add(capCrown, capBrim);
    accMounts.snapback = [{ parent: headParent, node: snapback }];

    // 2. Royal Ankara Agbada: Tilted Gold Fila Cap + Flowing Indigo-Gold Back Mantle
    const fila = makeBoneGroup();
    const filaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.096, 0.10, 12), goldMat);
    filaCap.position.set(0, 0.25, 0);
    filaCap.rotation.z = 0.14;
    fila.add(filaCap);

    const agbadaCape = makeBoneGroup();
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.18), goldMat);
    collar.position.set(0, 0.17, -0.03);
    const backDrapes = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.035), blueMat);
    backDrapes.position.set(0, -0.12, -0.13);
    agbadaCape.add(collar, backDrapes);
    accMounts.agbada = [
      { parent: headParent, node: fila },
      { parent: torsoParent, node: agbadaCape }
    ];

    // 3. Super Eagle Flight Suit: Sleek Aero Visor + Golden Wing Fins on Back
    const helmet = makeBoneGroup();
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.08), glassMat);
    visor.position.set(0, 0.16, 0.08);
    const crestBand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.10), goldMat);
    crestBand.position.set(0, 0.195, 0.07);
    helmet.add(visor, crestBand);

    const flightWings = makeBoneGroup();
    const jetCore = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.26, 0.09), crimsonMat);
    jetCore.position.set(0, 0.04, -0.13);
    const wingSpan = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.03), goldMat);
    wingSpan.position.set(0, 0.08, -0.15);
    flightWings.add(jetCore, wingSpan);
    accMounts.helmet = [
      { parent: headParent, node: helmet },
      { parent: torsoParent, node: flightWings }
    ];

    // 4. Harmattan Gold Royalty: Golden Royal Crown Circlet + Flowing Terracotta Back Cape
    const crownGroup = makeBoneGroup();
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 8, 16), goldMat);
    crownBand.rotation.x = Math.PI * 0.5;
    crownBand.position.set(0, 0.24, 0);
    const crownJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), terraMat);
    crownJewel.position.set(0, 0.27, 0.09);
    crownGroup.add(crownBand, crownJewel);

    const royalMantle = makeBoneGroup();
    const goldCollar = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 0.16), goldMat);
    goldCollar.position.set(0, 0.17, -0.03);
    const royalCape = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.60, 0.035), terraMat);
    royalCape.position.set(0, -0.14, -0.13);
    royalMantle.add(goldCollar, royalCape);
    accMounts.crown = [
      { parent: headParent, node: crownGroup },
      { parent: torsoParent, node: royalMantle }
    ];
    return accMounts;
  }

  function applyOutfitByIndex(index, notify = false) {
    activeIndex = ((index % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    const outfit = OUTFITS[activeIndex];
    const activateCostume = notify || activeIndex > 0;

    if (rig && rig.outfitMeshes && Object.keys(rig.outfitMeshes).length > 0) {
      // Toggle real sculpted skinned Nigerian garment meshes & mount only active mesh (§4d)!
      for (const [gKey, gMesh] of Object.entries(rig.outfitMeshes)) {
        const active = gKey === outfit.garmentKey;
        gMesh.visible = active;
        const host = gMesh.userData?.outfitParent;
        if (host) {
          if (active && gMesh.parent !== host) host.add(gMesh);
          else if (!active && gMesh.parent === host) host.remove(gMesh);
        }
      }
    }
    if (rig && rig.appearanceUniforms) {
      rig.appearanceUniforms.topTint.value.setHex(outfit.topHex);
      rig.appearanceUniforms.trouserTint.value.setHex(outfit.trouserHex);
    }

    if (activateCostume) {
      upgradeClothingMaskOnce(rig);
      const mounts = ensureAccessoriesBuilt();
      for (const [key, list] of Object.entries(mounts)) {
        const show = key === outfit.accessory;
        for (const item of list) {
          if (show) item.parent.add(item.node);
          else item.parent.remove(item.node);
        }
      }
      if (aerial && aerial.setCapeColors) {
        aerial.setCapeColors(outfit.capeMain, outfit.capeTrim);
      }
    }

    if (notify && onSelect) onSelect(outfit);
    return outfit;
  }

  let gender = 'female'; // 'female' | 'male'

  function setGender(next = 'female') {
    gender = next === 'male' ? 'male' : 'female';
    if (rig && rig.model) {
      // Broaden shoulders & height subtly for Male silhouette vs slender Female silhouette
      if (gender === 'male') {
        rig.model.scale.set(1.12, 1.05, 1.08);
        if (activeIndex === 0) applyOutfitByIndex(1, false); // Crisp Lagos Streetwear + Snapback
      } else {
        rig.model.scale.set(1.0, 1.0, 1.0);
      }
    }
    return gender;
  }

  function setOutfitById(id, notify = false) {
    const norm = String(id || '').toLowerCase();
    const idx = OUTFITS.findIndex((o) => o.id === norm || (o.aliases && o.aliases.includes(norm)));
    return applyOutfitByIndex(idx >= 0 ? idx : 0, notify);
  }

  function cycleOutfit() {
    return applyOutfitByIndex(activeIndex + 1, true);
  }

  return {
    outfits: OUTFITS,
    get current() { return OUTFITS[activeIndex]; },
    get gender() { return gender; },
    setGender,
    setOutfitById,
    cycleOutfit
  };
}
