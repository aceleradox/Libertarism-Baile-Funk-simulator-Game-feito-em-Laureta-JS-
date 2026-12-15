import * as THREE from 'three';
import {
  buildArvore, buildBanco, buildCar, buildCharacter, buildCone, buildDiscoBall,
  buildMesa, buildPalmeira, buildPoste, buildSpeakerTower, buildUmbrella
} from './prefab.js';
import { criarLetreiroNeon } from './3D-SVG.js';

/* ============================================================
   PROPS.JS
   Catálogo de objetos colocáveis no mundo (engine de mapas).

   Cada objeto no DATA tem o formato:
   {
     id: 'obj_1',
     type: 'caixaSom',            // chave em PROP_TYPES
     x, y, z, rot, scale,         // transformação no mapa
     params: { ... },             // parâmetros do prefab
     interaction: {               // opcional: vira uma ação no jogo
       label: 'Comprar na adega',
       action: 'openShop',
       radius: 3.5
     }
   }

   buildProp(ctx, obj, data) devolve um THREE.Group pronto para o jogo
   E para o editor (mesma renderização em ambos).
   ============================================================ */

/* Ações que o runtime do jogo já entende (ver game.js).
   Assim um dev aplica comportamentos prontos a objetos novos sem programar. */
export const INTERACTION_ACTIONS = [
  { id: 'openShop', label: 'Abrir loja / mercado' },
  { id: 'openBar', label: 'Abrir bar (drinks)' },
  { id: 'barDrink', label: 'Drink rápido no balcão' },
  { id: 'quickAdegaDrink', label: 'Pegar bebida gelada' },
  { id: 'sitAdega', label: 'Sentar e tomar um gole' },
  { id: 'sitChill', label: 'Sentar e resenhar' },
  { id: 'dance', label: 'Dançar na pista' },
  { id: 'dj', label: 'Falar com o DJ' },
  { id: 'toast', label: 'Brindar com a galera' },
  { id: 'crowdVibe', label: 'Agitar a pista' },
  { id: 'party', label: 'Começar resenha (casa)' },
  { id: 'homeMusic', label: 'Ligar/desligar som da casa' },
  { id: 'sleep', label: 'Dormir' },
  { id: 'shower', label: 'Tomar banho' },
  { id: 'fridge', label: 'Abrir geladeira' },
  { id: 'sleepPousada', label: 'Dormir na pousada' },
  { id: 'jobAdega', label: 'Turno na adega' },
  { id: 'jobDistributor', label: 'Turno na distribuidora' },
  { id: 'jobDelivery', label: 'Pegar entrega de bebidas' },
  { id: 'jobMontagem', label: 'Montagem de som' },
  { id: 'buyHouse', label: 'Comprar casa própria' },
  { id: 'openGarage', label: 'Abrir garagem (carros)' },
  { id: 'enterVenue', label: '(avançado) Entrar num baile' },
  { id: 'enterHome', label: '(avançado) Entrar em casa' },
  { id: 'enterStore', label: '(avançado) Entrar no mercado' },
  { id: 'enterAdega', label: '(avançado) Entrar na adega' }
];

/* Catálogo de tipos. Cada param tem { key, label, type, default, ... }.
   type: number | color | text | bool | options (preenchido em runtime). */
