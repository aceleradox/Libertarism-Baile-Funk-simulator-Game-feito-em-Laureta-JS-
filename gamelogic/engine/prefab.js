import * as THREE from 'three';
import { SVGAnimator } from './animator.js';
import { criar3DFromSVG, criarLetreiroNeon } from './3D-SVG.js';

/* ============================================================
   PREFAB.JS
   Registro de prefabs no estilo Unity. Modelos são montados com
   primitivas arredondadas (nada de boneco quadrado) e reutilizam
   geometria/materiais via MeshFactory.
   ============================================================ */
let CTX = null;
const shadowGeo = new THREE.CircleGeometry(0.52, 16);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });

export class PrefabRegistry {
  constructor() { this.map = new Map(); }
  register(id, builder) { this.map.set(id, builder); return this; }
  create(id, opts = {}) {
    const b = this.map.get(id);
    if (!b) throw new Error(`Prefab desconhecido: ${id}`);
    return b(CTX, opts);
  }
  has(id) { return this.map.has(id); }
}

export const Prefabs = new PrefabRegistry();

export function setupPrefabs(ctx) {
  CTX = ctx;
  Prefabs
    .register('mulher', (c, o) => buildCharacter(c, { ...o.profile, ...o.overrides }, false, o))
    .register('homem', (c, o) => buildCharacter(c, { ...o.profile, ...o.overrides }, true, o))
    .register('jogador', (c, o) => buildCharacter(c, o.profile, o.profile.sexo === 'm', o))
    .register('carro', (c, o) => buildCar(c, o.def, o))
    .register('caixaSom', (c, o) => buildSpeakerTower(c, o))
    .register('poste', (c, o) => buildPoste(c, o))
    .register('palmeira', (c, o) => buildPalmeira(c, o))
    .register('arvore', (c, o) => buildArvore(c, o))
    .register('banco', (c, o) => buildBanco(c, o))
    .register('umbrella', (c, o) => buildUmbrella(c, o))
    .register('discoBall', (c, o) => buildDiscoBall(c, o))
    .register('mesa', (c, o) => buildMesa(c, o))
    .register('cone', (c, o) => buildCone(c, o))
    .register('letreiro', (c, o) => buildSign(c, o))
    .register('logo3d', (c, o) => buildLogo3D(c, o));
  return Prefabs;
}

