// Pure-Node PMTiles v3 Range-Request Reader for Official Overture Maps Global Buildings
// (Google Open Buildings + Microsoft Global Building Footprints + OpenStreetMap combined!).
//
// Zero external dependencies (uses Node built-in fetch + node:zlib).
// Caches the PMTiles v3 header, root directory, and leaf directories in memory so every
// tile lookup across Lagos and all 36 Nigerian states takes 1 single HTTP Range request!

import zlib from 'node:zlib';

const STAC_CATALOG_URL = 'https://stac.overturemaps.org/catalog.json';
const FALLBACK_RELEASE = '2026-11-18.0';
const PMTILES_TEMPLATE = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/{RELEASE}/buildings.pmtiles';

let archiveUrlPromise = null;
let headerPromise = null;
const dirCache = new Map(); // "offset:length" -> Array<{ tileId, offset, length, runLength }>

function decompress(buf, compression) {
  if (compression === 1) return buf; // None
  if (compression === 2) return zlib.gunzipSync(buf); // Gzip
  if (compression === 3) return zlib.brotliDecompressSync(buf); // Brotli
  return buf;
}

function readVarint(buf, state) {
  let val = 0n;
  let shift = 0n;
  while (state.pos < buf.length) {
    const b = buf[state.pos++];
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return val;
    shift += 7n;
  }
  return val;
}

/** Converts (z, x, y) into PMTiles v3 Hilbert curve TileID (BigInt). */
export function zxyToTileId(z, x, y) {
  const zb = BigInt(z);
  const baseId = ((1n << (zb * 2n)) - 1n) / 3n;
  let rx = 0n;
  let ry = 0n;
  let d = 0n;
  let tx = BigInt(x);
  let ty = BigInt(y);
  for (let s = 1n << (zb - 1n); s > 0n; s >>= 1n) {
    rx = (tx & s) > 0n ? 1n : 0n;
    ry = (ty & s) > 0n ? 1n : 0n;
    d += s * s * ((3n * rx) ^ ry);
    if (ry === 0n) {
      if (rx === 1n) {
        tx = s - 1n - tx;
        ty = s - 1n - ty;
      }
      const tmp = tx;
      tx = ty;
      ty = tmp;
    }
  }
  return baseId + d;
}

function parseDirectory(buf) {
  const state = { pos: 0 };
  const n = Number(readVarint(buf, state));
  const entries = new Array(n);
  let lastId = 0n;
  for (let i = 0; i < n; i++) {
    lastId += readVarint(buf, state);
    entries[i] = { tileId: lastId, runLength: 0, length: 0, offset: 0n };
  }
  for (let i = 0; i < n; i++) entries[i].runLength = Number(readVarint(buf, state));
  for (let i = 0; i < n; i++) entries[i].length = Number(readVarint(buf, state));
  for (let i = 0; i < n; i++) {
    const raw = readVarint(buf, state);
    if (i > 0 && raw === 0n) {
      entries[i].offset = entries[i - 1].offset + BigInt(entries[i - 1].length);
    } else {
      entries[i].offset = raw - 1n;
    }
  }
  return entries;
}

function findEntry(entries, tileId) {
  let lo = 0;
  let hi = entries.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const e = entries[mid];
    if (tileId < e.tileId) {
      hi = mid - 1;
    } else if (e.runLength > 0 && tileId < e.tileId + BigInt(e.runLength)) {
      return e;
    } else if (e.runLength === 0) {
      // Leaf directory entry covers from e.tileId up to next entry's tileId
      const next = entries[mid + 1];
      if (!next || tileId < next.tileId) return e;
      lo = mid + 1;
    } else {
      lo = mid + 1;
    }
  }
  return null;
}

async function fetchRange(url, offset, length) {
  const start = BigInt(offset);
  const end = start + BigInt(length) - 1n;
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` } });
  if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function resolveArchiveUrl() {
  if (!archiveUrlPromise) {
    archiveUrlPromise = (async () => {
      try {
        const res = await fetch(STAC_CATALOG_URL);
        if (res.ok) {
          const cat = await res.json();
          if (cat && typeof cat.latest === 'string') {
            return PMTILES_TEMPLATE.replace('{RELEASE}', cat.latest);
          }
        }
      } catch {}
      return PMTILES_TEMPLATE.replace('{RELEASE}', FALLBACK_RELEASE);
    })();
  }
  return archiveUrlPromise;
}

async function getHeaderAndRoot() {
  if (!headerPromise) {
    headerPromise = (async () => {
      const url = await resolveArchiveUrl();
      // Fetch initial 16 KB (header = 127 bytes + root directory usually fits inside 16 KB!)
      const chunk = await fetchRange(url, 0n, 16384);
      if (chunk.subarray(0, 7).toString('ascii') !== 'PMTiles' || chunk[7] !== 3) {
        throw new Error('Invalid PMTiles v3 archive');
      }
      const rootDirOffset = chunk.readBigUInt64LE(8);
      const rootDirLen = Number(chunk.readBigUInt64LE(16));
      const leafDirsOffset = chunk.readBigUInt64LE(40);
      const tileDataOffset = chunk.readBigUInt64LE(56);
      const internalComp = chunk[97];
      const tileComp = chunk[98];
      const minZoom = chunk[100];
      const maxZoom = chunk[101];

      let rootBuf;
      if (Number(rootDirOffset) + rootDirLen <= chunk.length) {
        rootBuf = chunk.subarray(Number(rootDirOffset), Number(rootDirOffset) + rootDirLen);
      } else {
        rootBuf = await fetchRange(url, rootDirOffset, rootDirLen);
      }
      const rootEntries = parseDirectory(decompress(rootBuf, internalComp));
      return { url, leafDirsOffset, tileDataOffset, internalComp, tileComp, minZoom, maxZoom, rootEntries };
    })().catch((err) => {
      headerPromise = null;
      throw err;
    });
  }
  return headerPromise;
}

async function getLeafDirectory(meta, offset, length) {
  const key = `${offset}:${length}`;
  const cached = dirCache.get(key);
  if (cached) return cached;
  if (dirCache.size > 128) dirCache.delete(dirCache.keys().next().value);
  const raw = await fetchRange(meta.url, meta.leafDirsOffset + offset, length);
  const parsed = parseDirectory(decompress(raw, meta.internalComp));
  dirCache.set(key, parsed);
  return parsed;
}

/**
 * Fetches an uncompressed MVT (.pbf) buffer for tile (z, x, y) from Overture Maps global buildings.
 * Returns null if the tile has no buildings.
 */
export async function fetchOvertureBuildingTile(z, x, y) {
  const meta = await getHeaderAndRoot();
  if (z < meta.minZoom || z > meta.maxZoom) return null;
  const tileId = zxyToTileId(z, x, y);

  let entries = meta.rootEntries;
  for (let depth = 0; depth < 4; depth++) {
    const entry = findEntry(entries, tileId);
    if (!entry) return null;
    if (entry.runLength > 0) {
      const rawTile = await fetchRange(meta.url, meta.tileDataOffset + entry.offset, entry.length);
      return decompress(rawTile, meta.tileComp);
    }
    entries = await getLeafDirectory(meta, entry.offset, entry.length);
  }
  return null;
}
