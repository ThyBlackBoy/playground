// Fitted wardrobe pieces parented to the Mixamo bones.
// Bone locals are centimetres, so each mount is scaled by 100 and authored in metres.

import * as THREE from 'three';

export const CLOTHES = Object.freeze([
  { id: 'explorer', name: 'Own Clothes', desc: 'Nothing extra hanging off her', shape: 'none', topHex: 0xe8b93a, trouserHex: 0x3d4f60, wing: 'eagle', boost: 'eagle' },
  { id: 'streetwear', name: 'Emerald Dashiki', desc: 'Fitted West African tunic', shape: 'tunic', color: 0x10a35a, accent: 0xf2b705, topHex: 0x10a35a, trouserHex: 0x293848, head: 'snapback', wing: 'eagle', boost: 'eagle' },
  { id: 'agbada', name: 'Royal Indigo Agbada', desc: 'Wide robe that stays on the body', shape: 'robe', color: 0x1e3f8f, accent: 0xf5c542, topHex: 0x1e3f8f, trouserHex: 0xf2b705, head: 'fila', wing: 'indigo', boost: 'indigo' },
  { id: 'super-eagle', name: 'Royal Aso-Oke', desc: 'Wine wrapper and gold stripes', shape: 'wrapper', color: 0x941a38, accent: 0xf2b705, topHex: 0x941a38, trouserHex: 0x1c242b, head: 'visor', wing: 'aso', boost: 'aso' },
  { id: 'harmattan', name: 'Ankara Peplum', desc: 'Wax-print top and flared skirt', shape: 'peplum', color: 0xd95929, accent: 0x84248f, topHex: 0xd95929, trouserHex: 0x84248f, head: 'gele-ankara', wing: 'ankara', boost: 'ankara' },
  { id: 'senator', name: 'Senator Suit', desc: 'Black suit and white shirt', shape: 'suit', color: 0x1c242b, accent: 0xf4f7f5, topHex: 0x1c242b, trouserHex: 0x1c242b, head: 'cap-red', wing: 'lagos', boost: 'lagos' },
  { id: 'eagles', name: 'Super Eagles Kit', desc: 'Green match jersey and shorts', shape: 'kit', color: 0x0e7c47, accent: 0xf2b705, topHex: 0x0e7c47, trouserHex: 0xf2b705, head: 'snapback', feet: 'hightop', wing: 'eagle', boost: 'eagle' },
  { id: 'iro', name: 'Iro and Buba', desc: 'Wrapper skirt and short blouse', shape: 'wrapper', color: 0xb84a27, accent: 0xf4b942, topHex: 0xb84a27, trouserHex: 0xf4b942, head: 'gele', wing: 'gold', boost: 'gold' },
  { id: 'kaftan', name: 'White Kaftan', desc: 'Long white robe with gold hem', shape: 'robe', color: 0xf4f7f5, accent: 0xc9a227, topHex: 0xf4f7f5, trouserHex: 0xc9a227, head: 'fila-navy', wing: 'white', boost: 'white' },
  { id: 'adire', name: 'Indigo Adire', desc: 'Dyed indigo tunic', shape: 'tunic', color: 0x243e73, accent: 0xe8eef8, topHex: 0x243e73, trouserHex: 0x1c242b, head: 'fila-navy', wing: 'indigo', boost: 'indigo' },
  { id: 'isiagu', name: 'Isiagu Shirt', desc: 'Black lion-print shirt and gold', shape: 'tunic', color: 0x141414, accent: 0xf2b705, topHex: 0x141414, trouserHex: 0xf2b705, head: 'coral', wing: 'gold', boost: 'gold' },
  { id: 'raincoat', name: 'Yellow Nylon Raincoat', desc: 'Rainy-season raincoat with hood', shape: 'raincoat', color: 0xf2b705, accent: 0x1a2632, topHex: 0xf2b705, trouserHex: 0x1a2632, head: 'rainhood', feet: 'rainboots', wing: 'eagle', boost: 'eagle' },
  { id: 'jacket', name: 'Lagos Utility Jacket', desc: 'Short street jacket, no trailing cloth', shape: 'jacket', color: 0xe8b93a, accent: 0x3d4f60, topHex: 0xe8b93a, trouserHex: 0x3d4f60, head: 'cap-white', gear: 'pack', wing: 'eagle', boost: 'eagle' }
]);

