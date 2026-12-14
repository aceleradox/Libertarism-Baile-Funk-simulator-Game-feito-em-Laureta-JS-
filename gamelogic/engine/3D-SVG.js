/* ============================================================
   3D-SVG.js
   Converte formas SVG em malhas 3D (extrusão), gera texturas de
   letreiros via SVG e monta letreiros neon. É a ponte oficial
   entre os assets SVG e o mundo Three.js.
   ============================================================ */
import * as THREE from 'three';
import { SVGLoader } from '../../src/vendor/SVGLoader.js';

const textureCache = new Map();
const loader = new THREE.TextureLoader();

export async function carregarSVG(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } catch (e) {
    console.warn('3D-SVG: falha ao carregar', url, e);
    return '';
  }
}

export function criarTexturaSVGString(svg, { anisotropy = 1, cache = true } = {}) {
  if (!svg) return Promise.resolve(null);
  const key = `${anisotropy}|${svg}`;
  if (cache && textureCache.has(key)) return Promise.resolve(textureCache.get(key));
  return new Promise((resolve) => {
    const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    loader.load(uri, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisotropy;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      if (cache) textureCache.set(key, tex);
      resolve(tex);
    }, undefined, (err) => {
      console.warn('3D-SVG: textura SVG falhou', err);
      resolve(null);
    });
  });
}

export function svgParaGeometrias(svgText, { depth = 6, bevel = false } = {}) {
  if (!svgText) return [];
  const data = new SVGLoader().parse(svgText);
  const out = [];
  for (const path of data.paths) {
    let shapes = [];
    try { shapes = SVGLoader.createShapes(path); } catch (_) { continue; }
    for (const shape of shapes) {
      try {
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: bevel,
          bevelSize: bevel ? 1 : 0,
          bevelThickness: bevel ? 1 : 0,
          bevelSegments: 1,
          curveSegments: 8
        });
        geo.computeVertexNormals();
        out.push(geo);
      } catch (_) { /* forma inválida */ }
    }
  }
  return out;
}

/**
 * Cria um Group 3D a partir de um SVG (paths viram extrusão).
 * @param {string} svgText
 * @param {{scale?:number, depth?:number, color?:string, emissive?:string, neon?:boolean,
 *          center?:boolean, rotation?:[number,number,number], position?:[number,number,number],
 *          doubleSide?:boolean}} opts
 */
export function criar3DFromSVG(svgText, opts = {}) {
  const {
    scale = 0.02, depth = 6, color = '#ff2d95', emissive = color,
    neon = true, center = true, rotation = [0, 0, 0], position = [0, 0, 0], doubleSide = false
  } = opts;
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  const mat = neon
    ? new THREE.MeshBasicMaterial({ color, toneMapped: false, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })
    : new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: 0.7, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide });
  const geos = svgParaGeometrias(svgText, { depth });
  for (const geo of geos) {
    const m = new THREE.Mesh(geo, mat);
    inner.add(m);
  }
  inner.scale.set(scale, -scale, scale);
  if (center && geos.length) {
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const c = box.getCenter(new THREE.Vector3());
    inner.position.sub(c);
  }
  outer.add(inner);
  outer.position.set(...position);
  outer.rotation.set(...rotation);
  outer.userData.svg3d = true;
  outer.userData.material = mat;
  return outer;
}

export function textoSVG(text, { color = '#ff2d95', color2 = '#00e5ff', sub = '', subColor = '#ffffff' } = {}) {
  const safe = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const size = Math.max(26, Math.min(64, Math.floor(760 / Math.max(4, text.length))));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="256" viewBox="0 0 1024 256">
  <defs><filter id="g" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color2}"/></linearGradient></defs>
  <g font-family="Arial Black, Impact, sans-serif" text-anchor="middle">
    <text x="512" y="130" font-size="${size}" letter-spacing="4" fill="none" stroke="${color2}" stroke-width="8" opacity=".35" filter="url(#g)">${safe}</text>
    <text x="512" y="130" font-size="${size}" letter-spacing="4" fill="${color}" stroke="#fff" stroke-width="1.2" filter="url(#g)">${safe}</text>
    ${sub ? `<text x="512" y="196" font-size="20" letter-spacing="8" fill="${subColor}" opacity=".92">${String(sub).replace(/</g, '')}</text>` : ''}
    <rect x="180" y="${sub ? 214 : 168}" width="664" height="3" fill="url(#l)" opacity=".85"/>
  </g></svg>`;
}

export function criarLetreiroNeon(text, opts = {}) {
  const {
    texture = null, color = '#ff2d95', color2 = '#00e5ff', sub = '',
    width = 8, height = 2, backing = true, position = [0, 0, 0], rotation = [0, 0, 0]
  } = opts;
  const group = new THREE.Group();
  group.position.set(...position);
  group.rotation.set(...rotation);

  if (backing) {
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.25, height + 0.25, 0.16),
      new THREE.MeshLambertMaterial({ color: 0x0b0812 })
    );
    back.position.z = -0.12;
    group.add(back);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.4, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false })
    );
    frame.position.set(0, -height / 2 - 0.2, 0.02);
    group.add(frame);
  }

  const mapper = (tex) => {
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, toneMapped: false, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.NormalBlending
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    plane.position.z = 0.02;
    group.add(plane);

    const glowMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.22, toneMapped: false,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.06, height * 1.12), glowMat);
    glow.position.z = 0.04;
    group.add(glow);
    group.userData.neon = { mat, glowMat, phase: Math.random() * Math.PI * 2 };
  };

  if (texture) mapper(texture);
  else {
    criarTexturaSVGString(textoSVG(text, { color, color2, sub })).then((tex) => { if (tex) mapper(tex); });
  }
  group.userData.letreiro = true;
  return group;
}

export function criarLogoNoChao(svgText, opts = {}) {
  return criar3DFromSVG(svgText, { ...opts, rotation: [-Math.PI / 2, 0, 0], depth: opts.depth || 2 });
}

export function liberarCacheTexturasSVG() {
  for (const t of textureCache.values()) t.dispose();
  textureCache.clear();
}
