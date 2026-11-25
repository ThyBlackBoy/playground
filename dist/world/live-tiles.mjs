// Live Real-Nigeria 3D World Tile Streamer (OpenFreeMap + Overture + Mapterhorn + Satellite).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { latLngToTile, tileToBounds, latLngToLocal, localToLatLng, nigeriaBiomeAt } from './geo.mjs';
import { getLagosDistrictAt, LAGOS_STYLE_PALETTES } from './lagos-districts.mjs';
import { getRegionalArchitectureAt } from './state-architecture.mjs';
import { decodeMvt } from './mvt.mjs';
import { hash3, mulberry32 } from './terrain.mjs';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { getBuildingFacadeTexture, getBuildingBumpTexture, getBuildingRoughnessTexture, getBuildingAOTex, getGlassTowerTexture, getRoofTexture, getRoofBumpTexture, getRoofRoughnessTexture, getRoadTexture, getRoadRoughnessTexture, applyBuildingBoxUVs } from './textures.mjs';
import { buildExactPolygonBuilding, appendConnectedRoadSegment } from './real-geometry.mjs';
import { buildSatelliteGroundMesh, createRegionalSatelliteHorizon } from './satellite-ground.mjs';
import { appendRoadLinedInfillBuildings } from './building-infill.mjs';
import { appendBuildingRoofDetails, appendTileVegetation } from './building-details.mjs';
import { computeDesiredLod, getLodLimits, estimateTileBytes, evictTilesToBudget } from './tile-lod.mjs';
import { QUALITY_PRESETS } from '../core/quality.mjs';

const MVT_ZOOM = 14;
const PLANET_TILEJSON = 'https://tiles.openfreemap.org/planet';

// Look-ahead streaming: the 3×3 grid chases the point the player will be at in ~26 s,
// so an 84 m/s Sonic Power-Boost flight across Lagos→Ibadan never outruns the geometry.
const LOOK_AHEAD_SEC = 26;
const LOOK_AHEAD_MAX_M = 3200; // cap so a long boost cannot drag the grid off the biome
const STREAM_INTERVAL = 0.30; // re-evaluate ~3×/s, keeping the frame loop allocation-free
const GRID_OFFSETS = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1]; // 8 neighbours, flat
const ROAD_WIDTH = {
  motorway: 12.0,
  trunk: 10.5,
  primary: 9.5,
  secondary: 8.2,
  tertiary: 7.2,
  minor: 6.0,
  service: 4.5,
  path: 2.8
};

function paintGeo(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.uv) {
    const cnt = nonIdx.attributes.position.count;
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  const col = new THREE.Color(hex);
  const count = nonIdx.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 3) {
    arr[i] = col.r;
    arr[i + 1] = col.g;
    arr[i + 2] = col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return nonIdx;
}