/* ----------------------------- PERSONAGENS ----------------------------- */
export function buildCharacter(ctx, profile = {}, isMale = false, opts = {}) {
  const m = ctx.mesh;
  const root = new THREE.Group();
  root.name = `personagem:${profile.nome || profile.id || 'npc'}`;
  const k = Math.max(0.86, Math.min(1.13, (profile.altura || 1.7) / 1.7));
  root.scale.setScalar(k);

  const skin = profile.pele || '#d9a066';
  const outfit = profile.roupa || (isMale ? '#242038' : '#ff2d95');
  const hairColor = profile.corCabelo || '#2b1a12';
  const outfitType = profile.roupaTipo || (isMale ? 'camiseta' : 'cropped');
  const darkOutfit = shade(outfit, -0.34);
  const skinShade = shade(skin, -0.14);
  const isDress = outfitType === 'vestido' && !isMale;
  const isCropped = outfitType === 'cropped' && !isMale;
  const pants = darkOutfit;
  const chestColor = isCropped ? skin : outfit;
  const sleeved = isMale || outfitType === 'camiseta';
  const shoeColor = isMale ? '#1a1a22' : '#f4ece0';
  const legColor = (isDress || isCropped) ? skin : pants;

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // ---- ESQUELETO HUMANO -------------------------------------------------
  // Pivôs nas articulações: quadril, coluna, pescoço/cabeça, ombros e
  // quadris das pernas. O animador SVG rotaciona estes grupos, então cada
  // um nasce na junta correta para o movimento parecer natural.
  const hips = new THREE.Group(); hips.name = 'hips'; hips.position.y = 0.94; root.add(hips);
  const torso = new THREE.Group(); torso.name = 'spine'; torso.position.y = 0.08; hips.add(torso);
  const head = new THREE.Group(); head.name = 'head'; head.position.y = 0.5; torso.add(head);
  const legOffset = isMale ? 0.098 : 0.092;
  const legL = new THREE.Group(); legL.name = 'legL'; legL.position.set(-legOffset, -0.04, 0); hips.add(legL);
  const legR = new THREE.Group(); legR.name = 'legR'; legR.position.set(legOffset, -0.04, 0); hips.add(legR);
  const shoulderX = isMale ? 0.205 : 0.168;
  const armL = new THREE.Group(); armL.name = 'armL'; armL.position.set(-shoulderX, 0.38, 0); torso.add(armL);
  const armR = new THREE.Group(); armR.name = 'armR'; armR.position.set(shoulderX, 0.38, 0); torso.add(armR);

  // Pelve: mais estreita no homem, mais larga na mulher.
  const pelvis = m.sphere(
    isMale ? [0.15, 0.108, 0.116] : [0.161, 0.115, 0.128],
    { color: isDress ? outfit : pants },
    { position: [0, -0.03, 0] }
  );
  hips.add(pelvis);

  // Pernas: coxa, joelho, canela, tornozelo e pé (pivô no quadril).
  const thighR = isMale ? 0.086 : 0.076;
  for (const g of [legL, legR]) {
    g.add(m.capsule(thighR, 0.26, 8, 3, { color: legColor }, { position: [0, -0.21, 0] }));
    g.add(m.sphere([thighR * 0.96, 0.072, thighR * 0.94], { color: legColor }, { position: [0, -0.43, 0] }, true));
    const shin = m.capsule(thighR * 0.7, 0.27, 8, 3, { color: legColor }, { position: [0, -0.62, 0] });
    shin.scale.z = 0.94;
    g.add(shin);
    g.add(m.sphere([0.052, 0.056, 0.05], { color: skin }, { position: [0, -0.805, 0] }, true));
    g.add(m.box(0.108, 0.06, 0.24, { color: shoeColor }, { position: [0, -0.85, 0.05] }));
    g.add(m.sphere([0.05, 0.036, 0.06], { color: shoeColor }, { position: [0, -0.848, 0.165] }, true));
  }

  // ---- TRONCO: cintura afinada, tórax e cintura escapular (ombros) ----
  const waist = m.cylinder(isMale ? 0.15 : 0.134, isMale ? 0.14 : 0.124, 0.2, 10, { color: chestColor }, { position: [0, 0.04, 0] });
  waist.scale.z = 0.76; torso.add(waist);
  const chest = m.cylinder(isMale ? 0.185 : 0.16, isMale ? 0.15 : 0.135, 0.28, 10, { color: chestColor }, { position: [0, 0.245, 0] });
  chest.scale.z = isMale ? 0.82 : 0.76; torso.add(chest);
  const collar = m.sphere(isMale ? [0.215, 0.06, 0.115] : [0.175, 0.058, 0.108], { color: chestColor }, { position: [0, 0.4, 0] }, true);
  torso.add(collar);

  if (!isMale) {
    for (const side of [-1, 1]) {
      torso.add(m.sphere([0.052, 0.05, 0.047], { color: chestColor }, { position: [side * 0.062, 0.33, 0.05] }, true));
    }
  }

  // ---- ROUPA por tipo (encaixada no corpo, sem flutuar) ----
  if (isCropped) {
    const top = m.cylinder(0.148, 0.14, 0.19, 10, { color: outfit }, { position: [0, 0.43, 0] });
    top.scale.z = 0.78; torso.add(top);
    const shorts = m.cylinder(0.168, 0.18, 0.2, 10, { color: outfit }, { position: [0, -0.16, 0] });
    shorts.scale.z = 0.84; hips.add(shorts);
  } else if (isDress) {
    const bodice = m.cylinder(0.158, 0.15, 0.32, 10, { color: outfit }, { position: [0, 0.26, 0] });
    bodice.scale.z = 0.78; torso.add(bodice);
    const skirt = m.cylinder(0.15, 0.285, 0.42, 12, { color: outfit }, { position: [0, -0.2, 0] });
    skirt.scale.z = 0.92; hips.add(skirt);
  } else if (outfitType === 'macacao' || outfitType === 'macacão') {
    const top = m.cylinder(0.17, 0.182, 0.34, 10, { color: outfit }, { position: [0, 0.24, 0] });
    top.scale.z = 0.8; torso.add(top);
    const shorts = m.cylinder(0.172, 0.186, 0.24, 10, { color: outfit }, { position: [0, -0.16, 0] });
    shorts.scale.z = 0.82; hips.add(shorts);
  } else {
    const shirt = m.cylinder(isMale ? 0.19 : 0.162, isMale ? 0.152 : 0.136, 0.42, 10, { color: outfit }, { position: [0, 0.21, 0] });
    shirt.scale.z = isMale ? 0.82 : 0.76; torso.add(shirt);
    const neckTrim = m.torus(0.052, 0.012, 6, 12, { color: darkOutfit }, { position: [0, 0.42, 0], rotation: [Math.PI / 2, 0, 0] });
    neckTrim.scale.z = 0.8; torso.add(neckTrim);
    const hipWear = m.cylinder(isMale ? 0.152 : 0.148, isMale ? 0.162 : 0.158, 0.22, 10, { color: pants }, { position: [0, -0.16, 0] });
    hipWear.scale.z = 0.84; hips.add(hipWear);
  }

  // ---- BRAÇOS: ombro, cotovelo, antebraço e mão (pivô no ombro) ----
  const armRadius = isMale ? 0.053 : 0.045;
  const armColor = sleeved ? outfit : skin;
  const shoulderTilt = isMale ? 0.06 : 0.09;
  for (const [g, side] of [[armL, -1], [armR, 1]]) {
    g.add(m.sphere([armRadius * 1.18, armRadius * 1.18, armRadius * 1.15], { color: armColor }, { position: [0, -0.005, 0] }, true));
    g.add(m.capsule(armRadius, 0.2, 8, 3, { color: armColor }, { position: [0, -0.16, 0] }));
    g.add(m.sphere([armRadius * 0.88, 0.048, armRadius * 0.88], { color: skin }, { position: [0, -0.3, 0] }, true));
    g.add(m.capsule(armRadius * 0.82, 0.16, 8, 3, { color: skin }, { position: [0, -0.42, 0] }));
    g.add(m.sphere([0.045, 0.058, 0.026], { color: skin }, { position: [0, -0.55, 0] }, true));
    g.rotation.z = side * shoulderTilt;
  }

  // ---- PESCOÇO ----
  torso.add(m.cylinder(0.048, 0.06, 0.1, 8, { color: skin }, { position: [0, 0.46, 0] }));

  // ---- CABEÇA: crânio, maxilar e queixo (crânio ~0,21 m, ~7,5 cabeças) ----
  head.add(m.sphere([0.084, 0.104, 0.092], { color: skin }, { position: [0, 0.12, 0.004] }));
  head.add(m.sphere([0.075, 0.062, 0.078], { color: skin }, { position: [0, 0.055, 0.02] }));
  head.add(m.sphere([0.042, 0.03, 0.036], { color: skin }, { position: [0, 0.026, 0.058] }, true));
  for (const side of [-1, 1]) {
    head.add(m.sphere([0.05, 0.05, 0.032], { color: skinShade }, { position: [side * 0.05, 0.075, 0.052] }, true));
    head.add(m.sphere([0.018, 0.036, 0.028], { color: skin }, { position: [side * 0.083, 0.115, -0.004] }, true));
  }

  // Olhos (esclera, íris, pupila), sobrancelhas, nariz e boca
  for (const side of [-1, 1]) {
    head.add(m.sphere([0.022, 0.02, 0.012], { color: '#f5f0e8', basic: true }, { position: [side * 0.033, 0.128, 0.072] }, true));
    head.add(m.sphere([0.011, 0.011, 0.008], { color: '#3b2416', basic: true }, { position: [side * 0.034, 0.126, 0.082] }, true));
    head.add(m.sphere([0.005, 0.005, 0.004], { color: '#100c0a', basic: true }, { position: [side * 0.034, 0.126, 0.088] }, true));
    head.add(m.box(0.036, 0.008, 0.01, { color: hairColor }, { position: [side * 0.034, 0.16, 0.08], rotation: [0, 0, side * -0.16] }));
  }
  head.add(m.capsule(0.009, 0.03, 6, 2, { color: skin }, { position: [0, 0.1, 0.086], rotation: [0.5, 0, 0] }));
  head.add(m.sphere([0.016, 0.014, 0.017], { color: skin }, { position: [0, 0.082, 0.094] }, true));
  head.add(m.sphere([0.03, 0.013, 0.016], { color: '#9d3a4a' }, { position: [0, 0.05, 0.082] }, true));
  head.add(m.sphere([0.024, 0.01, 0.013], { color: shade('#9d3a4a', -0.08) }, { position: [0, 0.038, 0.08] }, true));

  // cabelo
  hairMeshes(m, head, profile.cabelo || (isMale ? 'curto' : 'liso'), hairColor, isMale);

  // brincos (algumas personagens)
  if (!isMale && (profile.cabelo === 'liso' || profile.cabelo === 'preso' || profile.cabelo === 'cacheado')) {
    for (const side of [-1, 1]) {
      const ring = m.torus(0.02, 0.005, 6, 10, { color: '#ffd166', basic: true }, { position: [side * 0.088, 0.1, 0.006], rotation: [Math.PI / 2, 0, 0] });
      head.add(ring);
    }
  }

  const rig = {
    root, hips, torso, head, armL, armR, legL, legR,
    pelvis, chest
  };
  root.userData.rig = rig;
  root.userData.profile = profile;
  root.userData.isMale = isMale;
  root.userData.animator = new SVGAnimator(rig, ctx.clips, 'idle');
  root.userData.animator.update(0, { speed: 1, intensity: 0.3 });
  root.userData.eyeHeight = 1.55 * k;
  root.userData.height = 1.74 * k;
  root.userData.shadow = shadow;

  if (opts.castShadow) m.setShadows(root, true, false);
  return root;
}

