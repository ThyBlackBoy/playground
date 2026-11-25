// Live capture against the running dev server (127.0.0.1:8801).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '.live');
fs.mkdirSync(OUT, { recursive: true });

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

const browser = await chromium.launch({
  executablePath: findBrowserExecutable(),
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--window-size=1280,720']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto('http://127.0.0.1:8801/?v=' + Date.now(), { waitUntil: 'load', timeout: 45000 });
await page.waitForFunction(() => Boolean(window.__gw), { timeout: 30000 });
// let the world stream in
await page.waitForTimeout(3500);

const count = await page.evaluate(() => window.__gw.getCanonicalViewCount());
console.log('canonical views:', count);

const wanted = [0, 1, 2, 3, 4];
for (const i of wanted) {
  const shot = await page.evaluate((idx) => {
    window.__gw.setRafPaused(true);
    const name = window.__gw.setCanonicalView(idx);
    const c = document.getElementById('stage');
    return { name, dataUrl: c.toDataURL('image/png'), w: c.width, h: c.height };
  }, i);
  const b64 = shot.dataUrl.replace(/^data:image\/png;base64,/, '');
  const file = path.join(OUT, `${i}-${shot.name}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  console.log(`${i} ${shot.name} ${shot.w}x${shot.h} -> ${path.basename(file)}`);
}

// Map view
await page.evaluate(() => {
  window.__gw.setRafPaused(false);
  window.__gw.openMap(true);
});
await page.waitForTimeout(1200);
const mapShot = await page.evaluate(() => {
  const c = document.getElementById('stage');
  return { dataUrl: c.toDataURL('image/png'), open: window.__gw.verifyMap?.() ?? null };
});
fs.writeFileSync(path.join(OUT, '5-world-map.png'), Buffer.from(mapShot.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
console.log('map -> 5-world-map.png');

const state = await page.evaluate(() => window.__gw.getState?.() ?? null);
console.log('state:', JSON.stringify(state));
console.log('page errors:', errors.length ? errors.slice(0, 6) : 'none');

await browser.close();
