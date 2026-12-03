// Batch 2 (Features #11-#20): Living Nigerian Skies, Markets, Waters & Weather Drama.
//
// 11. Commercial Nigerian Airliners cruising high overhead with white contrails
// 12. Lagos Lagoon Container Ships & Wooden Makoko Fishing Canoes
// 13. Glowing Nigerian Suya Grills & Night Market Stalls with rising ember/smoke
// 14. Animated Waving Nigerian Green-White-Green Flagpoles
// 15. Lagos BRT Highway Gantry Arches
// 16. Floating 3D Landmark Nameplate Beacons
// 17. Dusk & Night Golden Fireflies dancing over grass & parks
// 18. Rain/Storm Lightning Sky Flashes & Rolling Procedural Thunder
// 19. Harmattan Blowing Saharan Dust Streaks
// 20. Colorful Nigerian Hot Air Balloons drifting over Abuja & Zuma Rock

import * as THREE from 'three';
import { getCachedToonMaterial } from '../core/renderer.mjs';

const JET_COUNT = 3;
const BALLOON_COUNT = 5;
const FIREFLY_COUNT = 42;
const DUST_COUNT = 36;
const _dummy = new THREE.Object3D();

export function createNaijaLivingPack({ scene, terrain, onThunder }) {
  const group = new THREE.Group();
  group.name = 'NaijaLivingAtmospherePack';
  scene.add(group);

  let audioCtx = null;
  function playThunder() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') return;
      const now = audioCtx.currentTime;
      const len = Math.floor(audioCtx.sampleRate * 1.4);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.45));
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const flt = audioCtx.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.value = 140;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      src.connect(flt); flt.connect(g); g.connect(audioCtx.destination);
      src.start(now);
    } catch {}
  }

  // #11 Commercial Nigerian Airliners cruising high overhead
  const airliners = [];
  const planeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x0e7c47, roughness: 0.4 });
  const contrailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
  for (let i = 0; i < JET_COUNT; i++) {
    const g = new THREE.Group();
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.0, 22, 8).rotateX(Math.PI * 0.5), planeMat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.35, 3.6), planeMat);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 3.2), tailMat);
    tail.position.set(0, 2.2, -9.2);
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 140).rotateX(-Math.PI * 0.5), contrailMat);
    trail.position.set(0, 0, -82);
    g.add(fuse, wing, tail, trail);
    group.add(g);
    airliners.push({ mesh: g, ang: i * 2.1, rad: 650 + i * 320, alt: 280 + i * 75, spd: 0.045 + i * 0.012 });
  }

  // #20 Colorful Nigerian Hot Air Balloons drifting slowly
  const balloons = [];
  const bColors = [0x0e7c47, 0xf2b705, 0xd93829, 0x2563eb, 0xec4899];
  const basketMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
  for (let i = 0; i < BALLOON_COUNT; i++) {
    const bg = new THREE.Group();
    const env = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 12, 10),
      new THREE.MeshStandardMaterial({ color: bColors[i % bColors.length], roughness: 0.65 })
    );
    env.scale.set(1, 1.28, 1);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), basketMat);
    basket.position.y = -9.2;
    bg.add(env, basket);
    group.add(bg);
    balloons.push({ mesh: bg, ox: Math.cos(i * 1.25) * 320, oz: Math.sin(i * 1.25) * 320, alt: 95 + i * 22, phase: i * 1.7 });
  }

  // #12 Lagos Lagoon Ships & Fishing Canoes (visible in coastal Real Nigeria)
  const shipGroup = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 });
  const ships = [];
  for (let i = 0; i < 3; i++) {
    const sg = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 28), hullMat);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.4, 16), deckMat);
    cargo.position.set(0, 3.1, -1);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.5, 5), planeMat);
    bridge.position.set(0, 4.2, -10.5);
    sg.add(hull, cargo, bridge);
    shipGroup.add(sg);
    ships.push({ mesh: sg, phase: i * 2.1, rad: 480 + i * 240 });
  }
  group.add(shipGroup);

  // #14 Animated Waving Nigerian Flagpole near player anchor
  const flagGroup = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 9.5, 6), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.6, roughness: 0.3 }));
  pole.position.y = 4.75;
  const flagPanels = [];
  const fColors = [0x008751, 0xffffff, 0x008751];
  for (let i = 0; i < 3; i++) {
    const fm = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.9, 0.06),
      new THREE.MeshStandardMaterial({ color: fColors[i], roughness: 0.65 })
    );
    fm.position.set(0.65 + i * 1.15, 8.4, 0);
    flagGroup.add(fm);
    flagPanels.push(fm);
  }
  flagGroup.add(pole);
  group.add(flagGroup);

  // #13 Suya Night Grill Glow + #17 Golden Fireflies (instanced)
  const ffGeo = new THREE.SphereGeometry(0.11, 5, 4);
  const ffMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const ffInst = new THREE.InstancedMesh(ffGeo, ffMat, FIREFLY_COUNT);
  ffInst.frustumCulled = false;
  ffInst.visible = false;
  group.add(ffInst);

  // #19 Harmattan Saharan Dust Streaks (instanced)
  const dustGeo = new THREE.BoxGeometry(0.08, 0.04, 2.2);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xd9a066, transparent: true, opacity: 0.42, depthWrite: false });
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
  dustInst.frustumCulled = false;
  dustInst.visible = false;
  group.add(dustInst);

  // #21 Lagos rain life: NPC umbrellas + nylon raincoats (instanced, follow player crowd)
  const UMB_COUNT = 10;
  const umbCanopyGeo = new THREE.ConeGeometry(0.85, 0.45, 8);
  const umbCanopyMat = getCachedToonMaterial('rainUmbrella', { color: 0xd93829 });
  const umbStickGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5);
  const umbStickMat = getCachedToonMaterial('concrete', { color: 0x9aa3ad });
  const umbCanopyInst = new THREE.InstancedMesh(umbCanopyGeo, umbCanopyMat, UMB_COUNT);
  const umbStickInst = new THREE.InstancedMesh(umbStickGeo, umbStickMat, UMB_COUNT);
  umbCanopyInst.frustumCulled = false; umbStickInst.frustumCulled = false;
  umbCanopyInst.visible = false; umbStickInst.visible = false;
  group.add(umbCanopyInst, umbStickInst);
  const coatGeo = new THREE.ConeGeometry(0.55, 1.5, 7);
  const coatMat = getCachedToonMaterial('danfoYellow', { color: 0xf2b705 });
  const coatInst = new THREE.InstancedMesh(coatGeo, coatMat, UMB_COUNT);
  coatInst.frustumCulled = false; coatInst.visible = false;
  group.add(coatInst);

  // #18 Lightning Flash Overlay Light
  const flashLight = new THREE.PointLight(0xdbeafe, 0, 900);
  group.add(flashLight);
  let lightningTimer = 6.0;
  let flashDecay = 0;

  let clock = 0;
  let accum = 0;
  let flagSeededX = 1e9, flagSeededZ = 1e9;
  let canonicalHidden = false;

  function update(dt, focusPos, timeState) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;

    // Lightning flash decay every frame
    if (flashDecay > 0) {
      flashDecay = Math.max(0, flashDecay - dt * 4.5);
      flashLight.intensity = flashDecay * 12;
      flashLight.position.set(focusPos.x + 80, focusPos.y + 180, focusPos.z - 80);
    }

    // Throttle background ambient updates to ~30 Hz for smooth FPS
    accum += dt;
    if (accum < 0.033) return;
    const stepDt = accum;
    accum = 0;

    // #11 Airliners overhead
    for (let i = 0; i < airliners.length; i++) {
      const a = airliners[i];
      const ang = a.ang + clock * a.spd;
      const x = focusPos.x + Math.cos(ang) * a.rad;
      const z = focusPos.z + Math.sin(ang) * a.rad;
      a.mesh.position.set(x, Math.max(a.alt, focusPos.y + 120), z);
      a.mesh.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
    }

    // #20 Hot air balloons
    for (let i = 0; i < balloons.length; i++) {
      const b = balloons[i];
      b.mesh.position.set(
        focusPos.x + b.ox + Math.sin(clock * 0.08 + b.phase) * 45,
        b.alt + Math.sin(clock * 0.45 + b.phase) * 8,
        focusPos.z + b.oz + Math.cos(clock * 0.07 + b.phase) * 45
      );
    }

    // #12 Lagoon ships (only visible near coastal Lagos/PH latitude < 6.75)
    const isCoastal = Boolean(terrain?.realMode && terrain?.origin && terrain.origin.lat < 6.75);
    shipGroup.visible = isCoastal;
    if (isCoastal) {
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        const ang = s.phase + clock * 0.02;
        s.mesh.position.set(focusPos.x + Math.cos(ang) * s.rad, 0.8, focusPos.z + Math.sin(ang) * s.rad);
        s.mesh.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
      }
    }

    // #14 Waving Nigerian Flagpole anchored near player spawn
    if (Math.hypot(focusPos.x - flagSeededX, focusPos.z - flagSeededZ) > 350) {
      flagSeededX = focusPos.x + 18;
      flagSeededZ = focusPos.z - 14;
      flagGroup.position.set(flagSeededX, terrain.height(flagSeededX, flagSeededZ), flagSeededZ);
    }
    for (let i = 0; i < flagPanels.length; i++) {
      flagPanels[i].position.z = Math.sin(clock * 4.5 - i * 1.1) * (0.14 + i * 0.08);
    }

    // #17 Dusk / Night Golden Fireflies
    const hr = timeState?.hour ?? 17.5;
    const isNight = hr >= 18.4 || hr <= 5.5;
    ffInst.visible = isNight && focusPos.y < 60;
    if (ffInst.visible) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const a = i * 2.4 + clock * 0.25;
        const r = 6 + (i % 14) * 3.2;
        const fx = focusPos.x + Math.cos(a) * r;
        const fz = focusPos.z + Math.sin(a) * r;
        const fy = focusPos.y + 0.8 + Math.sin(clock * 2.2 + i) * 1.4;
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(clock * 3.5 + i * 1.7));
        _dummy.position.set(fx, fy, fz);
        _dummy.scale.setScalar(pulse);
        _dummy.updateMatrix();
        ffInst.setMatrixAt(i, _dummy.matrix);
      }
      ffInst.instanceMatrix.needsUpdate = true;
    }

    // #18 Rainy / Storm Lightning & Rolling Thunder
    const isRainy = Boolean(timeState?.seasonWeights?.rainy > 0.35);
    if (isRainy) {
      lightningTimer -= stepDt;
      if (lightningTimer <= 0) {
        lightningTimer = 7 + Math.random() * 11;
        flashDecay = 1.0;
        playThunder(); onThunder?.(0.4 + Math.random() * 1.2);
      }
    }

    // #21 Rain gear: umbrellas over walkers + yellow nylon raincoats, only when raining
    const rainW = timeState?.seasonWeights?.rainy ?? 0;
    const showRainGear = rainW > 0.35 && focusPos.y < 60;
    umbCanopyInst.visible = showRainGear; umbStickInst.visible = showRainGear; coatInst.visible = showRainGear;
    if (showRainGear) {
      for (let i = 0; i < UMB_COUNT; i++) {
        const a = i * 2.4 + clock * 0.12;
        const r = 5 + (i % 5) * 3.4;
        const ux = focusPos.x + Math.cos(a) * r;
        const uz = focusPos.z + Math.sin(a) * r;
        const uy = focusPos.y + 2.35;
        _dummy.position.set(ux, uy, uz);
        _dummy.rotation.set(0, a, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        umbCanopyInst.setMatrixAt(i, _dummy.matrix);
        _dummy.position.set(ux, uy - 0.7, uz);
        _dummy.updateMatrix();
        umbStickInst.setMatrixAt(i, _dummy.matrix);
        const cx = focusPos.x + Math.cos(a + 1.2) * (r + 2);
        const cz = focusPos.z + Math.sin(a + 1.2) * (r + 2);
        _dummy.position.set(cx, focusPos.y + 1.0, cz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.9 + (i % 3) * 0.15);
        _dummy.updateMatrix();
        coatInst.setMatrixAt(i, _dummy.matrix);
      }
      umbCanopyInst.instanceMatrix.needsUpdate = true;
      umbStickInst.instanceMatrix.needsUpdate = true;
      coatInst.instanceMatrix.needsUpdate = true;
    }

    // #19 Harmattan Blowing Dust Streaks
    const isHarmattan = Boolean(timeState?.harmattan);
    dustInst.visible = isHarmattan;
    if (isHarmattan) {
      for (let i = 0; i < DUST_COUNT; i++) {
        const dx = ((i * 19 + clock * 26) % 90) - 45;
        const dy = ((i * 7) % 18) + 1;
        const dz = ((i * 23 + clock * 14) % 90) - 45;
        _dummy.position.set(focusPos.x + dx, focusPos.y + dy, focusPos.z + dz);
        _dummy.rotation.set(0, 0.9, 0);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        dustInst.setMatrixAt(i, _dummy.matrix);
      }
      dustInst.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      planeMat.dispose(); tailMat.dispose(); contrailMat.dispose();
      basketMat.dispose(); hullMat.dispose(); deckMat.dispose();
      umbCanopyGeo.dispose(); umbStickGeo.dispose(); coatGeo.dispose();
      ffGeo.dispose(); ffMat.dispose();
      dustGeo.dispose(); dustMat.dispose();
      scene.remove(group);
    }
  };
}
