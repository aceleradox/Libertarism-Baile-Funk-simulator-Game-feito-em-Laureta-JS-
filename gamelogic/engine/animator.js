/* ============================================================
   ANIMATOR SVG
   Animações são curvas SVG (paths). Cada path vira um canal
   (hipY, hipRoll, torsoRoll, headRoll, armL, armR, legL, legR,
   bounce) amostrado no tempo. Sem keyframes em JS.
   ============================================================ */

const SVG_NS = 'http://www.w3.org/2000/svg';
const CLIP_FILES = {
  idle: 'src/animator/idle.svg',
  danca_funk: 'src/animator/danca_funk.svg',
  danca_frevo: 'src/animator/danca_frevo.svg',
  andar: 'src/animator/andar.svg'
};
const CHANNELS = ['hipY', 'hipRoll', 'torsoRoll', 'headRoll', 'armL', 'armR', 'legL', 'legR', 'bounce'];

function runtimeSvg() {
  let svg = document.getElementById('__svg_anim_runtime');
  if (!svg) {
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.id = '__svg_anim_runtime';
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:0;height:0;overflow:hidden;pointer-events:none;';
    document.body.appendChild(svg);
  }
  return svg;
}

function fallbackClip(name) {
  const amp = name === 'idle' ? 0.35 : 1;
  return {
    name,
    source: 'fallback',
    sample(t) {
      const p = t * Math.PI * 2;
      return {
        hipY: Math.sin(p) * 0.35 * amp,
        hipRoll: Math.sin(p) * 0.8 * amp,
        torsoRoll: Math.sin(p + 0.8) * 0.5 * amp,
        headRoll: Math.sin(p + 1.2) * 0.4 * amp,
        armL: Math.sin(p + 0.5) * 0.9 * amp,
        armR: Math.sin(p + Math.PI + 0.5) * 0.9 * amp,
        legL: Math.sin(p + 0.4) * 0.6 * amp,
        legR: Math.sin(p + Math.PI + 0.4) * 0.6 * amp,
        bounce: Math.abs(Math.sin(p)) * 1.2 * amp
      };
    }
  };
}

function parseClip(name, svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('SVG inválido');
  const runtime = runtimeSvg();
  const paths = {};
  for (const node of doc.querySelectorAll('path[id]')) {
    const id = node.getAttribute('id');
    const d = node.getAttribute('d');
    if (!d) continue;
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    runtime.appendChild(p);
    let len = 0;
    try { len = p.getTotalLength(); } catch (_) {}
    if (len > 0) paths[id] = { el: p, len };
  }
  if (!Object.keys(paths).length) throw new Error('SVG sem paths');
  return {
    name,
    source: 'svg',
    paths,
    sample(t) {
      const out = {};
      const u = ((t % 1) + 1) % 1;
      for (const id of Object.keys(paths)) {
        const { el, len } = paths[id];
        const pt = el.getPointAtLength(u * len);
        out[id] = (50 - pt.y) / 50;
      }
      for (const c of CHANNELS) if (out[c] == null) out[c] = 0;
      return out;
    }
  };
}

export async function loadAnimatorClips(files = CLIP_FILES) {
  const clips = {};
  await Promise.all(Object.entries(files).map(async ([name, url]) => {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      clips[name] = parseClip(name, await res.text());
    } catch (e) {
      console.warn('Animator SVG falhou:', name, e.message);
      clips[name] = fallbackClip(name);
    }
  }));
  return clips;
}

export class SVGAnimator {
  constructor(rig, clips, clipName = 'idle') {
    this.rig = rig;
    this.clips = clips || {};
    this.time = Math.random();
    this.speed = 1;
    this.intensity = 0.4;
    this.clipName = clipName;
    this.base = {};
    for (const k of ['hips', 'torso', 'head', 'armL', 'armR', 'legL', 'legR']) {
      const part = rig[k];
      if (!part) continue;
      this.base[k] = {
        py: part.position.y,
        rx: part.rotation.x,
        ry: part.rotation.y,
        rz: part.rotation.z
      };
    }
  }

  setClip(name) {
    if (name === this.clipName) return;
    this.clipName = name;
    this.time = 0;
  }

  update(dt, { speed = 1, intensity = 0.5 } = {}) {
    const clip = this.clips[this.clipName] || this.clips.idle || fallbackClip('idle');
    this.time += dt * speed * 0.8;
    this.speed = speed;
    this.intensity = intensity;
    const v = clip.sample(this.time);
    const I = intensity;
    const { hips, torso, head, armL, armR, legL, legR } = this.rig;
    const b = this.base;
    if (hips && b.hips) {
      hips.position.y = b.hips.py + (v.bounce || 0) * 0.028 * I + (v.hipY || 0) * 0.014 * I;
      hips.rotation.z = b.hips.rz + (v.hipRoll || 0) * 0.10 * I;
      hips.rotation.x = b.hips.rx + (v.hipY || 0) * 0.02 * I;
    }
    if (torso && b.torso) {
      torso.rotation.z = b.torso.rz + (v.torsoRoll || 0) * 0.07 * I;
      torso.rotation.x = b.torso.rx + (v.bounce || 0) * 0.008 * I;
    }
    if (head && b.head) {
      head.rotation.z = b.head.rz + (v.headRoll || 0) * 0.06 * I;
      head.rotation.y = b.head.ry + (v.hipRoll || 0) * 0.10 * I;
    }
    if (armL && b.armL) {
      armL.rotation.x = b.armL.rx + (v.armL || 0) * 0.65 * I;
      armL.rotation.z = b.armL.rz + (v.armL || 0) * 0.18 * I;
    }
    if (armR && b.armR) {
      armR.rotation.x = b.armR.rx + (v.armR || 0) * 0.65 * I;
      armR.rotation.z = b.armR.rz - (v.armR || 0) * 0.18 * I;
    }
    if (legL && b.legL) legL.rotation.x = b.legL.rx + (v.legL || 0) * 0.38 * I;
    if (legR && b.legR) legR.rotation.x = b.legR.rx + (v.legR || 0) * 0.38 * I;
  }
}