export const HEADS = Object.freeze([
  { id: 'none', name: 'Bare Head', desc: 'No cap' },
  { id: 'snapback', name: 'Eagles Snapback', desc: 'Green cap, white brim', shape: 'cap', color: 0x0e7c47, accent: 0xf4f7f5 },
  { id: 'fila', name: 'Gold Fila', desc: 'Soft traditional cap', shape: 'fila', color: 0xf5c542, accent: 0xf5c542 },
  { id: 'fila-navy', name: 'Navy Fila', desc: 'Indigo fila', shape: 'fila', color: 0x1e3f8f, accent: 0xf5c542 },
  { id: 'gele', name: 'Gold Gele', desc: 'Tied headwrap', shape: 'gele', color: 0xf5c542, accent: 0x941a38 },
  { id: 'gele-ankara', name: 'Ankara Gele', desc: 'Wax-print headwrap', shape: 'gele', color: 0xd95929, accent: 0xf2b705 },
  { id: 'crown', name: 'Royal Crown', desc: 'Gold circlet', shape: 'crown', color: 0xf5c542, accent: 0xd95929 },
  { id: 'visor', name: 'Aero Visor', desc: 'Flight visor', shape: 'visor', color: 0x1a2632, accent: 0xf5c542 },
  { id: 'coral', name: 'Coral Beads', desc: 'Beaded headband', shape: 'beads', color: 0xc92a3e, accent: 0xf5c542 },
  { id: 'cap-white', name: 'White Cap', desc: 'Plain white cap', shape: 'cap', color: 0xf4f7f5, accent: 0x111111 },
  { id: 'cap-red', name: 'Red Cap', desc: 'Igbo red cap', shape: 'cap', color: 0xc92a3e, accent: 0xf4f7f5 },
  { id: 'rainhood', name: 'Rain Hood', desc: 'Yellow rain hood', shape: 'hood', color: 0xf2b705, accent: 0x1a2632 }
]);

export const KICKS = Object.freeze([
  { id: 'none', name: 'Painted Kicks', desc: 'The shoes on her texture' },
  { id: 'street', name: 'White Sneakers', desc: 'Clean street pair', shape: 'sneaker', color: 0xf4f7f5, accent: 0x111111 },
  { id: 'hightop', name: 'Green High-Tops', desc: 'Eagles high-tops', shape: 'sneaker', color: 0x0e7c47, accent: 0xf2b705 },
  { id: 'gold', name: 'Gold Runners', desc: 'Gold and black', shape: 'sneaker', color: 0xf5c542, accent: 0x1c242b },
  { id: 'slides', name: 'Lagos Slides', desc: 'Flat slides', shape: 'slide', color: 0x111111, accent: 0xf2b705 },
  { id: 'sandals', name: 'Leather Sandals', desc: 'Open traditional sandals', shape: 'sandal', color: 0x8a5a32, accent: 0xc9a27a },
  { id: 'boots', name: 'Ankara Boots', desc: 'Ankle boots', shape: 'boot', color: 0xd95929, accent: 0x1c242b },
  { id: 'flight', name: 'Flight Boots', desc: 'Boots for the suit', shape: 'boot', color: 0x1a2632, accent: 0xf5c542 },
  { id: 'rainboots', name: 'Rain Boots', desc: 'Black rain boots', shape: 'boot', color: 0x1a2632, accent: 0xf2b705 }
]);

export const GEAR = Object.freeze([
  { id: 'none', name: 'No Equipment', desc: 'Hands free' },
  { id: 'pack', name: 'Explorer Pack', desc: 'Small pack on the back', shape: 'pack', color: 0x0e7c47, accent: 0xf5c542 },
  { id: 'beads', name: 'Coral Necklace', desc: 'Neck beads', shape: 'necklace', color: 0xc92a3e, accent: 0xf5c542 },
  { id: 'radio', name: 'Street Radio', desc: 'Hip radio', shape: 'radio', color: 0x1c242b, accent: 0xf2b705 },
  { id: 'booster', name: 'Booster Pack', desc: 'Compact jet pack, no cape', shape: 'booster', color: 0xc92a3e, accent: 0xf5c542 },
  { id: 'wings', name: 'Wing Fins', desc: 'Short fins on the back', shape: 'fins', color: 0xf5c542, accent: 0x1e3f8f },
  { id: 'drum', name: 'Talking Drum', desc: 'Drum on a strap', shape: 'drum', color: 0x8a5a32, accent: 0xf4f7f5 }
]);

