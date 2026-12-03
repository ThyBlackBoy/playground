// Real-World Satellite Imagery Ground Draping (Esri World Imagery + EOX Sentinel-2 Cloudless).
//
// Drapes crisp z14 satellite photography directly onto every live 3D terrain tile AND builds
// a 3×3 z11 (~58 km × 58 km) regional satellite horizon carpet underneath so Lagos Lagoon,
// Victoria Island, Ikoyi, Lekki, Third Mainland Bridge, and all of Nigeria match the real map 1-to-1!
// Uses dedicated MeshLambertMaterial instances (disposed on tile unload) so materialCache stays <= 28.

import * as THREE from 'three';
import { latLngToTile, tileToBounds, latLngToLocal } from './geo.mjs';

const ESRI_SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const EOX_S2_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg';

const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');

function loadSatelliteTexture(z, tx, ty, onLoaded) {
  const primary = ESRI_SAT_URL
    .replace('{z}', String(z))
    .replace('{x}', String(tx))
    .replace('{y}', String(ty));

  const configure = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    onLoaded(tex);
  };

  textureLoader.load(primary, configure, undefined, () => {
    const fallback = EOX_S2_URL
      .replace('{z}', String(z))
      .replace('{x}', String(tx))
      .replace('{y}', String(ty));
    textureLoader.load(fallback, configure, undefined, () => {});
  });
}

/**
 * Builds a crisp PBR vertex-colored Mapterhorn 3D elevation terrain mesh for local z14 tiles
 * (using the cached PBR terrainMat with groundDetail micro-texture so ground never looks like
 * a blurry stretched JPG up close during walking, driving, or supersonic flight!).
 */
