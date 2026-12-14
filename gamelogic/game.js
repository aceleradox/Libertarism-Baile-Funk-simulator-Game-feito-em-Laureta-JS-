import * as THREE from 'three';
import { Input, Player, CarController } from './player.js';
import { NPCManager } from './npc.js';
import { World } from './world.js';
import { CHATTER, PERSONALIDADES, MENSAGENS, RESPOSTAS, LIGACOES, limparNome } from './dialogos.js';
import { serverStore } from './servers.js';
import { applyRendererSettings } from './config.js';
import {
  clamp, chance, deepClone, deepMerge, formatClock, formatMoney,
  pick, rand, randInt, uid, dayStamp, timeGreeting
} from './utils.js';

/* ============================================================
   GAME.JS
   O maestro do jogo: tempo, necessidades, economia, NTC,
   interações, bailes, frevos, resenhas, celular e trabalhos.
   ============================================================ */

const APPBAR = ['#f2c9a0', '#d9a066', '#b97545', '#8d5524', '#5c3317', '#3b1f0f'];
const HAIR_STYLES = ['curto', 'cacheado', 'liso', 'preso', 'trancas'];
const OUTFITS = ['#ff2d95', '#7b2ff7', '#00e5ff', '#ffd166', '#38b000', '#ff5d5d', '#f8f0e3', '#242038'];

function makeAppearance(data) {
  return {
    altura: rand(1.68, 1.8),
    pele: pick(APPBAR),
    cabelo: pick(HAIR_STYLES),
    corCabelo: pick(data.jogador?.cabelos || ['#150f0c', '#4a2c1a']),
    roupa: pick(OUTFITS),
    roupaTipo: pick(['camiseta', 'regata', 'jaqueta'])
  };
}

function createInitialState(data, options = {}) {
  const s = data.jogo.inicio;
  const appearance = {
    ...makeAppearance(data),
    ...(options.appearance || {}),
    altura: options.altura || options.appearance?.altura || rand(1.68, 1.8)
  };
  const car = data.carros.find((c) => c.inicial) || data.carros[0];
  const nina = data.mulheres.find((w) => w.ex) || data.mulheres[0];
  const now = Date.now();
  return {
    version: 1,
    playerName: options.name || data.jogador.nomePadrao,
    appearance,
    money: s.dinheiro,
    ntc: s.ntc || 0,
    ntcTotal: s.ntc || 0,
    ntcEarnedToday: 0,
    ntcStreak: 0,
    ntcBuffer: 0,
    day: s.dia,
    clock: s.hora * 60,
    needs: {
      energia: s.energia, sede: s.sede, fome: s.fome,
      higiene: s.higiene, social: s.social, alegria: 58
    },
    reputation: s.reputacao || 0,
    followers: 0,
    inventory: [
      { id: 'agua', qty: 2 },
      { id: 'cerveja', qty: 2 },
      { id: 'gelo_limao', qty: 1 }
    ],
    customDrinks: [],
    owned: [],
    garage: [car.id],
    currentCarId: car.id,
    upgrades: { som: 0, neon: 0, casa: 0 },
    ownsHouse: false,
    relationships: {},
    contacts: [{
      id: nina.id, nome: nina.nome, apelido: nina.apelido || 'Ex',
      ex: true, personalidade: nina.personalidade, musica: nina.musica
    }],
    messages: [{
      id: uid('msg'), contactId: nina.id, from: nina.id, mine: false,
      text: 'up up up', at: now - 60000
    }],
    unread: { [nina.id]: 1 },
    party: { active: false, guests: [], startedAt: 0, endsAt: 0, style: 'casa', earned: false },
    jobs: {
      lastShiftDay: 0,
      lastInfluencerAt: 0,
      deliveriesToday: 0,
      deliveryDay: 0,
      delivery: null,
      completedSuits: 0,
      shifts: 0,
      influencerPosts: 0,
      lastAdegaDay: 0,
      lastMontagemDay: 0
    },
    locationId: 'city:vila',
    currentCityId: 'vila',
    visitedVenues: [],
    carMusic: true,
    homeMusic: false,
    activeDelivery: null,
    stats: {
      dances: 0, drinks: 0, parties: 0, conversations: 0,
      deliveries: 0, shifts: 0, influencer: 0, travels: 0, cars: 1
    },
    flags: { lastDanceNtcAt: 0, lastFaintAt: 0, tutorialDone: false },
    createdAt: now,
    lastSavedAt: 0
  };
}

export class Game {
  constructor({ scene, camera, renderer, assets, audio, settings, data, ui = null }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.assets = assets;
    this.audio = audio;
    this.settings = settings;
    this.data = data;
    this.ui = ui;
    this.bugHunt = null;

    this.started = false;
    this.paused = true;
    this.running = false;
    this.serverId = '';
    this.serverName = '';
    this.createdAt = Date.now();
    this.realTime = 0;
    this.updateTick = 0;
    this.hudTick = 0;
    this.envTick = 0;
    this.autosaveTimer = 0;
    this.messageTimer = rand(35, 70);
    this.needsFaintGuard = false;
    this.activeNpc = null;
    this.lastPromptKey = '';
    this.travelPending = null;

    this.state = createInitialState(data);
    this.input = new Input().install(document);
    this.world = new World({ scene, assets, audio, state: this.state, settings });
    this.world.build(data);
    this.player = new Player({
      scene, camera, assets, state: this.state, audio, world: this.world,
      input: this.input, settings
    });
    this.npcs = new NPCManager({
      scene, camera, renderer, assets, audio, world: this.world,
      state: this.state, ui, game: this
    });
    this.car = new CarController({
      scene, camera, assets, audio, world: this.world, input: this.input,
      state: this.state, settings, ui
    });
    this.carDef = this.currentCarDef();
    this.world.setCar(this.carDef, { cityId: 'vila' });
    this.car.bind(this.world.carRoot, this.carDef);
    this.world.setLocation('city:vila', { player: this.player, silent: true });
    this.player.spawnAt(-30, -8, Math.PI);
    this.npcs.spawnCity(this.data.cidades[0], {
      center: { x: 0, z: 0 }, radius: 20,
      count: Math.min(5, this.settings?.get?.('graphics.maxNpcs', 16) || 5)
    });
    this.audio?.setToast?.((msg, type) => this.notify(msg, type || 'info'));
    this.staticMode = typeof document !== 'undefined'
      && (document.querySelector('meta[name="lbf-mode"]')?.content === 'static' || window.__LBF_STATIC__ === true);
    if (!this.staticMode) this.audio?.discoverServerFiles?.().catch?.(() => {});
  }

  bindUI(ui) {
    this.ui = ui;
    this.npcs.ui = ui;
    this.car.ui = ui;
    return this;
  }

  /* ------------------------- estado / ajuda ------------------------- */
  resetState(fresh) {
    for (const key of Object.keys(this.state)) delete this.state[key];
    Object.assign(this.state, fresh);
    this.player.state = this.state;
    this.npcs.state = this.state;
    this.car.state = this.state;
  }

  get loc() { return this.world.current; }
  get locationKind() { return this.loc?.kind || 'city'; }
  get currentCity() { return this.data.cidades.find((c) => c.id === this.state.currentCityId) || this.data.cidades[0]; }
  get currentVenue() { return this.loc?.venue || null; }
  get isDriving() { return this.car.driving; }
  get clock() { return this.state.clock; }

  itemDef(id) {
    return this.data.itens.find((i) => i.id === id)
      || (this.state.customDrinks || []).find((i) => i.id === id)
      || null;
  }

  inventoryEntry(id) { return this.state.inventory.find((e) => e.id === id) || null; }
  inventoryCount(id) { return this.inventoryEntry(id)?.qty || 0; }

  addItem(id, qty = 1) {
    const def = this.itemDef(id);
    if (!def) return false;
    const entry = this.inventoryEntry(id);
    if (entry) entry.qty += qty;
    else this.state.inventory.push({ id, qty });
    return true;
  }

  removeItem(id, qty = 1) {
    const entry = this.inventoryEntry(id);
    if (!entry || entry.qty < qty) return false;
    entry.qty -= qty;
    if (entry.qty <= 0) this.state.inventory = this.state.inventory.filter((e) => e !== entry);
    return true;
  }

  hasItem(id) { return this.inventoryCount(id) > 0; }
  hasStyleItem(id) { return this.state.owned.includes(id) || this.hasItem(id); }

  ownsCar(id) { return this.state.garage.includes(id); }

  carById(id) { return this.data.carros.find((c) => c.id === id) || this.data.carros[0]; }

  currentCarDef() {
    const base = this.carById(this.state?.currentCarId);
    return this.applyCarUpgrades(base);
  }

  applyCarUpgrades(base) {
    const def = { ...base };
    const up = this.state?.upgrades || { som: 0, neon: 0 };
    def.speakers = Math.min(10, (base.speakers || 2) + (up.som || 0) * 2);
    def.estilo = (base.estilo || 0) + (up.som || 0) * 3 + (up.neon || 0) * 2;
    return def;
  }

  computeStyle() {
    const base = this.data.jogo.inicio.estiloBase || 12;
    let style = base;
    style += (this.state.reputation || 0) * (this.data.jogo.estilo?.porReputacao || 0.06);
    const car = this.carDef || this.currentCarDef();
    style += car.estilo || 0;
    style += (this.state.upgrades.som || 0) * (this.data.jogo.estilo?.porUpgradeSom || 3);
    style += (this.state.upgrades.neon || 0) * (this.data.jogo.estilo?.porUpgradeNeon || 2);
    const seen = new Set();
    for (const id of this.state.owned) {
      if (seen.has(id)) continue;
      seen.add(id);
      const item = this.itemDef(id);
      if (item?.estilo) style += item.estilo;
    }
    return Math.round(style * 10) / 10;
  }

  venueRequirementText(venue) {
    const missing = [];
    for (const id of venue.requer || []) {
      if (!this.hasStyleItem(id)) missing.push(this.itemDef(id)?.nome || id);
    }
    return missing;
  }

