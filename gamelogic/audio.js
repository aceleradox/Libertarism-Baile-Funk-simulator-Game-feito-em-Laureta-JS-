/* ============================================================
   AUDIO.JS
   Música + efeitos do jogo.

   - Batidas de funk, frevo, casa e menu 100% geradas em JS.
   - Efeitos sonoros sintetizados (sem arquivos).
   - Vários MP3/OGG/WAV importados de uma vez (botão ou pasta).
     Os metadados ficam na localStorage e os áudios ficam no
     navegador (localStorage para arquivos pequenos e IndexedDB
     para arquivos grandes).
   - Rádios online por URL, token ou código compartilhável.
   - Funciona igual no servidor local e na versão estática do itch.io.
   ============================================================ */
import { clamp, hashString, storage } from './utils.js';

const LIB_KEY = 'lbf_audio_library_v2';
const BLOB_PREFIX = 'lbf_audio_blob_';
const DB_NAME = 'lbf_audio_db';
const DB_STORE = 'files';
const AUDIO_EXT = /\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|webm)(\?.*)?$/i;

export function isAudioFile(file) {
  if (!file) return false;
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('audio/')) return true;
  return AUDIO_EXT.test(file.name || '');
}

function safeId(prefix, name) {
  const h = hashString(`${name}|${Date.now()}|${Math.random()}`).toString(36);
  return `${prefix}_${h}`;
}

function normalizeStyle(value) {
  const s = String(value || '').toLowerCase();
  if (s.includes('frevo')) return 'frevo';
  if (s.includes('casa') || s.includes('house') || s.includes('resenha')) return 'casa';
  if (s.includes('menu')) return 'menu';
  return 'funk';
}

function extensionOf(name) {
  const m = String(name || '').match(/\.([a-z0-9]+)(?:\?|$)/i);
  return m ? m[1].toLowerCase() : 'audio';
}

function mimeFor(name) {
  const ext = extensionOf(name);
  return {
    mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav',
    m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg',
    webm: 'audio/webm'
  }[ext] || 'audio/mpeg';
}

function decodeBase64Utf8(text) {
  const clean = String(text).replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function validHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (_) { return false; }
}

