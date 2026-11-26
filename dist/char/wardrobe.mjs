// Wardrobe: fitted clothes, caps, sneakers, gear, wingsuit and booster colors.
// The old skinned Outfit_* shells are not used. They trailed the body as folded cloth.

import {
  CLOTHES, HEADS, KICKS, GEAR, WING_COLORS, BOOST_COLORS,
  resolveClothId, createWearRig
} from './wardrobe-wear.mjs';

export const OUTFITS = CLOTHES;

const EMPTY = Object.freeze({
  cloth: 'explorer',
  head: 'none',
  feet: 'none',
  gear: 'none',
  wing: 'eagle',
  boost: 'eagle'
});

export function createWardrobe({ rig, aerial, onSelect }) {
  const wear = createWearRig(rig);
  const loadout = { ...EMPTY };
  let gender = 'female';
  let clothIndex = 0;

  function colorById(list, id) {
    return list.find((item) => item.id === id) || list[0];
  }

  function pushColors() {
    const wing = colorById(WING_COLORS, loadout.wing);
    const boost = colorById(BOOST_COLORS, loadout.boost);
    aerial?.setWingsuitColors?.(wing.main, wing.trim);
    aerial?.setBoosterColors?.(boost.main, boost.trim);
  }

  function apply(notify = false, persist = false) {
    const cloth = colorById(CLOTHES, loadout.cloth);
    clothIndex = Math.max(0, CLOTHES.findIndex((item) => item.id === cloth.id));
    if (rig?.appearanceUniforms) {
      rig.appearanceUniforms.topTint.value.setHex(cloth.topHex);
      rig.appearanceUniforms.trouserTint.value.setHex(cloth.trouserHex);
    }
    wear.apply(loadout);
    pushColors();
    if (persist && onSelect) onSelect(cloth, { ...loadout }, notify);
    return cloth;
  }

  function setOutfitById(id, notify = false) {
    const cloth = colorById(CLOTHES, resolveClothId(id));
    loadout.cloth = cloth.id;
    if (cloth.head) loadout.head = cloth.head;
    if (cloth.feet) loadout.feet = cloth.feet;
    if (cloth.gear) loadout.gear = cloth.gear;
    if (cloth.wing) loadout.wing = cloth.wing;
    if (cloth.boost) loadout.boost = cloth.boost;
    return apply(notify, true);
  }

  function setPiece(slot, id, notify = true) {
    if (slot === 'cloth') return setOutfitById(id, notify);
    if (slot === 'head' && HEADS.some((item) => item.id === id)) loadout.head = id;
    else if (slot === 'feet' && KICKS.some((item) => item.id === id)) loadout.feet = id;
    else if (slot === 'gear' && GEAR.some((item) => item.id === id)) loadout.gear = id;
    else if (slot === 'wing' && WING_COLORS.some((item) => item.id === id)) loadout.wing = id;
    else if (slot === 'boost' && BOOST_COLORS.some((item) => item.id === id)) loadout.boost = id;
    return apply(notify, true);
  }

  function setLoadout(next, notify = false) {
    if (!next || typeof next !== 'object') return apply(notify);
    if (next.cloth) loadout.cloth = resolveClothId(next.cloth);
    if (next.head && HEADS.some((item) => item.id === next.head)) loadout.head = next.head;
    if (next.feet && KICKS.some((item) => item.id === next.feet)) loadout.feet = next.feet;
    if (next.gear && GEAR.some((item) => item.id === next.gear)) loadout.gear = next.gear;
    if (next.wing && WING_COLORS.some((item) => item.id === next.wing)) loadout.wing = next.wing;
    if (next.boost && BOOST_COLORS.some((item) => item.id === next.boost)) loadout.boost = next.boost;
    return apply(notify, false);
  }

  function cycleOutfit() {
    const next = CLOTHES[(clothIndex + 1) % CLOTHES.length];
    return setOutfitById(next.id, true);
  }

  function setGender(next = 'female') {
    gender = next === 'male' ? 'male' : 'female';
    if (rig?.model) {
      if (gender === 'male') rig.model.scale.set(1.12, 1.05, 1.08);
      else rig.model.scale.set(1, 1, 1);
    }
    return gender;
  }

  apply(false, false);

  return {
    outfits: CLOTHES,
    catalog: { clothes: CLOTHES, heads: HEADS, kicks: KICKS, gear: GEAR, wings: WING_COLORS, boosts: BOOST_COLORS },
    get current() { return CLOTHES[clothIndex]; },
    get loadout() { return { ...loadout }; },
    get gender() { return gender; },
    setGender,
    setOutfitById,
    setPiece,
    setLoadout,
    cycleOutfit
  };
}
