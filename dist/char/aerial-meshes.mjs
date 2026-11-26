// 3D Aerial Gear & Airflow VFX Meshes: Wingsuit, Segmented Parachute, Sonic Boost Aura & Wind Streaks (§1 split).

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';

const WIND_STREAK_COUNT = 32;
const clamp = THREE.MathUtils.clamp;
const _dummy = new THREE.Object3D();

/** Builds the 3D wingsuit membrane (attaches to character root) reusing cached toon materials. */
export function buildWingsuitMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const wingMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 }).clone();
  const trimMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 }).clone();
  wingMat.side = THREE.DoubleSide;

  // Swept delta wing panel spanning arms-to-hips + central leg wing
  const armWingGeo = new THREE.BufferGeometry();
  armWingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    // Left arm-to-hip web
    -0.16, 1.34, 0.02,  -1.08, 1.24, -0.06,  -0.22, 0.72, -0.04,
    -1.08, 1.24, -0.06, -0.82, 0.84, -0.08,  -0.22, 0.72, -0.04,
    // Right arm-to-hip web
    0.16, 1.34, 0.02,    0.22, 0.72, -0.04,   1.08, 1.24, -0.06,
    1.08, 1.24, -0.06,   0.22, 0.72, -0.04,   0.82, 0.84, -0.08,
    // Leg web
    -0.16, 0.74, -0.02,  0.16, 0.74, -0.02,  -0.24, 0.16, -0.04,
    0.16, 0.74, -0.02,   0.24, 0.16, -0.04,  -0.24, 0.16, -0.04
  ], 3));
  armWingGeo.computeVertexNormals();

  const webMesh = new THREE.Mesh(armWingGeo, wingMat);
  webMesh.castShadow = true;

  // Gold leading-edge wing ribs & dorsal pack
  const packGeo = new THREE.BoxGeometry(0.32, 0.48, 0.16);
  const pack = new THREE.Mesh(packGeo, trimMat);
  pack.position.set(0, 1.18, -0.14);
  pack.castShadow = true;

  group.add(webMesh, pack);
  return {
    group,
    setColors(mainHex, trimHex) {
      wingMat.color.setHex(mainHex);
      trimMat.color.setHex(trimHex);
    },
    dispose() {
      armWingGeo.dispose();
      packGeo.dispose();
      wingMat.dispose();
      trimMat.dispose();
    }
  };
}

/** Builds a 3D segmented Nigerian parachute canopy + riser lines above the character. */
export function buildParachuteMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 });
  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 });
  const terraMat = createToonRimMaterial('propGen', { color: 0xb8334f, rimAlpha: 0.055 });
  const lineMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.045 });

  // 5 arched ram-air canopy cells spanning 5.2 m across
  const cellGeo = new THREE.BoxGeometry(0.98, 0.24, 1.85);
  const mats = [greenMat, goldMat, terraMat, goldMat, greenMat];
  for (let i = 0; i < 5; i++) {
    const t = i - 2;
    const cell = new THREE.Mesh(cellGeo, mats[i]);
    const angle = t * 0.19;
    cell.position.set(Math.sin(angle) * 4.4, 3.65 + (Math.cos(angle) - 1) * 2.4, -0.15);
    cell.rotation.z = -angle;
    cell.castShadow = true;
    group.add(cell);
  }

  // 4 suspension riser lines connecting shoulders to outer/inner canopy
  const lineGeo = new THREE.CylinderGeometry(0.014, 0.014, 2.55, 5);
  const risers = [
    [-0.22, 1.35, -1.65, 3.35],
    [0.22, 1.35, 1.65, 3.35],
    [-0.18, 1.35, -0.55, 3.65],
    [0.18, 1.35, 0.55, 3.65]
  ];
  for (const [x0, y0, x1, y1] of risers) {
    const line = new THREE.Mesh(lineGeo, lineMat);
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    line.position.set(mx, my, -0.10);
    line.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
    group.add(line);
  }

  return {
    group,
    dispose() {
      cellGeo.dispose();
      lineGeo.dispose();
    }
  };
}