  venueIsOpen(venue) {
    const h = this.state.clock / 60;
    const abre = Number(venue.abre ?? 20);
    const fecha = Number(venue.fecha ?? 5);
    if (fecha > abre) return h >= abre && h < fecha;
    return h >= abre || h < fecha;
  }

  /* --------------------------- notificações --------------------------- */
  notify(text, type = 'info') {
    this.ui?.toast?.(text, type);
    if (type === 'error') this.audio?.sfx?.('error');
  }

  fx(name, opts) { this.audio?.sfx?.(name, opts); }

  /* ------------------------- dinheiro / NTC ------------------------- */
  spendMoney(value) {
    const v = Math.max(0, Number(value) || 0);
    if (this.state.money < v) return false;
    this.state.money -= v;
    return true;
  }

  earnMoney(value, { silent = false } = {}) {
    const v = Math.max(0, Number(value) || 0);
    this.state.money += v;
    if (!silent) this.fx('sell');
    return v;
  }

  earnNtc(amount, reason = '') {
    const cfg = this.data.jogo.economia.ntc;
    const n = Math.max(0, Number(amount) || 0);
    if (!n) return 0;
    const room = Math.max(0, (cfg.limiteDiario || 40) - (this.state.ntcEarnedToday || 0));
    const gain = Math.min(n, room);
    if (gain <= 0) {
      if (reason) this.notify('Limite diário de NTC atingido. Volte amanhã.', 'warn');
      return 0;
    }
    this.state.ntc += gain;
    this.state.ntcTotal = (this.state.ntcTotal || 0) + gain;
    this.state.ntcEarnedToday += gain;
    return gain;
  }

  convertNtc(amount) {
    const cfg = this.data.jogo.economia.ntc.conversao;
    const n = Math.floor(Number(amount) || 0);
    if (n < cfg.ntcMinimo) {
      this.notify(`Mínimo de ${cfg.ntcMinimo} NTC para converter.`, 'warn');
      return false;
    }
    if (n > cfg.maxPorVez) {
      this.notify(`Máximo de ${cfg.maxPorVez} NTC por conversão.`, 'warn');
      return false;
    }
    if (Math.floor(this.state.ntc) < n) {
      this.notify('Você não tem esse NTC.', 'warn');
      return false;
    }
    this.state.ntc -= n;
    const money = n * cfg.reaisPorNtc;
    this.state.money += money;
    this.fx('buy');
    this.notify(`${n} NTC viraram ${formatMoney(money)}.`, 'success');
    return true;
  }

  earnTimeNtc(dt, gameMinutes) {
    const cfg = this.data.jogo.economia.ntc;
    const amount = (cfg.porMinutoReal || 0) * (dt / 60) + (cfg.porMinutoJogo || 0) * gameMinutes;
    const room = Math.max(0, (cfg.limiteDiario || 40) - (this.state.ntcEarnedToday || 0));
    if (room <= 0) return;
    const gain = Math.min(amount, room);
    this.state.ntc += gain;
    this.state.ntcTotal = (this.state.ntcTotal || 0) + gain;
    this.state.ntcEarnedToday += gain;
  }

  addReputation(value) {
    this.state.reputation = Math.max(0, (this.state.reputation || 0) + (Number(value) || 0));
  }

  applyEffects(effects = {}, multiplier = 1) {
    for (const [key, raw] of Object.entries(effects || {})) {
      const v = (Number(raw) || 0) * multiplier;
      if (this.state.needs[key] != null) {
        this.state.needs[key] = clamp(this.state.needs[key] + v, 0, 100);
      }
    }
  }

  /* --------------------------- tempo --------------------------- */
  spendMinutes(minutes, { needs = true, playtime = true } = {}) {
    const m = Math.max(0, Number(minutes) || 0);
    if (!m) return;
    if (needs) {
      const rates = this.data.jogo.necessidades || {};
      const hours = m / 60;
      const dec = {
        energia: rates.energiaPorHora || 4.2,
        sede: rates.sedePorHora || 5,
        fome: rates.fomePorHora || 4,
        higiene: rates.higienePorHora || 2.4,
        social: rates.socialPorHora || 3.6,
        alegria: 1.9
      };
      for (const [key, rate] of Object.entries(dec)) {
        this.state.needs[key] = clamp((this.state.needs[key] || 0) - rate * hours, 0, 100);
      }
    }
    this.state.clock += m;
    let wrapped = 0;
    while (this.state.clock >= 1440) {
      this.state.clock -= 1440;
      wrapped++;
    }
    while (this.state.clock < 0) {
      this.state.clock += 1440;
      wrapped--;
    }
    for (let i = 0; i < Math.max(0, wrapped); i++) this.nextDay();
    if (playtime) this.earnTimeNtc(0, m);
    this.checkFaint();
  }

  nextDay({ relocate = true } = {}) {
    this.state.day = (this.state.day || 1) + 1;
    const cfg = this.data.jogo.economia.ntc;
    this.state.ntcEarnedToday = 0;
    this.state.ntcStreak = (this.state.ntcStreak || 0) + 1;
    if (this.state.ntcStreak > 1) {
      const bonus = Math.min(cfg.bonusStreakDia || 4, this.state.ntcStreak);
      this.earnNtc(bonus, 'streak');
      this.notify(`Novo dia! Bônus de sequência: +${bonus} NTC.`, 'success');
    }
    this.state.jobs.deliveriesToday = 0;
    this.state.jobs.deliveryDay = this.state.day;
    this.state.party.active = false;
    this.state.party.guests = [];
    this.state.party.startedAt = 0;
    this.state.homeMusic = false;
    this.state.jobs.delivery = null;
    this.world.setDelivery('', false);
    this.npcs.clear();
    if (relocate && this.loc?.kind === 'home') this.setLocation('city:' + this.state.currentCityId, { spawn: true });
    this.autosave(true);
  }

  checkFaint() {
    if (this.needsFaintGuard || !this.started) return;
    if (this.state.needs.energia > 0) return;
    this.needsFaintGuard = true;
    const now = Date.now();
    if (now - (this.state.flags.lastFaintAt || 0) < 60000) {
      this.state.needs.energia = 8;
      this.needsFaintGuard = false;
      return;
    }
    this.state.flags.lastFaintAt = now;
    this.notify('Você apagou de cansaço. Alguém te levou para descansar...', 'warning');
    this.spendMinutes(360, { needs: false, playtime: false });
    this.state.needs.energia = 46;
    this.state.needs.sede = Math.max(this.state.needs.sede, 34);
    this.state.money = Math.max(0, this.state.money - 15);
    this.audio?.sfx('whoosh');
    this.needsFaintGuard = false;
  }

  updateClock(dt) {
    const secPerHour = this.data.jogo.tempo.segundosReaisPorHoraJogo || 24;
    const minutes = dt * (60 / secPerHour);
    const prevDay = this.state.day;
    this.spendMinutes(minutes, { needs: true, playtime: false });
    this.earnTimeNtc(dt, minutes);
    if (this.state.day !== prevDay) {
      this.ui?.refreshAll?.();
    }
    this.tryFaintGuard();
  }

  tryFaintGuard() {
    if (!this.needsFaintGuard && this.state.needs.energia <= 0) this.checkFaint();
  }

  clockLabel() { return formatClock(this.state.clock); }
  dayLabel() { return `Dia ${this.state.day} • ${timeGreeting(this.state.clock)}`; }

  /* ------------------------- posição / local ------------------------- */
  setLocation(locationId, { spawn = true, silent = false } = {}) {
    const loc = this.world.setLocation(locationId, { player: this.player, teleport: spawn, silent });
    if (!loc) return null;
    this.state.locationId = locationId;
    if (loc.cityId) this.state.currentCityId = loc.cityId;
    this.spawnNPCs();
    this.updateMusicForLocation();
    this.applyEnvironment();
    this.lastPromptKey = '';
    this.ui?.refreshAll?.();
    return loc;
  }

  spawnNPCs() {
    const loc = this.loc;
    if (!loc) return;
    const maxNpcs = this.settings?.get?.('graphics.maxNpcs', 16) || 16;
    const info = this.world.npcSpawnInfo();
    if (!info) { this.npcs.clear(); return; }
    if (loc.kind === 'venue' && loc.venue) {
      this.npcs.spawnVenue(loc.venue, {
        center: info.center, radius: info.radius,
        count: Math.min(maxNpcs, loc.npcCount || 10), style: loc.style
      });
    } else if (loc.kind === 'city') {
      this.npcs.spawnCity(loc.city || this.currentCity, {
        center: info.center, radius: info.radius,
        count: Math.min(maxNpcs, 5)
      });
    } else if (loc.kind === 'home') {
      if (this.state.party.active && this.state.party.guests.length) {
        this.npcs.spawnParty(this.state.party.guests, { center: info.center, style: 'funk' });
      } else {
        this.npcs.clear();
      }
    } else {
      this.npcs.clear();
    }
  }

  updateMusicForLocation() {
    const loc = this.loc;
    if (!loc) return;
    this.audio?.stopAmbient?.();
    if (loc.kind === 'venue') {
      this.audio?.startAmbient?.('venue');
      this.audio?.playContext?.('venue', { style: loc.style, force: true, preferRadio: true });
      this.audio?.setSpatial?.(1);
    } else if (loc.kind === 'home') {
      this.audio?.startAmbient?.('home');
      if (this.state.party.active || this.state.homeMusic) {
        this.audio?.playContext?.('home', { style: 'casa', force: true });
        this.audio?.setSpatial?.(1);
      } else {
        this.audio?.pause?.();
      }
    } else if (loc.kind === 'city') {
      this.audio?.startAmbient?.('city');
      if (this.state.carMusic) this.updateCarAudio();
      else this.audio?.pause?.();
    } else {
      this.audio?.startAmbient?.('city');
      this.audio?.pause?.();
    }
  }

