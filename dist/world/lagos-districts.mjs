// Comprehensive Lagos State Districts & Neighborhoods Registry (Island + Mainland).
//
// Maps real WGS84 coordinates across Lagos to their authentic architectural style,
// wall/roof palettes, glass-tower threshold, road style, and palm/tree biome so
// Victoria Island, Ikoyi, Marina CBD, Lekki, Ikeja, Yaba, Surulere, Oshodi, Festac,
// Makoko, Elegushi, Ikorodu, Epe & Badagry each read unmistakably like real Lagos.

export const LAGOS_DISTRICTS = Object.freeze([
  { id: 'lagos-vi', name: 'Victoria Island (VI)', zone: 'Island', lat: 6.4281, lng: 3.4219, radiusKm: 3.0, style: 'glass_cbd', palms: true, dropAlt: 340 },
  { id: 'lagos-ikoyi', name: 'Ikoyi & Banana Island', zone: 'Island', lat: 6.4549, lng: 3.4346, radiusKm: 2.8, style: 'glass_luxury', palms: true, dropAlt: 340 },
  { id: 'lagos-marina', name: 'Lagos Island · Marina CBD', zone: 'Island', lat: 6.4531, lng: 3.3895, radiusKm: 2.5, style: 'marina_cbd', palms: true, dropAlt: 340 },
  { id: 'lagos-lekki', name: 'Lekki Phase 1', zone: 'Island', lat: 6.4478, lng: 3.4723, radiusKm: 3.5, style: 'modern_estate', palms: true, dropAlt: 320 },
  { id: 'lagos-elegushi', name: 'Elegushi & Lekki Coast', zone: 'Island', lat: 6.4250, lng: 3.5150, radiusKm: 4.0, style: 'modern_estate', palms: true, dropAlt: 300 },
  { id: 'lagos-ajah', name: 'Ajah & Sangotedo', zone: 'Island', lat: 6.4698, lng: 3.5852, radiusKm: 5.5, style: 'modern_estate', palms: true, dropAlt: 320 },
  { id: 'lagos-tarkwa', name: 'Tarkwa Bay & Apapa', zone: 'Island', lat: 6.4300, lng: 3.3700, radiusKm: 3.0, style: 'mainland_port', palms: true, dropAlt: 320 },
  { id: 'lagos-3mb', name: 'Third Mainland & Makoko', zone: 'Lagoon', lat: 6.507193, lng: 3.404237, radiusKm: 2.6, style: 'lagoon_bridge', palms: true, dropAlt: 360 },
  { id: 'lagos-yaba', name: 'Yaba · Silicon Lagoon', zone: 'Mainland', lat: 6.5095, lng: 3.3711, radiusKm: 2.4, style: 'mainland_urban', palms: false, dropAlt: 320 },
  { id: 'lagos-surulere', name: 'Surulere & Iganmu', zone: 'Mainland', lat: 6.4972, lng: 3.3566, radiusKm: 2.8, style: 'mainland_urban', palms: false, dropAlt: 320 },
  { id: 'lagos-ikeja', name: 'Ikeja · Allen & Alausa', zone: 'Mainland', lat: 6.6018, lng: 3.3515, radiusKm: 3.8, style: 'ikeja_capital', palms: false, dropAlt: 320 },
  { id: 'lagos-oshodi', name: 'Oshodi & Maryland', zone: 'Mainland', lat: 6.5569, lng: 3.3489, radiusKm: 2.8, style: 'mainland_market', palms: false, dropAlt: 320 },
  { id: 'lagos-ojota', name: 'Ojota & Ketu', zone: 'Mainland', lat: 6.5880, lng: 3.3820, radiusKm: 2.8, style: 'mainland_market', palms: false, dropAlt: 320 },
  { id: 'lagos-festac', name: 'Festac Town & Amuwo', zone: 'Mainland', lat: 6.4664, lng: 3.2835, radiusKm: 3.6, style: 'mainland_urban', palms: false, dropAlt: 320 },
  { id: 'lagos-ikorodu', name: 'Ikorodu', zone: 'Mainland', lat: 6.6194, lng: 3.5105, radiusKm: 6.0, style: 'mainland_market', palms: false, dropAlt: 320 },
  { id: 'lagos-badagry', name: 'Badagry Coast', zone: 'West Lagos', lat: 6.4316, lng: 2.8876, radiusKm: 6.5, style: 'modern_estate', palms: true, dropAlt: 320 },
  { id: 'lagos-akoka', name: 'Akoka · UNILAG', zone: 'Mainland', lat: 6.5158, lng: 3.3892, radiusKm: 2.2, style: 'campus_classic', palms: false, dropAlt: 320 },
  { id: 'lagos-ojo', name: 'Ojo · LASU', zone: 'Mainland', lat: 6.4641, lng: 3.2033, radiusKm: 3.2, style: 'campus_green', palms: false, dropAlt: 320 },
  { id: 'lagos-ikorodu-campus', name: 'Ikorodu · LASPOTECH/Caleb', zone: 'Mainland', lat: 6.6200, lng: 3.5080, radiusKm: 4.0, style: 'campus_green', palms: false, dropAlt: 320 },
  { id: 'lagos-lekki-campus', name: 'Lekki · PAU', zone: 'Island', lat: 6.4766, lng: 3.6090, radiusKm: 2.4, style: 'campus_modern', palms: true, dropAlt: 320 },
  { id: 'lagos-epe', name: 'Epe Lagoon', zone: 'East Lagos', lat: 6.5841, lng: 3.9834, radiusKm: 6.5, style: 'mainland_urban', palms: true, dropAlt: 320 }
]);

