import { sampleMappedWaterHeight } from './water-coverage.mjs';
// Live Real-Nigeria 3D World Tile Streamer (OpenFreeMap + Overture + Mapterhorn + Satellite).
// Split into live-tile-materials.mjs, live-tile-builder.mjs, live-tile-pool.mjs, and public update() (§1).

import * as THREE from 'three';
import { latLngToTile, localToLatLng, nigeriaBiomeAt } from './geo.mjs';
import { createRegionalSatelliteHorizon } from './satellite-ground.mjs';
import { computeDesiredLod } from './tile-lod.mjs';
import { QUALITY_PRESETS } from '../core/quality.mjs';
import { createLiveTileMaterials } from './live-tile-materials.mjs';
import { MVT_ZOOM, buildLiveTileGroup } from './live-tile-builder.mjs';
import { createLiveTilePool } from './live-tile-pool.mjs';
import { createSpeedBumpIndex, querySpeedBump } from './street-detail.mjs';

const LOOK_AHEAD_SEC = 26;
const LOOK_AHEAD_MAX_M = 3200;
const STREAM_INTERVAL = 0.30;

export function createLiveNigeriaTiles({ scene, elevation, getQuality } = {}) {
  let qualityGetter = getQuality || null;
  const getPreset = () => qualityGetter?.() || QUALITY_PRESETS.medium;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const materials = createLiveTileMaterials();
  const { waterUniforms, canopyUniforms, horizonGeo, horizonMat } = materials;

  // Continuous 58 km regional satellite horizon carpet + deep fallback base plane
  const horizonBase = new THREE.Mesh(horizonGeo, horizonMat);
  horizonBase.position.y = -6.0;
  horizonBase.receiveShadow = false;
  group.add(horizonBase);
  // Coastal lagoon & Atlantic sea-level PBR water plane (active in coastal states like Lagos/Rivers/Bayelsa/Calabar)
  horizonGeo.setAttribute('shoreData', new THREE.BufferAttribute(
    new Float32Array(horizonGeo.getAttribute('position').count * 2), 2));
  const coastalWaterPlane = new THREE.Mesh(horizonGeo, materials.waterMat);
  coastalWaterPlane.position.y = -0.18;
  coastalWaterPlane.receiveShadow = false;
  coastalWaterPlane.visible = false;
  group.add(coastalWaterPlane);
  const regionalHorizon = createRegionalSatelliteHorizon(group);

  const colliders = [];
  const roadSegments = [];
  const waterFeatures = [];
  const speedBumps = [];
  const busShelters = [];
  const waterGps = { lat: 0, lng: 0 };
  const terrainHeight = elevation.height;
  const onTileBuiltRef = { current: null };
  let photorealCovered = false;
  let buildingOpacity = 1.0;

  function syncBuildingMaterialFade(dt) {
    const target = photorealCovered ? 0.0 : 1.0;
    if (Math.abs(buildingOpacity - target) < 0.002) {
      buildingOpacity = target;
    } else {
      // ~0.4 s exponential opacity fade on shared building material instances (§5)
      buildingOpacity += (target - buildingOpacity) * (1 - Math.exp(-6.5 * Math.min(0.05, Math.max(0.001, dt))));
    }
    const fading = buildingOpacity < 0.995;
    const { wallMat, glassWallMat, roofMat } = materials;
    if (wallMat) {
      if (wallMat.transparent !== fading) { wallMat.transparent = fading; wallMat.needsUpdate = true; }
      wallMat.opacity = buildingOpacity;
      wallMat.depthWrite = buildingOpacity > 0.15;
    }
    if (roofMat) {
      if (roofMat.transparent !== fading) { roofMat.transparent = fading; roofMat.needsUpdate = true; }
      roofMat.opacity = buildingOpacity;
      roofMat.depthWrite = buildingOpacity > 0.15;
    }
    if (glassWallMat) {
      glassWallMat.opacity = 0.92 * buildingOpacity;
      glassWallMat.depthWrite = buildingOpacity > 0.15;
    }
  }

  function buildTile(tx, ty, layers, origin, lod = 0, residentGround = null) {
    return buildLiveTileGroup({
      tx, ty, layers, origin, lod,
      preset: getPreset(),
      elevation,
      materials,
      residentGround,
      suppressBuildings: photorealCovered
    });
  }

  const pool = createLiveTilePool({
    group,
    getPreset,
    buildTile,
    colliders,
    roadSegments,
    waterFeatures,
    speedBumps,
    busShelters,
    onTileBuiltRef
  });

  let streamTimer = 0;
  let leadTx = null;
  let leadTy = null;
  let leadMetres = 0;
  let lastHorizonY = -28.0;

  function resetStreamTelemetry() {
    leadTx = null;
    leadTy = null;
    leadMetres = 0;
    streamTimer = 0;
  }

  function activateRealNigeria(lat, lng, name = 'Nigeria') {
    materials.ensureTileNormalMaps?.();
    pool.clearTiles();
    resetStreamTelemetry();
    const nextOrigin = { lat, lng, name };
    pool.activeOrigin = nextOrigin;
    const biome = nigeriaBiomeAt(lat);
    horizonMat.color.setHex(biome.ground);
    // Only show sea-level lagoon/ocean fallback over Lagos Lagoon, Five Cowries Creek & VI/Lekki coast (never flood inland Oshodi/Ikeja!)
    coastalWaterPlane.visible = (lat >= 6.36 && lat <= 6.548 && lng >= 3.385 && lng <= 3.58);
    coastalWaterPlane.position.set(0, -0.18, 0);
    regionalHorizon.updateForOrigin(nextOrigin);
    group.visible = true;
    const { tx, ty } = latLngToTile(lat, lng, MVT_ZOOM);
    pool.requestGrid(tx, ty, nextOrigin, `${tx},${ty}`);
  }

  function deactivate() {
    pool.clearTiles();
    resetStreamTelemetry();
    regionalHorizon.clear();
    group.visible = false;
  }

  let _lastSX = 1e9, _lastSZ = 1e9;
  function update(dt, playerPos, playerVel, sunIntensity = 2.35) {
    if (!group.visible) return;
    waterUniforms.uTime.value += dt;
    waterUniforms.uDaylight.value = THREE.MathUtils.smoothstep(sunIntensity, 0.2, 1.5);
    const vx = playerVel?.x ?? 0;
    const vz = playerVel?.z ?? 0;
    const speed = Math.hypot(vx, vz);
    pool.lastFlightSpeed = speed;
    pool.flushOneQueuedTile(dt);
    // smoothed: skip stream math + horizon moves when the player is nearly still
    const _moved = Math.hypot(playerPos.x - _lastSX, playerPos.z - _lastSZ);
    if (_moved < 2 && streamTimer > 0.15) { streamTimer -= dt; return; }
    _lastSX = playerPos.x; _lastSZ = playerPos.z;
    horizonBase.position.set(playerPos.x, lastHorizonY, playerPos.z);
    if (coastalWaterPlane.visible) coastalWaterPlane.position.set(playerPos.x, -0.18, playerPos.z);
    streamTimer -= dt;
    if (streamTimer > 0) return;

    streamTimer = speed > 100 ? 0.08 : speed > 35 ? 0.14 : STREAM_INTERVAL;

    let aheadX = playerPos.x;
    let aheadZ = playerPos.z;
    if (speed > 12) {
      const lead = Math.min(LOOK_AHEAD_SEC * speed, LOOK_AHEAD_MAX_M) / speed;
      aheadX += vx * lead;
      aheadZ += vz * lead;
    }

    const activeOrigin = pool.activeOrigin;
    const here = localToLatLng(playerPos.x, playerPos.z, activeOrigin);
    const localGroundY = elevation.height(playerPos.x, playerPos.z);
    lastHorizonY = Math.min(-24.0, localGroundY - 32.0);
    horizonBase.position.set(playerPos.x, lastHorizonY, playerPos.z);
    if (coastalWaterPlane.visible) coastalWaterPlane.position.set(playerPos.x, -0.18, playerPos.z);
    regionalHorizon.updateForPosition(activeOrigin, here.lat, here.lng, localGroundY);

    const hereTile = latLngToTile(here.lat, here.lng, MVT_ZOOM);
    const hereKey = `${hereTile.tx},${hereTile.ty}`;
    const ahead = localToLatLng(aheadX, aheadZ, activeOrigin);
    const leadTile = latLngToTile(ahead.lat, ahead.lng, MVT_ZOOM);
    leadTx = leadTile.tx;
    leadTy = leadTile.ty;
    leadMetres = Math.hypot(aheadX - playerPos.x, aheadZ - playerPos.z);

    if (hereTile.tx !== pool.anchorTx || hereTile.ty !== pool.anchorTy) {
      pool.requestGrid(hereTile.tx, hereTile.ty, activeOrigin, hereKey);
    } else if (!pool.loadedTiles.has(hereKey)) {
      pool.ensureTile(hereTile.tx, hereTile.ty, activeOrigin, computeDesiredLod(hereTile.tx, hereTile.ty, hereTile.tx, hereTile.ty, speed));
    } else if (playerPos.y - localGroundY < 90) {
      pool.promoteNearestTile(hereTile.tx, hereTile.ty);
    }

    // Look ahead with spare residency only. Braking never shifts the loaded
    // neighbourhood backward or discards tiles already around the player.
    const preset = getPreset();
    if (pool.loadedTiles.size < preset.maxResidentTiles
      && Math.max(Math.abs(leadTile.tx - hereTile.tx), Math.abs(leadTile.ty - hereTile.ty)) <= preset.pruneRadius
      && !pool.loadedTiles.has(`${leadTx},${leadTy}`)) {
      pool.wanted.add(`${leadTx},${leadTy}`);
      pool.ensureTile(leadTx, leadTy, activeOrigin, 2);
    }
  }

  // Speed-bump index is rebuilt lazily only when tile residency changes.
  let bumpIndex = new Map();
  let bumpRevision = -1;
  function speedBumpAt(x, z) {
    if (!group.visible) return null;
    if (bumpRevision !== pool.roadRevision) {
      bumpRevision = pool.roadRevision;
      bumpIndex = createSpeedBumpIndex(speedBumps);
    }
    return querySpeedBump(bumpIndex, x, z);
  }

  function waterSurfaceAt(x, z) {
    if (!group.visible || !pool.activeOrigin) return -Infinity;
    const mapped = sampleMappedWaterHeight(waterFeatures, x, z);
    if (Number.isFinite(mapped)) return mapped;
    if (!coastalWaterPlane.visible) return -Infinity;
    localToLatLng(x, z, pool.activeOrigin, waterGps);
    const coastal = waterGps.lat >= 6.36 && waterGps.lat <= 6.548
      && waterGps.lng >= 3.385 && waterGps.lng <= 3.58;
    return coastal && terrainHeight(x, z) <= 0.45 ? coastalWaterPlane.position.y : -Infinity;
  }

  return {
    group,
    colliders,
    roadSegments,
    speedBumps,
    busShelters,
    speedBumpAt,
    waterSurfaceAt,
    isWaterAt(x, z) { return Number.isFinite(waterSurfaceAt(x, z)); },
    get roadRevision() { return pool.roadRevision; },
    materials,
    activateRealNigeria,
    warmRoute(points) {
      if (!pool.activeOrigin || !group.visible) return;
      const preset = getPreset();
      for (const point of points) {
        const { tx, ty } = latLngToTile(point.lat, point.lng, MVT_ZOOM);
        const key = `${tx},${ty}`;
        if (pool.wanted.size >= preset.maxResidentTiles) break;
        if (pool.wanted.has(key) || Math.max(Math.abs(tx - pool.anchorTx), Math.abs(ty - pool.anchorTy)) > preset.pruneRadius) continue;
        pool.wanted.add(key);
        pool.ensureTile(tx, ty, pool.activeOrigin, 1);
      }
    },
    deactivate,
    setQualityGetter(fn) { qualityGetter = fn; },
    applyQualityBudget() {
      if (group.visible && pool.anchorTx !== null && pool.anchorTy !== null) {
        pool.pruneTiles(pool.anchorTx, pool.anchorTy, `${pool.anchorTx},${pool.anchorTy}`);
      }
    },
    setSeasonLush(v) {
      canopyUniforms.uSeasonLush.value = Math.max(0, Math.min(1, Number(v) || 0));
    },
    setPhotorealCoverage(covered, dt = 0.016) {
      photorealCovered = Boolean(covered);
      syncBuildingMaterialFade(dt);
    },
    setOnTileBuilt(cb) { onTileBuiltRef.current = cb; },
    getActiveRoadSpawn: () => pool.activeRoadSpawn,
    getAllRoadSpots() {
      const out = [];
      for (const t of pool.loadedTiles.values()) {
        if (t.roadSpots) for (let i = 0; i < t.roadSpots.length; i++) out.push(t.roadSpots[i]);
      }
      return out;
    },
    getStats() {
      let buildings = 0, roads = 0, tiles = 0, lod0 = 0, lod1 = 0, lod2 = 0, totalBytes = 0;
      for (const t of pool.loadedTiles.values()) {
        if (!t.loading) {
          tiles++;
          buildings += t.buildingCount || 0;
          roads += t.roadCount || 0;
          totalBytes += t.bytes || 0;
          if (t.lod === 0) lod0++;
          else if (t.lod === 1) lod1++;
          else lod2++;
        }
      }
      const preset = getPreset();
      return {
        active: group.visible,
        tiles,
        maxTiles: preset.maxResidentTiles,
        lod0, lod1, lod2,
        buildings,
        roads,
        memMB: totalBytes / (1024 * 1024),
        quality: preset.id,
        origin: pool.activeOrigin,
        anchor: pool.anchorTx === null ? null : `${pool.anchorTx},${pool.anchorTy}`,
        lead: leadTx === null ? null : `${leadTx},${leadTy}`,
        leadMetres: Math.round(leadMetres),
        pending: pool.loadedTiles.size - tiles
      };
    },
    update,
    dispose() {
      pool.clearTiles();
      pool.terminateWorkers();
      scene.remove(group);
    }
  };
}
