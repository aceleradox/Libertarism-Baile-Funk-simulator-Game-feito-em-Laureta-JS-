import { DATA } from '../data.js';

export class SVGPalette {
  constructor() {
    this.palettes = { ...DATA.paletas };
    this.loadedFromSVG = false;
  }

  async load(url = 'src/designer/paleta.svg') {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      const text = await res.text();
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      const groups = [...doc.querySelectorAll('g[id]')];
      for (const g of groups) {
        const p = {};
        for (const rect of g.querySelectorAll('[data-cor]')) {
          const key = rect.getAttribute('data-cor');
          const fill = rect.getAttribute('fill');
          if (key && fill) p[key] = fill;
        }
        if (Object.keys(p).length) this.palettes[g.id] = { ...(this.palettes[g.id] || {}), ...p };
      }
      this.loadedFromSVG = groups.length > 0;
    } catch (e) {
      console.warn('Paleta SVG não carregou, usando fallback.', e);
    }
    return this;
  }

  get(name = 'funk') {
    return this.palettes[name] || this.palettes.funk;
  }

  cssVars(name = 'funk') {
    const p = this.get(name);
    return `--p1:${p.primaria};--p2:${p.secundaria};--p3:${p.destaque};--dark:${p.escura};--light:${p.clara};`;
  }
}
