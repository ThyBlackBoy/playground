// Great Wide Naija — Full-World 3D Globe & Nigeria 36-State Sky-Drop Map.
import { NIGERIA_BOUNDS, NIGERIA_PLACES, NIGERIA_STATES, haversineMeters, localToLatLng } from '../world/geo.mjs';
import { ensureGazetteer } from './gazetteer.mjs';
import { createMapSearch } from './map-search.mjs';
import { mountWorldGlobeLabels } from './world-globe.mjs';
import { MAP_GLYPHS_URL, attachLiveOpenFreeMapLayers } from './map-layers.mjs';

const FIT_PADDING = { top: 96, bottom: 162, left: 48, right: 48 };

// Apple Maps-inspired soft pastel regional palette for Nigeria's 36 States + FCT
const STATE_FILL_MATCH = [
  'match', ['get', 'shapeISO'],
  'NG-LA', '#b6ddb8', 'NG-OG', '#c3e2be', 'NG-OY', '#cce5c2', 'NG-OS', '#bde0ba', 'NG-ON', '#b4dab6', 'NG-EK', '#c6e3c0',
  'NG-ED', '#badcb8', 'NG-DE', '#add6b8', 'NG-BY', '#a4d1ba', 'NG-RI', '#aed7bb', 'NG-AK', '#b6dcbe', 'NG-CR', '#b0d8b6',
  'NG-AB', '#c2e1bc', 'NG-AN', '#cbe5c2', 'NG-EB', '#bedfb9', 'NG-EN', '#c7e3c0', 'NG-IM', '#badcb7',
  'NG-FC', '#f3d48c', 'NG-NI', '#d6e5be', 'NG-KO', '#cde2ba', 'NG-KW', '#d2e4bc', 'NG-NA', '#dbe7c2', 'NG-BE', '#cce1b9', 'NG-PL', '#dfe8c4',
  'NG-KD', '#e2e8c6', 'NG-KN', '#ece9c8', 'NG-KT', '#f0e9cb', 'NG-KB', '#ebe8c8', 'NG-KE', '#ebe8c8', 'NG-SO', '#f2eacc', 'NG-ZA', '#eee9ca', 'NG-JI', '#efe9cb',
  'NG-BA', '#e6e8c7', 'NG-GO', '#e2e7c5', 'NG-AD', '#dce5c2', 'NG-TA', '#d3e2be', 'NG-YO', '#f0e9cb', 'NG-BO', '#f2e6c8',
  '#c8e2be'
];

/** Instant Apple Maps-style 3D Globe MapLibre style: renders Earth Globe + Nigeria's 36 states + FCT
 *  in <20 ms with atmospheric space halo; live OpenFreeMap Africa/world water, roads & 3D buildings attach right after! */
