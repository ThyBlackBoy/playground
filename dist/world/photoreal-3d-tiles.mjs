// Optional 3D Cities Streamer: free Cesium ion token (OSM Buildings), legacy Google key supported.
//
// Lets the player optionally enter their own Google Maps Platform API key in the in-game Phone
// to stream real aerial-scanned 3D photogrammetry cities (Lagos, Abuja, Port Harcourt, etc.)
// directly in Three.js via 3d-tiles-renderer (lazy-loaded from jsDelivr CDN).
// When disabled or without a key, consumes 0 bytes, 0 network calls, and 0 CPU/GPU.

import * as THREE from 'three';

const STORAGE_KEY_API = 'gwn_cities3d_key';
const STORAGE_KEY_LEGACY_GOOGLE = 'gwn_google_3dtiles_key';
const CESIUM_OSM_BUILDINGS_ASSET = 96188;
const STORAGE_KEY_ON = 'gwn_google_3dtiles_on';
const TILES_CDN = 'https://cdn.jsdelivr.net/npm/3d-tiles-renderer@0.4.13/+esm';
const TILES_PLUGINS_CDN = 'https://cdn.jsdelivr.net/npm/3d-tiles-renderer@0.4.13/src/three/plugins/+esm';

const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F;

/** Computes the exact inverse ENU transform matrix to anchor ECEF 3D Tiles onto local (lat, lng) origin. */
function makeEcefToLocalMatrix(latDeg, lngDeg, altM = 0) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lng = THREE.MathUtils.degToRad(lngDeg);
  const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
  const sinLng = Math.sin(lng), cosLng = Math.cos(lng);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const x = (N + altM) * cosLat * cosLng;
  const y = (N + altM) * cosLat * sinLng;
  const z = (N * (1 - WGS84_E2) + altM) * sinLat;

  // East (+X), Up (+Y), South (+Z in Three.js local coordinates: -North)
  const east = new THREE.Vector3(-sinLng, cosLng, 0);
  const north = new THREE.Vector3(-sinLat * cosLng, -sinLat * sinLng, cosLat);
  const up = new THREE.Vector3(cosLat * cosLng, cosLat * sinLng, sinLat);
  const south = north.clone().negate();

  const enuToEcef = new THREE.Matrix4().makeBasis(east, up, south);
  enuToEcef.setPosition(x, y, z);
  return enuToEcef.invert();
}

