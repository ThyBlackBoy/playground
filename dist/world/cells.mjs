// 128 m × 128 m cell manager with a 3-worker background streaming pool, horizon skirt,
// and time-sliced main-thread commit (≤ 1 cell mesh uploaded per frame so streaming never
// triggers a >50 ms long task, GAME-DESIGN §4.2, §15 #4).

import * as THREE from 'three';
import { CELL_SIZE, mulberry32 } from './terrain.mjs';
import {
  TIER0_SEGMENTS,
  TIER1_SEGMENTS,
  buildCellData,
  hashFloat32Array
} from './cell-builder.mjs';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import { getGrassRoughnessTexture, getGrassAOTex, getEarthRoughnessTexture, getEarthAOTex } from './textures.mjs';

export { buildCellData, hashFloat32Array };

const SKIRT_INNER_R = 260;
const SKIRT_OUTER_R = 3400;
const WORKER_POOL_SIZE = 3;

// Tree canopy bounds in local units: IcosahedronGeometry(2.1) scaled 1.25 × 0.72 and lifted
// 3.3 m. Deliberately a little tighter than the visual mesh so the chase camera can slide
// under a canopy's outer edge without snapping in.
const CANOPY_HALF_XZ = 2.1;
const CANOPY_MIN_Y = 1.7;
const CANOPY_MAX_Y = 4.8;

const _colGrassMid = new THREE.Color(PALETTE.foliageMid);
const _colEarthDry = new THREE.Color(PALETTE.earthDry);
const _colScratch = new THREE.Color();
const _normScratch = [0, 1, 0];


// Instancing shares one geometry across every tree and rock, so silhouette variety has to be
// baked in at build time. Each lobe is a whole low-poly primitive: overlapping them reads as a
// clustered leaf mass instead of the single smooth ellipsoid a lone icosphere gives.
function mergeLobes(lobes) {
 let total = 0;
 const parts = [];
 for (let i = 0; i < lobes.length; i++) {
 const l = lobes[i];
 const g = l.geo.index ? l.geo.toNonIndexed() : l.geo;
 g.scale(l.sx, l.sy, l.sz);
 g.rotateY(l.yaw);
 g.translate(l.x, l.y, l.z);
 const pos = g.getAttribute('position');
 parts.push(pos.array);
 total += pos.array.length;
 if (l.geo.index === null) l.geo.dispose();
 }
 const out = new Float32Array(total);
 let off = 0;
 for (let i = 0; i < parts.length; i++) {
 out.set(parts[i], off);
 off += parts[i].length;
 }
 const geo = new THREE.BufferGeometry();
 geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
 geo.computeVertexNormals();
 geo.computeBoundingSphere();
 return geo;
}

/** Four-lobed canopy: a raised crown above three offset masses, squashed and lifted to the same
 *  world bounds the camera occlusion boxes assume (y 1.7–4.8 m). */
function buildCanopyGeometry() {
 const rng = mulberry32(0x5eed1a7);
 const lobes = [];
 for (let i = 0; i < 3; i++) {
 const a = (i / 3) * Math.PI * 2 + rng() * 0.5;
 const r = 1.42 + rng() * 0.16;
 lobes.push({
 geo: new THREE.IcosahedronGeometry(r, 0),
 x: Math.cos(a) * 0.78,
 y: 3.18 + rng() * 0.22,
 z: Math.sin(a) * 0.78,
 sx: 1, sy: 0.86, sz: 1,
 yaw: rng() * Math.PI * 2
 });
 }
 lobes.push({
 geo: new THREE.IcosahedronGeometry(1.38, 0),
 x: 0, y: 3.72, z: 0,
 sx: 1, sy: 0.8, sz: 1,
 yaw: rng() * Math.PI * 2
 });
 const geo = mergeLobes(lobes);
 geo.scale(1.22, 0.86, 1.22);
 return geo;
}

