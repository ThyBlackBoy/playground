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
 * Builds a UV-mapped 3D elevation ground mesh for tile (tx, ty) at zoom z and streams
 * the exact matching real-world satellite imagery tile onto it.
 */
export function buildSatelliteGroundMesh({ z, tx, ty, bounds, origin, elevation, biome, segs = 24 }) {
  const verts = (segs + 1) * (segs + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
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
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();

  // Start with regional biome tint, then snap to crisp daylight satellite imagery as soon as the tile loads
  const mat = new THREE.MeshLambertMaterial({ color: biome.ground, emissive: 0x000000 });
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
    mat.color.setHex(0xffffff);
    mat.needsUpdate = true;
  });

  return mesh;
}

/**
 * Manages a 3×3 z11 (~58 km × 58 km) satellite horizon carpet beneath the live z14 city tiles
 * so coastlines, lagoons, islands, and cities match the real map all the way to the horizon.
 */
export function createRegionalSatelliteHorizon(parentGroup) {
  const horizonGroup = new THREE.Group();
  horizonGroup.name = 'regionalSatelliteHorizon';
  parentGroup.add(horizonGroup);

  const REGIONAL_ZOOM = 11;
  let lastKey = '';

  function clear() {
    for (let i = horizonGroup.children.length - 1; i >= 0; i--) {
      const child = horizonGroup.children[i];
      child.userData.disposed = true;
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
      horizonGroup.remove(child);
    }
    lastKey = '';
  }

  function updateForOrigin(origin) {
    if (!origin) return;
    const { tx: cx, ty: cy } = latLngToTile(origin.lat, origin.lng, REGIONAL_ZOOM);
    const key = `${cx},${cy}`;
    if (key === lastKey) return;
    clear();
    lastKey = key;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const b = tileToBounds(tx, ty, REGIONAL_ZOOM);
        const nw = latLngToLocal(b.north, b.west, origin);
        const se = latLngToLocal(b.south, b.east, origin);
        const w = Math.abs(se.x - nw.x);
        const d = Math.abs(se.z - nw.z);

        const geo = new THREE.PlaneGeometry(w, d);
        geo.rotateX(-Math.PI * 0.5);
        const mat = new THREE.MeshBasicMaterial({ color: 0x3b6e4c });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((nw.x + se.x) * 0.5, -3.5, (nw.z + se.z) * 0.5);
        mesh.receiveShadow = false;
        horizonGroup.add(mesh);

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
  }

  return {
    group: horizonGroup,
    updateForOrigin,
    clear
  };
}
