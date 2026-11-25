// Landmark #1: Zuma Rock (Suleja, 9.33 N 7.22 E) — GAME-DESIGN §10.1, §17 M3, §18.
//
// Authored monolith shell with the iconic south-facing natural rock "face" fissures,
// climbable shoulder trail with stone cairns & viewing terrace, Suleja village at the foot,
// and a distant Abuja skyline silhouette visible from the shoulder.
//
// Shares ZUMA_ANCHOR, ZUMA_VILLAGE, ZUMA_SHOULDER, and ZUMA_TRAIL_POINTS with terrain.mjs
// so the silhouette seen from 3 km away is the exact same rock you climb.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ZUMA_ANCHOR,
  ZUMA_VILLAGE,
  ZUMA_SHOULDER,
  ZUMA_TRAIL_POINTS,
  hash3,
  mulberry32
} from '../terrain.mjs';
import { PALETTE, createToonRimMaterial } from '../../core/renderer.mjs';

const INTERACT_RADIUS = 3.2;
const WALL_COLORS = [0xd8c8a8, 0xcfc6b4, 0xc9a87c, 0xc2b292];
const ROOF_COLORS = [PALETTE.roofRust, PALETTE.roofZinc, PALETTE.roofPaint];
const FABRIC_COLORS = [0xd96a2b, 0xe8b93a, 0x2f7a6a, 0xb8334f];

