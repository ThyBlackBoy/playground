// Builds a real street network for every state capital, shrinking the bounding
// box when OpenStreetMap refuses a dense area (it caps the node count).
// usage: node tools/build-capitals.mjs [only-slug]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { STATES } from '../dist/engine.mjs';

const only = process.argv[2];
const outDir = path.resolve('dist/data/cities');
fs.mkdirSync(outDir, { recursive: true });

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-');

const SIZES = [0.020, 0.014, 0.010, 0.007, 0.0045, 0.003];

for (const state of STATES) {
  const name = slug(state.capital);
  if (only && name !== only) continue;
  const file = path.join(outDir, `${name}.json`);
  if (fs.existsSync(file) && fs.statSync(file).size > 2000) {
    console.log(`${name}: cached`);
    continue;
  }
  let done = false;
  for (const half of SIZES) {
    const [s, w, n, e] = [
      (state.lat - half).toFixed(4),
      (state.lng - half).toFixed(4),
      (state.lat + half).toFixed(4),
      (state.lng + half).toFixed(4)
    ];
    const bbox = `${s},${w},${n},${e}`;
    try {
      const out = execFileSync('node', ['tools/build-city.mjs', name, bbox, `${state.capital}, ${state.name}`], { encoding: 'utf8' });
      const line = out.trim().split('\n').filter(Boolean).pop();
      console.log(`${name}: ok @${half} -> ${line}`);
      done = true;
      break;
    } catch (e) {
      console.log(`${name}: retry (bbox ${half})`);
    }
  }
  if (!done) console.log(`${name}: FAILED`);
}
