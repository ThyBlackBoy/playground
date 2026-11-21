// Offline Nigerian place search.
//
// Why this exists: the live geocoders (Photon, Nominatim, Overpass) are rate-limited by IP
// and refuse requests without a browser User-Agent. When they throttle, address search used
// to go completely dark. Every town, hill, lake and airport in Nigeria is stable data, so we
// ship it (see tools/build-gazetteer.mjs) and answer locally; the network providers stay as
// an additive source for street-level names they alone know.
//
// The file is ~2.4 MB gzipped to ~600 KB, so it is fetched once, lazily, on first map open —
// never as part of boot.

const DATA_URL = new URL('../data/ng-places.json', import.meta.url).href;

let index = null;
let loading = null;

// Some GeoNames names arrive in caps ("LOKOJA"); those read as shouting in a menu.
function tidy(name) {
  if (name.length < 4 || name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/(^|[\s\-'])([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}

// A hit whose match starts a word ("Rock" in "Zuma Rock") beats one buried mid-word.
function matchRank(lowerName, q, at) {
  if (at === 0) return 0;
  const before = lowerName[at - 1];
  if (before === ' ' || before === '-' || before === "'" || before === '.' || before === '(') return 1;
  return 2;
}

export function gazetteerReady() {
  return index !== null;
}

export function ensureGazetteer() {
  if (index) return Promise.resolve(index);
  if (loading) return loading;
  loading = fetch(DATA_URL)
    .then((res) => {
      if (!res.ok) throw new Error('gazetteer ' + res.status);
      return res.json();
    })
    .then((data) => {
      const rows = data.rows.map((r) => ({
        name: tidy(r[0]),
        lower: tidy(r[0]).toLowerCase(),
        lat: r[1],
        lng: r[2],
        state: r[3] >= 0 ? data.states[r[3]] : '',
        pop: r[4],
        kind: r[5],
      }));
      index = rows;
      return index;
    })
    .catch((err) => {
      // Search still works for curated landmarks and any live geocoder; retry next open.
      loading = null;
      console.warn('gazetteer unavailable:', err.message);
      return null;
    });
  return loading;
}

const KIND_LABEL = {
  town: 'Town',
  landmark: 'Landform',
  water: 'Water',
  park: 'Park / Forest',
  airport: 'Airport',
  building: 'Facility',
};

export function gazetteerKindLabel(kind) {
  return KIND_LABEL[kind] || 'Place';
}

// Returns [] until the file has loaded. Call ensureGazetteer() at map open so a query typed
// a second later already has data behind it.
export function searchGazetteer(query, limit = 6, excludeNames = null) {
  if (!index) return [];
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const scored = [];
  const seen = new Set();
  for (const place of index) {
    const at = place.lower.indexOf(q);
    if (at < 0) continue;
    if (excludeNames && excludeNames.has(place.name)) continue;
    // GeoNames lists some settlements twice in the same state; one row is enough.
    const dupKey = place.lower + '|' + place.state;
    if (seen.has(dupKey)) continue;
    seen.add(dupKey);
    scored.push({
      place,
      // Rank, then population, then shorter name: "Kano" before "Akano", and the city
      // before a village of the same name.
      sort: [matchRank(place.lower, q, at), -place.pop, place.name.length],
    });
  }
  scored.sort((a, b) =>
    a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1] || a.sort[2] - b.sort[2]);
  return scored.slice(0, limit).map((s) => {
    const p = s.place;
    return {
      id: 'ng:' + p.lat + ',' + p.lng + ':' + p.name,
      name: p.name,
      region: [gazetteerKindLabel(p.kind), p.state].filter(Boolean).join(' · '),
      state: p.state,
      kind: p.kind,
      lat: p.lat,
      lng: p.lng,
    };
  });
}
