// 3-Tier Distance LOD Policy, Strict LRU Memory Budget & Geometry Memory Estimator
// for Real-World OpenMapTiles / Overture Vector Tile Streaming.
//
// LOD 0 (dist 0, cruise/walk): Exact polygon footprints + Overture upgrade + full roads + trees
// LOD 1 (dist 1, or fast flight): Fast BoxGeometry buildings + main/local roads + half trees
// LOD 2 (dist >= 2, or supersonic > 220 m/s): Tallest skyline massing + arterial roads + 0 trees

export function computeDesiredLod(tx, ty, anchorTx, anchorTy, flightSpeed = 0) {
  const dist = Math.max(Math.abs(tx - anchorTx), Math.abs(ty - anchorTy));
  if (flightSpeed > 220) return 2;
  if (flightSpeed > 130) return Math.max(1, Math.min(2, dist));
  if (dist === 0) return 0;
  if (dist === 1) return 1;
  return 2;
}

export function getLodLimits(lod, preset) {
  if (lod === 0) {
    return {
      maxBuildings: preset.lod0Buildings,
      exactPolygons: true,
      maxRoads: preset.maxRoadsPerTile,
      arterialRoadsOnly: false,
      maxTrees: preset.maxTreesPerTile,
      allowOverture: preset.enableOverture,
      minFootprintM: 2.2
    };
  }
  if (lod === 1) {
    return {
      maxBuildings: preset.lod1Buildings,
      exactPolygons: false,
      maxRoads: Math.round(preset.maxRoadsPerTile * 0.65),
      arterialRoadsOnly: false,
      maxTrees: Math.round(preset.maxTreesPerTile * 0.45),
      allowOverture: false,
      minFootprintM: 3.2
    };
  }
  return {
    maxBuildings: preset.lod2Buildings,
    exactPolygons: false,
    maxRoads: Math.round(preset.maxRoadsPerTile * 0.35),
    arterialRoadsOnly: true,
    maxTrees: 0,
    allowOverture: false,
    minFootprintM: 5.0
  };
}

/** Sums exact BufferAttribute + index byte lengths for a tile Group (for memory profiling). */
export function estimateTileBytes(tileGroup) {
  if (!tileGroup) return 0;
  let bytes = 0;
  tileGroup.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const attrs = o.geometry.attributes;
    for (const k in attrs) {
      if (attrs[k]?.array) bytes += attrs[k].array.byteLength;
    }
    if (o.geometry.index?.array) bytes += o.geometry.index.array.byteLength;
  });
  return bytes;
}

/**
 * Enforces both spatial prune radius AND strict maxResidentTiles LRU memory cap.
 * Evicts farthest/oldest tiles first, never evicting `keepKey`.
 */
export function evictTilesToBudget({ loadedTiles, anchorTx, anchorTy, keepKey, preset, onDispose }) {
  let evicted = false;

  // 1. Spatial distance prune
  for (const [key, t] of loadedTiles) {
    if (key === keepKey) continue;
    if (Math.max(Math.abs(t.tx - anchorTx), Math.abs(t.ty - anchorTy)) > preset.pruneRadius) {
      if (t.group) onDispose(t.group);
      loadedTiles.delete(key);
      evicted = true;
    }
  }

  // 2. Strict resident tile count cap (LRU + farthest-first)
  if (loadedTiles.size > preset.maxResidentTiles) {
    const candidates = [];
    for (const [key, t] of loadedTiles) {
      if (key === keepKey) continue;
      const dist = Math.max(Math.abs(t.tx - anchorTx), Math.abs(t.ty - anchorTy));
      candidates.push({ key, t, dist, lastUsed: t.lastUsed || 0 });
    }
    candidates.sort((a, b) => (b.dist - a.dist) || (a.lastUsed - b.lastUsed));
    let excess = loadedTiles.size - preset.maxResidentTiles;
    for (let i = 0; i < candidates.length && excess > 0; i++) {
      const { key, t } = candidates[i];
      if (t.group) onDispose(t.group);
      loadedTiles.delete(key);
      excess--;
      evicted = true;
    }
  }

  return evicted;
}