  updateCarAudio() {
    if (!this.state.carMusic || !this.world.carRoot) return;
    const d = this.world.carRoot.position.distanceTo(this.player.position);
    if (d < 38 || this.car.driving) {
      if (this.car.driving) this.audio?.setSpatial?.(1);
      else this.audio?.setSpatial?.(clamp(1 - d / 44, 0.08, 1));
      if (this.audio?.context?.type !== 'car' || (!this.audio.playing && this.audio.paused)) {
        this.audio?.playContext?.('car', { style: 'funk', force: false, preferRadio: true });
      }
    } else {
      this.audio?.setSpatial?.(0.02);
    }
  }

  /* --------------------------- ambiente --------------------------- */
  applyEnvironment() {
    if (!this.scene) return;
    const loc = this.loc;
    const city = this.currentCity;
    const hour = this.state.clock / 60;
    const isNightTime = hour >= 18.5 || hour < 6.2;
    let sky = new THREE.Color(city.cores.ceuDia);
    let sun = 1.1;
    let ambient = 0.72;
    let fogNear = 22;
    let fogFar = this.settings?.get?.('graphics.drawDistance', 125) || 125;
    if (loc?.kind === 'venue') {
      sky = new THREE.Color('#100a1b');
      sun = 0.14;
      ambient = 0.55;
      fogNear = 8;
      fogFar = 70;
    } else if (loc?.kind === 'home') {
      sky = new THREE.Color(isNightTime ? '#170f2f' : '#ffe2bd');
      sun = isNightTime ? 0.22 : 0.8;
      ambient = 0.6;
      fogNear = 12;
      fogFar = 70;
    } else if (loc?.kind && !['city'].includes(loc.kind)) {
      sky = new THREE.Color('#171322');
      sun = 0.5;
      ambient = 0.7;
      fogNear = 10;
      fogFar = 60;
    } else if (isNightTime) {
      sky = new THREE.Color(city.cores.ceuNoite);
      sun = 0.18;
      ambient = 0.38;
    }
    if (this.scene.background?.isColor) this.scene.background.lerp(sky, 0.25);
    else this.scene.background = sky;
    if (this.scene.fog) {
      this.scene.fog.color.lerp(sky, 0.25);
      this.scene.fog.near = fogNear;
      this.scene.fog.far = fogFar;
    }
    if (this.envLights) {
      if (this.envLights.sun) this.envLights.sun.intensity = sun;
      if (this.envLights.hemi) this.envLights.hemi.intensity = ambient;
      if (this.envLights.ambient) this.envLights.ambient.intensity = ambient * 0.55;
    }
    const neonOn = this.settings?.get?.('graphics.neonLights', true) !== false;
    for (const light of this.world.lights || []) light.visible = neonOn;
  }

  bindLights(lights) { this.envLights = lights; this.applyEnvironment(); }

  applyGraphics() {
    const g = this.settings?.get?.('graphics', null);
    if (!g || !this.renderer) return;
    applyRendererSettings(this.renderer, this.camera, g);
    if (this.assets?.textures?.setAnisotropy) this.assets.textures.setAnisotropy(g.anisotropy || 2);
    this.applyEnvironment();
  }

  /* ------------------------- interações ------------------------- */
  nearestAction() {
    if (this.isDriving) {
      return { id: 'exitCar', label: 'Sair do carro', action: 'exitCar', key: 'E', distance: 0, position: null };
    }
    const it = this.world.nearestInteraction(this.player.position, 3.8);
    if (it) return { ...it, key: 'E' };
    const npc = this.npcs.nearest(this.player.position, 3.2);
    if (npc) {
      return {
        id: 'talk', label: `Conversar com ${limparNome(npc.profile)}`,
        action: 'talk', key: 'E', npc, position: npc.pos
      };
    }
    return null;
  }

  interact() {
    if (!this.started || this.paused) return;
    if (this.isDriving) { this.exitCar(); return; }
    const action = this.nearestAction();
    if (!action) {
      this.notify('Nada por perto. Explore ou abra o mapa (M).', 'info');
      return;
    }
    if (action.action === 'talk' && action.npc) {
      this.startConversation(action.npc);
      return;
    }
    this.performInteraction(action);
  }

  performInteraction(it) {
    if (!it) return;
    switch (it.action) {
      case 'enterVenue': return this.enterVenue(it.data?.venueId);
      case 'leaveVenue': return this.leaveVenue();
      case 'enterHome': return this.enterHome();
      case 'exitHome': return this.exitHome();
      case 'enterStore': return this.enterStore();
      case 'exitStore': return this.exitStore();
      case 'enterAdega': return this.enterAdega();
      case 'exitAdega': return this.exitAdega();
      case 'enterGarage': return this.enterGarage();
      case 'exitGarage': return this.exitGarage();
      case 'enterDistributor': return this.enterDistributor();
      case 'exitDistributor': return this.exitDistributor();
      case 'enterPousada': return this.enterPousada();
      case 'exitPousada': return this.exitPousada();
      case 'openBar': return this.openBar();
      case 'barDrink': return this.quickBarDrink();
      case 'dance': return this.dance();
      case 'dj': return this.talkDj();
      case 'toast': return this.toastCrowd();
      case 'sitChill': return this.sitChill();
      case 'crowdVibe': return this.crowdVibe();
      case 'sleep': return this.sleepHome();
      case 'shower': return this.shower();
      case 'fridge': return this.openFridge();
      case 'party': return this.toggleParty();
      case 'homeMusic': return this.toggleHomeMusic();
      case 'buyHouse': return this.buyHouse();
      case 'quickAdegaDrink': return this.quickAdegaDrink();
      case 'sitAdega': return this.sitAdega();
      case 'jobAdega': return this.doAdegaShift();
      case 'jobMontagem': return this.doMontagemSom();
      case 'openShop': return this.ui?.openShop?.({ mode: 'store' });
      case 'openGarage': return this.ui?.openGarage?.();
      case 'jobDistributor': return this.doDistributorShift();
      case 'jobDelivery': return this.startDelivery();
      case 'deliverJob': return this.deliverJob();
      case 'sleepPousada': return this.sleepPousada();
      case 'enterCar': return this.enterCar();
      case 'exitCar': return this.exitCar();
      default: return this.notify('Ação indisponível agora.', 'warn');
    }
  }

  /* --------------------------- venues --------------------------- */
  enterVenue(venueId) {
    const venue = this.data.venues.find((v) => v.id === venueId);
    if (!venue) return;
    if (this.venueRequirementText(venue).length) {
      this.notify(`Precisa de: ${this.venueRequirementText(venue).join(', ')}.`, 'error');
      return;
    }
    if ((this.computeStyle() || 0) < (venue.estiloMin || 0)) {
      this.notify(`Estilo mínimo: ${venue.estiloMin}. Seu estilo: ${this.computeStyle()}. Invista no look.`, 'error');
      return;
    }
    if (!this.venueIsOpen(venue)) {
      this.notify(`${venue.nome} abre às ${String(venue.abre).padStart(2, '0')}h.`, 'warn');
      return;
    }
    if ((venue.entrada || 0) > 0 && !this.spendMoney(venue.entrada)) {
      this.notify(`Entrada custa ${formatMoney(venue.entrada)}.`, 'error');
      return;
    }
    const first = !this.state.visitedVenues.includes(venue.id);
    if (first) {
      this.state.visitedVenues.push(venue.id);
      this.earnNtc(this.data.jogo.economia.ntc.primeiraVisita || 5, 'primeira visita');
    }
    this.state.needs.social = clamp(this.state.needs.social + (venue.social || 8) * 0.35, 0, 100);
    this.state.needs.alegria = clamp(this.state.needs.alegria + 6, 0, 100);
    this.setLocation(`venue:${venue.id}`);
    this.fx('crowd', { volume: 0.5 });
    this.notify(`${venue.nome}: ${venue.bonus}`, 'success');
    if (first) this.notify('Primeira visita rendeu NTC. Aproveite a pista!', 'info');
  }

  leaveVenue() {
    if (!this.currentVenue) return;
    this.setLocation(`city:${this.state.currentCityId}`);
  }

  enterHome() {
    const city = this.data.cidades.find((c) => c.casa);
    if (!city) return;
    this.setLocation('home:vila');
    const own = this.state.ownsHouse ? 'Sua casa própria.' : 'Casa da Vila (aluguel de boa).';
    this.notify(`${own} Cama, chuveiro, geladeira e quintal pra resenha.`, 'info');
  }

  exitHome() {
    this.state.homeMusic = false;
    this.setLocation(`city:${this.state.currentCityId}`);
  }

  enterStore() { this.setLocation(`store:${this.state.currentCityId}`); this.ui?.openShop?.({ mode: 'store' }); }
  exitStore() { this.setLocation(`city:${this.state.currentCityId}`); }
  enterAdega() {
    const id = `adega:${this.state.currentCityId}`;
    if (this.world.locations.has(id)) this.setLocation(id);
    else this.setLocation(`store:${this.state.currentCityId}`);
    this.ui?.openShop?.({ mode: 'store' });
  }
  exitAdega() { this.setLocation(`city:${this.state.currentCityId}`); }
  enterGarage() { this.setLocation('garage:vila'); this.ui?.openGarage?.(); }
  exitGarage() { this.setLocation(`city:${this.state.currentCityId}`); }
  enterDistributor() {
    const id = `distribuidora:${this.state.currentCityId}`;
    this.setLocation(this.world.locations.has(id) ? id : 'distribuidora:vila');
    this.ui?.openJobs?.();
  }
  exitDistributor() { this.setLocation(`city:${this.state.currentCityId}`); }
  enterPousada() { this.setLocation(`pousada:${this.state.currentCityId}`); }
  exitPousada() { this.setLocation(`city:${this.state.currentCityId}`); }

  openBar() {
    this.ui?.openShop?.({ mode: 'bar' });
  }

