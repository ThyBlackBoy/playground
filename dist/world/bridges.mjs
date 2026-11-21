// Walkable & Drivable Bridges + Overhead Pedestrian Footbridges (Feature #3).
//
// Registers elevated deck spans (with ramp approaches) for Lagos bridges &
// overhead pedestrian footbridges so players and vehicles walk/drive cleanly
// across them instead of dropping onto the terrain or water underneath.

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { latLngToLocal } from './geo.mjs';

const REAL_BRIDGE_SPECS = [
  {
    id: 'lekki-ikoyi',
    name: 'Lekki–Ikoyi Link Bridge',
    latA: 6.4455, lngA: 3.4535,
    latB: 6.4494, lngB: 3.4622,
    width: 16, deckY: 11.5, rampLen: 65
  },
  {
    id: 'third-mainland',
    name: 'Third Mainland Bridge',
    latA: 6.4720, lngA: 3.3945,
    latB: 6.5060, lngB: 3.4015,
    width: 22, deckY: 10.5, rampLen: 90
  },
  {
    id: 'vi-ped-bridge',
    name: 'Victoria Island Footbridge',
    latA: 6.4285, lngA: 3.4210,
    latB: 6.4285, lngB: 3.4222,
    width: 4.5, deckY: 5.8, rampLen: 16, pedestrian: true
  },
  {
    id: 'ikeja-ped-bridge',
    name: 'Ikeja Underbridge Walkway',
    latA: 6.5960, lngA: 3.3410,
    latB: 6.5960, lngB: 3.3422,
    width: 4.5, deckY: 5.8, rampLen: 16, pedestrian: true
  }
];

export function createBridges({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'WalkableBridges';
  scene.add(group);

  const deckMat = getCachedToonMaterial('asphalt', { color: PALETTE.asphaltWarm });
  const railMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });

  let spans = [];
  const meshes = [];
  const _ptA = { x: 0, z: 0 };
  const _ptB = { x: 0, z: 0 };

  function clearMeshes() {
    for (const m of meshes) {
      group.remove(m);
      if (m.geometry) m.geometry.dispose();
    }
    meshes.length = 0;
    spans = [];
  }

  function rebuildForOrigin(origin) {
    clearMeshes();
    if (!terrain.realMode || !origin) return;

    for (const spec of REAL_BRIDGE_SPECS) {
      latLngToLocal(spec.latA, spec.lngA, origin, _ptA);
      latLngToLocal(spec.latB, spec.lngB, origin, _ptB);
      const midX = (_ptA.x + _ptB.x) * 0.5;
      const midZ = (_ptA.z + _ptB.z) * 0.5;
      // Only build bridges within 18 km of current origin
      if (Math.hypot(midX, midZ) > 18000) continue;

      const dx = _ptB.x - _ptA.x;
      const dz = _ptB.z - _ptA.z;
      const len = Math.max(10, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      const yaw = Math.atan2(ux, uz);
      const baseYA = terrain.height(_ptA.x, _ptA.z);
      const baseYB = terrain.height(_ptB.x, _ptB.z);
      const deckTop = Math.max(baseYA, baseYB) + spec.deckY;

      spans.push({
        ax: _ptA.x, az: _ptA.z,
        ux, uz, len,
        halfW: spec.width * 0.5,
        deckTop,
        baseYA, baseYB,
        rampLen: Math.min(spec.rampLen, len * 0.35)
      });

      // Visual deck + guardrails (only 2 meshes per bridge, reused cached materials)
      const deckGeo = new THREE.BoxGeometry(spec.width, 0.85, len);
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(midX, deckTop - 0.425, midZ);
      deckMesh.rotation.y = yaw;
      deckMesh.receiveShadow = true;
      group.add(deckMesh);
      meshes.push(deckMesh);

      const railGeo = new THREE.BoxGeometry(spec.width + 0.6, 1.15, len);
      // Use slim side parapet strips
      railGeo.dispose();
      for (const side of [-1, 1]) {
        const pGeo = new THREE.BoxGeometry(0.45, 1.15, len);
        const rail = new THREE.Mesh(pGeo, railMat);
        const rx = -uz * (spec.width * 0.5 - 0.25) * side;
        const rz = ux * (spec.width * 0.5 - 0.25) * side;
        rail.position.set(midX + rx, deckTop + 0.55, midZ + rz);
        rail.rotation.y = yaw;
        group.add(rail);
        meshes.push(rail);
      }
    }
  }

  /**
   * Returns elevated bridge deck surface Y if (x, z) is on a bridge deck and the
   * entity is near or above the deck, otherwise returns -Infinity.
   */
  function sampleDeckHeight(x, z, currentY = 9999) {
    let best = -Infinity;
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      const rx = x - s.ax;
      const rz = z - s.az;
      const along = rx * s.ux + rz * s.uz;
      if (along < -2 || along > s.len + 2) continue;
      const across = Math.abs(-rx * s.uz + rz * s.ux);
      if (across > s.halfW + 0.6) continue;

      let y = s.deckTop;
      if (along < s.rampLen) {
        const t = Math.max(0, along / Math.max(1, s.rampLen));
        y = s.baseYA + (s.deckTop - s.baseYA) * (t * t * (3 - 2 * t));
      } else if (along > s.len - s.rampLen) {
        const t = Math.max(0, (s.len - along) / Math.max(1, s.rampLen));
        y = s.baseYB + (s.deckTop - s.baseYB) * (t * t * (3 - 2 * t));
      }
      // Allow stepping onto the ramp or landing on top of the deck from above
      if (currentY >= y - 2.6 && y > best) {
        best = y;
      }
    }
    return best;
  }

  return {
    group,
    rebuildForOrigin,
    sampleDeckHeight,
    get spanCount() { return spans.length; },
    dispose() {
      clearMeshes();
      scene.remove(group);
    }
  };
}
