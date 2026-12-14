import * as THREE from 'three';
import { DATA } from './data.js';
import { deepClone, deepMerge, clamp, storage } from './utils.js';

const SETTINGS_KEY = 'lbf_settings_v1';

function preset(name) {
  const p = DATA.graficos.presets[name] || DATA.graficos.presets.medio;
  return deepClone(p);
}

/**
 * Nomes de GPUs muito antigas ou renderização por software. Alguns PCs têm
 * 4+ núcleos e bastante RAM, mas vídeo de 2010 (ex.: Radeon HD 5450) — nesses
 * casos o preset mínimo evita começar engasgando no Médio.
 */
export function isWeakGpuName(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return false;
  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic render/.test(s)) return true;
  if (/(radeon|amd|ati).*(hd\s*[2-5]\d{3}|r[2-5]\s?[2-3]\d{2}|x[1-9]\d{2})/.test(s)) return true;
  if (/geforce\s*(8\d{3}|9\d{3}|gt\s*[0-7]\d{2}|gtx\s*[2-6]\d{2}|mx\s*[1-3]\d{2})/.test(s)) return true;
  if (/intel.*(hd|uhd)\s*graphics\s*(2000|3000|4000|5000|510|520|530|6\d{2})/.test(s)) return true;
  if (/gma\s*(950|3000|3100|3150|4500|5000|x3100|x3500)/.test(s)) return true;
  return false;
}

function detectWeakGpu() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const weak = isWeakGpuName(renderer);
    try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) {}
    return weak;
  } catch (_) { return false; }
}

/**
 * Detecta máquinas muito fracas (dual-core, 2 GB ou menos, GPU antiga) para
 * já começar no preset mínimo em vez de engasgar no Médio nos primeiros
 * segundos. O usuário continua livre para trocar nas Opções → Gráficos.
 */
export function detectLowEnd() {
  try {
    const memory = Number(navigator.deviceMemory || 0);
    const cores = Number(navigator.hardwareConcurrency || 0);
    const saveData = navigator.connection?.saveData === true;
    return saveData || (memory > 0 && memory <= 2) || (cores > 0 && cores <= 2) || detectWeakGpu();
  } catch (_) { return false; }
}

export class SettingsStore {
  constructor() {
    const saved = storage.get(SETTINGS_KEY, null);
    const savedPreset = saved?.graphics?.preset;
    const startPreset = DATA.graficos.presets[savedPreset]
      ? savedPreset
      : (detectLowEnd() && DATA.graficos.presets.minimo ? 'minimo' : DATA.graficos.padrao);
    this.defaults = {
      graphics: {
        ...preset(startPreset),
        preset: startPreset
      },
      audio: {
        ...deepClone(DATA.audio?.volumes || {}),
        procedural: true,
        selectedTrack: 0
      },
      controls: { sensitivity: 1, invertY: false },
      ui: { lowEffects: false }
    };
    this.data = deepMerge(this.defaults, saved || {});
    // Um preset salvo de uma versão antiga (ou corrompido) não pode deixar
    // o jogo sem preset ativo; volta ao detectado para esta máquina.
    if (!DATA.graficos.presets[this.data.graphics?.preset]) this.data.graphics.preset = startPreset;
    this.applyPreset(this.data.graphics.preset, { silent: true, keepCustom: true });
    this.subs = new Set();
    this.normalize();
  }

