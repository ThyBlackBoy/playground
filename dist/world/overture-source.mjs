const CATALOG_URL = 'https://stac.overturemaps.org/catalog.json';
const KNOWN_RELEASE = '2026-11-18.0';
const archiveUrl = (release) =>
  `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${release}/buildings.pmtiles`;

let source;
export function getOvertureSource() {
  source ??= Promise.all([
    import('https://cdn.jsdelivr.net/npm/pmtiles@4.4.0/+esm'),
    fetch(CATALOG_URL, { signal: AbortSignal.timeout(5000) }).then((response) => {
      if (!response.ok) return KNOWN_RELEASE;
      return response.json().then(({ latest }) =>
        /^\d{4}-\d{2}-\d{2}\.\d+$/.test(latest) ? latest : KNOWN_RELEASE);
    }).catch(() => KNOWN_RELEASE)
  ]).then(([library, release]) => ({
    archive: new library.PMTiles(archiveUrl(release)),
    Protocol: library.Protocol,
    url: archiveUrl(release)
  })).catch((error) => {
    source = null;
    throw error;
  });
  return source;
}