export const WING_COLORS = Object.freeze([
  { id: 'eagle', name: 'Super Eagle Green', main: 0x0e7c47, trim: 0xf2b705 },
  { id: 'indigo', name: 'Indigo Night', main: 0x1e3f8f, trim: 0xf5c542 },
  { id: 'ankara', name: 'Ankara Fire', main: 0xd95929, trim: 0xf4b942 },
  { id: 'aso', name: 'Aso-Oke Wine', main: 0x941a38, trim: 0xf2b705 },
  { id: 'gold', name: 'Royal Gold', main: 0xc9a227, trim: 0xf4f7f5 },
  { id: 'harmattan', name: 'Harmattan Dust', main: 0xb08968, trim: 0x6b3c26 },
  { id: 'lagos', name: 'Lagos Night', main: 0x111827, trim: 0x22d3ee },
  { id: 'white', name: 'White Eagle', main: 0xf4f7f5, trim: 0x0e7c47 }
]);

export const BOOST_COLORS = Object.freeze([
  { id: 'eagle', name: 'Green Boost', main: 0x0e7c47, trim: 0xf2b705 },
  { id: 'indigo', name: 'Indigo Boost', main: 0x1e3f8f, trim: 0xf5c542 },
  { id: 'ankara', name: 'Fire Boost', main: 0xd95929, trim: 0xf4b942 },
  { id: 'aso', name: 'Wine Boost', main: 0x941a38, trim: 0xf2b705 },
  { id: 'gold', name: 'Gold Boost', main: 0xc9a227, trim: 0xf8f4e8 },
  { id: 'lagos', name: 'Night Boost', main: 0x111827, trim: 0x22d3ee },
  { id: 'white', name: 'White Boost', main: 0xf4f7f5, trim: 0x0e7c47 },
  { id: 'coral', name: 'Coral Boost', main: 0xc92a3e, trim: 0xf5c542 }
]);

const ALIAS = {
  casual: 'explorer',
  dashiki: 'streetwear',
  'aso-oke': 'super-eagle',
  aso_oke: 'super-eagle',
  ankara: 'harmattan'
};

export function resolveClothId(id) {
  const norm = String(id || '').toLowerCase();
  const mapped = ALIAS[norm] || norm;
  return CLOTHES.some((c) => c.id === mapped) ? mapped : 'explorer';
}