function hairMeshes(m, head, style, color, isMale) {
  const dark = shade(color, -0.12);
  // Calota fina acompanhando o crânio (sem invadir o rosto).
  const cap = m.sphere([0.089, 0.06, 0.093], { color }, { position: [0, 0.175, -0.004] }, true);
  head.add(cap);

  if (style === 'liso') {
    const back = m.sphere([0.082, 0.168, 0.042], { color }, { position: [0, 0.05, -0.048] }, true);
    head.add(back);
    for (const side of [-1, 1]) {
      const strand = m.sphere([0.032, 0.14, 0.03], { color }, { position: [side * 0.086, 0.045, -0.01] }, true);
      head.add(strand);
    }
  } else if (style === 'cacheado') {
    const curls = [
      [-0.075, 0.195, -0.005], [0.075, 0.195, -0.005], [0, 0.212, -0.02],
      [-0.08, 0.165, -0.04], [0.08, 0.165, -0.04], [-0.055, 0.215, 0.035],
      [0.055, 0.215, 0.035], [0, 0.185, 0.058], [-0.078, 0.12, -0.06],
      [0.078, 0.12, -0.06], [0, 0.115, -0.074], [-0.086, 0.13, 0.01], [0.086, 0.13, 0.01]
    ];
    curls.forEach(([x, y, z], i) => {
      head.add(m.sphere([0.038, 0.038, 0.038], { color: i % 2 ? color : dark }, { position: [x, y, z] }, true));
    });
  } else if (style === 'preso') {
    head.add(m.sphere([0.052, 0.048, 0.052], { color }, { position: [0, 0.205, -0.09] }));
    head.add(m.sphere([0.078, 0.12, 0.04], { color }, { position: [0, 0.11, -0.055] }, true));
  } else if (style === 'trancas') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const braid = m.capsule(0.017, 0.28 + i * 0.02, 6, 2, { color: i % 2 ? dark : color }, {
          position: [side * (0.078 + i * 0.01), -0.03 - i * 0.01, -0.055 - i * 0.018],
          rotation: [0.14, 0, side * 0.06]
        });
        head.add(braid);
      }
    }
    head.add(m.sphere([0.062, 0.03, 0.06], { color }, { position: [0, 0.195, -0.02] }, true));
  } else {
    // Curto: franja discreta (não tampa os olhos).
    const fringe = m.sphere([0.088, 0.036, 0.052], { color }, { position: [0, 0.198, 0.04] }, true);
    head.add(fringe);
    if (!isMale) {
      head.add(m.sphere([0.03, 0.1, 0.04], { color }, { position: [0.084, 0.12, -0.01] }, true));
    }
  }
}

