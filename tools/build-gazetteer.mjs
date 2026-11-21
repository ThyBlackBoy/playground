// Builds dist/data/ng-places.json from the GeoNames Nigeria dump.
//
// Why a bundled gazetteer: public geocoders (Photon, Nominatim) rate-limit by IP and
// refuse non-browser clients, so address search cannot depend on them being reachable.
// Nigeria's towns, hills, lakes and airports are stable data, so we ship them and keep
// the network providers as an additive source for real street names.
//
// Usage: node tools/build-gazetteer.mjs <NG.txt> <admin1CodesASCII.txt>
// Both inputs come from https://download.geonames.org/export/dump/ (CC BY 4.0).
// They are raw data caches: do not commit them, only the generated JSON.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [dumpPath, adminPath] = process.argv.slice(2);
if (!dumpPath || !adminPath) {
  console.error('usage: node tools/build-gazetteer.mjs NG.txt admin1CodesASCII.txt');
  process.exit(1);
}

// Nigeria's real extent. Anything outside is a bad coordinate, not a place we can drive to.
const BOUNDS = { minLat: 4.2, maxLat: 13.9, minLng: 2.6, maxLng: 14.7 };

// Which GeoNames feature codes are worth a search result. Streams and "River X" rows
// number in the thousands and would drown the towns, so water is limited to standing
// water and bays. Airports are kept because they are how you leave the map.
const CODES = {
  town: new Set([
    'PPL', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPLA5', 'PPLC', 'PPLF', 'PPLG', 'PPLH',
    'PPLL', 'PPLQ', 'PPLR', 'PPLS', 'PPLW', 'PPLX', 'PPLL'
  ]),
  landmark: new Set([
    'MT', 'MTS', 'HLL', 'HLLS', 'RDGE', 'SPUR', 'PK', 'CLF', 'PLAT', 'VAL', 'VALS',
    'ISL', 'ISLS', 'PT', 'CAPE', 'PAN', 'SLP', 'DPR', 'RDJ', 'RD'
  ]),
  // Standing water and bays only: STM ("River X") rows run to six thousand and are
  // neighbours of places already in the list, so they add noise rather than reach.
  water: new Set(['LK', 'LKS', 'WTRH', 'RSV', 'BAY', 'BYS', 'SPNG', 'CNL', 'CNLS', 'DCK', 'FLLS', 'WLL']),
  park: new Set(['PRK', 'FRST', 'RESF', 'RESN', 'GDN', 'GRSLND', 'AREA']),
  airport: new Set(['AIRP', 'AIRF', 'AIRH', 'AIRB']),
  building: new Set(['HSP', 'SCH', 'UNIV', 'BLDG', 'ADMF', 'FRM', 'AGRC', 'CMP', 'CTR', 'RLG']),
};

function kindFor(featureClass, code) {
  if (CODES.airport.has(code)) return 'airport';
  if (CODES.town.has(code)) return 'town';
  if (CODES.water.has(code)) return 'water';
  if (CODES.park.has(code) || featureClass === 'V') return 'park';
  if (CODES.landmark.has(code)) return 'landmark';
  if (CODES.building.has(code)) return 'building';
  return null;
}

// admin1 code ("09") -> state name ("Delta"), from GeoNames' own mapping file.
const stateNames = new Map();
for (const line of readFileSync(adminPath, 'utf8').split('\n')) {
  if (!line.startsWith('NG.')) continue;
  const [key, name] = line.split('\t');
  stateNames.set(key.slice(3).trim(), name.trim());
}

const states = [];
const stateIndex = new Map();
function indexState(code) {
  const name = stateNames.get(String(code).padStart(2, '0')) || stateNames.get(String(code)) || '';
  if (!name) return -1;
  if (!stateIndex.has(name)) {
    stateIndex.set(name, states.length);
    states.push(name);
  }
  return stateIndex.get(name);
}

const rows = [];
const seen = new Set();

for (const line of readFileSync(dumpPath, 'utf8').split('\n')) {
  if (!line) continue;
  const f = line.split('\t');
  if (f.length < 15) continue;
  const [, name, , , latRaw, lngRaw, featureClass, code, country, , admin1] = f;
  if (country !== 'NG') continue;
  const kind = kindFor(featureClass, code);
  if (!kind) continue;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  if (lat < BOUNDS.minLat || lat > BOUNDS.maxLat || lng < BOUNDS.minLng || lng > BOUNDS.maxLng) continue;
  const population = Number(f[14]) || 0;
  const state = indexState(admin1);
  // Same village appears in several neighbouring cells; two decimals (~1 km) collapses them
  // without merging genuinely different places.
  const key = name.toLowerCase() + '|' + lat.toFixed(2) + '|' + lng.toFixed(2);
  if (seen.has(key)) continue;
  seen.add(key);
  rows.push([name, Number(lat.toFixed(4)), Number(lng.toFixed(4)), state, population, kind]);
}

// Population descending so the biggest place matching a query ranks first without any
// extra sorting at search time.
rows.sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0]));

const outPath = 'dist/data/ng-places.json';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ states, rows }));

const counts = rows.reduce((acc, r) => { acc[r[5]] = (acc[r[5]] || 0) + 1; return acc; }, {});
console.log('wrote ' + outPath + ' — ' + rows.length + ' places, ' + states.length + ' states');
console.log(counts);