function box(mat, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function paintCloth(g, item, main, accent) {
  if (item.shape === 'jacket') {
    g.add(box(main, 0.32, 0.28, 0.16, 0, 0.02, 0));
    g.add(box(accent, 0.1, 0.22, 0.1, -0.18, 0.0, 0));
    g.add(box(accent, 0.1, 0.22, 0.1, 0.18, 0.0, 0));
  } else if (item.shape === 'tunic') {
    g.add(box(main, 0.34, 0.42, 0.16, 0, -0.08, 0));
    g.add(box(accent, 0.36, 0.045, 0.17, 0, 0.1, 0));
  } else if (item.shape === 'robe') {
    g.add(box(main, 0.4, 0.5, 0.18, 0, -0.46, 0));
    g.add(box(accent, 0.42, 0.04, 0.19, 0, -0.68, 0));
  } else if (item.shape === 'wrapper') {
    g.add(box(main, 0.3, 0.22, 0.14, 0, 0.02, 0));
    g.add(box(accent, 0.38, 0.36, 0.18, 0, -0.28, 0));
  } else if (item.shape === 'peplum') {
    g.add(box(main, 0.3, 0.24, 0.14, 0, 0.02, 0));
    g.add(box(accent, 0.4, 0.16, 0.2, 0, -0.16, 0));
  } else if (item.shape === 'suit') {
    g.add(box(main, 0.34, 0.4, 0.16, 0, -0.04, 0));
    g.add(box(accent, 0.1, 0.22, 0.03, 0, 0.02, 0.08));
  } else if (item.shape === 'kit') {
    g.add(box(main, 0.32, 0.28, 0.14, 0, 0.02, 0));
    g.add(box(accent, 0.3, 0.16, 0.14, 0, -0.2, 0));
  } else if (item.shape === 'raincoat') {
    g.add(box(main, 0.36, 0.44, 0.18, 0, -0.06, 0));
    g.add(box(main, 0.4, 0.1, 0.2, 0, -0.3, 0));
    g.add(box(accent, 0.38, 0.04, 0.19, 0, -0.12, 0));
  }
}

function paintHead(g, item, main, accent) {
  if (item.shape === 'cap') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), main);
    crown.position.set(0, 0.21, 0.01);
    g.add(crown);
    g.add(box(accent, 0.13, 0.014, 0.1, 0, 0.21, 0.09));
  } else if (item.shape === 'fila') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.084, 0.07, 12), main);
    cap.position.set(0, 0.18, 0);
    cap.rotation.z = 0.14;
    g.add(cap);
  } else if (item.shape === 'gele') {
    g.add(box(main, 0.28, 0.07, 0.2, 0, 0.24, 0));
    g.add(box(accent, 0.16, 0.05, 0.12, 0.08, 0.28, 0));
  } else if (item.shape === 'crown') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 8, 16), main);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(0, 0.24, 0);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), accent);
    jewel.position.set(0, 0.28, 0.06);
    g.add(band, jewel);
  } else if (item.shape === 'visor') {
    g.add(box(main, 0.16, 0.055, 0.08, 0, 0.16, 0.08));
    g.add(box(accent, 0.17, 0.025, 0.1, 0, 0.195, 0.07));
  } else if (item.shape === 'hood') {
    g.add(box(main, 0.24, 0.12, 0.22, 0, 0.22, 0));
    g.add(box(main, 0.26, 0.06, 0.1, 0, 0.2, 0.1));
  } else if (item.shape === 'beads') {
    for (let i = 0; i < 7; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), i % 2 ? accent : main);
      bead.position.set((i - 3) * 0.028, 0.2, 0.08);
      g.add(bead);
    }
  }
}

function paintShoe(g, item, main, accent) {
  if (item.shape === 'slide') {
    g.add(box(accent, 0.1, 0.02, 0.24, 0, 0.03, 0.04));
    g.add(box(main, 0.09, 0.012, 0.08, 0, 0.05, 0.02));
  } else if (item.shape === 'sandal') {
    g.add(box(main, 0.1, 0.02, 0.24, 0, 0.03, 0.04));
    g.add(box(accent, 0.02, 0.01, 0.12, 0, 0.045, 0.06));
  } else if (item.shape === 'boot') {
    g.add(box(main, 0.11, 0.16, 0.26, 0, 0.08, 0.04));
    g.add(box(accent, 0.12, 0.03, 0.27, 0, 0.02, 0.04));
  } else {
    g.add(box(main, 0.11, 0.07, 0.26, 0, 0.05, 0.05));
    g.add(box(accent, 0.12, 0.025, 0.27, 0, 0.02, 0.05));
  }
}

function paintGear(g, item, main, accent) {
  if (item.shape === 'pack') {
    g.add(box(main, 0.22, 0.28, 0.1, 0, 0.02, -0.16));
    g.add(box(accent, 0.23, 0.06, 0.11, 0, 0.14, -0.16));
  } else if (item.shape === 'necklace') {
    const neck = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 12), main);
    neck.rotation.x = Math.PI * 0.5;
    neck.position.set(0, 0.12, 0);
    g.add(neck);
  } else if (item.shape === 'radio') {
    g.add(box(main, 0.1, 0.14, 0.05, 0.16, -0.05, 0.08));
    g.add(box(accent, 0.06, 0.03, 0.02, 0.16, 0.0, 0.11));
  } else if (item.shape === 'booster') {
    g.add(box(main, 0.22, 0.28, 0.12, 0, 0.02, -0.16));
    g.add(box(accent, 0.06, 0.12, 0.06, -0.08, -0.08, -0.2));
    g.add(box(accent, 0.06, 0.12, 0.06, 0.08, -0.08, -0.2));
  } else if (item.shape === 'fins') {
    g.add(box(accent, 0.42, 0.08, 0.03, 0, 0.08, -0.16));
    g.add(box(main, 0.16, 0.2, 0.08, 0, 0.02, -0.14));
  } else if (item.shape === 'drum') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 10), main);
    drum.rotation.z = Math.PI * 0.5;
    drum.position.set(0.16, -0.02, 0.06);
    g.add(drum);
    g.add(box(accent, 0.02, 0.16, 0.02, 0.08, 0.08, 0.04));
  }
}

