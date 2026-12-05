import { keepNpcOnDryLand } from './water-coverage.mjs';
const dryTagStep = { x: 0, z: 0 };
// Great Wide Naija — Playable Mini-Games Suite + Real-GPS Lagos-Calabar Coastal Highway!
//
// Includes 7 playable games:
//  1. Lagos-Calabar Coastal Highway Endless Race (real GPS Eko Atlantic -> Oniru -> Lekki -> Elegushi -> Ajah)
//  2. Sky & Road TAG (Multiplayer + AI Chaser/Runner Bot in the air or on the road!)
//  3. Golden Sky-Ring Time Trial
//  4. Lagos Beach Jetski Slalom (Elegushi / Landmark Beach buoy course)
//  5. Danfo Express Delivery Run (Lagos iconic venue speed checkpoints)
//  6. Street Football Goal Challenge
//  7. 36-State Landmark Explorer Hunt

import * as THREE from 'three';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { latLngToLocal } from './geo.mjs';
import { spawnRiggedNpcInstance } from './life.mjs';

// Real GPS corridor of the iconic Lagos-Calabar Coastal Highway (Lekki Coastal Expressway)
export const COASTAL_HIGHWAY_GPS = Object.freeze([
  { name: 'Eko Atlantic Gate', lat: 6.4172, lng: 3.4190 },
  { name: 'Kuramo Coastal Mile', lat: 6.4222, lng: 3.4375 },
  { name: 'Landmark Beach Straight', lat: 6.4228, lng: 3.4455 },
  { name: 'Oniru Coastal Curve', lat: 6.4220, lng: 3.4585 },
  { name: 'Lekki Phase 1 Strip', lat: 6.4235, lng: 3.4740 },
  { name: 'Elegushi Royal Straight', lat: 6.4216, lng: 3.4905 },
  { name: 'Jakande Expressway Gate', lat: 6.4275, lng: 3.5160 },
  { name: 'Ajah Coastal Interchange', lat: 6.4335, lng: 3.5560 },
  { name: 'Atican Beach Finish', lat: 6.4332, lng: 3.5880 }
]);

export const MINI_GAMES = Object.freeze([
  { id: 'coastal-race', icon: '🏎️', name: 'Lagos Coastal Highway Race', desc: 'Endless race along the real Eko Atlantic–Lekki–Ajah Coastal Highway!' },
  { id: 'sky-road-tag', icon: '🏷️', name: 'Sky & Road TAG', desc: 'Chase or evade the Tag Runner in the sky or on Lagos streets!' },
  { id: 'jetski-slalom', icon: '🚤', name: 'Lagos Beach Jetski Slalom', desc: 'High-speed ocean buoy slalom at Landmark & Elegushi Beach!' },
  { id: 'danfo-rush', icon: '🚌', name: 'Danfo Express Rush', desc: 'Beat the clock hitting Lagos checkpoints from VI to Ikeja!' },
  { id: 'sky-rings', icon: '💍', name: 'Golden Sky-Ring Trial', desc: 'Fly through aerial golden rings for a new personal best!' },
  { id: 'football-rush', icon: '⚽', name: 'Lagos Street Football', desc: 'Kick street footballs through glowing golden goal posts!' },
  { id: 'landmark-hunt', icon: '📸', name: 'Naija Landmark Hunt', desc: 'Visit & photograph Nigeria\'s most famous state landmarks!' }
]);

