// Roadside hawkers and bus-stop boarding queues (Roadmap #71, #73).
// Three or five figures gather at streamed blue BRT shelters; the line shuffles
// forward as an imaginary bus boards, while a hawker patrols the kerb and
// approaches the player. All figures are instanced: five draw calls total.

import * as THREE from 'three';

const CAPACITY = 72;
const CLOTHES = [0xe8b23a, 0x2e8b57, 0xb4443a, 0x3a6ea5, 0xd7d2c4, 0x6b4f8a, 0xef8354, 0x4a5d65];
const SKIN = [0x6b4226, 0x8d5a36, 0xa86c44, 0x4e301d];

function instanced(geometry, color, count, parent) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.count = 0;
  parent.add(mesh);
  return mesh;
}

export function createStreetVendors({ scene, terrain, liveTiles, gameplayPack, onToast }) {
  const group = new THREE.Group();
  group.name = 'Street hawkers and boarding queues';
  scene.add(group);

  const bodyGeo = new THREE.BoxGeometry(0.44, 0.9, 0.28).translate(0, 0.92, 0);
  const headGeo = new THREE.SphereGeometry(0.2, 10, 7).translate(0, 1.52, 0);
  const legGeo = new THREE.BoxGeometry(0.32, 0.58, 0.22).translate(0, 0.3, 0);
  const trayGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.07, 10).translate(0, 1.3, 0.32);
  const shadeGeo = new THREE.ConeGeometry(0.62, 0.3, 10).translate(0, 1.95, 0);

  const bodies = instanced(bodyGeo, 0xffffff, CAPACITY, group);
  const heads = instanced(headGeo, 0xffffff, CAPACITY, group);
  const legs = instanced(legGeo, 0x30333a, CAPACITY, group);
  const trays = instanced(trayGeo, 0xa66b2b, CAPACITY, group);
  const shades = instanced(shadeGeo, 0xcf5b34, CAPACITY, group);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const people = [];
  let clock = 0;
  let seedRevision = -1;
  let seedTimer = 0;
  let boardingEvents = 0;
  let saleCooldown = 0;
  let disposed = false;

  function hash(i, salt) {
    const v = Math.sin(i * 78.233 + salt * 37.719) * 43758.5453;
    return v - Math.floor(v);
  }

  // Re-seed around the nearest shelters whenever tile residency changes, at most every 2 s.
  function reseed(focusPos) {
    const shelters = liveTiles?.busShelters || [];
    if (!terrain.realMode || shelters.length === 0) {
      people.length = 0;
      return;
    }
    const sorted = shelters.slice().sort((a, b) =>
      Math.hypot(a.x - focusPos.x, a.z - focusPos.z) - Math.hypot(b.x - focusPos.x, b.z - focusPos.z));
    const close = sorted.filter((s) => Math.hypot(s.x - focusPos.x, s.z - focusPos.z) < 130).slice(0, 3);
    const near = close.length ? close : sorted.slice(0, Math.min(1, sorted.length));
    people.length = 0;
    for (let s = 0; s < near.length; s++) {
      const shelter = near[s];
      const queueSize = 3 + (hash(s, 2) > 0.6 ? 2 : 1);
      for (let q = 0; q < queueSize; q++) {
        people.push({
          kind: 'queue', shelter, slot: q, queueSize,
          phase: hash(s * 11 + q, 3), style: (s * 9 + q) % CLOTHES.length
        });
      }
      people.push({ kind: 'vendor', shelter, phase: hash(s, 5), style: (s * 7 + 2) % CLOTHES.length });
      if (s < 2) people.push({ kind: 'hawker', shelter, phase: hash(s, 7), style: (s * 5 + 4) % CLOTHES.length });
    }
  }

  function place(target, mesh, i, x, y, z, yaw, scale, hex) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    target.setMatrixAt(i, dummy.matrix);
    if (hex !== undefined) target.setColorAt(i, color.setHex(hex));
  }

  function update(dt, focusPos) {
    if (disposed) return;
    clock += dt;
    saleCooldown = Math.max(0, saleCooldown - dt);
    seedTimer += dt;
    const revision = liveTiles?.roadRevision ?? 0;
    if (seedTimer > 2 || revision !== seedRevision) {
      seedTimer = 0;
      seedRevision = revision;
      reseed(focusPos);
    }
    if (!people.length) {
      bodies.count = heads.count = legs.count = trays.count = shades.count = 0;
      return;
    }

    // The whole queue advances together; when the cycle wraps, the front rider boards
    // and reappears at the back. Boarding events are exposed for tests.
    const boardCycle = clock * 0.24;
    const cycle = boardCycle - Math.floor(boardCycle);
    const previousCycle = (clock - dt) * 0.24;
    if (Math.floor(boardCycle) > Math.floor(previousCycle)) boardingEvents += people.filter((p) => p.kind === 'queue').length;

    let n = 0;
    for (const p of people) {
      if (n >= CAPACITY) break;
      const s = p.shelter;
      const dirX = s.dirX, dirZ = s.dirZ;
      const sideX = s.sideX, sideZ = s.sideZ;
      let x, z, yaw, scale = 1, bob = 0, hasTray = false, hasShade = false;

      if (p.kind === 'queue') {
        const advance = cycle * 0.85;
        const along = (p.slot * 0.82 - advance) + 1.9;
        x = s.x + dirX * along + sideX * 0.5;
        z = s.z + dirZ * along + sideZ * 0.5;
        yaw = Math.atan2(-dirX, -dirZ);
        if (p.slot === 0 && cycle > 0.87) scale = Math.max(0.01, (1 - cycle) / 0.13);
        bob = Math.sin(clock * 5 + p.phase * 7) * 0.016;
      } else if (p.kind === 'vendor') {
        x = s.x + dirX * 3.4 + sideX * 1.25;
        z = s.z + dirZ * 3.4 + sideZ * 1.25;
        yaw = Math.atan2(-sideX, -sideZ);
        hasTray = true;
        hasShade = true;
        bob = Math.sin(clock * 2.2 + p.phase * 4) * 0.012;
      } else {
        const patrol = Math.sin(clock * 0.16 + p.phase * 6) * 11;
        x = s.x + dirX * patrol + sideX * 0.85;
        z = s.z + dirZ * patrol + sideZ * 0.85;
        const dx = focusPos.x - x, dz = focusPos.z - z;
        const dist = Math.hypot(dx, dz);
        if (dist < 13 && dist > 2.4) {
          x += dx / dist * Math.min(dist - 2.4, dt * 1.6);
          z += dz / dist * Math.min(dist - 2.4, dt * 1.6);
          yaw = Math.atan2(dx, dz);
        } else if (dist <= 13) yaw = Math.atan2(dx, dz);
        else yaw = Math.atan2(dirX * Math.cos(clock * 0.16 + p.phase * 6), dirZ * Math.cos(clock * 0.16 + p.phase * 6));
        hasTray = true;
        bob = Math.sin(clock * 7 + p.phase * 5) * 0.035;
        if (dist < 2.9 && saleCooldown <= 0 && gameplayPack?.award) {
          saleCooldown = 45;
          gameplayPack.award({ naira: 350, xp: 30, reason: '🌶️ Roadside hawker: hot suya & cold zobo!' });
          onToast?.('Hawker: "Buy suya, oga!" +₦350');
        }
      }

      const y = terrain.height?.(x, z) ?? s.y;
      const cloth = CLOTHES[p.style % CLOTHES.length];
      const skin = SKIN[(p.style + 1) % SKIN.length];
      place(bodies, bodies, n, x, y + bob, z, yaw, scale, cloth);
      place(heads, heads, n, x, y + bob, z, yaw, scale, skin);
      place(legs, legs, n, x, y + bob, z, yaw, scale);
      place(trays, trays, n, x, y + bob, z, yaw, hasTray ? scale : 0.0001);
      place(shades, shades, n, x, y + bob, z, yaw, hasShade ? scale : 0.0001);
      n++;
    }
    bodies.count = heads.count = legs.count = trays.count = shades.count = n;
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
    trays.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  }

  return {
    group,
    update,
    stats() {
      return {
        figures: people.length,
        queue: people.filter((p) => p.kind === 'queue').length,
        hawkers: people.filter((p) => p.kind === 'hawker').length,
        boardingEvents
      };
    },
    dispose() {
      disposed = true;
      scene.remove(group);
      for (const mesh of [bodies, heads, legs, trays, shades]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  };
}