  dance() {
    const style = this.currentVenue?.tipo || (this.loc?.style === 'frevo' ? 'frevo' : 'funk');
    this.player.dance(style, 7);
    this.state.needs.social = clamp(this.state.needs.social + 7, 0, 100);
    this.state.needs.alegria = clamp(this.state.needs.alegria + 9, 0, 100);
    this.state.needs.energia = clamp(this.state.needs.energia - 3, 0, 100);
    this.state.stats.dances++;
    const cfg = this.data.jogo.economia.ntc;
    const now = Date.now();
    if (now - (this.state.flags.lastDanceNtcAt || 0) > (cfg.dancarCooldownSeg || 45) * 1000) {
      this.state.flags.lastDanceNtcAt = now;
      this.earnNtc(cfg.dancar || 1, 'dançar');
    }
    this.addReputation(0.25);
    for (const npc of this.npcs.npcs) {
      if (npc.pos.distanceTo(this.player.position) < 7) this.npcs.makeDance(npc);
    }
    this.fx('dance');
    this.notify(style === 'frevo' ? 'Frevo na veia! A sombrinha gira.' : 'Passinho encaixado. A pista responde.', 'success');
  }

  talkDj() {
    const venue = this.currentVenue;
    if (!venue) return;
    this.audio?.next?.();
    this.state.needs.alegria = clamp(this.state.needs.alegria + 3, 0, 100);
    this.addReputation(0.2);
    this.notify(`DJ mandou ${this.audio?.currentName || 'a próxima'} na pista.`, 'info');
  }

  quickBarDrink() {
    if (!this.currentVenue) return this.notify('Isso s? rola no baile.', 'warn');
    const price = 18;
    if ((this.state.money || 0) < price) return this.notify('Sem dinheiro pro drink agora.', 'warn');
    this.state.money -= price;
    this.state.needs.sede = clamp((this.state.needs.sede || 0) + 22, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 10, 0, 100);
    this.state.needs.social = clamp((this.state.needs.social || 0) + 4, 0, 100);
    this.state.drunk = clamp((this.state.drunk || 0) + 0.08, 0, 1);
    this.state.flags.drinkCount = (this.state.flags.drinkCount || 0) + 1;
    this.audio?.sfx?.('drink');
    this.fx?.('drink');
    this.notify('Drink gelado no balcão. A noite agradece. 🍻', 'success');
    this.ui?.updateHud?.(this, true);
  }

  toastCrowd() {
    if (!this.currentVenue) return this.notify('Isso s? rola no baile.', 'warn');
    this.state.needs.social = clamp((this.state.needs.social || 0) + 10, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 8, 0, 100);
    this.state.drunk = clamp((this.state.drunk || 0) + 0.03, 0, 1);
    this.addReputation?.(0.4);
    this.audio?.sfx?.('crowd');
    for (const npc of (this.npcs?.npcs || [])) {
      if (npc.pos.distanceTo(this.player.position) < 5) this.npcs?.say?.(npc, pick(['TIM-TIM!','Saúde!','Boraaa!','Hoje é nosso!','Resenha!']));
    }
    this.notify('Voc? brindou com a galera. Resenha pura.', 'success');
    this.ui?.updateHud?.(this, true);
  }

  sitChill() {
    const where = this.currentVenue ? 'na mesa do baile' : 'na mesa';
    this.state.needs.energia = clamp((this.state.needs.energia || 0) + 8, 0, 100);
    this.state.needs.social = clamp((this.state.needs.social || 0) + 4, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 3, 0, 100);
    this.player?.dance?.('idle', 0);
    this.notify('Voc? sentou ' + where + ', respirou e ficou de boa.', 'info');
    this.ui?.updateHud?.(this, true);
  }

  crowdVibe() {
    if (!this.currentVenue) return this.notify('A pista est? longe.', 'warn');
    this.state.needs.social = clamp((this.state.needs.social || 0) + 8, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 6, 0, 100);
    this.state.needs.energia = clamp((this.state.needs.energia || 0) - 4, 0, 100);
    this.addReputation?.(0.5);
    this.audio?.sfx?.('crowd');
    for (const npc of (this.npcs?.npcs || [])) {
      if (Math.random() < 0.45) this.npcs?.makeDance?.(npc);
    }
    this.fx?.('dance');
    this.notify('Voc? agitou a pista! A galera respondeu.', 'success');
    this.ui?.updateHud?.(this, true);
  }
  /* --------------------------- casa --------------------------- */
  sleepHome() { this.sleep('cama'); }
  sleepPousada() {
    if (!this.spendMoney(this.data.jogo.economia.pousada || 40)) {
      this.notify('Sem dinheiro para a pousada.', 'error');
      return;
    }
    this.sleep('pousada');
    this.setLocation(`pousada:${this.state.currentCityId}`);
  }

  sleep(where = 'cama') {
    const wake = this.data.jogo.tempo.horaAcordar || 8;
    const before = this.state.day;
    let mins = ((wake - this.state.clock / 60) + 24) % 24;
    if (mins < 60) mins = 60;
    this.state.needs.energia = clamp(this.state.needs.energia + 72, 0, 100);
    this.state.needs.higiene = clamp(this.state.needs.higiene + 28, 0, 100);
    this.state.needs.fome = clamp(this.state.needs.fome - 12, 0, 100);
    this.state.needs.sede = clamp(this.state.needs.sede - 10, 0, 100);
    this.state.needs.social = clamp(this.state.needs.social - 6, 0, 100);
    this.spendMinutes(mins, { needs: false });
    this.state.clock = wake * 60;
    this.audio?.sfx?.('save');
    // Se o dia não virou durante o sono, aplica a virada completa (reset de NTC
    // e entregas do dia, bônus de sequência) sem expulsar o jogador de casa.
    if (this.state.day === before) this.nextDay({ relocate: false });
    else this.autosave(true);
    this.notify(`Dormiu ${where === 'pousada' ? 'na pousada' : 'em casa'}. Dia ${this.state.day}, ${String(wake).padStart(2, '0')}:00.`, 'success');
  }

  shower() {
    this.state.needs.higiene = 100;
    this.state.needs.energia = clamp(this.state.needs.energia + 4, 0, 100);
    this.spendMinutes(25);
    this.fx('splash');
    this.notify('Banho tomado. Cheiroso pra resenha.', 'success');
  }

  openFridge() {
    this.ui?.openInventory?.({ fridge: true });
  }

  toggleHomeMusic() {
    if (!this.state.party.active) {
      this.notify('A resenha ainda não começou. Convide alguém e inicie a revoada.', 'warn');
      return;
    }
    this.state.homeMusic = !this.state.homeMusic;
    if (this.state.homeMusic) {
      this.audio?.playContext?.('home', { style: 'casa', force: true });
      this.audio?.setSpatial?.(1);
      this.notify('Som da casa ligado. O quintal virou pista.', 'success');
    } else {
      this.audio?.pause?.();
      this.notify('Som da casa desligado.', 'info');
    }
  }

  /* --------------------------- festa --------------------------- */
  guestCap() {
    return (this.data.casa.capacidadeBase || 4)
      + (this.state.upgrades.casa || 0) * (this.data.casa.capacidadePorUpgrade || 2);
  }

  addPartyGuest(profile) {
    if (!profile) return false;
    if (this.state.party.guests.some((g) => g.id === profile.id)) {
      this.notify(`${limparNome(profile)} já foi convidada.`, 'info');
      return false;
    }
    if (this.state.party.guests.length >= this.guestCap()) {
      this.notify('A casa está cheia. Melhore a Área de Resenha na garagem.', 'warn');
      return false;
    }
    this.state.party.guests.push({ id: profile.id, nome: profile.nome });
    this.markContact(profile);
    this.notify(`${limparNome(profile)} confirmou presença na revoada.`, 'success');
    this.fx('notify');
    return true;
  }

  toggleParty() {
    if (this.state.party.active) {
      this.endParty();
      return;
    }
    if (!this.state.party.guests.length) {
      this.notify('Convide alguém nas conversas dos bailes. Depois volte pra casa.', 'warn');
      return;
    }
    this.startParty();
  }

  startParty() {
    if (!this.state.party.guests.length) return;
    if (!this.loc || this.loc.kind !== 'home') {
      this.notify('A revoada é na sua casa, na Vila.', 'warn');
      return;
    }
    this.state.party.active = true;
    this.state.party.startedAt = this.state.day * 1440 + this.state.clock;
    this.state.party.endsAt = this.state.party.startedAt + 45;
    this.state.party.earned = true;
    this.state.stats.parties++;
    this.state.needs.social = clamp(this.state.needs.social + 24, 0, 100);
    this.state.needs.alegria = clamp(this.state.needs.alegria + 26, 0, 100);
    this.addReputation(1.2);
    this.earnNtc(this.data.jogo.economia.ntc.resenha || 8, 'resenha');
    this.state.homeMusic = true;
    this.spawnNPCs();
    this.audio?.playContext?.('home', { style: 'casa', force: true });
    this.audio?.setSpatial?.(1);
    this.fx('cheers');
    this.notify(`Revoada começou com ${this.state.party.guests.length} convidada(s)!`, 'success');
  }

  endParty() {
    if (!this.state.party.active) return;
    this.state.party.active = false;
    this.state.homeMusic = false;
    this.state.party.guests = [];
    this.npcs.clear();
    this.audio?.pause?.();
    this.state.needs.social = clamp(this.state.needs.social + 4, 0, 100);
    this.notify('A revoada acabou. Fica pra próxima.', 'info');
    this.autosave(true);
  }

  updateParty(dt) {
    if (!this.state.party.active) return;
    const now = this.state.day * 1440 + this.state.clock;
    if (now >= this.state.party.endsAt) {
      this.endParty();
      return;
    }
    if (Math.random() < dt * 0.05) {
      this.state.needs.social = clamp(this.state.needs.social + 1, 0, 100);
      this.state.needs.alegria = clamp(this.state.needs.alegria + 1, 0, 100);
    }
  }

