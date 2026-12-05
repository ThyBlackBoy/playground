import { COASTAL_STOPS } from './coastal-stops.mjs';
import { NIGHT_BRIDGE_RUN } from './night-bridge-route.mjs';
import { ABEOKUTA_ROUTE } from './abeokuta-route.mjs';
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
export const IJAGUN_DROP = Object.freeze({ lat: 6.78772, lng: 3.92883 });

export const NIGERIA_PLACES = Object.freeze([
  NIGHT_BRIDGE_RUN,
  { id: 'zuma-rock', name: 'Zuma Rock', region: 'Suleja, Niger State', lat: 9.1306, lng: 7.2336, dropAlt: 440, kind: 'landmark' },
  { id: 'ikeja-lagos', name: 'Ikeja · Allen & Unity Rd', region: 'Lagos State', lat: 6.6018, lng: 3.3515, dropAlt: 320, kind: 'city' },
  { id: 'vi-lagos', name: 'Victoria Island (VI)', region: 'Lagos Island', lat: 6.4281, lng: 3.4219, dropAlt: 340, kind: 'city' },
  { id: 'ikoyi-lagos', name: 'Ikoyi & Banana Island', region: 'Lagos Island', lat: 6.4549, lng: 3.4346, dropAlt: 340, kind: 'city' },
  { id: 'marina-lagos', name: 'Lagos Marina CBD · NECOM', region: 'Lagos Island', lat: 6.4531, lng: 3.3895, dropAlt: 340, kind: 'landmark' },
  { id: 'banana-island', name: 'Banana Island', region: 'Ikoyi, Lagos', lat: 6.4668, lng: 3.4446, dropAlt: 290, kind: 'city', overviewZoom: 15.1 },
  { id: 'lekki-phase-one', name: 'Lekki Phase 1', region: 'Lagos State', lat: 6.4443, lng: 3.4743, dropAlt: 300, kind: 'city', overviewZoom: 15.1 },
  { id: 'lekki-bridge', name: 'Lekki–Ikoyi Link Bridge', region: 'Lagos Lagoon', lat: 6.4478, lng: 3.4492, dropAlt: 340, kind: 'landmark' },
  { id: 'lagos-bridge-run', name: 'Lagos Bridge Run', region: 'Adekunle approach', lat: 6.507193, lng: 3.404237, dropAlt: 740, kind: 'landmark' },
  { id: 'third-mainland', name: 'Third Mainland Bridge', region: 'Lagos Lagoon', lat: 6.507193, lng: 3.404237, dropAlt: 360, kind: 'landmark' },
  { id: 'yaba-lagos', name: 'Yaba · Silicon Lagoon', region: 'Lagos Mainland', lat: 6.5095, lng: 3.3711, dropAlt: 320, kind: 'city' },
  { id: 'surulere-lagos', name: 'Surulere & National Theatre', region: 'Lagos Mainland', lat: 6.4766, lng: 3.3688, dropAlt: 320, kind: 'landmark' },
  { id: 'oshodi-lagos', name: 'Oshodi & Maryland', region: 'Lagos Mainland', lat: 6.5569, lng: 3.3489, dropAlt: 320, kind: 'city' },
  { id: 'festac-lagos', name: 'Festac Town', region: 'Lagos Mainland', lat: 6.4664, lng: 3.2835, dropAlt: 320, kind: 'city' },
  ...COASTAL_STOPS.map(({ id, placeId, name, district, lat, lng }) => ({
    id: placeId || id, name, region: district, lat, lng, dropAlt: 220, kind: 'landmark', overviewZoom: 15.4
  })),
  { id: 'abuja-mosque', name: 'Abuja National Mosque', region: 'FCT · Central District', lat: 9.0609, lng: 7.4898, dropAlt: 360, kind: 'city' },
  { id: 'aso-rock', name: 'Aso Rock', region: 'FCT · Abuja', lat: 9.0833, lng: 7.5361, dropAlt: 440, kind: 'landmark' },
  ABEOKUTA_ROUTE,
  { id: 'olumo-rock', name: 'Olumo Rock', region: 'Abeokuta, Ogun State', lat: 7.1672, lng: 3.3426, dropAlt: 360, kind: 'landmark' },
  { id: 'unilag-akoka', name: 'UNILAG Akoka Campus', region: 'Lagos Mainland · Student Zone', lat: 6.5158, lng: 3.3892, dropAlt: 340, kind: 'landmark' },
  { id: 'tasued-ijebuode', name: 'TASUED Ijagun', region: 'Tai Solarin Federal University of Education ? Ogun', ...IJAGUN_DROP, dropAlt: 240, kind: 'landmark' },
  { id: 'lasu-ojo', name: 'LASU Ojo Campus', region: 'Lagos Mainland · Student Zone', lat: 6.4641, lng: 3.2033, dropAlt: 340, kind: 'landmark' },
  { id: 'covenant-ota', name: 'Covenant University · Ota', region: 'Ota, Ogun State', lat: 6.6718, lng: 3.1580, dropAlt: 340, kind: 'landmark' },
  { id: 'abeokuta-kuto', name: 'Abeokuta · Kuto & Itoku Market', region: 'Ogun State · Gateway', lat: 7.1452, lng: 3.3482, dropAlt: 340, kind: 'city' },
  { id: 'ijebuode-ojude', name: 'Ijebu-Ode · Ojude Oba', region: 'Ogun State · Gateway', lat: 6.8250, lng: 3.9170, dropAlt: 340, kind: 'city' },
  { id: 'sango-ota', name: 'Sango-Ota Industrial Hub', region: 'Ogun State · Gateway', lat: 6.6880, lng: 3.2330, dropAlt: 340, kind: 'city' },
  { id: 'port-harcourt', name: 'Port Harcourt · New GRA', region: 'Rivers State (PH Life)', lat: 4.8195, lng: 6.9964, dropAlt: 320, kind: 'city' },
  { id: 'ph-pleasure-park', name: 'PH Pleasure Park · Rumuola', region: 'Rivers State (PH Life)', lat: 4.8327, lng: 7.0185, dropAlt: 320, kind: 'landmark' },
  { id: 'ph-mile-one', name: 'PH Mile 1 & Garrison', region: 'Rivers State (PH Life)', lat: 4.7985, lng: 7.0038, dropAlt: 320, kind: 'city' },
  { id: 'ph-rumuokoro', name: 'PH Rumuokoro · Bole Hub', region: 'Rivers State (PH Life)', lat: 4.8672, lng: 6.9992, dropAlt: 320, kind: 'city' },
  { id: 'ph-waterside', name: 'PH Old GRA & Bonny Jetty', region: 'Rivers State (PH Life)', lat: 4.7730, lng: 7.0160, dropAlt: 320, kind: 'landmark' },
  { id: 'lagos-shrine', name: 'New Afrika Shrine · Ikeja', region: 'Lagos Life · Mainland', lat: 6.6184, lng: 3.3596, dropAlt: 320, kind: 'landmark' },
  { id: 'lagos-balogun', name: 'Balogun Market · Island', region: 'Lagos Life · Island', lat: 6.4549, lng: 3.3886, dropAlt: 320, kind: 'landmark' },
  { id: 'kano-city', name: 'Kano · Sabon Gari', region: 'Kano State', lat: 12.0110, lng: 8.5320, dropAlt: 340, kind: 'city' },
  { id: 'ibadan-cocoa', name: 'Ibadan · Cocoa House', region: 'Oyo State', lat: 7.38786, lng: 3.87926, dropAlt: 340, kind: 'city' },
  { id: 'enugu-city', name: 'Enugu · Independence Layout', region: 'Enugu State', lat: 6.4377, lng: 7.5194, dropAlt: 340, kind: 'city' },
  { id: 'obudu-plateau', name: 'Obudu Mountain Resort', region: 'Cross River State', lat: 6.3820, lng: 9.3710, dropAlt: 420, kind: 'landmark' },
  { id: 'jos-plateau', name: 'Jos Plateau', region: 'Plateau State', lat: 9.8965, lng: 8.8583, dropAlt: 380, kind: 'city' },
  { id: 'calabar-marina', name: 'Calabar Marina', region: 'Cross River State', lat: 4.9589, lng: 8.3168, dropAlt: 320, kind: 'city' },
  { id: 'benin-ring', name: 'Benin City · Ring Road', region: 'Edo State', lat: 6.3350, lng: 5.6275, dropAlt: 320, kind: 'city' },
  { id: 'idanre-hills', name: 'Idanre Hills', region: 'Ondo State', lat: 7.0975, lng: 5.1072, dropAlt: 420, kind: 'landmark' },
  { id: 'erin-ijesha', name: 'Erin-Ijesha Waterfall', region: 'Osun State', lat: 7.5686, lng: 4.8897, dropAlt: 360, kind: 'landmark' },
  { id: 'kaduna-centre', name: 'Kaduna Central', region: 'Kaduna State', lat: 10.5105, lng: 7.4165, dropAlt: 340, kind: 'city' }
]);

