// State-by-State Architectural & Biome Fine-Tuning for All 36 Nigerian States + FCT Abuja.
//
// Gives every geopolitical zone and major Nigerian city its authentic real-world look:
// - Lagos (handled with granular district styles in lagos-districts.mjs)
// - FCT Abuja: planned federal capital, bright limestone/travertine plazas & glass ministries
// - South-West (Oyo/Ibadan, Ogun/Abeokuta, Osun, Ondo, Ekiti): iconic rusty-red roof seas & warm cream walls
// - South-South (Rivers/PH, Cross River/Calabar, Akwa Ibom/Uyo, Delta, Bayelsa, Edo): lush rainforest & GRA duplexes
// - South-East (Enugu, Anambra, Imo, Abia, Ebonyi): modern white/cream commercial blocks & deep blue/crimson roofs
// - North-West & North-East (Kano, Kaduna, Sokoto, Katsina, Borno, Bauchi, Yobe, etc.): Sudano-Sahelian ochre & sandstone
// - North-Central / Middle Belt (Plateau/Jos, Niger, Kwara, Kogi, Benue, Nasarawa): highland stone & guinea savanna

import { NIGERIA_STATES } from './geo.mjs';
import { PALETTE } from '../core/renderer.mjs';

const REGIONAL_PROFILES = Object.freeze({
  'fct-abuja': {
    region: 'fct-abuja',
    walls: [0xf4f1ea, 0xe8e2d6, 0xdfe4e8, 0xede6d8, 0xd8d2c5],
    roofs: [0x2f5f7f, 0x456b5e, 0x7b838a, 0xc79238],
    glassMinHeight: 15.0,
    minFloors: 2,
    maxFloors: 8,
    palms: false
  },
  'south-west': {
    walls: [0xefe8da, 0xe2d3b8, 0xd8c3a5, 0xf2ede4, 0xcfb997],
    roofs: [0x9e472b, 0x8d3d24, 0xb05434, 0x7a4836, PALETTE.roofZinc],
    glassMinHeight: 20.0,
    minFloors: 1,
    maxFloors: 5,
    palms: false
  },
  'south-south': {
    walls: [0xf3f1eb, 0xe6e3d8, 0xdce4e0, 0xede7d5, 0xd4dfd8],
    roofs: [0x265c4b, 0x30587c, 0x9c4632, 0x4c5a63],
    glassMinHeight: 16.0,
    minFloors: 2,
    maxFloors: 6,
    palms: true
  },
  'south-east': {
    walls: [0xf5f4ef, 0xeae5d8, 0xe2e8ec, 0xf0e4cf, 0xd9dee3],
    roofs: [0x294c7a, 0x8c2f39, 0x2f6853, 0x6f7780],
    glassMinHeight: 18.0,
    minFloors: 2,
    maxFloors: 6,
    palms: false
  },
  'north-sahel': {
    region: 'north-sahel',
    walls: [0xe0bc8c, 0xd4a976, 0xc99a64, 0xe6caa0, 0xc2905a],
    roofs: [0xc79a66, 0xb58552, 0x9e754a, 0x8a7d6d],
    glassMinHeight: 22.0,
    minFloors: 1,
    maxFloors: 4,
    palms: false
  },
  'middle-belt': {
    walls: [0xede5d4, 0xdfd1b8, 0xd4c2a3, 0xe5dfd5, 0xc8b596],
    roofs: [0x9c4c30, 0x6f7a82, 0x3b6352, 0x8c5c3a],
    glassMinHeight: 19.0,
    minFloors: 1,
    maxFloors: 5,
    palms: false
  }
});

