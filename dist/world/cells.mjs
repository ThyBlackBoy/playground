// Deterministic 128 m × 128 m cell builder, horizon skirt, and instanced hilltop trees (§4.2–4.5).
//
// Each cell is a pure function of its integer coordinate (cx, cz) and the world seed.
// Rebuilding any cell ("12,-4") twice produces the exact same vertex count and FNV-1a hash
// (verify check #5).

import * as THREE from 'three';
import { CELL_SIZE, hash3, mulberry32 } from './terrain.mjs';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';

const TIER0_SEGMENTS = 32;
const TIER1_SEGMENTS = 16;
const SKIRT_INNER_R = 260;
const SKIRT_OUTER_R = 1150;

const _colGrassLit = new THREE.Color(PALETTE.foliageLit);
const _colGrassMid = new THREE.Color(PALETTE.foliageMid);
const _colEarthDry = new THREE.Color(PALETTE.earthDry);
const _colEarthWet = new THREE.Color(PALETTE.earthWet);
const _colLaterite = new THREE.Color(PALETTE.lateriteRoad);
const _colScratch = new THREE.Color();
const _normScratch = [0, 1, 0];

/** FNV-1a 32-bit hash over a typed array view for deterministic cell verification (§15 #5). */
export function hashFloat32Array(arr) {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 4) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Pure cell geometry builder. Takes `"cx,cz"` or `(cx, cz)` and returns raw buffers +
 * deterministic vertex count & hash so tests can verify determinism without side effects.
 */
export function buildCellData(terrain, cx, cz, segments = TIER0_SEGMENTS) {
  const vertsPerSide = segments + 1;
  const vertexCount = vertsPerSide * vertsPerSide;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(segments * segments * 6);

  const x0 = cx * CELL_SIZE;
  const z0 = cz * CELL_SIZE;
  const step = CELL_SIZE / segments;

  let p = 0;
  for (let iz = 0; iz <= segments; iz++) {
    const wz = z0 + iz * step;
    for (let ix = 0; ix <= segments; ix++) {
      const wx = x0 + ix * step;
      const wy = terrain.height(wx, wz);
      terrain.normalInto(wx, wz, _normScratch);

      positions[p] = wx;
      positions[p + 1] = wy;
      positions[p + 2] = wz;

      normals[p] = _normScratch[0];
      normals[p + 1] = _normScratch[1];
      normals[p + 2] = _normScratch[2];

      // Slope + elevation + winding laterite trail mask (§5.3)
      const slope = 1 - Math.max(0, Math.min(1, _normScratch[1]));
      const roadWave = Math.sin(wx * 0.0085 + terrain.noise(wx / 180, wz / 180) * 2.2) * 55;
      const roadDist = Math.abs((wz - roadWave) % 260);
      const lateriteMask = Math.max(0, 1 - roadDist / 4.8) * (slope < 0.22 ? 1 : 0);

      _colScratch.copy(_colGrassMid).lerp(_colGrassLit, Math.min(1, Math.max(0, (wy + 15) / 65)));
      if (slope > 0.14) {
        const rockBlend = Math.min(1, (slope - 0.14) * 3.6);
        _colScratch.lerp(_colEarthDry, rockBlend);
      }
      if (slope > 0.34) {
        _colScratch.lerp(_colEarthWet, Math.min(1, (slope - 0.34) * 3.0));
      }
      if (lateriteMask > 0.01) {
        _colScratch.lerp(_colLaterite, lateriteMask * 0.88);
      }

      colors[p] = _colScratch.r;
      colors[p + 1] = _colScratch.g;
      colors[p + 2] = _colScratch.b;
      p += 3;
    }
  }

  let k = 0;
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * vertsPerSide + ix;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }

  // Deterministic prop transforms (acacia / mango trees + boulders) seeded from hash3(seed, cx, cz)
  const cellSeed = hash3(terrain.seed, cx, cz);
  const rng = mulberry32(cellSeed);
  const trees = [];
  const rocks = [];
  for (let i = 0; i < 16; i++) {
    const tx = x0 + rng() * CELL_SIZE;
    const tz = z0 + rng() * CELL_SIZE;
    const ty = terrain.height(tx, tz);
    terrain.normalInto(tx, tz, _normScratch);
    const density = terrain.forest(tx, tz);
    const scale = 0.85 + rng() * 0.75;
    const yaw = rng() * Math.PI * 2;
    if (_normScratch[1] > 0.88 && density > 0.38) {
      trees.push({ x: tx, y: ty, z: tz, scale, yaw });
    } else if (_normScratch[1] > 0.76 && rng() > 0.45) {
      rocks.push({ x: tx, y: ty, z: tz, scale: 0.7 + rng() * 1.1, yaw });
    }
  }

  const hash = hashFloat32Array(positions);
  return {
    key: `${cx},${cz}`,
    cx,
    cz,
    vertexCount,
    triangleCount: segments * segments * 2,
    hash,
    positions,
    normals,
    colors,
    indices,
    trees,
    rocks
  };
}