  /* --------------------------- carro --------------------------- */
  enterCar() {
    if (!this.world.carRoot || !this.world.carRoot.visible) {
      this.notify('O carro de som não está aqui.', 'warn');
      return;
    }
    this.carDef = this.currentCarDef();
    this.world.carRoot.userData.carDef = this.carDef;
    this.car.bind(this.world.carRoot, this.carDef);
    this.car.enter(this.player);
    this.input.clear();
    if (this.state.carMusic) {
      this.audio?.playContext?.('car', { style: 'funk', force: true, preferRadio: true });
      this.audio?.setSpatial?.(1);
    }
    this.notify('Carro de som ligado. G alterna a música, F buzina, E desce.', 'info');
  }

  exitCar() {
    if (!this.car.driving) return;
    this.car.exit(this.player);
    this.npcs.clear();
    this.spawnNPCs();
    this.input.clear();
    if (this.state.carMusic) {
      this.updateCarAudio();
    } else {
      this.audio?.pause?.();
    }
    this.notify('Você desceu do carro.', 'info');
  }

  toggleCarMusic(force = null) {
    if (!this.car.driving && !this.world.carRoot) return;
    this.state.carMusic = force == null ? !this.state.carMusic : !!force;
    if (this.state.carMusic) {
      this.audio?.playContext?.('car', { style: 'funk', force: true, preferRadio: true });
      this.fx('bass_drop');
      this.notify('Som do carro ligado.', 'success');
    } else {
      this.audio?.pause?.();
      this.audio?.sfx?.('ui_close');
      this.notify('Som do carro desligado.', 'info');
    }
  }

  horn() {
    if (!this.car.driving) return;
    this.fx('horn');
  }

  /* --------------------------- loja --------------------------- */
  buyItem(id, qty = 1) {
    const item = this.itemDef(id);
    if (!item) return false;
    const n = Math.max(1, Math.floor(qty));
    const priceNtc = item.precoNtc || 0;
    const price = item.preco || 0;
    // Itens únicos (NTC ou categorias item/premium) não podem ser comprados
    // de novo. A checagem vem antes de cobrar para nunca descontar duas vezes.
    // Bebidas continuam empilháveis mesmo quando têm estilo.
    const nonStack = priceNtc > 0 || ['item', 'premium'].includes(item.categoria);
    if (nonStack && this.state.owned.includes(id)) {
      this.notify('Você já tem esse item.', 'warn');
      return false;
    }
    if (priceNtc > 0) {
      const total = priceNtc * n;
      if (Math.floor(this.state.ntc) < total) {
        this.notify(`Precisa de ${total} NTC.`, 'error');
        return false;
      }
      this.state.ntc -= total;
    } else {
      const total = price * n;
      if (!this.spendMoney(total)) {
        this.notify(`Faltam ${formatMoney(total - this.state.money)}.`, 'error');
        return false;
      }
    }
    if (nonStack) {
      this.state.owned.push(id);
      if (item.temaCasa) this.state.flags.homeTheme = id;
    } else {
      this.addItem(id, n);
    }
    this.fx('buy');
    this.notify(`${item.nome} comprado.`, 'success');
    this.ui?.refreshShop?.();
    this.ui?.refreshInventory?.();
    this.ui?.updateHud?.(this, true);
    return true;
  }

  useItem(id) {
    const item = this.itemDef(id);
    if (!item) return false;
    if (!this.hasItem(id)) {
      this.notify('Você não tem esse item.', 'warn');
      return false;
    }
    if (['item', 'premium'].includes(item.categoria) && item.estilo) {
      if (!this.state.owned.includes(id)) this.state.owned.push(id);
      this.notify(`${item.nome} equipado. Estilo +${item.estilo}.`, 'success');
      return true;
    }
    this.removeItem(id, 1);
    this.applyEffects(item.efeitos || {});
    this.state.stats.drinks++;
    if (item.teor > 0) {
      this.state.flags.bebado = clamp((this.state.flags.bebado || 0) + item.teor * 10, 0, 100);
      this.fx('drink');
    } else {
      this.fx('gulp');
    }
    this.notify(`${item.nome}. ${item.descricao || ''}`, 'success');
    this.spendMinutes(item.teor > 0 ? 8 : 4);
    this.ui?.refreshInventory?.();
    this.ui?.updateHud?.(this, true);
    return true;
  }

  mixDrink(spiritId, mixerId, iceId = '') {
    const spirit = this.itemDef(spiritId);
    const mixer = this.itemDef(mixerId);
    const ice = iceId ? this.itemDef(iceId) : null;
    if (!spirit || !mixer) {
      this.notify('Escolha um destilado e um mixer.', 'warn');
      return false;
    }
    if (!this.hasItem(spiritId) || !this.hasItem(mixerId) || (ice && !this.hasItem(iceId))) {
      this.notify('Faltam ingredientes dessa mistura.', 'error');
      return false;
    }
    this.removeItem(spiritId, 1);
    this.removeItem(mixerId, 1);
    if (ice) this.removeItem(iceId, 1);
    const effects = {};
    for (const src of [spirit, mixer, ice].filter(Boolean)) {
      for (const [k, v] of Object.entries(src.efeitos || {})) effects[k] = (effects[k] || 0) + (Number(v) || 0);
    }
    effects.alegria = (effects.alegria || 0) + 6;
    const id = `mix_${uid('d').slice(-6)}`;
    const cor = ice?.cor || '#ff8ac8';
    const def = {
      id,
      nome: `Drink ${spirit.nome.replace(/^Gin /, 'Gin ')} + ${mixer.nome.replace(/^Energético de |^Suco de /, '')}`,
      categoria: 'bebida', subcategoria: 'misto', mistura: 'misto',
      preco: 0, glass: true, unidade: 'copo', teor: (spirit.teor || 1) * 0.8,
      estilo: 1, cor, descricao: `${spirit.nome} com ${mixer.nome}${ice ? ` e ${ice.nome}` : ''}. Feito na hora.`,
      efeitos: effects,
      criadoEm: Date.now()
    };
    this.state.customDrinks.push(def);
    this.addItem(id, 1);
    this.fx('pour');
    this.fx('ice');
    this.notify(`Drink criado: ${def.nome}.`, 'success');
    this.ui?.refreshInventory?.();
    return true;
  }

  /* --------------------------- garagem --------------------------- */
  buyCar(id) {
    const car = this.carById(id);
    if (!car) return false;
    if (this.ownsCar(id)) { this.selectCar(id); return true; }
    if (!this.spendMoney(car.preco || 0)) {
      this.notify(`Faltam ${formatMoney((car.preco || 0) - this.state.money)}.`, 'error');
      return false;
    }
    this.state.garage.push(id);
    this.state.stats.cars++;
    this.state.ntc += 0;
    this.earnNtc(this.data.jogo.economia.ntc.carroNovo || 3, 'carro novo');
    this.selectCar(id);
    this.fx('level');
    this.notify(`${car.nome} agora é seu! A garagem tá te esperando.`, 'success');
    this.ui?.openGarage?.();
    return true;
  }

  selectCar(id) {
    if (!this.ownsCar(id)) return false;
    if (this.car.driving) this.exitCar();
    this.state.currentCarId = id;
    this.carDef = this.applyCarUpgrades(this.carById(id));
    this.world.setCar(this.carDef, { cityId: this.state.currentCityId });
    this.car.bind(this.world.carRoot, this.carDef);
    this.notify(`Carro atual: ${this.carDef.nome}.`, 'success');
    this.fx('car_door');
    this.ui?.refreshAll?.();
    return true;
  }

  buyUpgrade(id) {
    const up = this.data.upgrades.find((u) => u.id === id);
    if (!up) return false;
    const level = this.state.upgrades[id] || 0;
    if (level >= up.max) {
      this.notify(`${up.nome} já está no máximo.`, 'warn');
      return false;
    }
    const price = up.precos[level];
    if (!this.spendMoney(price)) {
      this.notify(`Faltam ${formatMoney(price - this.state.money)}.`, 'error');
      return false;
    }
    this.state.upgrades[id] = level + 1;
    if (id === 'som' || id === 'neon') this.selectCar(this.state.currentCarId);
    this.fx('level');
    this.notify(`${up.nome} nível ${level + 1}.`, 'success');
    this.ui?.openGarage?.();
    return true;
  }

  /* --------------------------- trabalhos --------------------------- */
  doDistributorShift() {
    const job = this.data.jogo.economia.trabalhos.distributor;
    if (this.state.jobs.lastShiftDay === this.state.day) {
      this.notify('Você já fez o turno da distribuidora hoje.', 'warn');
      return false;
    }
    if (this.state.needs.energia < 12) {
      this.notify('Cansado demais para um turno. Durma ou coma algo.', 'error');
      return false;
    }
    this.state.jobs.lastShiftDay = this.state.day;
    this.state.jobs.shifts++;
    this.state.stats.shifts++;
    let pay = randInt(job.pagamento[0], job.pagamento[1]);
    if (this.state.needs.energia < job.energia) pay = Math.round(pay * 0.72);
    this.spendMinutes(job.minutos);
    this.state.needs.energia = clamp(this.state.needs.energia - job.energia, 0, 100);
    this.state.needs.sede = clamp(this.state.needs.sede - job.sede, 0, 100);
    this.earnMoney(pay);
    this.addReputation(job.reputacao || 1);
    this.earnNtc(2, 'turno');
    this.fx('save');
    this.notify(`Turno concluído: ${formatMoney(pay)}. ${job.risco}`, 'success');
    this.ui?.refreshJobs?.();
    this.ui?.refreshAll?.();
    return true;
  }

  buyHouse() {
    const cfg = this.data?.jogo?.economia?.casaPropria;
    const price = cfg?.preco || 15000;
    if (this.state.ownsHouse) {
      this.notify('Essa casa já é sua. Bem-vindo ao lar.', 'info');
      return true;
    }
    if ((this.state.money || 0) < price) {
      this.notify(`Casa própria custa R$ ${fmtMoney(price)}. Junte mais grana.`, 'warn');
      return false;
    }
    this.state.money -= price;
    this.state.ownsHouse = true;
    this.addReputation(4);
    this.notify(`Você comprou a ${cfg?.nome || 'casa própria'}! Agora ela é sua.`, 'success');
    this.ui?.refreshAll?.();
    return true;
  }