// Intra-city FCT Abuja district palettes (§7: distinct federal ministries, Maitama/Asokoro villas, Wuse II commercial & Gwarinpa estates)
// Intra-state Ogun districts (§7-style): Abeokuta rust-red roofs, Ota industrial edge, Ijebu-Ode palace dome zone.
export const OGUN_DISTRICTS = Object.freeze([
  {
    id: 'ogun-abeokuta', name: 'Abeokuta · Olumo & Kuto', lat: 7.1557, lng: 3.3451,
    walls: [0xefe8da, 0xe2d3b8, 0xd8c3a5, 0xf2ede4, 0xcfb997],
    roofs: [0x9e472b, 0x8d3d24, 0xb05434, 0x7a4836],
    roofWeights: [0.45, 0.28, 0.17, 0.10],
    wallFinish: { plaster: 0.45, painted: 0.42, bare_block: 0.13 },
    heightRange: [4.5, 22.0, 0.95],
    glassMinHeight: 20.0, minFloors: 1, maxFloors: 5, palms: false
  },
  {
    id: 'ogun-ota', name: 'Ota · Covenant & Sango', lat: 6.6800, lng: 3.1900,
    walls: [0xf0ece2, 0xe2d8c2, 0xdcd5c5, 0xe6decb, 0xd2c8b4],
    roofs: [0x9c4f33, 0x2f5a7a, 0x8f9285, 0x456b5e],
    roofWeights: [0.42, 0.26, 0.18, 0.14],
    wallFinish: { plaster: 0.38, painted: 0.48, bare_block: 0.14 },
    heightRange: [4.8, 26.0, 1.05],
    glassMinHeight: 16.5, minFloors: 1, maxFloors: 6, palms: false
  },
  {
    id: 'ogun-ijebu', name: 'Ijebu-Ode & Sagamu', lat: 6.8350, lng: 3.7800,
    walls: [0xefe4d2, 0xe0d0b4, 0xecdfc6, 0xd8c6a8, 0xf2ede4],
    roofs: [0x944830, 0x8a5a3a, 0xb88635, 0x4c5a63],
    roofWeights: [0.44, 0.26, 0.18, 0.12],
    wallFinish: { plaster: 0.42, painted: 0.46, bare_block: 0.12 },
    heightRange: [4.2, 18.0, 0.85],
    glassMinHeight: 18.0, minFloors: 1, maxFloors: 4, palms: false
  }
]);

export const ABUJA_DISTRICTS = Object.freeze([
  {
    id: 'abuja-cbd', name: 'Central Business District', lat: 9.0579, lng: 7.4951,
    walls: [0xf6f4ee, 0xe6e8ec, 0xdbe2e8, 0xefeae0, 0xd4dce2],
    roofs: [0x2f5f7f, 0x4b5c6b, 0x7b838a, 0xc79238],
    roofWeights: [0.42, 0.30, 0.18, 0.10],
    wallFinish: { plaster: 0.25, painted: 0.70, bare_block: 0.05 },
    heightRange: [11.0, 48.0, 1.25],
    glassMinHeight: 13.0, minFloors: 3, maxFloors: 10, palms: false
  },
  {
    id: 'abuja-maitama', name: 'Maitama Diplomatic Enclave', lat: 9.0882, lng: 7.4934,
    walls: [0xf7f5f0, 0xefe9dd, 0xe7ecea, 0xf2ede4, 0xded9ce],
    roofs: [0x2f5c4e, 0x3b4e63, 0x8c4f35, 0x6b747c],
    roofWeights: [0.35, 0.30, 0.20, 0.15],
    wallFinish: { plaster: 0.35, painted: 0.62, bare_block: 0.03 },
    heightRange: [7.0, 20.0, 0.90],
    glassMinHeight: 16.5, minFloors: 2, maxFloors: 4, palms: false
  },
  {
    id: 'abuja-wuse2', name: 'Wuse II Commercial', lat: 9.0765, lng: 7.4760,
    walls: [0xf3efe6, 0xe4e2da, 0xdce4ea, 0xebe4d4, 0xd6dbe0],
    roofs: [0x2f5f7f, 0x8a4332, 0x456b5e, 0x768088],
    roofWeights: [0.38, 0.24, 0.20, 0.18],
    wallFinish: { plaster: 0.35, painted: 0.55, bare_block: 0.10 },
    heightRange: [8.0, 32.0, 1.15],
    glassMinHeight: 14.5, minFloors: 2, maxFloors: 7, palms: false
  },
  {
    id: 'abuja-asokoro', name: 'Asokoro Hills', lat: 9.0472, lng: 7.5234,
    walls: [0xf5f2ea, 0xebe3d3, 0xe2e6e4, 0xdfd5c3, 0xd8d2c5],
    roofs: [0x8c4430, 0x3f5e53, 0x4f5b66, 0xb88635],
    roofWeights: [0.35, 0.30, 0.20, 0.15],
    wallFinish: { plaster: 0.40, painted: 0.55, bare_block: 0.05 },
    heightRange: [6.8, 19.0, 0.85],
    glassMinHeight: 17.0, minFloors: 2, maxFloors: 4, palms: false
  },
  {
    id: 'abuja-gwarinpa', name: 'Gwarinpa Estate', lat: 9.1099, lng: 7.4042,
    walls: [0xefe9dc, 0xe4dac6, 0xebe6db, 0xd8cdb8, 0xd4d0c5],
    roofs: [0x944830, 0x2f5a7a, 0x3b6352, 0x7b838a],
    roofWeights: [0.42, 0.26, 0.18, 0.14],
    wallFinish: { plaster: 0.48, painted: 0.34, bare_block: 0.18 },
    heightRange: [5.0, 14.5, 0.80],
    glassMinHeight: 18.0, minFloors: 1, maxFloors: 3, palms: false
  }
]);

