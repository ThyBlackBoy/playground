// True Real-World OpenFreeMap/OSM Geometry Builders for Great Wide Naija:
//  1. Exact Polygon Footprint Building Extrusion (matches real-world building shapes & street angles!)
//  2. Seamless Connected Road Segments + Rounded Corner/Intersection Junctions (zero corner gaps!)
//
// Pure ES Module, zero new materials, merged per-tile for minimal draw calls.

import * as THREE from 'three';
import { applyRoadBoxUVs } from './textures.mjs';

const _tmpColor = new THREE.Color();

export function paintGeometry(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.uv) {
    const cnt = nonIdx.attributes.position.count;
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  const count = nonIdx.attributes.position.count;
  const cols = new Float32Array(count * 3);
  _tmpColor.setHex(hex);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = _tmpColor.r;
    cols[i * 3 + 1] = _tmpColor.g;
    cols[i * 3 + 2] = _tmpColor.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return nonIdx;
}

/**
 * Extrudes an exact real-world OSM polygon ring into a 3D building with proper
 * world-meter UVs (1 bay per 3.4m, 1 story per 3.4m) so angled, L-shaped, and
 * courtyard buildings match real map geometry 1-to-1 instead of axis-aligned boxes.
 */
export function buildExactPolygonBuilding(pts, gy, height, wallHex, roofHex) {
  if (!pts || pts.length < 3) return null;

  // Build 2D shape in (x, -z) plane (standard Three.js XZ ground mapping after rotateX(-PI/2))
  const shapePts = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i > 0) {
      const prev = pts[i - 1];
      if (Math.hypot(p.x - prev.x, p.z - prev.z) < 0.25) continue;
    }
    shapePts.push(new THREE.Vector2(p.x, -p.z));
  }
  if (shapePts.length < 3) return null;
  // Remove duplicate closing point
  const first = shapePts[0];
  const last = shapePts[shapePts.length - 1];
  if (first.distanceTo(last) < 0.25) shapePts.pop();
  if (shapePts.length < 3) return null;

  try {
    const shape = new THREE.Shape(shapePts);
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1
    });
    // Rotate from XY+Z(depth) into XZ+Y(height)
    extrude.rotateX(-Math.PI * 0.5);
    extrude.translate(0, gy - 0.35, 0);

    // Recompute clean world-meter UVs on side walls so windows align vertically & never stretch
    const pos = extrude.attributes.position;
    const nrm = extrude.attributes.normal;
    const uv = extrude.attributes.uv;
    if (pos && nrm && uv) {
      for (let i = 0; i < pos.count; i++) {
        const ny = Math.abs(nrm.getY(i));
        if (ny < 0.5) {
          const px = pos.getX(i);
          const py = pos.getY(i) - (gy - 0.35);
          const pz = pos.getZ(i);
          const nx = Math.abs(nrm.getX(i));
          const uCoord = (nx > 0.5 ? pz : px) / 13.6;
          const vCoord = py / 13.6;
          uv.setXY(i, uCoord, vCoord);
        } else {
          uv.setXY(i, 0.1, 0.1);
        }
      }
      uv.needsUpdate = true;
    }

    const wallGeo = paintGeometry(extrude, wallHex);
    // Bake ground-contact & roof-eave Ambient Occlusion (AO) into building wall vertex colors
    const wPos = wallGeo.attributes.position;
    const wCol = wallGeo.attributes.color;
    if (wPos && wCol) {
      for (let i = 0; i < wPos.count; i++) {
        const relY = Math.max(0, wPos.getY(i) - (gy - 0.35));
        const baseAo = 0.74 + 0.26 * Math.min(1, relY / 2.6);
        const topAo = relY > height - 0.8 ? 0.90 : 1.0;
        const ao = baseAo * topAo;
        wCol.setXYZ(i, wCol.getX(i) * ao, wCol.getY(i) * ao, wCol.getZ(i) * ao);
      }
      wCol.needsUpdate = true;
    }

    // Flat architectural roof slab matching exact polygon footprint
    const roofShapeGeo = new THREE.ShapeGeometry(shape);
    roofShapeGeo.rotateX(-Math.PI * 0.5);
    roofShapeGeo.translate(0, gy + height - 0.31, 0);
    const roofGeo = paintGeometry(roofShapeGeo, roofHex);

    return { wallGeo, roofGeo };
  } catch {
    return null;
  }
}

/**
 * Builds a true 3D sloped, terrain-hugging road segment + endpoint-matched asphalt junction
 * caps so roads smoothly follow hills/valleys with ZERO floating stairs, ZERO clipping, and ZERO Z-fighting.
 */