/* ------------------------------- CARROS ------------------------------- */
export function buildCar(ctx, def, opts = {}) {
  const m = ctx.mesh;
  const root = new THREE.Group();
  root.name = `carro:${def.nome}`;
  const color = def.cor || '#e63946';
  const color2 = def.cor2 || shade(color, -0.3);
  const color3 = shade(color, -0.55);
  const neon = def.neon || '#ff2d95';
  const type = def.tipo || 'hatch';

  const dims = {
    hatch: { len: 3.75, bodyH: 0.46, bodyY: 0.58, cabW: 1.6, cabH: 0.56, cabL: 2.0, cabZ: -0.28, roofY: 1.2, nose: 0.5, trunk: 0.3, wheelZ: [1.28, -1.22] },
    sedan: { len: 4.4, bodyH: 0.48, bodyY: 0.6, cabW: 1.66, cabH: 0.58, cabL: 2.15, cabZ: -0.08, roofY: 1.24, nose: 0.78, trunk: 0.95, wheelZ: [1.55, -1.5] },
    pickup: { len: 4.7, bodyH: 0.5, bodyY: 0.66, cabW: 1.72, cabH: 0.6, cabL: 1.5, cabZ: 0.65, roofY: 1.32, nose: 0.85, trunk: 0.0, wheelZ: [1.65, -1.5], bed: 1.9 },
    coupe: { len: 4.2, bodyH: 0.38, bodyY: 0.52, cabW: 1.62, cabH: 0.44, cabL: 1.85, cabZ: -0.22, roofY: 1.04, nose: 0.72, trunk: 0.55, wheelZ: [1.5, -1.4] },
    van: { len: 4.9, bodyH: 0.95, bodyY: 0.86, cabW: 1.82, cabH: 0.9, cabL: 3.5, cabZ: -0.1, roofY: 1.86, nose: 0.55, trunk: 0.0, wheelZ: [1.7, -1.6] },
    suv: { len: 4.55, bodyH: 0.66, bodyY: 0.76, cabW: 1.78, cabH: 0.72, cabL: 2.65, cabZ: -0.15, roofY: 1.54, nose: 0.72, trunk: 0.4, wheelZ: [1.6, -1.55] },
    sport: { len: 4.3, bodyH: 0.34, bodyY: 0.5, cabW: 1.6, cabH: 0.4, cabL: 1.72, cabZ: -0.15, roofY: 0.96, nose: 0.95, trunk: 0.45, wheelZ: [1.55, -1.45], spoiler: true }
  }[type] || { len: 4.1, bodyH: 0.48, bodyY: 0.6, cabW: 1.62, cabH: 0.54, cabL: 2.05, cabZ: -0.1, roofY: 1.2, nose: 0.72, trunk: 0.55, wheelZ: [1.5, -1.4] };

  const w = 1.9;
  const floorY = 0.36;

  // corpo inferior
  root.add(m.box(w, dims.bodyH, dims.len, { color }, { position: [0, dims.bodyY, 0] }));
  root.add(m.box(w + 0.05, 0.2, dims.len - 0.5, { color: color2 }, { position: [0, dims.bodyY - dims.bodyH / 2 + 0.08, 0] }));
  // capô
  root.add(m.box(w - 0.24, 0.12, dims.nose, { color }, { position: [0, dims.bodyY + dims.bodyH / 2, dims.len / 2 - dims.nose / 2 - 0.04] }));
  // mala
  if (dims.trunk > 0.15) root.add(m.box(w - 0.28, 0.12, dims.trunk, { color }, { position: [0, dims.bodyY + dims.bodyH / 2, -dims.len / 2 + dims.trunk / 2 + 0.04] }));

  // cabine
  root.add(m.box(dims.cabW, dims.cabH, dims.cabL, { color: shade(color, -0.04) }, { position: [0, dims.roofY - dims.cabH / 2 + 0.02, dims.cabZ] }));
  const glassMat = { color: '#0c1a24', opacity: 0.72, transparent: true };
  root.add(m.box(dims.cabW - 0.14, dims.cabH - 0.12, 0.04, glassMat, { position: [0, dims.roofY - 0.22, dims.cabZ + dims.cabL / 2 - 0.02], rotation: [-0.34, 0, 0] }));
  root.add(m.box(dims.cabW - 0.14, dims.cabH - 0.14, 0.04, glassMat, { position: [0, dims.roofY - 0.2, dims.cabZ - dims.cabL / 2 + 0.02], rotation: [0.3, 0, 0] }));
  for (const side of [-1, 1]) {
    root.add(m.box(0.03, dims.cabH - 0.16, dims.cabL - 0.32, glassMat, { position: [side * (dims.cabW / 2 + 0.01), dims.roofY - 0.2, dims.cabZ] }));
    root.add(m.box(0.06, dims.cabH - 0.12, 0.05, { color: color2 }, { position: [side * (dims.cabW / 2 + 0.004), dims.roofY - 0.18, dims.cabZ + dims.cabL / 2 - 0.3] }));
  }
  root.add(m.box(dims.cabW + 0.03, 0.06, dims.cabL - 0.12, { color }, { position: [0, dims.roofY + 0.02, dims.cabZ] }));

  // portas (vinco), maçanetas e retrovisores
  for (const side of [-1, 1]) {
    for (const dz of [dims.cabZ + dims.cabL / 2 - 0.12, dims.cabZ - dims.cabL / 2 + 0.12]) {
      root.add(m.box(0.02, dims.cabH + dims.bodyH - 0.42, 0.03, { color: color3 }, { position: [side * (w / 2 + 0.006), dims.bodyY + 0.06, dz] }));
    }
    root.add(m.box(0.11, 0.035, 0.02, { color: '#c8ccd2' }, { position: [side * (w / 2 + 0.02), dims.bodyY + 0.34, dims.cabZ + 0.12] }));
    root.add(m.box(0.15, 0.08, 0.05, { color: color2 }, { position: [side * (dims.cabW / 2 + 0.12), dims.roofY - 0.12, dims.cabZ + dims.cabL / 2 - 0.06] }));
  }

  // para-choques e placa
  root.add(m.box(w + 0.02, 0.22, 0.26, { color: color2 }, { position: [0, dims.bodyY - 0.14, dims.len / 2 + 0.02] }));
  root.add(m.box(w + 0.02, 0.22, 0.26, { color: color2 }, { position: [0, dims.bodyY - 0.14, -dims.len / 2 - 0.02] }));
  root.add(m.box(0.5, 0.16, 0.03, { color: '#e8eef3' }, { position: [0, dims.bodyY - 0.12, -dims.len / 2 - 0.16] }));

  // alargadores de paralama
  for (const side of [-1, 1]) for (const z of dims.wheelZ) {
    root.add(m.box(0.1, 0.26, 0.92, { color: color2 }, { position: [side * (w / 2 + 0.03), dims.bodyY + 0.04, z] }));
  }

  // faróis / lanternas / grade
  for (const side of [-1, 1]) {
    root.add(m.box(0.42, 0.16, 0.06, { color: '#fffbe8', basic: true }, { position: [side * 0.62, dims.bodyY + 0.06, dims.len / 2 + 0.04] }));
    root.add(m.box(0.36, 0.14, 0.05, { color: '#ff3b3b', basic: true }, { position: [side * 0.64, dims.bodyY + 0.04, -dims.len / 2 - 0.05] }));
  }
  root.add(m.box(0.9, 0.14, 0.05, { color: '#15151b' }, { position: [0, dims.bodyY - 0.05, dims.len / 2 + 0.05] }));

  // extras por tipo
  if (type === 'pickup') {
    const bedL = dims.bed || 1.9;
    for (const side of [-1, 1]) root.add(m.box(0.1, 0.42, bedL, { color: color2 }, { position: [side * (w / 2 - 0.05), dims.bodyY + 0.22, -dims.len / 2 + bedL / 2] }));
    root.add(m.box(w, 0.42, 0.1, { color: color2 }, { position: [0, dims.bodyY + 0.22, -dims.len / 2 + 0.06] }));
    root.add(m.box(w + 0.06, 0.06, bedL, { color: color3 }, { position: [0, dims.bodyY + 0.44, -dims.len / 2 + bedL / 2] }));
  } else if (type === 'van') {
    root.add(m.box(dims.cabW + 0.02, 0.16, dims.cabL, { color: shade(color, 0.05) }, { position: [0, dims.roofY + 0.12, dims.cabZ] }));
    for (const z of [0.9, -0.9]) root.add(m.box(1.4, 0.06, 0.08, { color: '#4a4458' }, { position: [0, dims.roofY + 0.24, z] }));
  } else if (type === 'suv') {
    for (const z of [0.7, -0.7]) root.add(m.box(1.5, 0.07, 0.09, { color: '#3a3546' }, { position: [0, dims.roofY + 0.08, z] }));
    root.add(m.box(w - 0.1, 0.1, 0.12, { color: color2 }, { position: [0, dims.bodyY + 0.1, -dims.len / 2 - 0.08] }));
  } else if (dims.spoiler || type === 'coupe' || type === 'sport') {
    root.add(m.box(1.5, 0.05, 0.3, { color: color2 }, { position: [0, dims.roofY - 0.02, -dims.len / 2 + 0.32] }));
    for (const side of [-1, 1]) root.add(m.box(0.06, 0.16, 0.1, { color: color3 }, { position: [side * 0.6, dims.roofY - 0.1, -dims.len / 2 + 0.32] }));
  }
  // escapamento
  root.add(m.cylinder(0.06, 0.07, 0.22, 8, { color: '#9aa0a6' }, { position: [type === 'sport' ? 0.5 : 0.6, dims.bodyY - 0.26, -dims.len / 2 - 0.12], rotation: [Math.PI / 2, 0, 0] }));

  // rodas
  const wheels = [];
  if (!ctx.tireGeo) {
    ctx.tireGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12);
    ctx.tireGeo.rotateZ(Math.PI / 2);
  }
  if (!ctx.rimGeo) {
    ctx.rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.25, 10);
    ctx.rimGeo.rotateZ(Math.PI / 2);
  }
  const tireMat = m.material({ color: '#111116' });
  const rimMat = m.material({ color: '#c8ccd2', basic: false });
  for (const x of [-1, 1]) for (const z of dims.wheelZ) {
    const wheel = new THREE.Group();
    wheel.position.set(x * (w / 2 - 0.02), floorY, z);
    wheel.add(new THREE.Mesh(ctx.tireGeo, tireMat));
    wheel.add(new THREE.Mesh(ctx.rimGeo, rimMat));
    wheels.push(wheel);
    root.add(wheel);
  }

  // neon underglow + fitas laterais
  const neonMats = [];
  const glowMat = m.material({ color: neon, basic: true, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  neonMats.push(glowMat);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, dims.len + 0.8), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.03;
  glow.renderOrder = 2;
  root.add(glow);
  for (const side of [-1, 1]) root.add(m.box(0.035, 0.055, dims.len - 0.4, { color: neon, basic: true }, { position: [side * (w / 2 + 0.03), dims.bodyY - 0.04, 0] }));
  root.add(m.box(w - 0.1, 0.05, 0.035, { color: neon, basic: true }, { position: [0, dims.bodyY - 0.04, dims.len / 2 + 0.02] }));

  // ===== sistema de som traseiro (paredão completo com neon piscante) =====
  const speakers = [];
  const n = Math.max(2, Math.min(10, def.speakers || 2));
  const board = new THREE.Group();
  const boardZ = -dims.len / 2 - 0.3;
  const cols = n <= 2 ? 2 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const cellW = (w - 0.5) / cols;
  const cellH = 0.48;
  const baseY = 0.6;
  const gridTop = baseY + (rows - 1) * cellH;
  const boardTop = gridTop + 0.34;
  const boardBot = 0.2;
  const boardCY = (boardTop + boardBot) / 2;
  const boardH = boardTop - boardBot;
  // tábua / parede
  board.add(m.box(w - 0.06, boardH, 0.22, { color: '#17151d' }, { position: [0, boardCY, boardZ] }));
  // alto-falantes em grade
  for (let i = 0; i < n; i++) {
    const sx = ((i % cols) - (cols - 1) / 2) * cellW;
    const sy = gridTop - Math.floor(i / cols) * cellH;
    const cone = m.cylinder(0.15, 0.15, 0.07, 12, { color: '#2a2833' }, { position: [sx, sy, boardZ - 0.16], rotation: [Math.PI / 2, 0, 0] });
    board.add(cone);
    board.add(m.cylinder(0.055, 0.055, 0.08, 8, { color: '#0e0d12' }, { position: [sx, sy, boardZ - 0.2], rotation: [Math.PI / 2, 0, 0] }));
    const ring = m.torus(0.16, 0.012, 6, 14, { color: neon, basic: true }, { position: [sx, sy, boardZ - 0.16] });
    board.add(ring);
    speakers.push({ cone, ring });
  }
  // subwoofers (se tiver grave)
  if (n >= 4) {
    for (const sx of [-0.5, 0.5]) {
      board.add(m.cylinder(0.25, 0.25, 0.09, 14, { color: '#1b1926' }, { position: [sx, 0.4, boardZ - 0.16], rotation: [Math.PI / 2, 0, 0] }));
      board.add(m.torus(0.27, 0.012, 6, 16, { color: neon, basic: true }, { position: [sx, 0.4, boardZ - 0.16] }));
    }
  }
  // corneta de agudo + módulo
  if (n >= 4) board.add(m.cone(0.14, 0.22, 10, { color: neon, basic: true }, { position: [0, boardTop - 0.18, boardZ - 0.2], rotation: [Math.PI / 2, 0, 0] }));
  board.add(m.box(1.5, 0.2, 0.1, { color: '#242230' }, { position: [0, boardTop - 0.04, boardZ - 0.06] }));
  for (let i = 0; i < 4; i++) board.add(m.cylinder(0.03, 0.03, 0.02, 6, { color: ['#00e5ff', '#ff2d95', '#39ff88', '#ffd166'][i], basic: true }, { position: [-0.45 + i * 0.3, boardTop - 0.04, boardZ - 0.12], rotation: [Math.PI / 2, 0, 0] }));
  // moldura neon (tubos)
  for (const side of [-1, 1]) board.add(m.box(0.05, boardH, 0.05, { color: neon, basic: true }, { position: [side * (w / 2 - 0.08), boardCY, boardZ] }));
  board.add(m.box(w - 0.06, 0.05, 0.05, { color: neon, basic: true }, { position: [0, boardTop, boardZ] }));
  board.add(m.box(w - 0.06, 0.05, 0.05, { color: neon, basic: true }, { position: [0, boardBot, boardZ] }));
  // brilho piscante exclusivo por carro
  const flashMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(neon), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, boardH + 0.7), flashMat);
  flash.position.set(0, boardCY, boardZ - 0.34);
  flash.renderOrder = 3;
  flash.userData.neon = { glowMat: flashMat, phase: (String(def.id || def.nome || 'x').length % 7) * 0.9 };
  neonMats.push(flashMat);
  board.add(flash);
  root.add(board);

  root.userData.car = {
    def, wheels, speakers, neonMats, glow, flashMat,
    bodyY: dims.bodyY, length: dims.len, width: w,
    speed: 0, yaw: 0, headlights: true
  };
  root.userData.carRoot = root;
  if (opts.castShadow) m.setShadows(root, true, false);
  return root;
}