export const PROP_TYPES = {
  caixaSom: {
    label: 'Torre de Som', icon: '🔊',
    params: [
      { key: 'height', label: 'Altura (níveis)', type: 'number', default: 3, min: 1, max: 10, step: 1 },
      { key: 'color', label: 'Cor do LED', type: 'color', default: '#ff2d95' },
      { key: 'scale', label: 'Escala', type: 'number', default: 1, min: 0.3, max: 4, step: 0.1 }
    ]
  },
  poste: {
    label: 'Poste de Luz', icon: '💡',
    params: [
      { key: 'height', label: 'Altura', type: 'number', default: 4.2, min: 2, max: 10, step: 0.2 },
      { key: 'color', label: 'Cor da luz', type: 'color', default: '#ffd166' }
    ]
  },
  arvore: {
    label: 'Árvore', icon: '🌳',
    params: [{ key: 'h', label: 'Altura', type: 'number', default: 4.5, min: 1, max: 14, step: 0.5 }]
  },
  palmeira: {
    label: 'Palmeira', icon: '🌴',
    params: [
      { key: 'h', label: 'Altura', type: 'number', default: 5, min: 1, max: 16, step: 0.5 },
      { key: 'color', label: 'Cor das folhas', type: 'color', default: '#2f6b3a' }
    ]
  },
  banco: {
    label: 'Banco', icon: '🪑',
    params: [{ key: 'color', label: 'Cor', type: 'color', default: '#7a4a21' }]
  },
  mesa: {
    label: 'Mesa', icon: '🛋️',
    params: [{ key: 'color', label: 'Cor', type: 'color', default: '#ffd166' }]
  },
  umbrella: {
    label: 'Sombrinha', icon: '☂️',
    params: [
      { key: 'color', label: 'Cor', type: 'color', default: '#ffd166' },
      { key: 'color2', label: 'Cor 2', type: 'color', default: '#ff5d5d' },
      { key: 'hanging', label: 'Pendurada?', type: 'bool', default: false }
    ]
  },
  discoBall: {
    label: 'Globo de Espelhos', icon: '🪩',
    params: [{ key: 'r', label: 'Raio', type: 'number', default: 0.7, min: 0.3, max: 3, step: 0.1 }]
  },
  cone: {
    label: 'Cone de Trânsito', icon: '🚧',
    params: [{ key: 'color', label: 'Cor', type: 'color', default: '#ff7b00' }]
  },
  letreiro: {
    label: 'Letreiro Neon', icon: '🪧',
    params: [
      { key: 'text', label: 'Texto', type: 'text', default: 'MEU LETREIRO' },
      { key: 'sub', label: 'Subtítulo', type: 'text', default: '' },
      { key: 'color', label: 'Cor', type: 'color', default: '#ff2d95' },
      { key: 'color2', label: 'Cor 2', type: 'color', default: '#00e5ff' },
      { key: 'width', label: 'Largura', type: 'number', default: 7, min: 1, max: 24, step: 0.5 },
      { key: 'height', label: 'Altura', type: 'number', default: 1.8, min: 0.5, max: 8, step: 0.2 }
    ]
  },
  carro: {
    label: 'Carro de Som', icon: '🚗',
    params: [{ key: 'defId', label: 'Modelo', type: 'options', source: 'carros', default: '' }]
  },
  npc: {
    label: 'Personagem', icon: '🧍',
    params: [{ key: 'profileId', label: 'Perfil', type: 'options', source: 'personagens', default: '' }]
  },
  bloco: {
    label: 'Bloco (parede/caixa)', icon: '🧱',
    params: [
      { key: 'color', label: 'Cor', type: 'color', default: '#8d99ae' },
      { key: 'w', label: 'Largura', type: 'number', default: 4, min: 0.2, max: 60, step: 0.2 },
      { key: 'h', label: 'Altura', type: 'number', default: 4, min: 0.2, max: 60, step: 0.2 },
      { key: 'd', label: 'Profundidade', type: 'number', default: 4, min: 0.2, max: 60, step: 0.2 }
    ]
  },
  cilindro: {
    label: 'Cilindro', icon: '🥫',
    params: [
      { key: 'color', label: 'Cor', type: 'color', default: '#9aa0a6' },
      { key: 'r', label: 'Raio', type: 'number', default: 1.5, min: 0.1, max: 40, step: 0.1 },
      { key: 'h', label: 'Altura', type: 'number', default: 4, min: 0.1, max: 60, step: 0.2 },
      { key: 'seg', label: 'Lados', type: 'number', default: 12, min: 3, max: 32, step: 1 }
    ]
  },
  esfera: {
    label: 'Esfera', icon: '⚪',
    params: [
      { key: 'color', label: 'Cor', type: 'color', default: '#7dd3fc' },
      { key: 'r', label: 'Raio', type: 'number', default: 1.5, min: 0.1, max: 40, step: 0.1 }
    ]
  },
  conePrim: {
    label: 'Cone / Montanha', icon: '🔺',
    params: [
      { key: 'color', label: 'Cor', type: 'color', default: '#3f6b3a' },
      { key: 'r', label: 'Raio', type: 'number', default: 6, min: 0.1, max: 60, step: 0.5 },
      { key: 'h', label: 'Altura', type: 'number', default: 10, min: 0.1, max: 80, step: 0.5 },
      { key: 'seg', label: 'Lados', type: 'number', default: 8, min: 3, max: 32, step: 1 }
    ]
  }
};

export function defaultParams(type) {
  const def = PROP_TYPES[type];
  const out = {};
  if (def) for (const p of def.params) out[p.key] = p.default;
  return out;
}

export function newObject(type, over = {}) {
  return {
    id: `obj_${Math.random().toString(36).slice(2, 8)}`,
    type,
    x: 0, y: 0, z: 0, rot: 0, scale: 1,
    params: defaultParams(type),
    ...over
  };
}

