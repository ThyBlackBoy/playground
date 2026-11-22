// Procedural Nigerian Roof Silhouettes & Rooftop Architectural Details (Milestone 2).
//
// Upgrades flat box buildings with:
//  - Hipped / pitched corrugated roofs for residential & suburban buildings (h <= 11m)
//  - Stepped tower setbacks, rooftop mechanical penthouses & GeePee-style water tanks (h > 11m)
// Merged directly into each tile's existing wallGeos / roofGeos (0 extra draw calls, 0 new materials).

import * as THREE from 'three';

const _col = new THREE.Color();

function paintNonIndexed(geo, hex) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.uv) {
    const cnt = nonIdx.attributes.position.count;
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
  }
  _col.setHex(hex);
  const count = nonIdx.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = _col.r;
    arr[i * 3 + 1] = _col.g;
    arr[i * 3 + 2] = _col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return nonIdx;
}

/**
 * Appends a hipped/pitched roof (residential) OR rooftop parapet/penthouse/water tank (commercial)
 * directly into the tile's merged wallGeos & roofGeos arrays.
 * Returns true if a pitched roof replaced the flat cap, false if the caller should keep its flat roof.
 */
export function appendBuildingRoofDetails({
  cx,
  cz,
  w,
  d,
  gy,
  h,
  roofHex,
  wallHex,
  seedIdx,
  isLod0,
  isNorthSahel,
  wallGeos,
  roofGeos
}) {
  // 1. Pitched / hipped corrugated roofs on residential buildings (except flat-roof Sahelian north)
  if (!isNorthSahel && h <= 11.2 && w >= 4.2 && d >= 4.2 && w <= 34 && d <= 34 && (seedIdx % 3 !== 0)) {
    const pitchH = Math.min(3.4, Math.max(1.3, Math.min(w, d) * 0.24));
    const hip = new THREE.ConeGeometry(0.72, pitchH, 4, 1);
    hip.rotateY(Math.PI * 0.25);
    hip.scale(w + 0.55, 1, d + 0.55);
    hip.translate(cx, gy + h + pitchH * 0.5 - 0.15, cz);
    roofGeos.push(paintNonIndexed(hip, roofHex));
    return true;
  }

  // 2. Commercial / mid-rise / skyscraper rooftop details at LOD0 (penthouse, setback, or water tank)
  if (isLod0 && h > 11.2 && w >= 6.5 && d >= 6.5) {
    const style = seedIdx % 3;
    if (style === 0) {
      // Stepped upper mechanical penthouse / elevator core
      const pw = Math.min(w * 0.52, 12);
      const pd = Math.min(d * 0.52, 12);
      const ph = Math.min(4.2, Math.max(2.2, h * 0.11));
      const core = new THREE.BoxGeometry(pw, ph, pd);
      core.translate(cx, gy + h + ph * 0.5 - 0.1, cz);
      roofGeos.push(paintNonIndexed(core, 0xd8d2c6));
      const cap = new THREE.BoxGeometry(pw + 0.3, 0.35, pd + 0.3);
      cap.translate(cx, gy + h + ph, cz);
      roofGeos.push(paintNonIndexed(cap, roofHex));
    } else if (style === 1) {
      // Iconic Nigerian overhead water tank (GeePee-style black/blue cylinder) + AC chiller box
      const tank = new THREE.CylinderGeometry(0.85, 0.85, 1.9, 8);
      tank.translate(cx + w * 0.22, gy + h + 0.95, cz - d * 0.18);
      roofGeos.push(paintNonIndexed(tank, seedIdx % 2 === 0 ? 0x1d4e89 : 0x22272c));
      const ac = new THREE.BoxGeometry(2.1, 1.0, 1.5);
      ac.translate(cx - w * 0.2, gy + h + 0.5, cz + d * 0.18);
      roofGeos.push(paintNonIndexed(ac, 0xd4dbe0));
    } else {
      // Raised concrete rooftop parapet lip
      const lip = new THREE.BoxGeometry(w + 0.2, 0.85, d + 0.2);
      lip.translate(cx, gy + h + 0.25, cz);
      roofGeos.push(paintNonIndexed(lip, 0xd6cfc2));
    }
  }

  return false;
}
