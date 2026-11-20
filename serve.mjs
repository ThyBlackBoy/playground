// Static dev server for Great Wide Naija (port 8801).
// Serves dist/ as the web root and exposes node_modules/three/ under /vendor/three/
// so import maps resolve without committing node_modules or running a bundler.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_ROOT = path.join(__dirname, 'dist');
const THREE_ROOT = path.join(__dirname, 'node_modules', 'three');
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
  if (clean.startsWith('/vendor/three/')) {
    const rel = clean.slice('/vendor/three/'.length);
    const full = path.resolve(THREE_ROOT, rel);
    return full.startsWith(THREE_ROOT) ? full : null;
  }
  const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
  const full = path.resolve(DIST_ROOT, rel);
  return full.startsWith(DIST_ROOT) ? full : null;
}

export function createAppServer() {
  return http.createServer((req, res) => {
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
