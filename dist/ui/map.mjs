// Great Wide Naija — Full-Nigeria Overview Map & Sky-Drop Picker.
//
// Powered by MapLibre GL JS (vendored locally in dist/assets/map/) + OpenFreeMap Liberty
// vector tiles + real GRID3/geoBoundaries ADM1 state boundaries for all 36 states & FCT,
// wrapped in a clean warm parchment-and-ink UI inspired by Great Big World.
//
// Zoom from all of Nigeria right down to individual streets & 3D buildings anywhere in
// the country, click any spot, and hit "Drop here" to Sky-Drop onto real elevation,
// real roads, real water, and real buildings at that exact GPS coordinate.

import { NIGERIA_BOUNDS, NIGERIA_PLACES, NIGERIA_STATES, haversineMeters, localToLatLng } from '../world/geo.mjs';
import { searchAddresses } from './geocode.mjs';
import { ensureGazetteer, searchGazetteer } from './gazetteer.mjs';

const PLANET_SOURCE_URL = 'https://tiles.openfreemap.org/planet';
const NIGERIA_MAX_BOUNDS = [[-4.0, -1.5], [22.0, 19.5]];
const FIT_PADDING = { top: 96, bottom: 162, left: 48, right: 48 };

// Distinct warm painterly palette across Nigeria's 36 states + FCT so every state boundary reads clearly
const STATE_FILL_MATCH = [
  'match', ['get', 'shapeISO'],
  'NG-LA', '#5ba469', 'NG-OG', '#68ab5e', 'NG-OY', '#76b364', 'NG-OS', '#62a358', 'NG-ON', '#569954', 'NG-EK', '#6fb062',
  'NG-ED', '#5e9e5c', 'NG-DE', '#4c9462', 'NG-BY', '#448b66', 'NG-RI', '#4e9668', 'NG-AK', '#589f6b', 'NG-CR', '#52985d',
  'NG-AB', '#6ca85a', 'NG-AN', '#78b062', 'NG-EB', '#67a258', 'NG-EN', '#72ac5e', 'NG-IM', '#629d56',
  'NG-FC', '#d8a648', 'NG-NI', '#87b25c', 'NG-KO', '#7aa958', 'NG-KW', '#82af5e', 'NG-NA', '#8db662', 'NG-BE', '#78a85a', 'NG-PL', '#94b864',
  'NG-KD', '#9dbe66', 'NG-KN', '#b5c26c', 'NG-KT', '#c2c472', 'NG-KB', '#b8c06a', 'NG-KE', '#b8c06a', 'NG-SO', '#c8c474', 'NG-ZA', '#bcc26e', 'NG-JI', '#c0c470',
  'NG-BA', '#a8be68', 'NG-GO', '#9ebc66', 'NG-AD', '#94b662', 'NG-TA', '#84ae5e', 'NG-YO', '#c6c272', 'NG-BO', '#ccb872',
  '#6ea85c'
];

/** Instant, zero-network initial MapLibre style: renders Nigeria's 36 states + FCT in <20 ms
 *  with zero remote TileJSON blocking; live OpenFreeMap vector layers attach asynchronously right after! */
function buildNigeriaMapStyle(statesData) {
  return {
    version: 8,
    sources: {
      'ng-states': { type: 'geojson', data: statesData },
      'gwn-route': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': '#529ad4' } },
      {
        id: 'ng-state-fill',
        type: 'fill',
        source: 'ng-states',
        paint: {
          'fill-color': STATE_FILL_MATCH,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.95, 11.5, 0.45]
        }
      },
      {
        id: 'ng-state-borders',
        type: 'line',
        source: 'ng-states',
        paint: {
          'line-color': '#1c1f22',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 2.0, 11, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.92, 13, 0.45]
        }
      },
      {
        id: 'ng-state-selected',
        type: 'line',
        source: 'ng-states',
        filter: ['==', ['get', 'shapeISO'], 'NG-NI'],
        paint: {
          'line-color': '#f2b705',
          'line-width': 3.8
        }
      },
      {
        id: 'gwn-route-line',
        type: 'line',
        source: 'gwn-route',
        paint: { 'line-color': '#d96a2b', 'line-width': 3.5, 'line-dasharray': [2.5, 1.8] }
      }
    ]
  };
}

