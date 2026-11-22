// Lightweight Engine Profiler & Quality Preset Overlay (F3 to toggle).
//
// Displays real-time draw calls, triangles, cached materials, JS frame ms, resident tiles,
// 3-tier LOD0/1/2 breakdown, estimated geometry RAM (MB), and 1-click Low / Medium / High
// quality switching. Hidden by default so it adds 0 DOM/frame overhead when closed.

export function createProfilerOverlay({ quality, getRenderStats, getTileStats, onQualityChanged } = {}) {
  if (typeof document === 'undefined') {
    return { toggle() {}, setCanonicalHidden() {}, update() {}, dispose() {} };
  }

  const root = document.createElement('div');
  root.id = 'gwProfilerOverlay';
  root.style.cssText = [
    'position:fixed;right:14px;top:54px;width:274px;z-index:30;display:none;',
    'background:rgba(12,18,26,0.88);backdrop-filter:blur(10px);color:#e8eef4;',
    'border:1px solid rgba(255,255,255,0.16);border-radius:12px;padding:10px 12px;',
    'font:11.5px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;',
    'box-shadow:0 10px 28px rgba(0,0,0,0.45);user-select:none;'
  ].join('');

  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700;color:#f5c542;">
      <span>ENGINE PROFILER (F3)</span>
      <button id="gwProfClose" type="button" style="background:none;border:none;color:#9fb0c2;cursor:pointer;font-size:13px;">✕</button>
    </div>
    <div style="display:flex;gap:5px;margin-bottom:8px;">
      <button data-q="low" type="button" style="flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:#1b2633;color:#cfe0f0;cursor:pointer;font:600 11px system-ui;">LOW</button>
      <button data-q="medium" type="button" style="flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:#1b2633;color:#cfe0f0;cursor:pointer;font:600 11px system-ui;">MED</button>
      <button data-q="high" type="button" style="flex:1;padding:4px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:#1b2633;color:#cfe0f0;cursor:pointer;font:600 11px system-ui;">HIGH</button>
    </div>
    <div id="gwProfBody" style="white-space:pre;color:#d6e2ee;"></div>
  `;
  document.body.appendChild(root);

  const bodyEl = root.querySelector('#gwProfBody');
  const qBtns = [...root.querySelectorAll('button[data-q]')];
  let open = false;
  let canonicalHidden = false;
  let lastPaintMs = 0;

  function syncButtons() {
    const cur = quality?.id || 'medium';
    for (const b of qBtns) {
      const active = b.dataset.q === cur;
      b.style.background = active ? '#10a35a' : '#1b2633';
      b.style.color = active ? '#ffffff' : '#cfe0f0';
      b.style.borderColor = active ? '#2ee58d' : 'rgba(255,255,255,0.18)';
    }
  }

  for (const b of qBtns) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const preset = quality?.set(b.dataset.q);
      syncButtons();
      if (preset) onQualityChanged?.(preset);
    });
  }
  root.querySelector('#gwProfClose')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(false);
  });

  function setOpen(next) {
    open = Boolean(next) && !canonicalHidden;
    root.style.display = open ? 'block' : 'none';
    if (open) {
      syncButtons();
      renderNow();
    }
  }

  function renderNow() {
    if (!open || !bodyEl) return;
    const r = getRenderStats?.() || {};
    const t = getTileStats?.() || {};
    const p = quality?.get?.() || { label: 'Medium', maxResidentTiles: 16 };
    const lines = [
      `Preset   : ${p.label}`,
      `Draws    : ${r.drawCalls ?? 0} / 350`,
      `Tris     : ${((r.triangles ?? 0) / 1000).toFixed(1)}k / 1800k`,
      `Materials: ${r.materialCount ?? 0} / 28`,
      `JS p95   : ${r.jsMsP95 ?? 0} ms (avg ${r.jsMsAvg ?? 0} ms)`,
      `Mode     : ${t.active ? 'Real Nigeria Live' : 'Zuma Sandbox'}`,
      `Tiles    : ${t.tiles ?? 0} / ${t.maxTiles ?? p.maxResidentTiles} (pend ${t.pending ?? 0})`,
      `LODs     : L0:${t.lod0 ?? 0}  L1:${t.lod1 ?? 0}  L2:${t.lod2 ?? 0}`,
      `Buildings: ${t.buildings ?? 0}  Roads: ${t.roads ?? 0}`,
      `Geo RAM  : ${(t.memMB ?? 0).toFixed(2)} MB`
    ];
    bodyEl.textContent = lines.join('\n');
  }

  function onKeyDown(e) {
    if (e.code === 'F3') {
      e.preventDefault();
      setOpen(!open);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  return {
    get isOpen() { return open; },
    toggle: () => setOpen(!open),
    setOpen,
    setCanonicalHidden(hidden) {
      canonicalHidden = Boolean(hidden);
      if (canonicalHidden) setOpen(false);
    },
    update() {
      if (!open) return;
      const now = performance.now();
      if (now - lastPaintMs < 200) return; // 5 Hz profiler refresh
      lastPaintMs = now;
      renderNow();
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      root.remove();
    }
  };
}