export function createWorldCells({ scene, terrain, radiusCells = 2 }) {
  const group = new THREE.Group();
  scene.add(group);

  const terrainMat = createToonRimMaterial('terrain', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.38
  });
  const trunkMat = createToonRimMaterial('trunk', {
    color: PALETTE.earthWet,
    rimAlpha: 0.55
  });
  const canopyMat = createToonRimMaterial('canopy', {
    color: PALETTE.foliageMid,
    rimAlpha: 0.55
  });
  const rockMat = createToonRimMaterial('rock', {
    color: PALETTE.concrete,
    rimAlpha: 0.55
  });

  // Horizon skirt (§4.5): low-poly silhouette ring out to 1150 m matching the real heightfield
  const skirtGeo = buildSkirtGeometry(terrain);
  const skirtMesh = new THREE.Mesh(skirtGeo, terrainMat);
  skirtMesh.receiveShadow = false;
  skirtMesh.castShadow = false;
  group.add(skirtMesh);

  // Shared instanced meshes for all loaded cells so total draw calls stay tiny (≤ 25 calls)
  const MAX_TREES = 400;
  const MAX_ROCKS = 250;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7);
  trunkGeo.translate(0, 1.4, 0);
  const canopyGeo = new THREE.IcosahedronGeometry(2.1, 1);
  canopyGeo.scale(1.25, 0.72, 1.25);
  canopyGeo.translate(0, 3.3, 0);
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  rockGeo.scale(1.3, 0.75, 1.1);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, MAX_TREES);
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, MAX_ROCKS);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  trunkInst.frustumCulled = false;
  canopyInst.frustumCulled = false;
  rockInst.frustumCulled = false;
  group.add(trunkInst, canopyInst, rockInst);

  const activeCells = new Map();
  const _dummy = new THREE.Object3D();
  let lastCenterCx = null;
  let lastCenterCz = null;

  function rebuildInstancedProps() {
    let tCount = 0;
    let rCount = 0;
    for (const cell of activeCells.values()) {
      for (let i = 0; i < cell.data.trees.length && tCount < MAX_TREES; i++) {
        const t = cell.data.trees[i];
        _dummy.position.set(t.x, t.y, t.z);
        _dummy.rotation.set(0, t.yaw, 0);
        _dummy.scale.setScalar(t.scale);
        _dummy.updateMatrix();
        trunkInst.setMatrixAt(tCount, _dummy.matrix);
        canopyInst.setMatrixAt(tCount, _dummy.matrix);
        tCount++;
      }
      for (let i = 0; i < cell.data.rocks.length && rCount < MAX_ROCKS; i++) {
        const r = cell.data.rocks[i];
        _dummy.position.set(r.x, r.y + 0.25, r.z);
        _dummy.rotation.set(0, r.yaw, 0);
        _dummy.scale.setScalar(r.scale);
        _dummy.updateMatrix();
        rockInst.setMatrixAt(rCount, _dummy.matrix);
        rCount++;
      }
    }
    trunkInst.count = tCount;
    canopyInst.count = tCount;
    rockInst.count = rCount;
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    rockInst.instanceMatrix.needsUpdate = true;
  }

  function ensureCellsAround(worldX, worldZ) {
    const cx = Math.floor(worldX / CELL_SIZE);
    const cz = Math.floor(worldZ / CELL_SIZE);
    if (cx === lastCenterCx && cz === lastCenterCz) return;
    lastCenterCx = cx;
    lastCenterCz = cz;

    const needed = new Set();
    for (let dz = -radiusCells; dz <= radiusCells; dz++) {
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        const key = `${nx},${nz}`;
        needed.add(key);
        if (!activeCells.has(key)) {
          const dist = Math.max(Math.abs(dx), Math.abs(dz));
          const segs = dist <= 1 ? TIER0_SEGMENTS : TIER1_SEGMENTS;
          const data = buildCellData(terrain, nx, nz, segs);
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
          geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
          geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
          geo.computeBoundingSphere();

          const mesh = new THREE.Mesh(geo, terrainMat);
          mesh.receiveShadow = dist <= 1;
          mesh.castShadow = false;
          group.add(mesh);
          activeCells.set(key, { key, data, mesh });
        }
      }
    }

    for (const [key, entry] of activeCells.entries()) {
      if (!needed.has(key)) {
        group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        activeCells.delete(key);
      }
    }

    rebuildInstancedProps();
    const centerX = cx * CELL_SIZE + CELL_SIZE * 0.5;
    const centerZ = cz * CELL_SIZE + CELL_SIZE * 0.5;
    updateSkirtGeometry(skirtGeo, terrain, centerX, centerZ);
  }

  return {
    group,
    activeCells,
    buildCell(keyOrCx, cz) {
      let cx = keyOrCx;
      if (typeof keyOrCx === 'string') {
        const parts = keyOrCx.split(',').map(Number);
        cx = parts[0];
        cz = parts[1];
      }
      const d = buildCellData(terrain, cx, cz, TIER0_SEGMENTS);
      return {
        key: d.key,
        vertexCount: d.vertexCount,
        triangleCount: d.triangleCount,
        hash: d.hash
      };
    },
    update(dt, playerPos) {
      ensureCellsAround(playerPos.x, playerPos.z);
    },
    dispose() {
      for (const entry of activeCells.values()) entry.mesh.geometry.dispose();
      activeCells.clear();
      skirtGeo.dispose();
      trunkGeo.dispose();
      canopyGeo.dispose();
      rockGeo.dispose();
      scene.remove(group);
    }
  };
}

