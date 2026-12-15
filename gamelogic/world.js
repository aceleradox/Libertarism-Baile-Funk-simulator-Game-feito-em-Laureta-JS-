import * as THREE from 'three';
import {
  buildArvore, buildBanco, buildCar, buildCharacter, buildCone, buildDiscoBall,
  buildMesa, buildPalmeira, buildPoste, buildSpeakerTower, buildUmbrella, shade
} from './engine/prefab.js';
import { criarLetreiroNeon } from './engine/3D-SVG.js';
import { buildProp } from './engine/props.js';
import { CollisionWorld } from './engine/collider.js';
import { clamp, rand } from './utils.js';

/* ============================================================
   WORLD.JS
   Cidades, bailes, frevos, casa, loja, garagem, distribuidora.
   Tudo em uma cena; só o local atual fica visível.
   ============================================================ */

const KIND = {
  CITY: 'city',
  VENUE: 'venue',
  HOME: 'home',
  STORE: 'store',
  GARAGE: 'garage',
  DISTRIBUTOR: 'distributor',
  POUSADA: 'pousada'
};

export class World {
  constructor({ scene, assets, audio, state, settings }) {
    this.scene = scene;
    this.assets = assets;
    this.audio = audio;
    this.state = state;
    this.settings = settings;
    this.data = null;
    this.locations = new Map();
    this.current = null;
    this.carRoot = null;
    this.carDef = null;
    this.carPositions = new Map();
    this.delivery = { active: false, cityId: '', target: new THREE.Vector3(), group: null };
    this.deliveryMarkers = new Map();
    this.time = 0;
    this.flash = 0;
    this.lights = [];
    this.meshCtx = null;
    // objetos colocados pela engine de mapas (editor): chave "owner#indice"
    this.customNodes = new Map();
  }

  build(data) {
    this.data = data;
    const m = this.assets.mesh;
    this.meshCtx = { mesh: m, textures: this.assets.textures, clips: this.assets.clips };
    this.root = new THREE.Group();
    this.root.name = 'mundo';
    this.scene.add(this.root);
    for (const city of data.cidades) this._buildCity(city);
    for (const venue of data.venues) this._buildVenue(venue);
    this._buildHome();
    for (const city of data.cidades) {
      if (city.loja) this._buildStore(city);
      if (city.pousada) this._buildPousada(city);
      this._buildDistributor(city);
      this._buildDeliveryMarker(city);
    }
    this._buildGarage();
    this._buildCar(data.carros.find((c) => c.inicial) || data.carros[0]);
    return this;
  }