/** True if (lat, lng) lies inside Ogun State bounds (Abeokuta → Ijebu-Ode → Sagamu → Ota). */
export function isInOgunState(lat, lng) {
  return lat >= 6.55 && lat <= 7.40 && lng >= 2.75 && lng <= 4.10;
}

/** Returns the closest Ogun district if inside Ogun State, otherwise null. */
export function getOgunDistrictAt(lat, lng) {
  if (!isInOgunState(lat, lng)) return null;
  let best = OGUN_DISTRICTS[0];
  let bestD = Infinity;
  for (let i = 0; i < OGUN_DISTRICTS.length; i++) {
    const d = OGUN_DISTRICTS[i];
    const km = Math.hypot((lat - d.lat) * 111.32, (lng - d.lng) * 110.5);
    if (km < bestD) { bestD = km; best = d; }
  }
  return best;
}

/** Returns the fine-tuned architectural profile for any real Nigerian (lat, lng) across all 36 states + FCT. */
export function getRegionalArchitectureAt(lat, lng) {
  // Granular intra-city district matching inside FCT Abuja
  if (lat >= 8.92 && lat <= 9.20 && lng >= 7.30 && lng <= 7.62) {
    let bestD = ABUJA_DISTRICTS[0];
    let bestDist2 = Infinity;
    for (let i = 0; i < ABUJA_DISTRICTS.length; i++) {
      const d = ABUJA_DISTRICTS[i];
      const dist2 = (lat - d.lat) * (lat - d.lat) + (lng - d.lng) * (lng - d.lng);
      if (dist2 < bestDist2) {
        bestDist2 = dist2;
        bestD = d;
      }
    }
    return bestD;
  }

  let nearest = NIGERIA_STATES[0];
  let bestD2 = Infinity;
  for (let i = 0; i < NIGERIA_STATES.length; i++) {
    const s = NIGERIA_STATES[i];
    const d2 = (lat - s.lat) * (lat - s.lat) + (lng - s.lng) * (lng - s.lng);
    if (d2 < bestD2) {
      bestD2 = d2;
      nearest = s;
    }
  }
  if (nearest.iso === 'NG-FC') return REGIONAL_PROFILES['fct-abuja'];
  if (nearest.zone === 'South-West') return REGIONAL_PROFILES['south-west'];
  if (nearest.zone === 'South-South') return REGIONAL_PROFILES['south-south'];
  if (nearest.zone === 'South-East') return REGIONAL_PROFILES['south-east'];
  if (nearest.zone === 'North-West' || nearest.zone === 'North-East') return REGIONAL_PROFILES['north-sahel'];
  return REGIONAL_PROFILES['middle-belt'];
}
