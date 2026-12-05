import { applyWetBeach, rasterizeWetBeach } from './wet-beach.mjs';
import { buildShorelineRibbon } from './shoreline.mjs';
import { groupWaterRings } from './water-coverage.mjs';
import { ijagunSitesInWorld, replacesIjagunBuilding } from './ijagun-campus.mjs';
// Tile mesh construction for Live Real-Nigeria 3D Tiles (§1 split, zero behaviour change).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileToBounds, latLngToLocal, nigeriaBiomeAt } from './geo.mjs';
import { hash3 } from './terrain.mjs';
import { getLagosDistrictAt, LAGOS_STYLE_PALETTES } from './lagos-districts.mjs';
import { getOgunDistrictAt } from './state-architecture.mjs';
import { buildRegionalStreetEdges, getRegionalStreetStyle } from './regional-streets.mjs';
import { getRegionalArchitectureAt } from './state-architecture.mjs';
import { applyBuildingBoxUVs, pickBuildingFacadeVariant, encodeFacadeVariantUV } from './textures.mjs';
import { buildExactPolygonBuilding, appendConnectedRoadSegment } from './real-geometry.mjs';
import { buildSatelliteGroundMesh } from './satellite-ground.mjs';
import { appendRoadLinedInfillBuildings } from './building-infill.mjs';
import { appendBuildingRoofDetails, appendTileVegetation } from './building-details.mjs';
import { getLodLimits, estimateTileBytes } from './tile-lod.mjs';

export const MVT_ZOOM = 14;

export const ROAD_WIDTH = {
  motorway: 12.0,
  trunk: 10.5,
  primary: 9.5,
  secondary: 8.2,
  tertiary: 7.2,
  minor: 6.0,
  service: 4.5,
  path: 2.8
};

function mappedHex(value) {
  if (typeof value !== 'string') return null;
  const hex = value.trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? Number.parseInt(hex.slice(1), 16) : null;
}