export function createLiveNigeriaTiles({ scene, elevation, getQuality } = {}) {
  let qualityGetter = getQuality || null;
  const getPreset = () => qualityGetter?.() || QUALITY_PRESETS.medium;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const liveTexLoader = new THREE.TextureLoader();
  const loadTilePbr = (file, rep = 2) => {
    const t = liveTexLoader.load(new URL(`../assets/textures/${file}`, import.meta.url).href);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = 8;
    return t;
  };
  const wallPlasterNor = loadTilePbr('wall_plaster_nor.jpg', 2);
  const roofZincDiff = loadTilePbr('roof_zinc_diff.jpg', 2);
  roofZincDiff.colorSpace = THREE.SRGBColorSpace;
  const roofZincNor = loadTilePbr('roof_zinc_nor.jpg', 2);
  const liveAsphaltNor = loadTilePbr('asphalt_nor.jpg', 1);

  const wallMat = createToonRimMaterial('streetWall', { color: 0xffffff, vertexColors: true, rimAlpha: 0.048, map: getBuildingFacadeTexture(), roughnessMap: getBuildingRoughnessTexture(), aoMap: getBuildingAOTex() });
  wallMat.normalMap = wallPlasterNor;
  wallMat.normalScale = new THREE.Vector2(0.55, 0.55);
  const glassWallMat = createToonRimMaterial('lagosGlassTower', { color: 0xffffff, vertexColors: true, rimAlpha: 0.032, map: getGlassTowerTexture() });
  glassWallMat.roughness = 0.08;
  glassWallMat.metalness = 0.76;
  glassWallMat.envMapIntensity = 2.0;
  const roofMat = createToonRimMaterial('streetRoof', { color: 0xffffff, vertexColors: true, rimAlpha: 0.055, map: roofZincDiff, roughnessMap: getRoofRoughnessTexture() });
  roofMat.normalMap = roofZincNor;
  roofMat.normalScale = new THREE.Vector2(0.75, 0.75);
  const roadMat = createToonRimMaterial('streetRoad', { color: 0xffffff, vertexColors: true, rimAlpha: 0.025, map: getRoadTexture(), roughnessMap: getRoadRoughnessTexture() });
  roadMat.normalMap = liveAsphaltNor;
  roadMat.normalScale = new THREE.Vector2(0.6, 0.6);
  roadMat.polygonOffset = true;
  roadMat.polygonOffsetFactor = -2;
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = createToonRimMaterial('vehGlass', { color: 0x1b5c7a, rimAlpha: 0.014 });
  waterMat.roughness = 0.06;
  waterMat.metalness = 0.35;
  waterMat.envMapIntensity = 2.0;
  waterMat.polygonOffset = true;
  waterMat.polygonOffsetFactor = -3;
  waterMat.polygonOffsetUnits = -3;
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nvarying vec3 vWaterPos;')
      .replace(
        '#include <dithering_fragment>',
        `vec3 wV = normalize(vViewPosition);
         vec3 wN = normalize(vNormal);
         float r1 = sin(vWaterPos.x * 0.055 + uWaterTime * 1.35) * cos(vWaterPos.z * 0.044 - uWaterTime * 0.95);
         float r2 = sin((vWaterPos.x - vWaterPos.z) * 0.14 + uWaterTime * 2.15);
         float r3 = cos((vWaterPos.x * 0.27 + vWaterPos.z * 0.21) - uWaterTime * 2.85);
         vec3 ripN = normalize(wN + vec3((r1 * 0.055 + r3 * 0.025), 0.0, (r2 * 0.055 - r3 * 0.025)));
         float ndvW = clamp(dot(ripN, wV), 0.0, 1.0);
         float fresW = pow(1.0 - ndvW, 3.0);
         float swell = 0.5 + 0.5 * sin(vWaterPos.x * 0.018 + vWaterPos.z * 0.014 + uWaterTime * 0.65);
         float coastalBand = 0.5 + 0.5 * sin(vWaterPos.x * 0.008 - vWaterPos.z * 0.009);
         vec3 deepOcean = vec3(0.03, 0.17, 0.29);
         vec3 lagoonTeal = vec3(0.07, 0.36, 0.46);
         vec3 shallowTurquoise = vec3(0.14, 0.52, 0.58);
         vec3 waterCol = mix(deepOcean, lagoonTeal, swell);
         waterCol = mix(waterCol, shallowTurquoise, coastalBand * 0.38);
         vec3 skyRefl = mix(vec3(0.50, 0.74, 0.92), vec3(0.98, 0.88, 0.72), fresW * 0.55);
         vec3 sunTrackDir = normalize(vec3(0.45, 0.42, 0.78));
         float sunTight = pow(max(dot(reflect(-wV, ripN), sunTrackDir), 0.0), 48.0);
         float sunBroad = pow(max(dot(reflect(-wV, ripN), sunTrackDir), 0.0), 10.0);
         float foamCrest = smoothstep(0.76, 0.96, 0.5 + 0.5 * (r1 * 0.55 + r2 * 0.45)) * 0.22;
         vec3 finalWater = mix(waterCol, skyRefl, clamp(fresW * 0.78, 0.0, 0.76));
         finalWater += vec3(0.92, 0.96, 0.98) * foamCrest;
         finalWater += vec3(1.0, 0.93, 0.76) * (sunTight * 0.78 + sunBroad * 0.16);
         gl_FragColor.rgb = finalWater;
         #include <dithering_fragment>`
      );
  };
  waterMat.customProgramCacheKey = () => 'lagoon-water-pbr';
  const trunkMat = createToonRimMaterial('trunk', { color: PALETTE.earthWet, rimAlpha: 0.055 });
  const canopyMat = createToonRimMaterial('canopy', { color: PALETTE.foliageMid, rimAlpha: 0.055 });
  const canopyUniforms = { uSeasonLush: { value: 1.0 } };
  const prevCanopyCompile = canopyMat.onBeforeCompile;
  canopyMat.onBeforeCompile = (shader, r) => {
    prevCanopyCompile?.(shader, r);
    shader.uniforms.uWindTime = waterUniforms.uTime;
    shader.uniforms.uSeasonLush = canopyUniforms.uSeasonLush;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uSeasonLush;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float swayH = max(0.0, transformed.y - 1.2);
        // Live seasonal foliage fullness: lush full crown in rainy season, lean dry crown in harmattan!
        float crownScale = mix(0.68, 1.18, clamp(uSeasonLush, 0.0, 1.0));
        transformed.y = 1.2 + swayH * crownScale;
        transformed.x += sin(uWindTime * 2.1 + position.z * 0.8) * swayH * 0.055;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSeasonLush;')
      .replace('#include <dithering_fragment>', `
        vec3 dryTint = vec3(0.76, 0.62, 0.34);
        vec3 lushTint = vec3(0.24, 0.64, 0.30);
        gl_FragColor.rgb = mix(gl_FragColor.rgb * dryTint * 1.45, gl_FragColor.rgb * lushTint * 1.55, clamp(uSeasonLush, 0.0, 1.0));
        #include <dithering_fragment>`);
  };
  canopyMat.customProgramCacheKey = () => 'seasonal-canopy-wind';

  // Continuous 58 km regional satellite horizon carpet + deep fallback base plane
  const horizonGeo = new THREE.PlaneGeometry(36000, 36000).rotateX(-Math.PI * 0.5);
  const horizonMat = new THREE.MeshToonMaterial({ color: 0x2b6da8 });
  const horizonBase = new THREE.Mesh(horizonGeo, horizonMat);
  horizonBase.position.y = -6.0;
  horizonBase.receiveShadow = false;
  group.add(horizonBase);
  const regionalHorizon = createRegionalSatelliteHorizon(group);

  let tileUrlTemplate = null;
  let templatePromise = null;
  const loadedTiles = new Map(); // key -> { tx, ty, group, colliders, roadSpots, buildingCount, roadCount }
  const wanted = new Set(); // tile keys the look-ahead grid currently wants resident
  const pendingBuildQueue = []; // Time-sliced 1-tile-per-frame mount queue (eliminates mid-flight stutters!)
  let streamTimer = 0;

  // 2-worker background CPU pool for zero-stutter MVT fetching, decoding & LRU caching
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
      return fetch(url)
        .then((r) => (r.status === 204 ? null : r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((ab) => (ab ? decodeMvt(new Uint8Array(ab), layerNames) : null));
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
  // Last lead decision, surfaced read-only by getStats() so the headless probe can watch the grid
  // chase the flight path. Scalars only — nothing here is allocated inside the frame loop.
  let leadTx = null;
  let leadTy = null;
  let leadMetres = 0;
  let lastFlightSpeed = 0;
  const colliders = [];
  let activeOrigin = { lat: 6.6018, lng: 3.3515 };
  let activeRoadSpawn = null;
  let onTileBuilt = null;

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
    colliders.length = 0;
    for (const t of loadedTiles.values()) {
      if (t.colliders) {
        for (let i = 0; i < t.colliders.length; i++) colliders.push(t.colliders[i]);
      }
    }
  }

  function tileCoordToLocal(px, py, extent, bounds, origin) {
    const u = px / extent;
    const v = py / extent;
    const lng = bounds.west + u * (bounds.east - bounds.west);
    const lat = bounds.north - v * (bounds.north - bounds.south);
    return latLngToLocal(lat, lng, origin);
  }

  function buildTileGroup(tx, ty, layers, origin, lod = 0) {
    const preset = getPreset();
    const limits = getLodLimits(lod, preset);
    const tileGroup = new THREE.Group();
    const bounds = tileToBounds(tx, ty, MVT_ZOOM);
    const biome = nigeriaBiomeAt((bounds.north + bounds.south) * 0.5);
    const tileColliders = [];
    const roadSpots = [];

    // 1. Real Satellite-Draped Mapterhorn 3D Ground Surface (LOD-scaled mesh tessellation)
    tileGroup.add(buildSatelliteGroundMesh({
      z: MVT_ZOOM, tx, ty, bounds, origin, elevation, biome,
      segs: lod === 0 ? 24 : lod === 1 ? 16 : 8
    }));

    // 2. Real OSM/OpenFreeMap Buildings (district-aware Lagos glass towers, modern duplexes & regional walls)
    const bLayer = layers.building;
    const wallGeos = [];
    const glassGeos = [];
    const roofGeos = [];
    let bCount = 0;
    const tileLat = (bounds.north + bounds.south) * 0.5;
    const tileLng = (bounds.west + bounds.east) * 0.5;
    const lagosDist = getLagosDistrictAt(tileLat, tileLng);
    const lagosPal = lagosDist ? LAGOS_STYLE_PALETTES[lagosDist.style] : null;
    const regArch = getRegionalArchitectureAt(tileLat, tileLng);
    const wallPal = lagosPal ? lagosPal.walls : regArch.walls;
    const roofPal = lagosPal ? lagosPal.roofs : regArch.roofs;
    const glassThreshold = lagosPal ? lagosPal.glassMinHeight : regArch.glassMinHeight;

    if (bLayer && bLayer.features.length > 0) {
      const ext = bLayer.extent || 4096;
      const candidates = [];
      for (const f of bLayer.features) {
        const hRaw = Number(f.props.render_height || f.props.height || 0);
        for (const ring of f.paths) {
          if (ring.length < 6) continue;
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          const pts = [];
          for (let i = 0; i < ring.length; i += 2) {
            const pt = tileCoordToLocal(ring[i], ring[i + 1], ext, bounds, origin);
            pts.push(pt);
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.z < minZ) minZ = pt.z;
            if (pt.z > maxZ) maxZ = pt.z;
          }
          const w = maxX - minX;
          const d = maxZ - minZ;
          if (w < limits.minFootprintM || d < limits.minFootprintM || w > 160 || d > 160) continue;
          const cx = (minX + maxX) * 0.5;
          const cz = (minZ + maxZ) * 0.5;
          candidates.push({ cx, cz, w, d, pts, hRaw, area: w * d, dist: Math.hypot(cx, cz) });
        }
      }
      if (lod === 2) candidates.sort((a, b) => (b.hRaw * 20 + b.area) - (a.hRaw * 20 + a.area));
      else candidates.sort((a, b) => a.dist - b.dist);
      const limit = Math.min(candidates.length, limits.maxBuildings);

      for (let i = 0; i < limit; i++) {
        const c = candidates[i];
        const gy = elevation.height(c.cx, c.cz);
        const h = Math.max(3.8, Math.min(85, c.hRaw > 1 ? c.hRaw : 4.5 + ((i * 7) % 5) * 1.4));
        const isGlass = h >= glassThreshold;
        const wallHex = isGlass ? 0xffffff : wallPal[i % wallPal.length];
        const roofHex = roofPal[i % roofPal.length];

        // LOD0: exact OSM/Overture polygons; LOD1/LOD2: ultra-fast BoxGeometry massing
        const poly = limits.exactPolygons && c.pts.length <= 28 ? buildExactPolygonBuilding(c.pts, gy, h, wallHex, roofHex) : null;
        const pitched = appendBuildingRoofDetails({
          cx: c.cx, cz: c.cz, w: c.w, d: c.d, gy, h, roofHex, wallHex,
          seedIdx: i, isLod0: lod === 0, isNorthSahel: tileLat >= 10.6, wallGeos, roofGeos
        });
        if (poly) {
          if (isGlass) glassGeos.push(poly.wallGeo);
          else wallGeos.push(poly.wallGeo);
          if (!pitched) roofGeos.push(poly.roofGeo);
        } else {
          const box = applyBuildingBoxUVs(new THREE.BoxGeometry(c.w, h, c.d), c.w, h, c.d);
          box.translate(c.cx, gy + h * 0.5 - 0.4, c.cz);
          if (isGlass) glassGeos.push(paintGeo(box, 0xffffff));
          else wallGeos.push(paintGeo(box, wallHex));
          if (!pitched) {
            const cap = new THREE.BoxGeometry(c.w + 0.4, 0.55, c.d + 0.4);
            cap.translate(c.cx, gy + h - 0.15, c.cz);
            roofGeos.push(paintGeo(cap, roofHex));
          }
        }

        tileColliders.push({
          minX: c.cx - c.w * 0.5,
          maxX: c.cx + c.w * 0.5,
          minZ: c.cz - c.d * 0.5,
          maxZ: c.cz + c.d * 0.5,
          maxY: gy + h
        });
        bCount++;
      }
    }

    // 2B. Real Connected Ash-Grey Roads & Bridges (collected before building merge for street-lined OSM gap infill!)
    const rLayer = layers.transportation;
    const roadGeos = [];
    const roadSegments = [];
    const junctionSet = new Set();
    let roadCount = 0;
    if (rLayer && rLayer.features.length > 0) {
      const ext = rLayer.extent || 4096;
      for (const f of rLayer.features) {
        const cls = f.props.class || 'minor';
        if (cls === 'ferry' || cls === 'rail' || cls === 'transit') continue;
        if (limits.arterialRoadsOnly && cls !== 'motorway' && cls !== 'trunk' && cls !== 'primary' && cls !== 'secondary') continue;
        const rw = ROAD_WIDTH[cls] || 6.0;
        const isBridge = f.props.brunnel === 'bridge';
        const isExpressway = cls === 'motorway' || cls === 'trunk';
        // Staggered hierarchy lift prevents Z-fighting where highways cross secondary/minor streets!
        const lift = isBridge
          ? 5.6
          : cls === 'motorway' ? 0.58
          : cls === 'trunk' ? 0.54
          : cls === 'primary' ? 0.50
          : cls === 'secondary' ? 0.46
          : cls === 'tertiary' ? 0.42
          : cls === 'minor' ? 0.38 : 0.34;

        for (const line of f.paths) {
          for (let i = 0; i < line.length - 2 && roadCount < limits.maxRoads; i += 2) {
            const rawP1 = tileCoordToLocal(line[i], line[i + 1], ext, bounds, origin);
            const rawP2 = tileCoordToLocal(line[i + 2], line[i + 3], ext, bounds, origin);
            const segDist = Math.hypot(rawP2.x - rawP1.x, rawP2.z - rawP1.z);
            if (segDist < 1.2) continue;

            // Subdivide long segments (> 22 m) so roads smoothly hug 3D Nigerian hills & valleys!
            const steps = segDist > 22 ? Math.min(6, Math.ceil(segDist / 22)) : 1;
            for (let s = 0; s < steps && roadCount < limits.maxRoads; s++) {
              const t0 = s / steps;
              const t1 = (s + 1) / steps;
              const p1 = s === 0 ? rawP1 : { x: rawP1.x + (rawP2.x - rawP1.x) * t0, z: rawP1.z + (rawP2.z - rawP1.z) * t0 };
              const p2 = s === steps - 1 ? rawP2 : { x: rawP1.x + (rawP2.x - rawP1.x) * t1, z: rawP1.z + (rawP2.z - rawP1.z) * t1 };
              const y1 = elevation.height(p1.x, p1.z) + lift;
              const y2 = elevation.height(p2.x, p2.z) + lift;
              const mx = (p1.x + p2.x) * 0.5;
              const mz = (p1.z + p2.z) * 0.5;
              const my = (y1 + y2) * 0.5;

              if (appendConnectedRoadSegment({ p1, p2, rw, y1, y2, my, isBridge, isExpressway, roadCount, roadGeos, junctionSet })) {
                roadCount++;
                if (s === 0) roadSegments.push({ x1: rawP1.x, z1: rawP1.z, x2: rawP2.x, z2: rawP2.z, rw, isBridge });
                if (roadSpots.length < 40 && Math.hypot(mx, mz) < 280) {
                  roadSpots.push({ x: mx, y: my + 0.1, z: mz, yaw: Math.atan2(p2.x - p1.x, p2.z - p1.z) });
                }
              }
            }
          }
        }
      }
    }
    if (roadGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(roadGeos, false), roadMat);
      m.receiveShadow = true;
      tileGroup.add(m);
    }

    // 3. Real Water Polygons (Lagos Lagoon, Atlantic Ocean, River Niger/Benue)
    const wLayer = layers.water;
    const waterGeos = [];
    const waterBoxes = [];
    if (wLayer && wLayer.features.length > 0) {
      const ext = wLayer.extent || 4096;
      for (const f of wLayer.features) {
        for (const ring of f.paths) {
          if (ring.length < 6) continue;
          const shapePts = [];
          let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
          for (let i = 0; i < ring.length; i += 2) {
            const pt = tileCoordToLocal(ring[i], ring[i + 1], ext, bounds, origin);
            shapePts.push(new THREE.Vector2(pt.x, -pt.z));
            if (pt.x < wMinX) wMinX = pt.x; if (pt.x > wMaxX) wMaxX = pt.x;
            if (pt.z < wMinZ) wMinZ = pt.z; if (pt.z > wMaxZ) wMaxZ = pt.z;
          }
          if (shapePts.length < 3) continue;
          waterBoxes.push({ minX: wMinX, maxX: wMaxX, minZ: wMinZ, maxZ: wMaxZ });
          try {
            const shape = new THREE.Shape(shapePts);
            const sGeo = new THREE.ShapeGeometry(shape);
            sGeo.deleteAttribute('uv');
            sGeo.rotateX(-Math.PI * 0.5);
            const wy = elevation.height(shapePts[0].x, -shapePts[0].y) + 0.08;
            sGeo.translate(0, wy + 0.55, 0);
            waterGeos.push(sGeo);
          } catch {
            // Skip degenerate self-intersecting rings
          }
        }
      }
    }
    if (waterGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(waterGeos, false), waterMat);
      m.receiveShadow = true;
      tileGroup.add(m);
    }

    // 3B. Road-lined fallback infill ONLY if both OSM & Overture had sparse buildings (e.g. offline)
    bCount += appendRoadLinedInfillBuildings({
      tx, ty, roadSegments, waterBoxes, tileColliders,
      wallGeos, glassGeos, roofGeos, elevation,
      wallPal, roofPal,
      glassThreshold, lagosDist, existingCount: bCount
    });

    const castsShadow = lod === 0;
    if (wallGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(wallGeos, false), wallMat);
      m.castShadow = castsShadow;
      m.receiveShadow = true;
      tileGroup.add(m);
    }
    if (glassGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(glassGeos, false), glassWallMat);
      m.castShadow = castsShadow;
      m.receiveShadow = true;
      tileGroup.add(m);
    }
    if (roofGeos.length > 0) {
      const m = new THREE.Mesh(mergeGeometries(roofGeos, false), roofMat);
      m.castShadow = castsShadow;
      m.receiveShadow = true;
      tileGroup.add(m);
    }

    // 5. Park/Landcover-Weighted Wind-Animated Nigerian Trees (skipped at LOD2)
    appendTileVegetation({
      tx, ty, layers, bounds, origin, elevation, biome, lagosDist,
      tileColliders, tileCoordToLocal, trunkMat, canopyMat, maxTrees: limits.maxTrees, tileGroup
    });

    return { tileGroup, tileColliders, roadSpots, bCount, roadCount, lod, bytes: estimateTileBytes(tileGroup) };
  }

  function mountBuiltTile(key, tx, ty, built, layers, originSnapshot, keepLayers) {
    group.add(built.tileGroup);
    loadedTiles.set(key, {
      tx, ty,
      lod: built.lod,
      bytes: built.bytes,
      lastUsed: performance.now(),
      layers: keepLayers ? layers : null,
      group: built.tileGroup,
      colliders: built.tileColliders,
      roadSpots: built.roadSpots,
      buildingCount: built.bCount,
      roadCount: built.roadCount
    });
    if (!activeRoadSpawn && built.roadSpots.length > 0) activeRoadSpawn = built.roadSpots[0];
    rebuildColliderList();
    onTileBuilt?.({ tx, ty, lod: built.lod, buildings: built.bCount, roads: built.roadCount, roadSpawn: activeRoadSpawn, roadSpots: built.roadSpots });
  }

  function triggerOvertureUpgrade(key, tx, ty, layers, originSnapshot) {
    // Only fetch heavy Overture building upgrades when moving slowly/exploring (never during fast flight!)
    if (!getPreset().enableOverture || lastFlightSpeed >= 22) return;
    const ovUrl = new URL(`/api/overture-buildings/${MVT_ZOOM}/${tx}/${ty}.pbf`, window.location.origin).href;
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
    loadedTiles.set(key, { loading: true, tx, ty, lod, lastUsed: performance.now() });

    const tpl = await resolveTemplate();
    if (!tpl || activeOrigin !== originSnapshot) return;

    const url = tpl
      .replace('{z}', String(MVT_ZOOM))
      .replace('{x}', String(tx))
      .replace('{y}', String(ty));
    try {
      const layers = await decodeTileOffThread(url, ['building', 'transportation', 'water', 'landcover', 'park'], `ofm:${MVT_ZOOM}/${tx}/${ty}`);
      if (!layers || activeOrigin !== originSnapshot || !wanted.has(key)) {
        loadedTiles.delete(key);
        return;
      }
      pendingBuildQueue.push({ type: 'base', key, tx, ty, layers, originSnapshot, lod });
    } catch {
      loadedTiles.delete(key);
    }
  }

  let mountCooldown = 0;

  /** Time-sliced GPU commit: mounts nearest queued tile with frame-pacing cooldown so flight never hitches! */
  function flushOneQueuedTile(dt = 0.016) {
    if (mountCooldown > 0) {
      mountCooldown -= dt;
      return;
    }
    while (pendingBuildQueue.length > 0) {
      // Prioritize the tile closest to the current anchor so the ground under the player builds first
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
      if (job.originSnapshot !== activeOrigin || !wanted.has(job.key)) {
        if (job.type === 'base') loadedTiles.delete(job.key);
        continue;
      }
      if (job.type === 'overture') {
        if (lastFlightSpeed > 25) continue; // skip heavy Overture rebuilds while flying fast
        const cur = loadedTiles.get(job.key);
        if (!cur || !cur.group || cur.lod !== 0) continue;
        const upgraded = buildTileGroup(job.tx, job.ty, job.layers, job.originSnapshot, 0);
        disposeTileGroup(cur.group);
        mountBuiltTile(job.key, job.tx, job.ty, upgraded, job.layers, job.originSnapshot, false);
        mountCooldown = 0.16;
        return;
      }
      if (job.type === 'promote') {
        if (lastFlightSpeed > 35) continue;
        const cur = loadedTiles.get(job.key);
        if (!cur || !cur.group || cur.lod <= job.lod) continue;
        const rebuilt = buildTileGroup(job.tx, job.ty, job.layers, job.originSnapshot, job.lod);
        disposeTileGroup(cur.group);
        mountBuiltTile(job.key, job.tx, job.ty, rebuilt, job.layers, job.originSnapshot, job.lod > 0);
        if (job.lod === 0) triggerOvertureUpgrade(job.key, job.tx, job.ty, job.layers, job.originSnapshot);
        mountCooldown = 0.14;
        return;
      }
      const built = buildTileGroup(job.tx, job.ty, job.layers, job.originSnapshot, job.lod);
      mountBuiltTile(job.key, job.tx, job.ty, built, job.layers, job.originSnapshot, job.lod > 0);
      if (job.lod === 0) triggerOvertureUpgrade(job.key, job.tx, job.ty, job.layers, job.originSnapshot);
      // Zero artificial delay for base tiles so real satellite grass/roads always appear immediately even at supersonic speed!
      mountCooldown = 0;
      return;
    }
  }

  function disposeTileGroup(tileGroup) {
    tileGroup.traverse((o) => {
      o.userData.disposed = true;
      if (o.isMesh && o.geometry) o.geometry.dispose();
      if (o.isMesh && o.userData.disposeMaterial && o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    group.remove(tileGroup);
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
    leadTx = null;
    leadTy = null;
    leadMetres = 0;
    streamTimer = 0;
    colliders.length = 0;
    activeRoadSpawn = null;
  }

  /** Fills the 3×3 grid around (cx, cy) with distance-based LOD0/LOD1/LOD2, then evicts to budget. */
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

  function pruneTiles(cx, cy, keepKey) {
    const evicted = evictTilesToBudget({
      loadedTiles, anchorTx: cx, anchorTy: cy, keepKey,
      preset: getPreset(), onDispose: disposeTileGroup
    });
    if (evicted) rebuildColliderList();
  }

  /** Queues at most 1 resident LOD1/LOD2 tile closer to the player to LOD0 when moving slowly (zero hitch). */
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

  function activateRealNigeria(lat, lng, name = 'Nigeria') {
    clearTiles();
    activeOrigin = { lat, lng, name };
    const biome = nigeriaBiomeAt(lat);
    horizonMat.color.setHex(biome.ground);
    regionalHorizon.updateForOrigin(activeOrigin);
    group.visible = true;
    const { tx, ty } = latLngToTile(lat, lng, MVT_ZOOM);
    // Full 3×3 tile grid (~7.2 km × 7.2 km of continuous real Nigeria), center-first
    requestGrid(tx, ty, activeOrigin, `${tx},${ty}`);
  }

  function deactivate() {
    clearTiles();
    regionalHorizon.clear();
    group.visible = false;
  }

  let lastHorizonY = -28.0;

  function update(dt, playerPos, playerVel) {
    if (!group.visible) return;
    waterUniforms.uTime.value += dt;
    flushOneQueuedTile(dt);
    // Keep deep fallback plane strictly below the 95 km real satellite horizon carpet (never cover it!)
    horizonBase.position.set(playerPos.x, lastHorizonY, playerPos.z);
    streamTimer -= dt;
    if (streamTimer > 0) return;

    const vx = playerVel ? playerVel.x : 0;
    const vz = playerVel ? playerVel.z : 0;
    const speed = Math.hypot(vx, vz);
    lastFlightSpeed = speed;
    streamTimer = speed > 100 ? 0.08 : speed > 35 ? 0.14 : STREAM_INTERVAL;

    // Lead the grid along the flight path so Supersonic flight never outruns loaded geometry.
    let aheadX = playerPos.x;
    let aheadZ = playerPos.z;
    if (speed > 12) {
      const lead = Math.min(LOOK_AHEAD_SEC * speed, LOOK_AHEAD_MAX_M) / speed;
      aheadX += vx * lead;
      aheadZ += vz * lead;
    }

    const here = localToLatLng(playerPos.x, playerPos.z, activeOrigin);
    const localGroundY = elevation.height(playerPos.x, playerPos.z);
    lastHorizonY = Math.min(-24.0, localGroundY - 32.0);
    horizonBase.position.set(playerPos.x, lastHorizonY, playerPos.z);
    // Keep the rolling 95 km × 95 km regional satellite horizon cleanly below local terrain elevation!
    regionalHorizon.updateForPosition(activeOrigin, here.lat, here.lng, localGroundY);
    const hereTile = latLngToTile(here.lat, here.lng, MVT_ZOOM);
    const hereKey = `${hereTile.tx},${hereTile.ty}`;
    const ahead = localToLatLng(aheadX, aheadZ, activeOrigin);
    const leadTile = latLngToTile(ahead.lat, ahead.lng, MVT_ZOOM);
    leadTx = leadTile.tx;
    leadTy = leadTile.ty;
    leadMetres = Math.hypot(aheadX - playerPos.x, aheadZ - playerPos.z);

    if (leadTile.tx !== anchorTx || leadTile.ty !== anchorTy) {
      requestGrid(leadTile.tx, leadTile.ty, activeOrigin, hereKey);
    } else if (!loadedTiles.has(hereKey)) {
      wanted.add(hereKey);
      ensureTile(hereTile.tx, hereTile.ty, activeOrigin, computeDesiredLod(hereTile.tx, hereTile.ty, hereTile.tx, hereTile.ty, speed));
    } else {
      promoteNearestTile(hereTile.tx, hereTile.ty);
    }

    // Supersonic forward-corridor prefetch: warm 2 tiles ahead of leadTile so transitions are seamless
    if (speed > 45) {
      const dirX = vx / speed;
      const dirZ = vz / speed;
      const farLatLng = localToLatLng(aheadX + dirX * 1800, aheadZ + dirZ * 1800, activeOrigin);
      const farTile = latLngToTile(farLatLng.lat, farLatLng.lng, MVT_ZOOM);
      const farKey = `${farTile.tx},${farTile.ty}`;
      if (!loadedTiles.has(farKey)) {
        wanted.add(farKey);
        ensureTile(farTile.tx, farTile.ty, activeOrigin, 2);
      }
    }
  }

  return {
    group,
    colliders,
    activateRealNigeria,
    deactivate,
    setQualityGetter(fn) { qualityGetter = fn; },
    applyQualityBudget() {
      if (group.visible && anchorTx !== null && anchorTy !== null) {
        pruneTiles(anchorTx, anchorTy, `${anchorTx},${anchorTy}`);
      }
    },
    setSeasonLush(v) {
      canopyUniforms.uSeasonLush.value = Math.max(0, Math.min(1, Number(v) || 0));
    },
    setOnTileBuilt(cb) { onTileBuilt = cb; },
    getActiveRoadSpawn: () => activeRoadSpawn,
    getAllRoadSpots() {
      const out = [];
      for (const t of loadedTiles.values()) {
        if (t.roadSpots) for (let i = 0; i < t.roadSpots.length; i++) out.push(t.roadSpots[i]);
      }
      return out;
    },
    getStats() {
      let buildings = 0, roads = 0, tiles = 0, lod0 = 0, lod1 = 0, lod2 = 0, totalBytes = 0;
      for (const t of loadedTiles.values()) {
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
        origin: activeOrigin,
        anchor: anchorTx === null ? null : `${anchorTx},${anchorTy}`,
        lead: leadTx === null ? null : `${leadTx},${leadTy}`,
        leadMetres: Math.round(leadMetres),
        pending: loadedTiles.size - tiles
      };
    },
    update,
    dispose() {
      clearTiles();
      for (const w of mvtWorkers) w.terminate();
      mvtWorkers.length = 0;
      scene.remove(group);
    }
  };
}