  normalize() {
    const g = this.data.graphics;
    const num = (value, fallback) => {
      const n = Number(value);
      return Number.isFinite(n) ? n : fallback;
    };
    // Pisos bem baixos para quem tem dual-core/2 GB/128 MB e quer tentar
    // rodar mesmo abaixo do preset mínimo. Zero é um valor válido (ex.:
    // partículas desligadas), então não pode cair no fallback.
    g.renderScale = clamp(num(g.renderScale, 1), 0.4, 1.35);
    g.pixelRatioCap = clamp(num(g.pixelRatioCap, 1.25), 0.5, 2.5);
    g.drawDistance = clamp(num(g.drawDistance, 120), 40, 260);
    g.maxNpcs = clamp(Math.round(num(g.maxNpcs, 16)), 2, 32);
    g.particles = clamp(num(g.particles, 0.5), 0, 1);
    g.fov = clamp(num(g.fov, 75), 62, 100);
    g.fpsCap = [0, 15, 30, 45, 60, 90, 120].includes(Number(g.fpsCap)) ? Number(g.fpsCap) : 60;
    g.anisotropy = clamp(num(g.anisotropy, 1), 1, 16);
    if (!['off', 'low', 'medium', 'high'].includes(g.shadows)) g.shadows = 'medium';
    if (typeof g.autoQuality !== 'boolean') g.autoQuality = DATA.graficos.presets[g.preset]?.autoQuality ?? false;
    const a = this.data.audio;
    for (const k of Object.keys(DATA.audio?.volumes || {})) a[k] = clamp(Number(a[k]), 0, 1);
    this.data.controls.sensitivity = clamp(Number(this.data.controls.sensitivity) || 1, 0.15, 4);
  }

  get(path, fallback = undefined) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), this.data) ?? fallback;
  }

  set(path, value) {
    const parts = path.split('.');
    let o = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (o[parts[i]] == null) o[parts[i]] = {};
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = value;
    this.normalize();
    this.save();
    this.subs.forEach((fn) => fn(this.data, path));
  }

  applyPreset(name, { silent = false, keepCustom = false } = {}) {
    if (!DATA.graficos.presets[name]) return false;
    const p = preset(name);
    if (keepCustom) {
      // mantém valores salvos que existirem, apenas completa
      this.data.graphics = { ...p, ...(this.data.graphics || {}), preset: name };
    } else {
      this.data.graphics = { ...p, preset: name };
      this.normalize();
      this.save();
      if (!silent) this.subs.forEach((fn) => fn(this.data, 'graphics'));
    }
    return true;
  }

  reset() {
    this.data = deepClone(this.defaults);
    // Volta ao preset detectado para esta máquina (minimo em PCs fracos),
    // não Always ao Médio.
    this.applyPreset(this.defaults.graphics?.preset || DATA.graficos.padrao, { silent: true });
    this.save();
    this.subs.forEach((fn) => fn(this.data, 'reset'));
  }

  save() { storage.set(SETTINGS_KEY, this.data); }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  snapshot() { return deepClone(this.data); }
}

export const QUALITY_ORDER = ['ultra', 'alto', 'medio', 'baixo', 'batata', 'minimo'];

export function nextLowerPreset(name) {
  const i = QUALITY_ORDER.indexOf(name);
  return i >= 0 && i < QUALITY_ORDER.length - 1 ? QUALITY_ORDER[i + 1] : null;
}

export function applyRendererSettings(renderer, camera, g) {
  const w = Math.max(320, window.innerWidth);
  const h = Math.max(240, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, g.pixelRatioCap || 1.5);
  renderer.setPixelRatio(Math.max(0.4, dpr * (g.renderScale || 1)));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = g.shadows !== 'off';
  if (g.shadows === 'high') {
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } else {
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  renderer.toneMapping = g.shadows === 'off' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if (camera) {
    camera.aspect = w / h;
    camera.fov = g.fov || 75;
    camera.far = Math.max(60, g.drawDistance || 120);
    camera.updateProjectionMatrix();
  }
  document.body?.classList.toggle('low-effects', g.shadows === 'off' && g.renderScale < 0.7);
}

export function shadowSize(g) {
  return g.shadows === 'high' ? 2048 : g.shadows === 'medium' ? 1024 : 512;
}

export function qualityLabel(g) {
  return DATA.graficos.presets[g.preset]?.rotulo || 'Custom';
}
