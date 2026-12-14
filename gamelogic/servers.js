/* ============================================================
   SERVIDORES / SAVES
   O jogo pode rodar 100% local (localStorage) ou com o servidor
   Node, que espelha os saves na pasta servers/. No itch.io
   (sem backend) tudo funciona via localStorage.
   ============================================================ */
import { storage, deepClone, dayStamp } from './utils.js';

const INDEX_KEY = 'lbf_servers_index_v1';
const SAVE_PREFIX = 'lbf_server_';

export function slugify(text) {
  return String(text || 'servidor')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'servidor';
}

export class ServerStore {
  constructor() {
    this.backend = null; // null = desconhecido, true/false
    this.backendCheckedAt = 0;
    this.localIndex = storage.get(INDEX_KEY, []);
    if (!Array.isArray(this.localIndex)) this.localIndex = [];
  }

  isStatic() {
    try {
      return document.querySelector('meta[name="lbf-mode"]')?.content === 'static'
        || window.__LBF_STATIC__ === true;
    } catch (_) { return false; }
  }

  async hasBackend() {
    if (this.isStatic()) { this.backend = false; return false; }
    if (this.backend !== null && Date.now() - this.backendCheckedAt < 30000) return this.backend;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1600);
      const res = await fetch('/api/health', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      this.backend = res.ok;
    } catch (_) { this.backend = false; }
    this.backendCheckedAt = Date.now();
    return this.backend;
  }

  newId(nome) {
    return `${slugify(nome)}-${Date.now().toString(36)}`;
  }

  localMeta() {
    return this.localIndex.map((m) => ({ ...m, origem: 'local' }));
  }

  async remoteMeta() {
    if (!(await this.hasBackend())) return [];
    try {
      const res = await fetch('/api/servers', { cache: 'no-store' });
      if (!res.ok) return [];
      const json = await res.json();
      return (json.servers || []).map((m) => ({ ...m, origem: 'arquivo' }));
    } catch (_) { return []; }
  }

  async list() {
    const [local, remote] = await Promise.all([this.localMeta(), this.remoteMeta()]);
    const map = new Map();
    for (const m of remote) map.set(m.id, m);
    for (const m of local) map.set(m.id, { ...(map.get(m.id) || {}), ...m, origem: map.has(m.id) ? 'local+arquivo' : 'local' });
    return [...map.values()].sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0));
  }

  async save(meta, snapshot, { sync = true } = {}) {
    const full = { meta: { ...meta, atualizadoEm: Date.now(), dia: snapshot?.day || meta.dia || 1 }, snapshot };
    const entry = { ...full.meta, origem: 'local' };
    storage.set(SAVE_PREFIX + meta.id, full);
    const idx = this.localIndex.filter((m) => m.id !== meta.id);
    idx.unshift(entry);
    this.localIndex = idx.slice(0, 60);
    storage.set(INDEX_KEY, this.localIndex);
    if (sync && await this.hasBackend()) {
      try {
        const res = await fetch(`/api/servers/${encodeURIComponent(meta.id)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(full)
        });
        if (!res.ok) this.backend = false;
      } catch (_) { this.backend = false; }
    }
    return entry;
  }

  async load(id) {
    const local = storage.get(SAVE_PREFIX + id, null);
    if (local) return { ...local, origem: 'local' };
    if (await this.hasBackend()) {
      try {
        const res = await fetch(`/api/servers/${encodeURIComponent(id)}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          return { ...data, origem: 'arquivo' };
        }
      } catch (_) {}
    }
    return null;
  }

  async remove(id) {
    storage.del(SAVE_PREFIX + id);
    this.localIndex = this.localIndex.filter((m) => m.id !== id);
    storage.set(INDEX_KEY, this.localIndex);
    if (await this.hasBackend()) {
      try { await fetch(`/api/servers/${encodeURIComponent(id)}`, { method: 'DELETE' }); } catch (_) {}
    }
  }

  async export(id) {
    const data = await this.load(id);
    if (!data) return false;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `libertarism-${id}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  }

  metaFromGame(game) {
    const s = game.state;
    return {
      id: game.serverId,
      nome: game.serverName || s.playerName || 'Servidor',
      jogador: s.playerName || 'MC',
      dia: s.day,
      hora: s.clock,
      cidade: game.data.cidades.find((c) => c.id === game.currentCityId)?.nome || 'Vila Aurora',
      local: game.ui?.locationLabel?.() || 'Vila Aurora',
      dinheiro: Math.round(s.money),
      ntc: Math.floor(s.ntc || 0),
      reputacao: Math.round(s.reputation || 0),
      estilo: game.computeStyle(),
      criadoEm: game.createdAt || Date.now(),
      atualizadoEm: Date.now(),
      versao: 1,
      dataReal: dayStamp()
    };
  }

  latestLocal() {
    return this.localIndex.slice().sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0))[0] || null;
  }

  cloneMeta(m) { return deepClone(m); }
}

export const serverStore = new ServerStore();
