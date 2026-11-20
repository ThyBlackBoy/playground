// Fetches real OpenStreetMap geometry for a Nigerian neighbourhood and converts it
// into compact game data: building footprints with heights, road centrelines with
// widths, water and green areas. Output is metres in a local tangent plane.
//
// usage: node tools/build-city.mjs <outName> <south,west,north,east> [label]
import fs from 'node:fs';
import path from 'node:path';

const [, , outName, bboxArg, label = ''] = process.argv;
if (!outName || !bboxArg) {
  console.error('usage: node build-city.mjs <outName> <s,w,n,e> [label]');
  process.exit(1);
}
const [s, w, n, e] = bboxArg.split(',').map(Number);
const bbox = { s, w, n, e };

const cacheDir = path.resolve('scratch/osm-cache');
fs.mkdirSync(cacheDir, { recursive: true });
const cacheFile = path.join(cacheDir, `${outName}.xml`);

async function fetchOsm() {
  if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 5000) return fs.readFileSync(cacheFile, 'utf8');
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${w},${s},${e},${n}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'NaijaWorldGame/0.2 (city builder)' } });
    if (res.ok) {
      const text = await res.text();
      fs.writeFileSync(cacheFile, text);
      return text;
    }
    console.error(`  osm http ${res.status}, attempt ${attempt}`);
    await new Promise(r => setTimeout(r, 4000 * attempt));
  }
  throw new Error('OSM fetch failed');
}

const xml = await fetchOsm();

// ---- tiny OSM XML reader -------------------------------------------------
const nodes = new Map();
for (const m of xml.matchAll(/<node\b([^>]*?)\/?>/g)) {
  const attrs = m[1];
  const id = /id="(\d+)"/.exec(attrs)?.[1];
  const lat = /lat="([-\d.]+)"/.exec(attrs)?.[1];
  const lon = /lon="([-\d.]+)"/.exec(attrs)?.[1];
  if (id && lat && lon) nodes.set(id, [Number(lat), Number(lon)]);
}

const ways = [];
for (const m of xml.matchAll(/<way\b([^>]*)>([\s\S]*?)<\/way>/g)) {
  const attrs = m[1];
  const body = m[2];
  const id = /id="(\d+)"/.exec(attrs)?.[1];
  const refs = [...body.matchAll(/<nd\b[^>]*ref="(\d+)"/g)].map(x => x[1]);
  const tags = {};
  for (const t of body.matchAll(/<tag\b([^>]*?)\/>/g)) {
    const k = /k="([^"]*)"/.exec(t[1])?.[1];
    const v = /v="([^"]*)"/.exec(t[1])?.[1];
    if (k) tags[k] = v;
  }
  if (refs.length >= 2) ways.push({ id, refs, tags });
}

// ---- project to metres ---------------------------------------------------
const lat0 = (s + n) / 2;
const lon0 = (w + e) / 2;
const mPerDegLat = 111132.92 - 559.82 * Math.cos(2 * lat0 * Math.PI / 180);
const mPerDegLon = 111412.84 * Math.cos(lat0 * Math.PI / 180);

