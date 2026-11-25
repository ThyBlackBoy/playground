// Procedural painterly canvas textures for Nigerian architecture, roofs & roads.
//
// Zero external image fetches, deterministic, cached once, and designed to multiply
// cleanly with vertex colors inside MeshToonMaterial (stays within ≤ 28 materials budget).

import * as THREE from 'three';

let _facadeTex = null;
let _facadeBumpTex = null;
let _facadeRoughTex = null;
let _facadeAOTex = null;
let _glassTowerTex = null;
let _roofTex = null;
let _roofBumpTex = null;
let _roofRoughTex = null;
let _roadTex = null;
let _roadRoughTex = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Painterly sunlit Nigerian architectural facade (4 stories tall, 4 bays wide):
 *   - Subtle warm stucco plaster brush grain (near-white so vertex colors tint cleanly)
 *   - Crisp horizontal floor-slab cornice bands & vertical pilasters
 *   - Recessed dark-framed windows with warm golden interior bounce + sky reflection
 *   - Ground-floor shopfront band with recessed display glass & warm awning stripe
 */
export function getBuildingFacadeTexture() {
  if (_facadeTex) return _facadeTex;
  const W = 512, H = 512;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Warm off-white plaster base (multiplies cleanly with WALL_PALETTE vertex colors)
  ctx.fillStyle = '#f3eee5';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal painterly stucco strokes
  for (let i = 0; i < 180; i++) {
    const y = ((i * 73) % H);
    const x = ((i * 137) % W);
    const len = 40 + (i % 7) * 22;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(210, 198, 178, 0.22)' : 'rgba(255, 252, 245, 0.25)';
    ctx.fillRect(x, y, len, 3);
  }

  const stories = 4;
  const cols = 4;
  const storyH = H / stories;
  const colW = W / cols;

  for (let row = 0; row < stories; row++) {
    const sy = row * storyH;

    // Horizontal floor slab cornice ledge + soft underside shadow
    ctx.fillStyle = '#ded6c8';
    ctx.fillRect(0, sy, W, 8);
    ctx.fillStyle = 'rgba(70, 58, 45, 0.16)';
    ctx.fillRect(0, sy + 8, W, 6);

    const isGroundFloor = row === stories - 1;

    for (let col = 0; col < cols; col++) {
      const sx = col * colW;

      // Vertical pilaster rib between bays
      ctx.fillStyle = 'rgba(255, 250, 240, 0.38)';
      ctx.fillRect(sx, sy + 8, 6, storyH - 8);
      ctx.fillStyle = 'rgba(80, 68, 52, 0.10)';
      ctx.fillRect(sx + 6, sy + 8, 4, storyH - 8);

      if (isGroundFloor) {
        // Ground-floor Nigerian storefront / arcade opening
        const wx = sx + 14;
        const wy = sy + 24;
        const ww = colW - 28;
        const wh = storyH - 28;

        // Warm recessed shop interior
        const shopGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        shopGrad.addColorStop(0, '#3a424a');
        shopGrad.addColorStop(0.45, '#594b3b');
        shopGrad.addColorStop(1, '#c9934c');
        ctx.fillStyle = shopGrad;
        ctx.fillRect(wx, wy, ww, wh);

        // Mullion frame
        ctx.strokeStyle = '#332e2a';
        ctx.lineWidth = 4;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww * 0.5, wy);
        ctx.lineTo(wx + ww * 0.5, wy + wh);
        ctx.stroke();

        // Striped awning canopy over storefront
        ctx.fillStyle = col % 2 === 0 ? '#c95c34' : '#2f7a6a';
        ctx.fillRect(wx - 4, wy - 12, ww + 8, 14);
        ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
        for (let s = 0; s < ww + 8; s += 14) {
          ctx.fillRect(wx - 4 + s, wy - 12, 6, 14);
        }
      } else {
        // Upper story recessed window
        const wx = sx + 24;
        const wy = sy + 26;
        const ww = colW - 48;
        const wh = storyH - 46;

        // Crisp architectural white/cream outer molded window frame (matching clean modern Nigerian residences)
        ctx.fillStyle = '#f8f5ef';
        ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
        // Inner recess shadow
        ctx.fillStyle = 'rgba(22, 24, 28, 0.42)';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

        // Glass gradient (sky blue upper reflection → warm sunlit interior lower)
        const lit = ((row * 3 + col * 5) % 4) === 0;
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        if (lit) {
          grad.addColorStop(0, '#7ea0b8');
          grad.addColorStop(0.45, '#d6ad6e');
          grad.addColorStop(1, '#f4d38b');
        } else {
          grad.addColorStop(0, '#4d6f8a');
          grad.addColorStop(0.55, '#34495a');
          grad.addColorStop(1, '#26333d');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);

        // Diagonal painterly glass highlight
        ctx.fillStyle = 'rgba(255, 250, 238, 0.20)';
        ctx.beginPath();
        ctx.moveTo(wx + 4, wy + 4);
        ctx.lineTo(wx + ww * 0.55, wy + 4);
        ctx.lineTo(wx + 4, wy + wh * 0.55);
        ctx.closePath();
        ctx.fill();

        // Crisp dark window mullions
        ctx.strokeStyle = '#2d2b2a';
        ctx.lineWidth = 4;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wx + ww * 0.5, wy);
        ctx.lineTo(wx + ww * 0.5, wy + wh);
        ctx.moveTo(wx, wy + wh * 0.52);
        ctx.lineTo(wx + ww, wy + wh * 0.52);
        ctx.stroke();

        // Sunlit stone window sill + underside ambient occlusion shadow
        ctx.fillStyle = '#e7dfd2';
        ctx.fillRect(wx - 6, wy + wh, ww + 12, 8);
        ctx.fillStyle = 'rgba(32, 26, 22, 0.24)';
        ctx.fillRect(wx - 4, wy + wh + 8, ww + 8, 5);

        // Authentic Nigerian balcony railing on alternating bays + split-AC outdoor unit
        if ((row + col) % 2 === 1) {
          const by = wy + wh - 16;
          ctx.fillStyle = 'rgba(28, 32, 36, 0.72)';
          ctx.fillRect(wx - 6, by, ww + 12, 3);
          for (let rx = wx - 4; rx <= wx + ww + 4; rx += 9) {
            ctx.fillRect(rx, by, 2, 17);
          }
        } else {
          // Wall-mounted split-AC condenser unit with dark fan grille
          const acx = wx + ww + 4;
          const acy = wy + wh - 14;
          ctx.fillStyle = '#e3e6e8';
          ctx.fillRect(acx, acy, 16, 12);
          ctx.fillStyle = '#3a424a';
          ctx.beginPath();
          ctx.arc(acx + 6, acy + 6, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _facadeTex = tex;
  return tex;
}

/** Corrugated Nigerian roofing sheet texture (zinc/rust ribs). */
export function getRoofTexture() {
  if (_roofTex) return _roofTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e8e4dc';
  ctx.fillRect(0, 0, W, H);

  for (let x = 0; x < W; x += 8) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x, 0, 3, H);
    ctx.fillStyle = 'rgba(40, 32, 26, 0.22)';
    ctx.fillRect(x + 4, 0, 3, H);
  }
  for (let y = 0; y < H; y += 64) {
    ctx.fillStyle = 'rgba(40, 32, 26, 0.16)';
    ctx.fillRect(0, y, W, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _roofTex = tex;
  return tex;
}

/** Sleek blue-teal Lagos glass curtain-wall facade for VI, Ikoyi, Marina CBD & Abuja high-rises. */
export function getGlassTowerTexture() {
  if (_glassTowerTex) return _glassTowerTex;
  const W = 512, H = 512;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Deep reflective blue-slate glass base
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#4f7b9b');
  bg.addColorStop(0.45, '#30536d');
  bg.addColorStop(1, '#233b4e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const stories = 6;
  const cols = 6;
  const sh = H / stories;
  const cw = W / cols;

  for (let r = 0; r < stories; r++) {
    const sy = r * sh;
    // Aluminum floor spandrel band
    ctx.fillStyle = '#c9d4dc';
    ctx.fillRect(0, sy, W, 10);
    ctx.fillStyle = 'rgba(20, 34, 46, 0.45)';
    ctx.fillRect(0, sy + 10, W, 5);

    for (let c = 0; c < cols; c++) {
      const sx = c * cw;
      const lit = ((r * 7 + c * 3) % 5) === 0;
      const g = ctx.createLinearGradient(sx, sy + 12, sx, sy + sh);
      if (lit) {
        g.addColorStop(0, '#8db4cf');
        g.addColorStop(0.5, '#e6c37a');
        g.addColorStop(1, '#f8df9c');
      } else {
        g.addColorStop(0, '#6a9ec0');
        g.addColorStop(0.5, '#3b6482');
        g.addColorStop(1, '#244156');
      }
      ctx.fillStyle = g;
      ctx.fillRect(sx + 4, sy + 15, cw - 8, sh - 18);

      // Diagonal sunlit sky sheen + interior office ceiling-light strip
      ctx.fillStyle = 'rgba(255, 250, 236, 0.22)';
      ctx.beginPath();
      ctx.moveTo(sx + 5, sy + 16);
      ctx.lineTo(sx + cw * 0.72, sy + 16);
      ctx.lineTo(sx + 5, sy + sh * 0.68);
      ctx.closePath();
      ctx.fill();
      if (lit || (r + c) % 3 === 0) {
        ctx.fillStyle = 'rgba(255, 244, 210, 0.42)';
        ctx.fillRect(sx + 10, sy + 20, cw - 20, 4);
      }
      // Subtle cloud-band horizon reflection across upper glass
      ctx.fillStyle = 'rgba(218, 236, 248, 0.16)';
      ctx.fillRect(sx + 4, sy + 26, cw - 8, 9);

      // Brushed silver vertical mullion + shadow rib
      ctx.fillStyle = '#c4d0da';
      ctx.fillRect(sx, sy, 4, sh);
      ctx.fillStyle = 'rgba(18, 28, 38, 0.35)';
      ctx.fillRect(sx + 4, sy, 2, sh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _glassTowerTex = tex;
  return tex;
}

/** Clean realistic ash-grey paved road texture (256x256) applied map-wide:
 *  - Clean ash-grey asphalt with subtle wheel-track polish & fine aggregate
 *  - Clean light-grey concrete kerbs/sidewalks (zero brown laterite shoulders!)
 *  - Crisp white solid shoulder lines & crisp white dashed center lane dividers */
export function getRoadTexture() {
  if (_roadTex) return _roadTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Realistic clean ash-grey asphalt surface
  ctx.fillStyle = '#6e7278';
  ctx.fillRect(0, 0, W, H);

  // Subtle dual wheel-track wear & fine asphalt aggregate grain
  ctx.fillStyle = 'rgba(32, 35, 40, 0.16)';
  ctx.fillRect(68, 0, 24, H);
  ctx.fillRect(W - 92, 0, 24, H);
  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % W;
    const y = (i * 97) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,22,26,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Clean light-grey concrete sidewalk & kerb edges (no brown dirt!)
  ctx.fillStyle = '#cfd3d8';
  ctx.fillRect(0, 0, 14, H);
  ctx.fillRect(W - 14, 0, 14, H);
  ctx.fillStyle = '#a9aeb5';
  ctx.fillRect(14, 0, 4, H);
  ctx.fillRect(W - 18, 0, 4, H);
  // Subtle sidewalk expansion joints
  ctx.fillStyle = 'rgba(60, 65, 72, 0.25)';
  for (let y = 0; y < H; y += 32) {
    ctx.fillRect(0, y, 14, 1);
    ctx.fillRect(W - 14, y, 14, 1);
  }

  // Crisp continuous white road shoulder edge lines
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(23, 0, 4, H);
  ctx.fillRect(W - 27, 0, 4, H);

  // Crisp white dashed center lane dividers
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W * 0.5 - 3, 12, 6, 86);
  ctx.fillRect(W * 0.5 - 3, 140, 6, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _roadTex = tex;
  return tex;
}

/**
 * Scales BoxGeometry UVs to real-world building meters so windows never stretch!
 *   - Side faces (+X/-X and +Z/-Z) map to 1 bay per 3.4 m width and 1 story per 3.4 m height.
 *   - Top/bottom faces map to roof/plaster scale.
 */
export function applyBuildingBoxUVs(boxGeo, w, h, d) {
  const uv = boxGeo.attributes.uv;
  if (!uv) return boxGeo;
  const storiesV = Math.max(0.25, h / 13.6); // 4 stories per full texture tile (13.6 m)
  const baysX = Math.max(0.25, w / 13.6);
  const baysZ = Math.max(0.25, d / 13.6);
  // BoxGeometry face order: 0:+X (d×h), 1:-X (d×h), 2:+Y (w×d), 3:-Y (w×d), 4:+Z (w×h), 5:-Z (w×h)
  const scales = [
    [baysZ, storiesV],
    [baysZ, storiesV],
    [0.2, 0.2],
    [0.2, 0.2],
    [baysX, storiesV],
    [baysX, storiesV]
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = scales[face];
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      const idx = base + v;
      const u0 = uv.getX(idx);
      const v0 = uv.getY(idx);
      // Anchor bottom of texture (v=0 = ground-floor storefront) to bottom of building!
      uv.setXY(idx, u0 * su, v0 * sv);
    }
  }
  uv.needsUpdate = true;
  return boxGeo;
}

/** Procedural grayscale height/bump map for recessed windows, sills & pilasters (0 extra draw calls). */
export function getBuildingBumpTexture() {
  if (_facadeBumpTex) return _facadeBumpTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(0, 0, W, H);
  const sh = H / 4, cw = W / 4;
  for (let r = 0; r < 4; r++) {
    const sy = r * sh;
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, sy, W, 5); // Raised cornice ledge
    for (let c = 0; c < 4; c++) {
      const sx = c * cw;
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(sx, sy + 5, 4, sh - 5); // Raised pilaster
      ctx.fillStyle = '#282828';
      ctx.fillRect(sx + 12, sy + 13, cw - 24, sh - 23); // Deep recessed window
      ctx.fillStyle = '#f4f4f4';
      ctx.fillRect(sx + 9, sy + sh - 10, cw - 18, 4); // Raised sill
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _facadeBumpTex = tex;
  return tex;
}

/** Procedural corrugated ridge bump map for Nigerian zinc & tile roofs. */
export function getRoofBumpTexture() {
  if (_roofBumpTex) return _roofBumpTex;
  const W = 128, H = 128;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 4) {
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x, 0, 2, H);
    ctx.fillStyle = '#303030';
    ctx.fillRect(x + 2, 0, 2, H);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _roofBumpTex = tex;
  return tex;
}

/** Scales road segment BoxGeometry UVs so dashed lane lines repeat every 12 m along length. */
export function applyRoadBoxUVs(boxGeo, len) {
  const uv = boxGeo.attributes.uv;
  if (!uv) return boxGeo;
  const repZ = Math.max(0.5, len / 12.0);
  // Top face (+Y) is face index 2 (verts 8..11)
  for (let v = 8; v < 12; v++) {
    uv.setXY(v, uv.getX(v), uv.getY(v) * repZ);
  }
  uv.needsUpdate = true;
  return boxGeo;
}

/**
 * Procedural PBR roughness maps - deterministic, matches facade/roof/road.
 * Uses the same deterministic hash so worldgen stays seed-reproducible.
 */
function hashN(n) {
  let h = n * 374761393 + 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function getBuildingRoughnessTexture() {
  if (_facadeRoughTex) return _facadeRoughTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = hashN(x * 31 + y * 101) * 0.35;
      const base = 0.82 - n;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  _facadeRoughTex = tex;
  return tex;
}

export function getBuildingAOTex() {
  if (_facadeAOTex) return _facadeAOTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const stories = 4;
  const storyH = H / stories;
  for (let s = 0; s < stories; s++) {
    const y = s * storyH;
    ctx.fillStyle = 'rgba(80,68,52,0.28)';
    ctx.fillRect(0, y + 8, W, 10);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  _facadeAOTex = tex;
  return tex;
}

export function getRoofRoughnessTexture() {
  if (_roofRoughTex) return _roofRoughTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const band = (Math.floor(y / 16) % 2) * 0.12;
      const n = hashN(x * 17 + y * 59) * 0.18;
      const base = 0.55 - band - n;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  _roofRoughTex = tex;
  return tex;
}

export function getRoadRoughnessTexture() {
  if (_roadRoughTex) return _roadRoughTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = hashN(x * 43 + y * 7) * 0.22;
      const base = 0.88 - n;
      const idx = (y * W + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(base * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  _roadRoughTex = tex;
  return tex;
}