// All 36 Nigerian States + FCT Abuja (37 ADM1 territories matching ng-0..3.json shapeISO / shapeName)
export const NIGERIA_STATES = Object.freeze([
  { id: 'state-abia', iso: 'NG-AB', name: 'Abia', capital: 'Umuahia', zone: 'South-East', lat: 5.5320, lng: 7.4860 },
  { id: 'state-adamawa', iso: 'NG-AD', name: 'Adamawa', capital: 'Yola', zone: 'North-East', lat: 9.2035, lng: 12.4954 },
  { id: 'state-akwa-ibom', iso: 'NG-AK', name: 'Akwa Ibom', capital: 'Uyo', zone: 'South-South', lat: 5.0377, lng: 7.9128 },
  { id: 'state-anambra', iso: 'NG-AN', name: 'Anambra', capital: 'Awka', zone: 'South-East', lat: 6.2105, lng: 7.0723 },
  { id: 'state-bauchi', iso: 'NG-BA', name: 'Bauchi', capital: 'Bauchi', zone: 'North-East', lat: 10.3158, lng: 9.8442 },
  { id: 'state-bayelsa', iso: 'NG-BY', name: 'Bayelsa', capital: 'Yenagoa', zone: 'South-South', lat: 4.9267, lng: 6.2676 },
  { id: 'state-benue', iso: 'NG-BE', name: 'Benue', capital: 'Makurdi', zone: 'North-Central', lat: 7.7322, lng: 8.5391 },
  { id: 'state-borno', iso: 'NG-BO', name: 'Borno', capital: 'Maiduguri', zone: 'North-East', lat: 11.8311, lng: 13.1510 },
  { id: 'state-cross-river', iso: 'NG-CR', name: 'Cross River', capital: 'Calabar', zone: 'South-South', lat: 5.8702, lng: 8.5988 },
  { id: 'state-delta', iso: 'NG-DE', name: 'Delta', capital: 'Asaba', zone: 'South-South', lat: 5.7040, lng: 6.1300 },
  { id: 'state-ebonyi', iso: 'NG-EB', name: 'Ebonyi', capital: 'Abakaliki', zone: 'South-East', lat: 6.2649, lng: 8.0137 },
  { id: 'state-edo', iso: 'NG-ED', name: 'Edo', capital: 'Benin City', zone: 'South-South', lat: 6.33815, lng: 5.62575 },
  { id: 'state-ekiti', iso: 'NG-EK', name: 'Ekiti', capital: 'Ado-Ekiti', zone: 'South-West', lat: 7.6211, lng: 5.2214 },
  { id: 'state-enugu', iso: 'NG-EN', name: 'Enugu', capital: 'Enugu', zone: 'South-East', lat: 6.4584, lng: 7.5464 },
  { id: 'state-fct', iso: 'NG-FC', name: 'FCT Abuja', capital: 'Abuja', zone: 'North-Central', lat: 9.0609, lng: 7.4898 },
  { id: 'state-gombe', iso: 'NG-GO', name: 'Gombe', capital: 'Gombe', zone: 'North-East', lat: 10.2897, lng: 11.1711 },
  { id: 'state-imo', iso: 'NG-IM', name: 'Imo', capital: 'Owerri', zone: 'South-East', lat: 5.4836, lng: 7.0333 },
  { id: 'state-jigawa', iso: 'NG-JI', name: 'Jigawa', capital: 'Dutse', zone: 'North-West', lat: 11.7562, lng: 9.3389 },
  { id: 'state-kaduna', iso: 'NG-KD', name: 'Kaduna', capital: 'Kaduna', zone: 'North-West', lat: 10.5105, lng: 7.4165 },
  { id: 'state-kano', iso: 'NG-KN', name: 'Kano', capital: 'Kano', zone: 'North-West', lat: 12.0022, lng: 8.5920 },
  { id: 'state-katsina', iso: 'NG-KT', name: 'Katsina', capital: 'Katsina', zone: 'North-West', lat: 12.9816, lng: 7.6223 },
  { id: 'state-kebbi', iso: 'NG-KE', name: 'Kebbi', capital: 'Birnin Kebbi', zone: 'North-West', lat: 12.4539, lng: 4.1975 },
  { id: 'state-kogi', iso: 'NG-KO', name: 'Kogi', capital: 'Lokoja', zone: 'North-Central', lat: 7.8023, lng: 6.7333 },
  { id: 'state-kwara', iso: 'NG-KW', name: 'Kwara', capital: 'Ilorin', zone: 'North-Central', lat: 8.4966, lng: 4.5421 },
  { id: 'state-lagos', iso: 'NG-LA', name: 'Lagos', capital: 'Ikeja · Marina CBD', zone: 'South-West', lat: 6.4531, lng: 3.3895 },
  { id: 'state-nasarawa', iso: 'NG-NA', name: 'Nasarawa', capital: 'Lafia', zone: 'North-Central', lat: 8.5060, lng: 8.5227 },
  { id: 'state-niger', iso: 'NG-NI', name: 'Niger', capital: 'Minna', zone: 'North-Central', lat: 9.6139, lng: 6.5569 },
  { id: 'state-ogun', iso: 'NG-OG', name: 'Ogun', capital: 'Abeokuta', zone: 'South-West', lat: 7.1557, lng: 3.3451 },
  { id: 'state-ondo', iso: 'NG-ON', name: 'Ondo', capital: 'Akure', zone: 'South-West', lat: 7.2526, lng: 5.1931 },
  { id: 'state-osun', iso: 'NG-OS', name: 'Osun', capital: 'Osogbo', zone: 'South-West', lat: 7.7827, lng: 4.5418 },
  { id: 'state-oyo', iso: 'NG-OY', name: 'Oyo', capital: 'Ibadan', zone: 'South-West', lat: 7.8500, lng: 3.9333 },
  { id: 'state-plateau', iso: 'NG-PL', name: 'Plateau', capital: 'Jos', zone: 'North-Central', lat: 9.8965, lng: 8.8583 },
  { id: 'state-rivers', iso: 'NG-RI', name: 'Rivers', capital: 'Port Harcourt', zone: 'South-South', lat: 4.8156, lng: 7.0098 },
  { id: 'state-sokoto', iso: 'NG-SO', name: 'Sokoto', capital: 'Sokoto', zone: 'North-West', lat: 13.0059, lng: 5.2476 },
  { id: 'state-taraba', iso: 'NG-TA', name: 'Taraba', capital: 'Jalingo', zone: 'North-East', lat: 8.8937, lng: 11.3596 },
  { id: 'state-yobe', iso: 'NG-YO', name: 'Yobe', capital: 'Damaturu', zone: 'North-East', lat: 11.7470, lng: 11.9608 },
  { id: 'state-zamfara', iso: 'NG-ZA', name: 'Zamfara', capital: 'Gusau', zone: 'North-West', lat: 12.1702, lng: 6.6641 }
]);

/** Converts WGS84 (lat, lng) into local tangent-plane meters (+X East, +Z South) around origin. */
export function latLngToLocal(lat, lng, origin, out = null) {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const x = (lng - origin.lng) * METERS_PER_DEG_LAT * cosLat;
  const z = -(lat - origin.lat) * METERS_PER_DEG_LAT;
  if (out) {
    out.x = x;
    out.z = z;
    return out;
  }
  return { x, z };
}

/**
 * Converts local meters (+X East, +Z South) back into WGS84 (lat, lng).
 * Pass `out` to write into an existing object: the frame loop calls this every tick and
 * must not allocate, so callers reuse one scratch object.
 */
export function localToLatLng(x, z, origin, out = { lat: 0, lng: 0 }) {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  out.lat = origin.lat - z / METERS_PER_DEG_LAT;
  out.lng = origin.lng + x / (METERS_PER_DEG_LAT * Math.max(0.01, cosLat));
  return out;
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
export function latLngToTileFrac(lat, lng, zoom, out = null) {
  const n = 1 << zoom;
  const latRad = (lat * Math.PI) / 180;
  const fx = ((lng + 180) / 360) * n;
  const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  if (!out) return { fx, fy };
  out.fx = fx;
  out.fy = fy;
  return out;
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
