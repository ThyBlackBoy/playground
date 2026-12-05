// Tile residency, background MVT worker pool, and LRU eviction queue (§1 split, zero behaviour change).

import { lagosTiles } from '../maps/lagos/coverage.mjs';
import { readMapTile } from './map-response.mjs';
import { computeDesiredLod, evictTilesToBudget } from './tile-lod.mjs';
import { MVT_ZOOM } from './live-tile-builder.mjs';

const PLANET_TILEJSON = 'https://tiles.openfreemap.org/planet';
const GRID_OFFSETS = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];

export function createLiveTilePool({ group, getPreset, buildTile, colliders, roadSegments = [], waterFeatures = [], speedBumps = [], busShelters = [], onTileBuiltRef }) {
  let tileUrlTemplate = null;
  let templatePromise = null;
  const loadedTiles = new Map();
  const wanted = new Set();
  const pendingBuildQueue = [];
  let roadRevision = 0;

  const mvtWorkers = [];
  const workerCallbacks = new Map();
  let nextReqId = 1;
  let workerRR = 0;
  try {
    const wUrl = new URL('./worker-mvt.mjs', import.meta.url);
    for (let i = 0; i < 2; i++) {
      const w = new Worker(wUrl, { type: 'module' });
      w.onmessage = (ev) => {
        const cb = workerCallbacks.get(ev.data?.id);
        if (!cb) return;
        workerCallbacks.delete(ev.data.id);
        cb(ev.data);
      };
      mvtWorkers.push(w);
    }
  } catch { /* fallback to main-thread decode if Worker unavailable */ }

  function decodeTileOffThread(url, layerNames, cacheKey) {
    if (mvtWorkers.length === 0) {
      return readMapTile(url, layerNames);
    }
    return new Promise((resolve, reject) => {
      const id = nextReqId++;
      const w = mvtWorkers[(workerRR++) % mvtWorkers.length];
      workerCallbacks.set(id, (msg) => {
        if (msg.ok) resolve(msg.layers);
        else reject(new Error(msg.error || 'Worker decode failed'));
      });
      w.postMessage({ id, url, layerNames, cacheKey });
    });
  }

  let anchorTx = null;
  let anchorTy = null;
  let activeOrigin = { lat: 6.6018, lng: 3.3515 };
  let activeRoadSpawn = null;
  let lastFlightSpeed = 0;
  let mountCooldown = 0;

  function resolveTemplate() {
    if (tileUrlTemplate) return Promise.resolve(tileUrlTemplate);
    if (!templatePromise) {
      templatePromise = fetch(PLANET_TILEJSON)
        .then((r) => r.json())
        .then((tj) => {
          tileUrlTemplate = tj.tiles?.[0] || null;
          return tileUrlTemplate;
        })
        .catch(() => null);
    }
    return templatePromise;
  }

  function rebuildColliderList() {
    roadRevision++;
    colliders.length = 0;
    roadSegments.length = 0;
    waterFeatures.length = 0;
    speedBumps.length = 0;
    busShelters.length = 0;
    for (const t of loadedTiles.values()) {
      if (t.waterFeatures) waterFeatures.push(...t.waterFeatures);
      if (t.speedBumps) speedBumps.push(...t.speedBumps);
      if (t.busShelters) busShelters.push(...t.busShelters);
      if (t.colliders) {
        for (let i = 0; i < t.colliders.length; i++) colliders.push(t.colliders[i]);
      }
      if (t.roadSegments) {
        for (let i = 0; i < t.roadSegments.length; i++) roadSegments.push(t.roadSegments[i]);
      }
    }
  }

  function disposeTileGroup(tileGroup) {
    tileGroup.traverse((o) => {
      o.userData.disposed = true;
      if (o.isMesh && o.geometry) o.geometry.dispose();
      if (o.isMesh && o.userData.disposeMaterial && o.material) {
        o.userData.wetBeach?.dispose();
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    group.remove(tileGroup);
  }

  function mountBuiltTile(key, tx, ty, built, layers, keepLayers) {
    built.tileGroup.position.y = -2.2;
    group.add(built.tileGroup);
    loadedTiles.set(key, {
      tx, ty,
      lod: built.lod,
      bytes: built.bytes,
      lastUsed: performance.now(),
      layers: keepLayers ? layers : null,
      group: built.tileGroup,
      riseAlpha: 0,
      ground: built.ground,
      colliders: built.tileColliders,
      roadSegments: built.roadSegments,
      waterFeatures: built.waterFeatures,
      speedBumps: built.speedBumps || [],
      busShelters: built.busShelters || [],
      roadSpots: built.roadSpots,
      buildingCount: built.bCount,
      roadCount: built.roadCount
    });
    if (!activeRoadSpawn && built.roadSpots.length > 0) activeRoadSpawn = built.roadSpots[0];
    rebuildColliderList();
    onTileBuiltRef.current?.({
      tx, ty, lod: built.lod,
      buildings: built.bCount, roads: built.roadCount,
      roadSpawn: activeRoadSpawn, roadSpots: built.roadSpots
    });
  }

  function triggerOvertureUpgrade(key, tx, ty, layers, originSnapshot) {
    if (lagosTiles.has(tx + '/' + ty) || !getPreset().enableOverture || lastFlightSpeed >= 22) return;
    const ovUrl = `overture:${MVT_ZOOM}/${tx}/${ty}`;
    decodeTileOffThread(ovUrl, ['building'], `ov:${MVT_ZOOM}/${tx}/${ty}`)
      .then((ovLayers) => {
        if (!ovLayers || activeOrigin !== originSnapshot || !wanted.has(key)) return;
        const cur = loadedTiles.get(key);
        if (!cur || !cur.group || cur.lod !== 0) return;
        const ovB = ovLayers.building;
        if (!ovB || !ovB.features || ovB.features.length <= (layers.building?.features?.length || 0)) return;
        pendingBuildQueue.push({ type: 'overture', key, tx, ty, layers: { ...layers, building: ovB }, originSnapshot, lod: 0 });
      })
      .catch(() => {});
  }

  async function ensureTile(tx, ty, originSnapshot, lod = 0) {
    const key = `${tx},${ty}`;
    const existing = loadedTiles.get(key);
    if (existing) {
      existing.lastUsed = performance.now();
      return;
    }
    const request = { loading: true, tx, ty, lod, lastUsed: performance.now() };
    loadedTiles.set(key, request);

    const tileKey = tx + '/' + ty;
    const names = ['building', 'transportation', 'water', 'landcover', 'park', 'poi'];
    try {
      let layers;
      if (lagosTiles.has(tileKey)) {
        const local = new URL('../maps/lagos/' + tx + '-' + ty + '.json.gz', import.meta.url);
        try { layers = await decodeTileOffThread(local.href, names, 'lagos:' + tileKey); }
        catch { /* A missing local asset can still be streamed from the base map. */ }
      }
      if (!layers) {
        const tpl = await resolveTemplate();
        if (!tpl) throw Error('Base map unavailable');
        const url = tpl.replace('{z}', MVT_ZOOM).replace('{x}', tx).replace('{y}', ty);
        layers = await decodeTileOffThread(url, names, 'ofm:' + MVT_ZOOM + '/' + tileKey);
      }
      if (loadedTiles.get(key) !== request) return;
      if (!layers || activeOrigin !== originSnapshot || !wanted.has(key)) {
        loadedTiles.delete(key);
        return;
      }
      pendingBuildQueue.push({ type: 'base', key, tx, ty, layers, originSnapshot, lod, request });
    } catch {
      if (loadedTiles.get(key) === request) loadedTiles.delete(key);
    }
  }

  function flushOneQueuedTile(dt = 0.016) {
    // Smoothly ease newly mounted building tiles up from -2.2m -> 0m (kills jarring pop-in!)
    const riseStep = 1 - Math.exp(-5.8 * Math.min(0.05, Math.max(0.001, dt)));
    for (const t of loadedTiles.values()) {
      if (t.group && t.group.position.y < -0.005) {
        t.group.position.y += (0 - t.group.position.y) * riseStep;
        if (t.group.position.y > -0.01) t.group.position.y = 0;
      }
    }
    if (mountCooldown > 0) {
      mountCooldown -= dt;
      return;
    }
    while (pendingBuildQueue.length > 0) {
      let bestIdx = 0;
      if (pendingBuildQueue.length > 1 && anchorTx != null && anchorTy != null) {
        let bestDist = Infinity;
        for (let i = 0; i < pendingBuildQueue.length; i++) {
          const j = pendingBuildQueue[i];
          const d = Math.abs(j.tx - anchorTx) + Math.abs(j.ty - anchorTy) + (j.type === 'overture' ? 10 : j.type === 'promote' ? 6 : 0);
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
      }
      const job = pendingBuildQueue.splice(bestIdx, 1)[0];
      if (job.type === 'base' && loadedTiles.get(job.key) !== job.request) continue;
      if (job.originSnapshot !== activeOrigin || !wanted.has(job.key)) {
        if (job.type === 'base') loadedTiles.delete(job.key);
        continue;
      }
      if (job.type === 'overture') {
        // Defer heavy Overture detail swaps during fast sky-drop/flight so falling stays silky smooth!
        if (lastFlightSpeed > 16) continue;
        const cur = loadedTiles.get(job.key);
        if (!cur || !cur.group || cur.lod !== 0) continue;
        const upgraded = buildTile(job.tx, job.ty, job.layers, job.originSnapshot, 0, cur.ground);
        disposeTileGroup(cur.group);
        mountBuiltTile(job.key, job.tx, job.ty, upgraded, job.layers, false);
        mountCooldown = 0.24;
        return;
      }
      if (job.type === 'promote') {
        if (lastFlightSpeed > 22) continue;
        const cur = loadedTiles.get(job.key);
        if (!cur || !cur.group || cur.lod <= job.lod) continue;
        const rebuilt = buildTile(job.tx, job.ty, job.layers, job.originSnapshot, job.lod, cur.ground);
        disposeTileGroup(cur.group);
        mountBuiltTile(job.key, job.tx, job.ty, rebuilt, job.layers, job.lod > 0);
        if (job.lod === 0) triggerOvertureUpgrade(job.key, job.tx, job.ty, job.layers, job.originSnapshot);
        mountCooldown = 0.20;
        return;
      }
      const built = buildTile(job.tx, job.ty, job.layers, job.originSnapshot, job.lod);
      mountBuiltTile(job.key, job.tx, job.ty, built, job.layers, job.lod > 0);
      if (job.lod === 0) triggerOvertureUpgrade(job.key, job.tx, job.ty, job.layers, job.originSnapshot);
      mountCooldown = lastFlightSpeed > 16 ? 0.20 : 0.12;
      return;
    }
  }

  function pruneTiles(cx, cy, keepKey) {
    const evicted = evictTilesToBudget({
      loadedTiles, anchorTx: cx, anchorTy: cy, keepKey,
      preset: getPreset(), onDispose: disposeTileGroup
    });
    if (evicted) {
      rebuildColliderList();
      onTileBuiltRef.current?.({ evicted: true });
    }
  }

  function requestGrid(cx, cy, originSnapshot, keepKey) {
    wanted.clear();
    if (keepKey) wanted.add(keepKey);
    const centerLod = computeDesiredLod(cx, cy, cx, cy, lastFlightSpeed);
    ensureTile(cx, cy, originSnapshot, centerLod);
    for (let i = 0; i < GRID_OFFSETS.length; i += 2) {
      const tx = cx + GRID_OFFSETS[i];
      const ty = cy + GRID_OFFSETS[i + 1];
      wanted.add(`${tx},${ty}`);
      const lod = computeDesiredLod(tx, ty, cx, cy, lastFlightSpeed);
      ensureTile(tx, ty, originSnapshot, lod);
    }
    anchorTx = cx;
    anchorTy = cy;
    pruneTiles(cx, cy, keepKey);
  }

  function promoteNearestTile(cx, cy) {
    if (lastFlightSpeed > 35 || pendingBuildQueue.length > 0) return;
    for (const [key, t] of loadedTiles) {
      if (t.loading || !t.layers || !t.group) continue;
      const desired = computeDesiredLod(t.tx, t.ty, cx, cy, lastFlightSpeed);
      if (desired < t.lod) {
        pendingBuildQueue.push({ type: 'promote', key, tx: t.tx, ty: t.ty, layers: t.layers, originSnapshot: activeOrigin, lod: desired });
        return;
      }
    }
  }

  function clearTiles() {
    for (const t of loadedTiles.values()) {
      if (t.group) disposeTileGroup(t.group);
    }
    loadedTiles.clear();
    wanted.clear();
    pendingBuildQueue.length = 0;
    anchorTx = null;
    anchorTy = null;
    colliders.length = 0;
    roadSegments.length = 0;
    waterFeatures.length = 0;
    speedBumps.length = 0;
    roadRevision++;
    activeRoadSpawn = null;
    lastFlightSpeed = 0;
    mountCooldown = 0;
  }

  return {
    loadedTiles,
    wanted,
    get anchorTx() { return anchorTx; },
    get anchorTy() { return anchorTy; },
    get activeOrigin() { return activeOrigin; },
    set activeOrigin(v) { activeOrigin = v; },
    get activeRoadSpawn() { return activeRoadSpawn; },
    get roadRevision() { return roadRevision; },
    set lastFlightSpeed(v) { lastFlightSpeed = v; },
    ensureTile,
    flushOneQueuedTile,
    requestGrid,
    pruneTiles,
    promoteNearestTile,
    clearTiles,
    terminateWorkers() {
      for (const w of mvtWorkers) w.terminate();
      mvtWorkers.length = 0;
    }
  };
}