export function createMiniGames({ scene, terrain, triggerRealNigeriaSkyDrop, onSpawnWatercraft, onStartRings, hud }) {
  const group = new THREE.Group();
  group.name = 'MiniGamesArena';
  scene.add(group);

  // Reuse cached materials (0 new materials!)
  const roadMat = getCachedToonMaterial('concrete', { color: PALETTE.asphalt });
  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });
  const whiteMat = getCachedToonMaterial('zumaHero', { color: 0xffffff });

  // Live Mini-Game HUD Pill (top-left under minimap)
  const banner = document.createElement('div');
  banner.id = 'gwnGameBanner';
  banner.hidden = true;
  banner.style.cssText = [
    'position:fixed', 'top:168px', 'left:14px', 'z-index:8',
    'background:rgba(13,19,24,0.88)', 'color:#f8fafc', 'border:2px solid #f2b705',
    'border-radius:14px', 'padding:8px 12px', 'font-family:ui-sans-serif,system-ui,sans-serif',
    'font-size:12px', 'font-weight:800', 'box-shadow:0 8px 24px rgba(0,0,0,0.4)',
    'display:flex', 'flex-direction:column', 'gap:4px', 'max-width:240px'
  ].join(';');
  banner.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <span id="gwnGameTitle" style="color:#f2b705;">Mini-Game</span>
      <button id="gwnGameStop" type="button" style="background:#ef4444;color:#fff;border:none;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:800;cursor:pointer;">End</button>
    </div>
    <div id="gwnGameStat" style="font-size:11px;color:#cbd5e1;"></div>
  `;
  document.body.appendChild(banner);
  const titleEl = banner.querySelector('#gwnGameTitle');
  const statEl = banner.querySelector('#gwnGameStat');

  let activeGame = null;
  let score = 0;
  let timer = 0;
  let cpIndex = 0;
  let builtMeshes = [];
  let checkpoints = [];
  let tagBot = null; // { mesh, x, y, z, vx, vy, vz, isIt, cooldown }
  const _pt = { x: 0, z: 0 };

  function clearArena() {
    for (const m of builtMeshes) {
      group.remove(m);
      m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    builtMeshes = [];
    checkpoints = [];
    tagBot = null;
  }

  const BEST_KEY = 'gwn_minigame_bests_v1';
  function loadBests() { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch { return {}; } }
  function saveBest(gameId, scoreVal, timeVal) {
    try {
      const b = loadBests();
      const prev = b[gameId];
      if (!prev || scoreVal > prev.score || (scoreVal === prev.score && timeVal < prev.time)) {
        b[gameId] = { score: scoreVal, time: Math.round(timeVal * 10) / 10, when: Date.now() };
        localStorage.setItem(BEST_KEY, JSON.stringify(b));
        return true;
      }
    } catch {}
    return false;
  }
  function stopGame() {
    if (activeGame && score > 0) {
      const isRecord = saveBest(activeGame, score, timer);
      hud?.showToast?.(isRecord ? ('New personal best in ' + activeGame + ': ' + score + ' gates!') : ('Mini-game ended — ' + score + ' gates'));
    } else {
      activeGame = null;
      clearArena();
      banner.hidden = true;
      hud?.showToast?.('Mini-game ended');
      return;
    }
    activeGame = null;
    clearArena();
    banner.hidden = true;
  }
  banner.querySelector('#gwnGameStop').addEventListener('click', stopGame);

  function addCheckpointRing(x, y, z, radius = 6.5) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.45, 8, 20), goldMat);
    ring.position.set(x, y + radius * 0.75, z);
    g.add(ring);
    group.add(g);
    builtMeshes.push(g);
    return { x, y: y + radius * 0.75, z, radius: radius + 4.5, mesh: ring };
  }

  function buildCoastalHighwayArena(origin) {
    clearArena();
    const pts = [];
    for (const wp of COASTAL_HIGHWAY_GPS) {
      latLngToLocal(wp.lat, wp.lng, origin, _pt);
      const y = terrain.height(_pt.x, _pt.z);
      pts.push({ x: _pt.x, y, z: _pt.z, name: wp.name });
    }
    // Build clean multi-lane concrete Lagos-Calabar Coastal Highway ribbon + golden median + checkpoints
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = Math.max(a.y, b.y) + 0.35;
      const yaw = Math.atan2(dx, dz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 0.55, len + 4), roadMat);
      deck.position.set(mx, my, mz);
      deck.rotation.y = yaw;
      group.add(deck);
      builtMeshes.push(deck);

      const median = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.75, len), goldMat);
      median.position.set(mx, my + 0.35, mz);
      median.rotation.y = yaw;
      group.add(median);
      builtMeshes.push(median);

      checkpoints.push(addCheckpointRing(b.x, b.y, b.z, 7.5));
    }
  }

  function buildTagBot(focusPos) {
    const bot = new THREE.Group();
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), greenMat);
    beacon.position.y = 2.45;
    bot.add(beacon);
    const sx = focusPos.x + 28;
    const sz = focusPos.z + 28;
    const sy = terrain.height(sx, sz);
    bot.position.set(sx, sy, sz);
    bot.visible = !terrain.isWaterAt?.(sx, sz);
    group.add(bot);
    builtMeshes.push(bot);
    const state = { mesh: bot, actor: null, x: sx, y: sy, z: sz, isIt: false, cooldown: 0, phase: 0 };
    tagBot = state;
    spawnRiggedNpcInstance({ archetypeIndex: 6, initialMode: 'Run' }).then((actor) => {
      if (tagBot !== state) return;
      bot.add(actor.holder);
      state.actor = actor;
    }).catch(() => {});
  }

  function buildSlalomBuoys(focusPos) {
    clearArena();
    for (let i = 0; i < 8; i++) {
      const x = focusPos.x + (i % 2 === 0 ? -18 : 18);
      const z = focusPos.z + 32 + i * 38;
      const y = terrain.height(x, z);
      checkpoints.push(addCheckpointRing(x, y, z, 6.0));
    }
  }

  function startGame(gameId, focusPos) {
    clearArena();
    score = 0;
    timer = 0;
    cpIndex = 0;

    if (gameId === 'sky-rings') {
      onStartRings?.();
      return;
    }

    activeGame = gameId;
    banner.hidden = false;

    if (gameId === 'coastal-race') {
      titleEl.textContent = '🏎️ Lagos Coastal Highway';
      const start = COASTAL_HIGHWAY_GPS[0];
      triggerRealNigeriaSkyDrop?.({ lat: start.lat, lng: start.lng, name: 'Lagos-Calabar Coastal Highway' });
      setTimeout(() => {
        if (activeGame === 'coastal-race' && terrain.origin) buildCoastalHighwayArena(terrain.origin);
      }, 900);
      hud?.showToast?.('Lagos-Calabar Coastal Highway Race! Drive or fly through golden gates!');
    } else if (gameId === 'sky-road-tag') {
      titleEl.textContent = '🏷️ Sky & Road TAG';
      buildTagBot(focusPos || { x: 0, y: 0, z: 0 });
      hud?.showToast?.('TAG Started! Catch the glowing runner in the sky or on the road!');
    } else if (gameId === 'jetski-slalom') {
      titleEl.textContent = '🚤 Beach Jetski Slalom';
      triggerRealNigeriaSkyDrop?.({ lat: 6.4231, lng: 3.4438, name: 'Landmark Beach' });
      setTimeout(() => {
        if (activeGame === 'jetski-slalom') {
          onSpawnWatercraft?.('jetski');
          buildSlalomBuoys(focusPos || { x: 0, y: 0, z: 0 });
        }
      }, 900);
      hud?.showToast?.('Jetski deployed at Landmark Beach! Hit the ocean gates!');
    } else if (gameId === 'danfo-rush') {
      titleEl.textContent = '🚌 Danfo Express Rush';
      buildSlalomBuoys(focusPos || { x: 0, y: 0, z: 0 });
      hud?.showToast?.('Danfo Express Rush! Hit all 8 Lagos delivery stops!');
    } else if (gameId === 'football-rush') {
      titleEl.textContent = '⚽ Street Football';
      checkpoints.push(addCheckpointRing((focusPos?.x || 0) + 18, terrain.height((focusPos?.x || 0) + 18, focusPos?.z || 0), focusPos?.z || 0, 4.2));
      hud?.showToast?.('Street Football! Run or kick balls through the glowing goal!');
    } else if (gameId === 'landmark-hunt') {
      titleEl.textContent = '📸 Landmark Photo Hunt';
      hud?.showToast?.('Visit Lagos, Abuja & PH landmarks and press P to snap photos!');
    }
  }

  function update(dt, focusPos, isAerial) {
    if (!activeGame || !focusPos) return;
    timer += dt;

    if (activeGame === 'sky-road-tag' && tagBot) {
      tagBot.phase += dt;
      tagBot.cooldown = Math.max(0, tagBot.cooldown - dt);
      const dx = focusPos.x - tagBot.x;
      const dy = focusPos.y - tagBot.y;
      const dz = focusPos.z - tagBot.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const speed = isAerial ? 26 : 8.5;
      // If bot is IT, chase player; otherwise evade player!
      const dir = tagBot.isIt ? 1 : -1;
      const nextX = tagBot.x + (dx / dist) * dir * speed * dt + Math.sin(tagBot.phase * 1.6) * 3.5 * dt;
      const nextZ = tagBot.z + (dz / dist) * dir * speed * dt + Math.cos(tagBot.phase * 1.4) * 3.5 * dt;
      if (isAerial) {
        tagBot.x = nextX;
        tagBot.z = nextZ;
      } else {
        const onWater = terrain.isWaterAt?.(tagBot.x, tagBot.z);
        const fromX = onWater ? undefined : tagBot.x;
        const fromZ = onWater ? undefined : tagBot.z;
        if (!keepNpcOnDryLand(terrain, fromX, fromZ, nextX, nextZ, dryTagStep)) {
          tagBot.mesh.visible = false;
          return;
        }
        tagBot.x = dryTagStep.x;
        tagBot.z = dryTagStep.z;
      }
      tagBot.mesh.visible = true;
      const gy = terrain.height(tagBot.x, tagBot.z);
      const targetY = isAerial ? Math.max(gy + 12, focusPos.y + Math.sin(tagBot.phase) * 8) : gy;
      tagBot.y += (targetY - tagBot.y) * Math.min(1, dt * 4);
      tagBot.mesh.position.set(tagBot.x, tagBot.y, tagBot.z);
      tagBot.mesh.rotation.y = Math.atan2(dx * dir, dz * dir);
      if (tagBot.actor) tagBot.actor.mixer.update(Math.min(dt, 0.05));

      if (dist < 4.5 && tagBot.cooldown <= 0) {
        tagBot.isIt = !tagBot.isIt;
        tagBot.cooldown = 3.0;
        if (tagBot.isIt) {
          score++;
          hud?.showToast?.(`🏷️ TAGGED! Score: ${score} — Now RUN away!`);
        } else {
          hud?.showToast?.('🏷️ You got tagged! Chase the runner back!');
        }
      }
      statEl.textContent = `${tagBot.isIt ? '🏃 EVADE!' : '🎯 CHASE!'} · Dist: ${Math.round(dist)}m · Tags: ${score}`;
      return;
    }

    if (checkpoints.length > 0) {
      const cp = checkpoints[cpIndex % checkpoints.length];
      cp.mesh.rotation.y += dt * 1.8;
      const dist = Math.hypot(focusPos.x - cp.x, focusPos.z - cp.z);
      if (dist < cp.radius) {
        score++;
        cpIndex++;
        if (activeGame === 'coastal-race' && cpIndex >= checkpoints.length) {
          cpIndex = 0; // Seamless endless lap!
          hud?.showToast?.(`🏁 Coastal Highway Lap Complete! Keep racing — Score: ${score}`);
        } else {
          hud?.showToast?.(`⚡ Gate ${score} cleared!`);
        }
      }
      statEl.textContent = `Gates: ${score} · Next: ${Math.round(dist)}m · ${timer.toFixed(1)}s`;
    } else {
      statEl.textContent = `Active · Time: ${timer.toFixed(1)}s · Press P for Photo`;
    }
  }

  return {
    games: MINI_GAMES,
    get activeGame() { return activeGame; },
    startGame,
    stopGame,
    update,
    dispose() {
      clearArena();
      banner.remove();
      scene.remove(group);
    }
  };
}
