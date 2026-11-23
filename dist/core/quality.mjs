// Scalable Runtime Quality Presets (Low / Medium / High) for Great Wide Naija.
//
// Keeps the renderer smooth on integrated GPUs & 8 GB RAM (Low) while letting
// stronger machines scale up tile radius, building counts, and pixel ratio (High).

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low (Performance)',
    pixelRatioCap: 1.0,
    maxResidentTiles: 9,
    pruneRadius: 2,
    lod0Buildings: 520,
    lod1Buildings: 240,
    lod2Buildings: 110,
    maxRoadsPerTile: 1200,
    maxTreesPerTile: 80,
    enableOverture: false,
    shadows: true
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Medium (Balanced)',
    pixelRatioCap: 1.5,
    maxResidentTiles: 16,
    pruneRadius: 2,
    lod0Buildings: 1100,
    lod1Buildings: 440,
    lod2Buildings: 180,
    maxRoadsPerTile: 2000,
    maxTreesPerTile: 180,
    enableOverture: true,
    shadows: true
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High (Ultra)',
    pixelRatioCap: 2.0,
    maxResidentTiles: 25,
    pruneRadius: 3,
    lod0Buildings: 1800,
    lod1Buildings: 700,
    lod2Buildings: 280,
    maxRoadsPerTile: 2400,
    maxTreesPerTile: 260,
    enableOverture: true,
    shadows: true
  })
});

const ORDER = ['low', 'medium', 'high'];
const STORAGE_KEY = 'gwn_quality_preset';

export function createQualityManager({ rendererCore, onChange } = {}) {
  let currentId = 'medium';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && QUALITY_PRESETS[saved]) currentId = saved;
  } catch {}

  function applyToRenderer(preset) {
    if (!rendererCore?.renderer) return;
    const dpr = Math.min(preset.pixelRatioCap, window.devicePixelRatio || 1);
    rendererCore.renderer.setPixelRatio(dpr);
    rendererCore.renderer.shadowMap.enabled = preset.shadows;
    rendererCore.pipeline?.applyQuality?.(preset.id);
  }

  function set(id) {
    if (!QUALITY_PRESETS[id] || id === currentId) return QUALITY_PRESETS[currentId];
    currentId = id;
    try { localStorage.setItem(STORAGE_KEY, id); } catch {}
    const preset = QUALITY_PRESETS[currentId];
    applyToRenderer(preset);
    onChange?.(preset);
    return preset;
  }

  function cycle() {
    const idx = (ORDER.indexOf(currentId) + 1) % ORDER.length;
    return set(ORDER[idx]);
  }

  return {
    get: () => QUALITY_PRESETS[currentId],
    get id() { return currentId; },
    presets: QUALITY_PRESETS,
    set,
    cycle
  };
}