/** Builds the 3D Power-Boost Sonic Aura (golden shockwave ring + twin jet cones, 0 new materials). */
export function buildPowerBoostMesh() {
  const group = new THREE.Group();
  group.visible = false;

  const goldMat = createToonRimMaterial('danfoYellow', { color: PALETTE.goldAccent, rimAlpha: 0.055 }).clone();
  const greenMat = createToonRimMaterial('propSign', { color: 0x2f7a6a, rimAlpha: 0.05 }).clone();

  const ringGeo = new THREE.TorusGeometry(0.66, 0.042, 8, 20);
  const ring = new THREE.Mesh(ringGeo, goldMat);
  ring.position.set(0, 1.05, 0);
  ring.rotation.x = Math.PI * 0.5;

  const plumeGeo = new THREE.ConeGeometry(0.18, 1.45, 7);
  const leftPlume = new THREE.Mesh(plumeGeo, goldMat);
  leftPlume.position.set(-0.14, -0.45, -0.05);
  leftPlume.rotation.x = Math.PI;
  const rightPlume = new THREE.Mesh(plumeGeo, goldMat);
  rightPlume.position.set(0.14, -0.45, -0.05);
  rightPlume.rotation.x = Math.PI;

  const corePlume = new THREE.Mesh(plumeGeo, greenMat);
  corePlume.position.set(0, -0.25, -0.08);
  corePlume.scale.set(1.3, 1.15, 1.3);
  corePlume.rotation.x = Math.PI;

  const capePivot = new THREE.Group();
  capePivot.name = 'BoosterCape';
  capePivot.position.set(0, 1.38, -0.14);
  const segGeo = new THREE.BoxGeometry(0.56, 0.36, 0.025);
  const trimGeo = new THREE.BoxGeometry(0.60, 0.06, 0.032);
  const capeSegs = [];
  const mainMeshes = [];
  const trimMeshes = [];
  let parentNode = capePivot;
  for (let i = 0; i < 4; i++) {
    const joint = new THREE.Group();
    joint.position.set(0, i === 0 ? 0 : -0.34, 0);
    const panel = new THREE.Mesh(segGeo, i === 3 ? goldMat : greenMat);
    panel.userData.isCape = true;
    panel.position.set(0, -0.17, 0);
    panel.scale.set(1 + i * 0.12, 1, 1);
    joint.add(panel);
    if (i === 3) trimMeshes.push(panel);
    else mainMeshes.push(panel);
    if (i === 0) {
      const collar = new THREE.Mesh(trimGeo, goldMat);
      collar.userData.isCape = true;
      collar.position.set(0, 0.0, 0.01);
      joint.add(collar);
      trimMeshes.push(collar);
    }
    parentNode.add(joint);
    capeSegs.push(joint);
    parentNode = joint;
  }

  let capeMainMat = null;
  let capeTrimMat = null;

  group.add(ring, leftPlume, rightPlume, corePlume, capePivot);
  return {
    group,
    ring,
    plumes: [leftPlume, rightPlume, corePlume],
    capePivot,
    capeSegs,
    setColors(mainHex, trimHex) {
      greenMat.color.setHex(mainHex);
      goldMat.color.setHex(trimHex);
      if (capeMainMat) capeMainMat.color.setHex(mainHex);
      if (capeTrimMat) capeTrimMat.color.setHex(trimHex);
    },
    setCapeColors(mainHex, trimHex) {
      if (!capeMainMat) {
        capeMainMat = new THREE.MeshToonMaterial({ color: mainHex });
        capeTrimMat = new THREE.MeshToonMaterial({ color: trimHex });
        for (const m of mainMeshes) m.material = capeMainMat;
        for (const m of trimMeshes) m.material = capeTrimMat;
      } else {
        capeMainMat.color.setHex(mainHex);
        capeTrimMat.color.setHex(trimHex);
      }
    },
    dispose() {
      ringGeo.dispose();
      plumeGeo.dispose();
      segGeo.dispose();
      trimGeo.dispose();
      if (capeMainMat) capeMainMat.dispose();
      if (capeTrimMat) capeTrimMat.dispose();
      goldMat.dispose();
      greenMat.dispose();
    }
  };
}

/** Instanced high-speed airflow streaks around the player during Freefall & Wingsuit (1 draw call). */
export function buildWindStreaks(scene) {
  const geo = new THREE.BoxGeometry(0.025, 0.025, 2.4);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff6df,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const inst = new THREE.InstancedMesh(geo, mat, WIND_STREAK_COUNT);
  inst.visible = false;
  inst.frustumCulled = false;
  scene.add(inst);

  const offsets = [];
  for (let i = 0; i < WIND_STREAK_COUNT; i++) {
    const a = (i / WIND_STREAK_COUNT) * Math.PI * 2 * 3.0;
    const r = 2.6 + ((i * 19) % 10) * 0.65;
    const z = ((i * 37) % 24) - 12;
    offsets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z });
  }

  let phase = 0;
  return {
    inst,
    update(dt, pos, vx, vy, vz, intensity) {
      if (intensity < 0.05) {
        inst.visible = false;
        return;
      }
      inst.visible = true;
      mat.opacity = 0.42 * intensity;
      const spd = Math.hypot(vx, vy, vz) || 1;
      phase = (phase + dt * spd * 1.35) % 24;
      const yaw = Math.atan2(vx, vz);
      const pitch = -Math.asin(clamp(vy / spd, -0.98, 0.98));

      for (let i = 0; i < WIND_STREAK_COUNT; i++) {
        const o = offsets[i];
        const zWrap = ((o.z - phase + 36) % 24) - 12;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const wx = pos.x + o.x * cosY + zWrap * sinY;
        const wz = pos.z - o.x * sinY + zWrap * cosY;
        const wy = pos.y + 1.2 + o.y - zWrap * Math.sin(pitch);
        _dummy.position.set(wx, wy, wz);
        _dummy.rotation.set(pitch, yaw, 0);
        _dummy.scale.set(1, 1, 0.7 + intensity * 0.8);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(inst);
    }
  };
}
