import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { DEFAULT_PORT } from '../../serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = [
  { file: '01-ikeja.png', lat: 6.6018, lng: 3.3515, name: 'Ikeja', hour: 16.8 },
  { file: '02-balogun.png', lat: 6.4549, lng: 3.3886, name: 'Balogun Market', hour: 16.8 },
  { file: '03-lekki.png', lat: 6.4478, lng: 3.4492, name: 'Lekki Bridge', hour: 17.2 },
  { file: '04-kano.png', lat: 12.0022, lng: 8.592, name: 'Kano', hour: 15.5, harmattan: true },
];

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const browser = await chromium.launch({
  executablePath: findBrowser(),
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (err) => console.log('PAGE', err.message));
await page.goto(`http://127.0.0.1:${DEFAULT_PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__gw && window.__gw.realSkyDropAt, { timeout: 60000 });
await page.evaluate(() => window.__gw.stepSeconds(1));

for (const shot of shots) {
  await page.evaluate((s) => {
    window.__gw.realSkyDropAt({ lat: s.lat, lng: s.lng, dropAlt: 22, name: s.name });
    window.__gw.setHour(s.hour);
    window.__gw.setHarmattan(Boolean(s.harmattan));
    window.__gw.setCameraMode('TP', true);
    window.__gw.stepSeconds(3);
    window.__gw.frameOverview();
  }, shot);
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__gw.setRafPaused(true));
  const file = path.join(here, shot.file);
  await page.screenshot({ path: file, animations: 'disabled', timeout: 15000 });
  await page.evaluate(() => window.__gw.setRafPaused(false));
  const state = await page.evaluate(() => {
    const s = window.__gw.getState?.();
    return s ? { x: s.x, y: s.y, z: s.z, mode: s.mode } : null;
  });
  console.log(shot.file, JSON.stringify(state));
}

for (let i = 0; i < 3; i++) {
  await page.evaluate((index) => {
    window.__gw.returnToSandbox();
    window.__gw.setCanonicalView(index);
    window.__gw.stepSeconds(0.4);
  }, i);
  await page.evaluate(() => window.__gw.setRafPaused(true));
  const file = path.join(here, `05-game-view-${i}.png`);
  await page.screenshot({ path: file, animations: 'disabled', timeout: 15000 });
  await page.evaluate(() => window.__gw.setRafPaused(false));
  console.log(`05-game-view-${i}.png`);
}

await browser.close();
