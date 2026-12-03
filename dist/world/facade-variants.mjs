// 9 Authored Nigerian Architectural Facade Variants (Realism Pass §3):
//   - 3 Residential Low-Rise variants (row 0, indices 0..2)
//   - 3 Commercial Mid-Rise variants  (row 1, indices 3..5)
//   - 3 Glass Tower variants          (3x1 glass atlas, indices 0..2)
// Packed into 1536x1024 (wall) and 1536x512 (glass) atlases and selected per building via hash3
// so adjacent buildings differ with 0 extra materials and 0 extra draw calls.

import * as THREE from 'three';
import { hash3 } from './terrain.mjs';

let _wallAtlasTex = null;
let _glassAtlasTex = null;
const _singleCache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawResidentialPanel(ctx, ox, oy, W, H, variant) {
  // Base plaster grain (near-white/warm cream so regional wallPal vertex colors tint naturally)
  const bases = ['#f4efe6', '#efe8dc', '#f6f4f0'];
  ctx.fillStyle = bases[variant];
  ctx.fillRect(ox, oy, W, H);

  for (let i = 0; i < 160; i++) {
    const x = ox + ((i * 131 + variant * 37) % (W - 36));
    const y = oy + ((i * 79 + variant * 53) % H);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(198,186,168,0.20)' : 'rgba(255,252,246,0.24)';
    ctx.fillRect(x, y, 28 + (i % 5) * 10, 3);
  }

  const stories = variant === 1 ? 3 : 4;
  const cols = variant === 2 ? 3 : 4;
  const sh = H / stories;
  const cw = W / cols;

  for (let r = 0; r < stories; r++) {
    const sy = oy + r * sh;
    // Floor slab band / horizontal plaster groove
    ctx.fillStyle = variant === 2 ? '#d8dce2' : '#ddd4c5';
    ctx.fillRect(ox, sy, W, variant === 1 ? 10 : 7);
    ctx.fillStyle = 'rgba(52,42,34,0.18)';
    ctx.fillRect(ox, sy + 7, W, 5);

    for (let c = 0; c < cols; c++) {
      const sx = ox + c * cw;
      if (variant === 2) {
        // Variant 2: Contemporary Lekki recessed vertical bay + wide dark-tinted slider + concrete sun fin
        ctx.fillStyle = 'rgba(60,66,74,0.10)';
        ctx.fillRect(sx + 10, sy + 12, cw - 20, sh - 16);
        ctx.fillStyle = '#e8eaee';
        ctx.fillRect(sx + 6, sy + 10, 6, sh - 14);
      }

      const padX = variant === 2 ? 20 : variant === 1 ? 26 : 24;
      const wx = sx + padX;
      const wy = sy + 24;
      const ww = cw - padX * 2;
      const wh = sh - 44;

      // Outer molded window trim
      ctx.fillStyle = variant === 1 ? '#e6dec8' : '#faf7f2';
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);

      const lit = ((r * 5 + c * 3 + variant * 2) % 5) === 0 || ((r * 7 + c * 2 + variant * 3) % 7) === 0;
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lit) {
        g.addColorStop(0, '#789ab2');
        g.addColorStop(0.5, '#d9b06c');
        g.addColorStop(1, '#f3d38c');
      } else {
        g.addColorStop(0, variant === 2 ? '#3d586e' : '#4d6f8a');
        g.addColorStop(1, '#22303a');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Louvres (variant 0), burglar-bar casement (variant 1), or sleek dual slider (variant 2)
      ctx.strokeStyle = '#2a2826';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(wx, wy, ww, wh);
      if (variant === 0) {
        ctx.fillStyle = 'rgba(235,230,220,0.22)';
        for (let ly = wy + 6; ly < wy + wh - 4; ly += 8) ctx.fillRect(wx + 2, ly, ww - 4, 2);
      } else if (variant === 1) {
        ctx.lineWidth = 2;
        for (let bx = wx + ww * 0.25; bx < wx + ww - 3; bx += ww * 0.25) {
          ctx.beginPath(); ctx.moveTo(bx, wy); ctx.lineTo(bx, wy + wh); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(wx, wy + wh * 0.5); ctx.lineTo(wx + ww, wy + wh * 0.5); ctx.stroke();
      } else {
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(wx + ww * 0.5, wy); ctx.lineTo(wx + ww * 0.5, wy + wh); ctx.stroke();
      }

      // Sill + shadow
      ctx.fillStyle = '#e2dad0';
      ctx.fillRect(wx - 6, wy + wh, ww + 12, 7);
      ctx.fillStyle = 'rgba(26,22,18,0.24)';
      ctx.fillRect(wx - 4, wy + wh + 7, ww + 8, 4);

      // Wrought-iron balcony or split-AC condenser
      if ((r + c + variant) % 2 === 0 && r < stories - 1) {
        const by = wy + wh - 15;
        ctx.fillStyle = 'rgba(26,30,34,0.76)';
        ctx.fillRect(wx - 6, by, ww + 12, 3);
        for (let rx = wx - 4; rx <= wx + ww + 4; rx += 8) ctx.fillRect(rx, by, 2, 16);
      } else if ((r + c) % 3 === 0) {
        const acx = Math.min(ox + W - 20, wx + ww + 4);
        const acy = wy + wh - 14;
        ctx.fillStyle = '#dfe3e6';
        ctx.fillRect(acx, acy, 15, 11);
        ctx.fillStyle = '#343b42';
        ctx.beginPath(); ctx.arc(acx + 6, acy + 5.5, 3.8, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawCommercialPanel(ctx, ox, oy, W, H, variant) {
  const bases = ['#ece8e0', '#e5e2dc', '#f1eadf'];
  ctx.fillStyle = bases[variant];
  ctx.fillRect(ox, oy, W, H);

  const stories = 4;
  const cols = variant === 0 ? 3 : 4;
  const sh = H / stories;
  const cw = W / cols;

  for (let r = 0; r < stories; r++) {
    const sy = oy + r * sh;
    const isGround = r === stories - 1;

    // Bold spandrel / cornice beam
    ctx.fillStyle = variant === 1 ? '#cbc6bc' : '#d6cfc3';
    ctx.fillRect(ox, sy, W, 11);
    ctx.fillStyle = 'rgba(38,34,30,0.26)';
    ctx.fillRect(ox, sy + 11, W, 6);

    for (let c = 0; c < cols; c++) {
      const sx = ox + c * cw;
      // Vertical concrete pilaster / egg-crate fin
      ctx.fillStyle = variant === 1 ? '#cfc9be' : '#dfd8cc';
      ctx.fillRect(sx, sy, variant === 1 ? 12 : 8, sh);
      ctx.fillStyle = 'rgba(30,26,22,0.22)';
      ctx.fillRect(sx + (variant === 1 ? 12 : 8), sy + 11, 5, sh - 11);

      if (isGround) {
        const wx = sx + 14;
        const wy = sy + 24;
        const ww = cw - 24;
        const wh = sh - 28;
        // Commercial ground-floor shopfront / roller shutter / arcade
        const sg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        sg.addColorStop(0, '#2e3740');
        sg.addColorStop(0.55, '#4b433a');
        sg.addColorStop(1, '#c69249');
        ctx.fillStyle = sg;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = '#24272b';
        ctx.lineWidth = 4;
        ctx.strokeRect(wx, wy, ww, wh);

        // Nigerian commercial fascia signboard or striped awning
        const signColors = [
          ['#0e7c47', '#ca8a04'],
          ['#1e3a8a', '#991b1b'],
          ['#b45309', '#0f766e']
        ][variant];
        ctx.fillStyle = signColors[c % 2];
        ctx.fillRect(wx - 2, wy - 13, ww + 4, 13);
        ctx.fillStyle = 'rgba(255,246,218,0.52)';
        ctx.fillRect(wx + 8, wy - 9, ww - 16, 4);
      } else if (variant === 0) {
        // Commercial Variant 0: Wide horizontal ribbon office glazing
        const wx = sx + 12;
        const wy = sy + 22;
        const ww = cw - 20;
        const wh = sh - 38;
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#5a829e');
        g.addColorStop(1, '#253949');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = '#2b3238';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, ww, wh);
        for (let m = 1; m < 3; m++) {
          ctx.beginPath(); ctx.moveTo(wx + (ww * m) / 3, wy); ctx.lineTo(wx + (ww * m) / 3, wy + wh); ctx.stroke();
        }
      } else if (variant === 1) {
        // Commercial Variant 1: Deep tropical concrete brise-soleil egg-crate + bronze glass
        const wx = sx + 18;
        const wy = sy + 20;
        const ww = cw - 28;
        const wh = sh - 30;
        ctx.fillStyle = 'rgba(24,22,20,0.48)';
        ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#78664e');
        g.addColorStop(1, '#332b22');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#d4cec2';
        ctx.fillRect(wx - 4, wy + wh * 0.48, ww + 8, 5);
      } else {
        // Commercial Variant 2: Market Arcade & Chambers (paired tall windows + parapet)
        for (let sub = 0; sub < 2; sub++) {
          const sw = (cw - 32) * 0.5;
          const wx = sx + 12 + sub * (sw + 8);
          const wy = sy + 22;
          const wh = sh - 38;
          ctx.fillStyle = ((r + c + sub) % 4 === 0) ? '#cfa463' : '#3d586e';
          ctx.fillRect(wx, wy, sw, wh);
          ctx.strokeStyle = '#2d2926';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(wx, wy, sw, wh);
        }
      }
    }
  }
}

function drawGlassTowerPanel(ctx, ox, oy, W, H, variant) {
  const palettes = [
    { top: '#4f7b9b', mid: '#2f536d', bot: '#1e3547', spandrel: '#c9d4dc', litA: '#e8c57c', mullion: '#c4d0da' },
    { top: '#3c7a72', mid: '#24524d', bot: '#163532', spandrel: '#b8c7c2', litA: '#f0d48a', mullion: '#b6c9c4' },
    { top: '#4a5d78', mid: '#2c3a4f', bot: '#192332', spandrel: '#aeb8c6', litA: '#f5dca0', mullion: '#d0d7e2' }
  ][variant];

  const bg = ctx.createLinearGradient(ox, oy, ox + W, oy + H);
  bg.addColorStop(0, palettes.top);
  bg.addColorStop(0.5, palettes.mid);
  bg.addColorStop(1, palettes.bot);
  ctx.fillStyle = bg;
  ctx.fillRect(ox, oy, W, H);

  const stories = 6;
  const cols = variant === 2 ? 4 : 6;
  const sh = H / stories;
  const cw = W / cols;

  for (let r = 0; r < stories; r++) {
    const sy = oy + r * sh;
    const spH = variant === 1 && r === 3 ? 16 : 10;
    ctx.fillStyle = palettes.spandrel;
    ctx.fillRect(ox, sy, W, spH);
    ctx.fillStyle = 'rgba(14,24,34,0.48)';
    ctx.fillRect(ox, sy + spH, W, 5);

    for (let c = 0; c < cols; c++) {
      const sx = ox + c * cw;
      const lit = ((r * 7 + c * 5 + variant * 3) % 5) === 0;
      const g = ctx.createLinearGradient(sx, sy + spH + 2, sx, sy + sh);
      if (lit) {
        g.addColorStop(0, palettes.top);
        g.addColorStop(0.55, palettes.litA);
        g.addColorStop(1, '#fae5ad');
      } else {
        g.addColorStop(0, palettes.top);
        g.addColorStop(0.55, palettes.mid);
        g.addColorStop(1, palettes.bot);
      }
      ctx.fillStyle = g;
      ctx.fillRect(sx + 4, sy + spH + 4, cw - 8, sh - spH - 7);

      // Diagonal sky reflection highlight
      ctx.fillStyle = 'rgba(255,250,238,0.20)';
      ctx.beginPath();
      ctx.moveTo(sx + 5, sy + spH + 5);
      ctx.lineTo(sx + cw * 0.72, sy + spH + 5);
      ctx.lineTo(sx + 5, sy + sh * 0.70);
      ctx.closePath();
      ctx.fill();

      if (variant === 1) {
        // Horizontal architectural sun-louvre fin across eco-tower glass
        ctx.fillStyle = 'rgba(210,226,222,0.34)';
        ctx.fillRect(sx + 4, sy + sh * 0.52, cw - 8, 3);
      }

      ctx.fillStyle = palettes.mullion;
      ctx.fillRect(sx, sy, variant === 2 ? 6 : 4, sh);
    }
  }
}

/** Returns the 1536x1024 3x2 Building Facade Atlas (Row 0 = 3 Residential Low-Rise, Row 1 = 3 Commercial Mid-Rise). */
export function getBuildingFacadeAtlasTexture() {
  if (_wallAtlasTex) return _wallAtlasTex;
  const PW = 512, PH = 512;
  const canvas = makeCanvas(PW * 3, PH * 2);
  const ctx = canvas.getContext('2d');
  // Canvas Y=0 is top; WebGL flipY=true maps bottom row (oy=PH) to v=[0, 0.5] (indices 0..2 = residential)
  // and top row (oy=0) to v=[0.5, 1.0] (indices 3..5 = commercial)!
  for (let v = 0; v < 3; v++) {
    drawResidentialPanel(ctx, v * PW, PH, PW, PH, v);
    drawCommercialPanel(ctx, v * PW, 0, PW, PH, v);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.userData.facadeGrid = [3, 2];
  tex.userData.facadeMaxIdx = 5;
  tex.needsUpdate = true;
  _wallAtlasTex = tex;
  return tex;
}

/** Returns the 1536x512 3x1 Glass Tower Facade Atlas (3 distinct glass curtain-wall variants). */
export function getGlassTowerAtlasTexture() {
  if (_glassAtlasTex) return _glassAtlasTex;
  const PW = 512, PH = 512;
  const canvas = makeCanvas(PW * 3, PH);
  const ctx = canvas.getContext('2d');
  for (let v = 0; v < 3; v++) {
    drawGlassTowerPanel(ctx, v * PW, 0, PW, PH, v);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.userData.facadeGrid = [3, 1];
  tex.userData.facadeMaxIdx = 2;
  tex.needsUpdate = true;
  _glassAtlasTex = tex;
  return tex;
}

/** Standalone single-panel texture accessor for any of the 9 variants ('residential'|'commercial'|'glass', 0..2). */
export function getFacadeVariantTexture(buildingClass = 'residential', variantIdx = 0) {
  const v = ((variantIdx % 3) + 3) % 3;
  const key = `${buildingClass}:${v}`;
  if (_singleCache.has(key)) return _singleCache.get(key);
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  if (buildingClass === 'glass') drawGlassTowerPanel(ctx, 0, 0, 512, 512, v);
  else if (buildingClass === 'commercial') drawCommercialPanel(ctx, 0, 0, 512, 512, v);
  else drawResidentialPanel(ctx, 0, 0, 512, 512, v);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _singleCache.set(key, tex);
  return tex;
}

/** Deterministically selects a facade variant index using tile + building hash3 so neighbours never repeat (§3). */
export function pickBuildingFacadeVariant(tx, ty, bIdx, height, glassThreshold = 20) {
  const h = hash3(tx * 31 + 17, ty * 59 + 11, bIdx + 1);
  const variant = h % 3; // 0, 1, or 2
  if (height >= glassThreshold) return variant; // 0..2 in glass 3x1 atlas
  const isCommercial = height >= 10.8;
  return (isCommercial ? 3 : 0) + variant; // 0..2 residential, 3..5 commercial in wall 3x2 atlas
}

/** Encodes facade variant index into UV.y (+ variantIndex * 16.0) with zero extra vertex attributes! */
export function encodeFacadeVariantUV(geo, variantIndex = 0) {
  if (!variantIndex || !geo?.attributes?.uv) return geo;
  const uv = geo.attributes.uv;
  const offset = variantIndex * 16.0;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) + offset);
  }
  uv.needsUpdate = true;
  return geo;
}