export function appendConnectedRoadSegment({
  p1,
  p2,
  rw,
  y1,
  y2,
  my,
  isBridge,
  isExpressway,
  surfaceOnly = false,
  joinStart = true,
  joinEnd = true,
  surfaceTint = 0xb0b4ba,
  roadCount,
  roadGeos,
  junctionSet
}) {
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.1) return false;

  const h1 = y1 != null ? y1 : my;
  const h2 = y2 != null ? y2 : my;
  const dy = h2 - h1;
  const len3d = Math.hypot(len, dy);
  const mx = (p1.x + p2.x) * 0.5;
  const mz = (p1.z + p2.z) * 0.5;
  const midY = (h1 + h2) * 0.5;
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, len);

  // Pure ash-grey asphalt tint (multiplies cleanly with the ash-grey road texture)
  const asphaltTint = isBridge ? 0xc4c8ce : isExpressway ? 0xb8bcc2 : surfaceTint;
  if (surfaceOnly) {
    const ribbon = new THREE.PlaneGeometry(rw, len3d + 0.55);
    ribbon.rotateX(-Math.PI * 0.5);
    ribbon.rotateX(-Math.atan2(dy, len));
    ribbon.rotateY(yaw);
    ribbon.translate(mx, midY + 0.025, mz);
    const uv = ribbon.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len3d / 9);
    roadGeos.push(paintGeometry(ribbon, asphaltTint));
    ribbon.dispose();
  } else {
    const deckH = isBridge ? 1.05 : 0.72;
    const seg = applyRoadBoxUVs(new THREE.BoxGeometry(rw, deckH, len3d + 0.45), len3d + 0.45);
    if (Math.abs(pitch) > 0.002) seg.rotateX(pitch);
    seg.rotateY(yaw);
    seg.translate(mx, midY - deckH * 0.46, mz);
    roadGeos.push(paintGeometry(seg, asphaltTint));
    seg.dispose();
  }

  // Seamless rounded asphalt junction disc placed at each endpoint's exact elevation (zero staircase steps!)
  const endpoints = [[p1, h1, joinStart], [p2, h2, joinEnd]];
  for (const [pt, eh, join] of endpoints) {
    if (!join) continue;
    const jKey = `${pt.x.toFixed(2)},${pt.z.toFixed(2)},${eh.toFixed(2)},${rw}`;
    if (!junctionSet.has(jKey)) {
      junctionSet.add(jKey);
      const discH = isBridge ? 1.02 : 0.68;
      const disc = surfaceOnly
        ? new THREE.CircleGeometry(rw * 0.5, 10).rotateX(-Math.PI / 2)
        : new THREE.CylinderGeometry(rw * 0.5, rw * 0.5, discH, 10);
      // Map top cap UVs to the pure asphalt center of the road texture (u=0.35) so no kerb stripes appear in junctions!
      const uv = disc.attributes.uv;
      if (uv) {
        for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.35, 0.5);
        uv.needsUpdate = true;
      }
      disc.translate(pt.x, surfaceOnly ? eh + 0.027 : eh - discH * 0.47, pt.z);
      roadGeos.push(paintGeometry(disc, asphaltTint));
      disc.dispose();
    }
  }

  if (surfaceOnly) return true;

  if (isBridge && roadCount % 2 === 0) {
    const pier = new THREE.BoxGeometry(rw * 0.58, 8.2, 2.2);
    pier.rotateY(yaw);
    pier.translate(mx, midY - 4.8, mz);
    roadGeos.push(paintGeometry(pier, 0xd4d7dc));
  }

  // Bridge side safety barriers (subtle concrete crash rails)
  if (isBridge && len > 5) {
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.32, 0.78, len3d + 0.2);
      if (Math.abs(pitch) > 0.002) rail.rotateX(pitch);
      rail.rotateY(yaw);
      const perpX = Math.cos(yaw) * (rw * 0.48) * side;
      const perpZ = -Math.sin(yaw) * (rw * 0.48) * side;
      rail.translate(mx + perpX, midY + 0.42, mz + perpZ);
      roadGeos.push(paintGeometry(rail, 0xe2e6eb));
    }
  }

  // Expressway center median divider + double-arm streetlamps
  if (isExpressway || (isBridge && len > 14)) {
    const median = new THREE.BoxGeometry(0.48, 0.62, len3d + 0.2);
    if (Math.abs(pitch) > 0.002) median.rotateX(pitch);
    median.rotateY(yaw);
    median.translate(mx, midY + 0.32, mz);
    roadGeos.push(paintGeometry(median, 0xd8dce0));

    if (roadCount % 6 === 0) {
      const pole = new THREE.BoxGeometry(0.20, 6.0, 0.20);
      pole.translate(mx, midY + 3.0, mz);
      roadGeos.push(paintGeometry(pole, 0x454a52));
      const arm = new THREE.BoxGeometry(3.0, 0.16, 0.20);
      arm.rotateY(yaw);
      arm.translate(mx, midY + 5.95, mz);
      roadGeos.push(paintGeometry(arm, 0xe8edf2));
    }
  }

  return true;
}
