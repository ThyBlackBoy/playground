// Scratch visual check (not part of the gate): capture the sky-drop dive-in at fixed
// simulation times so the swoop can be judged frame by frame. Deleted after use.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createAppServer } from '../serve.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', '.swoop');
fs.mkdirSync(outDir, { recursive: true });

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return undefined;
}

const server = createAppServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: findBrowserExecutable(), args: ['--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.error('[pageerror]', e.message));

await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => Boolean(window.__gw), { timeout: 20000 });
await page.evaluate(() => window.__gw.setRafPaused(true));

// canonical drop used by the gate
await page.evaluate(() => window.__gw.skyDropAt({ x: 120, z: -40, dropAlt: 340, yaw: 0.4, name: 'Swoop' }));

const shots = [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1.05, 1.35];
let elapsed = 0;
for (const t of shots) {
  if (t > elapsed) {
    await page.evaluate((dt) => window.__gw.stepSeconds(dt), t - elapsed);
    elapsed = t;
  }
  const info = await page.evaluate(() => {
    const s = window.__gw.getState();
    return { cam: s.camera, player: s.player };
  });
  await page.screenshot({ path: path.join(outDir, `t${String(t).replace('.', '_')}.png`) });
  console.log(`t=${t.toFixed(2)}s`, JSON.stringify(info));
}

await browser.close();
server.close();