function project(ref) {
  const p = nodes.get(ref);
  if (!p) return null;
  const x = (p[1] - lon0) * mPerDegLon;
  const z = -(p[0] - lat0) * mPerDegLat;
  return [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
}

// ---- categorise ----------------------------------------------------------
const ROAD_WIDTH = {
  motorway: 22, trunk: 18, primary: 15, secondary: 12, tertiary: 10,
  residential: 7.5, unclassified: 6.5, service: 5, living_street: 6,
  footway: 2.5, path: 2, pedestrian: 5, track: 4, motorway_link: 8,
  trunk_link: 8, primary_link: 7, secondary_link: 6, tertiary_link: 6
};

const buildings = [];
const roads = [];
const water = [];
const green = [];
const pitches = [];

function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

const heightFor = (tags) => {
  if (tags.height) {
    const h = parseFloat(tags.height);
    if (isFinite(h) && h > 0) return Math.min(h, 120);
  }
  if (tags['building:levels']) {
    const l = parseFloat(tags['building:levels']);
    if (isFinite(l) && l > 0) return Math.min(l * 3.4 + 1, 120);
  }
  const t = tags.building;
  if (t === 'house' || t === 'residential' || t === 'yes' || t === 'apartments') return 3.6 + Math.random() * 6;
  if (t === 'commercial' || t === 'retail' || t === 'office') return 6 + Math.random() * 10;
  if (t === 'church' || t === 'school' || t === 'hospital' || t === 'civic') return 7 + Math.random() * 5;
  if (t === 'industrial' || t === 'warehouse') return 5 + Math.random() * 4;
  if (t === 'garage' || t === 'garages' || t === 'shed' || t === 'roof' || t === 'hut') return 2.6;
  return 4 + Math.random() * 6;
};

for (const way of ways) {
  const t = way.tags;
  const pts = way.refs.map(project).filter(Boolean);
  if (pts.length < 2) continue;

  if (t.building || t['building:part']) {
    const closed = pts.length >= 4 && (pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]);
    const poly = closed ? pts.slice(0, -1) : pts;
    if (poly.length < 3) continue;
    const area = polygonArea(poly);
    if (area < 12 || area > 60000) continue;
    buildings.push({
      p: poly.flatMap(([x, z]) => [x, z]),
      h: Math.round(heightFor(t) * 10) / 10,
      t: (t.building === 'yes' ? (t['building:use'] || 'building') : t.building || 'building').slice(0, 24),
      n: (t.name || '').slice(0, 40)
    });
    continue;
  }

  if (t.highway) {
    const width = ROAD_WIDTH[t.highway] || 6;
    roads.push({
      p: pts.flatMap(([x, z]) => [x, z]),
      w: width,
      t: t.highway,
      n: (t.name || '').slice(0, 48),
      bridge: t.bridge === 'yes' ? 1 : 0
    });
    continue;
  }

  if (t.natural === 'water' || t.waterway || t.landuse === 'reservoir') {
    if (pts.length >= 3) water.push(pts.flatMap(([x, z]) => [x, z]));
    continue;
  }

  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass' || t.landuse === 'forest' || t.natural === 'wood') {
    if (pts.length >= 3) green.push(pts.flatMap(([x, z]) => [x, z]));
    continue;
  }

  if (t.leisure === 'pitch' || t.leisure === 'sports_centre') {
    if (pts.length >= 3) pitches.push(pts.flatMap(([x, z]) => [x, z]));
  }
}

// biggest buildings first so the renderer can prioritise if it needs to
buildings.sort((a, b) => polygonArea(ptsOf(b, true)) - polygonArea(ptsOf(a, true)));
function ptsOf(b) {
  const out = [];
  for (let i = 0; i < b.p.length; i += 2) out.push([b.p[i], b.p[i + 1]]);
  return out;
}

const out = {
  name: outName,
  label,
  bbox,
  center: [lat0, lon0],
  metres: { lat: mPerDegLat, lon: mPerDegLon },
  counts: { buildings: buildings.length, roads: roads.length, water: water.length, green: green.length, pitches: pitches.length },
  buildings, roads, water, green, pitches
};

const outDir = path.resolve('dist/data/cities');
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `${outName}.json`);
fs.writeFileSync(file, JSON.stringify(out));

const roadNames = [...new Set(roads.map(r => r.n).filter(Boolean))];
console.log(JSON.stringify(out.counts));
console.log('size', (fs.statSync(file).size / 1024).toFixed(0) + 'KB', '->', file);
console.log('named roads:', roadNames.slice(0, 14).join(' | '));
console.log('building types:', [...new Set(buildings.map(b => b.t))].slice(0, 12).join(', '));
