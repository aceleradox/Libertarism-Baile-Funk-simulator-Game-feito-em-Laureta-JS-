/* ============================================================
   IA TOKEN PRESERVE
   Guarda contexto/logs em um orçamento de tokens, sem perder o
   que importa (erros, estado, últimas ações). Usado pelo
   IA-agent-inspector e pelo bug-hunt.
   ============================================================ */

const ANSI = /\x1b\[[0-9;]*m/g;
const DATE_LINE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?\s*/;

export function estimateTokens(text) {
  if (text == null) return 0;
  const s = typeof text === 'string' ? text : JSON.stringify(text);
  // aproximação conservadora: ~3.6 caracteres por token + tokens de estrutura
  return Math.ceil(s.length / 3.6);
}

export function compactText(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(ANSI, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/([{}])\s+/g, '$1')
    .trim();
}

export function stableStringify(value) {
  const seen = new WeakSet();
  const walk = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return '[circular]';
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = walk(v[k]);
    return out;
  };
  return JSON.stringify(walk(value));
}

export class TokenPreserve {
  constructor({ maxTokens = 3500, maxEntries = 300, snapshotLimit = 40 } = {}) {
    this.maxTokens = maxTokens;
    this.maxEntries = maxEntries;
    this.snapshotLimit = snapshotLimit;
    this.entries = [];
    this.snapshots = new Map();
    this.totalSeen = 0;
    this.deduped = 0;
  }

  add(entry, { level = 'info', priority = 0, key = null } = {}) {
    const text = typeof entry === 'string' ? entry : stableStringify(entry);
    const line = { text: compactText(text), level, priority, at: Date.now(), key };
    if (key) {
      const idx = this.entries.findIndex((e) => e.key === key);
      if (idx >= 0) { this.entries.splice(idx, 1); this.deduped++; }
    }
    const last = this.entries[this.entries.length - 1];
    if (last && last.text === line.text) { this.deduped++; return false; }
    this.entries.push(line);
    this.totalSeen++;
    this.enforce();
    return true;
  }

  error(entry, meta = {}) { return this.add(entry, { ...meta, level: 'error', priority: 100 }); }
  warn(entry, meta = {}) { return this.add(entry, { ...meta, level: 'warn', priority: 50 }); }
  info(entry, meta = {}) { return this.add(entry, { ...meta, level: 'info', priority: 0 }); }

  enforce() {
    if (this.entries.length > this.maxEntries) this.entries.splice(0, this.entries.length - this.maxEntries);
    let total = this.totalTokens();
    while (total > this.maxTokens && this.entries.length > 1) {
      // remove primeiro item de baixa prioridade, mantendo erros e o fim
      let idx = this.entries.findIndex((e, i) => e.priority < 50 && i < this.entries.length - 12);
      if (idx < 0) idx = 0;
      this.entries.splice(idx, 1);
      total = this.totalTokens();
    }
  }

  totalTokens() { return this.entries.reduce((n, e) => n + estimateTokens(e.text), 0); }

  snapshot(key, value) {
    const text = stableStringify(value);
    const item = { text, tokens: estimateTokens(text), at: Date.now() };
    if (this.snapshots.has(key)) this.snapshots.delete(key);
    this.snapshots.set(key, item);
    while (this.snapshots.size > this.snapshotLimit) {
      const first = this.snapshots.keys().next().value;
      this.snapshots.delete(first);
    }
    return item;
  }

  recall(key, fallback = null) {
    const item = this.snapshots.get(key);
    if (!item) return fallback;
    try { return JSON.parse(item.text); } catch (_) { return fallback; }
  }

  context({ maxTokens = this.maxTokens, includeSnapshots = true } = {}) {
    const selected = [];
    let used = 0;
    const errors = this.entries.filter((e) => e.level === 'error').slice(-20);
    const tail = this.entries.slice(-80);
    const merged = [...errors, ...tail.filter((e) => !errors.includes(e))];
    for (let i = merged.length - 1; i >= 0; i--) {
      const e = merged[i];
      const t = estimateTokens(e.text) + 8;
      if (used + t > maxTokens && selected.length > 0) continue;
      selected.unshift(e);
      used += t;
      if (used >= maxTokens) break;
    }
    let out = '';
    if (includeSnapshots && this.snapshots.size) {
      const key = [...this.snapshots.keys()].pop();
      const snap = this.snapshots.get(key);
      if (snap && used + snap.tokens < maxTokens) {
        out += `SNAPSHOT ${key} (${snap.tokens}tk)\n${snap.text}\n\n`;
        used += snap.tokens;
      }
    }
    out += selected.map((e) => {
      const tag = e.level === 'error' ? 'ERR' : e.level === 'warn' ? 'WRN' : 'INF';
      return `[${tag}] ${e.text}`;
    }).join('\n');
    return { text: out, tokens: estimateTokens(out), used, entries: selected.length };
  }

  summary() {
    const byLevel = { info: 0, warn: 0, error: 0 };
    for (const e of this.entries) byLevel[e.level] = (byLevel[e.level] || 0) + 1;
    return {
      entries: this.entries.length,
      snapshots: this.snapshots.size,
      tokens: this.totalTokens(),
      maxTokens: this.maxTokens,
      seen: this.totalSeen,
      deduped: this.deduped,
      byLevel
    };
  }

  clear() { this.entries = []; this.snapshots.clear(); }
}

export const tokenPreserve = new TokenPreserve();
export default TokenPreserve;