function formatBytes(n) {
  if (!n) return 'stream';
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function parseRadioShare(input, { nome = '', style = 'funk', token = '' } = {}) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('Cole um link, token ou código de rádio.');
  let payload = null;

  if (/^lbfradio:/i.test(raw)) raw = raw.replace(/^lbfradio:/i, '');
  if (/^lbf1\./i.test(raw)) {
    try { payload = JSON.parse(decodeBase64Utf8(raw.slice(5))); }
    catch (_) { throw new Error('Código de rádio inválido.'); }
  } else if (/^lbf1:/i.test(raw)) {
    try { payload = JSON.parse(decodeBase64Utf8(raw.slice(5))); }
    catch (_) { throw new Error('Código de rádio inválido.'); }
  } else if (/^\{/.test(raw)) {
    try { payload = JSON.parse(raw); } catch (_) { /* tenta outros formatos */ }
  } else if (!validHttpUrl(raw) && !raw.includes('|') && /^[A-Za-z0-9_-]{24,}$/.test(raw)) {
    try { payload = JSON.parse(decodeBase64Utf8(raw)); } catch (_) { /* token opaco */ }
  }

  if (payload) {
    const url = String(payload.url || payload.link || payload.stream || '').trim();
    if (!validHttpUrl(url)) throw new Error('O código não contém uma URL de rádio válida.');
    return {
      nome: nome || payload.nome || payload.name || 'Rádio importada',
      url,
      token: token || payload.token || '',
      style: normalizeStyle(style || payload.style || payload.genero || payload.genre),
      kind: 'radio'
    };
  }

  // formatos "nome | url", "url | nome" e URL com ?token=
  const parts = raw.split('|').map((p) => p.trim()).filter(Boolean);
  let url = raw;
  let title = nome;
  if (parts.length >= 2) {
    if (validHttpUrl(parts[0])) { url = parts[0]; title = title || parts.slice(1).join(' | '); }
    else if (validHttpUrl(parts[1])) { url = parts[1]; title = title || parts[0]; }
  }
  // formato token=...&url=... ou url=...&token=...
  if (!validHttpUrl(url) && /[?&]url=/i.test(raw)) {
    try {
      const u = new URL(raw.replace(/^[^?]*\?/, 'http://x/?'));
      url = u.searchParams.get('url') || '';
      title = title || u.searchParams.get('nome') || u.searchParams.get('name') || '';
      token = token || u.searchParams.get('token') || '';
    } catch (_) {}
  }
  if (!validHttpUrl(url)) throw new Error('Informe uma URL http(s), um código ou um token de rádio válido.');

  // Token pode ser aplicado como query string. Se o link já tem token,
  // ele é preservado. Também aceita placeholders {token} / ${token}.
  let finalUrl = url;
  if (token) {
    if (finalUrl.includes('${token}')) finalUrl = finalUrl.replace(/\$\{token\}/g, encodeURIComponent(token));
    else if (finalUrl.includes('{token}')) finalUrl = finalUrl.replace(/\{token\}/g, encodeURIComponent(token));
    else if (!/[?&]token=/i.test(finalUrl)) {
      finalUrl += `${finalUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
    }
  }
  return {
    nome: title || `Rádio ${new URL(finalUrl).hostname.replace(/^www\./, '')}`,
    url: finalUrl,
    token,
    style: normalizeStyle(style),
    kind: 'radio'
  };
}

export function buildRadioShare(station) {
  const payload = { v: 1, nome: station.nome, url: station.url, style: station.style, token: station.token || '' };
  return `lbf1.${encodeBase64Utf8(JSON.stringify(payload))}`;
}

/* --------------------------- IndexedDB --------------------------- */
function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      setTimeout(() => done(null), 2200);
    } catch (_) { done(null); }
  });
}

async function idbPut(id, blob) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(blob, id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) { resolve(false); }
  });
}

async function idbGet(id) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (_) { resolve(null); }
  });
}

async function idbDelete(id) {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(id);
  } catch (_) {}
}

/* ============================================================ */
export class AudioManager {
  constructor(data, settings, { onLibraryChange = null } = {}) {
    // Aceita tanto DATA completo quanto apenas DATA.audio.
    this.data = data && data.audio ? data : { audio: data || {} };
    this.settings = settings;
    this.onLibraryChange = onLibraryChange;
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.procBus = null;
    this.sfxBus = null;
    this.uiBus = null;
    this.ambientBus = null;
    this.noise = null;
    this.element = null;
    this.current = null;
    this.currentUrl = null;
    this.context = { type: 'menu', style: 'menu', spatial: 1 };
    this.procedural = null;
    this.timer = null;
    this.step = 0;
    this.nextStepTime = 0;
    this.sfxVoices = 0;
    this.ambient = null;
    this.engine = null;
    this.engineOn = false;
    this.objectUrls = new Map();
    this.failures = 0;
    this.paused = false;
    this.started = false;
    this.listeners = new Set();
    this.library = this._loadLibrary();
    this.discovery = { done: false, files: 0, radios: 0, error: null };
    this._bindElement();
    this.settings?.subscribe?.(() => this.applyVolumes());
  }

  _loadLibrary() {
    const saved = storage.get(LIB_KEY, {}) || {};
    const imported = Array.isArray(saved.imported) ? saved.imported : [];
    const radios = Array.isArray(saved.radios) ? saved.radios : [];
    const builtinRadios = (this.data.audio?.radios || []).map((r) => ({
      ...r, kind: 'radio', builtin: true, available: !!r.url, url: r.url || ''
    }));
    const mergedRadios = [];
    const seen = new Set();
    for (const r of [...builtinRadios, ...radios]) {
      const id = r.id || safeId('rad', r.nome || r.url || 'radio');
      if (seen.has(id)) continue;
      seen.add(id);
      mergedRadios.push({ ...r, id, kind: 'radio', style: normalizeStyle(r.style || r.genero), available: !!r.url });
    }
    return {
      imported,
      radios: mergedRadios,
      servers: Array.isArray(saved.servers) ? saved.servers : [],
      preferredId: saved.preferredId || '',
      shuffle: saved.shuffle !== false,
      repeat: saved.repeat || 'all',
      selectedGenre: saved.selectedGenre || 'auto'
    };
  }

  _saveLibrary() {
    storage.set(LIB_KEY, {
      imported: this.library.imported.map((t) => ({ ...t, _url: undefined, _data: undefined })),
      radios: this.library.radios.filter((r) => !r.builtin || r.url).map((r) => ({ ...r, _url: undefined })),
      servers: this.library.servers,
      preferredId: this.library.preferredId,
      shuffle: this.library.shuffle,
      repeat: this.library.repeat,
      selectedGenre: this.library.selectedGenre
    });
    this._emit();
  }

  _emit() {
    this.onLibraryChange?.(this.library);
    for (const fn of this.listeners) { try { fn(this.library, this.current); } catch (_) {} }
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  async init() {
    this._ensureContext();
    this._bindElement();
    this.applyVolumes();
    await this._hydrateImported();
    this._emit();
    return this;
  }

  async unlock() {
    this._ensureContext();
    if (this.ctx?.state === 'suspended') {
      try { await this.ctx.resume(); } catch (_) {}
    }
    this.started = true;
    return this;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.procBus = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.uiBus = ctx.createGain();
      this.ambientBus = ctx.createGain();
      this.musicBus.connect(this.master);
      this.procBus.connect(this.musicBus);
      this.sfxBus.connect(this.master);
      this.uiBus.connect(this.master);
      this.ambientBus.connect(this.master);
      this.master.connect(ctx.destination);
      // deixa o grave mais definido sem pesar em PCs fracos
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 3;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;
      this.master.disconnect();
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.noise = this._makeNoise(2.2);
      this.applyVolumes();
    } catch (e) {
      console.warn('WebAudio indisponível:', e);
      this.ctx = null;
    }
    return this.ctx;
  }

  _bindElement() {
    if (this.element || typeof Audio === 'undefined') return;
    const el = new Audio();
    el.preload = 'metadata';
    el.addEventListener('ended', () => {
      if (!this.current || this.current.kind === 'radio' && !this.current.url) return;
      if (this.library.repeat === 'one' && this.current) {
        this._playElement(this.current, true);
      } else {
        this.next({ auto: true });
      }
    });
    el.addEventListener('error', () => this._onElementError());
    el.addEventListener('playing', () => { this.failures = 0; this._emit(); });
    el.addEventListener('pause', () => this._emit());
    el.addEventListener('play', () => this._emit());
    this.element = el;
  }

  _onElementError(err) {
    if (!this.current) return;
    this.failures++;
    const limit = this.data.audio?.limites?.falhasAntesDeTrocar || 2;
    const mediaErr = this.element?.error;
    const detail = err?.message || mediaErr?.message || (mediaErr?.code === 2 ? 'erro de rede/CORS' : mediaErr?.code === 4 ? 'formato não suportado' : mediaErr?.code === 1 ? 'carregamento abortado' : '') || '';
    console.warn('Áudio falhou:', this.current.nome, detail);
    const isRadio = this.current.kind === 'radio';
    const isImported = this.current.kind === 'imported';
    if (isRadio) {
      this._toast?.('Não foi possível tocar a rádio "' + this.current.nome + '". ' + (detail ? '('+detail+') ' : '') + 'Verifique se o link é um stream direto (http/https) e permite acesso pelo navegador (CORS).', 'warn');
      this.playing = false;
      this.paused = true;
      this._emit();
      return;
    }
    if (isImported) {
      this._toast?.('Não foi possível tocar "' + this.current.nome + '". ' + (detail ? '('+detail+') ' : '') + 'Tente reimportar o arquivo.', 'warn');
      this.playing = false;
      this.paused = true;
      this._emit();
      return;
    }
    if (this.failures >= limit) {
      this.failures = 0;
      if (this.current.kind !== 'procedural') {
        this._toast?.('Não foi possível tocar "' + this.current.nome + '". Usando batida gerada.');
        this.playProcedural(this.context.style === 'menu' ? 'menu' : this.context.style);
      }
    }
  }

  applyVolumes() {
    const fallback = this.data.audio?.volumes || {};
    const a = this.settings?.get?.('audio', fallback) || fallback;
    const master = clamp(Number(a.master ?? 0.8), 0, 1);
    const music = clamp(Number(a.music ?? 0.55), 0, 1);
    const sfx = clamp(Number(a.sfx ?? 0.8), 0, 1);
    const ui = clamp(Number(a.ui ?? 0.6), 0, 1);
    const ambient = clamp(Number(a.ambient ?? 0.4), 0, 1);
    if (this.master) this.master.gain.value = master;
    if (this.musicBus) this.musicBus.gain.value = music * (this.context?.spatial ?? 1);
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
    if (this.uiBus) this.uiBus.gain.value = ui;
    if (this.ambientBus) this.ambientBus.gain.value = ambient;
    if (this.element) this.element.volume = clamp(master * music * (this.context?.spatial ?? 1) * 0.92, 0, 1);
  }

  setSpatial(value) {
    const v = clamp(Number(value) || 0, 0, 1);
    if (Math.abs(v - (this.context.spatial || 0)) < 0.02) return;
    this.context.spatial = v;
    this.applyVolumes();
  }

  _makeNoise(seconds = 1) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  _noiseSource() {
    if (!this.ctx || !this.noise) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    return src;
  }

  /* ----------------------- biblioteca ----------------------- */
  allTracks() {
    const proc = [
      { id: 'proc:funk', nome: 'Pancadão da Vila (gerado)', kind: 'procedural', style: 'funk', tamanho: 0, builtin: true },
      { id: 'proc:frevo', nome: 'Frevo da Ladeira (gerado)', kind: 'procedural', style: 'frevo', tamanho: 0, builtin: true },
      { id: 'proc:casa', nome: 'Resenha em Casa (gerado)', kind: 'procedural', style: 'casa', tamanho: 0, builtin: true },
      { id: 'proc:menu', nome: 'Abertura (gerado)', kind: 'procedural', style: 'menu', tamanho: 0, builtin: true }
    ];
    return [...proc, ...this.library.imported, ...this.library.servers, ...this.library.radios];
  }

  availableTracks(style = null) {
    const list = this.allTracks();
    if (!style || style === 'auto') return list;
    const s = normalizeStyle(style);
    return list.filter((t) => (t.kind === 'procedural' ? t.style === s : (!t.style || t.style === s || s === 'funk')));
  }

  async importFiles(fileList, { style = 'auto', folder = '' } = {}) {
    const files = Array.from(fileList || []).filter(isAudioFile);
    if (!files.length) throw new Error('Nenhum arquivo de áudio encontrado.');
    const limit = this.data.audio?.limites?.importados || 200;
    const maxMb = this.data.audio?.limites?.arquivoLocalMb || 90;
    const added = [];
    const skipped = [];
    for (const file of files) {
      if (this.library.imported.length + added.length >= limit) { skipped.push(`${file.name} (limite de ${limit} músicas)`); continue; }
      if (file.size > maxMb * 1024 * 1024) { skipped.push(`${file.name} (acima de ${maxMb} MB)`); continue; }
      const pathName = folder || file.webkitRelativePath || file.name;
      if (this.library.imported.some((t) => t.nome === file.name && t.size === file.size)) {
        skipped.push(`${file.name} (já importado)`);
        continue;
      }
      const id = safeId('imp', file.name);
      const track = {
        id,
        nome: file.name.replace(/\.[^.]+$/, ''),
        arquivo: pathName,
        kind: 'imported',
        style: style === 'auto' ? inferStyle(file.name) : normalizeStyle(style),
        mime: file.type || mimeFor(file.name),
        size: file.size,
        addedAt: Date.now(),
        tamanhoTexto: formatBytes(file.size),
        available: true
      };
      // localStorage para arquivos pequenos (persistência pedida no projeto).
      let storedLocal = false;
      if (file.size <= 3 * 1024 * 1024) {
        try {
          const dataUrl = await readFileAsDataUrl(file);
          storedLocal = storage.set(BLOB_PREFIX + id, dataUrl);
          if (storedLocal) track.storage = 'localStorage';
        } catch (_) {}
      }
      if (!storedLocal) {
        const ok = await idbPut(id, file);
        track.storage = ok ? 'indexeddb' : 'memory';
      }
      track._file = file;
      track._url = URL.createObjectURL(file);
      this.objectUrls.set(id, track._url);
      this.library.imported.unshift(track);
      added.push(track);
    }
    this._saveLibrary();
    return { added, skipped, total: files.length };
  }

  async importFolder(fileList, opts = {}) {
    return this.importFiles(fileList, { ...opts, folder: 'pasta' });
  }

  async addServerTracks(tracks = []) {
    const found = [];
    for (const item of tracks) {
      const url = String(item.url || item.file || item.src || '');
      if (!url) continue;
      if (this.library.servers.some((t) => t.url === url)) continue;
      const nome = item.nome || item.name || url.split('/').pop().replace(/\.[^.]+$/, '');
      found.push({
        id: `srv_${hashString(url).toString(36)}`,
        nome,
        url,
        kind: 'server',
        style: normalizeStyle(item.style || item.genero || inferStyle(nome)),
        mime: mimeFor(url),
        size: item.size || 0,
        tamanhoTexto: item.size ? formatBytes(item.size) : 'servidor',
        available: true,
        addedAt: Date.now()
      });
    }
    if (found.length) {
      this.library.servers = [...found, ...this.library.servers].slice(0, this.data.audio?.maxTracks || 300);
      this._saveLibrary();
    }
    return found;
  }

  async discoverServerFiles() {
    const audioCfg = this.data.audio || {};
    this.discovery = { done: false, files: 0, radios: 0, error: null };
    const serverItems = [];
    try {
      const res = await fetch('/api/audios', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        for (const f of json.files || json.audios || []) {
          const url = f.url || f.path || f.file;
          if (!url) continue;
          serverItems.push({ nome: f.nome || f.name || f.file, url, size: f.size, style: f.style });
        }
      }
    } catch (_) { /* versão estática */ }
    for (const manifest of audioCfg.manifestos || []) {
      try {
        const res = await fetch(manifest, { cache: 'no-store' });
        if (!res.ok) continue;
        const json = await res.json();
        const arr = Array.isArray(json) ? json : (json.tracks || json.audios || []);
        for (const item of arr) {
          const url = typeof item === 'string' ? item : (item.url || item.file || item.src);
          if (!url) continue;
          serverItems.push({
            nome: typeof item === 'string' ? item.split('/').pop() : (item.nome || item.name || url.split('/').pop()),
            url: url.startsWith('http') || url.startsWith('/') ? url : `/${url}`,
            size: item.size, style: item.style
          });
        }
        if (Array.isArray(json.radios)) {
          for (const r of json.radios) { try { this.addRadio({ nome: r.nome || r.name, url: r.url, style: r.style, token: r.token }); } catch (_) {} }
        }
      } catch (_) { /* manifesto opcional */ }
    }
    const added = await this.addServerTracks(serverItems);
    this.discovery = { done: true, files: added.length, radios: this.library.radios.filter((r) => r.url).length, error: null };
    return this.discovery;
  }

  addRadio(input, opts = {}) {
    const radio = typeof input === 'string'
      ? parseRadioShare(input, opts)
      : parseRadioShare(input.url || input.link || '', { nome: input.nome || input.name, style: input.style, token: input.token });
    if (this.library.radios.some((r) => r.url === radio.url)) {
      const existing = this.library.radios.find((r) => r.url === radio.url);
      this.library.preferredId = existing.id;
      this._saveLibrary();
      return existing;
    }
    const station = {
      id: safeId('rad', radio.nome + radio.url),
      nome: radio.nome,
      url: radio.url,
      token: radio.token || '',
      kind: 'radio',
      style: radio.style,
      genero: radio.style,
      available: true,
      addedAt: Date.now(),
      builtin: false
    };
    this.library.radios.push(station);
    this.library.preferredId = station.id;
    this._saveLibrary();
    return station;
  }

  addRadioFromCode(code, opts = {}) { return this.addRadio(code, opts); }

  updateRadio(id, patch = {}) {
    const r = this.library.radios.find((x) => x.id === id);
    if (!r) return null;
    if (patch.url != null) {
      try { const p = parseRadioShare(patch.url, { nome: patch.nome || r.nome, style: patch.style || r.style, token: patch.token || r.token }); Object.assign(r, p); }
      catch (e) { throw e; }
    }
    if (patch.nome) r.nome = patch.nome;
    if (patch.style) r.style = normalizeStyle(patch.style);
    r.available = !!r.url;
    this._saveLibrary();
    return r;
  }

  removeSource(id) {
    const i = this.library.imported.findIndex((t) => t.id === id);
    if (i >= 0) {
      const [track] = this.library.imported.splice(i, 1);
      this._removeBlob(track);
      if (this.library.preferredId === id) this.library.preferredId = '';
      if (this.current?.id === id) this.stop();
      this._saveLibrary();
      return true;
    }
    const j = this.library.radios.findIndex((r) => r.id === id);
    if (j >= 0) {
      const [r] = this.library.radios.splice(j, 1);
      if (this.library.preferredId === id) this.library.preferredId = '';
      if (this.current?.id === id) this.stop();
      this._saveLibrary();
      return true;
    }
    const k = this.library.servers.findIndex((t) => t.id === id);
    if (k >= 0) {
      this.library.servers.splice(k, 1);
      if (this.library.preferredId === id) this.library.preferredId = '';
      if (this.current?.id === id) this.stop();
      this._saveLibrary();
      return true;
    }
    return false;
  }

  async _removeBlob(track) {
    try { storage.del(BLOB_PREFIX + track.id); } catch (_) {}
    await idbDelete(track.id);
    const u = this.objectUrls.get(track.id);
    if (u) { URL.revokeObjectURL(u); this.objectUrls.delete(track.id); }
    if (track._url) URL.revokeObjectURL(track._url);
  }

  setStyle(id, style) {
    const t = this.allTracks().find((x) => x.id === id);
    if (!t || t.kind === 'procedural') return false;
    t.style = normalizeStyle(style);
    this._saveLibrary();
    return true;
  }

  setPreferred(id) {
    this.library.preferredId = id || '';
    this._saveLibrary();
    if (id) {
      const t = this.allTracks().find((x) => x.id === id);
      if (t) {
        const style = t.kind === 'procedural' ? t.style : (t.style || this.context.style);
        this.playTrack(t, { style, force: true });
      }
    }
  }

  async _hydrateImported() {
    for (const t of this.library.imported) {
      if (t._url || t._file) { t.available = true; continue; }
      try {
        let source = null;
        const stored = storage.get(BLOB_PREFIX + t.id, null);
        if (typeof stored === 'string' && stored.startsWith('data:')) {
          t._url = stored; // data URL toca direto
          t.available = true;
          t.storage = 'localStorage';
          continue;
        }
        source = await idbGet(t.id);
        if (source instanceof Blob) {
          const url = URL.createObjectURL(source);
          this.objectUrls.set(t.id, url);
          t._url = url;
          t.available = true;
          t.storage = 'indexeddb';
        } else {
          t.available = false;
        }
      } catch (_) { t.available = false; }
    }
    // remove metadados órfãos de áudios que o navegador apagou
    const missing = this.library.imported.filter((t) => !t.available);
    if (missing.length) {
      this.library.imported = this.library.imported.filter((t) => t.available);
      this._saveLibrary();
    }
  }

  /* ----------------------- reprodução ----------------------- */
  resolveTrackUrl(track) {
    if (!track) return null;
    if (track.kind === 'procedural') return null;
    if (track._url) return track._url;
    if (track.storage === 'localStorage') {
      const stored = storage.get(BLOB_PREFIX + track.id, null);
      if (typeof stored === 'string') return (track._url = stored);
    }
    if (track.url) return track.url;
    return null;
  }

  async playContext(type, { style = null, force = false, preferRadio = false } = {}) {
    this._ensureContext();
    const ctxStyle = style || (type === 'menu' ? 'menu' : type === 'home' ? 'casa' : this.context.style || 'funk');
    this.context = { ...this.context, type, style: ctxStyle };
    this.paused = false;
    if (this.current && !force) {
      // no carro/casa, se já está tocando a mesma vibe, continua
      const currentStyle = this.current.kind === 'procedural' ? this.current.style : this.current.style;
      if (!style || !currentStyle || currentStyle === ctxStyle || (ctxStyle === 'funk' && currentStyle === 'funk')) {
        this._resumeCurrent();
        return this.current;
      }
    }
    const track = this._pickTrack(ctxStyle, { preferRadio });
    return this.playTrack(track, { style: ctxStyle, force: true });
  }

  _pickTrack(style, { preferRadio = false } = {}) {
    const preferred = this.allTracks().find((t) => t.id === this.library.preferredId);
    if (preferred) {
      if (preferred.kind === 'procedural') return preferred;
      if (preferred.available !== false && (!preferred.style || preferred.style === style || style === 'funk')) return preferred;
      if (preferred.available !== false && preferred.kind === 'radio' && preferRadio) return preferred;
    }
    const usable = this.availableTracks(style).filter((t) => t.available !== false && (t.kind === 'procedural' || t.url || t._url || t.storage));
    const user = usable.filter((t) => t.kind !== 'procedural');
    if (preferRadio) {
      const radios = user.filter((t) => t.kind === 'radio');
      if (radios.length) return radios[Math.floor(Math.random() * radios.length)];
    }
    if (this.library.shuffle && user.length) {
      const pool = user.filter((t) => t.id !== this.current?.id);
      return pool[Math.floor(Math.random() * Math.max(1, pool.length))] || user[0];
    }
    if (user.length) {
      const i = user.findIndex((t) => t.id === this.current?.id);
      return user[(i + 1 + user.length) % user.length];
    }
    const proc = this.allTracks().find((t) => t.kind === 'procedural' && t.style === style)
      || this.allTracks().find((t) => t.kind === 'procedural' && t.style === 'funk');
    return proc;
  }

  async playTrack(track, { style = null, force = false } = {}) {
    if (!track) return null;
    this._ensureContext();
    if (this.current?.id === track?.id && !force && this.playing) return this.current;
    this._stopAllSound();
    this.current = track;
    this.context.style = style || track.style || this.context.style || 'funk';
    this.paused = false;
    this.failures = 0;
    if (track.kind === 'procedural') {
      this.playProcedural(track.style || this.context.style);
    } else {
      const url = this.resolveTrackUrl(track);
      if (!url) {
        this._toast?.(`"${track.nome}" não está mais disponível. Tentando outra faixa.`);
        const next = this._pickTrack(this.context.style);
        if (next && next.id !== track.id) return this.playTrack(next, { style: this.context.style, force: true });
        return this.playProcedural(this.context.style);
      }
      this._playElement(track, false, url);
    }
    this._emit();
    return track;
  }

  _playElement(track, restart = false, url = null) {
    this._bindElement();
    if (!this.element) return;
    try {
      const src = url || this.resolveTrackUrl(track);
      if (!src) return this._onElementError();
      if (typeof location !== 'undefined' && location.protocol === 'https:' && /^http:\/\//i.test(src)) {
        this._toast?.('Este stream usa http:// e pode ser bloqueado em página https (itch.io). Prefira um link https://.', 'warn');
      }
      if (restart || this.element.src !== src) {
        this.element.pause();
        this.element.src = src;
        this.element.load();
      }
      this.element.loop = this.library.repeat === 'one';
      const p = this.element.play();
      if (p?.catch) p.catch((err) => {
        // autoplay bloqueado: aguarda um clique do jogador
        const name = err?.name || '';
        if (name === 'NotAllowedError') {
          this.paused = true;
          this._toast?.('Clique em tocar para liberar o ?udio (bloqueio do navegador).');
          this._emit();
          return;
        }
        // erro real de formato/CORS/rede
        console.warn('Falha ao tocar ?udio:', name, err?.message || err);
        this._onElementError(err);
      });
    } catch (e) {
      console.warn(e);
      this._onElementError(e);
    }
  }

  _resumeCurrent() {
    this.paused = false;
    if (this.current?.kind === 'procedural') {
      if (!this.procedural) this.playProcedural(this.current.style || this.context.style);
      return;
    }
    if (this.element && this.current) {
      if (!this.element.src) this._playElement(this.current, false);
      else this.element.play().catch(() => { this.paused = true; });
    }
  }

  pause() {
    this.paused = true;
    if (this.element) this.element.pause();
    this._stopProcedural();
    this._emit();
  }

  resume() {
    if (this.current) this._resumeCurrent();
    this._emit();
  }

  toggle() {
    if (this.paused) this.resume();
    else this.pause();
  }

  stop() {
    this._stopAllSound();
    this.current = null;
    this._emit();
  }

  next({ auto = false } = {}) {
    if (this.current?.kind === 'radio') {
      if (auto) { this._toast?.('A rádio parou. Tentando reconectar...'); setTimeout(() => this._playElement(this.current, true), 1200); return; }
    }
    const track = this._pickTrack(this.context.style);
    return this.playTrack(track, { style: this.context.style, force: true });
  }

  previous() {
    const list = this.availableTracks(this.context.style).filter((t) => t.available !== false);
    if (!list.length) return this.playContext(this.context.type, { force: true });
    const i = list.findIndex((t) => t.id === this.current?.id);
    return this.playTrack(list[(i - 1 + list.length) % list.length], { force: true });
  }

  get playing() {
    if (!this.current) return false;
    if (this.current.kind === 'procedural') return !!this.procedural;
    return !!this.element && !this.element.paused && !this.paused;
  }

  get currentName() {
    if (!this.current) return 'Nada tocando';
    return this.current.nome;
  }

  get currentInfo() {
    return {
      id: this.current?.id || '',
      nome: this.current?.nome || 'Nada tocando',
      kind: this.current?.kind || '',
      style: this.current?.style || this.context.style,
      playing: this.playing,
      paused: this.paused,
      spatial: this.context.spatial,
      context: this.context.type,
      radio: this.current?.kind === 'radio',
      element: this.element
    };
  }

  setRepeat(mode) { this.library.repeat = mode; if (this.element) this.element.loop = mode === 'one'; this._saveLibrary(); }
  setShuffle(v) { this.library.shuffle = !!v; this._saveLibrary(); }

  /* -------------------- batidas procedurais -------------------- */
  playProcedural(style = 'funk') {
    this._ensureContext();
    if (!this.ctx) return null;
    this._stopElement();
    this._stopProcedural();
    const s = ['funk', 'frevo', 'casa', 'menu'].includes(style) ? style : 'funk';
    const bpm = this.data.audio?.bpm?.[s] || 128;
    this.procedural = {
      style: s,
      bpm,
      step: 0,
      nextTime: this.ctx.currentTime + 0.08,
      bar: 0
    };
    this.current = this.allTracks().find((t) => t.kind === 'procedural' && (t.style === s || (s === 'casa' && t.style === 'casa'))) || { id: `proc:${s}`, nome: `Batida ${s}`, kind: 'procedural', style: s };
    const tick = () => {
      if (!this.procedural || !this.ctx) return;
      if (this.ctx.state === 'suspended') return;
      const ahead = 0.14;
      while (this.procedural.nextTime < this.ctx.currentTime + ahead) {
        this._scheduleStep(this.procedural.step, this.procedural.nextTime, s);
        const swing = s === 'funk' && this.procedural.step % 2 === 1 ? 0.012 : 0;
        this.procedural.nextTime += (60 / bpm / 4) + swing;
        this.procedural.step++;
        if (this.procedural.step % 16 === 0) this.procedural.bar++;
      }
    };
    this.timer = setInterval(tick, 40);
    tick();
    this._emit();
    return this.current;
  }

  _stopProcedural() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.procedural = null;
  }

  _stopElement() {
    if (!this.element) return;
    try {
      this.element.pause();
      this.element.removeAttribute('src');
      this.element.load();
    } catch (_) {}
  }

  _stopAllSound() {
    this._stopProcedural();
    this._stopElement();
  }

  _scheduleStep(step, time, style) {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    if (style === 'funk') {
      if ([0, 3, 6, 10, 13].includes(s)) this._kick(time, 0.95);
      if ([4, 12].includes(s)) this._clap(time, 0.6);
      if (s % 2 === 0 || s === 7 || s === 15) this._hat(time, s % 4 === 0 ? 0.22 : 0.12);
      if (s === 0 || s === 7 || s === 10) this._bass(time, this._bassNote(bar, s), 0.11);
      const chords = [[0, 3, 7], [-2, 3, 5], [0, 3, 8], [-4, 0, 5]];
      if (s === 2 || s === 6 || s === 11 || s === 14) this._stab(time, chords[bar % chords.length], 0.06, 0.055);
      if (s === 0 && bar % 4 === 0) this._vocal(time, 0.09);
    } else if (style === 'frevo') {
      if ([0, 4, 8, 12].includes(s)) this._kick(time, 0.72);
      if ([2, 6, 10, 14].includes(s)) this._snare(time, 0.3);
      if (s % 2 === 0) this._tamborim(time, 0.13);
      const melody = [0, 4, 7, 12, 7, 4, 2, 7, 9, 7, 4, 0, 2, 4, 7, 4];
      if (s % 2 === 0 || s === 5 || s === 11) this._brass(time, melody[(s + bar * 3) % melody.length] + (bar % 2 ? -5 : 0), 0.14);
      if (s === 0 || s === 6 || s === 10) this._bass(time, -12 + (bar % 4 === 0 ? 0 : bar % 4 === 1 ? 5 : bar % 4 === 2 ? 3 : -2), 0.12);
      if (s === 0 || s === 8) this._stab(time, [0, 4, 7], 0.05, 0.05);
    } else if (style === 'casa') {
      if ([0, 4, 8, 12].includes(s)) this._kick(time, 0.92);
      if ([4, 12].includes(s)) this._clap(time, 0.5);
      if ([2, 6, 10, 14].includes(s)) this._hat(time, 0.16);
      if (s % 4 === 2) this._bass(time, this._bassNote(bar, s) + 12, 0.08);
      if (s === 0 || s === 6 || s === 10) this._stab(time, [0, 3, 7, 10], 0.07, 0.07);
      if (s === 14 && bar % 2 === 1) this._vocal(time, 0.07);
    } else {
      if ([0, 8].includes(s)) this._kick(time, 0.45);
      if (s === 4 || s === 12) this._clap(time, 0.18);
      if (s % 4 === 0) this._hat(time, 0.06);
      if (s === 0) this._stab(time, [0, 4, 7], 0.12, 0.07);
      if (s === 8) this._bass(time, this._bassNote(bar, s), 0.06);
    }
  }

  _bassNote(bar, s) {
    const seq = [0, 0, 3, 5, 0, -2, 3, 7];
    return -12 + seq[(bar * 2 + Math.floor(s / 4)) % seq.length];
  }

  _midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  _envelope(gain, time, a, d, s, r) {
    try {
      const g = gain.gain;
      g.cancelScheduledValues(time);
      g.setValueAtTime(0.0001, time);
      g.exponentialRampToValueAtTime(Math.max(0.0002, a === 0 ? 0.2 : a), time + (s || 0.01));
      g.exponentialRampToValueAtTime(0.0001, time + (s || 0.01) + (d || 0.2));
    } catch (_) {}
  }

  _kick(time, vol = 1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.16);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.03, 0.7 * vol), time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    osc.connect(gain).connect(this.procBus);
    osc.start(time); osc.stop(time + 0.26);
    this._click(time, 0.025 * vol, 1500);
  }

  _click(time, vol = 0.05, freq = 1200) {
    const ctx = this.ctx;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(time); src.stop(time + 0.04);
  }

  _noiseHit(time, { vol = 0.3, dur = 0.12, type = 'bandpass', freq = 1800, q = 0.8 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.005, vol), time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter).connect(gain).connect(this.procBus);
    src.start(time); src.stop(time + dur + 0.04);
    return { src, filter, gain };
  }

  _snare(time, vol = 0.5) {
    this._noiseHit(time, { vol: vol * 0.55, dur: 0.12, type: 'highpass', freq: 1500 });
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, time);
    osc.frequency.exponentialRampToValueAtTime(120, time + 0.1);
    g.gain.setValueAtTime(0.25 * vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(g).connect(this.procBus);
    osc.start(time); osc.stop(time + 0.15);
  }

  _clap(time, vol = 0.5) {
    for (let i = 0; i < 3; i++) {
      this._noiseHit(time + i * 0.021, { vol: vol * 0.22, dur: 0.055, type: 'bandpass', freq: 1350 + i * 120, q: 1.1 });
    }
  }

  _hat(time, vol = 0.15) {
    this._noiseHit(time, { vol, dur: 0.035, type: 'highpass', freq: 7200 });
  }

  _tamborim(time, vol = 0.15) {
    this._noiseHit(time, { vol, dur: 0.06, type: 'bandpass', freq: 4200, q: 1.8 });
  }

  _bass(time, note, dur = 0.1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = this._midi(note + 24);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(110, time + dur);
    filter.Q.value = 5;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.13, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.04);
    osc.connect(filter).connect(gain).connect(this.procBus);
    osc.start(time); osc.stop(time + dur + 0.06);
  }

  _stab(time, chord = [0, 3, 7], dur = 0.08, vol = 0.06) {
    const ctx = this.ctx;
    for (const n of chord) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = this._midi(55 + n);
      osc.detune.value = (Math.random() - 0.5) * 8;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(vol, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain).connect(this.procBus);
      osc.start(time); osc.stop(time + dur + 0.03);
    }
  }

  _brass(time, note, vol = 0.12) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(this._midi(60 + note), time);
    osc.frequency.linearRampToValueAtTime(this._midi(60 + note + 0.25), time + 0.04);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + 0.2);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(vol, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.25);
    osc.connect(filter).connect(gain).connect(this.procBus);
    osc.start(time); osc.stop(time + 0.27);
  }

  _vocal(time, vol = 0.08) {
    const ctx = this.ctx;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'square';
      osc.frequency.value = 160 + i * 7;
      filter.type = 'bandpass';
      filter.frequency.value = 720;
      filter.Q.value = 2.4;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(vol, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
      osc.connect(filter).connect(gain).connect(this.procBus);
      osc.start(time); osc.stop(time + 0.18);
    }
  }

  /* ----------------------- efeitos ----------------------- */
  sfx(name, { volume = 1, pitch = 1 } = {}) {
    this._ensureContext();
    if (!this.ctx || !this.started && name !== 'click') {
      // ainda assim tenta; o contexto pode acordar no primeiro gesto
    }
    if (!this.ctx) return;
    if (this.sfxVoices > 32) return;
    this.sfxVoices++;
    setTimeout(() => { this.sfxVoices = Math.max(0, this.sfxVoices - 1); }, 800);
    const t = this.ctx.currentTime + 0.005;
    const v = clamp(volume, 0, 2);
    const p = clamp(pitch, 0.4, 2.4);
    switch (name) {
      case 'ui_click': return this._beep(t, 520 * p, 0.04, 0.1 * v, 'square', this.uiBus);
      case 'ui_hover': return this._beep(t, 340 * p, 0.03, 0.045 * v, 'sine', this.uiBus);
      case 'ui_open': return this._sweep(t, 300 * p, 780 * p, 0.16, 0.08 * v, this.uiBus);
      case 'ui_close': return this._sweep(t, 720 * p, 280 * p, 0.14, 0.07 * v, this.uiBus);
      case 'buy': return this._chime(t, [660, 880, 1320], 0.14, 0.08 * v);
      case 'sell': return this._chime(t, [880, 660], 0.1, 0.07 * v);
      case 'error': return this._beep(t, 150 * p, 0.18, 0.09 * v, 'sawtooth');
      case 'notify': return this._chime(t + 0.01, [880, 1175], 0.18, 0.07 * v);
      case 'message': return this._chime(t, [740, 988, 1318], 0.09, 0.065 * v);
      case 'phone': return this._ring(t, 0.55, v);
      case 'call': return this._ring(t, 0.9, v);
      case 'drink': return this._gulp(t, v);
      case 'pour': return this._pour(t, 0.6, v);
      case 'ice': return this._ice(t, v);
      case 'cheers': return this._chime(t, [523, 659, 784, 1047], 0.24, 0.06 * v);
      case 'dance': return this._chime(t, [220, 330, 440], 0.18, 0.04 * v);
      case 'step': return this._noiseSfx(t, { vol: 0.028 * v, freq: 260, dur: 0.06, type: 'lowpass' });
      case 'door': return this._noiseSfx(t, { vol: 0.1 * v, freq: 180, dur: 0.28, type: 'lowpass' }) || this._sweep(t, 180, 60, 0.3, 0.05 * v);
      case 'car_door': return this._noiseSfx(t, { vol: 0.12 * v, freq: 420, dur: 0.16, type: 'bandpass' });
      case 'car_start': return this._engineStart(t, v);
      case 'horn': return this._horn(t, v);
      case 'bass_drop': return this._bassDrop(t, v);
      case 'crowd': return this._crowd(t, 0.9, v);
      case 'whoosh': return this._sweep(t, 200, 1600, 0.28, 0.08 * v);
      case 'save': return this._chime(t, [523, 784, 1047], 0.16, 0.06 * v);
      case 'level': return this._chime(t, [392, 523, 659, 784, 1047], 0.3, 0.07 * v);
      case 'spray': return this._noiseSfx(t, { vol: 0.09 * v, freq: 3200, dur: 0.4, type: 'highpass' });
      case 'splash': return this._noiseSfx(t, { vol: 0.09 * v, freq: 900, dur: 0.35, type: 'bandpass' });
      default: return this._beep(t, 440 * p, 0.06, 0.05 * v, 'sine');
    }
  }

  _beep(time, freq, dur, vol, type = 'sine', bus = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain).connect(bus || this.sfxBus);
    osc.start(time); osc.stop(time + dur + 0.02);
  }

  _sweep(time, from, to, dur, vol, bus = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(20, from), time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), time + dur);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain).connect(bus || this.sfxBus);
    osc.start(time); osc.stop(time + dur + 0.02);
  }

  _chime(time, notes, dur = 0.15, vol = 0.06) {
    notes.forEach((f, i) => this._beep(time + i * 0.055, f, dur, vol * (1 - i * 0.12), 'sine'));
  }

  _gulp(time, v = 1) {
    for (let i = 0; i < 3; i++) {
      this._beep(time + i * 0.07, 320 - i * 30, 0.06, 0.06 * v, 'sine');
      this._noiseSfx(time + i * 0.07, { vol: 0.04 * v, freq: 500, dur: 0.05, type: 'lowpass' });
    }
  }

  _pour(time, dur = 0.5, v = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2200;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.06 * v, time + 0.06);
    gain.gain.setValueAtTime(0.06 * v, time + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(time); src.stop(time + dur + 0.05);
  }

  _ice(time, v = 1) {
    for (let i = 0; i < 4; i++) {
      this._noiseSfx(time + i * 0.06, { vol: 0.055 * v, freq: 3800 + Math.random() * 2000, dur: 0.05, type: 'bandpass' });
    }
  }

  _noiseSfx(time, { vol = 0.05, freq = 1000, dur = 0.1, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(time); src.stop(time + dur + 0.02);
    return true;
  }

  _ring(time, dur = 0.5, v = 1) {
    for (let i = 0; i < 3; i++) {
      this._beep(time + i * 0.18, 880, 0.11, 0.055 * v, 'sine', this.sfxBus);
      this._beep(time + i * 0.18 + 0.09, 660, 0.09, 0.04 * v, 'sine', this.sfxBus);
    }
  }

  _engineStart(time, v = 1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(40, time);
    osc.frequency.linearRampToValueAtTime(110, time + 0.22);
    osc.frequency.linearRampToValueAtTime(65, time + 0.6);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.07 * v, time + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.8);
    osc.connect(gain).connect(this.sfxBus);
    osc.start(time); osc.stop(time + 0.85);
  }

  _horn(time, v = 1) {
    for (const f of [392, 494]) this._beep(time, f, 0.28, 0.065 * v, 'square');
  }

  _bassDrop(time, v = 1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, time);
    osc.frequency.exponentialRampToValueAtTime(28, time + 0.55);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.18 * v, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.65);
    osc.connect(gain).connect(this.sfxBus);
    osc.start(time); osc.stop(time + 0.7);
  }

  _crowd(time, dur = 0.8, v = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.075 * v, time + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(time); src.stop(time + dur + 0.05);
  }

  /* ----------------------- ambiente ----------------------- */
  startAmbient(kind = 'city') {
    this._ensureContext();
    if (!this.ctx) return;
    this.stopAmbient();
    const ctx = this.ctx;
    const src = this._noiseSource();
    if (!src) return;
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    filter.type = kind === 'venue' ? 'bandpass' : kind === 'home' ? 'lowpass' : 'bandpass';
    filter.frequency.value = kind === 'venue' ? 680 : kind === 'home' ? 420 : 980;
    filter.Q.value = 0.55;
    gain.gain.value = 0;
    const target = kind === 'venue' ? 0.055 : kind === 'home' ? 0.022 : 0.035;
    gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 1.2);
    lfo.frequency.value = 0.13;
    lfoGain.gain.value = 0.013;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.ambientBus);
    src.start();
    lfo.start();
    this.ambient = { src, filter, gain, lfo, kind };
  }

  stopAmbient() {
    if (!this.ambient) return;
    try {
      const t = this.ctx.currentTime;
      this.ambient.gain.gain.cancelScheduledValues(t);
      this.ambient.gain.gain.setValueAtTime(this.ambient.gain.gain.value, t);
      this.ambient.gain.gain.linearRampToValueAtTime(0.0001, t + 0.7);
      this.ambient.src.stop(t + 0.8);
      this.ambient.lfo.stop(t + 0.8);
    } catch (_) {}
    this.ambient = null;
  }

  startEngine() {
    this._ensureContext();
    if (!this.ctx || this.engineOn) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    sub.type = 'square';
    osc.frequency.value = 62;
    sub.frequency.value = 31;
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 3;
    gain.gain.value = 0.0001;
    gain.gain.linearRampToValueAtTime(0.025, ctx.currentTime + 0.3);
    osc.connect(filter).connect(gain);
    sub.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(); sub.start();
    this.engine = { osc, sub, filter, gain };
    this.engineOn = true;
  }

  updateEngine(speed = 0) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const s = clamp(Math.abs(speed) / 18, 0, 1);
    this.engine.osc.frequency.setTargetAtTime(52 + s * 110, t, 0.08);
    this.engine.sub.frequency.setTargetAtTime(26 + s * 55, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(180 + s * 800, t, 0.12);
    this.engine.gain.gain.setTargetAtTime(0.012 + s * 0.018, t, 0.15);
  }

  stopEngine() {
    if (!this.engine) return;
    try {
      const t = this.ctx.currentTime;
      this.engine.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      this.engine.osc.stop(t + 0.3);
      this.engine.sub.stop(t + 0.3);
    } catch (_) {}
    this.engine = null;
    this.engineOn = false;
  }

  /* ----------------------- utilidades ----------------------- */
  currentRadio() {
    return this.library.radios.find((r) => r.id === this.library.preferredId) || null;
  }

  stats() {
    return {
      tracks: this.library.imported.length,
      servers: this.library.servers.length,
      radios: this.library.radios.filter((r) => r.url).length,
      builtinRadios: this.library.radios.filter((r) => r.builtin).length,
      current: this.currentName,
      playing: this.playing,
      context: this.context.type,
      discovery: this.discovery,
      audioContext: this.ctx?.state || 'off'
    };
  }

  setToast(fn) { this._toast = fn; }
}

function inferStyle(name) {
  const s = String(name || '').toLowerCase();
  if (/frevo|sombrinha|passo|orla|serra|recife|olinda/.test(s)) return 'frevo';
  if (/casa|house|resenha|chill|lofi|after/.test(s)) return 'casa';
  if (/menu|intro|abertura/.test(s)) return 'menu';
  return 'funk';
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}
