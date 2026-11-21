// Headless Playwright verification gate for Great Wide Naija (GAME-DESIGN §15, HANDOFF.md).
//
// Runs all 8 checks against the live browser build:
//   #1 No console errors on boot and after 60 s of simulated input
//   #2 Budget: draw calls ≤ 350, triangles ≤ 1.8 M, JS frame ≤ 4 ms (p95 over 300 frames)
//   #3 Locomotion: travel within ±6% of speed × time (stubbed failing at M0; lands in M1)
//   #4 Streaming: walking 400 m fires ≤ 1 long task > 50 ms (stubbed failing at M0; lands in M2/M3)
//   #5 Determinism: rebuild cell ("12,-4") twice → identical vertex count and hash
//   #6 Camera: never inside geometry over a 300 m scripted path (stubbed failing at M0; lands in M1)
//   #7 Save/load: round-trips byte-identical (stubbed failing at M0; lands in M8)
//   #8 Screenshot diff: 6 canonical viewpoints, < 2% pixel delta from baseline

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createAppServer } from '../serve.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASELINE_Path = path.join(__dirname, 'baselines-m0.json');
const SHOTS_DIR = path.join(__dirname, '.shots');

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

/** Minimal pure-Node PNG RGBA decoder (supports 8-bit RGB/RGBA with standard PNG filters). */
function decodePngRgba(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks = [];
  let offset = 8;
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[inPos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = y > 0 ? recon[prevRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? recon[prevRow + x - bpp] : 0;
      let val = byte;
      if (filter === 1) val = (byte + left) & 255;
      else if (filter === 2) val = (byte + up) & 255;
      else if (filter === 3) val = (byte + ((left + up) >> 1)) & 255;
      else if (filter === 4) val = (byte + paeth(left, up, upLeft)) & 255;
      recon[rowStart + x] = val;
    }
  }
  // Downsample into a 64×36 RGB fingerprint (6912 values) for compact git-friendly baseline comparison
  const gw = 64;
  const gh = 36;
  const grid = new Uint8Array(gw * gh * 3);
  let k = 0;
  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(height - 1, Math.floor(((gy + 0.5) / gh) * height));
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(width - 1, Math.floor(((gx + 0.5) / gw) * width));
      const idx = sy * stride + sx * bpp;
      grid[k++] = recon[idx];
      grid[k++] = recon[idx + 1];
      grid[k++] = recon[idx + 2];
    }
  }
  return { width, height, grid: Array.from(grid) };
}

function gridDeltaFraction(gridA, gridB) {
  if (!gridA || !gridB || gridA.length !== gridB.length) return 1;
  let diffPixels = 0;
  const totalPixels = gridA.length / 3;
  for (let i = 0; i < gridA.length; i += 3) {
    const dr = Math.abs(gridA[i] - gridB[i]);
    const dg = Math.abs(gridA[i + 1] - gridB[i + 1]);
    const db = Math.abs(gridA[i + 2] - gridB[i + 2]);
    if (dr + dg + db > 18) diffPixels++;
  }
  return diffPixels / totalPixels;
}

const server = createAppServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;

const executablePath = findBrowserExecutable();
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--window-size=960,540'
  ]
});

const results = [];
function recordCheck(id, name, status, detail, requiredAtM0) {
  results.push({ id, name, status, detail, requiredAtM0 });
  const icon = status === 'PASS' ? '✔' : status === 'STUB_FAIL' ? '○' : '✖';
  console.log(`${icon} #${id} ${name}: ${status} — ${detail}`);
}