/** Asynchronously layers live OpenFreeMap water, roads & 3D buildings once the 36 states are already drawn. */
async function attachLiveOpenFreeMapLayers(mapInstance) {
  try {
    const res = await fetch(PLANET_SOURCE_URL);
    if (!res.ok) return;
    const tj = await res.json();
    if (!mapInstance || !mapInstance.getStyle() || mapInstance.getSource('openmaptiles')) return;
    mapInstance.addSource('openmaptiles', {
      type: 'vector',
      tiles: tj.tiles,
      minzoom: tj.minzoom || 0,
      maxzoom: tj.maxzoom || 14
    });
    mapInstance.addLayer({
      id: 'om-landcover',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      minzoom: 6,
      paint: { 'fill-color': '#528f4d', 'fill-opacity': 0.45 }
    }, 'ng-state-borders');
    mapInstance.addLayer({
      id: 'om-water',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#4c94cf' }
    }, 'ng-state-borders');
    mapInstance.addLayer({
      id: 'om-waterway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: { 'line-color': '#4c94cf', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 14, 4] }
    }, 'ng-state-borders');
    mapInstance.addLayer({
      id: 'om-roads',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 6,
      paint: {
        'line-color': ['match', ['get', 'class'], 'motorway', '#e8a838', 'trunk', '#e8a838', 'primary', '#f4d068', '#ece4d2'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 12, 2.2, 16, 6]
      }
    }, 'ng-state-borders');
    mapInstance.addLayer({
      id: 'gwn-3d-buildings',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 12.5,
      paint: {
        'fill-extrusion-color': '#dfd4be',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.88
      }
    });
  } catch {
    // Offline fallback: 36 states + FCT polygons remain crisp and interactive
  }
}

