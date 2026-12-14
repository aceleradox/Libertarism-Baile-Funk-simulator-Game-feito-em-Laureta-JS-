/* Carrega dados modificáveis (.sub15), texturas SVG, paletas e animações. */
import { DATA } from './data.js';
import { SVGTextures } from './engine/texture.js';
import { SVGPalette } from './engine/palette.js';
import { loadAnimatorClips } from './engine/animator.js';
import { MeshFactory } from './engine/mesh.js';
import { deepClone, deepMerge } from './utils.js';

function mergeIntoData(patch) {
  if (!patch || typeof patch !== 'object') return;
  const merged = deepMerge(deepClone(DATA), patch);
  for (const key of Object.keys(merged)) DATA[key] = merged[key];
}

export class Assets {
  constructor() {
    this.textures = null;
    this.palette = null;
    this.clips = null;
    this.mesh = null;
    this.logos = new Map();
    this.svgs = new Map();
    this.config = { loaded: [], failed: [] };
    this.progress = 0;
    this.steps = [];
  }

  async init(onProgress = () => {}) {
    const report = (label, value) => {
      this.progress = Math.min(1, value);
      onProgress(label, this.progress);
    };
    report('Lendo configurações .sub15', 0.02);
    await this.loadSub15();
    report('Carregando texturas SVG', 0.08);
    this.textures = new SVGTextures({ anisotropy: 2 });
    await this.textures.loadAll((done, total, name) => {
      report(`Textura ${name}`, 0.08 + (done / Math.max(1, total)) * 0.32);
    });
    this.mesh = new MeshFactory(this.textures, { anisotropy: 2 });
    report('Lendo paleta', 0.44);
    this.palette = new SVGPalette();
    await this.palette.load('src/designer/paleta.svg');
    report('Lendo animações SVG', 0.52);
    this.clips = await loadAnimatorClips();
    report('Preparando letreiros', 0.65);
    await this.prepareSigns();
    report('Carregando logos 3D', 0.76);
    await this.loadLogos();
    report('Pronto', 1);
    return this;
  }

  async loadSub15() {
    const indexUrl = 'src/config/index.sub15';
    let order = [];
    try {
      const res = await fetch(indexUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const index = await res.json();
      order = Array.isArray(index.ordem) ? index.ordem : [];
      this.index = index;
    } catch (e) {
      this.config.failed.push(indexUrl);
      order = [
        'src/config/jogo.sub15', 'src/config/audio.sub15', 'src/config/cidades.sub15',
        'src/modelos/personagens.sub15', 'src/modelos/carros.sub15', 'src/modelos/itens.sub15',
        'src/designer/paletas.sub15', 'src/designer/interface.sub15'
      ];
    }
    await Promise.all(order.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        mergeIntoData(json);
        this.config.loaded.push(url);
      } catch (e) {
        this.config.failed.push(url);
      }
    }));
    this.config.loaded.sort();
    return this.config;
  }

  async prepareSigns() {
    const signs = [];
    for (const c of DATA.cidades || []) signs.push({ text: c.nome, color: c.cores?.neon || '#ff2d95', color2: '#00e5ff', sub: c.tema?.toUpperCase() });
    for (const v of DATA.venues || []) signs.push({ text: v.nome, color: v.cor, color2: v.cor2, sub: v.tipo === 'frevo' ? 'FREVO' : 'BAILE FUNK' });
    signs.push(
      { text: 'MERCADO DA VILA', color: '#ffd166', color2: '#38b000', sub: 'BEBIDAS • GELO • COMIDA' },
      { text: 'GARAGEM', color: '#00e5ff', color2: '#7b2ff7', sub: 'CARROS DE SOM' },
      { text: 'DISTRIBUIDORA', color: '#ff9f1c', color2: '#ff2d95', sub: 'TRABALHO • ENTREGAS' },
      { text: 'CASA DA VILA', color: '#ff2d95', color2: '#ffd166', sub: 'RESENHA • DESCANSO' },
      { text: 'PONTO DE ENTREGA', color: '#38b000', color2: '#ffd166', sub: 'ENTREGAS' },
      { text: 'PALCO', color: '#ff2d95', color2: '#00e5ff', sub: 'UP UP UP' },
      { text: 'BAR', color: '#ffd166', color2: '#ff5d5d', sub: 'DRINKS' }
    );
    await this.textures.prepareSigns(signs);
  }

  async loadLogos() {
    const files = {
      principal: 'src/designer/logo.svg',
      estrela: 'src/designer/logo_estrela.svg',
      nota: 'src/designer/logo_nota.svg',
      onda: 'src/designer/logo_onda.svg',
      sombrinha: 'src/designer/logo_sombrinha.svg'
    };
    await Promise.all(Object.entries(files).map(async ([key, url]) => {
      const text = await this.textures.loadSVGText(url);
      if (text) this.logos.set(key, text);
    }));
  }

  sign(text, color, color2, sub) { return this.textures.getSign(text, color, color2, sub); }
}

export const assets = new Assets();
