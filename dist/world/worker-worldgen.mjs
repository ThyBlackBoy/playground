// Web Worker for asynchronous cell geometry generation (GAME-DESIGN §4.2, §14).
//
// Receives `{ id, seed, cx, cz, segments }`, builds the cell arrays deterministically,
// and transfers the underlying ArrayBuffers back zero-copy so the main thread never
// blocks inside requestAnimationFrame.

import { createTerrain, SEED } from './terrain.mjs';
import { buildCellData } from './cell-builder.mjs';

let terrain = createTerrain(SEED);

self.onmessage = (e) => {
  const { id, seed = SEED, cx, cz, segments } = e.data;
  if (seed !== terrain.seed) terrain = createTerrain(seed);
  const data = buildCellData(terrain, cx, cz, segments);
  self.postMessage(
    { id, data },
    [
      data.positions.buffer,
      data.normals.buffer,
      data.colors.buffer,
      data.indices.buffer
    ]
  );
};