  /* ------------------------- helpers ------------------------- */
  _newGroup(name, x, z) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, 0, z);
    g.visible = false;
    this.root.add(g);
    return g;
  }

  _register(id, config) {
    const loc = {
      id,
      kind: config.kind,
      label: config.label,
      cityId: config.cityId || '',
      venue: config.venue || null,
      group: config.group,
      center: config.group.position.clone(),
      bounds: config.bounds || { minX: -24, maxX: 24, minZ: -18, maxZ: 18 },
      spawn: config.spawn || new THREE.Vector3(0, 0, 8),
      style: config.style || 'funk',
      collider: new CollisionWorld({
        minX: (config.bounds || {}).minX ?? -24,
        maxX: (config.bounds || {}).maxX ?? 24,
        minZ: (config.bounds || {}).minZ ?? -18,
        maxZ: (config.bounds || {}).maxZ ?? 18
      }),
      interactions: config.interactions || [],
      music: config.music !== false,
      ambience: config.ambience || 'city',
      npcCenter: config.npcCenter || new THREE.Vector3(0, 0, 0),
      npcRadius: config.npcRadius || 10
    };
    this.locations.set(id, loc);
    for (const box of config.colliderBoxes || []) {
      loc.collider.addBox(box[0], box[1], box[2], box[3], box[4] || '');
    }
    config.group.userData.location = loc;
    return loc;
  }

  _addInteraction(loc, id, label, x, z, radius, action, data = {}) {
    loc.interactions.push({ id, label, local: new THREE.Vector3(x, 0, z), radius, action, data, enabled: true });
  }

  _worldPos(loc, local) {
    return new THREE.Vector3(loc.center.x + local.x, local.y || 0, loc.center.z + local.z);
  }

  _sign(text, color, color2, sub, width, height, local, rotation = [0, 0, 0]) {
    const tex = this.assets.sign(text, color, color2, sub);
    const sign = criarLetreiroNeon(text, {
      texture: tex, color, color2, sub, width, height,
      position: local, rotation, backing: true
    });
    return sign;
  }

  /* porta de vidro dupla (entrada/saída do ambiente por dentro) */
  _addDoor(g, x, z, color = '#00e5ff', facing = 1) {
    const m = this.assets.mesh;
    const h = 3.1, wd = 2.3, t = 0.2;
    const face = facing >= 0 ? 1 : -1;
    // moldura
    g.add(m.box(t, h, t, { color: '#2b2435' }, { position: [x - wd / 2, h / 2, z] }));
    g.add(m.box(t, h, t, { color: '#2b2435' }, { position: [x + wd / 2, h / 2, z] }));
    g.add(m.box(wd + t * 2, t, t, { color: '#2b2435' }, { position: [x, h, z] }));
    // painéis de vidro
    for (const side of [-1, 1]) {
      g.add(m.box(wd / 2 - 0.08, h - 0.25, 0.06, { color: '#13202b', opacity: 0.82, transparent: true }, { position: [x + side * wd / 4, (h - 0.25) / 2, z] }));
      g.add(m.box(wd / 2 - 0.14, h - 0.4, 0.03, { color, basic: true, opacity: 0.4, transparent: true }, { position: [x + side * wd / 4, (h - 0.25) / 2, z - face * 0.05] }));
      // divisória central
      g.add(m.box(0.05, h - 0.2, 0.08, { color: '#c8ccd2' }, { position: [x, (h - 0.2) / 2, z] }));
      // maçaneta
      g.add(m.box(0.05, 0.5, 0.05, { color: '#c8ccd2' }, { position: [x + side * 0.16, h / 2, z - face * 0.09] }));
    }
    // placa de saída + tapete
    g.add(this._sign('SAÍDA', '#39ff88', '#ffffff', 'EXIT', 1.7, 0.5, [x, h + 0.5, z], [0, face > 0 ? 0 : Math.PI, 0]));
    g.add(m.box(wd - 0.2, 0.04, 1.2, { color, basic: true, opacity: 0.5, transparent: true }, { position: [x, 0.03, z - face * 0.8] }));
    return g;
  }

  /* --------------------------- cidade --------------------------- */
  _buildCity(city) {
    const m = this.assets.mesh;
    const off = city.offset;
    const g = this._newGroup(`cidade:${city.id}`, off[0], off[2]);
    const theme = city.cores;
    const floorTex = theme.chao || 'asfalto';
    const gnd = m.ground(160, 120, floorTex, [16, 12]);
    g.add(gnd);

    const layout = city.layout || 'quarteirao';
    const roadA = { map: 'asfalto', repeat: [20, 2], color: '#9aa0a6' };
    const roadB = { map: 'asfalto', repeat: [2, 18], color: '#9aa0a6' };
    const spots = [];
    const spot = (x, z, w, h, d) => spots.push([x, z, w, h, d]);

    if (layout === 'orla') {
      // mar + faixa de areia + calçadão + píer (Praia do Sol)
      g.add(m.plane(170, 46, { color: '#1a7fb0', opacity: 0.92, transparent: true }, { position: [0, 0.012, -56], rotation: [-Math.PI / 2, 0, 0] }));
      g.add(m.plane(170, 5, { color: '#9fe6ff', basic: true, opacity: 0.5, transparent: true }, { position: [0, 0.02, -34], rotation: [-Math.PI / 2, 0, 0] }));
      g.add(m.box(150, 0.2, 7, { map: 'madeira', repeat: [26, 1], color: '#c19a6b' }, { position: [0, 0.11, -14] }));
      const pier = new THREE.Group();
      pier.add(m.box(6, 0.25, 30, { map: 'madeira', repeat: [2, 8], color: '#a9743f' }, { position: [0, 0.35, 0] }));
      for (let i = -2; i <= 2; i++) {
        for (const side of [-1, 1]) pier.add(m.cylinder(0.16, 0.18, 2.2, 6, { color: '#6b4428' }, { position: [side * 2.6, -0.7, i * 7] }));
      }
      pier.add(m.box(0.14, 1, 30, { color: '#8a5a33' }, { position: [-3, 0.9, 0] }));
      pier.add(m.box(0.14, 1, 30, { color: '#8a5a33' }, { position: [3, 0.9, 0] }));
      pier.position.set(0, 0, -31);
      g.add(pier);
      for (const [x, z] of [[-24, -24], [22, -22], [-8, -26]]) {
        g.add(m.box(2.6, 2.2, 2.6, { color: '#ffb703' }, { position: [x, 1.1, z] }));
        g.add(m.cone(2.1, 1.2, 4, { color: '#fb8500' }, { position: [x, 2.9, z], rotation: [0, Math.PI / 4, 0] }));
      }
      g.add(m.plane(150, 14, roadA, { position: [0, 0.02, 6], rotation: [-Math.PI / 2, 0, 0] }));
      for (const x of [-40, 0, 40]) g.add(m.plane(12, 110, roadB, { position: [x, 0.025, 12], rotation: [-Math.PI / 2, 0, 0] }));
      for (let i = -6; i <= 6; i++) g.add(m.box(8, 0.05, 0.32, { color: '#ffffff', basic: true }, { position: [i * 10, 0.06, 6] }));
      spot(-52, 30, 16, 14, 12); spot(-30, 32, 14, 22, 11); spot(-6, 34, 16, 16, 12);
      spot(18, 32, 15, 26, 11); spot(42, 30, 16, 15, 13); spot(56, 34, 12, 20, 10);
      spot(-30, -6, 12, 9, 10); spot(30, -4, 13, 11, 10);
      for (let i = 0; i < 18; i++) {
        const tree = buildPalmeira(this.meshCtx, { h: rand(4, 7) });
        tree.position.set(rand(-56, 56), 0, rand(-30, -12));
        g.add(tree);
      }
    } else if (layout === 'grade') {
      // malha viária de centro (Centro Neon)
      for (const x of [-34, -12, 12, 34]) g.add(m.plane(12, 116, roadB, { position: [x, 0.02, 0], rotation: [-Math.PI / 2, 0, 0] }));
      for (const z of [-26, 0, 26]) g.add(m.plane(150, 12, roadA, { position: [0, 0.025, z], rotation: [-Math.PI / 2, 0, 0] }));
      for (let i = -6; i <= 6; i++) g.add(m.box(8, 0.05, 0.32, { color: '#ffd166', basic: true }, { position: [i * 10, 0.06, 0] }));
      for (const x of [-46, -23, 23, 46]) for (const z of [-38, -13, 13, 38]) spot(x, z, rand(10, 15), rand(16, 40), rand(9, 13));
      // miolo com arranha-céus e cruzamento de LED (marco)
      spot(-2, -38, 12, 44, 12); spot(2, -13, 10, 30, 10); spot(-3, 13, 12, 34, 11); spot(3, 38, 11, 24, 11);
      for (const x of [-56, -44, 44, 56]) for (const z of [-38, 38]) spot(x, z, 10, rand(14, 24), 10);
    } else if (layout === 'encosta') {
      // estrada sinuosa descendo a serra + terraços (Serra Verde)
      for (let i = 0; i < 7; i++) {
        const seg = m.plane(15, 60, { map: 'asfalto', repeat: [2, 10], color: '#7d8288' }, { position: [-30 + i * 10, 0.02, 0], rotation: [-Math.PI / 2, 0, 0] });
        seg.rotation.y = (i % 2 ? 0.28 : -0.28);
        g.add(seg);
      }
      for (let i = 0; i < 9; i++) {
        const y = 0.3 + (i % 3) * 0.42;
        g.add(m.box(rand(12, 22), y, 3, { map: 'madeira', repeat: [4, 1], color: '#8a5a33' }, { position: [rand(-52, 52), y / 2, 20 + (i % 3) * 6] }));
      }
      spot(-46, 34, 12, 8, 10); spot(-26, 32, 11, 9, 9); spot(-6, 34, 12, 10, 10);
      spot(16, 32, 11, 8, 9); spot(38, 34, 12, 9, 10);
      spot(-44, -20, 11, 9, 10); spot(-22, -24, 12, 11, 10); spot(28, -22, 11, 8, 10);
      spot(-52, 4, 10, 8, 10); spot(50, 2, 10, 9, 10);
      // morros
      for (const [x, z, r, h] of [[-58, -34, 14, 12], [58, 34, 15, 14], [58, -34, 12, 10], [-58, 34, 13, 11]]) {
        g.add(m.cone(r, h, 7, { color: '#3f6b3a', flatShading: true }, { position: [x, h / 2, z] }));
      }
      for (let i = 0; i < 22; i++) {
        const t = buildArvore(this.meshCtx, { h: rand(3.4, 6.5) });
        t.position.set(rand(-56, 56), 0, rand(-38, 38));
        g.add(t);
      }
    } else {
      // quarteirão clássico da Vila: praça central + anel de prédios
      g.add(m.plane(150, 15, roadA, { position: [0, 0.02, 0], rotation: [-Math.PI / 2, 0, 0] }));
      g.add(m.plane(14, 110, roadB, { position: [0, 0.025, 0], rotation: [-Math.PI / 2, 0, 0] }));
      for (let i = -6; i <= 6; i++) g.add(m.box(8, 0.05, 0.32, { color: '#ffd166', basic: true }, { position: [i * 10, 0.06, 0] }));
      g.add(m.cylinder(7.4, 7.8, 0.3, 24, { map: 'calcada', repeat: [4, 4], color: theme.predio || '#ffffff' }, { position: [0, 0.16, 0] }));
      g.add(m.cylinder(2.1, 2.5, 0.8, 18, { color: '#b9d9e0' }, { position: [0, 0.55, 0] }));
      g.add(m.cylinder(0.18, 0.3, 2.1, 10, { color: '#e6f6ff' }, { position: [0, 1.4, 0] }));
      g.add(m.sphere(0.4, { color: '#7dd3fc', basic: true, transparent: true, opacity: 0.7 }, { position: [0, 2.45, 0] }));
      spot(-52, -32, 16, 13, 12); spot(-32, -36, 14, 18, 10); spot(-12, -38, 12, 12, 16);
      spot(12, -38, 14, 15, 13); spot(34, -36, 15, 21, 11); spot(54, -31, 13, 12, 15);
      spot(-52, 32, 15, 14, 12); spot(-32, 36, 13, 18, 11); spot(-12, 38, 14, 13, 15);
      spot(12, 38, 15, 16, 12); spot(34, 35, 13, 14, 17); spot(54, 32, 14, 20, 12);
      for (let i = 0; i < 16; i++) {
        const x = rand(-45, 45), z = rand(-28, 28);
        if (Math.abs(x) < 13 && Math.abs(z) < 13) continue;
        const tree = buildArvore(this.meshCtx, { h: rand(3, 5.4) });
        tree.position.set(x, 0, z);
        g.add(tree);
      }
    }

    // calçadas comuns
    for (const z of [-11, 11]) g.add(m.box(150, 0.2, 5, { map: 'calcada', repeat: [24, 1], color: '#ffffff' }, { position: [0, 0.08, z] }));
    for (const x of [-11, 11]) g.add(m.box(5, 0.2, 110, { map: 'calcada', repeat: [1, 18], color: '#ffffff' }, { position: [x, 0.09, 0] }));

    // prédios
    const palette = [theme.predio, theme.predio2, '#e76f51', '#264653', '#ffd166', '#7b2ff7', '#ff2d95', '#38b000'];
    spots.forEach(([x, z, w, h, d], i) => {
      const color = palette[i % palette.length] || theme.predio;
      g.add(m.box(w, h, d, { map: i % 3 === 0 ? 'concreto' : null, repeat: [2, 2], color }, { position: [x, h / 2, z] }));
      g.add(m.box(w + 0.7, 0.5, d + 0.7, { color: shade(color, -0.18) }, { position: [x, h + 0.2, z] }));
      for (let wy = 2; wy < h - 1; wy += 3.2) {
        for (let wx = -w / 2 + 1.6; wx < w / 2 - 1; wx += 3.1) {
          g.add(m.plane(1.4, 1.3, { color: (i + wy) % 3 ? '#ffe8a3' : '#7dd3fc', basic: true, opacity: 0.85, transparent: true }, { position: [x + wx, wy, z - d / 2 - 0.02], rotation: [0, Math.PI, 0] }));
        }
      }
      if (i % 4 === 0) {
        const dome = m.sphere(w * 0.34, { color: shade(color, 0.15) }, { position: [x, h + 0.5, z] }, true);
        dome.scale.y = 0.55;
        g.add(dome);
      }
    });

    // marcos / decoração por layout
    this._cityLandmark(city, g, theme, layout);

    // postes
    for (const [x, z] of [[-20, -12], [20, -12], [-20, 12], [20, 12], [0, -18], [0, 18]]) {
      const p = buildPoste(this.meshCtx, { color: theme.neon });
      p.position.set(x, 0, z);
      g.add(p);
    }

    // carros de som de outras pessoas estacionados na cidade
    this._parkSoundCars(g, city.soundCars || 2, new THREE.Vector3(rand(-24, 24), 0, rand(-22, 22)), 9);

    // portais e fachadas
    const interactions = [];
    const colliders = [];
    let portalZ = -24;
    for (let i = 0; i < city.venues.length; i++) {
      const venue = this.data.venues.find((v) => v.id === city.venues[i]);
      if (!venue) continue;
      const x = i === 0 ? 24 : -24;
      const z = portalZ - i * 8;
      this._buildPortal(g, venue.nome, venue.cor, venue.cor2, venue.tipo === 'frevo' ? 'FREVO' : 'BAILE FUNK', new THREE.Vector3(x, 0, z), [0, Math.PI / 2, 0]);
      interactions.push({ id: `venue:${venue.id}`, label: `Entrar no ${venue.nome}`, local: new THREE.Vector3(x, 0, z + 4), radius: 4.2, action: 'enterVenue', data: { venueId: venue.id } });
    }
    if (city.casa) {
      this._buildPortal(g, 'CASA DA VILA', '#ff2d95', '#ffd166', 'SUA CASA', new THREE.Vector3(-30, 0, -20), [0, 0, 0]);
      interactions.push({ id: 'home', label: 'Entrar em casa', local: new THREE.Vector3(-30, 0, -15), radius: 3.6, action: 'enterHome' });
    }
    if (city.loja) {
      this._buildPortal(g, 'MERCADO / ADEGA', '#ffd166', '#38b000', 'BEBIDAS • GELO', new THREE.Vector3(30, 0, 18), [0, Math.PI, 0]);
      interactions.push({ id: 'store', label: 'Entrar no mercado', local: new THREE.Vector3(30, 0, 13), radius: 3.6, action: 'enterStore' });
      this._buildPortal(g, 'ADEGA 24H', '#00e5ff', '#ffd166', 'DRINKS • GELO • ENERGÉTICO', new THREE.Vector3(30, 0, -42), [0, 0, 0]);
      interactions.push({ id: 'adega', label: 'Entrar na adega', local: new THREE.Vector3(30, 0, -37), radius: 3.6, action: 'enterAdega' });
      this._buildAdega(city);
    }
    if (city.garagem) {
      this._buildPortal(g, 'GARAGEM', '#00e5ff', '#7b2ff7', 'CARROS DE SOM', new THREE.Vector3(-32, 0, 20), [0, Math.PI, 0]);
      interactions.push({ id: 'garage', label: 'Entrar na garagem', local: new THREE.Vector3(-32, 0, 15), radius: 3.6, action: 'enterGarage' });
    }
    {
      this._buildPortal(g, 'DISTRIBUIDORA', '#ff9f1c', '#ff2d95', 'TRABALHO • ENTREGAS', new THREE.Vector3(34, 0, -14), [0, Math.PI / 2, 0]);
      interactions.push({ id: 'distributor', label: 'Entrar na distribuidora', local: new THREE.Vector3(30, 0, -14), radius: 3.6, action: 'enterDistributor' });
    }
    if (city.pousada) {
      this._buildPortal(g, 'POUSADA', '#7dd3fc', '#ffffff', 'DESCANSO', new THREE.Vector3(-36, 0, -14), [0, Math.PI / 2, 0]);
      interactions.push({ id: 'pousada', label: 'Entrar na pousada', local: new THREE.Vector3(-31, 0, -14), radius: 3.6, action: 'enterPousada' });
    }

    // objetos criados na engine de mapas (editor)
    this._buildCustomObjects(g, city.objects, `city:${city.id}`, interactions, colliders);

    for (const [x, z, w, h, d] of spots) {
      colliders.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2, 'predio']);
    }

    const spawn = new THREE.Vector3(city.spawn?.x ?? 0, 0, city.spawn?.z ?? 8);
    const loc = this._register(`city:${city.id}`, {
      kind: KIND.CITY,
      label: city.nome,
      cityId: city.id,
      group: g,
      bounds: { minX: -58, maxX: 58, minZ: -38, maxZ: 38 },
      spawn,
      style: 'funk',
      interactions,
      colliderBoxes: colliders,
      npcCenter: new THREE.Vector3(0, 0, 0),
      npcRadius: 22,
      ambience: 'city',
      music: false
    });
    loc.city = city;
    loc.carSpot = new THREE.Vector3(city.carSpot?.x ?? 0, 0, city.carSpot?.z ?? 10);
    return loc;
  }

  _cityLandmark(city, g, theme, layout) {
    const m = this.assets.mesh;
    if (layout === 'grade') {
      // cruzamento de LED com letreiros e outdoors
      g.add(m.box(30, 0.05, 30, { color: theme.neon, basic: true, opacity: 0.35, transparent: true }, { position: [0, 0.05, 0], rotation: [-Math.PI / 2, 0, 0] }));
      for (const [x, z, w, h, rot] of [[0, -14, 18, 8, 0], [-14, 0, 14, 7, Math.PI / 2], [14, 0, 14, 7, -Math.PI / 2]]) {
        g.add(m.box(w, h, 0.3, { color: '#0b0618' }, { position: [x, 12, z], rotation: [0, rot, 0] }));
        g.add(m.glow(theme.neon, w * 0.9, h * 0.8, 0.4).rotateX(0).translateY(0));
      }
      g.add(this._sign('CENTRO NEON', theme.neon, '#ff2d95', 'A PISTA MAIS EXIGENTE', 14, 2.4, [0, 16.5, 0], [0, 0, 0]));
      const ball = buildDiscoBall(this.meshCtx, { r: 1.6 });
      ball.position.set(0, 20, 0);
      g.add(ball);
      g.add(m.cylinder(0.06, 0.06, 4, 5, { color: '#777' }, { position: [0, 24, 0] }));
    } else if (layout === 'encosta') {
      // mirante de madeira
      const mir = new THREE.Group();
      mir.add(m.box(10, 0.3, 8, { map: 'madeira', repeat: [3, 2], color: '#8a5a33' }, { position: [0, 1.5, 0] }));
      for (const [x, z] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) mir.add(m.cylinder(0.16, 0.2, 1.5, 6, { color: '#6b4428' }, { position: [x, 0.75, z] }));
      for (const side of [-1, 1]) mir.add(m.box(0.14, 1.1, 8, { color: '#6b4428' }, { position: [side * 5, 2.05, 0] }));
      mir.add(m.box(10, 1.1, 0.14, { color: '#6b4428' }, { position: [0, 2.05, -4] }));
      mir.position.set(34, 0, -30);
      g.add(mir);
      g.add(this._sign('MIRANTE DA SERRA', theme.neon, '#6a994e', 'VISTA • FOTOS', 9, 1.8, [34, 4.2, -34], [0, Math.PI, 0]));
    } else if (layout === 'orla') {
      g.add(this._sign('ORLA DO SOL', '#ffb703', '#219ebc', 'PRAIA • FREVO', 12, 2, [0, 4.5, -8], [0, Math.PI, 0]));
      const farol = new THREE.Group();
      farol.add(m.cylinder(1.1, 1.5, 8, 10, { color: '#f8f0e3' }, { position: [0, 4, 0] }));
      farol.add(m.cylinder(1.2, 1.2, 0.4, 10, { color: '#e63946' }, { position: [0, 8.1, 0] }));
      farol.add(m.sphere(0.7, { color: '#ffe8a3', basic: true }, { position: [0, 8.6, 0] }));
      farol.add(m.glow('#ffb703', 6, 6, 0.3));
      farol.position.set(-46, 0, -28);
      g.add(farol);
    } else {
      // praça com coreto (vila)
      const coreto = new THREE.Group();
      coreto.add(m.cylinder(3.2, 3.4, 0.4, 12, { map: 'calcada', repeat: [3, 3], color: theme.predio2 }, { position: [0, 0.4, 0] }));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        coreto.add(m.cylinder(0.12, 0.14, 3, 6, { color: '#6b4428' }, { position: [Math.cos(a) * 2.5, 1.9, Math.sin(a) * 2.5] }));
      }
      coreto.add(m.cone(3.6, 1.6, 8, { color: '#c0392b' }, { position: [0, 4.2, 0] }));
      coreto.position.set(16, 0, 16);
      g.add(coreto);
      g.add(this._sign('VILA AURORA', theme.neon, theme.predio, 'A PRAÇA E O BAILE', 10, 1.8, [-16, 4, -16], [0, Math.PI, 0]));
    }
  }

  _buildPortal(g, text, color, color2, sub, position, rotation = [0, 0, 0]) {
    const m = this.assets.mesh;
    const portal = new THREE.Group();
    portal.position.copy(position);
    portal.rotation.set(...rotation);
    const base = m.box(7.4, 4.6, 0.6, { map: 'concreto', repeat: [2, 1], color: '#2a2333' }, { position: [0, 2.3, 0] });
    portal.add(base);
    const sign = this._sign(text, color, color2, sub, 7, 1.7, [0, 3.5, 0.4]);
    portal.add(sign);
    const arch = m.box(8, 0.22, 0.3, { color, basic: true }, { position: [0, 4.7, 0.4] });
    portal.add(arch);
    const glow = m.glow(color, 9, 5, 0.12);
    glow.position.set(0, 2.5, 0.5);
    portal.add(glow);
    const door = m.box(3.4, 3.3, 0.18, { color: '#0b0812' }, { position: [0, 1.65, 0.34] });
    portal.add(door);
    g.add(portal);
    return portal;
  }

  /* --------------------------- venue --------------------------- */
  _buildVenue(venue) {
    const m = this.assets.mesh;
    const city = this.data.cidades.find((c) => c.id === venue.cidade);
    const off = city?.offset || [0, 0, 0];
    const index = this.data.venues.filter((v) => v.cidade === venue.cidade).indexOf(venue);
    const z = off[2] + 190 + index * 120;
    const g = this._newGroup(`venue:${venue.id}`, off[0], z);
    const isFrevo = venue.tipo === 'frevo';
    const floorMap = venue.id === 'orla' ? 'areia' : venue.id === 'serra' ? 'madeira' : venue.id === 'neon' ? 'tapete' : venue.id === 'laje' ? 'concreto' : 'calcada';
    g.add(m.ground(54, 42, floorMap, [8, 6]));

    // palco
    const stageY = 0.55;
    g.add(m.box(18, 1.1, 7, { map: 'madeira', repeat: [4, 2], color: isFrevo ? '#d9a066' : '#242038' }, { position: [0, stageY, -13] }));
    g.add(m.box(18.4, 0.18, 7.4, { color: venue.cor, basic: true }, { position: [0, 0.08, -13] }));
    g.add(m.box(8, 4.5, 0.5, { map: 'neon_grid', repeat: [3, 2], color: '#1a1722' }, { position: [0, 3, -16.2] }));
    const logoKey = isFrevo ? 'sombrinha' : 'nota';
    const logoSvg = this.assets.logos.get(logoKey);
    if (logoSvg) {
      const logo = criarLetreiroNeon(venue.nome, { texture: this.assets.sign(venue.nome, venue.cor, venue.cor2, isFrevo ? 'FREVO' : 'BAILE FUNK'), width: 12, height: 2.6, position: [0, 5.5, -16], rotation: [0, 0, 0] });
      g.add(logo);
    }
    // torres de som
    for (const side of [-1, 1]) {
      const tower = buildSpeakerTower(this.meshCtx, { height: 4, color: venue.cor, scale: 1.2 });
      tower.position.set(side * 10.5, 0, -12.5);
      g.add(tower);
    }
    // disco ball
    const ball = buildDiscoBall(this.meshCtx, { r: 1.1 });
    ball.position.set(0, 6.4, -5);
    g.add(ball);
    g.add(m.cylinder(0.04, 0.04, 1, 5, { color: '#777' }, { position: [0, 7.1, -5] }));

    // bar
    const barX = 18;
    g.add(m.box(11, 1.1, 3.2, { map: 'madeira', repeat: [3, 1], color: '#7a4a21' }, { position: [barX, 0.55, 10] }));
    g.add(m.box(11.4, 0.18, 3.6, { color: venue.cor2, basic: true }, { position: [barX, 1.16, 10] }));
    g.add(this._sign('BAR', venue.cor2, venue.cor, 'DRINKS', 5.4, 1.4, [barX, 3.1, 8.2], [0, Math.PI, 0]));
    for (let i = 0; i < 7; i++) {
      const bottle = m.cylinder(0.11, 0.14, 0.65, 7, { color: i % 2 ? '#38b000' : '#ffd166', basic: false }, { position: [barX - 4.5 + i * 1.5, 1.5, 8.8] });
      g.add(bottle);
    }
    // bartender / atendente do bar
    const bartender = buildCharacter(this.meshCtx, { id: `bartender-${venue.id}`, nome: 'Bartender', altura: 1.74, pele: '#d9a066', cabelo: 'curto', corCabelo: '#1a120f', roupa: venue.cor2 || '#ffd166', roupaTipo: 'camiseta', acessorio: 'corrente' }, true, { castShadow: false });
    bartender.position.set(barX, 0, 11.2);
    bartender.rotation.y = Math.PI;
    g.add(bartender);
    // copos prontos no balcão
    for (let i = 0; i < 4; i++) {
      g.add(m.cylinder(0.07, 0.05, 0.18, 8, { color: ['#ff2d95','#00e5ff','#39ff88','#ffd166'][i], basic: true }, { position: [barX - 1.2 + i * 0.8, 1.28, 9.2] }));
    }
    // mesas / bancos
    for (const [x, zz] of [[-14, 6], [14, 6], [-14, 14], [14, 15], [0, 16]]) {
      const mesa = buildMesa(this.meshCtx, { color: isFrevo ? '#ffd166' : venue.cor });
      mesa.position.set(x, 0, zz);
      g.add(mesa);
    }
    for (const [x, zz] of [[-18, 3], [-10, 3], [10, 3], [18, 3]]) {
      const banco = buildBanco(this.meshCtx, { color: '#7a4a21' });
      banco.position.set(x, 0, zz);
      g.add(banco);
    }
    // decoração
    if (isFrevo) {
      for (let i = 0; i < 7; i++) {
        const u = buildUmbrella(this.meshCtx, { color: i % 2 ? '#ffd166' : '#ff5d5d', color2: '#38b000', hanging: false });
        u.position.set(-18 + i * 6, 0.1, -7 + (i % 2) * 2);
        u.scale.setScalar(0.75);
        g.add(u);
      }
      g.add(m.box(54, 0.06, 1.2, { color: '#ffd166', basic: true }, { position: [0, 0.04, 18] }));
    } else {
      for (let i = 0; i < 12; i++) {
        const strip = m.box(0.12, 0.12, 30, { color: i % 2 ? venue.cor : venue.cor2, basic: true }, { position: [-20 + i * 3.6, 5.2, -1] });
        g.add(strip);
      }
    }
    if (venue.id === 'orla' || venue.id === 'serra') {
      for (const [x, zz] of [[-22, 18], [22, 18], [-22, -1], [22, -1]]) {
        const tree = venue.id === 'orla' ? buildPalmeira(this.meshCtx, { h: 5 }) : buildArvore(this.meshCtx, { h: 4.5 });
        tree.position.set(x, 0, zz);
        g.add(tree);
      }
    }
    // paredes laterais
    for (const side of [-1, 1]) {
      g.add(m.box(1, 7, 42, { map: 'concreto', repeat: [1, 8], color: '#2b2435' }, { position: [side * 27, 3.5, 0] }));
    }
    g.add(m.box(54, 7, 1, { map: 'concreto', repeat: [9, 1], color: '#251e2e' }, { position: [0, 3.5, -20] }));
    // placa de regras
    const rules = isFrevo ? 'Sombrinha obrigatória • Frevo tradicional' : 'Não jogue vidro no chão • Respeito sempre';
    g.add(this._sign(rules, '#ffffff', venue.cor, '', 12, 1.2, [0, 2.8, 19.4], [0, Math.PI, 0]));
    this._addDoor(g, 0, 19.7, venue.cor, -1);

    const interactions = [
      { id: 'bar', label: 'Comprar/pegar drink no bar', local: new THREE.Vector3(barX, 0, 6.8), radius: 3.4, action: 'openBar' },
      { id: 'barDrink', label: 'Tomar um drink rápido no balcão', local: new THREE.Vector3(barX - 2, 0, 6.8), radius: 2.8, action: 'barDrink' },
      { id: 'dance', label: 'Dançar na pista', local: new THREE.Vector3(0, 0, -2), radius: 6, action: 'dance' },
      { id: 'dj', label: 'Falar com o DJ / pedir som', local: new THREE.Vector3(0, 0, -8), radius: 3.5, action: 'dj' },
      { id: 'toast', label: 'Brindar com a galera', local: new THREE.Vector3(2, 0, 5), radius: 3.2, action: 'toast' },
      { id: 'sit', label: 'Sentar na mesa e resenhar', local: new THREE.Vector3(-14, 0, 6), radius: 2.8, action: 'sitChill' },
      { id: 'vibe', label: 'Agitar a pista', local: new THREE.Vector3(0, 0, 2), radius: 4.2, action: 'crowdVibe' },
      { id: 'exit', label: 'Sair para a rua', local: new THREE.Vector3(0, 0, 20.2), radius: 3.4, action: 'leaveVenue' }
    ];
    // objetos criados pela engine de mapas (editor)
    const colliders = [
      [-27, -21, -25, 21, 'parede'], [25, -21, 27, 21, 'parede'], [-27, -21, 27, -19, 'palco'],
      [12, 8.3, 24, 11.7, 'bar'], [-16, -16, 16, -9, 'palco']
    ];
    this._buildCustomObjects(g, venue.objects, `venue:${venue.id}`, interactions, colliders);
    const loc = this._register(`venue:${venue.id}`, {
      kind: KIND.VENUE,
      label: venue.nome,
      cityId: venue.cidade,
      venue,
      group: g,
      bounds: { minX: -25, maxX: 25, minZ: -19, maxZ: 19 },
      spawn: new THREE.Vector3(0, 0, 16),
      style: venue.tipo,
      interactions,
      colliderBoxes: colliders,
      npcCenter: new THREE.Vector3(0, 0, 1),
      npcRadius: 9.5,
      ambience: 'venue',
      music: true
    });
    loc.danceFloor = new THREE.Vector3(0, 0, 0);
    loc.bar = new THREE.Vector3(barX, 0, 8);
    loc.npcCount = venue.npcs || 10;
    // carros de som estacionados na festa (brasileiros/quadrados)
    this._parkSoundCars(g, venue.tipo === 'frevo' ? 2 : 4, new THREE.Vector3(0, 0, -16), venue.tipo === 'frevo' ? 7 : 10);
    // luz do local
    const light = new THREE.PointLight(new THREE.Color(venue.cor), 1.8, 38, 2);
    light.position.set(0, 6, 0);
    g.add(light);
    this.lights.push(light);
    return loc;
  }

  /* ---------------------------- casa ---------------------------- */
  _buildHome() {
    const m = this.assets.mesh;
    const vila = this.data.cidades.find((c) => c.casa) || this.data.cidades[0];
    const g = this._newGroup('casa:vila', vila.offset[0], vila.offset[2] + 390);
    g.add(m.ground(34, 30, 'grama', [8, 7]));
    // quintal / deck
    g.add(m.box(17, 0.16, 11, { map: 'madeira', repeat: [5, 3], color: '#b07a43' }, { position: [0, 0.08, 6] }));
    // casa estilo aberta
    g.add(m.box(16, 5.2, 10, { map: 'tijolo', repeat: [5, 2], color: '#f4a261' }, { position: [0, 2.6, -6] }));
    g.add(m.box(17, 0.4, 11, { color: '#5c2f2f' }, { position: [0, 5.4, -6] }));
    const roof = m.cone(9.5, 2.6, 4, { color: '#8f4646' }, { position: [0, 6.8, -6], rotation: [0, Math.PI / 4, 0] });
    g.add(roof);
    // porta e janelas
    g.add(m.box(2.4, 3.2, 0.2, { color: '#5e3a1f' }, { position: [0, 1.6, -0.9] }));
    for (const x of [-5.2, -2.8, 3.2, 5.4]) {
      g.add(m.plane(1.5, 1.4, { color: '#ffe8a3', basic: true }, { position: [x, 2.4, -0.95] }));
    }
    // varanda
    g.add(m.box(18, 0.25, 3, { map: 'madeira', repeat: [4, 1], color: '#8a5a33' }, { position: [0, 0.18, 1] }));
    for (const x of [-8, 8]) g.add(m.cylinder(0.1, 0.14, 3.2, 8, { color: '#6b4428' }, { position: [x, 1.7, 2.2] }));

    // área da resenha: caixa de som, mesa, luzes
    const tower = buildSpeakerTower(this.meshCtx, { height: 3, color: '#ff2d95', scale: 1 });
    tower.position.set(-4.8, 0, 6.2);
    g.add(tower);
    const tower2 = buildSpeakerTower(this.meshCtx, { height: 2, color: '#00e5ff', scale: 0.8 });
    tower2.position.set(5.5, 0, 6);
    g.add(tower2);
    const mesa = buildMesa(this.meshCtx, { color: '#ffd166' });
    mesa.position.set(0, 0, 7.5);
    g.add(mesa);
    for (let i = 0; i < 8; i++) {
      const lantern = m.sphere(0.12, { color: i % 2 ? '#ff2d95' : '#ffd166', basic: true }, { position: [-8 + i * 2.3, 3.5 + Math.sin(i) * 0.3, 2.5] });
      g.add(lantern);
    }
    const homeSign = this._sign('CASA DA VILA', '#ff2d95', '#ffd166', 'RESENHA • DESCANSO', 7, 1.6, [0, 3.2, 2.25]);
    g.add(homeSign);

    // interior simplificado (cama, geladeira, chuveiro) na parte de trás/lateral
    // cama
    const bed = new THREE.Group();
    bed.position.set(-11, 0, -2);
    bed.add(m.box(3.4, 0.55, 4.2, { color: '#7b2ff7' }, { position: [0, 0.35, 0] }));
    bed.add(m.box(3.2, 0.35, 3.9, { color: '#f8f0e3' }, { position: [0, 0.72, -0.1] }));
    bed.add(m.box(3.2, 0.18, 1, { color: '#ff2d95' }, { position: [0, 0.95, -1.35] }));
    g.add(bed);
    // geladeira
    g.add(m.box(1.3, 2.5, 1.2, { color: '#e5e7eb' }, { position: [10.8, 1.25, 0] }));
    g.add(m.box(1.32, 0.08, 1.24, { color: '#94a3b8' }, { position: [10.8, 1.6, 0] }));
    // chuveiro
    g.add(m.box(2.4, 2.4, 2.4, { map: 'azulejo', repeat: [2, 2], color: '#d8f3f7' }, { position: [10.8, 1.2, -5] }));
    g.add(m.cylinder(0.08, 0.08, 1, 6, { color: '#cbd5e1' }, { position: [10.8, 2.6, -5] }));
    // sofá
    g.add(m.box(4.2, 0.7, 1.4, { color: '#2ec4b6' }, { position: [5, 0.5, -2] }));
    g.add(m.box(4.2, 0.8, 0.3, { color: '#2ec4b6' }, { position: [5, 0.9, -2.65] }));

    // carros de som estacionados no quintal (resenha)
    this._parkSoundCars(g, 3, new THREE.Vector3(10, 0, 10), 4.5);
    this._addDoor(g, 0, 13.4, '#ff2d95', -1);

    const interactions = [
      { id: 'bed', label: 'Dormir', local: new THREE.Vector3(-11, 0, -2), radius: 2.8, action: 'sleep' },
      { id: 'shower', label: 'Tomar banho', local: new THREE.Vector3(10.8, 0, -5), radius: 2.6, action: 'shower' },
      { id: 'fridge', label: 'Abrir a geladeira', local: new THREE.Vector3(10.8, 0, 1.8), radius: 2.4, action: 'fridge' },
      { id: 'party', label: 'Começar/continuar resenha', local: new THREE.Vector3(0, 0, 6.5), radius: 4.5, action: 'party' },
      { id: 'homeMusic', label: 'Ligar/desligar som da casa', local: new THREE.Vector3(-4.8, 0, 7.3), radius: 2.8, action: 'homeMusic' },
      { id: 'buyHouse', label: 'Comprar casa própria (R$ 15.000)', local: new THREE.Vector3(5.8, 0, 2.2), radius: 2.4, action: 'buyHouse' },
      { id: 'exitHome', label: 'Sair de casa', local: new THREE.Vector3(0, 0, 13.2), radius: 3.4, action: 'exitHome' }
    ];
    const loc = this._register('home:vila', {
      kind: KIND.HOME,
      label: 'Casa da Vila',
      cityId: vila.id,
      group: g,
      bounds: { minX: -16, maxX: 16, minZ: -14, maxZ: 16 },
      spawn: new THREE.Vector3(0, 0, 11),
      style: 'casa',
      interactions,
      colliderBoxes: [
        [8.5, -7.5, 13, 1.7, 'eletro'], [-9.5, -14, -7, -4, 'cama'],
        [-11, -14, 11, -11.5, 'parede'], [-16, -14, -15.5, 14, 'parede'], [15.5, -14, 16, 14, 'parede']
      ],
      npcCenter: new THREE.Vector3(0, 0, 6),
      npcRadius: 7,
      ambience: 'home',
      music: false
    });
    loc.partyCenter = new THREE.Vector3(0, 0, 6);
    const light = new THREE.PointLight(0xff2d95, 1.2, 24, 2);
    light.position.set(0, 4.5, 6);
    g.add(light);
    this.lights.push(light);
    return loc;
  }

  /* --------------------------- loja --------------------------- */
  _buildStore(city) {
    const m = this.assets.mesh;
    const g = this._newGroup(`store:${city.id}`, city.offset[0], city.offset[2] + 470);
    g.add(m.ground(30, 24, 'azulejo', [6, 5]));
    g.add(m.box(24, 4.5, 16, { map: 'concreto', repeat: [6, 2], color: '#f8f0e3' }, { position: [0, 2.25, -3] }));
    g.add(m.box(25, 0.5, 17, { color: '#38b000' }, { position: [0, 4.7, -3] }));
    g.add(this._sign('MERCADO DA VILA', '#ffd166', '#38b000', 'BEBIDAS • GELO • COMIDA', 9, 2, [0, 4.8, 5.2], [0, Math.PI, 0]));
    // prateleiras
    for (let i = 0; i < 4; i++) {
      const x = -8 + i * 5;
      g.add(m.box(3.4, 2.2, 0.7, { map: 'metal', repeat: [2, 1], color: '#94a3b8' }, { position: [x, 1.1, -6] }));
      for (let j = 0; j < 6; j++) {
        g.add(m.cylinder(0.16, 0.2, 0.6, 7, { color: ['#ff2d95', '#00e5ff', '#ffd166', '#38b000', '#7b2ff7'][j % 5], basic: false }, { position: [x - 1.2 + j * 0.48, 1.55, -5.58] }));
      }
    }
    g.add(m.box(9, 1.2, 2.4, { map: 'madeira', repeat: [3, 1], color: '#7a4a21' }, { position: [0, 0.6, 3] }));
    g.add(this._sign('CAIXA', '#ffd166', '#ff5d5d', 'PAGUE AQUI', 5, 1.2, [0, 3, 3], [0, Math.PI, 0]));
    this._addDoor(g, 0, 10.7, '#ffd166', -1);
    const interactions = [
      { id: 'shop', label: 'Comprar bebidas, gelo e itens', local: new THREE.Vector3(0, 0, 4.2), radius: 4.8, action: 'openShop' },
      { id: 'exitStore', label: 'Sair do mercado', local: new THREE.Vector3(0, 0, 10.5), radius: 3.2, action: 'exitStore' }
    ];
    const loc = this._register(`store:${city.id}`, {
      kind: KIND.STORE, label: `Mercado — ${city.nome}`, cityId: city.id, group: g,
      bounds: { minX: -14, maxX: 14, minZ: -11, maxZ: 11 },
      spawn: new THREE.Vector3(0, 0, 8),
      style: 'casa', interactions,
      colliderBoxes: [[-14, -11, 14, -10, 'parede'], [-14, -10, -13, 11, 'parede'], [13, -10, 14, 11, 'parede'], [-4, -10, 4, -9, 'prateleira'], [-13, 1.6, 13, 4.4, 'balcao']],
      npcCenter: new THREE.Vector3(0, 0, 0), npcRadius: 7, ambience: 'city', music: false
    });
    return loc;
  }

  _buildPousada(city) {
    const m = this.assets.mesh;
    const g = this._newGroup(`pousada:${city.id}`, city.offset[0], city.offset[2] + 540);
    g.add(m.ground(26, 20, 'madeira', [5, 4]));
    g.add(m.box(20, 5, 14, { map: 'madeira', repeat: [5, 2], color: '#d9a066' }, { position: [0, 2.5, -2] }));
    g.add(m.box(21, 0.5, 15, { color: '#8f4646' }, { position: [0, 5.1, -2] }));
    g.add(this._sign('POUSADA', '#7dd3fc', '#ffffff', 'DESCANSO', 7, 1.6, [0, 4.6, 5.2], [0, Math.PI, 0]));
    const bed = m.box(3.2, 0.7, 4, { color: '#7b2ff7' }, { position: [-5, 0.5, -4] });
    g.add(bed);
    g.add(m.box(3, 0.5, 3.8, { color: '#f8f0e3' }, { position: [-5, 0.95, -4.1] }));
    this._addDoor(g, 0, 8.6, '#7dd3fc', -1);
    const interactions = [
      { id: 'sleepPousada', label: 'Dormir na pousada (R$ 40)', local: new THREE.Vector3(-5, 0, -1.2), radius: 3, action: 'sleepPousada' },
      { id: 'exitPousada', label: 'Sair da pousada', local: new THREE.Vector3(0, 0, 8.4), radius: 3, action: 'exitPousada' }
    ];
    return this._register(`pousada:${city.id}`, {
      kind: KIND.POUSADA, label: `Pousada — ${city.nome}`, cityId: city.id, group: g,
      bounds: { minX: -12, maxX: 12, minZ: -9, maxZ: 9 },
      spawn: new THREE.Vector3(0, 0, 6), style: 'casa', interactions,
      colliderBoxes: [[-12, -9, 12, -8, 'parede'], [-12, -8, -11, 9, 'parede'], [11, -8, 12, 9, 'parede']],
      npcCenter: new THREE.Vector3(0, 0, 0), npcRadius: 6, ambience: 'home', music: false
    });
  }

  /* -------------------- objetos da engine de mapas -------------------- */
  _buildCustomObjects(g, list, ownerId, interactions = [], colliders = null) {
    if (!Array.isArray(list) || !list.length) return;
    list.forEach((obj, i) => {
      let node;
      try { node = buildProp(this.meshCtx, obj, this.data); } catch (e) { return; }
      if (!node) return;
      node.userData.customObject = obj;
      node.userData.customIndex = i;
      node.userData.customOwner = ownerId;
      g.add(node);
      this.customNodes.set(`${ownerId}#${i}`, node);
      // colisor simples para blocos (paredes/caixas)
      if (colliders && obj.type === 'bloco') {
        const w = Number(obj.params?.w) || 4, d = Number(obj.params?.d) || 4;
        const s = Number(obj.scale) || 1;
        const hw = (w * s) / 2, hd = (d * s) / 2;
        const x = Number(obj.x) || 0, z = Number(obj.z) || 0;
        colliders.push([x - hw, z - hd, x + hw, z + hd, 'prop']);
      }
      // interação opcional (aplica função pronta sem programar)
      const it = obj.interaction;
      if (it && it.action) {
        interactions.push({
          id: `prop:${ownerId}:${i}`,
          label: it.label || 'Interagir',
          local: new THREE.Vector3(Number(obj.x) || 0, 0, Number(obj.z) || 0),
          radius: Number(it.radius) || 3.4,
          action: it.action,
          data: it.data || {},
          enabled: true
        });
      }
    });
  }

  /* -------------------------- garagem -------------------------- */
  _parkSoundCars(group, count, center, spread = 10, y = 0) {
    const defs = (this.data.carros || []).filter(Boolean);
    if (!defs.length) return;
    for (let i = 0; i < count; i++) {
      const def = defs[(i + 2) % defs.length];
      const car = buildCar(this.meshCtx, def, { castShadow: false });
      const a = (i / Math.max(1, count)) * Math.PI * 2;
      const r = spread * (0.58 + (i % 3) * 0.12);
      car.position.set(center.x + Math.cos(a) * r, y, center.z + Math.sin(a) * r);
      car.rotation.y = -a + Math.PI * 0.5;
      car.userData.parkedSoundCar = true;
      group.add(car);
    }
  }

  _buildAdega(city) {
    const m = this.assets.mesh;
    const g = this._newGroup(`adega:${city.id}`, city.offset[0], city.offset[2] + 500);
    g.add(m.ground(26, 20, 'azulejo', [5, 4]));
    g.add(m.box(20, 4.2, 14, { map: 'concreto', repeat: [5, 2], color: '#eef2f7' }, { position: [0, 2.1, -2] }));
    g.add(m.box(21, 0.45, 15, { color: '#00a8cc' }, { position: [0, 4.35, -2] }));
    g.add(this._sign('ADEGA 24H', '#00e5ff', '#ffd166', 'GELADA • RÁPIDA', 8, 1.8, [0, 4.4, 5.2], [0, Math.PI, 0]));
    // geladeiras / prateleiras
    for (let i = 0; i < 4; i++) {
      const x = -6 + i * 4;
      g.add(m.box(2.4, 2.4, 0.7, { color: '#1a1a22' }, { position: [x, 1.2, -5.5] }));
      g.add(m.box(2.45, 0.1, 0.75, { color: '#7dd3fc', basic: true }, { position: [x, 2.45, -5.5] }));
      for (let j = 0; j < 4; j++) {
        g.add(m.cylinder(0.14, 0.18, 0.55, 7, { color: ['#ffd166', '#ff2d95', '#00e5ff', '#39ff88'][j % 4] }, { position: [x - 0.7 + j * 0.45, 1.45, -5.1] }));
      }
    }
    // balcão
    g.add(m.box(7, 1.1, 2.2, { map: 'madeira', repeat: [2, 1], color: '#6b3f1f' }, { position: [0, 0.55, 2.8] }));
    g.add(m.box(7.2, 0.12, 2.4, { color: '#ffd166', basic: true }, { position: [0, 1.16, 2.8] }));
    g.add(m.box(0.7, 0.35, 0.5, { color: '#222' }, { position: [0.8, 1.35, 2.6] }));
    g.add(m.cylinder(0.16, 0.2, 0.55, 8, { color: '#39ff88' }, { position: [-1.2, 1.42, 2.6] }));
    g.add(m.cylinder(0.16, 0.2, 0.55, 8, { color: '#ff2d95' }, { position: [-1.7, 1.42, 2.6] }));
    // freezer lateral
    g.add(m.box(2.2, 1.4, 1.2, { color: '#dbeafe' }, { position: [7.2, 0.7, -1] }));
    g.add(m.box(2.25, 0.08, 1.25, { color: '#93c5fd', basic: true }, { position: [7.2, 1.45, -1] }));
    // mesa de resenha dentro da adega
    g.add(m.box(1.6, 0.08, 1.6, { color: '#8b5a2b' }, { position: [-6.5, 0.9, 1.5] }));
    g.add(m.cylinder(0.08, 0.12, 0.9, 8, { color: '#6b3f1f' }, { position: [-6.5, 0.45, 1.5] }));
    for (const [bx, bz] of [[-7.8, 1.5], [-5.2, 1.5]]) g.add(m.box(0.7, 0.5, 0.7, { color: '#444' }, { position: [bx, 0.25, bz] }));
    // atendente visual
    const atend = buildCharacter(this.meshCtx, { id: 'atendente-adega', nome: 'Atendente', altura: 1.72, pele: '#b97545', cabelo: 'curto', corCabelo: '#1a120f', roupa: '#00a8cc', roupaTipo: 'camiseta', acessorio: 'bone' }, true, { castShadow: false });
    atend.position.set(0, 0, 1.2);
    atend.rotation.y = Math.PI;
    g.add(atend);
    for (let i = 0; i < 3; i++) g.add(m.cylinder(0.06, 0.05, 0.16, 8, { color: i === 1 ? '#ff2d95' : '#ffd166', basic: true }, { position: [-6.9 + i * 0.35, 1.02, 1.5] }));
    this._addDoor(g, 0, 9.0, '#00e5ff', -1);

    const interactions = [
      { id: 'shop', label: 'Comprar na adega', local: new THREE.Vector3(0, 0, 4), radius: 4.2, action: 'openShop' },
      { id: 'drinkAdega', label: 'Pegar uma bebida gelada', local: new THREE.Vector3(6.5, 0, 0.8), radius: 2.4, action: 'quickAdegaDrink' },
      { id: 'sitAdega', label: 'Sentar e tomar um gole', local: new THREE.Vector3(-6.5, 0, 2.8), radius: 2.2, action: 'sitAdega' },
      { id: 'jobAdega', label: 'Fazer turno na adega', local: new THREE.Vector3(-5.5, 0, 5.0), radius: 2.8, action: 'jobAdega' },
      { id: 'exitAdega', label: 'Sair da adega', local: new THREE.Vector3(0, 0, 8.8), radius: 3.0, action: 'exitAdega' }
    ];
    return this._register(`adega:${city.id}`, {
      kind: KIND.STORE, label: `Adega 24H — ${city.nome}`, cityId: city.id, group: g,
      bounds: { minX: -12, maxX: 12, minZ: -9, maxZ: 9 },
      spawn: new THREE.Vector3(0, 0, 7),
      style: 'casa', interactions,
      colliderBoxes: [[-12,-9,12,-8,'parede'],[-12,-8,-11,9,'parede'],[11,-8,12,9,'parede'],[-12,8,-2,9,'parede'],[2,8,12,9,'parede'],[-3.5,1.7,3.5,3.9,'balcao'],[-7.2,0.8,-5.8,2.2,'mesa']],
      npcCenter: new THREE.Vector3(0, 0, 0), npcRadius: 5, ambience: 'home', music: false
    });
  }

  _buildGarage() {
    const m = this.assets.mesh;
    const vila = this.data.cidades[0];
    const g = this._newGroup('garage:vila', vila.offset[0], vila.offset[2] + 600);
    g.add(m.ground(34, 28, 'concreto', [7, 6]));
    // estrutura da garagem
    g.add(m.box(30, 6, 4, { map: 'metal', repeat: [6, 1], color: '#3a3546' }, { position: [0, 3, -11] }));
    g.add(m.box(1, 5.2, 24, { map: 'metal', repeat: [1, 5], color: '#2f2b3a' }, { position: [-15.5, 2.6, 0] }));
    g.add(m.box(1, 5.2, 24, { map: 'metal', repeat: [1, 5], color: '#2f2b3a' }, { position: [15.5, 2.6, 0] }));
    g.add(m.box(30, 0.35, 24, { color: '#4a4458' }, { position: [0, 5.2, 0] }));
    g.add(this._sign('GARAGEM DO SOM', '#00e5ff', '#7b2ff7', 'CARROS DE SOM • TUNAGEM', 10, 2, [0, 5.2, 11.3], [0, Math.PI, 0]));
    g.add(m.box(28, 0.2, 0.8, { color: '#00e5ff', basic: true }, { position: [0, 0.08, 8] }));
    // faixas de vaga
    for (const x of [-9, 0, 9]) {
      g.add(m.box(0.12, 0.04, 8, { color: '#ffd166', basic: true }, { position: [x - 3.2, 0.03, -2] }));
      g.add(m.box(0.12, 0.04, 8, { color: '#ffd166', basic: true }, { position: [x + 3.2, 0.03, -2] }));
    }
    // carros de exposição (modelos reais)
    const displayCars = this.data.carros.slice(0, 3);
    displayCars.forEach((def, i) => {
      const car = buildCar(this.meshCtx, def, { castShadow: false });
      car.position.set(-9 + i * 9, 0, -2.2);
      car.rotation.y = Math.PI;
      car.userData.parkedSoundCar = true;
      g.add(car);
    });
    // bancada/ferramentas
    g.add(m.box(7, 1.1, 1.8, { map: 'madeira', repeat: [2, 1], color: '#6b3f1f' }, { position: [-10, 0.55, 6.2] }));
    g.add(m.box(0.6, 0.6, 0.6, { color: '#c0392b' }, { position: [-12.5, 1.45, 6.1] }));
    g.add(m.box(0.9, 0.3, 0.4, { color: '#444' }, { position: [-11.2, 1.3, 6.1] }));
    // pneus empilhados
    for (let i = 0; i < 3; i++) g.add(m.cylinder(0.42, 0.42, 0.28, 10, { color: '#111116' }, { position: [10.5, 0.16 + i * 0.3, 6.2] }));
    // mecânico visual
    const mech = buildCharacter(this.meshCtx, { id: 'mecanico', nome: 'Mecânico', altura: 1.76, pele: '#8d5524', cabelo: 'curto', corCabelo: '#1a120f', roupa: '#3a3a3a', roupaTipo: 'camiseta', acessorio: 'bone' }, true, { castShadow: false });
    mech.position.set(-8.5, 0, 4.8);
    mech.rotation.y = 0.2;
    g.add(mech);
    this._addDoor(g, 0, 12.7, '#00e5ff', -1);

    const interactions = [
      { id: 'buyCar', label: 'Comprar / trocar carro de som', local: new THREE.Vector3(0, 0, 5), radius: 4.4, action: 'openGarage' },
      { id: 'buyCar2', label: 'Ver carro de som (esquerda)', local: new THREE.Vector3(-9, 0, 2.5), radius: 2.8, action: 'openGarage' },
      { id: 'buyCar3', label: 'Ver carro de som (direita)', local: new THREE.Vector3(9, 0, 2.5), radius: 2.8, action: 'openGarage' },
      { id: 'exitGarage', label: 'Sair da garagem', local: new THREE.Vector3(0, 0, 12.5), radius: 3.4, action: 'exitGarage' }
    ];
    return this._register('garage:vila', {
      kind: KIND.GARAGE, label: 'Garagem do Som', cityId: 'vila', group: g,
      bounds: { minX: -16, maxX: 16, minZ: -12, maxZ: 12 },
      spawn: new THREE.Vector3(0, 0, 10), style: 'funk', interactions,
      colliderBoxes: [[-16, -12, 16, -11, 'parede'], [-16, -11, -15, 12, 'parede'], [15, -11, 16, 12, 'parede'], [-13.5,5.2,-6.5,7.2,'bancada']],
      npcCenter: new THREE.Vector3(0, 0, 0), npcRadius: 8, ambience: 'city', music: false
    });
  }

  /* ----------------------- distribuidora ----------------------- */
  _buildDistributor(city = this.data.cidades[0]) {
    const m = this.assets.mesh;
    const g = this._newGroup(`distribuidora:${city.id}`, city.offset[0], city.offset[2] + 660);
    g.add(m.ground(36, 28, 'concreto', [7, 6]));
    g.add(m.box(32, 6.5, 4, { map: 'metal', repeat: [7, 1], color: '#6b707b' }, { position: [0, 3.25, -12] }));
    g.add(this._sign('DISTRIBUIDORA', '#ff9f1c', '#ff2d95', 'TRABALHO • ENTREGAS', 10, 2, [0, 5.8, 12], [0, Math.PI, 0]));
    // pilhas de caixas
    for (let i = 0; i < 18; i++) {
      const stack = 1 + (i % 3);
      const x = -13 + (i % 6) * 5.2;
      const z = -8 + Math.floor(i / 6) * 4.2;
      for (let j = 0; j < stack; j++) {
        g.add(m.box(1.6, 1.2, 1.6, { map: 'madeira', repeat: [1, 1], color: '#c98a3d' }, { position: [x, 0.7 + j * 1.25, z] }));
      }
    }
    // caminhão
    const truck = new THREE.Group();
    truck.position.set(11, 0, -3);
    truck.add(m.box(2.4, 2.2, 4.5, { color: '#ff9f1c' }, { position: [0, 1.7, 0.6] }));
    truck.add(m.box(2.4, 2.8, 6.5, { color: '#f8f0e3' }, { position: [0, 2, -4.5] }));
    truck.add(m.box(2.3, 1.5, 2.2, { color: '#ff9f1c' }, { position: [0, 2.3, 4.8] }));
    for (const x of [-1.2, 1.2]) for (const z of [-6, 2]) {
      truck.add(m.cylinder(0.5, 0.5, 0.35, 10, { color: '#111116' }, { position: [x, 0.5, z], rotation: [0, 0, Math.PI / 2] }));
    }
    g.add(truck);
    g.add(m.box(10, 1.2, 2.4, { map: 'madeira', repeat: [3, 1], color: '#7a4a21' }, { position: [-7, 0.6, 6] }));
    this._addDoor(g, 0, 13.3, '#ff9f1c', -1);
    const interactions = [
      { id: 'work', label: 'Fazer turno na distribuidora', local: new THREE.Vector3(-7, 0, 8), radius: 4.2, action: 'jobDistributor' },
      { id: 'delivery', label: 'Pegar entrega de bebidas', local: new THREE.Vector3(11, 0, 7.5), radius: 4.2, action: 'jobDelivery' },
      { id: 'jobMontagem', label: 'Pegar montagem de som', local: new THREE.Vector3(2, 0, 8), radius: 3.4, action: 'jobMontagem' },
      { id: 'exitDistributor', label: 'Sair da distribuidora', local: new THREE.Vector3(0, 0, 13), radius: 3.4, action: 'exitDistributor' }
    ];
    return this._register(`distribuidora:${city.id}`, {
      kind: KIND.DISTRIBUTOR, label: `Distribuidora — ${city.nome}`, cityId: city.id, group: g,
      bounds: { minX: -17, maxX: 17, minZ: -12, maxZ: 12 },
      spawn: new THREE.Vector3(0, 0, 10), style: 'funk', interactions,
      colliderBoxes: [[-17,-12,17,-11,'parede'],[-17,-11,-16,12,'parede'],[16,-11,17,12,'parede'],[-17,11,-2,12,'parede'],[2,11,17,12,'parede']],
      npcCenter: new THREE.Vector3(0, 0, 0), npcRadius: 9, ambience: 'city', music: false
    });
  }

  _buildDeliveryMarker(city) {
    const m = this.assets.mesh;
    const g = new THREE.Group();
    g.position.set(city.offset[0] + 38, 0, city.offset[2] + 16);
    g.visible = false;
    const ring = m.torus(1.6, 0.12, 8, 22, { color: '#38b000', basic: true }, { position: [0, 0.12, 0], rotation: [-Math.PI / 2, 0, 0] });
    g.add(ring);
    const beam = m.cylinder(0.15, 0.6, 6, 10, { color: '#38b000', basic: true, transparent: true, opacity: 0.25, depthWrite: false }, { position: [0, 3, 0] });
    g.add(beam);
    g.add(this._sign('PONTO DE ENTREGA', '#38b000', '#ffd166', 'ENTREGAS', 4.5, 1.2, [0, 3.4, 0]));
    this.root.add(g);
    this.deliveryMarkers.set(city.id, g);
    return g;
  }

  /* ------------------------- carro ------------------------- */
  _buildCar(def) {
    this.carDef = def;
    const car = buildCar(this.meshCtx, def, { castShadow: true });
    this.scene.add(car);
    this.carRoot = car;
    this.carRoot.userData.carDef = def;
    return car;
  }

  setCar(def, { cityId = 'vila' } = {}) {
    if (this.carRoot) this.carRoot.removeFromParent();
    const car = this._buildCar(def);
    const pos = this.carPositions.get(cityId) || this.locations.get(`city:${cityId}`)?.carSpot || new THREE.Vector3(0, 0, 10);
    car.position.set(pos.x, 0, pos.z);
    if (pos.yaw != null) car.rotation.y = pos.yaw;
    const currentCity = this.current?.kind === KIND.CITY ? this.current.cityId : this.state.currentCityId;
    car.visible = currentCity === cityId;
    return car;
  }

  placeCarAt(cityId, x, z, yaw = 0) {
    if (!this.carRoot) return;
    this.carPositions.set(cityId, { x, z, yaw });
    this.carRoot.position.set(x, 0, z);
    this.carRoot.rotation.y = yaw;
  }

  /* ------------------------- viagem ------------------------- */
  cityLocation(cityId) { return this.locations.get(`city:${cityId}`); }
  venueLocation(venueId) { return this.locations.get(`venue:${venueId}`); }
  homeLocation() { return this.locations.get('home:vila'); }
  storeLocation(cityId) { return this.locations.get(`store:${cityId}`); }
  pousadaLocation(cityId) { return this.locations.get(`pousada:${cityId}`); }
  garageLocation() { return this.locations.get('garage:vila'); }
  distributorLocation(cityId = 'vila') { return this.locations.get(`distribuidora:${cityId}`) || this.locations.get('distribuidora:vila'); }

  setLocation(locationId, { teleport = true, player = null, silent = false } = {}) {
    const loc = this.locations.get(locationId);
    if (!loc) return null;
    for (const l of this.locations.values()) l.group.visible = false;
    loc.group.visible = true;
    this.current = loc;
    if (this.carRoot) {
      this.carRoot.visible = loc.kind === KIND.CITY;
      if (loc.kind === KIND.CITY) {
        const carPos = this.carPositions.get(loc.cityId);
        if (carPos) this.carRoot.position.set(carPos.x, 0, carPos.z);
      }
    }
    if (this.delivery.active) {
      for (const [id, marker] of this.deliveryMarkers) marker.visible = id === this.delivery.cityId;
    }
    if (teleport && player) {
      const spawn = this._worldPos(loc, loc.spawn);
      player.spawnAt(spawn.x, spawn.z, loc.kind === KIND.CITY ? Math.PI : Math.PI);
    }
    if (!silent) this.audio?.sfx('whoosh');
    return loc;
  }

  collide(pos, radius = 0.35) {
    const loc = this.current;
    if (!loc) return pos;
    const local = new THREE.Vector3(pos.x - loc.center.x, 0, pos.z - loc.center.z);
    loc.collider.resolve(local, radius);
    return new THREE.Vector3(local.x + loc.center.x, pos.y || 0, local.z + loc.center.z);
  }

  collideCar(pos, radius = 1.3) {
    const loc = this.current;
    if (!loc) return { hit: false };
    const local = new THREE.Vector3(pos.x - loc.center.x, 0, pos.z - loc.center.z);
    const beforeX = local.x, beforeZ = local.z;
    const hit = loc.collider.resolve(local, radius);
    return {
      hit,
      x: local.x + loc.center.x,
      z: local.z + loc.center.z,
      bounce: hit ? -0.18 : 0,
      movedX: beforeX !== local.x,
      movedZ: beforeZ !== local.z
    };
  }

  heightAt() { return 0; }

  visibleNPCs() {
    const loc = this.current;
    if (!loc || !['venue', 'city', 'home'].includes(loc.kind)) return false;
    return true;
  }

  npcSpawnInfo() {
    const loc = this.current;
    if (!loc) return null;
    return {
      center: new THREE.Vector3(loc.center.x + loc.npcCenter.x, 0, loc.center.z + loc.npcCenter.z),
      radius: loc.npcRadius,
      style: loc.style,
      count: loc.npcCount || 6,
      venue: loc.venue || null,
      city: loc.city || this.data.cidades.find((c) => c.id === loc.cityId)
    };
  }

  interactions() {
    const loc = this.current;
    if (!loc) return [];
    const out = [];
    for (const it of loc.interactions) {
      if (!it.enabled) continue;
      out.push({ ...it, position: this._worldPos(loc, it.local) });
    }
    if (loc.kind === KIND.CITY && this.carRoot && this.carRoot.visible) {
      out.push({
        id: 'carro', label: 'Entrar no carro de som', action: 'enterCar',
        position: this.carRoot.position.clone(), radius: 3.4, data: { car: this.carDef }
      });
    }
    if (loc.kind === KIND.CITY && this.delivery.active && this.delivery.cityId === loc.cityId) {
      const marker = this.deliveryMarkers.get(loc.cityId);
      if (marker) {
        out.push({
          id: 'deliveryPoint', label: 'Entregar o pedido', action: 'deliverJob',
          position: marker.position.clone(), radius: 3.6, data: {}
        });
      }
    }
    return out;
  }

  nearestInteraction(playerPos, maxDist = 3.6) {
    let best = null, bd = maxDist;
    for (const it of this.interactions()) {
      const d = it.position.distanceTo(playerPos);
      if (d < bd) { bd = d; best = { ...it, distance: d }; }
    }
    return best;
  }

  interactionById(id) {
    return this.interactions().find((i) => i.id === id) || null;
  }

  setDelivery(cityId, active = true) {
    this.delivery.active = active;
    this.delivery.cityId = cityId;
    for (const [id, marker] of this.deliveryMarkers) marker.visible = active && id === cityId && this.current?.cityId === id;
  }

  update(dt) {
    this.time += dt;
    for (const light of this.lights) {
      if (!light.parent?.parent?.visible && !light.parent?.visible) continue;
      const s = Math.sin(this.time * 4 + light.position.x) * 0.22;
      light.intensity = 1.5 + s;
    }
    // pulso de letreiros/fitas neon
    if (this.current) {
      const t = this.time;
      this.current.group.traverse((o) => {
        if (o.userData?.neon?.glowMat) {
          o.userData.neon.glowMat.opacity = 0.16 + Math.abs(Math.sin(t * 2.4 + (o.userData.neon.phase || 0))) * 0.16;
        }
        if (o.userData?.spin) o.rotation.y += dt * 0.7;
      });
    }
    this.deliveryMarkers.forEach((marker) => {
      if (marker.visible) marker.rotation.y += dt * 0.8;
    });
  }

  locationLabel(loc = this.current) {
    if (!loc) return '—';
    return loc.label;
  }

  cityName(cityId) {
    return this.data.cidades.find((c) => c.id === cityId)?.nome || cityId;
  }
}