function clearGroup(group) {
  if (!group) return;
  const kids = group.children.slice();
  for (const child of kids) {
    group.remove(child);
    child.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
}

export function createWearRig(rig) {
  const scale = rig?.bones?.head ? 100 : 1;
  const mats = {
    cloth: new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    clothAccent: new THREE.MeshToonMaterial({ color: 0x111111, side: THREE.DoubleSide }),
    head: new THREE.MeshToonMaterial({ color: 0xf5c542 }),
    headAccent: new THREE.MeshToonMaterial({ color: 0x111111 }),
    shoe: new THREE.MeshToonMaterial({ color: 0xf4f7f5 }),
    shoeAccent: new THREE.MeshToonMaterial({ color: 0x111111 }),
    gear: new THREE.MeshToonMaterial({ color: 0x0e7c47 }),
    gearAccent: new THREE.MeshToonMaterial({ color: 0xf5c542 })
  };
  const mounts = {};

  function host(slot) {
    const bones = rig?.bones || {};
    if (slot === 'head') return bones.head || rig.model;
    if (slot === 'feetL') return bones.leftFoot || rig.model;
    if (slot === 'feetR') return bones.rightFoot || rig.model;
    return bones.spine2 || bones.spine || rig.model;
  }

  function ensure(slot) {
    if (mounts[slot]) return mounts[slot];
    const group = new THREE.Group();
    group.name = `Wardrobe_${slot}`;
    group.scale.setScalar(scale);
    host(slot).add(group);
    mounts[slot] = group;
    return group;
  }

  function apply(loadout) {
    const cloth = CLOTHES.find((c) => c.id === loadout.cloth) || CLOTHES[0];
    const head = HEADS.find((c) => c.id === loadout.head) || HEADS[0];
    const feet = KICKS.find((c) => c.id === loadout.feet) || KICKS[0];
    const gear = GEAR.find((c) => c.id === loadout.gear) || GEAR[0];

    const clothGroup = ensure('cloth');
    clearGroup(clothGroup);
    if (cloth.shape && cloth.shape !== 'none') {
      mats.cloth.color.setHex(cloth.color || 0xffffff);
      mats.clothAccent.color.setHex(cloth.accent || 0x111111);
      paintCloth(clothGroup, cloth, mats.cloth, mats.clothAccent);
    }

    const headGroup = ensure('head');
    clearGroup(headGroup);
    if (head.shape) {
      mats.head.color.setHex(head.color || 0xf5c542);
      mats.headAccent.color.setHex(head.accent || 0x111111);
      paintHead(headGroup, head, mats.head, mats.headAccent);
    }

    for (const slot of ['feetL', 'feetR']) {
      const shoeGroup = ensure(slot);
      clearGroup(shoeGroup);
      if (feet.shape) {
        mats.shoe.color.setHex(feet.color || 0xf4f7f5);
        mats.shoeAccent.color.setHex(feet.accent || 0x111111);
        paintShoe(shoeGroup, feet, mats.shoe, mats.shoeAccent);
      }
    }

    const gearGroup = ensure('gear');
    clearGroup(gearGroup);
    if (gear.shape) {
      mats.gear.color.setHex(gear.color || 0x0e7c47);
      mats.gearAccent.color.setHex(gear.accent || 0xf5c542);
      paintGear(gearGroup, gear, mats.gear, mats.gearAccent);
    }
  }

  return { apply };
}