export function createPhotoreal3DTiles({ scene, camera, renderer, terrain, onToast } = {}) {
  const group = new THREE.Group();
  group.name = 'Cities3DTiles';
  group.visible = false;
  scene.add(group);

  let apiKey = '';
  // One-time migration: keep any previously saved Google key working as GOOGLE:<key>.
  let enabled = false;
  try {
    apiKey = localStorage.getItem(STORAGE_KEY_API) || '';
    if (!apiKey) {
      try {
        const legacy = localStorage.getItem(STORAGE_KEY_LEGACY_GOOGLE) || '';
        if (legacy) { apiKey = 'GOOGLE:' + legacy; localStorage.setItem(STORAGE_KEY_API, apiKey); }
      } catch (e) {}
    }
    enabled = localStorage.getItem(STORAGE_KEY_ON) === '1' && Boolean(apiKey);
  } catch {}

  let tilesRenderer = null;
  let loadingModule = false;
  let anchoredOriginKey = '';
  let loadedModelCount = 0;
  let status = enabled ? 'Ready (Real Nigeria)' : 'Off (PBR OpenFreeMap Active)';

  function teardown() {
    if (tilesRenderer) {
      try {
        group.remove(tilesRenderer.group);
        tilesRenderer.dispose?.();
      } catch {}
      tilesRenderer = null;
    }
    loadedModelCount = 0;
    group.visible = false;
    anchoredOriginKey = '';
  }

  async function initRenderer() {
    if (tilesRenderer || loadingModule || !apiKey) return;
    loadingModule = true;
    status = 'Loading 3D Cities (Cesium ion)...';
    try {
      const mod = await import(/* @vite-ignore */ TILES_CDN);
      const { TilesRenderer } = mod;
      let tr = null;
      if (apiKey.startsWith('GOOGLE:')) {
        const gkey = apiKey.slice('GOOGLE:'.length);
        const rootUrl = `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(gkey)}`;
        tr = new TilesRenderer(rootUrl);
      } else {
        const plug = await import(/* @vite-ignore */ TILES_PLUGINS_CDN);
        const { CesiumIonAuthPlugin } = plug;
        tr = new TilesRenderer();
        tr.registerPlugin(new CesiumIonAuthPlugin({ apiToken: apiKey, assetId: CESIUM_OSM_BUILDINGS_ASSET, autoRefreshToken: true }));
      }
      tr.setCamera(camera);
      tr.setResolutionFromRenderer(camera, renderer);
      // Higher near-camera photogrammetry detail (§5: errorTarget 6, maxDepth 20)
      tr.errorTarget = 6;
      tr.maxDepth = 20;
      tr.lruCache.minSize = 80;
      tr.lruCache.maxSize = 220;
      tr.addEventListener?.('load-model', () => { loadedModelCount++; });
      tr.addEventListener?.('dispose-model', () => { loadedModelCount = Math.max(0, loadedModelCount - 1); });
      group.add(tr.group);
      tilesRenderer = tr;
      status = '3D Cities Active (Cesium ion OSM Buildings)';
      onToast?.('3D Cities connected - free Cesium ion stream!');
    } catch (err) {
      status = 'Failed - check token';
      onToast?.('3D Cities failed to load (check Cesium ion token)');
      enabled = false;
    } finally {
      loadingModule = false;
    }
  }

  function setConfig({ key, active }) {
    if (typeof key === 'string') {
      const t = key.trim();
      apiKey = (/^AIza/.test(t) && !t.startsWith('GOOGLE:')) ? ('GOOGLE:' + t) : t;
      try { localStorage.setItem(STORAGE_KEY_API, apiKey); } catch {}
    }
    const want = Boolean(active && apiKey);
    enabled = want;
    try { localStorage.setItem(STORAGE_KEY_ON, enabled ? '1' : '0'); } catch {}
    teardown();
    status = enabled ? 'Connecting (Cesium ion)...' : 'Off (PBR OpenFreeMap Active)';
    if (enabled && terrain?.realMode) initRenderer();
  }

  function update() {
    if (!enabled || !apiKey || !terrain?.realMode || !terrain?.origin) {
      if (group.visible) group.visible = false;
      return;
    }
    if (!tilesRenderer && !loadingModule) {
      initRenderer();
      return;
    }
    if (!tilesRenderer) return;
    group.visible = true;

    const o = terrain.origin;
    const oKey = `${o.lat.toFixed(5)},${o.lng.toFixed(5)}`;
    if (oKey !== anchoredOriginKey) {
      anchoredOriginKey = oKey;
      const m = makeEcefToLocalMatrix(o.lat, o.lng, 0);
      tilesRenderer.group.matrixAutoUpdate = false;
      tilesRenderer.group.matrix.copy(m);
      tilesRenderer.group.matrixWorldNeedsUpdate = true;
    }
    tilesRenderer.setCamera(camera);
    tilesRenderer.setResolutionFromRenderer(camera, renderer);
    tilesRenderer.update();
  }

  return {
    get enabled() { return enabled; },
    get apiKey() { return apiKey; },
    get status() { return status; },
    get hasActiveCoverage() {
      if (!enabled || !tilesRenderer || !group.visible) return false;
      const visCount = tilesRenderer.visibleTiles?.size ?? tilesRenderer.activeTiles?.size ?? 0;
      return loadedModelCount > 0 || visCount > 0;
    },
    setConfig,
    update,
    dispose: teardown
  };
}