/* ------------------------------- PROPS -------------------------------- */
export function buildSpeakerTower(ctx, { height = 3, color = '#ff2d95', scale = 1, y = 0 } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.position.y = y;
  g.scale.setScalar(scale);
  const base = m.box(0.9, 0.14, 0.7, { color: '#17151e' }, { position: [0, 0.07, 0] });
  g.add(base);
  const levels = Math.max(2, Math.round(height));
  const cones = [];
  for (let i = 0; i < levels; i++) {
    const yPos = 0.32 + i * 0.72;
    const bx = m.box(0.78, 0.62, 0.56, { color: '#1a1722' }, { position: [0, yPos, 0] });
    g.add(bx);
    const cone = m.cylinder(0.21, 0.21, 0.05, 12, { color: '#3a3546' }, { position: [0, yPos, 0.3], rotation: [Math.PI / 2, 0, 0] });
    g.add(cone);
    const ring = m.torus(0.23, 0.012, 6, 16, { color, basic: true }, { position: [0, yPos, 0.32] });
    g.add(ring);
    cones.push(cone);
    if (i === levels - 1) {
      const top = m.box(0.84, 0.05, 0.6, { color, basic: true }, { position: [0, yPos + 0.34, 0] });
      g.add(top);
    }
  }
  g.userData.speakers = cones;
  return g;
}

