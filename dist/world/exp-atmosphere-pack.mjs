// Expansion Pack A (Features #51-#70): Stars, Moon, Rainbow, Fireworks, Sky Lanterns, Searchlights & Ambient Soundscape.

import * as THREE from 'three';
import { mulberry32 } from './terrain.mjs';

const _atmRng = mulberry32(0x51a9e3);

const STAR_COUNT = 600;
const LANTERN_COUNT = 22;
const FW_PARTICLES = 48;
const LEAF_COUNT = 28;
const _dummy = new THREE.Object3D();

export function createAtmospherePack({ scene, terrain, onToast }) {
  const group = new THREE.Group();
  group.name = 'NaijaAtmosphereExpansion';
  scene.add(group);

  let audioCtx = null;
  let sfxMuted = false;
  function getCtx() {
    if (sfxMuted) return null;
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!window.__gwnSharedAudioCtx) window.__gwnSharedAudioCtx = new AC();
    audioCtx = window.__gwnSharedAudioCtx;
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  // #51 Twinkling Night Starfield Dome (1 Points draw call)
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const u = _atmRng() * Math.PI * 2;
    const v = Math.acos(0.15 + _atmRng() * 0.85);
    const r = 2400;
    starPos[i * 3] = r * Math.sin(v) * Math.cos(u);
    starPos[i * 3 + 1] = r * Math.cos(v);
    starPos[i * 3 + 2] = r * Math.sin(v) * Math.sin(u);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff8e7, size: 7.5, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);

  // #52 Glowing Full Moon + Halo
  const moonGeo = new THREE.SphereGeometry(52, 16, 12);
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0, fog: false });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  group.add(moon);

  // #53 Shooting Star / Meteor Streak
  const meteorGeo = new THREE.BoxGeometry(0.9, 0.9, 55);
  const meteorMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0, fog: false });
  const meteor = new THREE.Mesh(meteorGeo, meteorMat);
  meteor.visible = false;
  group.add(meteor);
  let meteorLife = 0;
  let meteorTimer = 14;

  // #54 Post-Rain Tropical Rainbow Arc
  const rainbowGroup = new THREE.Group();
  const rbColors = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x3b82f6, 0x8b5cf6];
  const rbMats = [];
  for (let i = 0; i < rbColors.length; i++) {
    const rMat = new THREE.MeshBasicMaterial({ color: rbColors[i], transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const arc = new THREE.Mesh(new THREE.RingGeometry(420 + i * 12, 431 + i * 12, 40, 1, 0, Math.PI), rMat);
    rainbowGroup.add(arc);
    rbMats.push(rMat);
  }
  rainbowGroup.visible = false;
  group.add(rainbowGroup);

  // #55 Lagos Festival Fireworks Show (I key / Phone)
  const fwGeo = new THREE.SphereGeometry(0.45, 6, 5);
  const fwMat = new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.95 });
  const fwInst = new THREE.InstancedMesh(fwGeo, fwMat, FW_PARTICLES);
  fwInst.frustumCulled = false;
  fwInst.visible = false;
  group.add(fwInst);
  const fwColorList = [0x008751, 0xffffff, 0xf2b705, 0x38bdf8, 0xf43f5e];
  const fwParts = Array.from({ length: FW_PARTICLES }, () => ({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
  let fwActive = false;

  function launchFireworks(pos) {
    if (!pos) return;
    const cx = pos.x + (_atmRng() - 0.5) * 40;
    const cy = pos.y + 42 + _atmRng() * 25;
    const cz = pos.z - 45 + (_atmRng() - 0.5) * 40;
    fwMat.color.setHex(fwColorList[Math.floor(_atmRng() * fwColorList.length)]);
    for (let i = 0; i < FW_PARTICLES; i++) {
      const a = _atmRng() * Math.PI * 2;
      const b = Math.acos(2 * _atmRng() - 1);
      const spd = 12 + _atmRng() * 24;
      fwParts[i] = {
        x: cx, y: cy, z: cz,
        vx: Math.sin(b) * Math.cos(a) * spd,
        vy: Math.cos(b) * spd + 6,
        vz: Math.sin(b) * Math.sin(a) * spd,
        life: 1.4 + _atmRng() * 0.7
      };
    }
    fwActive = true;
    fwInst.visible = true;
    const ctx = getCtx();
    if (ctx) {
      try {
        const now = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(190, now);
        o.frequency.exponentialRampToValueAtTime(38, now + 0.25);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.3);
      } catch {}
    }
    onToast?.('🎆 Eko Festival Fireworks Launched!');
  }

  // #56 Floating Dusk/Night Sky Lanterns
  const lanGeo = new THREE.CylinderGeometry(0.45, 0.32, 0.9, 7);
  const lanMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.85 });
  const lanInst = new THREE.InstancedMesh(lanGeo, lanMat, LANTERN_COUNT);
  lanInst.frustumCulled = false;
  lanInst.visible = false;
  group.add(lanInst);

  // #58 Lagos Nightlife Searchlight Beams
  const beamGeo = new THREE.ConeGeometry(8, 190, 10, 1, true);
  beamGeo.translate(0, 95, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  const beam2 = new THREE.Mesh(beamGeo, beamMat);
  beam1.visible = false;
  beam2.visible = false;
  group.add(beam1, beam2);

  // #59 & #62 Falling Tropical Blossoms / Golden Sunbeam Motes
  const leafGeo = new THREE.PlaneGeometry(0.22, 0.14);
  const leafMat = new THREE.MeshBasicMaterial({ color: 0x86efac, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_COUNT);
  leafInst.frustumCulled = false;
  group.add(leafInst);

  // #66-#70 Subtle Procedural Ambient Nature Bird/Cricket Chirps
  let natureTimer = 8;
  function playSoftChirp(isNight) {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      if (isNight) {
        o.frequency.setValueAtTime(4200, now);
        g.gain.setValueAtTime(0.015, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      } else {
        o.frequency.setValueAtTime(1950, now);
        o.frequency.exponentialRampToValueAtTime(2850, now + 0.12);
        g.gain.setValueAtTime(0.018, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      }
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.2);
    } catch {}
  }

  let lastFocus = null;
  window.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyI' && lastFocus) launchFireworks(lastFocus);
  });

  let clock = 0;
  let accum = 0;
  let canonicalHidden = false;

  function update(dt, focusPos, timeState) {
    if (canonicalHidden || !focusPos) {
      group.visible = false;
      return;
    }
    group.visible = true;
    lastFocus = focusPos;
    clock += dt;

    // Fireworks update at full framerate when active
    if (fwActive) {
      let alive = false;
      for (let i = 0; i < FW_PARTICLES; i++) {
        const p = fwParts[i];
        if (p.life > 0) {
          alive = true;
          p.life -= dt;
          p.vy -= 14 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.scale.setScalar(Math.max(0.01, p.life));
        } else {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.setScalar(0.001);
        }
        _dummy.updateMatrix();
        fwInst.setMatrixAt(i, _dummy.matrix);
      }
      fwInst.instanceMatrix.needsUpdate = true;
      if (!alive) { fwActive = false; fwInst.visible = false; }
    }

    accum += dt;
    if (accum < 0.04) return;
    const stepDt = accum;
    accum = 0;

    const hr = timeState?.hour ?? 17.5;
    const nightAmt = hr >= 18.6 ? Math.min(1, (hr - 18.6) / 1.1) : hr <= 5.6 ? Math.min(1, (5.6 - hr) / 1.1) : 0;

    // #51 Stars + #52 Moon
    stars.position.set(focusPos.x, 0, focusPos.z);
    starMat.opacity = nightAmt * (0.78 + 0.22 * Math.sin(clock * 2.1));
    stars.visible = nightAmt > 0.04;
    moon.visible = nightAmt > 0.08;
    if (moon.visible) {
      moon.position.set(focusPos.x - 1100, 920, focusPos.z - 1200);
      moonMat.opacity = nightAmt * 0.92;
    }

    // #53 Occasional Night Shooting Star
    if (nightAmt > 0.5) {
      meteorTimer -= stepDt;
      if (meteorTimer <= 0 && meteorLife <= 0) {
        meteorTimer = 14 + _atmRng() * 18;
        meteorLife = 1.2;
        meteor.visible = true;
        meteor.position.set(focusPos.x - 600, 720, focusPos.z - 900);
        meteor.rotation.set(0.25, 0.7, 0);
      }
      if (meteorLife > 0) {
        meteorLife -= stepDt;
        meteor.position.x += stepDt * 680;
        meteor.position.y -= stepDt * 180;
        meteorMat.opacity = Math.max(0, meteorLife * 0.8);
        if (meteorLife <= 0) meteor.visible = false;
      }
    } else {
      meteor.visible = false;
    }

    // #54 Tropical Rainbow after/during light rain in daytime
    const showRainbow = nightAmt < 0.1 && (timeState?.seasonWeights?.rainy > 0.12);
    rainbowGroup.visible = showRainbow;
    if (showRainbow) {
      rainbowGroup.position.set(focusPos.x, 0, focusPos.z - 620);
    }

    // #56 Sky Lanterns + #58 Nightclub Searchlights
    lanInst.visible = nightAmt > 0.25;
    beam1.visible = nightAmt > 0.35;
    beam2.visible = nightAmt > 0.35;
    if (lanInst.visible) {
      for (let i = 0; i < LANTERN_COUNT; i++) {
        const a = i * 2.1 + clock * 0.06;
        const r = 45 + (i % 7) * 32;
        const ly = ((clock * 2.4 + i * 11) % 95) + 12;
        _dummy.position.set(focusPos.x + Math.cos(a) * r, focusPos.y + ly - 20, focusPos.z + Math.sin(a) * r);
        _dummy.rotation.set(0, clock + i, 0);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        lanInst.setMatrixAt(i, _dummy.matrix);
      }
      lanInst.instanceMatrix.needsUpdate = true;
    }
    if (beam1.visible) {
      beam1.position.set(focusPos.x - 95, 0, focusPos.z - 120);
      beam1.rotation.set(Math.sin(clock * 0.65) * 0.38, 0, Math.cos(clock * 0.5) * 0.35);
      beam2.position.set(focusPos.x + 115, 0, focusPos.z - 140);
      beam2.rotation.set(Math.cos(clock * 0.58) * 0.36, 0, Math.sin(clock * 0.45) * 0.38);
    }

    // #62 Gentle Tropical Leaves / Sun Motes when near ground
    leafInst.visible = focusPos.y < 45;
    if (leafInst.visible) {
      for (let i = 0; i < LEAF_COUNT; i++) {
        const lx = focusPos.x + (((i * 17 + clock * 1.6) % 44) - 22);
        const lz = focusPos.z + (((i * 23 + clock * 1.1) % 44) - 22);
        const ly = focusPos.y + 8 - ((clock * 1.2 + i * 2.3) % 10);
        _dummy.position.set(lx, ly, lz);
        _dummy.rotation.set(clock * 1.4 + i, clock * 0.9, i);
        _dummy.scale.setScalar(1.0);
        _dummy.updateMatrix();
        leafInst.setMatrixAt(i, _dummy.matrix);
      }
      leafInst.instanceMatrix.needsUpdate = true;
    }

    // #66-#67 Ambient Dawn Birdsong / Night Crickets
    natureTimer -= stepDt;
    if (natureTimer <= 0 && focusPos.y < 45) {
      natureTimer = 6 + Math.random() * 9;
      if (nightAmt > 0.5) playSoftChirp(true);
      else if (hr >= 5.5 && hr <= 9.5) playSoftChirp(false);
    }
  }

  return {
    group,
    launchFireworks: () => launchFireworks(lastFocus),
    setSfxMuted(m) { sfxMuted = Boolean(m); },
    get sfxMuted() { return sfxMuted; },
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      starGeo.dispose(); starMat.dispose();
      moonGeo.dispose(); moonMat.dispose();
      meteorGeo.dispose(); meteorMat.dispose();
      fwGeo.dispose(); fwMat.dispose();
      lanGeo.dispose(); lanMat.dispose();
      beamGeo.dispose(); beamMat.dispose();
      leafGeo.dispose(); leafMat.dispose();
      scene.remove(group);
    }
  };
}
