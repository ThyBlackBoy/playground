// Background Web Worker for Great Wide Naija Live Map Streaming.
//
// Offloads ALL vector tile HTTP fetches and MVT protobuf decoding (both OpenFreeMap
// and 15,000-building Overture Maps tiles) onto separate CPU cores + maintains a
// 48-tile LRU decoded cache so revisiting areas is instant (0 ms network, 0 ms decode).

import { decodeMvt } from './mvt.mjs';

const MAX_CACHE = 96;
const decodedCache = new Map(); // cacheKey -> layers

self.onmessage = async (ev) => {
  const { id, url, layerNames, cacheKey } = ev.data || {};
  if (!id || !url) return;

  if (cacheKey && decodedCache.has(cacheKey)) {
    const cached = decodedCache.get(cacheKey);
    // Refresh LRU order
    decodedCache.delete(cacheKey);
    decodedCache.set(cacheKey, cached);
    self.postMessage({ id, ok: true, layers: cached, fromCache: true });
    return;
  }

  try {
    const res = await fetch(url);
    if (res.status === 204) {
      self.postMessage({ id, ok: true, layers: null });
      return;
    }
    if (!res.ok) {
      self.postMessage({ id, ok: false, error: `HTTP ${res.status}` });
      return;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    const layers = decodeMvt(buf, layerNames);
    if (cacheKey) {
      decodedCache.set(cacheKey, layers);
      if (decodedCache.size > MAX_CACHE) {
        decodedCache.delete(decodedCache.keys().next().value);
      }
    }
    self.postMessage({ id, ok: true, layers, fromCache: false });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
