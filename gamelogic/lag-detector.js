/* ============================================================
   LAG DETECTOR
   Mede travadas, FPS real, tempo de render e latência de ações
   (cliques de menu, modais etc.) sem depender de ferramenta externa.
   Exposto em window.__LAG_DETECTOR__ e usado pelo game-ia-bughunt.js.

   Uso no console:
     __LAG_DETECTOR__.reset();  // zera a medição
     __LAG_DETECTOR__.report(); // relatório atual
   ============================================================ */

function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

const round = (n) => Math.round((Number(n) || 0) * 10) / 10;

export class LagDetector {
  constructor(options = {}) {
    this.options = {
      maxFrames: 900,
      maxActions: 300,
      maxLongTasks: 200,
      stutterMs: 90,
      freezeMs: 1000,
      slowRenderMs: 45,
      ...options
    };
    this.installed = false;
    this.observer = null;
    this.reset();
    this.install();
  }

  reset() {
    this.startAt = now();
    this.lastFrameMs = 0;
    this.frames = [];
    this.renders = 0;
    this.renderMsTotal = 0;
    this.maxFrameMs = 0;
    this.maxRenderMs = 0;
    this.stutters = 0;
    this.slowRenders = 0;
    this.freezes = 0;
    this.longTasks = [];
    this.longTaskTotal = 0;
    this.actions = [];
    this.marks = [];
    this.lastCap = 0;
    return this;
  }

  install() {
    if (this.installed || typeof window === 'undefined') return this;
    this.installed = true;
    try {
      if (typeof PerformanceObserver !== 'undefined') {
        this.observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.longTasks.push({ at: Math.round(entry.startTime), ms: Math.round(entry.duration) });
            this.longTaskTotal++;
          }
          if (this.longTasks.length > this.options.maxLongTasks) {
            this.longTasks.splice(0, this.longTasks.length - this.options.maxLongTasks);
          }
        });
        this.observer.observe({ entryTypes: ['longtask'] });
      }
    } catch (_) { /* longtask é opcional */ }
    window.__LAG_DETECTOR__ = this;
    return this;
  }

  /** Uma chamada por requestAnimationFrame, mesmo quando o frame é pulado pelo limite de FPS. */
  frame(rawMs, renderMs = 0, cap = 0) {
    const raw = Math.max(0, Number(rawMs) || 0);
    const render = Math.max(0, Number(renderMs) || 0);
    const effectiveCap = Number(cap) || 0;
    const expected = effectiveCap > 0 ? 1000 / effectiveCap : 16.7;
    const stutterAt = Math.max(this.options.stutterMs, expected * 2.2);

    this.lastCap = effectiveCap;
    this.lastFrameMs = raw;
    this.maxFrameMs = Math.max(this.maxFrameMs, raw);
    if (raw > stutterAt) this.stutters++;
    if (raw > this.options.freezeMs) this.freezes++;
    if (render > 0) {
      this.renders++;
      this.renderMsTotal += render;
      this.maxRenderMs = Math.max(this.maxRenderMs, render);
      if (render > this.options.slowRenderMs) this.slowRenders++;
    }

    this.frames.push({ at: Math.round(now()), ms: round(raw), render: round(render), cap: effectiveCap });
    if (this.frames.length > this.options.maxFrames) this.frames.shift();
    return this;
  }

  /** Registra o tempo síncrono de uma ação de interface (clique de menu, troca de aba etc.). */
  action(label, ms) {
    const item = { label: String(label || 'ação'), ms: round(ms), at: Math.round(now()) };
    this.actions.push(item);
    if (this.actions.length > this.options.maxActions) this.actions.shift();
    return item;
  }

  mark(label, data = null) {
    const item = { label: String(label || 'marco'), at: Math.round(now()), data };
    this.marks.push(item);
    if (this.marks.length > this.options.maxActions) this.marks.shift();
    return item;
  }

  avgFps() {
    const elapsed = Math.max(0.001, (now() - this.startAt) / 1000);
    return round(this.renders / elapsed);
  }

  snapshot() {
    return {
      installed: this.installed,
      lastFrameMs: round(this.lastFrameMs),
      frames: this.frames.slice(-120),
      longTasks: this.longTasks.slice(-60),
      actions: this.actions.slice(-60)
    };
  }

  report() {
    const elapsed = Math.max(0.001, (now() - this.startAt) / 1000);
    const actionCount = this.actions.length;
    const actionAvg = actionCount
      ? this.actions.reduce((sum, a) => sum + a.ms, 0) / actionCount
      : 0;
    const slowestAction = this.actions.reduce((best, a) => (a.ms > (best?.ms || 0) ? a : best), null);
    const worstLongTask = this.longTasks.reduce((m, t) => Math.max(m, t.ms), 0);
    const avgRenderMs = this.renders ? this.renderMsTotal / this.renders : 0;
    const fps = this.renders / elapsed;
    const severity = this.freezes > 0 || this.maxFrameMs >= 2000
      ? 'critico'
      : (this.stutters > 8 || this.maxFrameMs >= 500 || this.slowRenders > 30 ? 'alto'
        : (this.stutters > 2 || this.maxFrameMs >= 200 || worstLongTask >= 120 ? 'medio' : 'baixo'));

    return {
      ok: severity !== 'critico',
      severity,
      elapsedMs: Math.round(elapsed * 1000),
      fps: round(fps),
      renders: this.renders,
      recentFrames: this.frames.length,
      stutters: this.stutters,
      slowRenders: this.slowRenders,
      freezes: this.freezes,
      maxFrameMs: round(this.maxFrameMs),
      avgRenderMs: round(avgRenderMs),
      maxRenderMs: round(this.maxRenderMs),
      longTasks: this.longTaskTotal,
      worstLongTaskMs: Math.round(worstLongTask),
      actionCount,
      avgActionMs: round(actionAvg),
      maxActionMs: round(slowestAction?.ms),
      slowestAction: slowestAction?.label || '',
      actions: this.actions.slice(-40),
      lastCap: this.lastCap
    };
  }
}

export default LagDetector;
