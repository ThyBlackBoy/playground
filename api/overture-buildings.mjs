// Vercel Serverless Function: Overture Maps PMTiles Range-Request Building Tile Proxy.
// Serves /api/overture-buildings/{z}/{x}/{y}.pbf identically to local serve.mjs!

import zlib from 'node:zlib';
import { fetchOvertureBuildingTile } from '../server/overture-pmtiles.mjs';

export default async function handler(req, res) {
  const z = Number(req.query?.z);
  const x = Number(req.query?.x);
  const y = Number(req.query?.y);
  if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) {
    res.status(400).send('Invalid tile coordinates');
    return;
  }
  try {
    const raw = await fetchOvertureBuildingTile(z, x, y);
    if (!raw) {
      res.status(204).end();
      return;
    }
    const gz = zlib.gzipSync(raw);
    res.setHeader('Content-Type', 'application/x-protobuf');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(gz);
  } catch (err) {
    res.status(502).send(String(err?.message || 'Overture upstream error'));
  }
}
