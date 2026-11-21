// Sky-Ring Aerial Time Trials & Personal-Best Ghost Trail (Feature #5).
//
// Floating golden rings weaving across Victoria Island Lagos, Abuja Central,
// and Zuma Rock. Uses 1 InstancedMesh for rings + 1 InstancedMesh for the
// ghost trail, reusing existing cached materials (0 new materials!).

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { ZUMA_ANCHOR } from './terrain.mjs';

const MAX_RINGS = 10;
const GHOST_POINTS = 64;
const RING_RADIUS = 13.5;

export function createSkyRings({ scene, terrain, onRingPass, onCourseComplete }) {
  const group = new THREE.Group();
  group.name = 'SkyRingCourse';
  group.visible = false;
  scene.add(group);

  const ringMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const ghostMat = getCachedToonMaterial('propLamp', { color: PALETTE.goldAccent });

  const torusGeo = new THREE.TorusGeometry(RING_RADIUS, 0.85, 8, 22);
  const ringMesh = new THREE.InstancedMesh(torusGeo, ringMat, MAX_RINGS);
  ringMesh.frustumCulled = false;
  group.add(ringMesh);

  const ghostGeo = new THREE.SphereGeometry(0.95, 6, 5);
  const ghostMesh = new THREE.InstancedMesh(ghostGeo, ghostMat, GHOST_POINTS);
  ghostMesh.frustumCulled = false;
  group.add(ghostMesh);

  const _dummy = new THREE.Object3D();
  const rings = [];
  let courseId = 'zuma';
  let active = false;
  let running = false;
  let nextRingIndex = 0;
  let elapsed = 0;
  let ghostTimer = 0;
  let animPhase = 0;

  let currentRecording = [];
  let bestGhostPath = [];

  function buildCourseAround(centerX, centerZ, id = 'custom') {
    courseId = id;
    rings.length = 0;
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 1.65;
      const dist = 120 + i * 72;
      const rx = centerX + Math.sin(angle) * dist;
      const rz = centerZ - Math.cos(angle) * dist;
      const groundY = terrain.height(rx, rz);
      const ry = groundY + 46 + Math.sin(i * 1.15) * 26;
      const yaw = angle + Math.PI * 0.45;
      rings.push({ x: rx, y: ry, z: rz, yaw, passed: false });
    }
    nextRingIndex = 0;
    running = false;
    elapsed = 0;
    currentRecording = [];
    active = true;
    group.visible = true;
    syncRingMatrices();
    syncGhostMatrices();
    return rings[0];
  }

  function startCourseAtPlayer(pos) {
    const id = terrain.realMode && terrain.origin ? terrain.origin.name : 'Zuma Rock';
    return buildCourseAround(pos.x, pos.z, id);
  }

  function stopCourse() {
    active = false;
    running = false;
    group.visible = false;
  }

  function syncRingMatrices() {
    for (let i = 0; i < MAX_RINGS; i++) {
      if (i < rings.length && !rings[i].passed) {
        const r = rings[i];
        const isNext = i === nextRingIndex;
        const pulse = isNext ? 1.0 + Math.sin(animPhase * 4.5) * 0.08 : 0.82;
        _dummy.position.set(r.x, r.y + (isNext ? Math.sin(animPhase * 2.4) * 1.4 : 0), r.z);
        _dummy.rotation.set(0, r.yaw + (isNext ? Math.sin(animPhase) * 0.1 : 0), 0);
        _dummy.scale.setScalar(pulse);
      } else {
        _dummy.position.set(0, -800, 0);
        _dummy.scale.setScalar(0.001);
      }
      _dummy.updateMatrix();
      ringMesh.setMatrixAt(i, _dummy.matrix);
    }
    ringMesh.instanceMatrix.needsUpdate = true;
  }

  function syncGhostMatrices() {
    for (let i = 0; i < GHOST_POINTS; i++) {
      if (bestGhostPath.length > 0 && i < bestGhostPath.length) {
        const p = bestGhostPath[i];
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.65);
      } else {
        _dummy.position.set(0, -800, 0);
        _dummy.scale.setScalar(0.001);
      }
      _dummy.updateMatrix();
      ghostMesh.setMatrixAt(i, _dummy.matrix);
    }
    ghostMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt, focusPos) {
    if (!active || !group.visible) return;
    animPhase += dt;

    if (running) {
      elapsed += dt;
      ghostTimer += dt;
      if (ghostTimer >= 0.35 && currentRecording.length < GHOST_POINTS) {
        ghostTimer = 0;
        currentRecording.push({ x: focusPos.x, y: focusPos.y, z: focusPos.z });
      }
    }

    if (nextRingIndex < rings.length) {
      const target = rings[nextRingIndex];
      const d = Math.hypot(focusPos.x - target.x, focusPos.y - target.y, focusPos.z - target.z);
      if (d < RING_RADIUS + 4.5) {
        target.passed = true;
        if (!running) {
          running = true;
          elapsed = 0;
          currentRecording = [{ x: focusPos.x, y: focusPos.y, z: focusPos.z }];
        }
        nextRingIndex++;
        if (onRingPass) onRingPass(nextRingIndex, rings.length, elapsed);

        if (nextRingIndex >= rings.length) {
          const finishTime = elapsed;
          running = false;
          bestGhostPath = currentRecording.slice();
          syncGhostMatrices();
          if (onCourseComplete) onCourseComplete(courseId, finishTime);
          // Reset rings so player can beat their own ghost!
          for (const r of rings) r.passed = false;
          nextRingIndex = 0;
        }
      }
    }

    syncRingMatrices();
  }

  return {
    group,
    get active() { return active; },
    get running() { return running; },
    get elapsed() { return elapsed; },
    get progress() { return { current: nextRingIndex, total: rings.length }; },
    startCourseAtPlayer,
    stopCourse,
    setCanonicalHidden(hidden) {
      group.visible = !hidden && active;
    },
    update,
    dispose() {
      scene.remove(group);
      torusGeo.dispose();
      ghostGeo.dispose();
    }
  };
}
