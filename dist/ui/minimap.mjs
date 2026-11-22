// Live Corner GPS Minimap (Charlie-style real-world Carto/OSM tile minimap).
//
// Renders a crisp, rounded-square top-left HUD minimap showing real-world streets, coastlines,
// lagoons, and islands (Carto Voyager / OSM raster tiles) centered pixel-for-pixel on the
// player's live GPS coordinate, with a live rotating blue directional arrow and North (N) badge.
// Matches the 3D satellite + OpenFreeMap world 1-to-1!

import { latLngToTileFrac, localToLatLng } from '../world/geo.mjs';

const TILE_SIZE = 256;
const MAP_PX = 148;
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI_STREET_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

export function createLiveMinimap({ onOpenFullMap } = {}) {
  if (typeof document === 'undefined') {
    return { update() {}, setCanonicalHidden() {}, dispose() {} };
  }

  const root = document.createElement('div');
  root.id = 'gwLiveMinimap';
  root.title = 'Live GPS Minimap — Click to open World Globe (M)';
  root.style.cssText = [
    'position:fixed;left:14px;top:52px;width:154px;height:154px;z-index:25;',
    'border-radius:14px;overflow:hidden;border:2.5px solid rgba(255,255,255,0.92);',
    'box-shadow:0 8px 24px rgba(10,18,28,0.45);background:#cfe4f2;cursor:pointer;',
    'pointer-events:auto;user-select:none;display:block;'
  ].join('');

  const canvas = document.createElement('canvas');
  canvas.width = MAP_PX;
  canvas.height = MAP_PX;
  canvas.style.cssText = 'width:100%;height:100%;display:block;';
  root.appendChild(canvas);

  // North (N) compass badge in top-right of minimap (just like Charlie's demo)
  const northBadge = document.createElement('div');
  northBadge.textContent = 'N';
  northBadge.style.cssText = [
    'position:absolute;top:6px;right:6px;width:20px;height:20px;border-radius:50%;',
    'background:rgba(16,24,34,0.82);color:#fff;font:700 10px/20px system-ui,sans-serif;',
    'text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;'
  ].join('');
  root.appendChild(northBadge);

  // Live location caption bar at bottom of minimap
  const labelEl = document.createElement('div');
  labelEl.style.cssText = [
    'position:absolute;left:0;right:0;bottom:0;padding:3px 6px;',
    'background:linear-gradient(transparent,rgba(10,18,28,0.78));color:#fff;',
    'font:600 10px/1.2 system-ui,sans-serif;text-align:center;white-space:nowrap;',
    'overflow:hidden;text-overflow:ellipsis;pointer-events:none;'
  ].join('');
  root.appendChild(labelEl);

  root.addEventListener('click', (e) => {
    e.stopPropagation();
    onOpenFullMap?.();
  });
  document.body.appendChild(root);

  const ctx = canvas.getContext('2d');
  const tileCache = new Map(); // "z/x/y" -> HTMLImageElement | 'loading' | 'error'
  const _gps = { lat: 9.1306, lng: 7.2336 };

  let visible = true;
  let canonicalHidden = false;
  let lastDrawWallMs = 0;
  let rafScheduled = false;
  let lastLabel = '';
  const _pending = { lat: 9.1306, lng: 7.2336, zoom: 16, heading: 0, label: '' };

  function getTileImage(z, tx, ty) {
    const key = `${z}/${tx}/${ty}`;
    const cached = tileCache.get(key);
    if (cached) return cached instanceof HTMLImageElement ? cached : null;
    if (tileCache.size > 96) {
      const firstKey = tileCache.keys().next().value;
      tileCache.delete(firstKey);
    }
    tileCache.set(key, 'loading');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let triedFallback = false;
    img.onload = () => {
      tileCache.set(key, img);
    };
    img.onerror = () => {
      if (!triedFallback) {
        triedFallback = true;
        img.src = ESRI_STREET_URL
          .replace('{z}', String(z))
          .replace('{x}', String(tx))
          .replace('{y}', String(ty));
        return;
      }
      tileCache.set(key, 'error');
    };
    img.src = OSM_URL
      .replace('{z}', String(z))
      .replace('{x}', String(tx))
      .replace('{y}', String(ty));
    return null;
  }

  function drawMap(lat, lng, zoom, headingRad, placeLabel) {
    const { fx, fy } = latLngToTileFrac(lat, lng, zoom);
    const centerTx = Math.floor(fx);
    const centerTy = Math.floor(fy);
    const fracX = (fx - centerTx) * TILE_SIZE;
    const fracY = (fy - centerTy) * TILE_SIZE;
    const half = MAP_PX * 0.5;

    ctx.fillStyle = '#c8dfee';
    ctx.fillRect(0, 0, MAP_PX, MAP_PX);

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const img = getTileImage(zoom, centerTx + dx, centerTy + dy);
        if (!img) continue;
        const px = Math.round(half + dx * TILE_SIZE - fracX);
        const py = Math.round(half + dy * TILE_SIZE - fracY);
        ctx.drawImage(img, px, py, TILE_SIZE, TILE_SIZE);
      }
    }

    // Crisp blue directional arrow matching player heading (+Z is South, -Z is North, +X is East)
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(headingRad);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#1a73e8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    if (placeLabel !== lastLabel) {
      labelEl.textContent = placeLabel;
      lastLabel = placeLabel;
    }
  }

  function flushRafDraw() {
    rafScheduled = false;
    if (!visible || canonicalHidden) return;
    lastDrawWallMs = performance.now();
    drawMap(_pending.lat, _pending.lng, _pending.zoom, _pending.heading, _pending.label);
  }

  function update(dt, { terrain, focusPos, headingYaw, isAerial, agl }) {
    const shouldShow = !canonicalHidden;
    if (shouldShow !== visible) {
      visible = shouldShow;
      root.style.display = visible ? 'block' : 'none';
    }
    if (!visible || rafScheduled) return;
    if (performance.now() - lastDrawWallMs < 140) return;

    if (terrain && terrain.realMode && terrain.origin) {
      localToLatLng(focusPos.x, focusPos.z, terrain.origin, _gps);
    } else {
      localToLatLng(focusPos.x - 520, focusPos.z + 340, { lat: 9.1306, lng: 7.2336 }, _gps);
    }
    _pending.lat = _gps.lat;
    _pending.lng = _gps.lng;
    _pending.zoom = isAerial && agl > 160 ? 13 : isAerial ? 14 : 16;
    _pending.heading = Math.PI - (headingYaw || 0);
    _pending.label = (terrain && terrain.realMode && terrain.origin?.name) || 'Zuma Rock · Suleja';
    rafScheduled = true;
    requestAnimationFrame(flushRafDraw);
  }

  function setCanonicalHidden(hidden) {
    canonicalHidden = Boolean(hidden);
    if (canonicalHidden) {
      visible = false;
      root.style.display = 'none';
    }
  }

  return {
    update,
    setCanonicalHidden,
    dispose() {
      root.remove();
      tileCache.clear();
    }
  };
}
