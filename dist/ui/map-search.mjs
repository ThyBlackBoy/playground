// Great Wide Naija — map search UI: local gazetteer plus live Nigerian addresses.
import { NIGERIA_PLACES, NIGERIA_STATES } from '../world/geo.mjs';
import { searchAddresses } from './geocode.mjs';
import { searchGazetteer } from './gazetteer.mjs';

export function createMapSearch({ overlayElement, stateSelect, selectTarget }) {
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
    // 3.5s hard timeout so address search NEVER gets stuck on "Loading/Searching..."
    const abortTimer = setTimeout(() => controller.abort(), 3500);
    searchAddresses(q, { signal: controller.signal, force })
      .then((hits) => {
        clearTimeout(abortTimer);
        if (geocodeQuery !== q) return;
        geocodeHits = hits;
        geocodeState = hits.length ? 'done' : 'empty';
        renderSearchResults(searchInput ? searchInput.value : q);
      })
      .catch(() => {
        clearTimeout(abortTimer);
        // The geocoder is down or slow. Local Nigerian gazetteer places still work immediately.
        if (geocodeQuery !== q) return;
        geocodeHits = [];
        geocodeState = 'error';
        renderSearchResults(searchInput ? searchInput.value : q);
      });
  }, 240);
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

  return {
    refresh() {
      if (searchInput?.value.trim()) renderSearchResults(searchInput.value);
    }
  };
}
