// GPU-Instanced 3D Seasonal Weather Particles (Tropical Rain, Winter Snow & Harmattan Dust).
//
// Uses 1 shared InstancedMesh (1 draw call when active, 0 draw calls in Sunny mode),
// zero per-frame heap allocations, and smooth fade-in/out driven by time.state.seasonWeights.

import * as THREE from 'three';
import { hash3, mulberry32 } from './terrain.mjs';

const PARTICLE_COUNT = 1400;
const BOX_W = 54;
const BOX_H = 34;

const _dummy = new THREE.Object3D();
const _colRain = new THREE.Color(0xcce2f8);
const _colSnow = new THREE.Color(0xf8fbff);
const _colDust = new THREE.Color(0xe6cfa4);

export function createWeatherSystem({ scene }) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const inst = new THREE.InstancedMesh(geo, mat, PARTICLE_COUNT);
  inst.visible = false;
  inst.castShadow = false;
  inst.receiveShadow = false;
  inst.frustumCulled = false;
  scene.add(inst);

  // Deterministic particle seeds in a wrapping 3D volume around the player
  const rng = mulberry32(hash3(20261121, 777, 333));
  const ox = new Float32Array(PARTICLE_COUNT);
  const oy = new Float32Array(PARTICLE_COUNT);
  const oz = new Float32Array(PARTICLE_COUNT);
  const ph = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    ox[i] = (rng() - 0.5) * BOX_W;
    oy[i] = rng() * BOX_H;
    oz[i] = (rng() - 0.5) * BOX_W;
    ph[i] = rng() * Math.PI * 2;
  }

  let clock = 0;

  function update(dt, focusPos, timeState, localRain = 0) {
    const w = timeState?.seasonWeights;
    if (!w || !focusPos) {
      inst.visible = false;
      return;
    }
    const rainW = Math.max(w.rainy || 0, localRain);
    const snowW = w.snow || 0;
    const dustW = w.harmattan || 0;
    const activeW = Math.max(rainW, snowW, dustW);

    if (activeW < 0.02) {
      inst.visible = false;
      return;
    }

    inst.visible = true;
    clock += dt;

    const isRain = rainW >= snowW && rainW >= dustW;
    const isSnow = !isRain && snowW >= dustW;

    if (isRain) {
      mat.color.copy(_colRain);
      mat.opacity = 0.38 * rainW;
    } else if (isSnow) {
      mat.color.copy(_colSnow);
      mat.opacity = 0.88 * snowW;
    } else {
      mat.color.copy(_colDust);
      mat.opacity = 0.36 * dustW;
    }

    const fx = focusPos.x;
    const fy = focusPos.y;
    const fz = focusPos.z;
    const fallSpeed = isRain ? 26.0 : isSnow ? 3.2 : 1.1;
    const windX = isRain ? 4.8 : isSnow ? 1.6 : 4.2;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = ph[i];
      const dy = ((oy[i] - clock * fallSpeed) % BOX_H + BOX_H) % BOX_H;
      const dxRaw = ox[i] + clock * windX + (isSnow ? Math.sin(clock * 1.9 + p) * 1.6 : 0);
      const dzRaw = oz[i] + (isSnow ? Math.cos(clock * 1.6 + p) * 1.6 : 0);
      const wx = fx + (((dxRaw + BOX_W * 0.5) % BOX_W + BOX_W) % BOX_W) - BOX_W * 0.5;
      const wz = fz + (((dzRaw + BOX_W * 0.5) % BOX_W + BOX_W) % BOX_W) - BOX_W * 0.5;
      const wy = fy - 4.0 + dy;

      _dummy.position.set(wx, wy, wz);
      if (isRain) {
        // Ultra-fine, realistic wind-slanted glistening raindrop streaks (never thick blocks or cones)
        _dummy.rotation.set(0, 0, -0.15);
        _dummy.scale.set(0.0085, 1.85 + (i % 3) * 0.35, 0.0085);
      } else if (isSnow) {
        _dummy.rotation.set(clock + p, clock * 0.7 + p, 0);
        const s = 0.09 + (i % 4) * 0.022;
        _dummy.scale.set(s, s, s);
      } else {
        _dummy.rotation.set(0, p, 0);
        _dummy.scale.set(0.06, 0.06, 0.06);
      }
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return {
    inst,
    reset() {
      clock = 0;
      inst.visible = false;
    },
    update,
    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(inst);
    }
  };
}