function paintGeo(geo, hex) {
  const col = new THREE.Color(hex);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 3) {
    arr[i] = col.r;
    arr[i + 1] = col.g;
    arr[i + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Builds the authored Zuma Rock granite inselberg: a broad squat dome with near-vertical
 * lower cliffs and a rounded convex crown, weathered bedding bands, and the iconic shadowed
 * "face" clefts on the south face facing Suleja village.
 */
function buildMonolithGeometry(terrain) {
  const baseY = terrain.villageBaseY;
  const radialSegs = 72;
  const heightSegs = 28;
  const geo = new THREE.CylinderGeometry(1, 1, 1, radialSegs, heightSegs, false);
  geo.deleteAttribute('uv');

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  // Warm weathered granite; the mass is lit from above, so the crown reads lighter than the walls.
  const colBase = new THREE.Color(0x8b7761);
  const colDark = new THREE.Color(0x453a2e);
  const colCrown = new THREE.Color(0xa2927c);
  const colFoot = new THREE.Color(0x6f6a3e);
  const colFace = new THREE.Color(0x25201c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i); // -0.5 .. +0.5
    const pz = pos.getZ(i);

    const hFrac = py + 0.5; // 0 at foot, 1 at summit
    const angle = Math.atan2(pz, px);

    // Squat inselberg profile: near-vertical lower cliffs, a gently convex upper flank,
    // then an ellipsoidal cap so the summit closes as a rounded dome instead of a cone.
    let radiusScale;
    if (hFrac < 0.34) {
      radiusScale = 1.0 - (hFrac / 0.34) * 0.05;
    } else if (hFrac < 0.68) {
      radiusScale = 0.95 - ((hFrac - 0.34) / 0.34) * 0.13;
    } else {
      const crownT = (hFrac - 0.68) / 0.32;
      radiusScale = 0.82 * Math.sqrt(Math.max(0, 1 - crownT * crownT));
    }

    // Multilobed bornhardt plan: three very low harmonics give the dome asymmetric bulging
    // shoulders. The tallest crest harmonic stays well under Nyquist for `radialSegs`
    // (9 cycles over 72 segments = 8 samples/cycle) so it reads as a rounded crag ridge
    // instead of aliasing into per-column ridges that the rim shader inks as dark streaks.
    const lobes = Math.sin(angle * 2 + 0.7) * 0.06
        + Math.sin(angle * 3 - 1.3) * 0.035
        + Math.sin(angle * 5 + 2.1) * 0.022;
    const flute = radiusScale * (lobes + Math.sin(angle * 9 + 0.4) * 0.018);
    const rx = 132 * (radiusScale + flute);
    const rz = 96 * (radiusScale + flute);

    // Carve subtle indentation on the SE flank where the walkable shoulder trail hugs the rock
    const isEastShoulder = angle > 0.25 && angle < 1.15 && hFrac < 0.34;
    const shoulderCut = isEastShoulder ? 0.86 : 1.0;

    const wx = ZUMA_ANCHOR.x + px * rx * shoulderCut;
    const wz = ZUMA_ANCHOR.z + pz * rz * shoulderCut;
    const wy = baseY - 6 + hFrac * 130;

    pos.setXYZ(i, wx, wy, wz);

    // Coloration: slope/height weathering (no vertical smearing) + broad bedding bands +
    // scrub-tinted granite at the foot, then the south-facing "human face" fissures.
    const wallShade = 1 - Math.min(1, Math.abs(hFrac - 0.2) / 0.24);
    const band = 0.5 + 0.5 * Math.sin(hFrac * 8.5 + Math.sin(angle * 2) * 0.6);
    tmp.copy(colBase).lerp(colDark, Math.min(1, wallShade * 0.28 + band * 0.16));
    if (hFrac > 0.58) tmp.lerp(colCrown, Math.min(1, (hFrac - 0.58) * 1.8));
    if (hFrac < 0.14) tmp.lerp(colFoot, ((0.14 - hFrac) / 0.14) * 0.75);

    // South face (pz > 0): real inselbergs weather into narrow vertical clefts and gullies
    // where runoff concentrates — they do not wear drawn features. A few thin dark fissure
    // bands plus a broad runoff stain read as the traditional "face" at a glance, while
    // holding up as believable rock texture from every other angle and distance.
    if (pz > 0.55) {
      const faceMask = Math.min(1, (pz - 0.55) / 0.3);
      const cleft = Math.sin(px * 6.4 + 1.05) * Math.sin(px * 2.1 - 0.4);
      if (cleft > 0.45) tmp.lerp(colFace, ((cleft - 0.45) / 0.55) * 0.55 * faceMask);
      const stain = Math.max(0, 1 - Math.abs(hFrac - 0.26) / 0.22);
      tmp.lerp(colDark, stain * 0.22 * faceMask);
    }
    // Ground contact darkening: the foot of the rock sits in its own cast shadow.
    if (hFrac < 0.09) tmp.lerp(colDark, (1 - hFrac / 0.09) * 0.45);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Weld the seam where the cylinder wraps (and the collapsed apex) before computing normals,
  // otherwise the duplicated seam vertices keep split normals and draw a hard line down the rock.
  const welded = mergeVertices(geo, 1e-4);
  geo.dispose();
  welded.computeVertexNormals();
  return welded;
}

/** Builds a distant Abuja skyline silhouette (National Mosque dome + Aso ridge + towers) visible from the shoulder. */
function buildAbujaSkyline(terrain) {
  const geos = [];
  const cx = ZUMA_ANCHOR.x + 880;
  const cz = ZUMA_ANCHOR.z + 1850;
  const baseY = terrain.height(cx, cz) - 6;

  // National Mosque central golden dome & 4 minarets
  const dome = new THREE.SphereGeometry(28, 12, 8);
  dome.deleteAttribute('uv');
  dome.translate(cx, baseY + 58, cz);
  geos.push(paintGeo(dome, PALETTE.goldAccent));

  const hall = new THREE.BoxGeometry(74, 48, 74);
  hall.deleteAttribute('uv');
  hall.translate(cx, baseY + 24, cz);
  geos.push(paintGeo(hall, 0xd8d0c0));

  for (const [mx, mz] of [[-46, -46], [46, -46], [-46, 46], [46, 46]]) {
    const min = new THREE.CylinderGeometry(4.5, 6, 92, 6);
    min.deleteAttribute('uv');
    min.translate(cx + mx, baseY + 46, cz + mz);
    geos.push(paintGeo(min, 0xd8d0c0));
  }

  // Central Business District skyline towers
  const towers = [
    [-190, 40, 38, 95, 34],
    [-125, -20, 42, 118, 38],
    [135, 30, 40, 108, 36],
    [210, -15, 36, 86, 36],
    [280, 25, 44, 124, 40]
  ];
  for (const [dx, dz, w, h, d] of towers) {
    const t = new THREE.BoxGeometry(w, h, d);
    t.deleteAttribute('uv');
    t.translate(cx + dx, baseY + h * 0.5, cz + dz);
    geos.push(paintGeo(t, 0x8a95a0));
  }

  return mergeGeometries(geos, false);
}

export function createZumaLandmark({ scene, terrain }) {
  const group = new THREE.Group();
  scene.add(group);

  const colliders = [];
  const interactables = [];

  // 1. Authored Zuma Rock Monolith (1 draw call, visible from 3 km away)
  const monolithMat = createToonRimMaterial('zumaMonolith', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.02,
    groundDetail: true // world-space granite grain layered over the authored vertex weathering
  });
  const monolithGeo = buildMonolithGeometry(terrain);
  const monolithMesh = new THREE.Mesh(monolithGeo, monolithMat);
  monolithMesh.castShadow = false; // terrain heightfield + skirt handle broad ground contact; saves shadow caster budget
  monolithMesh.receiveShadow = true;
  monolithMesh.frustumCulled = false;
  group.add(monolithMesh);

  // 2. Distant Abuja Skyline Silhouette visible from Zuma Shoulder (1 draw call)
  const abujaGeo = buildAbujaSkyline(terrain);
  const abujaMesh = new THREE.Mesh(abujaGeo, monolithMat);
  abujaMesh.frustumCulled = false;
  group.add(abujaMesh);

  // 3. Suleja Village at the foot of Zuma Rock (2 merged meshes: walls + roofs, plus instanced trail cairns)
  const wallGeos = [];
  const roofGeos = [];
  const rng = mulberry32(hash3(terrain.seed, 933, 722));

  // Place 14 village compounds in a crescent south/west/east of the village square facing Zuma Rock
  const villageRadius = 38;
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 1.45 + Math.PI * 0.78;
    const dist = villageRadius + (i % 3) * 14 + rng() * 6;
    const hx = ZUMA_VILLAGE.x + Math.cos(angle) * dist;
    const hz = ZUMA_VILLAGE.z + Math.sin(angle) * dist;
    // Keep the trailhead corridor north toward Zuma Rock open
    if (Math.abs(hx - ZUMA_VILLAGE.x) < 16 && hz < ZUMA_VILLAGE.z) continue;

    const hy = terrain.height(hx, hz);
    const w = 5.5 + rng() * 3.8;
    const d = 4.8 + rng() * 3.2;
    const h = 3.2 + rng() * 2.2;
    const yaw = Math.atan2(ZUMA_VILLAGE.x - hx, ZUMA_VILLAGE.z - hz);

    const wGeo = new THREE.BoxGeometry(w, h, d);
    wGeo.deleteAttribute('uv');
    wGeo.rotateY(yaw);
    wGeo.translate(hx, hy + h * 0.5 - 0.25, hz);
    wallGeos.push(paintGeo(wGeo, WALL_COLORS[i % WALL_COLORS.length]));

    const rGeo = new THREE.ConeGeometry(Math.hypot(w, d) * 0.58, 1.35, 4);
    rGeo.deleteAttribute('uv');
    rGeo.rotateY(yaw + Math.PI * 0.25);
    rGeo.translate(hx, hy + h + 0.35, hz);
    roofGeos.push(paintGeo(rGeo, ROOF_COLORS[i % ROOF_COLORS.length]));

    colliders.push({
      minX: hx - w * 0.5,
      maxX: hx + w * 0.5,
      minZ: hz - d * 0.5,
      maxZ: hz + d * 0.5,
      maxY: hy + h
    });
  }

  // Village Trailhead Signpost & Zuma Shoulder Viewing Terrace Rail
  const trailheadX = ZUMA_VILLAGE.x + 4;
  const trailheadZ = ZUMA_VILLAGE.z - 14;
  const trailheadY = terrain.height(trailheadX, trailheadZ);
  const postGeo = new THREE.BoxGeometry(2.4, 2.2, 0.22);
  postGeo.deleteAttribute('uv');
  postGeo.translate(trailheadX, trailheadY + 1.1, trailheadZ);
  roofGeos.push(paintGeo(postGeo, 0x2f7a6a));

  const shoulderY = terrain.height(ZUMA_SHOULDER.x, ZUMA_SHOULDER.z);
  const railGeo = new THREE.BoxGeometry(7.2, 1.05, 0.24);
  railGeo.deleteAttribute('uv');
  railGeo.rotateY(-0.35);
  railGeo.translate(ZUMA_SHOULDER.x + 2.2, shoulderY + 0.52, ZUMA_SHOULDER.z + 5.4);
  wallGeos.push(paintGeo(railGeo, PALETTE.earthWet));

  const plaqueGeo = new THREE.BoxGeometry(1.8, 1.5, 0.18);
  plaqueGeo.deleteAttribute('uv');
  plaqueGeo.rotateY(-0.35);
  plaqueGeo.translate(ZUMA_SHOULDER.x - 1.5, shoulderY + 0.75, ZUMA_SHOULDER.z + 4.2);
  roofGeos.push(paintGeo(plaqueGeo, PALETTE.goldAccent));

  // Reuse existing streetWall & streetRoof toon/rim materials (0 new materials!)
  const wallMat = createToonRimMaterial('streetWall', { color: 0xffffff, vertexColors: true, rimAlpha: 0.048 });
  const roofMat = createToonRimMaterial('streetRoof', { color: 0xffffff, vertexColors: true, rimAlpha: 0.055 });

  const villageWalls = new THREE.Mesh(mergeGeometries(wallGeos, false), wallMat);
  villageWalls.castShadow = true;
  villageWalls.receiveShadow = true;
  const villageRoofs = new THREE.Mesh(mergeGeometries(roofGeos, false), roofMat);
  villageRoofs.castShadow = true;
  villageRoofs.receiveShadow = true;
  group.add(villageWalls, villageRoofs);

  // 4. Instanced Stone Cairns along the climbable shoulder trail + Village Trading Umbrellas
  const cairnGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const cairnMat = createToonRimMaterial('rock', { color: PALETTE.concrete, rimAlpha: 0.055 });
  const cairnPositions = [];
  for (let i = 0; i < ZUMA_TRAIL_POINTS.length - 1; i++) {
    const [ax, az] = ZUMA_TRAIL_POINTS[i];
    const [bx, bz] = ZUMA_TRAIL_POINTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    for (let s = 0; s < 3; s++) {
      const t = (s + 0.5) / 3;
      const side = s % 2 === 0 ? 1 : -1;
      const cx = ax + dx * t + nx * side * 7.2;
      const cz = az + dz * t + nz * side * 7.2;
      cairnPositions.push([cx, terrain.height(cx, cz) + 0.35, cz]);
    }
  }
  const cairnInst = new THREE.InstancedMesh(cairnGeo, cairnMat, cairnPositions.length);
  cairnInst.castShadow = true;
  cairnInst.receiveShadow = true;
  const _dummy = new THREE.Object3D();
  for (let i = 0; i < cairnPositions.length; i++) {
    const [cx, cy, cz] = cairnPositions[i];
    _dummy.position.set(cx, cy, cz);
    _dummy.rotation.set(0, i * 0.9, 0);
    _dummy.scale.set(1.1, 0.85, 1.1);
    _dummy.updateMatrix();
    cairnInst.setMatrixAt(i, _dummy.matrix);
  }
  cairnInst.instanceMatrix.needsUpdate = true;
  group.add(cairnInst);

  // Village umbrellas (8 instances)
  const umbGeo = new THREE.ConeGeometry(1.4, 0.75, 7);
  umbGeo.translate(0, 2.25, 0);
  const umbMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.05 });
  const umbInst = new THREE.InstancedMesh(umbGeo, umbMat, 8);
  const _col = new THREE.Color();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ux = ZUMA_VILLAGE.x + Math.cos(a) * 18;
    const uz = ZUMA_VILLAGE.z + Math.sin(a) * 18;
    _dummy.position.set(ux, terrain.height(ux, uz), uz);
    _dummy.rotation.set(0, a, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    umbInst.setMatrixAt(i, _dummy.matrix);
    umbInst.setColorAt(i, _col.setHex(FABRIC_COLORS[i % FABRIC_COLORS.length]));
  }
  umbInst.instanceMatrix.needsUpdate = true;
  if (umbInst.instanceColor) umbInst.instanceColor.needsUpdate = true;
  group.add(umbInst);

  // 5. Landmark Interactables
  interactables.push(
    {
      id: 'zuma-village-sign',
      kind: 'landmark',
      x: trailheadX,
      y: trailheadY,
      z: trailheadZ,
      prompt: 'Press E · Read Zuma Rock Village Trailhead',
      reply: 'Zuma Rock, Suleja (9.33°N 7.22°E) — Follow the laterite cairn trail east to climb to the Shoulder Overlook.'
    },
    {
      id: 'zuma-shoulder-plaque',
      kind: 'landmark',
      x: ZUMA_SHOULDER.x,
      y: shoulderY,
      z: ZUMA_SHOULDER.z,
      prompt: 'Press E · Survey Abuja Skyline from Zuma Shoulder',
      reply: 'Zuma Rock Shoulder (+62 m) — Looking south across Suleja toward Abuja National Mosque & the FCT skyline.'
    }
  );

  const villageSpawn = {
    x: ZUMA_VILLAGE.x,
    y: terrain.height(ZUMA_VILLAGE.x, ZUMA_VILLAGE.z),
    z: ZUMA_VILLAGE.z,
    yaw: 0 // Looking directly north (-Z) up at Zuma Rock!
  };

  const shoulderSpawn = {
    x: ZUMA_SHOULDER.x,
    y: shoulderY,
    z: ZUMA_SHOULDER.z,
    yaw: Math.PI * 0.82 // Looking south-southeast out over the valley toward Abuja!
  };

  return {
    group,
    anchor: ZUMA_ANCHOR,
    villageSpawn,
    shoulderSpawn,
    peakHeight: terrain.villageBaseY + 124,
    colliders,
    interactables,
    findNearestInteractable(playerPos) {
      let best = null;
      let bestDist = INTERACT_RADIUS;
      for (let i = 0; i < interactables.length; i++) {
        const item = interactables[i];
        const d = Math.hypot(playerPos.x - item.x, playerPos.z - item.z);
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      }
      return best;
    },
    update() {},
    dispose() {
      monolithGeo.dispose();
      abujaGeo.dispose();
      cairnGeo.dispose();
      umbGeo.dispose();
      scene.remove(group);
    }
  };
}
