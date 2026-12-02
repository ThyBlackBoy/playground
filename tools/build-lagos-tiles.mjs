import fs from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fetchOvertureBuildingTile } from '../server/overture-pmtiles.mjs';
import { decodeMvt } from '../dist/world/mvt.mjs';
import { LAGOS_DISTRICTS } from '../dist/world/lagos-districts.mjs';
import { latLngToTile } from '../dist/world/geo.mjs';

const output = new URL('../dist/maps/lagos/', import.meta.url);
await fs.mkdir(output, { recursive: true });
const layerNames = ['building', 'transportation', 'water', 'landcover', 'park'];
const catalog = await fetch('https://tiles.openfreemap.org/planet');
if (!catalog.ok) throw Error('Cannot resolve base map');
const template = (await catalog.json()).tiles[0];
const tiles = new Set();
for (const point of [...LAGOS_DISTRICTS, {lat:6.490919,lng:3.390576}]) {
  const {tx,ty} = latLngToTile(point.lat, point.lng, 14);
  tiles.add(tx + '/' + ty);
}
for (const key of tiles) {
  const [x,y] = key.split('/').map(Number);
  const url = template.replace('{z}',14).replace('{x}',x).replace('{y}',y);
  const response = await fetch(url);
  if (!response.ok) throw Error('Base map HTTP ' + response.status);
  const layers = decodeMvt(new Uint8Array(await response.arrayBuffer()), layerNames);
  const raw = await fetchOvertureBuildingTile(14,x,y);
  const buildings = raw && decodeMvt(raw,['building']).building;
  const baseCount = layers.building?.features.length ?? 0;
  if (buildings && buildings.features.length > baseCount) layers.building = buildings;
  for (const layer of Object.values(layers)) {
    for (const feature of layer.features) {
      feature.props = Object.fromEntries(Object.entries(feature.props).filter(([name]) =>
        ['class','subclass','brunnel','height','render_height','oneway'].includes(name)));
    }
  }
  const packed = gzipSync(JSON.stringify(layers), {level: 9});
  await fs.writeFile(new URL(x+'-'+y+'.json.gz',output),packed);
  console.log(key,baseCount,'->', layers.building?.features.length ?? 0,'roads',layers.transportation?.features.length ?? 0,'bytes',packed.length);
}
await fs.writeFile(new URL('coverage.mjs',output), 'export const lagosTiles = new Set('+JSON.stringify([...tiles])+');\n');
