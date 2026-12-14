import * as THREE from 'three';
import { criarTexturaSVGString } from './3D-SVG.js';

export const TEXTURE_FILES = {
  asfalto: 'src/texturas/asfalto.svg',
  calcada: 'src/texturas/calcada.svg',
  grama: 'src/texturas/grama.svg',
  concreto: 'src/texturas/concreto.svg',
  tijolo: 'src/texturas/tijolo.svg',
  madeira: 'src/texturas/madeira.svg',
  azulejo: 'src/texturas/azulejo.svg',
  metal: 'src/texturas/metal.svg',
  neon_grid: 'src/texturas/neon_grid.svg',
  tapete: 'src/texturas/tapete.svg',
  terra: 'src/texturas/terra.svg',
  areia: 'src/texturas/areia.svg',
  agua: 'src/texturas/agua.svg',
  teto: 'src/texturas/teto.svg',
  camuflado: 'src/texturas/camuflado.svg',
  grade: 'src/texturas/grade.svg',
  placa: 'src/texturas/placa.svg',
  pele_lisa: 'src/texturas/pele_lisa.svg'
};

const FALLBACK_COLORS = {
  asfalto: ['#22232b', '#191a21'], calcada: ['#9aa0a6', '#7d838a'], grama: ['#2f6b3a', '#24552d'],
  concreto: ['#6d6f78', '#5b5d66'], tijolo: ['#a3543f', '#5c3429'], madeira: ['#8a5a33', '#5e3a1f'],
  azulejo: ['#d8f3f7', '#67b9c6'], metal: ['#4d515a', '#6b707b'], neon_grid: ['#08040f', '#00e5ff'],
  tapete: ['#3a0b4f', '#ff2d95'], terra: ['#6b4a2f', '#51351f'], areia: ['#e8cf9e', '#c9ab72'],
  agua: ['#0b6e8a', '#3ec6e0'], teto: ['#5c2f2f', '#8f4646'], camuflado: ['#3d5a2b', '#263d1a'],
  grade: ['#0a0a0a', '#8a8f99'], placa: ['#1b1c22', '#ffd166'], pele_lisa: ['#c6865a', '#d99a6c']
};

function fallbackTexture(name) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const [a, b] = FALLBACK_COLORS[name] || ['#333', '#555'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    ctx.fillStyle = (x + y) % 2 ? a : b;
    ctx.fillRect(x * 16, y * 16, 16, 16);
  }
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.font = '9px monospace';
  ctx.fillText(name.slice(0, 10), 3, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class SVGTextures {
  constructor({ anisotropy = 2 } = {}) {
    this.loader = new THREE.TextureLoader();
    this.textures = new Map();
    this.clones = new Map();
    this.signs = new Map();
    this.svgTexts = new Map();
    this.anisotropy = anisotropy;
    this.failed = [];
    this.loaded = 0;
  }

  async loadAll(onProgress = () => {}) {
    const entries = Object.entries(TEXTURE_FILES);
    let done = 0;
    await Promise.all(entries.map(async ([name, url]) => {
      try {
        const tex = await this.loader.loadAsync(url);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = this.anisotropy;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.name = name;
        this.textures.set(name, tex);
      } catch (e) {
        this.failed.push(name);
        this.textures.set(name, fallbackTexture(name));
      } finally {
        done++; this.loaded = done;
        onProgress(done, entries.length, name);
      }
    }));
    return this;
  }

  get(name) {
    return this.textures.get(name) || this.textures.get('concreto') || fallbackTexture(name);
  }

  clone(name, rx = 1, ry = 1) {
    const key = `${name}:${rx}:${ry}`;
    if (this.clones.has(key)) return this.clones.get(key);
    const tex = this.get(name).clone();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.needsUpdate = true;
    tex.anisotropy = this.anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.clones.set(key, tex);
    return tex;
  }

  setAnisotropy(v) {
    this.anisotropy = v;
    for (const t of this.textures.values()) t.anisotropy = v;
    for (const t of this.clones.values()) t.anisotropy = v;
  }

  async loadSVGText(url) {
    if (this.svgTexts.has(url)) return this.svgTexts.get(url);
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`SVG ${url}: ${res.status}`);
      const text = await res.text();
      this.svgTexts.set(url, text);
      return text;
    } catch (e) {
      console.warn('Falha ao carregar SVG', url, e);
      this.svgTexts.set(url, '');
      return '';
    }
  }

  async prepareSigns(items) {
    await Promise.all(items.map(async (item) => {
      const key = `${item.text}|${item.color}|${item.color2 || ''}|${item.sub || ''}`;
      if (this.signs.has(key)) return;
      const tex = await criarTexturaSVGString(signSVG(item.text, item), { anisotropy: this.anisotropy });
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        this.signs.set(key, tex);
      }
    }));
  }

  getSign(text, color = '#ff2d95', color2 = '#00e5ff', sub = '') {
    return this.signs.get(`${text}|${color}|${color2}|${sub}`) || null;
  }

  dispose() {
    for (const t of this.textures.values()) t.dispose();
    for (const t of this.clones.values()) t.dispose();
    for (const t of this.signs.values()) t.dispose();
    this.textures.clear(); this.clones.clear(); this.signs.clear();
  }
}

export function signSVG(text, { color = '#ff2d95', color2 = '#00e5ff', sub = '', subColor = '#ffffff' } = {}) {
  const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const size = Math.max(26, Math.min(64, Math.floor(760 / Math.max(4, text.length))));
  const subSize = 20;
  const width = 1024, height = 256;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <filter id="glow" x="-20%" y="-40%" width="140%" height="180%">
      <feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <linearGradient id="line" x1="0" x2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color2}"/></linearGradient>
  </defs>
  <g font-family="Arial Black, Impact, sans-serif" text-anchor="middle">
    <text x="512" y="130" font-size="${size}" letter-spacing="4" fill="none" stroke="${color2}" stroke-width="8" opacity=".35" filter="url(#glow)">${safe(text)}</text>
    <text x="512" y="130" font-size="${size}" letter-spacing="4" fill="${color}" stroke="#ffffff" stroke-width="1.2" filter="url(#glow)">${safe(text)}</text>
    ${sub ? `<text x="512" y="196" font-size="${subSize}" letter-spacing="8" fill="${subColor}" opacity=".92">${safe(sub)}</text>` : ''}
    <rect x="180" y="${sub ? 214 : 168}" width="664" height="3" fill="url(#line)" opacity=".85"/>
  </g>
</svg>`;
}