export function buildPoste(ctx, { height = 4.2, color = '#ffd166' } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.cylinder(0.07, 0.1, height, 8, { color: '#32343c' }, { position: [0, height / 2, 0] }));
  g.add(m.box(0.9, 0.07, 0.07, { color: '#32343c' }, { position: [0.4, height - 0.15, 0] }));
  g.add(m.sphere(0.17, { color, basic: true }, { position: [0.82, height - 0.22, 0] }));
  const glow = m.glow(color, 1.1, 1.1, 0.35);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0.82, 0.04, 0);
  g.add(glow);
  return g;
}

export function buildPalmeira(ctx, { h = 5, color = '#2f6b3a' } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  const trunk = m.cylinder(0.12, 0.2, h, 7, { color: '#7a4a21' }, { position: [0, h / 2, 0] });
  g.add(trunk);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = m.cone(0.55, 2.4, 5, { color, flatShading: true }, {
      position: [Math.cos(a) * 0.9, h + 0.1, Math.sin(a) * 0.9],
      rotation: [Math.PI / 2, 0, -a]
    });
    leaf.scale.set(0.4, 1, 0.18);
    g.add(leaf);
  }
  g.add(m.sphere(0.24, { color: '#3f8a4b' }, { position: [0, h, 0] }));
  return g;
}

