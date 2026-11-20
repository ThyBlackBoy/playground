// Great Wide Naija — Full-Nigeria Overview Map & Sky-Drop Picker.
//
// Powered by MapLibre GL JS (vendored locally in dist/assets/map/) + OpenFreeMap Liberty
// vector tiles + real GRID3/geoBoundaries ADM1 state boundaries for all 36 states & FCT,
// wrapped in a clean warm parchment-and-ink UI inspired by Great Big World.
//
// Zoom from all of Nigeria right down to individual streets & 3D buildings anywhere in
// the country, click any spot, and hit "Drop here" to Sky-Drop onto real elevation,
// real roads, real water, and real buildings at that exact GPS coordinate.

import { NIGERIA_BOUNDS, NIGERIA_PLACES, haversineMeters, localToLatLng } from '../world/geo.mjs';

const PLANET_SOURCE_URL = 'https://tiles.openfreemap.org/planet';
const NIGERIA_MAX_BOUNDS = [[1.4, 3.2], [16.2, 15.2]];

/** Self-contained MapLibre vector style: renders Nigeria's 36 states + FCT instantly with
 *  zero external font/sprite blocking, and layers live OpenFreeMap water, parks, roads & 3D buildings! */
function buildNigeriaMapStyle(statesData) {
  return {
    version: 8,
    sources: {
      'ng-states': { type: 'geojson', data: statesData },
      'openmaptiles': { type: 'vector', url: PLANET_SOURCE_URL }
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': '#529ad4' } },
      {
        id: 'ng-state-fill',
        type: 'fill',
        source: 'ng-states',
        paint: {
          'fill-color': '#6ea85c',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0.94, 11.5, 0.45]
        }
      },
      {
        id: 'om-landcover',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        minzoom: 6,
        paint: { 'fill-color': '#528f4d', 'fill-opacity': 0.55 }
      },
      {
        id: 'om-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: { 'fill-color': '#4c94cf' }
      },
      {
        id: 'om-waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        paint: { 'line-color': '#4c94cf', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 14, 4] }
      },
      {
        id: 'om-roads',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 6,
        paint: {
          'line-color': ['match', ['get', 'class'], 'motorway', '#e8a838', 'trunk', '#e8a838', 'primary', '#f4d068', '#ece4d2'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 12, 2.2, 16, 6]
        }
      },
      {
        id: 'ng-state-borders',
        type: 'line',
        source: 'ng-states',
        paint: {
          'line-color': '#1c1f22',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.6, 11, 1.0],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.85, 13, 0.35]
        }
      },
      {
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
  const weatherBtn = overlayElement.querySelector('#mapWeatherBtn');
  const tiltBtn = overlayElement.querySelector('#mapTiltBtn');

  let open = false;
  let tilted = false;
  let map = null;
  let mapLoaded = false;
  let statesGeo = null;
  let selected = { ...NIGERIA_PLACES[0] };
  let waypoint = null;
  let playerGps = { lat: NIGERIA_PLACES[0].lat, lng: NIGERIA_PLACES[0].lng, yaw: 0 };
  let dropMarker = null;
  let playerMarker = null;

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
    if (map && mapLoaded && map.getSource('gwn-route')) {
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

  function selectTarget(target, fly = true) {
    selected = {
      id: target.id || 'custom',
      name: target.name || 'Custom Drop Zone',
      region: target.region || 'Nigeria',
      lat: target.lat,
      lng: target.lng,
      dropAlt: target.dropAlt || 340
    };
    updateCardText();
    updateMapMarkers();
    if (fly && map && mapLoaded) {
      map.flyTo({
        center: [selected.lng, selected.lat],
        zoom: target.id ? Math.max(map.getZoom(), 12.2) : map.getZoom(),
        duration: 850
      });
    }
  }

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

  function addNigeriaLayers() {
    if (!map) return;
    if (!map.getSource('gwn-route')) {
      map.addSource('gwn-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'gwn-route-line',
        type: 'line',
        source: 'gwn-route',
        paint: { 'line-color': '#d96a2b', 'line-width': 3.5, 'line-dasharray': [2.5, 1.8] }
      });
    }
  }

  function initMapLibre() {
    if (map || !mapContainer || !window.maplibregl?.Map) {
      if (fallbackCanvas) {
        fallbackCanvas.hidden = false;
        drawFallbackAtlas();
      }
      return;
    }
    try {
      map = new window.maplibregl.Map({
        container: mapContainer,
        style: buildNigeriaMapStyle(statesGeo || { type: 'FeatureCollection', features: [] }),
        center: [NIGERIA_BOUNDS.centerLng, NIGERIA_BOUNDS.centerLat],
        zoom: 5.7,
        minZoom: 4.8,
        maxZoom: 17.5,
        maxBounds: NIGERIA_MAX_BOUNDS,
        preserveDrawingBuffer: true,
        attributionControl: false
      });
      map.addControl(new window.maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

      map.on('load', async () => {
        mapLoaded = true;
        addNigeriaLayers();

        // Landmark pin markers across Nigeria
        for (const p of NIGERIA_PLACES) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'map-pin';
          el.title = `${p.name} (${p.region})`;
          el.textContent = p.name.split(' · ')[0];
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            selectTarget(p, true);
          });
          new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
            .setLngLat([p.lng, p.lat])
            .addTo(map);
        }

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

        updateMapMarkers();
      });

      map.on('click', (e) => {
        const { lat, lng } = e.lngLat;
        selectTarget({
          id: 'custom',
          name: 'Selected Nigerian Location',
          region: 'Live GPS Drop Zone',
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
      map.fitBounds([[NIGERIA_BOUNDS.minLng, NIGERIA_BOUNDS.minLat], [NIGERIA_BOUNDS.maxLng, NIGERIA_BOUNDS.maxLat]], { padding: 70, duration: 850 });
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
    isOpen: () => open,
    getSelected: () => ({ ...selected }),
    getWaypoint: () => waypoint,
    selectPlaceById(id) {
      const p = NIGERIA_PLACES.find((item) => item.id === id) || NIGERIA_PLACES[0];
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
