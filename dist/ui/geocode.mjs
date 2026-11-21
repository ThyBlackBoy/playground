// Great Wide Naija — live Nigerian address geocoder for the map search box.
//
// The built-in NIGERIA_PLACES list only knows a few dozen curated landmarks, so typing a
// real street, estate or village found nothing. Two free OSM services answer those:
//
//   photon.komoot.io   tolerates type-ahead (Nominatim's policy forbids it) but throttles
//                      bursts hard — measured: a lone request is instant, four in a row
//                      start returning 503 and then stall past a 7 s ceiling.
//   nominatim          reliable and complete, but its usage policy allows at most ~1 req/s
//                      and no autocomplete, so it is the fallback and is rate-gated here.
//
// Everything is optional and failure-tolerant: the search box must stay useful with no
// network at all, so callers render local hits first and append these when they arrive.
// A total failure throws rather than returning [] — "nothing found" and "couldn't reach the
// geocoder" are different things to a player staring at a dropdown.

const PHOTON_ENDPOINT = 'https://photon.komoot.io/api/';
const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';

// Nigeria only, so a search for "Market Road" lands in Aba instead of Accra.
const NIGERIA_BBOX = '2.6,4.2,14.7,13.9';

// Photon's public instance is rate-limited; the search box debounces before calling, and
// repeat queries are served from this map instead of the network.
const cache = new Map();
const CACHE_LIMIT = 60;

const RETRY_DELAYS = [600, 1500];
const COOLDOWN_MS = 6000;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

let photonCooldownUntil = 0;
let nominatimCooldownUntil = 0;
let lastNominatimAt = 0;

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(id);
      reject(new DOMException('aborted', 'AbortError'));
    }, { once: true });
  });
}

function roundCoord(n) {
  return Math.round(n * 1e4) / 1e4;
}

function labelFor(props) {
  // Name is often empty for streets, so fall back to the most specific thing that exists.
  const primary = props.name || props.street || props.city || props.district || 'Unnamed place';
  const tail = [props.street && props.street !== primary ? props.street : '', props.district && props.district !== primary ? props.district : '', props.city && props.city !== primary ? props.city : '']
    .filter(Boolean)
    .slice(0, 2);
  return { name: primary, tail: tail.join(' · ') };
}

function hintFor(props) {
  const parts = [props.city, props.county, props.state].filter(Boolean);
  // county and city repeat often ("Eti Osa, Lagos"); drop the duplicate.
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  const kind = props.type === 'house' ? 'Building' : props.type === 'street' ? 'Street' : props.type ? props.type[0].toUpperCase() + props.type.slice(1) : 'Place';
  return `${kind} · ${unique.slice(0, 2).join(', ') || 'Nigeria'}`;
}

function hitFrom(name, tail, hint, lat, lng, id) {
  return {
    id,
    kind: 'address',
    name,
    hint,
    // what the drop card reads back to the player
    region: tail ? `${tail} · ${hint}` : hint,
    lat: roundCoord(lat),
    lng: roundCoord(lng)
  };
}

/** One Photon request with two spaced retries, then a cooldown. Throws on failure. */
async function fetchPhoton(url, signal, force) {
  let lastError;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS[attempt - 1], signal);
    // Pressing Enter is the player saying "I know it was busy, try again" — honour that.
    if (!force && Date.now() < photonCooldownUntil) throw new Error('photon-cooling-down');
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) { photonCooldownUntil = 0; return res; }
    lastError = new Error(`photon-http-${res.status}`);
    // 4xx other than rate limiting will never fix themselves.
    if (res.status !== 429 && res.status < 500) break;
  }
  photonCooldownUntil = Date.now() + COOLDOWN_MS;
  throw lastError || new Error('photon-unavailable');
}

async function searchPhoton(q, limit, signal, force) {
  const url = `${PHOTON_ENDPOINT}?q=${encodeURIComponent(q)}&limit=${limit}&bbox=${NIGERIA_BBOX}&lang=en`;
  const res = await fetchPhoton(url, signal, force);
  const data = await res.json();
  const features = Array.isArray(data?.features) ? data.features : [];
  const hits = [];
  for (const f of features) {
    const props = f?.properties || {};
    const coords = f?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    if (props.countrycode && props.countrycode !== 'NG') continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const { name, tail } = labelFor(props);
    hits.push(hitFrom(name, tail, hintFor(props), lat, lng, `addr-${props.osm_type || 'x'}${props.osm_id || `${lat},${lng}`}`));
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Nominatim fallback. Policy-gated to ~1 req/s, and skipped entirely while cooling down. */
async function searchNominatim(q, limit, signal, force) {
  if (!force && Date.now() < nominatimCooldownUntil) throw new Error('nominatim-cooling-down');
  const wait = lastNominatimAt + NOMINATIM_MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait, signal);
  const url = `${NOMINATIM_ENDPOINT}?q=${encodeURIComponent(q)}&format=jsonv2&countrycodes=ng&limit=${limit}&addressdetails=1`;
  lastNominatimAt = Date.now();
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) {
    nominatimCooldownUntil = Date.now() + COOLDOWN_MS;
    throw new Error(`nominatim-http-${res.status}`);
  }
  nominatimCooldownUntil = 0;
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];
  const hits = [];
  for (const row of rows) {
    const lat = Number(row?.lat);
    const lng = Number(row?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const addr = row?.address || {};
    const props = {
      name: row?.name || addr.road || addr.suburb || addr.city || addr.town || addr.village,
      street: addr.road,
      district: addr.suburb || addr.neighbourhood,
      city: addr.city || addr.town || addr.village,
      county: addr.county,
      state: addr.state,
      type: row?.type === 'yes' ? 'house' : row?.type
    };
    const { name, tail } = labelFor(props);
    hits.push(hitFrom(name, tail, hintFor(props), lat, lng, `addr-n${row?.osm_id || `${lat},${lng}`}`));
    if (hits.length >= limit) break;
  }
  return hits;
}

/**
 * Search Nigerian streets, estates, buildings and towns.
 * @param {string} query typed by the player
 * @param {{signal?: AbortSignal, limit?: number, force?: boolean}} [options]
 * @returns {Promise<Array<{id:string,name:string,region:string,lat:number,lng:number,kind:'address'}>>}
 * @throws when no provider could be reached (as opposed to genuinely finding nothing)
 */
export async function searchAddresses(query, options = {}) {
  const q = query.trim();
  if (q.length < 3) return [];
  const limit = options.limit || 6;
  const force = options.force === true;
  const cacheKey = `${q.toLowerCase()}|${limit}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  // A slow geocoder must never leave the dropdown stuck on "Searching". The timer aborts a
  // private controller and flags why, so a timeout reads as a failure and a player abort as
  // silence — the two need different messages.
  const timeout = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; timeout.abort(); }, 7000);
  const onAbort = () => timeout.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  const errors = [];
  try {
    const providers = [searchPhoton, searchNominatim];
    for (const provider of providers) {
      try {
        const hits = await provider(q, limit, timeout.signal, force);
        if (hits.length) {
          if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
          cache.set(cacheKey, hits);
          return hits;
        }
      } catch (err) {
        if (options.signal?.aborted) return [];
        if (timedOut) break;
        errors.push(err);
      }
    }
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }

  // Both providers answered and had nothing — that is a real empty result, and cacheable.
  if (!errors.length && !timedOut) {
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    cache.set(cacheKey, []);
    return [];
  }
  throw new Error('geocode-unavailable', { cause: errors[0] || new Error('geocode-timeout') });
}
