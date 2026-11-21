// Procedural painterly canvas textures for Nigerian architecture, roofs & roads.
//
// Zero external image fetches, deterministic, cached once, and designed to multiply
// cleanly with vertex colors inside MeshToonMaterial (stays within ≤ 28 materials budget).

import * as THREE from 'three';

let _facadeTex = null;
let _glassTowerTex = null;
let _roofTex = null;
let _roadTex = null;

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

        // Outer recess shadow
        ctx.fillStyle = 'rgba(38, 34, 30, 0.34)';
        ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 6);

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

        // Sunlit stone window sill
        ctx.fillStyle = '#e7dfd2';
        ctx.fillRect(wx - 6, wy + wh, ww + 12, 8);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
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
  tex.anisotropy = 4;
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

      // Diagonal sunlit sky sheen on glass pane
      ctx.fillStyle = 'rgba(255, 250, 236, 0.16)';
      ctx.beginPath();
      ctx.moveTo(sx + 5, sy + 16);
      ctx.lineTo(sx + cw * 0.65, sy + 16);
      ctx.lineTo(sx + 5, sy + sh * 0.65);
      ctx.closePath();
      ctx.fill();

      // Brushed silver vertical mullion
      ctx.fillStyle = '#aebcc7';
      ctx.fillRect(sx, sy, 4, sh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _glassTowerTex = tex;
  return tex;
}

/** Authentic Nigerian road texture (512x512) applied across the entire map:
 *  - Rich red-ochre Nigerian laterite earth verges
 *  - Concrete storm-water U-drainage channels & slab walkways
 *  - Signature alternating yellow-and-black painted Nigerian concrete kerbs
 *  - Weathered dark charcoal asphalt with dual wheel-track wear & tar seams
 *  - Continuous golden-yellow highway shoulder lines & crisp white dashed lanes */
export function getRoadTexture() {
  if (_roadTex) return _roadTex;
  const W = 256, H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Weathered dark charcoal Nigerian asphalt (multiplies cleanly with vertex color)
  ctx.fillStyle = '#8b8a87';
  ctx.fillRect(0, 0, W, H);

  // Subtle dual wheel-track polish & aggregate texture
  ctx.fillStyle = 'rgba(20, 22, 24, 0.16)';
  ctx.fillRect(71, 0, 22, H);
  ctx.fillRect(W - 93, 0, 22, H);
  ctx.fillStyle = 'rgba(24, 24, 24, 0.22)';
  ctx.fillRect(33, 64, W - 66, 2);
  ctx.fillRect(33, 192, W - 66, 2);
  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % W;
    const y = (i * 97) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(16,16,16,0.13)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Signature Nigerian red-ochre LATERITE earth shoulders on outermost edges
  ctx.fillStyle = '#b96942';
  ctx.fillRect(0, 0, 11, H);
  ctx.fillRect(W - 11, 0, 11, H);
  for (let i = 0; i < 120; i++) {
    const y = (i * 19) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92,42,20,0.28)' : 'rgba(220,140,86,0.25)';
    ctx.fillRect((i * 5) % 10, y, 3, 3);
    ctx.fillRect(W - 10 + ((i * 7) % 9), y, 3, 3);
  }

  // Concrete storm-water U-drainage gutter & walkway slab
  ctx.fillStyle = '#5a5c5c';
  ctx.fillRect(11, 0, 4, H);
  ctx.fillRect(W - 15, 0, 4, H);
  ctx.fillStyle = '#dfd8ca';
  ctx.fillRect(15, 0, 9, H);
  ctx.fillRect(W - 24, 0, 9, H);
  ctx.fillStyle = 'rgba(40,42,44,0.32)';
  for (let y = 0; y < H; y += 32) {
    ctx.fillRect(15, y, 9, 1);
    ctx.fillRect(W - 24, y, 9, 1);
  }

  // Iconic alternating YELLOW-AND-BLACK painted Nigerian concrete kerbs!
  const kerbSeg = 21.333;
  for (let i = 0; i < 12; i++) {
    const y = Math.round(i * kerbSeg);
    const h = Math.ceil(kerbSeg);
    ctx.fillStyle = i % 2 === 0 ? '#f4c018' : '#1c1f22';
    ctx.fillRect(24, y, 9, h);
    ctx.fillRect(W - 33, y, 9, h);
  }

  // Continuous golden-yellow highway shoulder lines
  ctx.fillStyle = '#f2be22';
  ctx.fillRect(37, 0, 4, H);
  ctx.fillRect(W - 41, 0, 4, H);

  // Crisp white dashed multi-lane dividers down the center
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(W * 0.5 - 3, 11, 6, 89);
  ctx.fillRect(W * 0.5 - 3, 139, 6, 89);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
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