// Style-specific architectural palettes derived from Nigeria_Game_References.zip (§7)
// Includes roof colour distribution (roofWeights), wall finish mix (plaster / painted / bare_block),
// and height variance ([minM, maxM, variance]) so adjacent Lagos districts read distinctly.
export const LAGOS_STYLE_PALETTES = Object.freeze({
  glass_cbd: {
    walls: [0xf4f5f7, 0xe4e9ee, 0xd8e0e6, 0xedeae2, 0xcbd6de],
    roofs: [0x3d4b58, 0x566470, 0x8f9285],
    roofWeights: [0.55, 0.30, 0.15],
    wallFinish: { plaster: 0.25, painted: 0.65, bare_block: 0.10 },
    heightRange: [10.0, 68.0, 1.35],
    glassMinHeight: 11.5
  },
  glass_luxury: {
    walls: [0xf6f5f0, 0xebe8df, 0xe2e7ec, 0xf2ede4, 0xd9e1e6],
    roofs: [0x3b4856, 0x2f5a7a, 0x707880],
    roofWeights: [0.45, 0.35, 0.20],
    wallFinish: { plaster: 0.35, painted: 0.60, bare_block: 0.05 },
    heightRange: [9.0, 52.0, 1.20],
    glassMinHeight: 12.5
  },
  marina_cbd: {
    walls: [0xeae4d6, 0xdcd5c5, 0xcfd7dc, 0xe6decb, 0xd2c8b4],
    roofs: [0x4c545c, 0x9c4f33, 0x2f5a7a],
    roofWeights: [0.45, 0.35, 0.20],
    wallFinish: { plaster: 0.45, painted: 0.40, bare_block: 0.15 },
    heightRange: [8.5, 58.0, 1.30],
    glassMinHeight: 13.0
  },
  modern_estate: {
    walls: [0xf5f4f0, 0xebe9e3, 0xe3e5e6, 0xf0ece2, 0xdadce0],
    roofs: [0x37414a, 0x2f5a7a, 0x7f4432],
    roofWeights: [0.50, 0.30, 0.20],
    wallFinish: { plaster: 0.30, painted: 0.62, bare_block: 0.08 },
    heightRange: [6.5, 22.0, 0.90],
    glassMinHeight: 15.0
  },
  campus_classic: {
    walls: [0xefe8da, 0xe2d3b8, 0xf2ede4, 0xd8c3a5, 0xcfb997],
    roofs: [0x8d3d24, 0x9e472b, 0xb05434, 0x2f5a7a],
    roofWeights: [0.42, 0.28, 0.18, 0.12],
    wallFinish: { plaster: 0.40, painted: 0.52, bare_block: 0.08 },
    heightRange: [5.0, 20.0, 0.90],
    glassMinHeight: 16.0
  },
  campus_green: {
    walls: [0xf3f1eb, 0xe6e3d8, 0xede7d5, 0xdce4e0, 0xd4dfd8],
    roofs: [0x265c4b, 0x30587c, 0x9c4632, 0x4c5a63],
    roofWeights: [0.40, 0.28, 0.20, 0.12],
    wallFinish: { plaster: 0.35, painted: 0.55, bare_block: 0.10 },
    heightRange: [4.5, 18.0, 0.85],
    glassMinHeight: 16.5
  },
  campus_modern: {
    walls: [0xf5f4ef, 0xeae5d8, 0xe2e8ec, 0xf0e4cf, 0xd9dee3],
    roofs: [0x2f5a7a, 0x456b5e, 0x8a5a3a, 0x8c2f39],
    roofWeights: [0.40, 0.28, 0.20, 0.12],
    wallFinish: { plaster: 0.30, painted: 0.62, bare_block: 0.08 },
    heightRange: [6.0, 24.0, 1.00],
    glassMinHeight: 14.5
  },
  ikeja_capital: {
    walls: [0xe8dfc8, 0xd8cdb4, 0xf0ece2, 0xcfc4aa, 0xd7dfe2],
    roofs: [0x9c4f33, 0x2f5a7a, 0x8f9285],
    roofWeights: [0.45, 0.30, 0.25],
    wallFinish: { plaster: 0.45, painted: 0.40, bare_block: 0.15 },
    heightRange: [6.0, 28.0, 1.05],
    glassMinHeight: 14.0
  },
  mainland_urban: {
    walls: [0xdfd2b8, 0xd2c3a6, 0xe6decb, 0xcab898, 0xd4d0c5],
    roofs: [0x9c4f33, 0x8f9285, 0x2f5a7a],
    roofWeights: [0.52, 0.33, 0.15],
    wallFinish: { plaster: 0.50, painted: 0.25, bare_block: 0.25 },
    heightRange: [4.8, 18.0, 0.95],
    glassMinHeight: 16.0
  },
  mainland_market: {
    walls: [0xd9c8a6, 0xcbb896, 0xe0d4ba, 0xc4ae8a, 0xd4c7ad],
    roofs: [0x9c4f33, 0x8a5a3a, 0x8f9285],
    roofWeights: [0.55, 0.28, 0.17],
    wallFinish: { plaster: 0.40, painted: 0.20, bare_block: 0.40 },
    heightRange: [4.2, 16.0, 0.85],
    glassMinHeight: 18.0
  },
  lagoon_bridge: {
    walls: [0xd8c8a8, 0xc2b292, 0xc9b08a, 0xdfd4be, 0xb8a484],
    roofs: [0x9c4f33, 0x8f9285, 0x6f4a32],
    roofWeights: [0.50, 0.35, 0.15],
    wallFinish: { plaster: 0.35, painted: 0.15, bare_block: 0.50 },
    heightRange: [3.8, 12.0, 0.75],
    glassMinHeight: 16.0
  },
  mainland_port: {
    walls: [0xdad4c8, 0xc8c2b6, 0xe4dfd4, 0xc4ccd0, 0xd2c7b2],
    roofs: [0x8f9285, 0x2f5a7a, 0x9c4f33],
    roofWeights: [0.50, 0.25, 0.25],
    wallFinish: { plaster: 0.35, painted: 0.25, bare_block: 0.40 },
    heightRange: [5.5, 22.0, 1.10],
    glassMinHeight: 16.0
  }
});

/** True if (lat, lng) lies inside Lagos State bounds. */
export function isInLagosState(lat, lng) {
  return lat >= 6.32 && lat <= 6.72 && lng >= 2.70 && lng <= 4.35;
}

/** Returns the closest Lagos district if inside Lagos State, otherwise null. */
export function getLagosDistrictAt(lat, lng) {
  if (!isInLagosState(lat, lng)) return null;
  let best = LAGOS_DISTRICTS[0];
  let bestD = Infinity;
  for (let i = 0; i < LAGOS_DISTRICTS.length; i++) {
    const d = LAGOS_DISTRICTS[i];
    const km = Math.hypot((lat - d.lat) * 111.32, (lng - d.lng) * 110.5);
    if (km < bestD) {
      bestD = km;
      best = d;
    }
  }
  return best;
}
