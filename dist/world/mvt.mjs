// Zero-dependency pure-ESM Mapbox Vector Tile (MVT v2 .pbf) decoder.
//
// Decodes OpenFreeMap / OpenMapTiles protobuf tiles directly in the browser or Node
// with no bundler or external library, returning parsed layers with properties and
// tile-space geometry rings/lines in [0..extent].

function readVarint(buf, state) {
  let result = 0;
  let shift = 0;
  while (state.pos < state.end) {
    const b = buf[state.pos++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return result >>> 0;
    shift += 7;
    if (shift >= 35) break;
  }
  return result >>> 0;
}

function readVarint64AsNumber(buf, state) {
  let lo = 0, hi = 0, shift = 0;
  while (state.pos < state.end) {
    const b = buf[state.pos++];
    if (shift < 28) lo |= (b & 0x7f) << shift;
    else if (shift === 28) { lo |= (b & 0x0f) << 28; hi |= (b & 0x70) >> 4; }
    else hi |= (b & 0x7f) << (shift - 32);
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return hi * 4294967296 + (lo >>> 0);
}

function zigzag(n) {
  return (n >>> 1) ^ -(n & 1);
}

function skipField(buf, state, wireType) {
  if (wireType === 0) {
    while (state.pos < state.end && (buf[state.pos++] & 0x80) !== 0) {}
  } else if (wireType === 1) {
    state.pos += 8;
  } else if (wireType === 2) {
    const len = readVarint(buf, state);
    state.pos += len;
  } else if (wireType === 5) {
    state.pos += 4;
  } else {
    state.pos = state.end;
  }
}

const textDecoder = new TextDecoder('utf-8');

function readValue(buf, start, end) {
  const s = { pos: start, end };
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  while (s.pos < s.end) {
    const tag = readVarint(buf, s);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      const len = readVarint(buf, s);
      const str = textDecoder.decode(buf.subarray(s.pos, s.pos + len));
      s.pos += len;
      return str;
    }
    if (field === 2 && wire === 5) {
      const val = dv.getFloat32(s.pos, true);
      s.pos += 4;
      return val;
    }
    if (field === 3 && wire === 1) {
      const val = dv.getFloat64(s.pos, true);
      s.pos += 8;
      return val;
    }
    if ((field === 4 || field === 5) && wire === 0) {
      return readVarint64AsNumber(buf, s);
    }
    if (field === 6 && wire === 0) {
      return zigzag(readVarint(buf, s));
    }
    if (field === 7 && wire === 0) {
      return readVarint(buf, s) !== 0;
    }
    skipField(buf, s, wire);
  }
  return null;
}

function decodeGeometry(buf, start, end) {
  const s = { pos: start, end };
  const paths = [];
  let current = null;
  let cx = 0;
  let cy = 0;

  while (s.pos < s.end) {
    const cmdInt = readVarint(buf, s);
    const cmd = cmdInt & 7;
    const count = cmdInt >>> 3;
    if (cmd === 1) { // MoveTo
      for (let i = 0; i < count; i++) {
        cx += zigzag(readVarint(buf, s));
        cy += zigzag(readVarint(buf, s));
        current = [cx, cy];
        paths.push(current);
      }
    } else if (cmd === 2) { // LineTo
      if (!current) {
        current = [];
        paths.push(current);
      }
      for (let i = 0; i < count; i++) {
        cx += zigzag(readVarint(buf, s));
        cy += zigzag(readVarint(buf, s));
        current.push(cx, cy);
      }
    } else if (cmd === 7) { // ClosePath
      // Ring closed implicitly; polygons store flat [x0,y0, x1,y1, ...]
    }
  }
  return paths;
}

function decodeFeature(buf, start, end, keys, values) {
  const s = { pos: start, end };
  let type = 0; // 1=Point, 2=LineString, 3=Polygon
  let geomStart = 0;
  let geomEnd = 0;
  const props = {};

  while (s.pos < s.end) {
    const tag = readVarint(buf, s);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 2 && wire === 2) {
      const len = readVarint(buf, s);
      const tEnd = s.pos + len;
      while (s.pos < tEnd) {
        const kIdx = readVarint(buf, s);
        const vIdx = readVarint(buf, s);
        if (kIdx < keys.length && vIdx < values.length) {
          props[keys[kIdx]] = values[vIdx];
        }
      }
    } else if (field === 3 && wire === 0) {
      type = readVarint(buf, s);
    } else if (field === 4 && wire === 2) {
      const len = readVarint(buf, s);
      geomStart = s.pos;
      geomEnd = s.pos + len;
      s.pos = geomEnd;
    } else {
      skipField(buf, s, wire);
    }
  }

  const paths = geomEnd > geomStart ? decodeGeometry(buf, geomStart, geomEnd) : [];
  return { type, props, paths };
}

function decodeLayer(buf, start, end, wantedLayers) {
  const s = { pos: start, end };
  let name = '';
  let extent = 4096;
  const keys = [];
  const values = [];
  const featureSpans = [];

  while (s.pos < s.end) {
    const tag = readVarint(buf, s);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      const len = readVarint(buf, s);
      name = textDecoder.decode(buf.subarray(s.pos, s.pos + len));
      s.pos += len;
      if (wantedLayers && !wantedLayers.has(name)) return null;
    } else if (field === 2 && wire === 2) {
      const len = readVarint(buf, s);
      featureSpans.push([s.pos, s.pos + len]);
      s.pos += len;
    } else if (field === 3 && wire === 2) {
      const len = readVarint(buf, s);
      keys.push(textDecoder.decode(buf.subarray(s.pos, s.pos + len)));
      s.pos += len;
    } else if (field === 4 && wire === 2) {
      const len = readVarint(buf, s);
      values.push(readValue(buf, s.pos, s.pos + len));
      s.pos += len;
    } else if (field === 5 && wire === 0) {
      extent = readVarint(buf, s);
    } else {
      skipField(buf, s, wire);
    }
  }

  if (wantedLayers && !wantedLayers.has(name)) return null;
  const features = new Array(featureSpans.length);
  for (let i = 0; i < featureSpans.length; i++) {
    features[i] = decodeFeature(buf, featureSpans[i][0], featureSpans[i][1], keys, values);
  }
  return { name, extent, features };
}

/** Decodes an MVT protobuf Uint8Array into `{ [layerName]: { name, extent, features } }`. */
export function decodeMvt(uint8, wantedLayerNames = null) {
  const wanted = wantedLayerNames ? new Set(wantedLayerNames) : null;
  const s = { pos: 0, end: uint8.length };
  const layers = {};

  while (s.pos < s.end) {
    const tag = readVarint(uint8, s);
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 3 && wire === 2) {
      const len = readVarint(uint8, s);
      const layer = decodeLayer(uint8, s.pos, s.pos + len, wanted);
      s.pos += len;
      if (layer) layers[layer.name] = layer;
    } else {
      skipField(uint8, s, wire);
    }
  }
  return layers;
}