export function buildArvore(ctx, { h = 4.5 } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.cylinder(0.14, 0.2, h * 0.45, 7, { color: '#4a2c1a' }, { position: [0, h * 0.22, 0] }));
  for (let i = 0; i < 3; i++) {
    g.add(m.cone(1.4 - i * 0.3, 1.5, 8, { color: i % 2 ? '#2f6b3a' : '#3f8a4b' }, { position: [0, h * 0.55 + i * 0.65, 0] }));
  }
  return g;
}

export function buildBanco(ctx, { color = '#7a4a21' } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.box(1.8, 0.1, 0.55, { color, map: 'madeira', repeat: [2, 1] }, { position: [0, 0.48, 0] }));
  g.add(m.box(1.8, 0.55, 0.08, { color, map: 'madeira', repeat: [2, 1] }, { position: [0, 0.72, -0.24] }));
  for (const x of [-0.75, 0.75]) g.add(m.box(0.1, 0.45, 0.45, { color: '#32343c' }, { position: [x, 0.23, 0] }));
  return g;
}

export function buildUmbrella(ctx, { color = '#ffd166', color2 = '#ff5d5d', hanging = true } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  if (hanging) {
    g.add(m.cylinder(0.02, 0.02, 1.2, 6, { color: '#f8f0e3' }, { position: [0, -0.6, 0] }));
    const canopy = m.cone(1.05, 0.7, 10, { color, flatShading: true }, { position: [0, -1.1, 0], rotation: [Math.PI, 0, 0] });
    g.add(canopy);
    for (let i = 0; i < 4; i++) {
      const rib = m.box(0.02, 0.02, 1.9, { color: color2, basic: true }, { position: [0, -1.0, 0], rotation: [0, (i / 4) * Math.PI, 0] });
      g.add(rib);
    }
  } else {
    g.add(m.cylinder(0.03, 0.03, 2.2, 6, { color: '#f8f0e3' }, { position: [0, 1.1, 0] }));
    const canopy = m.cone(1.15, 0.65, 12, { color, flatShading: true }, { position: [0, 2.05, 0] });
    g.add(canopy);
    for (let i = 0; i < 6; i++) {
      const rib = m.box(0.02, 0.02, 2.1, { color: color2, basic: true }, { position: [0, 2.0, 0], rotation: [0.18, (i / 6) * Math.PI, 0] });
      g.add(rib);
    }
  }
  return g;
}