export function createWorldMap({
  overlayElement,
  mapContainer,
  fallbackCanvas,
  elevation,
  time,
  onRealSkyDrop,
  onSandboxReturn,
  onNavigate,
  onTimeChange,
  onHarmattanToggle
}) {
  const titleEl = overlayElement.querySelector('#mapPlaceTitle');
  const metaEl = overlayElement.querySelector('#mapPlaceMeta');
  const placesBar = overlayElement.querySelector('#mapPlacesBar');
  const stateSelect = overlayElement.querySelector('#mapStateSelect');
  const weatherBtn = overlayElement.querySelector('#mapWeatherBtn');
  const tiltBtn = overlayElement.querySelector('#mapTiltBtn');

  let open = false;
  let tilted = false;
  let map = null;
  let mapLoaded = false;
  let styleReady = false;
  let statesGeo = null;
  let selected = { ...NIGERIA_PLACES[0], iso: 'NG-NI' };
  let waypoint = null;
  let playerGps = { lat: NIGERIA_PLACES[0].lat, lng: NIGERIA_PLACES[0].lng, yaw: 0 };
  let dropMarker = null;
  let playerMarker = null;
  const stateLabelEls = new Map();
  const landmarkPinEls = [];

  function findNearestState(lat, lng) {
    let best = NIGERIA_STATES[0];
    let bestD = Infinity;
    for (const s of NIGERIA_STATES) {
      const d = (s.lat - lat) ** 2 + (s.lng - lng) ** 2;
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  async function loadNigeriaStates() {
    if (statesGeo) return statesGeo;
    try {
      const chunks = await Promise.all(
        [0, 1, 2, 3].map((i) => fetch(`./assets/map/ng-${i}.json`).then((r) => r.json()))
      );
      statesGeo = {
        type: 'FeatureCollection',
        features: chunks.flatMap((c) => c.features || [])
      };
    } catch {
      statesGeo = { type: 'FeatureCollection', features: [] };
    }
    return statesGeo;
  }

  function updateCardText() {
    if (!titleEl || !metaEl) return;
    const distKm = haversineMeters(playerGps.lat, playerGps.lng, selected.lat, selected.lng) / 1000;
    const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`;
    const hh = Math.floor(time.state.hour);
    const mm = Math.floor((time.state.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    titleEl.textContent = selected.name;
    metaEl.textContent =
      `${selected.region} · ${selected.lat.toFixed(4)}°N, ${selected.lng.toFixed(4)}°E · ` +
      `${distLabel} away · ${clock} · ${time.state.harmattan ? 'Harmattan Haze' : 'Golden Sky'}`;
    if (weatherBtn) {
      weatherBtn.textContent = time.state.harmattan ? 'Weather: Harmattan' : 'Weather: Clear';
    }
  }

  function updateMapMarkers() {
    if (dropMarker) dropMarker.setLngLat([selected.lng, selected.lat]);
    if (playerMarker) playerMarker.setLngLat([playerGps.lng, playerGps.lat]);
    if (map && styleReady && map.getSource('gwn-route')) {
      const features = waypoint ? [{
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [[playerGps.lng, playerGps.lat], [waypoint.lng, waypoint.lat]]
        }
      }] : [];
      map.getSource('gwn-route').setData({ type: 'FeatureCollection', features });
    }
    if (fallbackCanvas && !fallbackCanvas.hidden) drawFallbackAtlas();
  }

  function syncPinVisibility() {
    if (!map) return;
    const showPins = map.getZoom() >= 6.15;
    for (const el of landmarkPinEls) {
      el.style.display = showPins ? '' : 'none';
    }
  }

  function selectTarget(target, fly = true) {
    const nearState = target.iso
      ? NIGERIA_STATES.find((s) => s.iso === target.iso) || findNearestState(target.lat, target.lng)
      : findNearestState(target.lat, target.lng);
    selected = {
      id: target.id || 'custom',
      iso: nearState.iso,
      name: target.name || `${nearState.name} State (${nearState.capital})`,
      region: target.region || `${nearState.name} · ${nearState.zone} (Capital: ${nearState.capital})`,
      lat: target.lat,
      lng: target.lng,
      dropAlt: target.dropAlt || 340
    };
    if (stateSelect) stateSelect.value = nearState.iso;
    for (const [iso, el] of stateLabelEls.entries()) {
      el.classList.toggle('active', iso === nearState.iso);
    }
    if (map && styleReady && map.getLayer('ng-state-selected')) {
      map.setFilter('ng-state-selected', ['==', ['get', 'shapeISO'], nearState.iso]);
    }
    updateCardText();
    updateMapMarkers();
    if (fly && map && mapLoaded) {
      map.flyTo({
        center: [selected.lng, selected.lat],
        zoom: target.isState ? 8.2 : target.id ? Math.max(map.getZoom(), 12.2) : map.getZoom(),
        duration: 850
      });
    }
  }

  // Populate All 36 States + FCT dropdown selector (37 total)
  if (stateSelect) {
    stateSelect.innerHTML = '<option value="">All 36 States + FCT (37)…</option>';
    for (const st of NIGERIA_STATES) {
      const opt = document.createElement('option');
      opt.value = st.iso;
      opt.textContent = `${st.name} · ${st.capital} (${st.zone})`;
      stateSelect.appendChild(opt);
    }
    stateSelect.addEventListener('change', () => {
      const st = NIGERIA_STATES.find((s) => s.iso === stateSelect.value);
      if (st) {
        selectTarget({
          id: st.id,
          iso: st.iso,
          isState: true,
          name: `${st.name} (${st.capital})`,
          region: `${st.zone} Zone · Capital: ${st.capital}`,
          lat: st.lat,
          lng: st.lng,
          dropAlt: 360
        }, true);
      }
    });
  }

  // Search across every place, state and capital (type + Enter to jump there)
const searchInput = overlayElement.querySelector('#mapSearchInput');
const searchResultsEl = overlayElement.querySelector('#mapSearchResults');
let searchHits = [];
let searchActiveIndex = -1;

// Curated entries (Zuma Rock, the link bridge) must not appear twice once the bundled
// gazetteer also knows the town they sit in.
const curatedNames = new Set(NIGERIA_PLACES.map((p) => p.name.toLowerCase()));

function searchCandidates(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits = [];
  for (const p of NIGERIA_PLACES) {
    const hay = (p.name + ' ' + (p.region || '')).toLowerCase();
    const at = hay.indexOf(q);
    if (at >= 0) hits.push({ score: at === 0 ? 0 : 1, kind: 'place', place: p, name: p.name, hint: p.region || 'Landmark' });
  }
  for (const st of NIGERIA_STATES) {
    const nameMatch = st.name.toLowerCase().indexOf(q);
    const capMatch = st.capital.toLowerCase().indexOf(q);
    if (nameMatch < 0 && capMatch < 0) continue;
    const viaCapital = nameMatch < 0;
    hits.push({
      score: viaCapital ? 2 : (nameMatch === 0 ? 0 : 1),
      kind: 'state',
      state: st,
      name: viaCapital ? st.capital + ' — ' + st.name : st.name,
      hint: viaCapital ? 'Capital · ' + st.zone + ' Zone' : 'State · Capital: ' + st.capital
    });
  }
  hits.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  // Bundled Nigerian gazetteer: every town, hill, lake and airport, offline. These ride
  // behind the curated landmarks and states, and behind live geocoder street hits.
  for (const g of searchGazetteer(query, 6, null)) {
    if (curatedNames.has(g.name.toLowerCase())) continue;
    if (hits.some((h) => h.name === g.name)) continue;
    hits.push({ score: 3, kind: 'address', name: g.name, hint: g.region, lat: g.lat, lng: g.lng });
  }
  return hits.slice(0, 8);
}

// Live address hits from the geocoder land after the local ones, so the dropdown opens
// instantly with curated places and real streets fill in a moment later.
let geocodeHits = [];
let geocodeState = 'idle';
let geocodeQuery = '';
let geocodeController = null;
let geocodeTimer = 0;

function hideSearchResults() {
  if (searchResultsEl) searchResultsEl.hidden = true;
  searchActiveIndex = -1;
  clearTimeout(geocodeTimer);
  if (geocodeController) { geocodeController.abort(); geocodeController = null; }
  geocodeQuery = '';
  geocodeHits = [];
  geocodeState = 'idle';
}

function scheduleGeocode(query, force = false) {
  const q = query.trim();
  clearTimeout(geocodeTimer);
  if (geocodeController) { geocodeController.abort(); geocodeController = null; }
  geocodeQuery = q;
  geocodeHits = [];
  geocodeState = q.length >= 3 ? 'loading' : 'idle';
  if (geocodeState !== 'loading') return;
  geocodeTimer = setTimeout(() => {
    const controller = new AbortController();
    geocodeController = controller;
    searchAddresses(q, { signal: controller.signal, force })
      .then((hits) => {
        if (geocodeQuery !== q) return;
        geocodeHits = hits;
        geocodeState = hits.length ? 'done' : 'empty';
        renderSearchResults(searchInput ? searchInput.value : q);
      })
      .catch(() => {
        // The geocoder is down or rate-limited. Local places still work; say so plainly.
        if (geocodeQuery !== q) return;
        geocodeHits = [];
        geocodeState = 'error';
        renderSearchResults(searchInput ? searchInput.value : q);
      });
  }, 280);
}

function paintSearchActive() {
  if (!searchResultsEl) return;
  const rows = searchResultsEl.querySelectorAll('.map-search-hit');
  rows.forEach((row, i) => row.classList.toggle('active', i === searchActiveIndex));
  const activeRow = rows[searchActiveIndex];
  if (activeRow && activeRow.scrollIntoView) activeRow.scrollIntoView({ block: 'nearest' });
}

function chooseSearchHit(hit) {
  if (!hit) return;
  if (hit.kind === 'place') {
    selectTarget(hit.place, true);
  } else if (hit.kind === 'address') {
    // Any real street, estate or building anywhere in Nigeria — fly there and let the
    // player Sky-Drop onto it, exactly like a curated landmark.
    selectTarget({
      id: hit.id, name: hit.name, region: hit.region || hit.hint,
      lat: hit.lat, lng: hit.lng, dropAlt: 320
    }, true);
  } else {
    const st = hit.state;
    selectTarget({
      id: st.id, iso: st.iso, isState: true,
      name: st.name + ' (' + st.capital + ')',
      region: st.zone + ' Zone · Capital: ' + st.capital,
      lat: st.lat, lng: st.lng, dropAlt: 360
    }, true);
    if (stateSelect) stateSelect.value = st.iso;
  }
  hideSearchResults();
  if (searchInput) searchInput.blur();
}

function renderSearchResults(query) {
  if (!searchResultsEl) return;
  if (query.trim() !== geocodeQuery) scheduleGeocode(query);
  searchHits = searchCandidates(query).concat(geocodeHits);
  searchActiveIndex = searchHits.length ? 0 : -1;
  searchResultsEl.innerHTML = '';
  if (!query.trim()) { hideSearchResults(); return; }
  if (!searchHits.length) {
    const empty = document.createElement('div');
    empty.className = 'map-search-empty';
    empty.textContent = geocodeState === 'loading'
      ? 'Searching addresses for "' + query.trim() + '"…'
      : geocodeState === 'error'
        ? 'Street lookup busy — Nigerian places searched instead'
        : 'Nothing found for "' + query.trim() + '"';
    searchResultsEl.appendChild(empty);
    searchResultsEl.hidden = false;
    return;
  }
  searchHits.forEach((hit, i) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'map-search-hit';
    const nameEl = document.createElement('span');
    nameEl.className = 'hit-name';
    nameEl.textContent = hit.name;
    const hintEl = document.createElement('span');
    hintEl.className = 'hit-hint';
    hintEl.textContent = hit.hint;
    row.append(nameEl, hintEl);
    row.addEventListener('mouseenter', () => { searchActiveIndex = i; paintSearchActive(); });
    row.addEventListener('click', (ev) => { ev.preventDefault(); chooseSearchHit(hit); });
    searchResultsEl.appendChild(row);
  });
  searchResultsEl.hidden = false;
  paintSearchActive();
}

if (searchInput) {
  searchInput.addEventListener('input', () => renderSearchResults(searchInput.value));
  searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) renderSearchResults(searchInput.value); });
  searchInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' && searchHits.length) {
      ev.preventDefault();
      searchActiveIndex = (searchActiveIndex + 1) % searchHits.length;
      paintSearchActive();
    } else if (ev.key === 'ArrowUp' && searchHits.length) {
      ev.preventDefault();
      searchActiveIndex = (searchActiveIndex - 1 + searchHits.length) % searchHits.length;
      paintSearchActive();
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      if (!searchHits.length && geocodeState === 'error') {
        scheduleGeocode(searchInput.value, true);
        return;
      }
      chooseSearchHit(searchHits[searchActiveIndex] || searchHits[0]);
    } else if (ev.key === 'Escape') {
      ev.stopPropagation();
      hideSearchResults();
      searchInput.blur();
    }
  });
}
overlayElement.addEventListener('click', (ev) => {
  if (!searchResultsEl || searchResultsEl.hidden) return;
  const shell = searchInput && searchInput.closest('.map-search-shell');
  if (shell && shell.contains(ev.target)) return;
  hideSearchResults();
});

// Populate top parchment bar quick-jump chips
  if (placesBar) {
    placesBar.innerHTML = '';
    const featuredIds = [
      'zuma-rock', 'ikeja-lagos', 'lekki-bridge', 'abuja-mosque',
      'olumo-rock', 'port-harcourt', 'kano-city', 'ibadan-cocoa', 'obudu-plateau'
    ];
    for (const id of featuredIds) {
      const p = NIGERIA_PLACES.find((x) => x.id === id);
      if (!p) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-chip';
      btn.textContent = p.name.split(' · ')[0];
      btn.dataset.placeId = p.id;
      btn.addEventListener('click', () => selectTarget(p, true));
      placesBar.appendChild(btn);
    }
  }

  function initMapLibre() {
    if (map || !mapContainer || !window.maplibregl?.Map) {
      if (fallbackCanvas && !map) {
        fallbackCanvas.hidden = false;
        drawFallbackAtlas();
      }
      return;
    }
    try {
      map = new window.maplibregl.Map({
        container: mapContainer,
        style: buildNigeriaMapStyle(statesGeo || { type: 'FeatureCollection', features: [] }),
        bounds: [[NIGERIA_BOUNDS.minLng, NIGERIA_BOUNDS.minLat], [NIGERIA_BOUNDS.maxLng, NIGERIA_BOUNDS.maxLat]],
        fitBoundsOptions: { padding: FIT_PADDING },
        minZoom: 4.0,
        maxZoom: 17.5,
        maxBounds: NIGERIA_MAX_BOUNDS,
        preserveDrawingBuffer: true,
        attributionControl: false
      });
      map.addControl(new window.maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
      mapLoaded = true;

      // Mount all 36 States + FCT interactive state badges IMMEDIATELY (never blocked by remote vector tiles!)
      for (const st of NIGERIA_STATES) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'map-state-label';
        if (st.iso === selected.iso) el.classList.add('active');
        el.dataset.stateIso = st.iso;
        el.title = `${st.name} — Capital: ${st.capital} (${st.zone})`;
        el.textContent = st.name.toUpperCase();
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          selectTarget({
            id: st.id,
            iso: st.iso,
            isState: true,
            name: `${st.name} (${st.capital})`,
            region: `${st.zone} Zone · Capital: ${st.capital}`,
            lat: st.lat,
            lng: st.lng,
            dropAlt: 360
          }, true);
        });
        stateLabelEls.set(st.iso, el);
        new window.maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([st.lng, st.lat])
          .addTo(map);
      }

      // Mount Hero Landmark pin markers across Nigeria immediately (shown when zoomed in >= 6.15)
      for (const p of NIGERIA_PLACES) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'map-pin';
        el.title = `${p.name} (${p.region})`;
        el.textContent = `★ ${p.name.split(' · ')[0]}`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          selectTarget(p, true);
        });
        landmarkPinEls.push(el);
        new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([p.lng, p.lat])
          .addTo(map);
      }
      syncPinVisibility();
      map.on('zoom', syncPinVisibility);

      // Golden drop reticle marker
      const dropEl = document.createElement('div');
      dropEl.className = 'map-reticle';
      dropMarker = new window.maplibregl.Marker({ element: dropEl })
        .setLngLat([selected.lng, selected.lat])
        .addTo(map);

      // Live player blue arrow marker
      const plEl = document.createElement('div');
      plEl.className = 'map-player-dot';
      playerMarker = new window.maplibregl.Marker({ element: plEl })
        .setLngLat([playerGps.lng, playerGps.lat])
        .addTo(map);

      map.on('load', () => {
        styleReady = true;
        updateMapMarkers();
        attachLiveOpenFreeMapLayers(map);
      });

      map.on('click', (e) => {
        const { lat, lng } = e.lngLat;
        let hitIso = null;
        try {
          const feats = map.queryRenderedFeatures(e.point, { layers: ['ng-state-fill'] });
          if (feats && feats.length > 0) hitIso = feats[0].properties?.shapeISO || null;
        } catch {}
        const st = (hitIso && NIGERIA_STATES.find((s) => s.iso === hitIso)) || findNearestState(lat, lng);
        selectTarget({
          id: 'custom',
          iso: st.iso,
          name: `${st.name} State · Live Drop Zone`,
          region: `${st.zone} · Capital: ${st.capital}`,
          lat,
          lng,
          dropAlt: 340
        }, false);
      });

      map.on('error', () => {
        // Keep silent on offline tile errors; state boundary overlay still works
      });
    } catch {
      if (fallbackCanvas) {
        fallbackCanvas.hidden = false;
        drawFallbackAtlas();
      }
    }
  }

  /** Clean offline fallback rendering all 36 Nigerian states + FCT if WebGL/MapLibre fails. */
  function drawFallbackAtlas() {
    if (!fallbackCanvas || !statesGeo) return;
    const ctx = fallbackCanvas.getContext('2d');
    const w = fallbackCanvas.width = Math.max(320, window.innerWidth || 960);
    const h = fallbackCanvas.height = Math.max(240, window.innerHeight || 540);
    ctx.fillStyle = '#4c94cf';
    ctx.fillRect(0, 0, w, h);

    const proj = (lng, lat) => [
      w * 0.14 + ((lng - 2.4) / 12.6) * (w * 0.72),
      h * 0.86 - ((lat - 4.0) / 10.2) * (h * 0.72)
    ];

    ctx.fillStyle = '#588c56';
    ctx.strokeStyle = '#1c1f22';
    ctx.lineWidth = 1.2;
    for (const f of statesGeo.features) {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const poly of polys) {
        ctx.beginPath();
        poly[0].forEach(([lng, lat], i) => {
          const [sx, sy] = proj(lng, lat);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    for (const st of NIGERIA_STATES) {
      const [sx, sy] = proj(st.lng, st.lat);
      ctx.fillStyle = '#1c1f22';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.name.toUpperCase(), sx, sy);
    }
    const [dx, dy] = proj(selected.lng, selected.lat);
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(dx, dy, 12, 0, Math.PI * 2); ctx.stroke();
  }

  // Wire bottom parchment card buttons
  overlayElement.querySelector('#mapDropBtn')?.addEventListener('click', () => {
    setOpen(false);
    onRealSkyDrop?.({ ...selected });
  });
  overlayElement.querySelector('#mapNavBtn')?.addEventListener('click', () => {
    waypoint = { ...selected };
    updateMapMarkers();
    onNavigate?.(waypoint);
    setOpen(false);
  });
  overlayElement.querySelector('#mapCenterBtn')?.addEventListener('click', () => {
    if (map && mapLoaded) {
      map.flyTo({ center: [playerGps.lng, playerGps.lat], zoom: 11, duration: 750 });
    }
  });
  overlayElement.querySelector('#mapAllNigeriaBtn')?.addEventListener('click', () => {
    if (map && mapLoaded) {
      map.fitBounds([[NIGERIA_BOUNDS.minLng, NIGERIA_BOUNDS.minLat], [NIGERIA_BOUNDS.maxLng, NIGERIA_BOUNDS.maxLat]], { padding: FIT_PADDING, duration: 850 });
    }
  });
  tiltBtn?.addEventListener('click', () => {
    tilted = !tilted;
    if (tiltBtn) tiltBtn.textContent = tilted ? 'Flat map' : '3D Tilt';
    if (map && mapLoaded) {
      map.easeTo({ pitch: tilted ? 55 : 0, bearing: tilted ? -18 : 0, duration: 700 });
    }
  });
  overlayElement.querySelector('#mapSandboxBtn')?.addEventListener('click', () => {
    setOpen(false);
    onSandboxReturn?.();
  });
  overlayElement.querySelector('#mapEarlierBtn')?.addEventListener('click', () => {
    onTimeChange?.(-1.5);
    updateCardText();
  });
  overlayElement.querySelector('#mapGoldenBtn')?.addEventListener('click', () => {
    onTimeChange?.('golden');
    updateCardText();
  });
  overlayElement.querySelector('#mapLaterBtn')?.addEventListener('click', () => {
    onTimeChange?.(1.5);
    updateCardText();
  });
  weatherBtn?.addEventListener('click', () => {
    onHarmattanToggle?.();
    updateCardText();
  });
  overlayElement.querySelector('#mapCloseBtn')?.addEventListener('click', () => setOpen(false));

  function setOpen(isOpen) {
    open = Boolean(isOpen);
    overlayElement.hidden = !open;
    if (open) {
      // Preload the place gazetteer so the first keystroke already has data behind it;
      // re-run the current query if the player typed while the file was still arriving.
      ensureGazetteer().then(() => {
        if (searchInput && searchInput.value.trim()) renderSearchResults(searchInput.value);
      });
      loadNigeriaStates().then(() => {
        initMapLibre();
        if (map) setTimeout(() => map.resize(), 40);
      });
      updateCardText();
      updateMapMarkers();
    }
  }

  function toggle() {
    setOpen(!open);
    return open;
  }

  function update(dt, localPos, yaw) {
    if (elevation.realMode) {
      const gps = localToLatLng(localPos.x, localPos.z, elevation.origin);
      playerGps.lat = gps.lat;
      playerGps.lng = gps.lng;
    } else {
      playerGps.lat = NIGERIA_PLACES[0].lat;
      playerGps.lng = NIGERIA_PLACES[0].lng;
    }
    playerGps.yaw = yaw || 0;
  }

  return {
    places: NIGERIA_PLACES,
    states: NIGERIA_STATES,
    isOpen: () => open,
    getSelected: () => ({ ...selected }),
    getWaypoint: () => waypoint,
    selectPlaceById(id) {
      const p = NIGERIA_PLACES.find((item) => item.id === id)
        || NIGERIA_STATES.find((s) => s.id === id || s.iso === id)
        || NIGERIA_PLACES[0];
      selectTarget(p, true);
      return p;
    },
    setOpen,
    toggle,
    update,
    dispose() {
      if (map) map.remove();
      map = null;
    }
  };
}
