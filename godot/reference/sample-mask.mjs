import fs from 'node:fs';
import zlib from 'node:zlib';

const buf = fs.readFileSync('C:/Users/HomePC/playground/dist/assets/models/player-mask.png');
let width = 0;
let height = 0;
let colorType = 6;
const idat = [];
let offset = 8;
while (offset < buf.length) {
  const len = buf.readUInt32BE(offset);
  const type = buf.toString('ascii', offset + 4, offset + 8);
  const data = buf.subarray(offset + 8, offset + 8 + len);
  if (type === 'IHDR') {
    width = data.readUInt32BE(0);
    height = data.readUInt32BE(4);
    colorType = data[9];
  } else if (type === 'IDAT') idat.push(data);
  else if (type === 'IEND') break;
  offset += 12 + len;
}
const bpp = colorType === 6 ? 4 : 3;
const raw = zlib.inflateSync(Buffer.concat(idat));
const stride = width * bpp;
const recon = new Uint8Array(height * stride);
const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};
let inPos = 0;
for (let y = 0; y < height; y++) {
  const filter = raw[inPos++];
  const row = y * stride;
  const prev = (y - 1) * stride;
  for (let x = 0; x < stride; x++) {
    const left = x >= bpp ? recon[row + x - bpp] : 0;
    const up = y > 0 ? recon[prev + x] : 0;
    const ul = y > 0 && x >= bpp ? recon[prev + x - bpp] : 0;
    const v = raw[inPos++];
    let out = v;
    if (filter === 1) out = (v + left) & 255;
    else if (filter === 2) out = (v + up) & 255;
    else if (filter === 3) out = (v + Math.floor((left + up) / 2)) & 255;
    else if (filter === 4) out = (v + paeth(left, up, ul)) & 255;
    recon[row + x] = out;
  }
}
console.log('mask', width, height, 'type', colorType);
const buckets = { skin: 0, top: 0, trousers: 0, hair: 0, other: 0 };
for (let y = 0; y < height; y += 4) {
  for (let x = 0; x < width; x += 4) {
    const i = (y * width + x) * bpp;
    const r = recon[i];
    const g = recon[i + 1];
    const b = recon[i + 2];
    if (r > 40 && r > g && r > b) buckets.skin++;
    else if (g > 40 && g >= r && g >= b) buckets.top++;
    else if (b > 40 && b >= r && b >= g) buckets.trousers++;
    else if (r < 30 && g < 30 && b < 30) buckets.hair++;
    else buckets.other++;
  }
}
console.log(buckets);
let maxR = 0, maxG = 0, maxB = 0;
let gCount = 0, bCount = 0;
for (let i = 0; i < recon.length; i += bpp) {
  maxR = Math.max(maxR, recon[i]);
  maxG = Math.max(maxG, recon[i + 1]);
  maxB = Math.max(maxB, recon[i + 2]);
  if (recon[i + 1] > 8) gCount++;
  if (recon[i + 2] > 8) bCount++;
}
console.log({ maxR, maxG, maxB, gCount, bCount });