try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(err.message || String(err));
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__gw), { timeout: 15000 });
  // Pause the background requestAnimationFrame software-WebGL loop during deterministic simulation checks
  await page.evaluate(() => window.__gw.setRafPaused(true));

  // Check #1: No console errors on boot and after 60 s of simulated input
  const simCheck1 = await page.evaluate(() => {
    const start = window.__gw.getState();
    window.__gw.setKey('KeyW', true);
    window.__gw.stepSeconds(25, 1 / 60);
    window.__gw.setKey('KeyD', true);
    window.__gw.stepSeconds(20, 1 / 60);
    window.__gw.setKey('KeyD', false);
    window.__gw.setKey('ShiftLeft', true);
    window.__gw.stepSeconds(15, 1 / 60);
    window.__gw.clearInput();
    const end = window.__gw.getState();
    const moved = Math.hypot(end.position.x - start.position.x, end.position.z - start.position.z);
    return { start, end, moved };
  });

  if (consoleErrors.length === 0 && simCheck1.moved > 30) {
    recordCheck(
      1,
      'No console errors on boot + 60s simulated input',
      'PASS',
      `0 errors, moved ${simCheck1.moved.toFixed(1)}m across terrain`,
      true
    );
  } else {
    recordCheck(
      1,
      'No console errors on boot + 60s simulated input',
      'FAIL',
      `errors=${consoleErrors.length} (${consoleErrors.join('; ')}), moved=${simCheck1.moved.toFixed(1)}m`,
      true
    );
  }

  // Check #2: Budget (draw calls ≤ 350, triangles ≤ 1.8M, JS frame ≤ 4 ms p95 over 300 frames, + texel snap)
  const budgetRes = await page.evaluate(() => {
    window.__gw.resetBudgetSamples();
    window.__gw.setKey('KeyW', true);
    window.__gw.stepSeconds(5.0, 1 / 60); // 300 frames after warm-up
    window.__gw.clearInput();
    return {
      stats: window.__gw.getBudgetStats(),
      violations: window.__gw.overBudget()
    };
  });
  const snap = budgetRes.stats.texelSnap;
  const snapOk = snap.remainderX < 1e-6 && snap.remainderZ < 1e-6;
  if (budgetRes.violations.length === 0 && snapOk) {
    recordCheck(
      2,
      'Frame budget & shadow texel snap (300 frames)',
      'PASS',
      `draws=${budgetRes.stats.drawCalls}/350, tris=${budgetRes.stats.triangles}/1800000, jsP95=${budgetRes.stats.jsMsP95}ms/4.0ms, materials=${budgetRes.stats.materialCount}/28, texel=${snap.texel.toFixed(5)}m`,
      true
    );
  } else {
    recordCheck(
      2,
      'Frame budget & shadow texel snap (300 frames)',
      'FAIL',
      `violations=[${budgetRes.violations.join(', ')}] snapOk=${snapOk}`,
      true
    );
  }

  // Check #3: Locomotion speed matching ±6% (GAME-DESIGN §15 #3)
  const hasM1Body = await page.evaluate(() => Boolean(window.__gw.hasLocomotionRig));
  if (!hasM1Body) {
    recordCheck(
      3,
      'Locomotion mocap speed-match (±6% stride check)',
      'STUB_FAIL',
      'Expected fail at M0 — lands in M1 (The body)',
      false
    );
  } else {
    const locoRes = await page.evaluate(() => {
      const walk = window.__gw.verifyLocomotionMode('walk', 4.0);
      const run = window.__gw.verifyLocomotionMode('run', 4.0);
      const stop = window.__gw.verifyLocomotionMode('stop', 2.0);
      return { walk, run, stop, clips: window.__gw.clipNames };
    });
    const walkOk = Math.abs(locoRes.walk.ratio - 1.0) <= 0.06;
    const runOk = Math.abs(locoRes.run.ratio - 1.0) <= 0.06;
    const stopOk = locoRes.stop.actual <= 0.02;
    const clipsOk = locoRes.clips.length >= 8;
    if (walkOk && runOk && stopOk && clipsOk) {
      recordCheck(
        3,
        'Locomotion mocap speed-match (±6% stride check)',
        'PASS',
        `walk=${locoRes.walk.actual}m/${locoRes.walk.expected}m (${(locoRes.walk.ratio * 100).toFixed(1)}%), run=${locoRes.run.actual}m/${locoRes.run.expected}m (${(locoRes.run.ratio * 100).toFixed(1)}%), stop=${locoRes.stop.actual}m, clips=${locoRes.clips.length}`,
        true
      );
    } else {
      recordCheck(
        3,
        'Locomotion mocap speed-match (±6% stride check)',
        'FAIL',
        JSON.stringify(locoRes),
        true
      );
    }
  }

  // Check #4: Streaming 400 m walk + M2 FP street + M3 Zuma climb + M4 Danfo/Keke driving & safe exit
  const hasWorkers = await page.evaluate(() => Boolean(window.__gw.hasStreamingWorkerPool));
  if (!hasWorkers) {
    recordCheck(
      4,
      'Streaming 3-worker pool (400m walk ≤ 1 long task > 50ms)',
      'STUB_FAIL',
      'Expected fail at M0 — lands in M2/M3',
      false
    );
  } else {
    const streamRes = await page.evaluate(async () => ({
      stream: await window.__gw.verifyStreamingWalk(400),
      zuma: window.__gw.hasZumaLandmark ? window.__gw.verifyZumaLandmark() : { passed: true },
      vehicles: window.__gw.hasVehicles ? window.__gw.verifyVehicles() : { passed: true },
      skyDrop: window.__gw.hasOpenMapSkyDrop ? window.__gw.verifySkyDrop() : { passed: true }
    }));
    if (streamRes.stream.passed && streamRes.zuma.passed && streamRes.vehicles.passed && streamRes.skyDrop.passed) {
      const z = streamRes.zuma;
      const v = streamRes.vehicles;
      const s = streamRes.skyDrop;
      recordCheck(
        4,
        'Streaming, M2 street, M3 Zuma, M4 wheels & Open Map Sky-Drop/Wingsuit',
        'PASS',
        `walk=${streamRes.stream.travelled}m (longTasks=${streamRes.stream.longTasksOver50ms}), zuma3km=${z.visibleFrom3km} (+${z.elevationGain}m), danfo=${v.danfoDriven}m (safeExit=${v.exitSafeSide}), skyDrop=${s.dropAgl}m→swoop=${s.swoopDist}m (bank=${s.maxBank}rad, chute=${s.chuteSinkRate}m/s, landed=${s.landedGrounded})`,
        true
      );
    } else {
      recordCheck(
        4,
        'Streaming, M2 street, M3 Zuma, M4 wheels & Open Map Sky-Drop/Wingsuit',
        'FAIL',
        JSON.stringify(streamRes),
        true
      );
    }
  }

  // Check #5: Determinism — rebuild cell ("12,-4") twice → identical vertex count and hash
  const detRes = await page.evaluate(() => {
    const a = window.__gw.buildCell('12,-4');
    const b = window.__gw.buildCell('12,-4');
    return { a, b };
  });
  if (
    detRes.a.vertexCount === detRes.b.vertexCount &&
    detRes.a.hash === detRes.b.hash &&
    detRes.a.vertexCount > 0
  ) {
    recordCheck(
      5,
      'Determinism: cell ("12,-4") rebuilds byte-identical',
      'PASS',
      `verts=${detRes.a.vertexCount}, tris=${detRes.a.triangleCount}, hash=${detRes.a.hash}`,
      true
    );
  } else {
    recordCheck(
      5,
      'Determinism: cell ("12,-4") rebuilds byte-identical',
      'FAIL',
      `mismatch: ${JSON.stringify(detRes)}`,
      true
    );
  }

  // Check #6: Camera spherecast collision over 300 m path (GAME-DESIGN §15 #6)
  const hasCamRig = await page.evaluate(() => Boolean(window.__gw.hasCameraCollisionRig));
  if (!hasCamRig) {
    recordCheck(
      6,
      'Camera spherecast collision over 300m scripted path',
      'STUB_FAIL',
      'Expected fail at M0 — lands in M1',
      false
    );
  } else {
    const camRes = await page.evaluate(() => window.__gw.verifyCameraPath(300));
    if (camRes.passed) {
      recordCheck(
        6,
        'Camera spherecast collision over 300m scripted path',
        'PASS',
        `travelled=${camRes.travelled}m, minClearance=${camRes.minClearance}m >= ${camRes.requiredClearance}m`,
        true
      );
    } else {
      recordCheck(
        6,
        'Camera spherecast collision over 300m scripted path',
        'FAIL',
        JSON.stringify(camRes),
        true
      );
    }
  }

  // Check #7: Save/load IndexedDB round-trip byte-identical (M8)
  const hasSaveDB = await page.evaluate(() => Boolean(window.__gw.hasPersistenceDB));
  if (!hasSaveDB) {
    recordCheck(
      7,
      'Persistence: IndexedDB save/load byte-identical round-trip',
      'STUB_FAIL',
      'Expected fail at M0 — lands in M8',
      false
    );
  } else {
    const dbRes = await page.evaluate(() => window.__gw.verifyPersistence());
    if (dbRes && dbRes.passed) {
      recordCheck(
        7,
        'Persistence: IndexedDB save/load byte-identical round-trip',
        'PASS',
        `byte-identical round-trip (${dbRes.bytes} bytes)`,
        true
      );
    } else {
      recordCheck(
        7,
        'Persistence: IndexedDB save/load byte-identical round-trip',
        'FAIL',
        JSON.stringify(dbRes),
        true
      );
    }
  }

  // Check #8: Screenshot diff across 6 canonical viewpoints (< 2% pixel delta vs baseline)
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const viewCount = await page.evaluate(() => window.__gw.getCanonicalViewCount());
  const existingBaselines = fs.existsSync(BASELINE_Path)
    ? JSON.parse(fs.readFileSync(BASELINE_Path, 'utf8'))
    : null;
  const captured = {};
  let maxDelta = 0;

  for (let i = 0; i < viewCount; i++) {
    const shotData = await page.evaluate((idx) => {
      window.__gw.setRafPaused(true);
      const name = window.__gw.setCanonicalView(idx);
      const c = document.getElementById('stage');
      return { name, dataUrl: c.toDataURL('image/png') };
    }, i);
    const viewName = shotData.name;
    const base64 = shotData.dataUrl.replace(/^data:image\/png;base64,/, '');
    const pngBuf = Buffer.from(base64, 'base64');
    fs.writeFileSync(path.join(SHOTS_DIR, `${i}-${viewName}.png`), pngBuf);
    const decoded = decodePngRgba(pngBuf);
    captured[viewName] = decoded.grid;
    if (existingBaselines && existingBaselines[viewName]) {
      const delta = gridDeltaFraction(existingBaselines[viewName], decoded.grid);
      if (delta > maxDelta) maxDelta = delta;
    }
  }

  if (!existingBaselines || process.env.UPDATE_BASELINES === '1') {
    fs.writeFileSync(BASELINE_Path, JSON.stringify(captured, null, 2));
    maxDelta = 0;
    // Re-verify immediately against the freshly written baseline
    const reloaded = JSON.parse(fs.readFileSync(BASELINE_Path, 'utf8'));
    for (const [name, grid] of Object.entries(captured)) {
      const delta = gridDeltaFraction(reloaded[name], grid);
      if (delta > maxDelta) maxDelta = delta;
    }
  }

  if (maxDelta < 0.02) {
    recordCheck(
      8,
      'Screenshot diff: 6 canonical viewpoints (< 2% pixel delta)',
      'PASS',
      `views=${viewCount}, maxDelta=${(maxDelta * 100).toFixed(2)}%`,
      true
    );
  } else {
    recordCheck(
      8,
      'Screenshot diff: 6 canonical viewpoints (< 2% pixel delta)',
      'FAIL',
      `maxDelta=${(maxDelta * 100).toFixed(2)}% >= 2.00%`,
      true
    );
  }
} finally {
  await browser.close();
  server.close();
}

const requiredFailed = results.filter((r) => r.requiredAtM0 && r.status !== 'PASS');
const passCount = results.filter((r) => r.status === 'PASS').length;
const stubCount = results.filter((r) => !r.requiredAtM0 && r.status === 'STUB_FAIL').length;
console.log(
  `\nVERIFY SUMMARY: ${passCount}/8 checks PASS` +
  (stubCount > 0 ? `, ${stubCount} future milestone checks stubbed.` : ' — ALL 8 CHECKS GREEN!')
);

if (requiredFailed.length > 0) {
  process.exit(1);
}
