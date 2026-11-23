// Static dev server for Great Wide Naija (port 8801).
// Serves dist/ as the web root and exposes node_modules/three/ under /vendor/three/
// so import maps resolve without committing node_modules or running a bundler.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { fetchOvertureBuildingTile } from './server/overture-pmtiles.mjs';

const overtureCache = new Map(); // "z/x/y" -> Buffer (gzipped) | null

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_ROOT = path.join(__dirname, 'dist');
const NODE_MODULES = path.join(__dirname, 'node_modules');
const VENDOR_MAP = {
  '/vendor/three/': path.join(NODE_MODULES, 'three'),
  '/vendor/n8ao/': path.join(NODE_MODULES, 'n8ao'),
  '/vendor/postprocessing/': path.join(NODE_MODULES, 'postprocessing'),
  '/vendor/three-mesh-bvh/': path.join(NODE_MODULES, 'three-mesh-bvh')
};
export const DEFAULT_PORT = 8801;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm'
};

function resolvePath(rawUrl) {
  const clean = decodeURIComponent((rawUrl || '/').split('?')[0]);
  if (clean === '/favicon.ico') return '__EMPTY__';
  for (const [prefix, rootDir] of Object.entries(VENDOR_MAP)) {
    if (clean.startsWith(prefix)) {
      const rel = clean.slice(prefix.length);
      const full = path.resolve(rootDir, rel);
      return full.startsWith(rootDir) ? full : null;
    }
  }
  const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
  const full = path.resolve(DIST_ROOT, rel);
  return full.startsWith(DIST_ROOT) ? full : null;
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    const ovMatch = cleanUrl.match(/^\/api\/overture-buildings\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
    if (ovMatch) {
      const z = Number(ovMatch[1]);
      const x = Number(ovMatch[2]);
      const y = Number(ovMatch[3]);
      const key = `${z}/${x}/${y}`;
      try {
        let gz = overtureCache.get(key);
        if (gz === undefined) {
          const raw = await fetchOvertureBuildingTile(z, x, y);
          gz = raw ? zlib.gzipSync(raw) : null;
          if (overtureCache.size > 32) overtureCache.delete(overtureCache.keys().next().value);
          overtureCache.set(key, gz);
        }
        if (!gz) {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/vnd.mapbox-vector-tile',
          'Content-Encoding': 'gzip',
          'Cache-Control': 'public, max-age=86400'
        });
        res.end(gz);
      } catch {
        res.writeHead(204);
        res.end();
      }
      return;
    }

    const filePath = resolvePath(req.url);
    if (filePath === '__EMPTY__') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (!filePath) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.writeHead(200);
      res.end(data);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const server = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Great Wide Naija M0 server listening at http://127.0.0.1:${port}`);
  });
}
