// Frame budget tracker and developer HUD (§4.1, §15).
//
// Budgets enforced:
// - Draw calls ≤ 350 per frame
// - Triangles  ≤ 1,800,000 per frame
// - JS frame   ≤ 4.0 ms (95th percentile over 300-frame ring buffer)

export const BUDGET = Object.freeze({
  maxDrawCalls: 350,
  maxTriangles: 1_800_000,
  maxJsMsP95: 4.0,
  ringSize: 300
});

export function createDebug({ renderer, hudElement = null } = {}) {
  const jsRing = new Float32Array(BUDGET.ringSize);
  const sortBuf = new Float32Array(BUDGET.ringSize);
  let ringIdx = 0;
  let samples = 0;
  let lastDrawCalls = 0;
  let lastTriangles = 0;
  let lastJsMs = 0;
  let hudTimer = 0;

  function p95JsMs() {
    if (samples === 0) return 0;
    const count = Math.min(samples, BUDGET.ringSize);
    for (let i = 0; i < count; i++) sortBuf[i] = jsRing[i];
    const sub = sortBuf.subarray(0, count);
    sub.sort();
    const idx = Math.min(count - 1, Math.floor(count * 0.95));
    return sub[idx];
  }

  function recordFrame(jsMs) {
    lastJsMs = jsMs;
    jsRing[ringIdx] = jsMs;
    ringIdx = (ringIdx + 1) % BUDGET.ringSize;
    if (samples < BUDGET.ringSize) samples++;
    lastDrawCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;
  }

  function getStats() {
    return {
      drawCalls: lastDrawCalls,
      triangles: lastTriangles,
      jsMsLast: Number(lastJsMs.toFixed(3)),
      jsMsP95: Number(p95JsMs().toFixed(3)),
      samples
    };
  }

  function overBudget() {
    const violations = [];
    const p95 = p95JsMs();
    if (lastDrawCalls > BUDGET.maxDrawCalls) {
      violations.push(`drawCalls ${lastDrawCalls} > ${BUDGET.maxDrawCalls}`);
    }
    if (lastTriangles > BUDGET.maxTriangles) {
      violations.push(`triangles ${lastTriangles} > ${BUDGET.maxTriangles}`);
    }
    if (samples >= 30 && p95 > BUDGET.maxJsMsP95) {
      violations.push(`jsMsP95 ${p95.toFixed(2)}ms > ${BUDGET.maxJsMsP95}ms`);
    }
    return violations;
  }

  function update(dt, playerPos, timeState) {
    if (!hudElement) return;
    hudTimer += dt;
    if (hudTimer < 0.15) return;
    hudTimer = 0;
    const p95 = p95JsMs();
    const hh = Math.floor(timeState.hour);
    const mm = Math.floor((timeState.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const v = overBudget();
    hudElement.textContent =
      `M0 GOLDEN HOUR HILL · ${clock}${timeState.harmattan ? ' · HARMATTAN' : ''}  |  ` +
      `draws ${lastDrawCalls}/${BUDGET.maxDrawCalls} · tris ${(lastTriangles / 1000).toFixed(1)}k · ` +
      `JS p95 ${p95.toFixed(2)}ms/${BUDGET.maxJsMsP95}ms  |  ` +
      `pos (${playerPos.x.toFixed(1)}, ${playerPos.y.toFixed(1)}, ${playerPos.z.toFixed(1)})` +
      (v.length ? `  [OVER: ${v.join(', ')}]` : '  [BUDGET OK]');
  }

  return {
    recordFrame,
    getStats,
    overBudget,
    resetSamples() {
      samples = 0;
      ringIdx = 0;
    },
    update,
    dispose() {}
  };
}