export function paintGeo(geo, hex) {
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

export function tileCoordToLocal(px, py, extent, bounds, origin) {
  const u = px / extent;
  const v = py / extent;
  const lng = bounds.west + u * (bounds.east - bounds.west);
  const lat = bounds.north - v * (bounds.north - bounds.south);
  return latLngToLocal(lat, lng, origin);
}

export function buildLiveTileGroup({ tx, ty, layers, origin, lod = 0, preset, elevation, materials, suppressBuildings = false, residentGround = null }) {
  const { wallMat, glassWallMat, roofMat, roadMat, waterMat, trunkMat, canopyMat } = materials;
  const limits = getLodLimits(lod, preset);
  const tileGroup = new THREE.Group();
  const bounds = tileToBounds(tx, ty, MVT_ZOOM);
  const biome = nigeriaBiomeAt((bounds.north + bounds.south) * 0.5);
  const tileColliders = [];
  const roadSpots = [];

  // 2. Real OSM/OpenFreeMap Buildings (district-aware Lagos glass towers, modern duplexes & regional walls)
  const bLayer = layers.building;
  const wallGeos = [];
  const glassGeos = [];
  const roofGeos = [];
  let bCount = 0;
  const tileLat = (bounds.north + bounds.south) * 0.5;
  const tileLng = (bounds.west + bounds.east) * 0.5;
  const lagosDist = getLagosDistrictAt(tileLat, tileLng);
  const ogunDist = !lagosDist ? getOgunDistrictAt(tileLat, tileLng) : null;
  const lagosPal = lagosDist ? LAGOS_STYLE_PALETTES[lagosDist.style] : (ogunDist || null);
  const regArch = getRegionalArchitectureAt(tileLat, tileLng);
  const archProfile = lagosPal || regArch;
  const streetStyle = getRegionalStreetStyle(lagosDist, regArch);
  const wallPal = archProfile.walls;
  const roofPal = archProfile.roofs;
  const roofWeights = archProfile.roofWeights || null;
  const wallFinish = archProfile.wallFinish || null;
  const heightRange = archProfile.heightRange || null;
  const glassThreshold = archProfile.glassMinHeight;

  const pickWeightedRoof = (u) => {
    if (!roofWeights || roofWeights.length !== roofPal.length) {
      return roofPal[Math.floor(u * roofPal.length) % roofPal.length];
    }
    let acc = 0;
    for (let k = 0; k < roofWeights.length; k++) {
      acc += roofWeights[k];
      if (u <= acc) return roofPal[k];
    }
    return roofPal[roofPal.length - 1];
  };

  const applyWallFinishTint = (baseHex, u) => {
    if (!wallFinish) return baseHex;
    // plaster: warm neutral; painted: crisp brighter tint; bare_block: desaturated cement grey-ochre
    const r = (baseHex >> 16) & 255;
    const g = (baseHex >> 8) & 255;
    const b = baseHex & 255;
    if (u < wallFinish.plaster) return baseHex;
    if (u < wallFinish.plaster + wallFinish.painted) {
      const rr = Math.min(255, Math.round(r * 1.04));
      const gg = Math.min(255, Math.round(g * 1.04));
      const bb = Math.min(255, Math.round(b * 1.03));
      return (rr << 16) | (gg << 8) | bb;
    }
    // bare_block cement finish
    const luma = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
    const rr = Math.round(r * 0.45 + luma * 0.43);
    const gg = Math.round(g * 0.45 + luma * 0.42);
    const bb = Math.round(b * 0.45 + luma * 0.40);
    return (rr << 16) | (gg << 8) | bb;
  };

  const ijagunSites = bounds.south < 6.789 && bounds.north > 6.784
    && bounds.west < 3.933 && bounds.east > 3.927 ? ijagunSitesInWorld(origin) : [];
  if (bLayer && bLayer.features.length > 0) {
    const ext = bLayer.extent || 4096;
    const candidates = [];
    for (const f of bLayer.features) {
      const hRaw = Number(f.props.render_height || f.props.height || (f.props.levels ? f.props.levels * 3.1 : 0) || (f.props['building:levels'] ? f.props['building:levels'] * 3.1 : 0));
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
        if (replacesIjagunBuilding(ijagunSites, cx, cz)) continue;
        candidates.push({ cx, cz, w, d, pts, hRaw, cls: (f.props.class || ''), props: f.props, area: w * d, dist: Math.hypot(cx, cz) });
      }
    }
    if (lod === 2) candidates.sort((a, b) => (b.hRaw * 20 + b.area) - (a.hRaw * 20 + a.area));
    else candidates.sort((a, b) => a.dist - b.dist);
    // A dense Lagos tile can contain thousands of mapped buildings. Keep its
    // neighbourhoods visible even when the device can draw only a few hundred.
    if (lagosDist && candidates.length > limits.maxBuildings) {
      const ranks = new Map();
      for (const candidate of candidates) {
        const cell = Math.floor(candidate.cx / 160) + ',' + Math.floor(candidate.cz / 160);
        candidate.cellRank = ranks.get(cell) || 0;
        ranks.set(cell, candidate.cellRank + 1);
      }
      candidates.sort((a, b) => a.cellRank - b.cellRank);
    }
    const limit = Math.min(candidates.length, limits.maxBuildings);

    for (let i = 0; i < limit; i++) {
      const c = candidates[i];
      const gy = elevation.height(c.cx, c.cz);
      const hHash = hash3(tx, ty, i + 17) / 4294967296;
      const rHash = hash3(tx, ty, i + 131) / 4294967296;
      const fHash = hash3(tx, ty, i + 257) / 4294967296;
      const fallbackH = heightRange
        ? heightRange[0] + Math.pow(hHash, 1.35) * (heightRange[1] - heightRange[0]) * 0.45 * heightRange[2]
        : 4.5 + ((i * 7) % 5) * 1.4;
      const h = Math.max(3.8, Math.min(85, c.hRaw > 1 ? c.hRaw : fallbackH));
      const cls = c.cls || '';
      // OSM class-driven identity (from Google Maps / field photos of Nigerian blocks):
      // church/mosque/cathedral get pale walls + rust gable; school/hospital get long blocks;
      // commercial/retail/office/hotel get glass sooner; industrial gets metal shed roof.
      const isSacred = /church|mosque|cathedral|chapel/i.test(cls);
      const isCivic = /school|hospital|civic|stadium|grandstand|train_station/i.test(cls);
      const isTrade = /commercial|retail|office|hotel|supermarket/i.test(cls);
      const isShed = /industrial|parking|shed/i.test(cls);
      // Rich Luxury Districts (Banana Island / Ikoyi / VI / Eko Atlantic / Lekki Ph1 / VGC / Abuja Maitama / PH GRA)
      const isAbujaLux = (tileLat > 9.055 && tileLat < 9.105 && tileLng > 7.475 && tileLng < 7.540);
      const isPhLux = (tileLat > 4.780 && tileLat < 4.835 && tileLng > 6.985 && tileLng < 7.025);
      const isLuxEstate = (Boolean(lagosDist && /luxury|estate|glass/i.test(lagosDist.style || '')) || isAbujaLux || isPhLux)
        && /house|bungalow|detached|residential|apartments/i.test(cls)
        && c.w >= 6 && c.d >= 6 && c.w <= 42 && c.d <= 42;
      // Local / Traditional Mainland & Rural Nigerian Zones (Mushin, Ajegunle, Makoko, Agege, Bariga, Mile 12, etc.)
      const isLocalZone = !isLuxEstate && (
        Boolean(lagosDist && /market|dense|stilt|suburb|mainland|local/i.test(lagosDist.style || '')) ||
        (!lagosDist && h <= 10.5)
      );
      const glassAt = isTrade ? Math.min(glassThreshold, 14) : isCivic ? Math.min(glassThreshold, 18) : glassThreshold;
      const isGlass = h >= glassAt && !isSacred && !isShed;
      let wallHex = isGlass ? 0xffffff : applyWallFinishTint(wallPal[i % wallPal.length], fHash);
      if (isSacred) wallHex = 0xf2ede2;
      else if (isShed) wallHex = 0x9aa1a8;
      else if (isLuxEstate) wallHex = 0xf7f5ef;
      let roofHex = pickWeightedRoof(rHash);
      if (isSacred) roofHex = 0x8f3b2c;
      else if (isShed) roofHex = 0x6b7280;
      else if (isLuxEstate) roofHex = 0x3b4856;
      const mappedWall = mappedHex(c.props['building:colour'] || c.props['building:color']);
      const mappedRoof = mappedHex(c.props['roof:colour'] || c.props['roof:color']);
      if (mappedWall !== null && !isGlass) wallHex = mappedWall;
      if (mappedRoof !== null) roofHex = mappedRoof;
      const roofShape = c.props['roof:shape'];
      const pitchedRoof = ['gabled', 'hipped', 'pyramidal'].includes(roofShape);
      const variantIdx = pickBuildingFacadeVariant(tx, ty, i, h, glassThreshold);

      // Probability/coverage mask (§5): when Photoreal 3D Tiles cover this area, keep procedural
      // colliders and footing intact while suppressing overlapping procedural building meshes!
      if (!suppressBuildings) {
        // LOD0: exact OSM/Overture polygons; LOD1/LOD2: ultra-fast BoxGeometry massing
        const poly = limits.exactPolygons && c.pts.length <= 28 ? buildExactPolygonBuilding(c.pts, gy, h, wallHex, roofHex) : null;
        const pitched = appendBuildingRoofDetails({
          cx: c.cx, cz: c.cz, w: c.w, d: c.d, gy, h, roofHex, wallHex,
          seedIdx: i, isLod0: lod === 0, isNorthSahel: tileLat >= 10.6,
          isLuxEstate: typeof isLuxEstate !== 'undefined' ? isLuxEstate : false,
          isLocalZone: typeof isLocalZone !== 'undefined' ? isLocalZone : false,
          wallGeos, roofGeos,
          forceGable: !isLuxEstate && (pitchedRoof || (roofShape !== 'flat' && (isSacred || /house|bungalow|detached|residential/i.test(cls)))),
          forceFlat: roofShape === 'flat' || isTrade || isCivic || isLuxEstate
        });
        if (poly) {
          encodeFacadeVariantUV(poly.wallGeo, variantIdx);
          if (isGlass) glassGeos.push(poly.wallGeo);
          else wallGeos.push(poly.wallGeo);
          if (!pitched) roofGeos.push(poly.roofGeo);
        } else {
          const box = applyBuildingBoxUVs(new THREE.BoxGeometry(c.w, h, c.d), c.w, h, c.d, variantIdx);
          box.translate(c.cx, gy + h * 0.5 - 0.4, c.cz);
          if (isGlass) glassGeos.push(paintGeo(box, 0xffffff));
          else wallGeos.push(paintGeo(box, wallHex));
          if (!pitched) {
            const cap = new THREE.BoxGeometry(c.w + 0.4, 0.55, c.d + 0.4);
            cap.translate(c.cx, gy + h - 0.15, c.cz);
            roofGeos.push(paintGeo(cap, roofHex));
          }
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
  const groundRoadLift = 0.48;
  let roadCount = 0;
  if (rLayer && rLayer.features.length > 0) {
    const ext = rLayer.extent || 4096;
    const surfaceNodes = new Set();
    for (const feature of rLayer.features) {
      if (feature.props.brunnel || ['rail', 'ferry', 'transit', 'path'].includes(feature.props.class)) continue;
      for (const line of feature.paths) {
        for (let i = 0; i < line.length; i += 2) surfaceNodes.add(`${line[i]},${line[i + 1]}`);
      }
    }
    for (const f of rLayer.features) {
      const cls = f.props.class || 'minor';
      if (cls === 'ferry' || cls === 'rail' || cls === 'transit') continue;
      if (limits.arterialRoadsOnly && cls !== 'motorway' && cls !== 'trunk' && cls !== 'primary' && cls !== 'secondary') continue;
      const rw = ROAD_WIDTH[cls] || 6.0;
      const isBridge = f.props.brunnel === 'bridge';
      const isExpressway = cls === 'motorway' || cls === 'trunk';
      const oneWayTag = f.props.oneway;
      const oneway = Number(oneWayTag) === -1 ? -1 : oneWayTag === 'yes' || Number(oneWayTag) === 1 ? 1 : 0;
      const drivable = cls !== 'path' && cls !== 'track' && cls !== 'pedestrian';
      const lift = isBridge ? 5.6 : groundRoadLift;

      for (const line of f.paths) {
        const points = [];
        for (let i = 0; i < line.length; i += 2) points.push(tileCoordToLocal(line[i], line[i + 1], ext, bounds, origin));
        let totalLength = 0;
        const startRamp = isBridge && surfaceNodes.has(`${line[0]},${line[1]}`);
        const endRamp = isBridge && surfaceNodes.has(`${line.at(-2)},${line.at(-1)}`);
        if (endRamp) {
          for (let i = 1; i < points.length; i++) {
            totalLength += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
          }
        }
        const rampLength = startRamp && endRamp ? Math.min(32, Math.max(8, totalLength / 2)) : 32;
        const deckLift = (along) => {
          if (!startRamp && !endRamp) return lift;
          const approach = Math.min(startRamp ? along : Infinity, endRamp ? totalLength - along : Infinity);
          return groundRoadLift + (lift - groundRoadLift) * THREE.MathUtils.smoothstep(approach, 0, rampLength);
        };
        let distanceAlong = 0;
        for (let i = 0; i < line.length - 2; i += 2) {
          const rawP1 = points[i / 2];
          const rawP2 = points[i / 2 + 1];
          const segDist = Math.hypot(rawP2.x - rawP1.x, rawP2.z - rawP1.z);
          const startDistance = distanceAlong;
          distanceAlong += segDist;
          if (segDist < 0.1) continue;

          const steps = segDist > 22 ? Math.ceil(segDist / 22) : 1;
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps;
            const t1 = (s + 1) / steps;
            const p1 = s === 0 ? rawP1 : { x: rawP1.x + (rawP2.x - rawP1.x) * t0, z: rawP1.z + (rawP2.z - rawP1.z) * t0 };
            const p2 = s === steps - 1 ? rawP2 : { x: rawP1.x + (rawP2.x - rawP1.x) * t1, z: rawP1.z + (rawP2.z - rawP1.z) * t1 };
            const y1 = elevation.height(p1.x, p1.z) + deckLift(startDistance + t0 * segDist);
            const y2 = elevation.height(p2.x, p2.z) + deckLift(startDistance + t1 * segDist);
            const mx = (p1.x + p2.x) * 0.5;
            const mz = (p1.z + p2.z) * 0.5;
            const my = (y1 + y2) * 0.5;

            const surfaceOnly = roadCount >= limits.maxRoads && !isBridge;
            if (appendConnectedRoadSegment({ p1, p2, rw, y1, y2, my, isBridge, isExpressway,
              surfaceOnly, joinStart: s === 0, joinEnd: s === steps - 1, surfaceTint: streetStyle.asphalt, roadCount, roadGeos, junctionSet })) {
              roadCount++;
              roadSegments.push({ x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z, rw, y1: y1 + 0.03, y2: y2 + 0.03,
                isBridge, oneway, drivable,
                streetEdges: drivable && !isExpressway && !f.props.brunnel && cls !== 'service',
                connectCrossings: !isExpressway && !f.props.brunnel,
                speed: isExpressway ? 16 : rw < 7 ? 7 : 11 });
              if (roadSpots.length < 40 && drivable) {
                roadSpots.push({ x: mx, y: my + 0.1, z: mz, rw, yaw: Math.atan2(p2.x - p1.x, p2.z - p1.z) });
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
  const waterFeatures = [];
  const beachPolygons = [];
  const nw = latLngToLocal(bounds.north, bounds.west, origin);
  const se = latLngToLocal(bounds.south, bounds.east, origin);
  const shorelineBounds = { minX: nw.x, minZ: nw.z, maxX: se.x, maxZ: se.z };
  let shoreBudget = lod === 0 ? 512 : lod === 1 ? 160 : 0;
  if (wLayer && wLayer.features.length > 0) {
    const ext = wLayer.extent || 4096;
    for (const f of wLayer.features) {
      const rings = [];
      for (const ring of f.paths) {
        if (ring.length < 6) continue;
        const points = new Float32Array(ring.length);
        let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
        for (let i = 0; i < ring.length; i += 2) {
          const pt = tileCoordToLocal(ring[i], ring[i + 1], ext, bounds, origin);
          points[i] = pt.x; points[i + 1] = pt.z;
          if (pt.x < wMinX) wMinX = pt.x; if (pt.x > wMaxX) wMaxX = pt.x;
          if (pt.z < wMinZ) wMinZ = pt.z; if (pt.z > wMaxZ) wMaxZ = pt.z;
        }
        const box = { minX: wMinX, maxX: wMaxX, minZ: wMinZ, maxZ: wMaxZ };
        waterBoxes.push(box);
        rings.push({ ...box, points });
      }
      const openSea = f.props.class === 'ocean' || f.props.class === 'sea';
      for (const polygon of groupWaterRings(rings)) {
        if (openSea && lod === 0 && !residentGround?.userData.wetBeach) beachPolygons.push(polygon);
        const outer = polygon[0].points;
        const shape = new THREE.Shape();
        for (let i = 0; i < outer.length; i += 2) {
          if (i === 0) shape.moveTo(outer[i], -outer[i + 1]);
          else shape.lineTo(outer[i], -outer[i + 1]);
        }
        for (let h = 1; h < polygon.length; h++) {
          const points = polygon[h].points;
          const path = new THREE.Path();
          path.moveTo(points[0], -points[1]);
          for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], -points[i + 1]);
          shape.holes.push(path);
        }
        const water = new THREE.ShapeGeometry(shape);
        water.deleteAttribute('uv');
        water.rotateX(-Math.PI * 0.5);
        const waterLevel = elevation.height(outer[0], outer[1]) + 0.63;
        water.translate(0, waterLevel, 0);
        waterFeatures.push({ rings: polygon, surfaceY: waterLevel });
        const vertices = water.getAttribute('position').count;
        water.setAttribute('shoreData', new THREE.BufferAttribute(new Float32Array(vertices * 2), 2));
        waterGeos.push(water);
        if (shoreBudget > 0) {
          const foam = buildShorelineRibbon(polygon, shorelineBounds, waterLevel + 0.035,
            openSea ? 22 : 7.5, openSea ? 1 : 0.38, shoreBudget);
          if (foam) {
            shoreBudget -= foam.index.count / 6;
            waterGeos.push(foam);
          }
        }
      }
    }
  }
  if (waterGeos.length > 0) {
    const merged = mergeGeometries(waterGeos, false);
    for (const geometry of waterGeos) geometry.dispose();
    const m = new THREE.Mesh(merged, waterMat);
    m.receiveShadow = true;
    tileGroup.add(m);
  }

  // 3B. Road-lined fallback infill ONLY if photoreal coverage is inactive and OSM/Overture had sparse buildings
  if (!suppressBuildings) {
    bCount += appendRoadLinedInfillBuildings({
      tx, ty, roadSegments, waterBoxes, tileColliders,
      wallGeos, glassGeos, roofGeos, elevation,
      wallPal, roofPal,
      glassThreshold, lagosDist, existingCount: bCount
    });
  }

  if (lod === 0 && roadSegments.length && !suppressBuildings) {
    const streetEdges = buildRegionalStreetEdges({
      roads: roadSegments, style: streetStyle, water: waterBoxes, buildings: tileColliders,
      elevation, urban: bCount >= 18, budget: Math.min(550, limits.maxRoads)
    });
    if (streetEdges) tileGroup.add(streetEdges);
  }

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

  // 4B. POI sign boards: real OSM names (Shoprite, GTBank, Eko Hotel) as gold plaques
  const poiLayer = layers.poi;
  if (poiLayer && poiLayer.features.length > 0 && lod === 0) {
    const ext = poiLayer.extent || 4096;
    let poiCount = 0;
    for (const f of poiLayer.features) {
      if (poiCount >= 8) break;
      const nm = f.props.name || f.props['name:en'];
      if (!nm || nm.length > 26) continue;
      const kind = String(f.props.class || f.props.subclass || '');
      if (!/shop|bank|hotel|mall|restaurant|station|market/i.test(kind + ' ' + nm) && poiCount >= 4) continue;
      const gx = f.paths && f.paths[0] ? f.paths[0][0] : (f.x ?? null);
      const gy = f.paths && f.paths[0] ? f.paths[0][1] : (f.y ?? null);
      if (gx == null || gy == null) continue;
      const pt = tileCoordToLocal(gx, gy, ext, bounds, origin);
      const py = elevation.height(pt.x, pt.z);
      const plaque = new THREE.BoxGeometry(Math.min(10, 3 + nm.length * 0.42), 1.1, 0.4);
      plaque.translate(pt.x, py + 6.5, pt.z);
      paintGeo(plaque, 0xf2b705);
      roofGeos.push(plaque);
      poiCount++;
    }
  }
  // 5. Park/Landcover-Weighted Wind-Animated Nigerian Trees (skipped at LOD2)
  appendTileVegetation({
    tx, ty, layers, bounds, origin, elevation, biome, lagosDist,
    tileColliders, roadSegments, waterBoxes, tileCoordToLocal, trunkMat, canopyMat, maxTrees: limits.maxTrees, tileGroup
  });

  // Update height and tessellation without dropping the already loaded imagery.
  const ground = buildSatelliteGroundMesh({
    z: MVT_ZOOM, tx, ty, bounds, origin, elevation, biome, residentGround,
    segs: lod === 0 ? 24 : lod === 1 ? 16 : 8
  });
  if (beachPolygons.length) {
    applyWetBeach(ground, rasterizeWetBeach(beachPolygons, shorelineBounds), materials.waterUniforms);
  }
  tileGroup.add(ground);
  return { tileGroup, ground, waterFeatures, tileColliders, roadSegments, roadSpots, bCount, roadCount, lod, bytes: estimateTileBytes(tileGroup) + (ground.userData.wetBeach?.image.data.byteLength || 0) };
}
