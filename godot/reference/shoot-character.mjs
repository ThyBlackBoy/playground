import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { DEFAULT_PORT } from '../../serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const browserPath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:${DEFAULT_PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__gw && window.__gw.setCanonicalView, { timeout: 60000 });
await page.evaluate(() => {
  window.__gw.returnToSandbox();
  window.__gw.setCanonicalView(0);
  for (let i = 0; i < 20; i++) window.__gw.stepSimOnly(1 / 60);
  window.__gw.frameStreet();
  window.__gw.setRafPaused(true);
});
await page.screenshot({
  path: path.join(here, '08-game-character.png'),
  animations: 'disabled',
  timeout: 15000,
});
await browser.close();
console.log('saved');