function buildSkirtGeometry(terrain) {
  const radialSegs = 16;
  const angularSegs = 64;
  const verts = (radialSegs + 1) * (angularSegs + 1);
  const positions = new Float32Array(verts * 3);
  const normals = new Float32Array(verts * 3);
  const colors = new Float32Array(verts * 3);
  const indices = new Uint16Array(radialSegs * angularSegs * 6);

  let k = 0;
  const row = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * row + ia;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  updateSkirtGeometry(geo, terrain, 0, 0);
  return geo;
}

function updateSkirtGeometry(geo, terrain, centerX, centerZ) {
  const radialSegs = 16;
  const angularSegs = 64;
  const positions = geo.attributes.position.array;
  const normals = geo.attributes.normal.array;
  const colors = geo.attributes.color.array;

  let p = 0;
  for (let ir = 0; ir <= radialSegs; ir++) {
    const t = ir / radialSegs;
    const r = SKIRT_INNER_R + (SKIRT_OUTER_R - SKIRT_INNER_R) * t;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const a = (ia / angularSegs) * Math.PI * 2;
      const wx = centerX + Math.cos(a) * r;
      const wz = centerZ + Math.sin(a) * r;
      const wy = terrain.height(wx, wz) - 0.35;
      terrain.normalInto(wx, wz, _normScratch);

      positions[p] = wx;
      positions[p + 1] = wy;
      positions[p + 2] = wz;
      normals[p] = _normScratch[0];
      normals[p + 1] = _normScratch[1];
      normals[p + 2] = _normScratch[2];

      _colScratch.copy(_colGrassMid).lerp(_colEarthDry, t * 0.45);
      colors[p] = _colScratch.r;
      colors[p + 1] = _colScratch.g;
      colors[p + 2] = _colScratch.b;
      p += 3;
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  geo.computeBoundingSphere();
}
