export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a || 1);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const chance = (p) => Math.random() < p;
export const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length) % arr.length];
export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
export const round = (v, d = 0) => { const f = 10 ** d; return Math.round(v * f) / f; };
export const formatMoney = (v) => `R$ ${Math.round(Number(v) || 0).toLocaleString('pt-BR')}`;
export const formatNTC = (v) => `${Math.max(0, Math.floor(Number(v) || 0))} NTC`;
export const formatClock = (mins) => {
  const m = ((Math.floor(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const dayStamp = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const timeAgo = (ts) => {
  if (!ts) return 'agora';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
};
export const deepClone = (obj) => {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(obj); } catch (_) { /* fallback */ }
  }
  return JSON.parse(JSON.stringify(obj));
};
export function deepMerge(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra)) return extra === undefined ? base : deepClone(extra);
  if (typeof base !== 'object' || base === null) return extra === undefined ? base : extra;
  if (typeof extra !== 'object' || extra === null) return base;
  const out = { ...base };
  for (const key of Object.keys(extra)) out[key] = deepMerge(base[key], extra[key]);
  return out;
}
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRandom(seed) {
  let a = typeof seed === 'string' ? hashString(seed) : (seed >>> 0 || 1);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function throttle(fn, ms) {
  let last = 0, timer = null, lastArgs = null;
  return (...args) => {
    const now = performance.now();
    lastArgs = args;
    if (now - last >= ms) { last = now; fn(...args); }
    else if (!timer) {
      timer = setTimeout(() => { timer = null; last = performance.now(); fn(...lastArgs); }, ms - (now - last));
    }
  };
}
export class Emitter {
  constructor() { this._m = new Map(); }
  on(evt, fn) { if (!this._m.has(evt)) this._m.set(evt, new Set()); this._m.get(evt).add(fn); return () => this.off(evt, fn); }
  off(evt, fn) { this._m.get(evt)?.delete(fn); }
  emit(evt, payload) { this._m.get(evt)?.forEach((fn) => { try { fn(payload); } catch (e) { console.error(e); } }); }
}
export const storage = {
  get(key, fallback = null) {
    try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); }
    catch (_) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { console.warn('localStorage falhou', e); return false; }
  },
  del(key) { try { localStorage.removeItem(key); } catch (_) {} },
  keys(prefix = '') {
    try { return Object.keys(localStorage).filter((k) => k.startsWith(prefix)); } catch (_) { return []; }
  }
};
export const isNight = (mins) => { const h = ((mins / 60) % 24 + 24) % 24; return h >= 18.5 || h < 6; };
export function timeGreeting(mins) {
  const h = ((mins / 60) % 24 + 24) % 24;
  if (h < 6) return 'madrugada';
  if (h < 12) return 'manhã';
  if (h < 18) return 'tarde';
  return 'noite';
}