export function buildDiscoBall(ctx, { r = 0.7 } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.sphere(r, { color: '#d9dde6', flatShading: true }, {}));
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const b = (i % 5) * 0.4;
    const mirror = m.box(0.1, 0.1, 0.02, { color: i % 2 ? '#ffffff' : '#b8e6ff', basic: true }, {
      position: [Math.cos(a) * r, Math.sin(b) * r * 0.7, Math.sin(a) * r]
    });
    mirror.lookAt(new THREE.Vector3(0, 0, 0));
    g.add(mirror);
  }
  g.userData.spin = true;
  return g;
}

export function buildMesa(ctx, { color = '#ffd166' } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.cylinder(0.9, 0.95, 0.08, 12, { color }, { position: [0, 0.95, 0] }));
  g.add(m.cylinder(0.06, 0.1, 0.95, 8, { color: '#32343c' }, { position: [0, 0.48, 0] }));
  g.add(m.cylinder(0.5, 0.55, 0.06, 10, { color: '#32343c' }, { position: [0, 0.04, 0] }));
  return g;
}

export function buildCone(ctx, { color = '#ff7b00' } = {}) {
  const m = ctx.mesh;
  const g = new THREE.Group();
  g.add(m.cone(0.22, 0.7, 8, { color }, { position: [0, 0.35, 0] }));
  g.add(m.box(0.5, 0.06, 0.5, { color: '#1a1a22' }, { position: [0, 0.03, 0] }));
  g.add(m.cylinder(0.16, 0.2, 0.1, 8, { color: '#f8f0e3' }, { position: [0, 0.3, 0] }));
  return g;
}

export function buildSign(ctx, { text, color = '#ff2d95', color2 = '#00e5ff', sub = '', width = 7, height = 1.8, position = [0, 0, 0], rotation = [0, 0, 0] } = {}) {
  const tex = ctx.textures.getSign(text, color, color2, sub);
  if (tex) {
    return criarLetreiroNeon(text, { texture: tex, color, color2, width, height, position, rotation });
  }
  return criarLetreiroNeon(text, { texture: null, color, color2, sub, width, height, position, rotation });
}

export function buildLogo3D(ctx, { svg, color, position = [0, 0, 0], rotation = [0, 0, 0], scale = 0.02, depth = 6 } = {}) {
  if (!svg) return new THREE.Group();
  return criar3DFromSVG(svg, { color, position, rotation, scale, depth, neon: true, center: true });
}

/* ------------------------------ HELPERS ------------------------------- */
export function shade(hex, amt) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
}
