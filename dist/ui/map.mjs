// Great Wide Naija — Open World Map & Sky-Drop Picker (inspired by Great Big World's
// map-to-sky-drop interface, built 100% natively on Canvas 2D with zero extra dependencies).
//
// Renders a live topographic heightfield map sampled from terrain.mjs, lets the player
// pan/zoom/click any spot or landmark pin, scrub time of day & Harmattan weather, set a
// navigation waypoint, or trigger a 340 m Sky-Drop right over the selected coordinates.

import { ZUMA_ANCHOR, ZUMA_VILLAGE, ZUMA_SHOULDER, ZUMA_TRAIL_POINTS } from '../world/terrain.mjs';
import { STREET_ANCHOR } from '../world/cell-builder.mjs';

const MAP_MIN_X = -1000;
const MAP_MAX_X = 2000;
const MAP_MIN_Z = -1500;
const MAP_MAX_Z = 1800;
const TEX_W = 300;
const TEX_H = 330;

export function createWorldMap({
  overlayElement,
  canvasElement,
  terrain,
  spawnHill,
  time,
  onSkyDrop,
  onNavigate,
  onTimeChange,
  onHarmattanToggle
}) {
  const places = [
    { id: 'zuma-rock', name: 'Zuma Rock Summit', region: 'Suleja, Niger', x: ZUMA_ANCHOR.x, z: ZUMA_ANCHOR.z, dropAlt: 420 },
    { id: 'zuma-village', name: 'Suleja Village', region: 'Foot of Zuma Rock', x: ZUMA_VILLAGE.x, z: ZUMA_VILLAGE.z, dropAlt: 340 },
    { id: 'zuma-shoulder', name: 'Zuma Shoulder Overlook', region: 'Climbable Ridge (+62m)', x: ZUMA_SHOULDER.x, z: ZUMA_SHOULDER.z, dropAlt: 320 },
    { id: 'ikeja-street', name: 'Ikeja · Unity Road', region: 'Lagos Street Market', x: STREET_ANCHOR.x, z: STREET_ANCHOR.z, dropAlt: 320 },
    { id: 'golden-hill', name: 'Golden Hour Summit', region: 'Savanna Overlook', x: spawnHill.x, z: spawnHill.z, dropAlt: 340 },
    { id: 'abuja-skyline', name: 'Abuja National Mosque', region: 'FCT Skyline', x: ZUMA_ANCHOR.x + 880, z: ZUMA_ANCHOR.z + 1850, dropAlt: 380 }
  ];

  // Pre-bake deterministic topographic map image once offscreen from terrain.height(x, z)
  const topoCanvas = document.createElement('canvas');
  topoCanvas.width = TEX_W;
  topoCanvas.height = TEX_H;
  const topoCtx = topoCanvas.getContext('2d');
  const img = topoCtx.createImageData(TEX_W, TEX_H);

  const baseY = terrain.villageBaseY || 0;
  for (let py = 0; py < TEX_H; py++) {
    const wz = MAP_MIN_Z + (py / (TEX_H - 1)) * (MAP_MAX_Z - MAP_MIN_Z);
    for (let px = 0; px < TEX_W; px++) {
      const wx = MAP_MIN_X + (px / (TEX_W - 1)) * (MAP_MAX_X - MAP_MIN_X);
      const h = terrain.height(wx, wz);
      const rel = h - baseY;

      let r = 68, g = 128, b = 74;
      if (rel > 45) {
        // Zuma granite monolith contour
        const t = Math.min(1, (rel - 45) / 180);
        r = Math.round(115 + t * 55);
        g = Math.round(104 + t * 44);
        b = Math.round(92 + t * 38);
      } else if (rel > 12) {
        const t = Math.min(1, (rel - 12) / 33);
        r = Math.round(92 + t * 55);
        g = Math.round(148 - t * 14);
        b = Math.round(74 + t * 10);
      } else if (rel < -10) {
        r = 46; g = 98; b = 66;
      }

      // Subtle topographic contour lines every 18 m of elevation
      const contour = Math.abs(((h % 18) + 18) % 18);
      if (contour < 1.1) {
        r = Math.max(20, r - 20);
        g = Math.max(20, g - 20);
        b = Math.max(20, b - 18);
      }

      const idx = (py * TEX_W + px) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  topoCtx.putImageData(img, 0, 0);

  const ctx = canvasElement.getContext('2d');
  const titleEl = overlayElement.querySelector('#mapPlaceTitle');
  const metaEl = overlayElement.querySelector('#mapPlaceMeta');
  const placesBar = overlayElement.querySelector('#mapPlacesBar');
  const weatherBtn = overlayElement.querySelector('#mapWeatherBtn');

  let open = false;
  let camX = ZUMA_VILLAGE.x;
  let camZ = ZUMA_VILLAGE.z - 120;
  let zoom = 0.42; // pixels per meter
  let selected = { name: places[0].name, region: places[0].region, x: places[0].x, z: places[0].z, dropAlt: places[0].dropAlt };
  let waypoint = null;
  let playerPos = { x: ZUMA_VILLAGE.x, z: ZUMA_VILLAGE.z, yaw: 0 };

  let dragging = false;
  let dragMoved = false;
  let lastClientX = 0;
  let lastClientY = 0;

  function worldToScreen(wx, wz) {
    const w = canvasElement.width;
    const h = canvasElement.height;
    return [w * 0.5 + (wx - camX) * zoom, h * 0.5 + (wz - camZ) * zoom];
  }

  function screenToWorld(sx, sy) {
    const w = canvasElement.width;
    const h = canvasElement.height;
    return [camX + (sx - w * 0.5) / zoom, camZ + (sy - h * 0.5) / zoom];
  }

  function updateCardText() {
    if (!titleEl || !metaEl) return;
    const elev = Math.round(terrain.height(selected.x, selected.z));
    const dist = Math.round(Math.hypot(selected.x - playerPos.x, selected.z - playerPos.z));
    const hh = Math.floor(time.state.hour);
    const mm = Math.floor((time.state.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    titleEl.textContent = selected.name;
    metaEl.textContent = `${selected.region} · (${Math.round(selected.x)}, ${Math.round(selected.z)}) · Elev ${elev} m · ${dist} m away · ${clock} · ${time.state.harmattan ? 'Harmattan Haze' : 'Clear Golden Sky'}`;
    if (weatherBtn) {
      weatherBtn.textContent = time.state.harmattan ? 'Weather: Harmattan' : 'Weather: Clear';
    }
  }

  function selectPlace(p, center = true) {
    selected = {
      name: p.name,
      region: p.region || 'Open Savanna',
      x: p.x,
      z: p.z,
      dropAlt: p.dropAlt || 340
    };
    if (center) {
      camX = p.x;
      camZ = p.z;
    }
    updateCardText();
    draw();
  }

  // Build quick-jump Places pills in the top warm bar
  if (placesBar) {
    placesBar.innerHTML = '';
    for (const p of places) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-chip';
      btn.textContent = p.name;
      btn.dataset.placeId = p.id;
      btn.addEventListener('click', () => selectPlace(p, true));
      placesBar.appendChild(btn);
    }
  }

  function draw() {
    if (!open) return;
    const rect = canvasElement.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth || 960));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight || 540));
    if (canvasElement.width !== w || canvasElement.height !== h) {
      canvasElement.width = w;
      canvasElement.height = h;
    }

    // Warm cartographic ocean/sky backdrop (echoing Charlie's clean bright open map)
    ctx.fillStyle = '#4c94cf';
    ctx.fillRect(0, 0, w, h);

    // Draw pre-baked topographic map scaled to current pan & zoom
    const [x0, y0] = worldToScreen(MAP_MIN_X, MAP_MIN_Z);
    const [x1, y1] = worldToScreen(MAP_MAX_X, MAP_MAX_Z);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(topoCanvas, x0, y0, x1 - x0, y1 - y0);

    // Subtle coordinate grid overlay
    ctx.strokeStyle = 'rgba(255, 246, 223, 0.12)';
    ctx.lineWidth = 1;
    for (let gx = -800; gx <= 1800; gx += 256) {
      const [sx] = worldToScreen(gx, 0);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
    }
    for (let gz = -1280; gz <= 1600; gz += 256) {
      const [, sy] = worldToScreen(0, gz);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
    }

    // Draw Zuma climbable laterite trail line
    ctx.strokeStyle = '#d96a2b';
    ctx.lineWidth = Math.max(2, 4 * zoom);
    ctx.beginPath();
    ZUMA_TRAIL_POINTS.forEach(([tx, tz], i) => {
      const [sx, sy] = worldToScreen(tx, tz);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // Draw active navigation dashed route line
    if (waypoint) {
      const [px, py] = worldToScreen(playerPos.x, playerPos.z);
      const [wx, wy] = worldToScreen(waypoint.x, waypoint.z);
      ctx.save();
      ctx.strokeStyle = '#f2b705';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.restore();
    }

    // Draw Landmark Pins + crisp labels
    ctx.font = 'bold 12px ui-sans-serif, system-ui, sans-serif';
    for (const p of places) {
      const [sx, sy] = worldToScreen(p.x, p.z);
      const isSel = Math.hypot(p.x - selected.x, p.z - selected.z) < 12;
      ctx.beginPath();
      ctx.arc(sx, sy, isSel ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#f2b705' : '#fff6df';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#1c1f22';
      ctx.stroke();

      ctx.fillStyle = 'rgba(20, 24, 27, 0.82)';
      const tw = ctx.measureText(p.name).width + 12;
      ctx.fillRect(sx - tw * 0.5, sy - 26, tw, 18);
      ctx.fillStyle = isSel ? '#f2b705' : '#f6e7c8';
      ctx.textAlign = 'center';
      ctx.fillText(p.name, sx, sy - 13);
    }

    // Draw Selected Drop Reticle (golden concentric circle)
    const [selX, selY] = worldToScreen(selected.x, selected.z);
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(selX, selY, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(selX, selY, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#f2b705'; ctx.fill();

    // Draw Live Player Arrow
    const [plX, plY] = worldToScreen(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(plX, plY);
    ctx.rotate(-playerPos.yaw + Math.PI);
    ctx.fillStyle = '#2e8eff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function onPointerDown(e) {
    dragging = true;
    dragMoved = false;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
  }
  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastClientX;
    const dy = e.clientY - lastClientY;
    if (Math.hypot(dx, dy) > 3) dragMoved = true;
    camX -= dx / zoom;
    camZ -= dy / zoom;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    draw();
  }
  function onPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved) {
      const rect = canvasElement.getBoundingClientRect();
      const [wx, wz] = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      // Snap to nearest landmark pin if clicked within 36 m, else drop pin anywhere!
      let nearest = null;
      for (const p of places) {
        if (Math.hypot(p.x - wx, p.z - wz) < 36 / Math.max(0.4, zoom)) {
          nearest = p;
          break;
        }
      }
      if (nearest) {
        selectPlace(nearest, false);
      } else {
        selectPlace({
          name: 'Custom Drop Zone',
          region: 'Open Nigerian Countryside',
          x: wx,
          z: wz,
          dropAlt: 340
        }, false);
      }
    }
  }
  function onWheel(e) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    zoom = Math.max(0.18, Math.min(2.4, zoom * factor));
    draw();
  }

  canvasElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvasElement.addEventListener('wheel', onWheel, { passive: false });

  // Wire bottom card action pills (Drop here, Navigate here, Back to you, Earlier/Now/Later, Weather)
  overlayElement.querySelector('#mapDropBtn')?.addEventListener('click', () => {
    setOpen(false);
    onSkyDrop?.({ ...selected });
  });
  overlayElement.querySelector('#mapNavBtn')?.addEventListener('click', () => {
    waypoint = { ...selected };
    onNavigate?.(waypoint);
    setOpen(false);
  });
  overlayElement.querySelector('#mapCenterBtn')?.addEventListener('click', () => {
    camX = playerPos.x;
    camZ = playerPos.z;
    draw();
  });
  overlayElement.querySelector('#mapEarlierBtn')?.addEventListener('click', () => {
    onTimeChange?.(-1.5);
    updateCardText();
  });
  overlayElement.querySelector('#mapLaterBtn')?.addEventListener('click', () => {
    onTimeChange?.(1.5);
    updateCardText();
  });
  overlayElement.querySelector('#mapGoldenBtn')?.addEventListener('click', () => {
    onTimeChange?.('golden');
    updateCardText();
  });
  weatherBtn?.addEventListener('click', () => {
    onHarmattanToggle?.();
    updateCardText();
  });
  overlayElement.querySelector('#mapCloseBtn')?.addEventListener('click', () => setOpen(false));

  function setOpen(isOpen) {
    open = Boolean(isOpen);
    overlayElement.hidden = !open;
    if (open) {
      updateCardText();
      draw();
    }
  }

  function toggle() {
    setOpen(!open);
    return open;
  }

  function update(dt, pos, yaw) {
    playerPos.x = pos.x;
    playerPos.z = pos.z;
    playerPos.yaw = yaw || 0;
    if (waypoint && Math.hypot(pos.x - waypoint.x, pos.z - waypoint.z) < 12) {
      waypoint = null;
    }
  }

  return {
    places,
    isOpen: () => open,
    getSelected: () => ({ ...selected }),
    getWaypoint: () => waypoint,
    selectPlaceById(id) {
      const p = places.find((item) => item.id === id) || places[0];
      selectPlace(p, true);
      return p;
    },
    setOpen,
    toggle,
    update,
    dispose() {
      canvasElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvasElement.removeEventListener('wheel', onWheel);
    }
  };
}