/* Cria o objeto 3D. ctx = { mesh, textures, clips } (meshCtx do World). */
export function buildProp(ctx, obj, data = {}) {
  const p = obj.params || {};
  const m = ctx.mesh;
  const type = obj.type;
  let node;

  switch (type) {
    case 'caixaSom':
      node = buildSpeakerTower(ctx, { height: num(p.height, 3), color: p.color || '#ff2d95', scale: num(p.scale, 1) });
      break;
    case 'poste':
      node = buildPoste(ctx, { height: num(p.height, 4.2), color: p.color || '#ffd166' });
      break;
    case 'arvore':
      node = buildArvore(ctx, { h: num(p.h, 4.5) });
      break;
    case 'palmeira':
      node = buildPalmeira(ctx, { h: num(p.h, 5), color: p.color || '#2f6b3a' });
      break;
    case 'banco':
      node = buildBanco(ctx, { color: p.color || '#7a4a21' });
      break;
    case 'mesa':
      node = buildMesa(ctx, { color: p.color || '#ffd166' });
      break;
    case 'umbrella':
      node = buildUmbrella(ctx, { color: p.color || '#ffd166', color2: p.color2 || '#ff5d5d', hanging: !!p.hanging });
      break;
    case 'discoBall':
      node = buildDiscoBall(ctx, { r: num(p.r, 0.7) });
      break;
    case 'cone':
      node = buildCone(ctx, { color: p.color || '#ff7b00' });
      break;
    case 'letreiro': {
      const tex = ctx.textures ? ctx.textures.getSign(p.text || 'LETREIRO', p.color || '#ff2d95', p.color2 || '#00e5ff', p.sub || '') : null;
      node = criarLetreiroNeon(p.text || 'LETREIRO', {
        texture: tex, color: p.color || '#ff2d95', color2: p.color2 || '#00e5ff',
        sub: p.sub || '', width: num(p.width, 7), height: num(p.height, 1.8),
        position: [0, num(p.height, 1.8) * 0.5 + 1.2, 0]
      });
      node.position.y = 0; // grupo já posiciona o letreiro
      if (!obj.y) obj.y = 0;
      break;
    }
    case 'carro': {
      const def = (data.carros || []).find((c) => c.id === p.defId) || (data.carros || [])[0] || { nome: 'Carro', tipo: 'hatch' };
      node = buildCar(ctx, def, { castShadow: false });
      break;
    }
    case 'npc': {
      const prof = findProfile(data, p.profileId);
      node = buildCharacter(ctx, prof, prof.sexo === 'm', { castShadow: false });
      break;
    }
    case 'bloco':
      node = new THREE.Group();
      node.add(m.box(num(p.w, 4), num(p.h, 4), num(p.d, 4), { color: p.color || '#8d99ae' }, { position: [0, num(p.h, 4) / 2, 0] }));
      break;
    case 'cilindro':
      node = m.cylinder(num(p.r, 1.5), num(p.r, 1.5), num(p.h, 4), num(p.seg, 12), { color: p.color || '#9aa0a6' }, { position: [0, num(p.h, 4) / 2, 0] });
      break;
    case 'esfera':
      node = m.sphere(num(p.r, 1.5), { color: p.color || '#7dd3fc' }, { position: [0, num(p.r, 1.5), 0] });
      break;
    case 'conePrim':
      node = m.cone(num(p.r, 6), num(p.h, 10), num(p.seg, 8), { color: p.color || '#3f6b3a', flatShading: true }, { position: [0, num(p.h, 10) / 2, 0] });
      break;
    default:
      node = new THREE.Group();
      node.add(m.box(2, 2, 2, { color: '#ff00ff' }, { position: [0, 1, 0] }));
      break;
  }

  if (type !== 'letreiro') {
    node.position.set(num(obj.x, 0), num(obj.y, 0), num(obj.z, 0));
  } else {
    node.position.set(num(obj.x, 0), num(obj.y, 0), num(obj.z, 0));
  }
  node.rotation.y = num(obj.rot, 0);
  const s = num(obj.scale, 1);
  if (s !== 1) node.scale.setScalar(s);
  node.userData.prop = obj;
  return node;
}

function findProfile(data, id) {
  const all = [...(data.mulheres || []).map((w) => ({ ...w, sexo: 'f' })), ...(data.homens || []).map((h) => ({ ...h, sexo: 'm' }))];
  return all.find((x) => x.id === id) || all[0] || { nome: 'NPC', altura: 1.7, pele: '#d9a066', roupa: '#ff2d95', roupaTipo: 'camiseta', cabelo: 'curto', corCabelo: '#1a120f' };
}

function num(v, d) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