/** Three interlocking dodecahedra at odd angles: a fractured boulder rather than one clean solid. */
function buildRockGeometry() {
 const rng = mulberry32(0x9a5c3);
 const lobes = [];
 for (let i = 0; i < 3; i++) {
 const a = rng() * Math.PI * 2;
 lobes.push({
 geo: new THREE.DodecahedronGeometry(i === 0 ? 1.0 : 0.62 + rng() * 0.2, 0),
 x: i === 0 ? 0 : Math.cos(a) * 0.62,
 y: i === 0 ? 0 : -0.12 + rng() * 0.3,
 z: i === 0 ? 0 : Math.sin(a) * 0.62,
 sx: 1, sy: 0.74, sz: 0.9,
 yaw: rng() * Math.PI * 2
 });
 }
 const geo = mergeLobes(lobes);
 geo.scale(1.3, 0.75, 1.1);
 return geo;
}

export function createWorldCells({ scene, terrain, radiusCells = 2, occluders = null }) {
  const group = new THREE.Group();
  scene.add(group);

  const texLoader = new THREE.TextureLoader();
  const grassDiff = texLoader.load(new URL('../assets/textures/grass_diff.jpg', import.meta.url).href);
  grassDiff.wrapS = THREE.RepeatWrapping;
  grassDiff.wrapT = THREE.RepeatWrapping;
  grassDiff.repeat.set(14, 14);
  grassDiff.colorSpace = THREE.SRGBColorSpace;
  grassDiff.anisotropy = 4;

  const grassNor = texLoader.load(new URL('../assets/textures/grass_nor.jpg', import.meta.url).href);
  grassNor.wrapS = THREE.RepeatWrapping;
  grassNor.wrapT = THREE.RepeatWrapping;
  grassNor.repeat.set(14, 14);

  const terrainMat = createToonRimMaterial('terrain', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.035,
    map: grassDiff,
    roughnessMap: getGrassRoughnessTexture(14),
    aoMap: getGrassAOTex(14),
    groundDetail: true
  });
  terrainMat.normalMap = grassNor;
  terrainMat.normalScale = new THREE.Vector2(0.75, 0.75);
  const trunkMat = createToonRimMaterial('trunk', {
    color: PALETTE.earthWet,
    rimAlpha: 0.055
  });
  const canopyMat = createToonRimMaterial('canopy', {
    color: PALETTE.foliageMid,
    rimAlpha: 0.055
  });
  const rockMat = createToonRimMaterial('rock', {
    color: PALETTE.concrete,
    rimAlpha: 0.055,
    roughnessMap: getEarthRoughnessTexture(6),
    aoMap: getEarthAOTex(6)
  });

  const skirtGeo = buildSkirtGeometry(terrain);
  const skirtMesh = new THREE.Mesh(skirtGeo, terrainMat);
  skirtMesh.receiveShadow = false;
  skirtMesh.castShadow = false;
  group.add(skirtMesh);

  const MAX_TREES = 400;
  const MAX_ROCKS = 250;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7);
  trunkGeo.translate(0, 1.4, 0);
  const canopyGeo = buildCanopyGeometry();
 const rockGeo = buildRockGeometry();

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
  const pendingKeys = new Set();
  const dispatchQueue = [];
  const readyQueue = [];
  const _dummy = new THREE.Object3D();

  // 3-worker pool (§4.2) for zero-copy background cell building
  const workers = [];
  let workerCursor = 0;
  let inFlightWorkers = 0;
  let reqId = 1;
  const workerUrl = new URL('./worker-worldgen.mjs', import.meta.url);
  if (typeof Worker !== 'undefined') {
    for (let i = 0; i < WORKER_POOL_SIZE; i++) {
      const w = new Worker(workerUrl, { type: 'module' });
      w.onmessage = (e) => {
        inFlightWorkers = Math.max(0, inFlightWorkers - 1);
        const { data } = e.data;
        pendingKeys.delete(data.key);
        readyQueue.push(data);
      };
      workers.push(w);
    }
  }

  let lastCenterCx = null;
  let lastCenterCz = null;
  let lastSkirtCx = null;
  let lastSkirtCz = null;
  let neededKeys = new Set();
  let propsDirty = false;
  const _occPool = [];
  const skirtState = createIncrementalSkirtUpdater(skirtGeo, terrain);

  function commitCellData(data, receiveShadow = true) {
    if (activeCells.has(data.key) || !neededKeys.has(data.key)) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(data.cx * CELL_SIZE + CELL_SIZE * 0.5, 40, data.cz * CELL_SIZE + CELL_SIZE * 0.5),
      CELL_SIZE * 1.4
    );

    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = receiveShadow;
    mesh.castShadow = false;
    group.add(mesh);
    activeCells.set(data.key, { key: data.key, data, mesh });
    propsDirty = true;
  }

  function rebuildInstancedProps() {
    propsDirty = false;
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
        if (occluders) {
          let box = _occPool[tCount];
          if (!box) {
            box = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
            _occPool[tCount] = box;
          }
          const halfXZ = CANOPY_HALF_XZ * t.scale;
          box.minX = t.x - halfXZ;
          box.maxX = t.x + halfXZ;
          box.minZ = t.z - halfXZ;
          box.maxZ = t.z + halfXZ;
          box.minY = t.y + CANOPY_MIN_Y * t.scale;
          box.maxY = t.y + CANOPY_MAX_Y * t.scale;
          occluders[tCount] = box;
        }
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
    if (occluders) occluders.length = tCount;
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    rockInst.instanceMatrix.needsUpdate = true;
  }

  /** Bootstraps initial cells around spawn synchronously once at boot. */
  function primeAround(worldX, worldZ) {
    const cx = Math.floor(worldX / CELL_SIZE);
    const cz = Math.floor(worldZ / CELL_SIZE);
    lastCenterCx = cx;
    lastCenterCz = cz;
    neededKeys = new Set();
    for (let dz = -radiusCells; dz <= radiusCells; dz++) {
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        const key = `${nx},${nz}`;
        neededKeys.add(key);
        if (!activeCells.has(key)) {
          const dist = Math.max(Math.abs(dx), Math.abs(dz));
          const segs = dist <= 1 ? TIER0_SEGMENTS : TIER1_SEGMENTS;
          const data = buildCellData(terrain, nx, nz, segs);
          commitCellData(data, dist <= 1);
        }
      }
    }
    for (const [key, entry] of activeCells.entries()) {
      if (!neededKeys.has(key)) {
        group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        activeCells.delete(key);
        propsDirty = true;
      }
    }
    rebuildInstancedProps();
    dispatchQueue.length = 0;
    readyQueue.length = 0;
    propsDirty = false;
    lastSkirtCx = cx;
    lastSkirtCz = cz;
    skirtState.setTarget(cx * CELL_SIZE + CELL_SIZE * 0.5, cz * CELL_SIZE + CELL_SIZE * 0.5, true);
  }

  function update(dt, playerPos) {
    const cx = Math.floor(playerPos.x / CELL_SIZE);
    const cz = Math.floor(playerPos.z / CELL_SIZE);

    if (lastCenterCx === null) {
      primeAround(playerPos.x, playerPos.z);
      return;
    }

    if (cx !== lastCenterCx || cz !== lastCenterCz) {
      lastCenterCx = cx;
      lastCenterCz = cz;
      const nextNeeded = new Set();
      for (let dz = -radiusCells; dz <= radiusCells; dz++) {
        for (let dx = -radiusCells; dx <= radiusCells; dx++) {
          const nx = cx + dx;
          const nz = cz + dz;
          const key = `${nx},${nz}`;
          nextNeeded.add(key);
          if (!activeCells.has(key) && !pendingKeys.has(key)) {
            const dist = Math.max(Math.abs(dx), Math.abs(dz));
            const segs = dist <= 1 ? TIER0_SEGMENTS : TIER1_SEGMENTS;
            if (workers.length > 0) {
              pendingKeys.add(key);
              dispatchQueue.push({ key, nx, nz, segs });
            } else {
              readyQueue.push(buildCellData(terrain, nx, nz, segs));
            }
          }
        }
      }
      neededKeys = nextNeeded;

      for (const [key, entry] of activeCells.entries()) {
        if (!neededKeys.has(key)) {
          group.remove(entry.mesh);
          entry.mesh.geometry.dispose();
          activeCells.delete(key);
          propsDirty = true;
        }
      }
      if (lastSkirtCx === null || Math.abs(cx - lastSkirtCx) >= 2 || Math.abs(cz - lastSkirtCz) >= 2) {
        lastSkirtCx = cx;
        lastSkirtCz = cz;
        skirtState.setTarget(cx * CELL_SIZE + CELL_SIZE * 0.5, cz * CELL_SIZE + CELL_SIZE * 0.5, false);
      }
    }

    // Stagger worker dispatches (round-robin across the 3-worker pool, max 1 in-flight at a time
    // on low-core CPUs) so cell crossings never starve the main thread.
    if (dispatchQueue.length > 0 && workers.length > 0 && inFlightWorkers < 1) {
      const job = dispatchQueue.shift();
      if (neededKeys.has(job.key) && !activeCells.has(job.key)) {
        const w = workers[workerCursor];
        workerCursor = (workerCursor + 1) % workers.length;
        inFlightWorkers++;
        w.postMessage({ id: reqId++, seed: terrain.seed, cx: job.nx, cz: job.nz, segments: job.segs });
      } else {
        pendingKeys.delete(job.key);
      }
    }

    // Time-slice main-thread work: either advance 2 rings of the horizon skirt,
    // or commit 1 worker-built cell, or refresh instanced props (keeps every frame < 2.5 ms).
    if (skirtState.stepRing()) {
      return;
    }
    if (readyQueue.length > 0) {
      const nextData = readyQueue.shift();
      const dist = Math.max(Math.abs(nextData.cx - lastCenterCx), Math.abs(nextData.cz - lastCenterCz));
      commitCellData(nextData, dist <= 1);
    } else if (propsDirty) {
      rebuildInstancedProps();
    }
  }

  return {
    group,
    activeCells,
    workerCount: WORKER_POOL_SIZE,
    primeAround,
    flushPending() {
      dispatchQueue.length = 0;
      readyQueue.length = 0;
      propsDirty = false;
      while (skirtState.stepRing()) { /* finish in-progress horizon skirt rings */ }
    },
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
    update,
    dispose() {
      for (const w of workers) w.terminate();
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
  return geo;
}

function createIncrementalSkirtUpdater(geo, terrain) {
  const radialSegs = 16;
  const angularSegs = 64;
  let targetX = 0;
  let targetZ = 0;
  let ringCursor = (radialSegs + 1) * 2;

  function computeHalfRing(halfIdx) {
    const ir = halfIdx >> 1;
    const isSecondHalf = (halfIdx & 1) === 1;
    const iaStart = isSecondHalf ? (angularSegs >> 1) + 1 : 0;
    const iaEnd = isSecondHalf ? angularSegs : (angularSegs >> 1);
    const positions = geo.attributes.position.array;
    const normals = geo.attributes.normal.array;
    const colors = geo.attributes.color.array;
    const t = ir / radialSegs;
    // Quadratic radial spacing keeps near skirt rings detailed while reaching 3.4 km (§4.5)
    const r = SKIRT_INNER_R + (SKIRT_OUTER_R - SKIRT_INNER_R) * (t * t);
    let p = (ir * (angularSegs + 1) + iaStart) * 3;
    for (let ia = iaStart; ia <= iaEnd; ia++) {
      const a = (ia / angularSegs) * Math.PI * 2;
      const wx = targetX + Math.cos(a) * r;
      const wz = targetZ + Math.sin(a) * r;
      const wy = terrain.height(wx, wz) - 0.35;

      positions[p] = wx;
      positions[p + 1] = wy;
      positions[p + 2] = wz;
      normals[p] = 0;
      normals[p + 1] = 1;
      normals[p + 2] = 0;

      _colScratch.copy(_colGrassMid).lerp(_colEarthDry, t * 0.45);
      colors[p] = _colScratch.r;
      colors[p + 1] = _colScratch.g;
      colors[p + 2] = _colScratch.b;
      p += 3;
    }
  }

  const totalHalves = (radialSegs + 1) * 2;

  return {
    setTarget(cx, cz, immediate = false) {
      targetX = cx;
      targetZ = cz;
      if (immediate) {
        for (let h = 0; h < totalHalves; h++) computeHalfRing(h);
        ringCursor = totalHalves;
        geo.attributes.position.needsUpdate = true;
        geo.attributes.normal.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      } else {
        ringCursor = 0;
      }
    },
    stepRing() {
      if (ringCursor >= totalHalves) return false;
      computeHalfRing(ringCursor++);
      if (ringCursor >= totalHalves) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.normal.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      }
      return true;
    }
  };
}