  quickAdegaDrink() {
    const price = 8;
    if ((this.state.money || 0) < price) return this.notify('Sem dinheiro pra bebida gelada.', 'warn');
    this.state.money -= price;
    this.state.needs.sede = clamp((this.state.needs.sede || 0) + 28, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 5, 0, 100);
    this.state.drunk = clamp((this.state.drunk || 0) + 0.04, 0, 1);
    this.audio?.sfx?.('drink');
    this.notify('Bebida gelada da adega. Geladinha mesmo. 🧊', 'success');
    this.ui?.updateHud?.(this, true);
  }

  sitAdega() {
    this.state.needs.energia = clamp((this.state.needs.energia || 0) + 6, 0, 100);
    this.state.needs.social = clamp((this.state.needs.social || 0) + 5, 0, 100);
    this.state.needs.alegria = clamp((this.state.needs.alegria || 0) + 4, 0, 100);
    this.notify('Você sentou na adega, trocou ideia e tomou um gole.', 'info');
    this.ui?.updateHud?.(this, true);
  }

  doAdegaShift() {
    const job = this.data.jogo.economia.trabalhos.adega;
    if (this.state.jobs.lastAdegaDay === this.state.day) {
      this.notify('Você já fez turno na adega hoje.', 'warn');
      return false;
    }
    if (this.state.needs.energia < 10) {
      this.notify('Sem energia para o turno na adega.', 'error');
      return false;
    }
    this.state.jobs.lastAdegaDay = this.state.day;
    this.state.jobs.shifts = (this.state.jobs.shifts || 0) + 1;
    this.state.stats.shifts = (this.state.stats.shifts || 0) + 1;
    let pay = randInt(job.pagamento[0], job.pagamento[1]);
    if (this.state.needs.energia < job.energia) pay = Math.round(pay * 0.75);
    this.spendMinutes(job.minutos);
    this.state.needs.energia = clamp(this.state.needs.energia - job.energia, 0, 100);
    this.state.needs.sede = clamp(this.state.needs.sede - job.sede, 0, 100);
    this.earnMoney(pay);
    this.addReputation(job.reputacao || 1);
    this.notify(`Turno na adega fechado: +R$ ${fmtMoney(pay)}.`, 'success');
    this.ui?.refreshJobs?.();
    this.ui?.refreshAll?.();
    return true;
  }

  doMontagemSom() {
    const job = this.data.jogo.economia.trabalhos.montagem;
    if (this.state.jobs.lastMontagemDay === this.state.day) {
      this.notify('Você já pegou montagem de som hoje.', 'warn');
      return false;
    }
    if (this.state.needs.energia < 14) {
      this.notify('Montar som cansa. Descanse um pouco antes.', 'error');
      return false;
    }
    this.state.jobs.lastMontagemDay = this.state.day;
    this.state.jobs.shifts = (this.state.jobs.shifts || 0) + 1;
    this.state.stats.shifts = (this.state.stats.shifts || 0) + 1;
    let pay = randInt(job.pagamento[0], job.pagamento[1]);
    if (this.state.needs.energia < job.energia) pay = Math.round(pay * 0.72);
    this.spendMinutes(job.minutos);
    this.state.needs.energia = clamp(this.state.needs.energia - job.energia, 0, 100);
    this.state.needs.sede = clamp(this.state.needs.sede - job.sede, 0, 100);
    this.earnMoney(pay);
    this.addReputation(job.reputacao || 2);
    this.notify(`Montagem de som concluída: +R$ ${fmtMoney(pay)}. A cena respeita.`, 'success');
    this.ui?.refreshJobs?.();
    this.ui?.refreshAll?.();
    return true;
  }

  startDelivery() {
    const job = this.data.jogo.economia.trabalhos.delivery;
    if (this.state.jobs.delivery) {
      this.notify('Você já tem uma entrega ativa. Vá até o ponto marcado.', 'warn');
      return false;
    }
    if (this.state.jobs.deliveriesToday >= (job.entregasPorDia || 4)) {
      this.notify('Limite de entregas de hoje atingido.', 'warn');
      return false;
    }
    const cities = this.data.cidades.filter((c) => c.id !== this.state.currentCityId);
    const city = cities.length ? pick(cities) : this.currentCity;
    const base = randInt(job.pagamento[0], job.pagamento[1]);
    const absMin = this.state.day * 1440 + this.state.clock;
    this.state.jobs.delivery = {
      cityId: city.id, base, deadline: absMin + (job.minutos || 75),
      startedAt: absMin, bonusTempo: job.bonusTempo || 35
    };
    this.state.activeDelivery = this.state.jobs.delivery;
    this.world.setDelivery(city.id, true);
    this.fx('notify');
    this.notify(`Entrega aceita: ${city.nome}. Prazo de ${job.minutos} min de jogo. Mapa (M) pra viajar.`, 'success');
    this.ui?.refreshJobs?.();
    return true;
  }

  deliverJob() {
    const d = this.state.jobs.delivery;
    if (!d) return false;
    if (this.state.currentCityId !== d.cityId) {
      const target = this.data.cidades.find((c) => c.id === d.cityId);
      this.notify(`A entrega é em ${target?.nome || d.cityId}. Viaje até lá (M) antes de entregar.`, 'warn');
      return false;
    }
    const absMin = this.state.day * 1440 + this.state.clock;
    const remaining = d.deadline - absMin;
    if (remaining < 0) {
      this.notify('A entrega atrasou. O pedido foi cancelado.', 'error');
      this.clearDelivery();
      return false;
    }
    let pay = d.base;
    if (remaining > 10) pay += Math.round(d.bonusTempo * Math.min(1, remaining / 40));
    this.earnMoney(pay);
    this.addReputation(2);
    this.earnNtc(3, 'entrega');
    this.state.jobs.deliveriesToday++;
    this.state.jobs.completedSuits++;
    this.state.stats.deliveries++;
    this.spendMinutes(10);
    this.notify(`Entrega concluída: ${formatMoney(pay)}.`, 'success');
    this.fx('buy');
    this.clearDelivery();
    this.ui?.refreshJobs?.();
    this.ui?.refreshAll?.();
    return true;
  }

  clearDelivery() {
    this.state.jobs.delivery = null;
    this.state.activeDelivery = null;
    this.world.setDelivery('', false);
  }

  updateDelivery() {
    const d = this.state.jobs.delivery;
    if (!d) return;
    const absMin = this.state.day * 1440 + this.state.clock;
    if (absMin > d.deadline + 5) {
      this.notify('A entrega passou do prazo e foi perdida.', 'error');
      this.clearDelivery();
      this.ui?.refreshJobs?.();
    }
  }

  doInfluencer() {
    const job = this.data.jogo.economia.trabalhos.influencer;
    if ((this.state.reputation || 0) < (job.requisitoReputacao || 8)) {
      this.notify(`Precisa de ${job.requisitoReputacao} de reputação. Continue nos bailes.`, 'warn');
      return false;
    }
    if (Date.now() - (this.state.jobs.lastInfluencerAt || 0) < (job.cooldownSeg || 180) * 1000) {
      this.notify('A galera já viu seu story. Espere um pouco.', 'warn');
      return false;
    }
    this.state.jobs.lastInfluencerAt = Date.now();
    this.state.jobs.influencerPosts++;
    this.state.stats.influencer++;
    const locBonus = this.currentVenue ? 1.8 : (this.loc?.kind === 'home' || this.car.driving) ? 1.35 : 1;
    const base = randInt(job.pagamento[0], job.pagamento[1]);
    const pay = Math.round(base * locBonus * (1 + this.computeStyle() / 220));
    const followers = Math.round((job.seguidoresBase || 4) * locBonus + rand(1, 5));
    this.state.followers += followers;
    this.earnMoney(pay);
    this.addReputation(job.reputacao || 4);
    this.earnNtc(2, 'conteúdo');
    this.state.needs.energia = clamp(this.state.needs.energia - job.energia, 0, 100);
    this.spendMinutes(job.minutos);
    this.notify(`Story publicado! +${followers} seguidores e ${formatMoney(pay)}.`, 'success');
    this.fx('spray');
    this.ui?.refreshJobs?.();
    this.ui?.refreshAll?.();
    return true;
  }

  /* --------------------------- viagem --------------------------- */
  travelTo(cityId) {
    if (this.car.driving) this.exitCar();
    const city = this.data.cidades.find((c) => c.id === cityId);
    if (!city) return false;
    if (cityId === this.state.currentCityId && this.loc?.kind === 'city') {
      this.notify('Você já está nessa cidade.', 'info');
      return false;
    }
    const cost = this.data.jogo.economia.passagem || 30;
    if (!this.spendMoney(cost)) {
      this.notify(`Passagem custa ${formatMoney(cost)}.`, 'error');
      return false;
    }
    this.spendMinutes(30);
    this.state.currentCityId = cityId;
    this.state.stats.travels++;
    this.state.jobs.delivery && this.world.setDelivery(this.state.jobs.delivery.cityId, true);
    const spot = city.carSpot || { x: 0, z: 12 };
    this.world.placeCarAt(cityId, spot.x, spot.z, 0);
    this.world.setLocation(`city:${cityId}`, { player: this.player, teleport: true, silent: false });
    this.spawnNPCs();
    this.state.locationId = `city:${cityId}`;
    this.updateMusicForLocation();
    this.applyEnvironment();
    this.fx('whoosh');
    this.notify(`Bem-vindo a ${city.nome}. ${city.descricao}`, 'success');
    this.ui?.closeAll?.();
    this.ui?.refreshAll?.();
    this.autosave(true);
    return true;
  }

