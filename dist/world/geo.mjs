// Real-world GPS projection, Web Mercator tile math, Nigeria biome lookup,
// and curated catalog of real Nigerian landmarks & state capitals.
//
// Zero Three.js dependency — shared cleanly by main thread, MapLibre UI, and Node tests.

export const EARTH_RADIUS_M = 6378137;
export const METERS_PER_DEG_LAT = 111320;

export const NIGERIA_BOUNDS = Object.freeze({
  minLng: 2.65,
  maxLng: 14.70,
  minLat: 4.25,
  maxLat: 13.95,
  centerLng: 8.15,
  centerLat: 9.08
});

// Iconic real-world Nigerian drop zones (true WGS84 lat/lng coordinates)
export const NIGERIA_PLACES = Object.freeze([
  { id: 'zuma-rock', name: 'Zuma Rock', region: 'Suleja, Niger State', lat: 9.1306, lng: 7.2336, dropAlt: 440, kind: 'landmark' },
  { id: 'ikeja-lagos', name: 'Ikeja · Allen & Unity Rd', region: 'Lagos State', lat: 6.6018, lng: 3.3515, dropAlt: 320, kind: 'city' },
  { id: 'lekki-bridge', name: 'Lekki–Ikoyi Link Bridge', region: 'Lagos Lagoon', lat: 6.4478, lng: 3.4492, dropAlt: 340, kind: 'landmark' },
  { id: 'third-mainland', name: 'Third Mainland Bridge', region: 'Lagos Lagoon', lat: 6.5020, lng: 3.4015, dropAlt: 360, kind: 'landmark' },
  { id: 'abuja-mosque', name: 'Abuja National Mosque', region: 'FCT · Central District', lat: 9.0609, lng: 7.4898, dropAlt: 360, kind: 'city' },
  { id: 'aso-rock', name: 'Aso Rock', region: 'FCT · Abuja', lat: 9.0833, lng: 7.5361, dropAlt: 440, kind: 'landmark' },
  { id: 'olumo-rock', name: 'Olumo Rock', region: 'Abeokuta, Ogun State', lat: 7.1558, lng: 3.3450, dropAlt: 360, kind: 'landmark' },
  { id: 'port-harcourt', name: 'Port Harcourt GRA', region: 'Rivers State', lat: 4.8156, lng: 7.0098, dropAlt: 320, kind: 'city' },
  { id: 'kano-city', name: 'Kano · Sabon Gari', region: 'Kano State', lat: 12.0110, lng: 8.5320, dropAlt: 340, kind: 'city' },
  { id: 'ibadan-cocoa', name: 'Ibadan · Cocoa House', region: 'Oyo State', lat: 7.3878, lng: 3.8794, dropAlt: 340, kind: 'city' },
  { id: 'enugu-city', name: 'Enugu · Independence Layout', region: 'Enugu State', lat: 6.4377, lng: 7.5194, dropAlt: 340, kind: 'city' },
  { id: 'obudu-plateau', name: 'Obudu Mountain Resort', region: 'Cross River State', lat: 6.3820, lng: 9.3710, dropAlt: 420, kind: 'landmark' },
  { id: 'jos-plateau', name: 'Jos Plateau', region: 'Plateau State', lat: 9.8965, lng: 8.8583, dropAlt: 380, kind: 'city' },
  { id: 'calabar-marina', name: 'Calabar Marina', region: 'Cross River State', lat: 4.9589, lng: 8.3168, dropAlt: 320, kind: 'city' },
  { id: 'benin-ring', name: 'Benin City · Ring Road', region: 'Edo State', lat: 6.3350, lng: 5.6275, dropAlt: 320, kind: 'city' },
  { id: 'idanre-hills', name: 'Idanre Hills', region: 'Ondo State', lat: 7.0975, lng: 5.1072, dropAlt: 420, kind: 'landmark' },
  { id: 'erin-ijesha', name: 'Erin-Ijesha Waterfall', region: 'Osun State', lat: 7.5686, lng: 4.8897, dropAlt: 360, kind: 'landmark' },
  { id: 'kaduna-centre', name: 'Kaduna Central', region: 'Kaduna State', lat: 10.5105, lng: 7.4165, dropAlt: 340, kind: 'city' }
]);

/** Converts WGS84 (lat, lng) into local tangent-plane meters (+X East, +Z South) around origin. */
export function latLngToLocal(lat, lng, origin) {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const x = (lng - origin.lng) * METERS_PER_DEG_LAT * cosLat;
  const z = -(lat - origin.lat) * METERS_PER_DEG_LAT;
  return { x, z };
}

/** Converts local meters (+X East, +Z South) back into WGS84 (lat, lng). */
export function localToLatLng(x, z, origin) {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const lat = origin.lat - z / METERS_PER_DEG_LAT;
  const lng = origin.lng + x / (METERS_PER_DEG_LAT * Math.max(0.01, cosLat));
  return { lat, lng };
}

/** Slippy-map Web Mercator tile coordinates (tx, ty) for a given (lat, lng, zoom). */
export function latLngToTile(lat, lng, zoom) {
  const n = 1 << zoom;
  const latRad = (lat * Math.PI) / 180;
  const tx = Math.floor(((lng + 180) / 360) * n);
  const ty = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { tx, ty, z: zoom };
}

/** Exact fractional tile coordinates (fx, fy) in [0..n] for bilinear DEM sampling. */
export function latLngToTileFrac(lat, lng, zoom) {
  const n = 1 << zoom;
  const latRad = (lat * Math.PI) / 180;
  const fx = ((lng + 180) / 360) * n;
  const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { fx, fy };
}

/** Returns geographic bounds { north, south, west, east } of a slippy tile (tx, ty, zoom). */
export function tileToBounds(tx, ty, zoom) {
  const n = 1 << zoom;
  const west = (tx / n) * 360 - 180;
  const east = ((tx + 1) / n) * 360 - 180;
  const toLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const north = toLat(ty);
  const south = toLat(ty + 1);
  return { north, south, west, east };
}

/** Haversine distance in meters between two WGS84 points. */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat * 0.5) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng * 0.5) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Regional Nigerian ground/foliage palette by latitude so Kano reads Sahelian & Lagos reads lush coastal. */
export function nigeriaBiomeAt(lat) {
  if (lat < 6.75) {
    return { name: 'Coastal & Lagoon', ground: 0x3b7a44, grassLit: 0x6aa04a, tree: 0x2a693d, earth: 0xb99a63 };
  }
  if (lat < 8.4) {
    return { name: 'Rainforest Belt', ground: 0x2f6b42, grassLit: 0x5c9446, tree: 0x1f5634, earth: 0x9c6e46 };
  }
  if (lat < 10.6) {
    return { name: 'Guinea Savanna', ground: 0x588642, grassLit: 0x86a64c, tree: 0x3d723a, earth: 0xc0764a };
  }
  return { name: 'Northern Sahel', ground: 0x9c8e58, grassLit: 0xb99a63, tree: 0x5d7a3c, earth: 0xc98b55 };
}
