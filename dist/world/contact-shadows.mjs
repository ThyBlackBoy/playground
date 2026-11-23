// Soft Radial Grounding Contact Shadows (1 InstancedMesh draw call, 0 new cached materials).
//
// Plants soft dark ambient-occlusion contact shadows directly beneath the player's feet
// and every drivable vehicle (Danfo, Keke, Boat/Jetski) so nothing ever looks like it is
// hovering or pasted onto the terrain.

import * as THREE from 'three';

const MAX_SHADOWS = 16;
const _dummy = new THREE.Object3D();

function makeRadialShadowTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(10, 14, 18, 0.62)');
  g.addColorStop(0.55, 'rgba(10, 14, 18, 0.28)');
  g.addColorStop(1, 'rgba(10, 14, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadows({ scene, terrain }) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI * 0.5);
  const tex = makeRadialShadowTex();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4
  });
  const inst = new THREE.InstancedMesh(geo, mat, MAX_SHADOWS);
  inst.frustumCulled = false;
  inst.renderOrder = 2;
  scene.add(inst);

  let canonicalHidden = false;

  function update(playerPos, vehicles = []) {
    if (canonicalHidden) {
      inst.visible = false;
      return;
    }
    inst.visible = true;
    let idx = 0;

    // 1. Player foot contact shadow (shrinks & softens smoothly as you jump/fly higher)
    if (playerPos && idx < MAX_SHADOWS) {
      const gy = terrain.height(playerPos.x, playerPos.z);
      const agl = Math.max(0, playerPos.y - gy);
      if (agl < 18) {
        const s = 1.35 * Math.max(0.25, 1.0 - agl / 18);
        _dummy.position.set(playerPos.x, gy + 0.04, playerPos.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(s, 1, s);
        _dummy.updateMatrix();
        inst.setMatrixAt(idx++, _dummy.matrix);
      }
    }

    // 2. Drivable vehicles wheel/hull contact shadows (Danfo, Keke, Boat/Jetski)
    for (let i = 0; i < vehicles.length && idx < MAX_SHADOWS; i++) {
      const v = vehicles[i];
      if (!v || !v.root || !v.root.visible) continue;
      const p = v.root.position;
      const gy = terrain.height(p.x, p.z);
      const isSmall = (v.id || '').includes('keke') || v.state?.craftMode === 'jetski';
      const w = isSmall ? 2.4 : 3.2;
      const l = isSmall ? 3.4 : 5.8;
      _dummy.position.set(p.x, gy + 0.045, p.z);
      _dummy.rotation.set(0, v.root.rotation.y || 0, 0);
      _dummy.scale.set(w, 1, l);
      _dummy.updateMatrix();
      inst.setMatrixAt(idx++, _dummy.matrix);
    }

    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
  }

  return {
    inst,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) inst.visible = false; },
    update,
    dispose() {
      geo.dispose();
      tex.dispose();
      mat.dispose();
      scene.remove(inst);
    }
  };
}
