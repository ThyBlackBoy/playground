// Scalable Runtime Quality Presets (Low / Medium / High) for Great Wide Naija.
//
// Keeps the renderer smooth on integrated GPUs & 8 GB RAM (Low) while letting
// stronger machines scale up tile radius, building counts, and pixel ratio (High).

const IS_TOUCH_DEVICE = typeof window !== 'undefined' && (
  ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)')?.matches
);

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low (Performance)',
    pixelRatioCap: 1.0,
    shadowMapSize: 1024,
    maxResidentTiles: 9,
    pruneRadius: 2,
    lod0Buildings: 420,
    lod1Buildings: 200,
    lod2Buildings: 90,
    maxRoadsPerTile: 1000,
    maxTreesPerTile: 65,
    enableOverture: false,
    shadows: true
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Medium (Balanced)',
    pixelRatioCap: IS_TOUCH_DEVICE ? 1.0 : 1.25,
    shadowMapSize: 1024,
    maxResidentTiles: 12,
    pruneRadius: 2,
    lod0Buildings: 720,
    lod1Buildings: 300,
    lod2Buildings: 120,
    maxRoadsPerTile: 1600,
    maxTreesPerTile: 110,
    enableOverture: true,
    shadows: true
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High (Ultra)',
    pixelRatioCap: IS_TOUCH_DEVICE ? 1.15 : 1.35,
    shadowMapSize: 2048,
    maxResidentTiles: 16,
    pruneRadius: 3,
    lod0Buildings: 1100,
    lod1Buildings: 420,
    lod2Buildings: 180,
    maxRoadsPerTile: 1800,
    maxTreesPerTile: 160,
    enableOverture: true,
    shadows: true
  })
});

const ORDER = ['low', 'medium', 'high'];
const STORAGE_KEY = 'gwn_quality_preset';

export function createQualityManager({ rendererCore, onChange } = {}) {
  const isAutomated = typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
  let currentId = isAutomated ? 'medium' : 'high';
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
  if (!isAutomated) applyToRenderer(QUALITY_PRESETS[currentId]);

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
