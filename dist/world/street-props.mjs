// Interactive Street Props & Physics (Feature #6).
//
// Kickable Lagos street footballs with real bounce/gravity/spin, knockable
// road traffic cones, and swaying market umbrellas around the player.
// Reuses existing cached materials (0 new materials, 3 InstancedMesh draws).

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';

const BALL_COUNT = 5;
const CONE_COUNT = 12;
const UMBRELLA_COUNT = 8;
const CLUTTER_FADE_START = 45;
const CLUTTER_FADE_END = 75;

function clutterScaleForDist(dist) {
  if (dist <= CLUTTER_FADE_START) return 1.0;
  if (dist >= CLUTTER_FADE_END) return 0.001;
  const t = (dist - CLUTTER_FADE_START) / (CLUTTER_FADE_END - CLUTTER_FADE_START);
  return Math.max(0.001, 1.0 - t * t * (3.0 - 2.0 * t));
}

export function createStreetProps({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'InteractiveStreetProps';
  group.visible = false; // Enabled in live play, hidden during canonical baseline shots
  scene.add(group);

  const ballMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const coneMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const umbMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });

  const ballGeo = new THREE.IcosahedronGeometry(0.32, 1);
  const ballMesh = new THREE.InstancedMesh(ballGeo, ballMat, BALL_COUNT);
  ballMesh.frustumCulled = false;
  group.add(ballMesh);

  const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 7);
  coneGeo.translate(0, 0.36, 0);
  const coneMesh = new THREE.InstancedMesh(coneGeo, coneMat, CONE_COUNT);
  coneMesh.frustumCulled = false;
  group.add(coneMesh);

  const umbGeo = new THREE.ConeGeometry(1.75, 0.75, 8);
  umbGeo.translate(0, 2.35, 0);
  const umbMesh = new THREE.InstancedMesh(umbGeo, umbMat, UMBRELLA_COUNT);
  umbMesh.frustumCulled = false;
  group.add(umbMesh);

  const balls = [];
  const cones = [];
  const umbrellas = [];
  const _dummy = new THREE.Object3D();
  let seededCenterX = 1e9;
  let seededCenterZ = 1e9;
  let windPhase = 0;

  function seedAround(cx, cz) {
    seededCenterX = cx;
    seededCenterZ = cz;
    balls.length = 0;
    cones.length = 0;
    umbrellas.length = 0;

    for (let i = 0; i < BALL_COUNT; i++) {
      const a = (i / BALL_COUNT) * Math.PI * 2 + 0.4;
      const r = 10 + i * 5.5;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const y = terrain.height(x, z) + 0.32;
      balls.push({ x, y, z, vx: 0, vy: 0, vz: 0, rot: 0 });
    }
    for (let i = 0; i < CONE_COUNT; i++) {
      const a = (i / CONE_COUNT) * Math.PI * 2;
      const r = 14 + (i % 3) * 8;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const y = terrain.height(x, z);
      cones.push({ x, y, z, vx: 0, vz: 0, tilt: 0, tiltYaw: 0 });
    }
    for (let i = 0; i < UMBRELLA_COUNT; i++) {
      const a = (i / UMBRELLA_COUNT) * Math.PI * 2 + 0.25;
      const r = 18 + (i % 2) * 11;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const y = terrain.height(x, z);
      umbrellas.push({ x, y, z, phase: i * 0.9 });
    }
  }

  function update(dt, focusPos, focusVel, windStrength = 1, active = true) {
    if (!active || (terrain.realMode && terrain.isBridgeAt?.(focusPos.x, focusPos.z))) {
      group.visible = false;
      return;
    }
    group.visible = true;
    windPhase += dt * (1.8 + windStrength * 0.9);

    if (Math.hypot(focusPos.x - seededCenterX, focusPos.z - seededCenterZ) > 95) {
      seedAround(focusPos.x, focusPos.z);
    }

    const pSpeed = focusVel ? Math.hypot(focusVel.x, focusVel.z) : 0;

    // Kickable football physics
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      const dx = b.x - focusPos.x;
      const dz = b.z - focusPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.25 && Math.abs(focusPos.y - b.y) < 1.8) {
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        const kick = Math.max(7.5, pSpeed * 1.65);
        b.vx = nx * kick;
        b.vz = nz * kick;
        b.vy = Math.max(b.vy, 4.2 + kick * 0.22);
      }

      b.vy -= 18.0 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const gy = terrain.height(b.x, b.z) + 0.32;
      if (b.y <= gy) {
        b.y = gy;
        if (b.vy < -1.4) b.vy = -b.vy * 0.58;
        else b.vy = 0;
        const damp = Math.exp(-2.2 * dt);
        b.vx *= damp;
        b.vz *= damp;
      }
      b.rot += Math.hypot(b.vx, b.vz) * dt * 2.5;

      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(b.rot, b.rot * 0.5, 0);
      _dummy.scale.setScalar(clutterScaleForDist(dist));
      _dummy.updateMatrix();
      ballMesh.setMatrixAt(i, _dummy.matrix);
    }
    ballMesh.instanceMatrix.needsUpdate = true;

    // Knockable traffic cones
    for (let i = 0; i < cones.length; i++) {
      const c = cones[i];
      const dx = c.x - focusPos.x;
      const dz = c.z - focusPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.3 && Math.abs(focusPos.y - c.y) < 1.8 && c.tilt < 1.2) {
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        const hit = Math.max(4.5, pSpeed * 1.1);
        c.vx = nx * hit;
        c.vz = nz * hit;
        c.tilt = 1.48;
        c.tiltYaw = Math.atan2(nx, nz);
      }
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      const damp = Math.exp(-4.5 * dt);
      c.vx *= damp;
      c.vz *= damp;
      c.y = terrain.height(c.x, c.z);

      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(c.tilt, c.tiltYaw, 0);
      _dummy.scale.setScalar(clutterScaleForDist(dist));
      _dummy.updateMatrix();
      coneMesh.setMatrixAt(i, _dummy.matrix);
    }
    coneMesh.instanceMatrix.needsUpdate = true;

    // Swaying market umbrellas
    for (let i = 0; i < umbrellas.length; i++) {
      const u = umbrellas[i];
      const uDist = Math.hypot(u.x - focusPos.x, u.z - focusPos.z);
      const sway = Math.sin(windPhase + u.phase) * 0.045 * windStrength;
      _dummy.position.set(u.x, u.y, u.z);
      _dummy.rotation.set(sway, u.phase, sway * 0.7);
      _dummy.scale.setScalar(clutterScaleForDist(uDist));
      _dummy.updateMatrix();
      umbMesh.setMatrixAt(i, _dummy.matrix);
    }
    umbMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    update,
    dispose() {
      scene.remove(group);
      ballGeo.dispose();
      coneGeo.dispose();
      umbGeo.dispose();
    }
  };
}