  /* --------------------------- conversas --------------------------- */
  relationshipFor(profileId) {
    if (!this.state.relationships[profileId]) {
      this.state.relationships[profileId] = {
        affinity: 0, met: false, invited: false, lastTalkAt: 0, drinks: 0
      };
    }
    return this.state.relationships[profileId];
  }

  markContact(profile) {
    if (!profile?.id) return;
    if (!this.state.contacts.some((c) => c.id === profile.id)) {
      this.state.contacts.push({
        id: profile.id, nome: profile.nome, apelido: profile.apelido || '',
        ex: !!profile.ex, personalidade: profile.personalidade, musica: profile.musica
      });
    }
  }

  startConversation(npc) {
    if (!npc) return null;
    this.activeNpc = npc;
    const rel = this.relationshipFor(npc.profile.id);
    rel.met = true;
    this.markContact(npc.profile);
    this.npcs.setTalking(npc, true);
    this.state.stats.conversations++;
    this.addReputation(0.1);
    const personality = PERSONALIDADES[npc.profile.personalidade] || PERSONALIDADES.animada;
    let line = pick(personality.saudacao);
    if (rel.affinity >= 45) line = pick(personality.mensagens);
    this.lastConversation = { line, at: Date.now() };
    this.ui?.openConversation?.();
    return this.conversationPayload();
  }

  conversationPayload() {
    const npc = this.activeNpc;
    if (!npc) return null;
    const rel = this.relationshipFor(npc.profile.id);
    const drinks = this.state.inventory
      .filter((e) => {
        const def = this.itemDef(e.id);
        return def && def.categoria === 'bebida' && def.mistura !== 'gelo' && def.subcategoria !== 'gelo';
      })
      .map((e) => ({ id: e.id, nome: this.itemDef(e.id)?.nome || e.id, qty: e.qty }));
    return {
      id: npc.profile.id,
      nome: npc.profile.nome,
      apelido: npc.profile.apelido || '',
      personalidade: npc.profile.personalidade,
      affinity: Math.round(rel.affinity),
      invited: rel.invited,
      line: this.lastConversation?.line || '',
      drinks
    };
  }

  closeConversation() {
    if (this.activeNpc) this.npcs.setTalking(this.activeNpc, false);
    this.activeNpc = null;
  }

  conversationAction(action, payload = {}) {
    if (!this.activeNpc) return { text: 'A conversa já acabou.', close: true };
    const npc = this.activeNpc;
    const profile = npc.profile;
    const rel = this.relationshipFor(profile.id);
    const personality = PERSONALIDADES[profile.personalidade] || PERSONALIDADES.animada;
    let text = '';
    let ok = true;

    if (action === 'conversar') {
      const pool = chance(0.6) ? CHATTER.slang : (chance(0.5) ? CHATTER.normal : personality.mensagens);
      text = pick(pool);
      rel.affinity = clamp(rel.affinity + 1.6, 0, 100);
      this.state.needs.social = clamp(this.state.needs.social + 2, 0, 100);
      this.markContact(profile);
    } else if (action === 'elogiar') {
      const style = this.computeStyle();
      const good = style >= 18 || chance(clamp(0.22 + style / 120 + rel.affinity / 260, 0.1, 0.86));
      if (good) {
        text = pick(personality.elogioOk);
        rel.affinity = clamp(rel.affinity + 4.5, 0, 100);
        this.state.needs.alegria = clamp(this.state.needs.alegria + 3, 0, 100);
        this.addReputation(0.15);
      } else {
        text = pick(personality.elogioFail);
        rel.affinity = clamp(rel.affinity + 0.6, 0, 100);
        ok = false;
      }
    } else if (action === 'bebida') {
      const drinkId = payload.drinkId || null;
      const entry = drinkId ? this.inventoryEntry(drinkId) : null;
      const def = drinkId ? this.itemDef(drinkId) : null;
      if (!entry || !def) {
        text = pick(personality.bebidaNao);
        ok = false;
      } else {
        this.removeItem(drinkId, 1);
        rel.drinks++;
        const accepted = chance(clamp(0.42 + rel.affinity / 120 + (def.estilo || 0) / 20, 0.2, 0.95));
        if (accepted) {
          text = pick(personality.bebidaOk);
          rel.affinity = clamp(rel.affinity + 6, 0, 100);
          this.state.needs.social = clamp(this.state.needs.social + 5, 0, 100);
          this.fx('cheers');
        } else {
          text = pick(personality.bebidaNao);
          rel.affinity = clamp(rel.affinity + 1, 0, 100);
          ok = false;
        }
      }
    } else if (action === 'dancar') {
      const good = rel.affinity >= 10 || chance(clamp(0.3 + rel.affinity / 100, 0.3, 0.95));
      if (good) {
        text = pick(personality.dancaOk);
        rel.affinity = clamp(rel.affinity + 5, 0, 100);
        this.player.dance(this.currentVenue?.tipo || 'funk', 6);
        this.npcs.makeDance(npc);
        this.state.stats.dances++;
        this.state.needs.social = clamp(this.state.needs.social + 6, 0, 100);
        this.state.needs.alegria = clamp(this.state.needs.alegria + 5, 0, 100);
        this.earnNtc(1, 'dançar a dois');
        this.fx('dance');
      } else {
        text = pick(personality.dancaNao);
        ok = false;
      }
    } else if (action === 'convidar') {
      const cap = this.guestCap();
      if (rel.affinity >= 35 && this.state.party.guests.length < cap) {
        text = pick(personality.conviteOk);
        rel.affinity = clamp(rel.affinity + 4, 0, 100);
        rel.invited = true;
        this.addPartyGuest(profile);
        this.earnNtc(this.data.jogo.economia.ntc.amizade || 2, 'amizade');
      } else if (this.state.party.guests.length >= cap) {
        text = 'Sua casa já está cheia pra hoje. Melhore a área da resenha, aí a gente volta.';
        ok = false;
      } else {
        text = pick(personality.conviteNao);
        ok = false;
      }
    } else if (action === 'despedir') {
      text = pick(personality.despedidaUsada);
      this.lastConversation = { line: text, at: Date.now() };
      const out = { text, ok: true, close: true, affinity: Math.round(rel.affinity) };
      this.closeConversation();
      return out;
    } else {
      text = '...';
      ok = false;
    }

    this.lastConversation = { line: text, at: Date.now() };
    return {
      text, ok,
      affinity: Math.round(rel.affinity),
      invited: rel.invited,
      close: false
    };
  }

  offerDrink(itemId) {
    return this.conversationAction('bebida', { drinkId: itemId });
  }

  /* --------------------------- celular --------------------------- */
  contactById(id) { return this.state.contacts.find((c) => c.id === id) || null; }

  messagesFor(contactId) {
    return this.state.messages.filter((m) => m.contactId === contactId);
  }

  markRead(contactId) {
    this.state.unread[contactId] = 0;
    this.ui?.refreshPhone?.();
    this.ui?.updateHud?.(this, true);
  }

  addMessage(contactId, text, { mine = false, at = Date.now() } = {}) {
    const contact = this.contactById(contactId);
    if (!contact) return null;
    const m = { id: uid('msg'), contactId, from: mine ? 'player' : contactId, mine, text, at };
    this.state.messages.push(m);
    if (this.state.messages.length > 240) this.state.messages.splice(0, 80);
    if (!mine) this.state.unread[contactId] = (this.state.unread[contactId] || 0) + 1;
    this.ui?.refreshPhone?.();
    this.ui?.updateHud?.(this, true);
    return m;
  }

  receiveMessage(contactId, text) {
    const contact = this.contactById(contactId);
    if (!contact) return;
    this.addMessage(contactId, text, { mine: false });
    this.fx('message');
    this.notify(`${contact.apelido || contact.nome}: ${text}`, 'message');
  }

  sendMessage(contactId, text) {
    const contact = this.contactById(contactId);
    if (!contact || !text) return false;
    this.addMessage(contactId, text, { mine: true });
    const rel = this.relationshipFor(contactId);
    rel.affinity = clamp(rel.affinity + 1.5, 0, 100);
    const key = /up/i.test(text) ? 'up' : /bora/i.test(text) ? 'bora' : /casa|revoada/i.test(text) ? 'casa' : /depois/i.test(text) ? 'depois' : 'elogio';
    const reply = pick(RESPOSTAS[key] || RESPOSTAS.up);
    setTimeout(() => {
      if (!this.contactById(contactId)) return;
      this.receiveMessage(contactId, reply);
      if (key === 'casa' && rel.affinity >= 35) {
        this.addPartyGuest(contact);
      }
    }, 900 + Math.random() * 1500);
    return true;
  }

  callContact(contactId) {
    const contact = this.contactById(contactId);
    if (!contact) return null;
    const rel = this.relationshipFor(contactId);
    rel.affinity = clamp(rel.affinity + 2, 0, 100);
    const accept = chance(clamp(0.45 + rel.affinity / 120, 0.3, 0.95));
    const lines = accept ? LIGACOES.atender : LIGACOES.recusar;
    const line = pick(lines);
    this.addMessage(contactId, accept ? '📞 Ligação atendida' : '📞 Ligação recusada', { mine: true });
    if (accept) setTimeout(() => this.receiveMessage(contactId, line), 600);
    this.fx('call');
    this.ui?.phoneCallResult?.(contact, line, accept);
    return { line, accept };
  }

  updateMessages(dt) {
    if (!this.started) return;
    this.messageTimer -= dt;
    if (this.messageTimer > 0) return;
    this.messageTimer = rand(55, 120);
    const contacts = this.state.contacts;
    if (!contacts.length) return;
    const ex = contacts.find((c) => c.ex);
    if (ex && chance(0.42)) {
      this.receiveMessage(ex.id, pick(MENSAGENS.ex));
      return;
    }
    const others = contacts.filter((c) => !c.ex);
    if (!others.length) {
      if (ex) this.receiveMessage(ex.id, pick(MENSAGENS.ex));
      return;
    }
    const contact = pick(others);
    const pool = chance(0.65) ? MENSAGENS.casual : (PERSONALIDADES[contact.personalidade]?.mensagens || MENSAGENS.casual);
    this.receiveMessage(contact.id, pick(pool));
  }