function buildNigeriaMapStyle(statesData, worldData) {
  return {
    version: 8,
    glyphs: MAP_GLYPHS_URL,
    projection: { type: 'globe' },
    light: { anchor: 'map', color: '#fff5df', intensity: 0.48, position: [1.4, 225, 42] },
    sky: {
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.72, 7, 0]
    },
    sources: {
      'world-land': { type: 'geojson', data: worldData },
      'ng-states': { type: 'geojson', data: statesData },
      'gwn-route': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': '#2b6da8' } },
      {
        id: 'world-fill',
        type: 'fill',
        source: 'world-land',
        paint: {
          'fill-color': ['match', ['get', 'cont'], 'Africa', '#e7ece1', 'Europe', '#e2e9e4', 'Asia', '#e9ebe2', 'North America', '#e4eadf', 'South America', '#dfe9df', 'Oceania', '#ebe8dd', '#e4e8e4'],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 1.0, 9.5, 0.96]
        }
      },
      {
        id: 'world-borders',
        type: 'line',
        source: 'world-land',
        paint: {
          'line-color': '#9ba6ae',
          'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 0.7, 6, 1.4],
          'line-opacity': 0.85
        }
      },
      {
        id: 'ng-state-fill',
        type: 'fill',
        source: 'ng-states',
        paint: {
          'fill-color': STATE_FILL_MATCH,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 2.0, 0.92, 6.5, 0.85, 9.2, 0.14, 10.2, 0.0]
        }
      },
      {
        id: 'ng-state-borders',
        type: 'line',
        source: 'ng-states',
        paint: {
          'line-color': '#2b3630',
          'line-width': ['interpolate', ['linear'], ['zoom'], 2.5, 1.0, 5.5, 1.8, 11, 1.0],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 2.5, 0.85, 12.5, 0.32]
        }
      },
      {
        id: 'ng-state-selected',
        type: 'line',
        source: 'ng-states',
        filter: ['==', ['get', 'shapeISO'], 'NG-NI'],
        paint: {
          'line-color': '#f5a623',
          'line-width': 3.6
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
  let worldGeo = null;
  let selected = { ...NIGERIA_PLACES[0], iso: 'NG-NI' };
  let waypoint = null;
  let playerGps = { lat: NIGERIA_PLACES[0].lat, lng: NIGERIA_PLACES[0].lng, yaw: 0 };
  let dropMarker = null;
  let playerMarker = null;
  let nigeriaGlobeBadge = null;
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
    if (statesGeo && worldGeo) return statesGeo;
    try {
      const [c0, c1, c2, c3, world] = await Promise.all([
        fetch('./assets/map/ng-0.json').then((r) => r.json()),
        fetch('./assets/map/ng-1.json').then((r) => r.json()),
        fetch('./assets/map/ng-2.json').then((r) => r.json()),
        fetch('./assets/map/ng-3.json').then((r) => r.json()),
        fetch('./assets/map/world-land.json').then((r) => r.json()).catch(() => ({ type: 'FeatureCollection', features: [] }))
      ]);
      statesGeo = {
        type: 'FeatureCollection',
        features: [c0, c1, c2, c3].flatMap((c) => c.features || [])
      };
      worldGeo = world;
    } catch {
      statesGeo = { type: 'FeatureCollection', features: [] };
      worldGeo = { type: 'FeatureCollection', features: [] };
    }
    return statesGeo;
  }

  function updateCardText() {
    if (!titleEl || !metaEl) return;
    const dBtn = overlayElement.querySelector('#mapDropBtn');
    if (dBtn) { dBtn.disabled = false; dBtn.style.opacity = '1'; }
    const distKm = haversineMeters(playerGps.lat, playerGps.lng, selected.lat, selected.lng) / 1000;
    const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`;
    const hh = Math.floor(time.state.hour);
    const mm = Math.floor((time.state.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const seasonName = (time.state.season || 'sunny').replace(/^./, (c) => c.toUpperCase());
    titleEl.textContent = selected.name;
    metaEl.textContent =
      `${selected.region} · ${selected.lat.toFixed(4)}°N, ${selected.lng.toFixed(4)}°E · ` +
      `${distLabel} away · ${time.state.monthName || 'Mar'} · ${clock} · ${seasonName}`;
    if (weatherBtn) {
      weatherBtn.textContent = `Season: ${time.state.monthName || 'Mar'} (${seasonName})`;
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
    const z = map.getZoom();
    const showStates = z >= 4.2;
    const showPins = z >= 6.15;
    if (nigeriaGlobeBadge) {
      nigeriaGlobeBadge.style.display = showStates ? 'none' : '';
    }
    for (const el of stateLabelEls.values()) {
      el.style.display = showStates ? '' : 'none';
    }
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
        zoom: target.isState ? 8.2 : target.id ? Math.max(map.getZoom(), target.overviewZoom ?? 14.2) : map.getZoom(),
        pitch: target.isState ? 0 : target.id ? 56 : map.getPitch(),
        bearing: target.isState ? 0 : target.id ? -24 : map.getBearing(),
        duration: 850
      });
      if (target.isState || target.id) {
        tilted = !target.isState;
        if (tiltBtn) tiltBtn.textContent = tilted ? 'Flat map' : '3D Tilt';
      }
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

const mapSearch = createMapSearch({ overlayElement, stateSelect, selectTarget });

// Populate top parchment bar quick-jump chips
  if (placesBar) {
    placesBar.innerHTML = '';
    const featuredIds = [
      'banana-island', 'lekki-phase-one', 'zuma-rock', 'ikeja-lagos', 'unilag-akoka', 'lasu-ojo', 'covenant-ota', 'olumo-rock', 'lekki-bridge', 'abuja-mosque',
      'third-mainland-night', 'abeokuta-lookout', 'port-harcourt', 'kano-city', 'ibadan-cocoa', 'obudu-plateau'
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
        style: buildNigeriaMapStyle(
          statesGeo || { type: 'FeatureCollection', features: [] },
          worldGeo || { type: 'FeatureCollection', features: [] }
        ),
        center: [12.0, 7.5],
        zoom: 2.45,
        minZoom: 1.5,
        maxZoom: 17.8,
        preserveDrawingBuffer: true,
        attributionControl: false
      });
      map.addControl(new window.maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
      mapLoaded = true;

      // Globe-level "NIGERIA" badge (visible when zoomed out to Africa/World Globe; clicking swoops into Nigeria!)
      nigeriaGlobeBadge = document.createElement('button');
      nigeriaGlobeBadge.type = 'button';
      nigeriaGlobeBadge.className = 'map-globe-nigeria';
      nigeriaGlobeBadge.textContent = '🇳🇬 NIGERIA';
      nigeriaGlobeBadge.title = 'Click to zoom into Nigeria (36 States + FCT)';
      nigeriaGlobeBadge.addEventListener('click', (ev) => {
        ev.stopPropagation();
        map.fitBounds([[NIGERIA_BOUNDS.minLng, NIGERIA_BOUNDS.minLat], [NIGERIA_BOUNDS.maxLng, NIGERIA_BOUNDS.maxLat]], { padding: FIT_PADDING, duration: 1100 });
      });
      new window.maplibregl.Marker({ element: nigeriaGlobeBadge, anchor: 'center' })
        .setLngLat([NIGERIA_BOUNDS.centerLng, NIGERIA_BOUNDS.centerLat])
        .addTo(map);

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
      let worldLabels = null;
      const dropBtn = overlayElement.querySelector('#mapDropBtn');
      const showLockedRegion = (countryName, continentName, lat, lng) => {
        if (titleEl) titleEl.textContent = `🔒 ${countryName} (${continentName}) — Locked`;
        if (metaEl) metaEl.textContent = 'Coming in future global expansions · Nigeria is currently unlocked for full 3D exploration!';
        if (dropBtn) { dropBtn.disabled = true; dropBtn.style.opacity = '0.45'; }
        if (map && mapLoaded) map.flyTo({ center: [lng, lat], zoom: Math.min(map.getZoom(), 4.2), duration: 700 });
      };
      worldLabels = mountWorldGlobeLabels(map, showLockedRegion);
      syncPinVisibility();
      map.on('zoom', () => { syncPinVisibility(); worldLabels?.syncVisibility(); });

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
        try { map.setProjection({ type: 'globe' }); } catch {}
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
        if (!hitIso) {
          let worldHit = null;
          try {
            const wf = map.queryRenderedFeatures(e.point, { layers: ['world-fill'] });
            if (wf && wf.length > 0) worldHit = wf[0].properties;
          } catch {}
          if (worldHit && worldHit.name && worldHit.name !== 'Nigeria') {
            showLockedRegion(worldHit.name, worldHit.cont || 'World', lat, lng);
            return;
          }
        }
        if (dropBtn) { dropBtn.disabled = false; dropBtn.style.opacity = '1'; }
        const st = (hitIso && NIGERIA_STATES.find((s) => s.iso === hitIso)) || findNearestState(lat, lng);
        const snapCapital = map.getZoom() < 9.0;
        selectTarget({
          id: snapCapital ? st.id : 'custom',
          iso: st.iso,
          name: snapCapital ? `${st.name} (${st.capital})` : `${st.name} State · Live Drop Zone`,
          region: `${st.zone} · Capital: ${st.capital}`,
          lat: snapCapital ? st.lat : lat,
          lng: snapCapital ? st.lng : lng,
          dropAlt: 340
        }, snapCapital);
      });

      // Double-click anywhere in Nigeria for instant Sky-Drop (no waiting for extra button click!)
      map.on('dblclick', (e) => {
        e.preventDefault();
        const { lat, lng } = e.lngLat;
        const st = findNearestState(lat, lng);
        const dropTarget = {
          id: 'custom',
          iso: st.iso,
          name: `${st.name} State · Live Drop Zone`,
          region: `${st.zone} · Capital: ${st.capital}`,
          lat,
          lng,
          dropAlt: 340
        };
        selected = dropTarget;
        setOpen(false);
        try { onRealSkyDrop?.({ ...dropTarget }); } catch (err) { console.warn('[MapDrop]', err); }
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

  // Wire bottom parchment card buttons (always closes map immediately & spawns without blocking)
  function executeDrop() {
    if (!selected || !Number.isFinite(selected.lat) || !Number.isFinite(selected.lng)) return;
    setOpen(false);
    try {
      onRealSkyDrop?.({ ...selected });
    } catch (err) {
      console.warn('[MapDrop] Sky-drop error:', err);
    }
  }
  overlayElement.querySelector('#mapDropBtn')?.addEventListener('click', executeDrop);
  window.addEventListener('keydown', (e) => {
    if (!isOpen || e.code !== 'Enter') return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    executeDrop();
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
  overlayElement.querySelector('#mapGlobeBtn')?.addEventListener('click', () => {
    if (map && mapLoaded) {
      map.flyTo({ center: [14.0, 7.5], zoom: 2.35, pitch: 0, bearing: 0, duration: 1100 });
    }
  });
  overlayElement.querySelector('#mapAllNigeriaBtn')?.addEventListener('click', () => {
    if (map && mapLoaded) {
      map.fitBounds([[NIGERIA_BOUNDS.minLng, NIGERIA_BOUNDS.minLat], [NIGERIA_BOUNDS.maxLng, NIGERIA_BOUNDS.maxLat]], { padding: FIT_PADDING, duration: 950 });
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
        mapSearch.refresh();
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
