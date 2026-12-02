import { decodeMvt } from './mvt.mjs';

export async function readMapResponse(response, url, layerNames) {
  if (response.status === 204) return null;
  if (!response.ok) throw Error('Map HTTP ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!url.endsWith('.json.gz')) return decodeMvt(bytes, layerNames);
  // Static hosts may already have removed the gzip content encoding.
  if (bytes[0] !== 31 || bytes[1] !== 139) return JSON.parse(new TextDecoder().decode(bytes));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