  unreadCount() {
    return Object.values(this.state.unread || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  }

  /* --------------------------- salvar / carregar --------------------------- */
  snapshot() {
    return {
      meta: {
        versao: 1,
        jogo: 'Libertarism Baile Funk Simulator',
        nome: this.serverName || this.state.playerName,
        jogador: this.state.playerName,
        dia: this.state.day,
        hora: this.state.clock,
        cidade: this.currentCity?.nome || 'Vila Aurora',
        local: this.locationLabel(),
        dinheiro: Math.round(this.state.money),
        ntc: Math.floor(this.state.ntc),
        reputacao: Math.round(this.state.reputation),
        estilo: this.computeStyle(),
        criadoEm: this.createdAt,
        atualizadoEm: Date.now(),
        dataReal: dayStamp(),
        versaoSave: 1
      },
      state: deepClone({
        ...this.state,
        activeDelivery: undefined,
        lastSavedAt: Date.now()
      })
    };
  }

  locationLabel() {
    return this.world.locationLabel() || this.currentCity?.nome || 'Vila Aurora';
  }

  async newGame(options = {}) {
    const fresh = createInitialState(this.data, options);
    this.resetState(fresh);
    this.serverId = serverStore.newId(fresh.playerName);
    this.serverName = `${fresh.playerName} — Dia 1`;
    this.createdAt = Date.now();
    this.started = true;
    this.paused = false;
    this.running = true;
    this.activeNpc = null;
    this.messageTimer = rand(35, 70);
    this.autosaveTimer = 0;
    this.player.setAppearance(fresh.appearance);
    this.carDef = this.currentCarDef();
    this.world.setCar(this.carDef, { cityId: 'vila' });
    this.world.placeCarAt('vila', -30, -15, 0);
    this.car.bind(this.world.carRoot, this.carDef);
    this.world.setLocation('city:vila', { player: this.player, teleport: true, silent: true });
    this.player.spawnAt(-30, -8, Math.PI);
    this.state.locationId = 'city:vila';
    this.state.currentCityId = 'vila';
    this.spawnNPCs();
    this.updateMusicForLocation();
    this.applyGraphics();
    this.applyEnvironment();
    this.audio?.unlock?.();
    this.ui?.closeAll?.();
    this.ui?.showHUD?.(true);
    this.ui?.refreshAll?.();
    this.notify('Novo jogo criado. Bem-vindo à Vila Aurora!', 'success');
    this.autosave(true);
    return this.state;
  }

  async saveGame({ name = '', silent = false } = {}) {
    if (!this.started) return false;
    if (!this.serverId) this.serverId = serverStore.newId(this.state.playerName);
    if (name) this.serverName = name;
    this.serverName = this.serverName || `${this.state.playerName} — Dia ${this.state.day}`;
    this.state.lastSavedAt = Date.now();
    const snapshot = this.snapshot();
    const meta = { ...snapshot.meta, id: this.serverId, nome: this.serverName };
    try {
      await serverStore.save(meta, snapshot.state);
      this.autosaveTimer = 0;
      if (!silent) {
        this.fx('save');
        this.notify('Jogo salvo.', 'success');
      }
      this.ui?.refreshSaveList?.();
      return true;
    } catch (e) {
      this.notify('Não foi possível salvar agora.', 'error');
      return false;
    }
  }

  autosave(silent = true) {
    if (!this.started) return;
    this.saveGame({ silent });
  }

  async loadServer(id) {
    const data = await serverStore.load(id);
    if (!data?.snapshot) {
      this.notify('Save não encontrado.', 'error');
      return false;
    }
    const base = createInitialState(this.data, { name: data.snapshot.playerName });
    const merged = deepMerge(base, data.snapshot);
    this.resetState(merged);
    this.serverId = id;
    this.serverName = data.meta?.nome || merged.playerName;
    this.createdAt = data.meta?.criadoEm || Date.now();
    this.started = true;
    this.paused = false;
    this.running = true;
    this.activeNpc = null;
    this.messageTimer = rand(40, 90);
    this.player.setAppearance(merged.appearance);
    this.carDef = this.currentCarDef();
    this.world.setCar(this.carDef, { cityId: merged.currentCityId || 'vila' });
    this.car.bind(this.world.carRoot, this.carDef);
    if (merged.jobs?.delivery) {
      this.world.setDelivery(merged.jobs.delivery.cityId, true);
    } else {
      this.world.setDelivery('', false);
    }
    const valid = this.world.locations.has(merged.locationId) ? merged.locationId : `city:${merged.currentCityId || 'vila'}`;
    this.world.setLocation(valid, { player: this.player, teleport: true, silent: true });
    this.state.locationId = valid;
    this.spawnNPCs();
    this.updateMusicForLocation();
    this.applyGraphics();
    this.applyEnvironment();
    this.audio?.unlock?.();
    this.ui?.closeAll?.();
    this.ui?.showHUD?.(true);
    this.ui?.refreshAll?.();
    this.notify(`Save carregado: ${this.serverName}.`, 'success');
    return true;
  }

  async listServers() { return serverStore.list(); }
  async deleteServer(id) { await serverStore.remove(id); this.ui?.refreshSaveList?.(); }
  async exportServer(id) { return serverStore.export(id); }

  exitToMenu() {
    if (this.started) this.saveGame({ silent: true }).catch?.(() => {});
    this.started = false;
    this.paused = true;
    this.running = true;
    this.activeNpc = null;
    this.input.clear();
    this.car.driving = false;
    this.audio?.stopEngine?.();
    this.audio?.stopAmbient?.();
    this.audio?.stop?.();
    this.ui?.closeAll?.();
    this.ui?.clearBubbles?.();
    this.ui?.setPrompt?.('', '');
    this.ui?.showStart?.();
    return true;
  }

  /* --------------------------- loop --------------------------- */
  setPaused(value) {
    this.paused = !!value;
    if (this.paused) {
      this.input.clear();
      this.ui?.setPrompt?.('', '');
    }
  }

  update(dt) {
    if (!this.running) return;
    const blocked = this.ui?.isBlocking?.() || false;
    if (!this.started) {
      this.input.endFrame();
      return;
    }
    if (this.paused || blocked) {
      if (this.input.consume('KeyK')) this.ui?.goCamera?.();
      this.input.clear();
      if (this.car.driving) this.car.updateCamera(dt, this.player);
      else this.player.updateCamera(dt);
      this.ui?.updateHud?.(this);
      return;
    }

    this.realTime += dt;
    this.updateClock(dt);
    this.world.update(dt);
    this.updateParty(dt);
    this.updateDelivery();
    this.updateMessages(dt);

    if (this.car.driving) {
      this.car.update(dt, this.player);
      if (this.input.consume('KeyE') || this.input.consume('KeyX')) this.exitCar();
      if (this.input.consume('KeyG')) this.toggleCarMusic();
      if (this.input.consume('KeyF')) this.horn();
    } else {
      this.player.update(dt);
      this.npcs.update(dt, this.player);
      if (this.input.consume('KeyE')) this.interact();
      this.updateCarAudio();
    }

    if (this.input.consume('KeyV') || this.input.consume('KeyC')) {
      if (!this.car.driving) {
        const third = this.player.toggleView();
        this.notify(third ? 'Câmera em terceira pessoa.' : 'Câmera em primeira pessoa.', 'info');
      }
    }
    if (this.input.consume('Tab')) this.ui?.openPhone?.();
    if (this.input.consume('KeyI')) this.ui?.openInventory?.();
    if (this.input.consume('KeyO')) this.ui?.openAudio?.();
    if (this.input.consume('KeyM')) this.ui?.openTravel?.();
    if (this.input.consume('KeyJ')) this.ui?.openJobs?.();
    if (this.input.consume('KeyK')) this.ui?.goCamera?.();
    if (this.input.consume('KeyG') && !this.car.driving && this.world.current?.kind === 'city') {
      const d = this.world.carRoot?.position.distanceTo(this.player.position);
      if (d != null && d < 8) this.toggleCarMusic();
    }
    if (this.input.consume('Escape')) this.ui?.openPause?.();

    this.envTick += dt;
    if (this.envTick > 0.4) {
      this.envTick = 0;
      this.applyEnvironment();
    }
    this.updatePrompt();
    this.hudTick += dt;
    if (this.hudTick > 0.18) {
      this.hudTick = 0;
      this.ui?.updateHud?.(this);
      this.ui?.updateBubbles?.();
    }
    this.autosaveTimer += dt;
    const autosaveEvery = this.data.jogo.tempo.autosaveSegundos || 60;
    if (this.autosaveTimer > autosaveEvery) this.autosave(true);
    this.input.endFrame();
  }

  updatePrompt() {
    const action = this.nearestAction();
    const key = action ? `${action.action}:${action.id}` : '';
    if (key === this.lastPromptKey) return;
    this.lastPromptKey = key;
    if (action) this.ui?.setPrompt?.(`${action.label}`, 'E');
    else this.ui?.setPrompt?.('', '');
  }

  /* --------------------------- debug --------------------------- */
  debugSnapshot() {
    return {
      started: this.started,
      paused: this.paused,
      location: this.state.locationId,
      city: this.state.currentCityId,
      day: this.state.day,
      clock: this.clockLabel(),
      money: Math.round(this.state.money),
      ntc: Math.floor(this.state.ntc),
      style: this.computeStyle(),
      reputation: Math.round(this.state.reputation * 10) / 10,
      needs: { ...this.state.needs },
      inventory: this.state.inventory.length,
      contacts: this.state.contacts.length,
      npcs: this.npcs.npcs.length,
      party: { active: this.state.party.active, guests: this.state.party.guests.length },
      audio: this.audio?.stats?.() || null,
      renderer: this.renderer ? {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures
      } : null
    };
  }
}
