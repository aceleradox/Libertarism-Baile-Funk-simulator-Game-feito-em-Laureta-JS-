/* ============================================================
   BUG HUNT
   Captura erros, roda checagens e aplica autocorreções seguras.
   Trabalha junto do IA-agent-inspector.js.
   ============================================================ */
import { TokenPreserve } from './ia-tokenpreserve.js';

export class BugHunt {
  constructor() {
    this.tokens = new TokenPreserve({ maxTokens: 4200, maxEntries: 260 });
    this.records = [];
    this.checks = [];
    this.fixes = new Map();
    this.installed = false;
    this.lastError = null;
    this.errorCount = 0;
    this.recent = [];
    this.contextLost = false;
    this.fpsSamples = [];
    this.tokenCount = 0;
  }

  install() {
    if (this.installed || typeof window === 'undefined') return;
    this.installed = true;
    const push = (err, meta = {}) => this.capture(err, meta);
    window.addEventListener('error', (e) => {
      if (e?.error) push(e.error, { type: 'window.error', file: e.filename, line: e.lineno });
      else if (e?.message) push(new Error(e.message), { type: 'window.error' });
    });
    window.addEventListener('unhandledrejection', (e) => push(e?.reason || new Error('Promise rejeitada'), { type: 'unhandledrejection' }));
    const origError = console.error.bind(console);
    console.error = (...args) => {
      const msg = args.map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'object' ? safeJson(a) : String(a))).join(' ');
      push(new Error(msg), { type: 'console.error' });
      origError(...args);
    };
    window.__BUG_HUNT__ = this;
  }

  safe(label, fn, fallback = null) {
    try { return fn(); }
    catch (e) { this.capture(e, { type: 'guarded', label }); return fallback; }
  }

  guard(label, fn, fallback = null) {
    return (...args) => {
      try { return fn(...args); }
      catch (e) { this.capture(e, { type: 'guarded', label }); return fallback; }
    };
  }

  capture(err, meta = {}) {
    const error = err instanceof Error ? err : new Error(typeof err === 'string' ? err : safeJson(err));
    const rec = {
      at: Date.now(),
      message: error.message || 'erro desconhecido',
      stack: (error.stack || '').split('\n').slice(0, 6).join('\n'),
      meta,
      count: 1
    };
    const dupe = this.records.find((r) => r.message === rec.message && Date.now() - r.at < 8000);
    if (dupe) { dupe.count++; dupe.at = Date.now(); return dupe; }
    this.records.push(rec);
    this.errorCount++;
    this.lastError = rec;
    if (this.records.length > 120) this.records.splice(0, 60);
    this.tokens.error(rec);
    return rec;
  }

  registerCheck(name, fn, { critical = false, description = '', fix = null } = {}) {
    const check = { name, fn, critical, description, fix };
    this.checks.push(check);
    return () => { const i = this.checks.indexOf(check); if (i >= 0) this.checks.splice(i, 1); };
  }

  registerFix(name, fn) {
    this.fixes.set(name, fn);
    return () => this.fixes.delete(name);
  }

  async runChecks() {
    const results = [];
    for (const check of this.checks) {
      const t0 = performance.now();
      try {
        const value = await check.fn();
        const pass = value !== false && !(value && value.ok === false);
        results.push({
          name: check.name, description: check.description, critical: check.critical,
          ok: pass, value, ms: Math.round((performance.now() - t0) * 10) / 10, fix: !!check.fix
        });
      } catch (e) {
        this.capture(e, { type: 'check', check: check.name });
        results.push({
          name: check.name, description: check.description, critical: check.critical,
          ok: false, error: e.message, ms: Math.round((performance.now() - t0) * 10) / 10, fix: !!check.fix
        });
      }
    }
    const summary = {
      at: Date.now(),
      total: results.length,
      passed: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      critical: results.filter((r) => !r.ok && r.critical).length,
      results
    };
    this.tokens.add({ tipo: 'checagem', ...summary, results: summary.results }, { level: summary.failed ? 'warn' : 'info', key: 'last-check' });
    return summary;
  }

  async autoFix() {
    const applied = [];
    for (const [name, fix] of this.fixes) {
      try {
        const out = await fix();
        if (out) applied.push({ name, result: out });
      } catch (e) { this.capture(e, { type: 'autofix', fix: name }); }
    }
    // correções genéricas
    if (this.contextLost && typeof location !== 'undefined') {
      applied.push({ name: 'webgl-context', result: 'recarregar a página para restaurar o contexto' });
    }
    return applied;
  }

  addFps(fps) {
    this.fpsSamples.push(fps);
    if (this.fpsSamples.length > 300) this.fpsSamples.shift();
  }

  avgFps(n = 120) {
    const a = this.fpsSamples.slice(-n);
    if (!a.length) return 0;
    return Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  }

  stats() {
    return {
      errors: this.errorCount,
      pending: this.records.length,
      last: this.lastError?.message || null,
      fps: this.avgFps(),
      checks: this.checks.length,
      fixes: this.fixes.size
    };
  }

  report() {
    const ctx = this.tokens.context({ maxTokens: 3000 });
    return {
      ok: this.errorCount === 0,
      stats: this.stats(),
      context: ctx,
      errors: this.records.slice(-20),
      url: typeof location !== 'undefined' ? location.href : '',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      at: new Date().toISOString()
    };
  }

  clear() {
    this.records = [];
    this.errorCount = 0;
    this.lastError = null;
    this.tokens.clear();
  }
}

function safeJson(v) {
  try { return JSON.stringify(v); } catch (_) { return String(v); }
}

export const bugHunt = new BugHunt();
export default bugHunt;