export function buildCrispTerrainGroundMesh({ bounds, origin, elevation, biome, terrainMat, segs = 24 }) {
  const verts = (segs + 1) * (segs + 1);
  const positions = new Float32Array(verts * 3);
  const colors = new Float32Array(verts * 3);
  const indices = new Uint16Array(segs * segs * 6);
  const colA = new THREE.Color(biome.ground);
  const colB = new THREE.Color(biome.grassLit);
  const colE = new THREE.Color(biome.earth);
  const tmp = new THREE.Color();

  let p = 0;
  for (let iz = 0; iz <= segs; iz++) {
    const lat = bounds.north - (iz / segs) * (bounds.north - bounds.south);
    for (let ix = 0; ix <= segs; ix++) {
      const lng = bounds.west + (ix / segs) * (bounds.east - bounds.west);
      const { x, z: wz } = latLngToLocal(lat, lng, origin);
      const y = elevation.height(x, wz);
      positions[p] = x;
      positions[p + 1] = y;
      positions[p + 2] = wz;

      const t = Math.min(1, Math.max(0, (y + 10) / 80));
      tmp.copy(colA).lerp(colB, t);
      if (y > 45) tmp.lerp(colE, Math.min(0.65, (y - 45) / 140));
      colors[p] = tmp.r;
      colors[p + 1] = tmp.g;
      colors[p + 2] = tmp.b;
      p += 3;
    }
  }

  let k = 0;
  const row = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a UV-mapped 3D elevation ground mesh for tile (tx, ty) at zoom z and streams
 * the exact matching real-world satellite imagery tile onto it.
 */
export function buildSatelliteGroundMesh({ z, tx, ty, bounds, origin, elevation, biome, segs = 24, residentGround = null }) {
  const verts = (segs + 1) * (segs + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const colors = new Float32Array(verts * 3);
  const grass = new THREE.Color(biome.ground);
  const soil = new THREE.Color(biome.earth);
  const tint = new THREE.Color();
  const indices = new Uint16Array(segs * segs * 6);

  let p = 0;
  let uIdx = 0;
  for (let iz = 0; iz <= segs; iz++) {
    const vFrac = iz / segs;
    const lat = bounds.north - vFrac * (bounds.north - bounds.south);
    for (let ix = 0; ix <= segs; ix++) {
      const uFrac = ix / segs;
      const lng = bounds.west + uFrac * (bounds.east - bounds.west);
      const { x, z: wz } = latLngToLocal(lat, lng, origin);
      const y = elevation.height(x, wz);
      positions[p] = x;
      positions[p + 1] = y;
      positions[p + 2] = wz;
      // Sample geographic coordinates so neighbouring tiles share the same variation.
      const broad = Math.sin(lng * 620 + lat * 410) * Math.cos(lat * 475 - lng * 280);
      const fine = Math.sin(lng * 1810 - lat * 1475) * Math.cos(lat * 1690 + lng * 940);
      tint.copy(grass).lerp(soil, 0.29 + 0.20 * broad + 0.13 * fine);
      tint.toArray(colors, p);
      p += 3;

      uvs[uIdx] = uFrac;
      uvs[uIdx + 1] = 1 - vFrac;
      uIdx += 2;
    }
  }

  let k = 0;
  const row = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();

  if (residentGround) {
    residentGround.geometry.dispose();
    residentGround.geometry = geo;
    return residentGround;
  }

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData.disposeMaterial = true;

  loadSatelliteTexture(z, tx, ty, (tex) => {
    if (mesh.userData.disposed) {
      tex.dispose();
      return;
    }
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.emissive.setHex(0x666a70);
    mat.vertexColors = false;
    mat.needsUpdate = true;
  });

  return mesh;
}

/**
 * Manages a rolling 5×5 z11 (~95 km × 95 km) satellite horizon carpet that follows the player's
 * live GPS position across ALL 36 Nigerian states — keeping already-loaded satellite tiles intact
 * so high-speed Supersonic/Warp travel from Lagos -> Ibadan -> Lokoja -> Abuja -> Kano NEVER hits
 * blank or orange ground!
 */
export function createRegionalSatelliteHorizon(parentGroup) {
  const horizonGroup = new THREE.Group();
  horizonGroup.name = 'regionalSatelliteHorizon';
  parentGroup.add(horizonGroup);

  const REGIONAL_ZOOM = 11;
  const RADIUS = 2; // 5×5 grid (~95 km × 95 km continuous satellite view)
  const tiles = new Map(); // "tx,ty" -> THREE.Mesh
  let lastCenterKey = '';

  function disposeMesh(mesh) {
    mesh.userData.disposed = true;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (mesh.material.map) mesh.material.map.dispose();
      mesh.material.dispose();
    }
    horizonGroup.remove(mesh);
  }

  function clear() {
    for (const mesh of tiles.values()) disposeMesh(mesh);
    tiles.clear();
    lastCenterKey = '';
  }

  function updateForPosition(origin, lat, lng, groundY = 0) {
    if (!origin) return;
    const targetY = Math.min(-2.5, groundY - 8.0);
    horizonGroup.position.y = targetY;
    const { tx: cx, ty: cy } = latLngToTile(lat, lng, REGIONAL_ZOOM);
    const centerKey = `${cx},${cy}`;
    if (centerKey === lastCenterKey) return;
    lastCenterKey = centerKey;

    const keep = new Set();
    for (let dy = -RADIUS; dy <= RADIUS; dy++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const key = `${tx},${ty}`;
        keep.add(key);
        if (tiles.has(key)) continue;

        const b = tileToBounds(tx, ty, REGIONAL_ZOOM);
        const nw = latLngToLocal(b.north, b.west, origin);
        const se = latLngToLocal(b.south, b.east, origin);
        const w = Math.abs(se.x - nw.x);
        const d = Math.abs(se.z - nw.z);

        const geo = new THREE.PlaneGeometry(w, d);
        geo.rotateX(-Math.PI * 0.5);
        const mat = new THREE.MeshBasicMaterial({ color: 0x3b6e4c });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((nw.x + se.x) * 0.5, 0, (nw.z + se.z) * 0.5);
        mesh.receiveShadow = false;
        horizonGroup.add(mesh);
        tiles.set(key, mesh);

        loadSatelliteTexture(REGIONAL_ZOOM, tx, ty, (tex) => {
          if (mesh.userData.disposed) {
            tex.dispose();
            return;
          }
          mat.map = tex;
          mat.color.setHex(0xffffff);
          mat.needsUpdate = true;
        });
      }
    }

    for (const [key, mesh] of tiles) {
      if (!keep.has(key)) {
        disposeMesh(mesh);
        tiles.delete(key);
      }
    }
  }

  return {
    group: horizonGroup,
    updateForOrigin(origin) {
      clear();
      if (origin) updateForPosition(origin, origin.lat, origin.lng);
    },
    updateForPosition,
    clear
  };
}
