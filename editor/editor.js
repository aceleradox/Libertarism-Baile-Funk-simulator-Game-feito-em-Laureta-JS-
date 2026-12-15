import * as THREE from 'three';
import { DATA } from '../gamelogic/data.js';
import { Assets } from '../gamelogic/assets.js';
import { World } from '../gamelogic/world.js';
import { PROP_TYPES, INTERACTION_ACTIONS, newObject, defaultParams, buildProp } from '../gamelogic/engine/props.js';
import { deepClone, deepMerge } from '../gamelogic/utils.js';

/* ============================================================
   LAURETA DEV ENGINE — editor de mapas e conteúdo
   Cria/edita/deleta cidades, mapas (venues), carros, itens,
   personagens, trabalhos e OBJETOS colocados no mundo.
   Exporta um .sub15 que o próprio jogo (e o webwinapp) carrega.
   ============================================================ */

const $ = (id) => document.getElementById(id);
const BASE = deepClone(DATA);

const OVERLAY_URLS = [
  'src/config/jogo.sub15', 'src/config/audio.sub15', 'src/config/cidades.sub15',
  'src/modelos/personagens.sub15', 'src/modelos/carros.sub15', 'src/modelos/itens.sub15',
  'src/designer/paletas.sub15', 'src/designer/interface.sub15'
];

const state = {
  data: null,
  cat: 'cidades',
  sel: null,
  loc: 'city:vila',
  objIndex: -1,
  placeType: null,
  placeMode: false,
  grid: true,
  cam: { target: new THREE.Vector3(), theta: 0.9, phi: 0.95, dist: 55 },
  savedAt: 0
};

const CATS = [
  { id: 'cidades', label: '🗺️ Cidades', title: 'Cidades' },
  { id: 'venues', label: '🎪 Mapas (Bailes)', title: 'Mapas / Bailes' },
  { id: 'objetos', label: '➕ Objetos', title: 'Objetos do mapa' },
  { id: 'carros', label: '🚗 Carros', title: 'Carros de som' },
  { id: 'itens', label: '🍹 Itens', title: 'Itens e bebidas' },
  { id: 'mulheres', label: '💃 Mulheres', title: 'Personagens (mulheres)' },
  { id: 'homens', label: '🕺 Homens', title: 'Personagens (homens)' },
  { id: 'trabalhos', label: '💼 Trabalhos', title: 'Trabalhos' },
  { id: 'upgrades', label: '⬆️ Upgrades', title: 'Upgrades' },
  { id: 'graficos', label: '🎚️ Gráficos', title: 'Presets gráficos' },
  { id: 'audio', label: '🎵 Áudio', title: 'Áudio / rádios' }
];

/* categorias que afetam a cena 3D (disparam reconstrução) */
const SCENE_CATS = new Set(['cidades', 'venues', 'objetos', 'carros', 'mulheres', 'homens']);

let assets = null;
let world = null;
let rebuildTimer = 0;

/* ============================ assets / mundo ============================ */
async function loadDefaultProject() {
  let project = deepClone(BASE);
  // aplica os .sub15 que o jogo já usa (para o preview bater com o jogo real)
  try {
    const res = await fetch('src/config/index.sub15', { cache: 'no-store' });
    if (res.ok) {
      const index = await res.json();
      const ordem = Array.isArray(index.ordem) ? index.ordem : OVERLAY_URLS;
      for (const url of ordem) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          if (r.ok) project = deepMerge(project, await r.json());
        } catch (e) { /* ignora overlay ausente */ }
      }
    }
  } catch (e) { /* sem overlays: usa só o base */ }
  return project;
}

async function initThree() {
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x06030d, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x140a24, 60, 240);

  scene.add(new THREE.HemisphereLight(0xffd6ef, 0x241338, 0.8));
  scene.add(new THREE.AmbientLight(0x7a5ca0, 0.35));
  const sun = new THREE.DirectionalLight(0xffe6f4, 1.0);
  sun.position.set(60, 90, 40);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x7b4dff, 0.3);
  fill.position.set(-50, 30, -50);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);

  assets = new Assets();
  await assets.init((label, value) => setStatus(`${label} ${Math.round(value * 100)}%`));

  world = new World({ scene, assets, audio: null, state: { currentCityId: 'vila' }, settings: null });

  return { renderer, scene, camera };
}

let renderer, scene, camera;
let gridHelper = null;

/* ============================ rebuild / câmera ============================ */
function locCenter(locId) {
  return world.locations.get(locId)?.center || new THREE.Vector3();
}

function setLoc(locId) {
  const loc = world.locations.get(locId);
  if (!loc) return;
  state.loc = locId;
  world.setLocation(locId, { teleport: false, silent: true });
  state.cam.target.copy(locCenter(locId));
  updateGrid();
  updateCamera();
  renderVpInfo();
}

function rebuild() {
  if (world?.root) world.root.removeFromParent();
  if (world?.carRoot?.parent) world.carRoot.removeFromParent();
  world.customNodes.clear();
  world = new World({ scene, assets, audio: null, state: { currentCityId: 'vila' }, settings: null });
  world.build(state.data);
  const stillThere = world.locations.has(state.loc);
  setLoc(stillThere ? state.loc : (world.locations.keys().next().value));
  setStatus('Preview reconstruído');
}

function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuild, 350);
}

function updateCamera() {
  const { target, theta, phi, dist } = state.cam;
  const x = target.x + dist * Math.sin(phi) * Math.cos(theta);
  const y = target.y + dist * Math.cos(phi);
  const z = target.z + dist * Math.sin(phi) * Math.sin(theta);
  camera.position.set(x, Math.max(2, y), z);
  camera.lookAt(target);
}

function locGroup(locId) { return world.locations.get(locId)?.group; }

function updateGrid() {
  if (gridHelper) { gridHelper.removeFromParent(); gridHelper.geometry?.dispose?.(); gridHelper = null; }
  if (!state.grid) return;
  const c = locCenter(state.loc);
  gridHelper = new THREE.GridHelper(120, 60, 0x00e5ff, 0x2a1a3f);
  gridHelper.position.set(c.x, 0.03, c.z);
  scene.add(gridHelper);
}

/* ============================ objetos ============================ */
function objectsOf(locId) {
  if (locId.startsWith('city:')) {
    const city = state.data.cidades.find((c) => c.id === locId.slice(5));
    if (!city) return null;
    if (!Array.isArray(city.objects)) city.objects = [];
    return city.objects;
  }
  if (locId.startsWith('venue:')) {
    const v = state.data.venues.find((x) => x.id === locId.slice(6));
    if (!v) return null;
    if (!Array.isArray(v.objects)) v.objects = [];
    return v.objects;
  }
  return null;
}

function nodeKey(locId, i) { return `${locId}#${i}`; }

function refreshNode(locId, i) {
  const list = objectsOf(locId);
  if (!list) return;
  const obj = list[i];
  const g = locGroup(locId);
  if (!g) return;
  const old = world.customNodes.get(nodeKey(locId, i));
  if (old) g.remove(old);
  try {
    const node = buildProp(world.meshCtx, obj, state.data);
    node.userData.customObject = obj;
    node.userData.customIndex = i;
    node.userData.customOwner = locId;
    g.add(node);
    world.customNodes.set(nodeKey(locId, i), node);
  } catch (e) { console.warn(e); }
}

function addObject(type, x = 0, z = 0) {
  const list = objectsOf(state.loc);
  if (!list) return;
  const obj = newObject(type, { x, z });
  list.push(obj);
  const i = list.length - 1;
  refreshNode(state.loc, i);
  state.objIndex = i;
  state.sel = null;
  renderList();
  renderInspector();
  setStatus(`Objeto ${PROP_TYPES[type]?.label || type} adicionado`);
}

function deleteObject(i) {
  const list = objectsOf(state.loc);
  if (!list || !list[i]) return;
  const locId = state.loc;
  list.splice(i, 1);
  // remove TODOS os nós deste mapa (inclui órfãos de índices reindexados)
  for (const [key, node] of [...world.customNodes]) {
    if (key.startsWith(locId + '#')) { node.removeFromParent(); world.customNodes.delete(key); }
  }
  list.forEach((_, k) => refreshNode(locId, k));
  state.objIndex = -1;
  renderList();
  renderInspector();
}

function selectedObject() {
  const list = objectsOf(state.loc);
  if (!list || state.objIndex < 0 || !list[state.objIndex]) return null;
  return list[state.objIndex];
}

function liveUpdateObject() {
  const obj = selectedObject();
  if (!obj) return;
  const key = nodeKey(state.loc, state.objIndex);
  const node = world.customNodes.get(key);
  if (node) {
    node.position.set(Number(obj.x) || 0, Number(obj.y) || 0, Number(obj.z) || 0);
    node.rotation.y = Number(obj.rot) || 0;
    const s = Number(obj.scale) || 1;
    node.scale.setScalar(s);
  }
  renderVpInfo();
}

function rebuildSelectedNode() {
  refreshNode(state.loc, state.objIndex);
  renderVpInfo();
}

/* ============================ categorias / listas ============================ */
function renderCats() {
  const nav = $('cats');
  nav.innerHTML = CATS.map((c) => `<button class="cat ${c.id === state.cat ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('');
  nav.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => {
    state.cat = b.dataset.cat;
    state.sel = null;
    state.objIndex = -1;
    renderCats(); renderList(); renderInspector();
  });
}

function activeList() {
  const d = state.data;
  switch (state.cat) {
    case 'cidades': return d.cidades;
    case 'venues': return d.venues;
    case 'carros': return d.carros;
    case 'itens': return d.itens;
    case 'mulheres': return d.mulheres;
    case 'homens': return d.homens;
    case 'upgrades': return d.upgrades;
    case 'trabalhos':
      return Object.entries(d.jogo.economia.trabalhos).map(([k, v]) => {
        try { Object.defineProperty(v, '_key', { value: k, enumerable: false, configurable: true }); } catch (e) { v._key = k; }
        return v;
      });
    case 'graficos':
      return Object.entries(d.graficos.presets).map(([k, v]) => {
        try { Object.defineProperty(v, '_key', { value: k, enumerable: false, configurable: true }); } catch (e) { v._key = k; }
        return v;
      });
    case 'audio': return (d.audio.radios || []);
    case 'objetos': return [];
    default: return [];
  }
}

function listItemHTML(item, i) {
  const cat = state.cat;
  let ico = '•', name = item.nome || item.id || `#${i}`, tag = '';
  let color = '#7b2ff7';
  if (cat === 'cidades') { ico = '🏙️'; color = item.cores?.neon || '#ff2d95'; tag = item.layout || ''; }
  else if (cat === 'venues') { ico = item.tipo === 'frevo' ? '☂️' : '🎶'; color = item.cor || '#ff2d95'; tag = item.cidade || ''; }
  else if (cat === 'carros') { ico = '🚗'; color = item.cor || '#e63946'; tag = item.tipo || ''; }
  else if (cat === 'itens') { ico = '🍹'; color = '#ffd166'; tag = item.subcategoria || item.categoria || ''; }
  else if (cat === 'mulheres' || cat === 'homens') { ico = cat === 'mulheres' ? '💃' : '🕺'; color = item.roupa || '#ff2d95'; tag = item.personalidade || item.cabelo || ''; }
  else if (cat === 'upgrades') { ico = '⬆️'; color = '#00e5ff'; tag = `max ${item.max}`; }
  else if (cat === 'trabalhos') { ico = '💼'; color = '#39ff88'; tag = item.local || ''; }
  else if (cat === 'graficos') { ico = '🎚️'; color = '#7dd3fc'; tag = item.rotulo || ''; }
  else if (cat === 'audio') { ico = '📻'; color = '#ff2d95'; tag = item.genero || ''; }
  return `<div class="item ${state.sel === (item.id ?? item._key ?? item._idx) ? 'active' : ''}" data-i="${i}">
    <span class="ico">${ico}</span>
    <span class="dot" style="color:${color};background:${color}"></span>
    <span class="name">${esc(name)}</span>
    <span class="tag">${esc(tag)}</span>
  </div>`;
}

function renderList() {
  const title = CATS.find((c) => c.id === state.cat)?.title || '';
  $('list-title').textContent = title;
  const list = $('list');
  const plus = $('btn-add');

  if (state.cat === 'objetos') {
    // seletor de mapa + lista de objetos
    const locs = [...world.locations.keys()].filter((k) => k.startsWith('city:') || k.startsWith('venue:'));
    const locOptions = locs.map((k) => `<option value="${k}" ${k === state.loc ? 'selected' : ''}>${esc(world.locationLabel(world.locations.get(k)))}</option>`).join('');
    const objs = objectsOf(state.loc) || [];
    $('list').innerHTML = `
      <div class="field" style="margin-bottom:8px">
        <label>Mapa em edição</label>
        <select id="loc-pick">${locOptions}</select>
      </div>
      <p class="hint">Clique num objeto para selecionar. Use <b>➕ Novo</b> ou o modo <b>Colocar</b> para adicionar.</p>
      ${objs.map((o, i) => `<div class="item ${state.objIndex === i ? 'active' : ''}" data-obj="${i}">
        <span class="ico">${PROP_TYPES[o.type]?.icon || '🧱'}</span>
        <span class="name">${esc(PROP_TYPES[o.type]?.label || o.type)}</span>
        <span class="tag">x${(o.x | 0)} z${(o.z | 0)}</span>
      </div>`).join('')}
    `;
    $('loc-pick').onchange = (e) => { state.loc = e.target.value; state.objIndex = -1; setLoc(state.loc); renderList(); renderInspector(); };
    $('list').querySelectorAll('[data-obj]').forEach((el) => el.onclick = () => {
      state.objIndex = Number(el.dataset.obj);
      state.sel = null;
      renderList(); renderInspector();
      const node = world.customNodes.get(nodeKey(state.loc, state.objIndex));
      if (node) { state.cam.target.copy(node.position); updateCamera(); }
    });
    plus.onclick = () => addObject(state.placeType || 'caixaSom', 0, 0);
    plus.textContent = '+ Novo';
    return;
  }

  const items = activeList();
  list.innerHTML = items.map((it, i) => listItemHTML(it, i)).join('') || '<p class="muted">Vazio. Use “+ Novo”.</p>';
  list.querySelectorAll('[data-i]').forEach((el) => el.onclick = () => {
    const i = Number(el.dataset.i);
    const it = items[i];
    state.sel = it.id ?? it._key ?? it._idx;
    state.objIndex = -1;
    if (state.cat === 'cidades') setLoc(`city:${it.id}`);
    if (state.cat === 'venues') setLoc(`venue:${it.id}`);
    renderList(); renderInspector();
  });

  plus.textContent = '+ Novo';
  plus.onclick = () => addEntity(state.cat);
}

/* ============================ inspector ============================ */
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m])); }

function f(label, bind, value, kind = 'text', extra = '') {
  return `<div class="field"><label>${esc(label)}</label>
    <input data-bind="${bind}" data-kind="${kind}" value="${esc(value)}" ${extra}></div>`;
}
function fNum(label, bind, value, extra = '') { return f(label, bind, value, 'number', `type="number" step="any" ${extra}`); }
function fColor(label, bind, value) { return `<div class="field"><label>${esc(label)}</label><input type="color" data-bind="${bind}" data-kind="color" value="${esc(value || '#ffffff')}"></div>`; }
function fBool(label, bind, value) { return `<label class="check"><input type="checkbox" data-bind="${bind}" data-kind="bool" ${value ? 'checked' : ''}> ${esc(label)}</label>`; }
function fText(label, bind, value) { return `<div class="field"><label>${esc(label)}</label><textarea data-bind="${bind}" data-kind="text" rows="2">${esc(value)}</textarea></div>`; }
function fSelect(label, bind, value, options) {
  return `<div class="field"><label>${esc(label)}</label><select data-bind="${bind}" data-kind="text">
    ${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
  </select></div>`;
}

function setByPath(obj, path, value) {
  const parts = path.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null) o[parts[i]] = {}; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = value;
}
function getByPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }

let bindTarget = null;
function wireBindings(root, onChange) {
  root.querySelectorAll('[data-bind]').forEach((inp) => {
    if (!bindTarget || inp.dataset.bind.startsWith('__')) return;
    const handler = () => {
      const kind = inp.dataset.kind;
      let v = inp.value;
      if (kind === 'number') v = inp.value === '' ? 0 : Number(inp.value);
      else if (kind === 'bool') v = inp.checked;
      else if (kind === 'csv') v = inp.value.split(',').map((s) => s.trim()).filter(Boolean);
      setByPath(bindTarget, inp.dataset.bind, v);
      onChange?.(inp.dataset.bind, v);
    };
    inp.addEventListener('input', handler);
    inp.addEventListener('change', handler);
  });
}

function targetOf(cat) {
  const items = activeList();
  return items.find((it) => (it.id ?? it._key ?? it._idx) === state.sel) || null;
}

function renderInspector() {
  const box = $('inspector');
  const del = $('btn-del');
  const cat = state.cat;

  if (cat === 'objetos') {
    del.style.display = state.objIndex >= 0 ? '' : 'none';
    box.innerHTML = inspectorObjects();
    bindTarget = selectedObject();
    wireBindings(box, (path) => {
      const obj = selectedObject();
      if (!obj) return;
      if (path === 'type') { obj.params = defaultParams(obj.type); renderInspector(); return; }
      if (path.startsWith('params.')) { rebuildSelectedNode(); return; }
      if (path.startsWith('interaction.')) return;
      liveUpdateObject();
    });
    wireObjectExtras(box);
    return;
  }

  const item = targetOf(cat);
  del.style.display = item ? '' : 'none';
  if (!item) { box.innerHTML = '<p class="muted">Selecione um item à esquerda ou crie um novo.</p>'; bindTarget = null; return; }
  bindTarget = item;
  box.innerHTML = inspectorFor(cat, item);
  wireBindings(box, () => { if (SCENE_CATS.has(cat)) scheduleRebuild(); });
  wireEntityExtras(box, cat, item);
}

/* ---- inspector dos objetos colocados ---- */
function inspectorObjects() {
  const typeOpts = Object.entries(PROP_TYPES).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}` }));
  const addSection = `<div class="fgroup">
    <h3>Adicionar objeto</h3>
    ${fSelect('Tipo', '__addType', state.placeType || 'caixaSom', typeOpts)}
    <div class="row" style="margin-top:6px">
      <button class="btn tiny" id="obj-place">🎯 Colocar com clique</button>
      <button class="btn tiny" id="obj-center">➕ No centro</button>
    </div>
  </div>`;

  const obj = selectedObject();
  if (!obj) return addSection + '<p class="muted">Nenhum objeto selecionado neste mapa.</p>';

  const prop = PROP_TYPES[obj.type];
  const paramFields = (prop?.params || []).map((p) => {
    if (p.type === 'number') return fNum(p.label, `params.${p.key}`, getByPath(obj, `params.${p.key}`));
    if (p.type === 'color') return fColor(p.label, `params.${p.key}`, getByPath(obj, `params.${p.key}`));
    if (p.type === 'bool') return fBool(p.label, `params.${p.key}`, getByPath(obj, `params.${p.key}`));
    if (p.type === 'options') {
      const opts = optionsFor(p.source);
      return fSelect(p.label, `params.${p.key}`, getByPath(obj, `params.${p.key}`) || opts[0]?.value, opts);
    }
    return f(p.label, `params.${p.key}`, getByPath(obj, `params.${p.key}`));
  }).join('');

  const it = obj.interaction || {};
  return addSection + `
    <div class="fgroup">
      <h3>Objeto</h3>
      ${fSelect('Tipo', 'type', obj.type, Object.entries(PROP_TYPES).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}` })))}
      <div class="row3">
        ${fNum('X', 'x', obj.x)}${fNum('Y', 'y', obj.y)}${fNum('Z', 'z', obj.z)}
      </div>
      <div class="row">
        ${fNum('Rotação (rad)', 'rot', obj.rot, 'step="0.05"')}${fNum('Escala', 'scale', obj.scale, 'step="0.1"')}
      </div>
    </div>
    <div class="fgroup">
      <h3>Parâmetros · ${esc(prop?.label || obj.type)}</h3>
      ${paramFields || '<p class="muted">Sem parâmetros.</p>'}
    </div>
    <div class="fgroup">
      <h3>Função no jogo (opcional)</h3>
      <p class="hint">Aplica uma ação pronta do jogo a este objeto — sem programar. Ex.: transformar um balcão numa loja.</p>
      ${fSelect('Ação', 'interaction.action', it.action || '', [{ value: '', label: '— nenhuma —' }, ...INTERACTION_ACTIONS.map((a) => ({ value: a.id, label: a.label }))])}
      ${f('Rótulo no jogo', 'interaction.label', it.label || '')}
      ${fNum('Raio de alcance', 'interaction.radius', it.radius || 3.4)}
    </div>`;
}

function optionsFor(source) {
  if (source === 'carros') return (state.data.carros || []).map((c) => ({ value: c.id, label: c.nome }));
  if (source === 'personagens') {
    return [
      ...(state.data.mulheres || []).map((w) => ({ value: w.id, label: `💃 ${w.nome}` })),
      ...(state.data.homens || []).map((h) => ({ value: h.id, label: `🕺 ${h.nome}` }))
    ];
  }
  return [];
}

function wireObjectExtras(box) {
  const add = box.querySelector('[data-bind="__addType"]');
  if (add) add.oninput = () => { state.placeType = add.value; };
  const place = box.querySelector('#obj-place');
  if (place) place.onclick = () => togglePlace(true);
  const center = box.querySelector('#obj-center');
  if (center) center.onclick = () => addObject(add?.value || state.placeType || 'caixaSom', 0, 0);
}

/* ---- inspector das entidades ---- */
function inspectorFor(cat, item) {
  switch (cat) {
    case 'cidades': return cityInspector(item);
    case 'venues': return venueInspector(item);
    case 'carros': return carInspector(item);
    case 'itens': return itemInspector(item);
    case 'mulheres':
    case 'homens': return npcInspector(item, cat === 'homens');
    case 'upgrades': return `<div class="fgroup"><h3>Upgrade</h3>${f('Nome', 'nome', item.nome)}${f('Descrição', 'descricao', item.descricao)}${fNum('Máx', 'max', item.max)}${f('Preços (csv)', 'precos', (item.precos || []).join(', '), 'csv')}</div>`;
    case 'trabalhos': return jobInspector(item);
    case 'graficos': return presetInspector(item);
    case 'audio': return `<div class="fgroup"><h3>Rádio</h3>${f('Nome', 'nome', item.nome)}${f('Gênero', 'genero', item.genero)}${f('URL', 'url', item.url)}${fColor('Cor', 'cor', item.cor || '#ff2d95')}</div>`;
    default: return '<p class="muted">Sem editor.</p>';
  }
}

function cityInspector(c) {
  const venueOpts = (state.data.venues || []).map((v) => ({ value: v.id, label: v.nome }));
  const venueChecks = state.data.venues.map((v) => `<label class="check"><input type="checkbox" data-vref="${v.id}" ${(c.venues || []).includes(v.id) ? 'checked' : ''}> ${esc(v.nome)} <span class="tag">(${v.cidade})</span></label>`).join('');
  return `
    <div class="fgroup"><h3>Identidade</h3>
      ${f('Nome', 'nome', c.nome)}
      ${f('Descrição', 'descricao', c.descricao)}
      ${f('Tema', 'tema', c.tema)}
      <div class="row">${fNum('Offset X', 'offset.0', c.offset?.[0] ?? 0)}${fNum('Offset Z', 'offset.2', c.offset?.[2] ?? 0)}</div>
      <div class="row">
        ${fSelect('Layout', 'layout', c.layout || 'quarteirao', [{ value: 'quarteirao', label: 'Quarteirão (vila)' }, { value: 'orla', label: 'Orla (praia)' }, { value: 'grade', label: 'Grade (centro)' }, { value: 'encosta', label: 'Encosta (serra)' }])}
        ${fSelect('Marco', 'landmark', c.landmark || 'praca', [{ value: 'praca', label: 'Praça/coreto' }, { value: 'pier', label: 'Píer' }, { value: 'arranhaceu', label: 'Arranha-céu' }, { value: 'mirante', label: 'Mirante' }])}
      </div>
      <div class="row">${fNum('Carros de som', 'soundCars', c.soundCars ?? 2)}${f('Clima', 'clima', c.clima || '')}</div>
    </div>
    <div class="fgroup"><h3>Cores</h3>
      <div class="row">${fColor('Céu (dia)', 'cores.ceuDia', c.cores?.ceuDia)}${fColor('Céu (noite)', 'cores.ceuNoite', c.cores?.ceuNoite)}</div>
      <div class="row">${fColor('Prédio', 'cores.predio', c.cores?.predio)}${fColor('Prédio 2', 'cores.predio2', c.cores?.predio2)}</div>
      ${fColor('Neon', 'cores.neon', c.cores?.neon)}
    </div>
    <div class="fgroup"><h3>Spawn / carro</h3>
      <div class="row">${fNum('Spawn X', 'spawn.x', c.spawn?.x ?? 0)}${fNum('Spawn Z', 'spawn.z', c.spawn?.z ?? 8)}</div>
      <div class="row">${fNum('Carro X', 'carSpot.x', c.carSpot?.x ?? 0)}${fNum('Carro Z', 'carSpot.z', c.carSpot?.z ?? 10)}</div>
    </div>
    <div class="fgroup"><h3>Construções desta cidade</h3>
      ${fBool('Tem casa', 'casa', c.casa)}
      ${fBool('Tem loja/adega', 'loja', c.loja)}
      ${fBool('Tem garagem', 'garagem', c.garagem)}
      ${fBool('Tem pousada', 'pousada', c.pousada)}
    </div>
    <div class="fgroup"><h3>Bailes desta cidade</h3>${venueChecks || '<p class="muted">Nenhum baile criado.</p>'}</div>
  `;
}

function wireEntityExtras(box, cat, item) {
  if (cat === 'cidades') {
    box.querySelectorAll('[data-vref]').forEach((inp) => inp.onchange = () => {
      const id = inp.dataset.vref;
      if (!Array.isArray(item.venues)) item.venues = [];
      if (inp.checked) { if (!item.venues.includes(id)) item.venues.push(id); }
      else item.venues = item.venues.filter((x) => x !== id);
    });
  }
}

function venueInspector(v) {
  const cityOpts = (state.data.cidades || []).map((c) => ({ value: c.id, label: c.nome }));
  return `
    <div class="fgroup"><h3>Identidade</h3>
      ${f('Nome', 'nome', v.nome)}
      ${f('Subtítulo', 'subtitulo', v.subtitulo)}
      ${f('Descrição', 'descricao', v.descricao)}
      <div class="row">
        ${fSelect('Tipo', 'tipo', v.tipo, [{ value: 'funk', label: 'Baile Funk' }, { value: 'frevo', label: 'Frevo' }])}
        ${fSelect('Cidade', 'cidade', v.cidade, cityOpts)}
      </div>
      <div class="row">${fColor('Cor', 'cor', v.cor)}${fColor('Cor 2', 'cor2', v.cor2)}</div>
    </div>
    <div class="fgroup"><h3>Regras da festa</h3>
      <div class="row">${fNum('Entrada (R$)', 'entrada', v.entrada ?? 0)}${fNum('Estilo mínimo', 'estiloMin', v.estiloMin ?? 0)}</div>
      <div class="row">${fNum('Abre (h)', 'abre', v.abre ?? 22)}${fNum('Fecha (h)', 'fecha', v.fecha ?? 5)}</div>
      <div class="row">${fNum('NPCs', 'npcs', v.npcs ?? 10)}${fNum('BPM', 'bpm', v.bpm ?? 130)}</div>
      <div class="row">${fNum('Reputação', 'reputacao', v.reputacao ?? 0)}${fNum('Social', 'social', v.social ?? 0)}</div>
      ${fBool('Proibido vidro', 'proibidoVidro', v.proibidoVidro)}
      ${f('Itens exigidos (csv de ids)', 'requer', (v.requer || []).join(', '), 'csv')}
      ${f('Bônus', 'bonus', v.bonus)}
    </div>
  `;
}

function carInspector(car) {
  const tipos = ['hatch', 'sedan', 'pickup', 'coupe', 'van', 'suv', 'sport'];
  return `
    <div class="fgroup"><h3>Carro de som</h3>
      ${f('Nome', 'nome', car.nome)}
      <div class="row">
        ${fSelect('Tipo', 'tipo', car.tipo, tipos.map((t) => ({ value: t, label: t })))}
        ${fNum('Preço (R$)', 'preco', car.preco ?? 0)}
      </div>
      <div class="row">${fColor('Cor', 'cor', car.cor)}${fColor('Cor 2', 'cor2', car.cor2)}</div>
      ${fColor('Neon', 'neon', car.neon)}
      <div class="row">${fNum('Som (nível)', 'som', car.som ?? 1)}${fNum('Caixas', 'speakers', car.speakers ?? 2)}</div>
      <div class="row">${fNum('Estilo', 'estilo', car.estilo ?? 0)}${fNum('Velocidade', 'velocidade', car.velocidade ?? 1, 'step="0.05"')}</div>
      ${fBool('Carro inicial', 'inicial', car.inicial)}
      ${f('Descrição', 'descricao', car.descricao)}
    </div>`;
}

function itemInspector(it) {
  const cat = ['bebida', 'comida', 'item', 'premium'];
  return `
    <div class="fgroup"><h3>Item</h3>
      ${f('Nome', 'nome', it.nome)}
      <div class="row">
        ${fSelect('Categoria', 'categoria', it.categoria, cat.map((c) => ({ value: c, label: c })))}
        ${f('Subcategoria', 'subcategoria', it.subcategoria || '')}
      </div>
      <div class="row">
        ${fNum('Preço (R$)', 'preco', it.preco ?? 0)}
        ${fNum('Preço NTC', 'precoNtc', it.precoNtc ?? 0)}
      </div>
      <div class="row">${fNum('Estilo', 'estilo', it.estilo ?? 0)}${fColor('Cor', 'cor', it.cor || '#ff2d95')}</div>
      ${f('Descrição', 'descricao', it.descricao || '')}
    </div>
    <div class="fgroup"><h3>Efeitos (números)</h3>
      <div class="row3">
        ${fNum('Sede', 'efeitos.sede', getByPath(it, 'efeitos.sede') ?? 0)}
        ${fNum('Fome', 'efeitos.fome', getByPath(it, 'efeitos.fome') ?? 0)}
        ${fNum('Energia', 'efeitos.energia', getByPath(it, 'efeitos.energia') ?? 0)}
      </div>
      <div class="row">
        ${fNum('Social', 'efeitos.social', getByPath(it, 'efeitos.social') ?? 0)}
        ${fNum('Alegria', 'efeitos.alegria', getByPath(it, 'efeitos.alegria') ?? 0)}
      </div>
    </div>`;
}

function npcInspector(p, male) {
  const cabelos = ['curto', 'liso', 'cacheado', 'preso', 'trancas'];
  const roupas = male ? ['camiseta', 'regata', 'jaqueta'] : ['camiseta', 'regata', 'jaqueta', 'cropped', 'vestido', 'macacao'];
  const personalidades = ['animada', 'estilosa', 'calma', 'brincalhona', 'dancarina', 'timida', 'intelectual', 'aventureira', 'atrevida'];
  return `
    <div class="fgroup"><h3>Personagem</h3>
      ${f('Nome', 'nome', p.nome)}
      <div class="row">${f('ID', 'id', p.id || '')}${fNum('Altura (m)', 'altura', p.altura ?? 1.7, 'step="0.01"')}</div>
      <div class="row">${fColor('Pele', 'pele', p.pele)}${fColor('Cabelo', 'corCabelo', p.corCabelo)}</div>
      ${fSelect('Cabelo', 'cabelo', p.cabelo || 'liso', cabelos.map((c) => ({ value: c, label: c })))}
      ${fColor('Roupa', 'roupa', p.roupa)}
      ${fSelect('Tipo de roupa', 'roupaTipo', p.roupaTipo || 'camiseta', roupas.map((c) => ({ value: c, label: c })))}
    </div>
    ${male ? '' : `<div class="fgroup"><h3>Personalidade</h3>
      ${fSelect('Tipo', 'personalidade', p.personalidade || 'animada', personalidades.map((c) => ({ value: c, label: c })))}
      ${f('Gostos (csv)', 'gostos', (p.gostos || []).join(', '), 'csv')}
      ${f('Música', 'musica', p.musica || 'funk')}
    </div>`}`;
}

function jobInspector(j) {
  return `
    <div class="fgroup"><h3>Trabalho</h3>
      ${f('Nome', 'nome', j.nome)}
      <div class="field"><label>ID (chave)</label><input value="${esc(j._key || '')}" disabled></div>
      ${fSelect('Local', 'local', j.local || 'qualquer', [{ value: 'qualquer', label: 'qualquer' }, { value: 'vila', label: 'vila' }])}
      ${f('Descrição', 'descricao', j.descricao)}
      <div class="row">${fNum('Pagamento mín.', 'pagamento.0', j.pagamento?.[0] ?? 0)}${fNum('Pagamento máx.', 'pagamento.1', j.pagamento?.[1] ?? 0)}</div>
      <div class="row">${fNum('Minutos', 'minutos', j.minutos ?? 0)}${fNum('Energia', 'energia', j.energia ?? 0)}</div>
    </div>`;
}

function presetInspector(p) {
  return `
    <div class="fgroup"><h3>Preset gráfico</h3>
      ${f('Rótulo', 'rotulo', p.rotulo)}
      <div class="row">${fNum('Render scale', 'renderScale', p.renderScale, 'step="0.05"')}${fNum('Pixel ratio', 'pixelRatioCap', p.pixelRatioCap, 'step="0.05"')}</div>
      <div class="row">${fNum('Draw distance', 'drawDistance', p.drawDistance)}${fNum('Max NPCs', 'maxNpcs', p.maxNpcs)}</div>
      <div class="row">${fNum('FOV', 'fov', p.fov)}${fNum('FPS cap', 'fpsCap', p.fpsCap)}</div>
      ${fSelect('Sombras', 'shadows', p.shadows || 'off', [{ value: 'off', label: 'off (desligado)' }, { value: 'low', label: 'low' }, { value: 'medium', label: 'medium' }, { value: 'high', label: 'high' }])}
    </div>`;
}

/* ============================ criar / deletar entidades ============================ */
function addEntity(cat) {
  const d = state.data;
  const stamp = Math.random().toString(36).slice(2, 6);
  if (cat === 'cidades') {
    const idx = d.cidades.length;
    d.cidades.push({
      id: `cidade${stamp}`, nome: `Nova Cidade ${idx + 1}`, offset: [idx * 500, 0, 0], tema: 'vila',
      descricao: 'Cidade criada na engine.', layout: 'quarteirao', landmark: 'praca', clima: 'quente', soundCars: 2,
      cores: { ceuDia: '#ffd3a5', ceuNoite: '#1b1235', chao: 'grama', calcada: 'calcada', predio: '#f4a261', predio2: '#2a9d8f', neon: '#ff2d95' },
      venues: [], casa: false, loja: true, garagem: false, pousada: false, spawn: { x: 0, z: 8 }, carSpot: { x: 0, z: 14 }
    });
  } else if (cat === 'venues') {
    const city = d.cidades[0];
    d.venues.push({
      id: `venue${stamp}`, nome: `Novo Baile ${d.venues.length + 1}`, tipo: 'funk', cidade: city.id,
      subtitulo: 'Criado na engine', cor: '#ff2d95', cor2: '#7b2ff7',
      entrada: 0, estiloMin: 10, abre: 22, fecha: 5, proibidoVidro: true, requer: [],
      npcs: 10, reputacao: 3, social: 10, bpm: 130, bonus: '', descricao: ''
    });
    if (!city.venues.includes(d.venues.at(-1).id)) city.venues.push(d.venues.at(-1).id);
  } else if (cat === 'carros') {
    d.carros.push({ id: `carro${stamp}`, nome: `Carro ${d.carros.length + 1}`, tipo: 'hatch', preco: 5000, cor: '#e63946', cor2: '#8d1b25', neon: '#ff2d95', som: 2, estilo: 10, velocidade: 1, speakers: 4, descricao: '' });
  } else if (cat === 'itens') {
    d.itens.push({ id: `item${stamp}`, nome: `Item ${d.itens.length + 1}`, categoria: 'bebida', subcategoria: 'gin', preco: 10, unidade: 'dose', teor: 1, descricao: '', efeitos: { sede: 8, alegria: 10 } });
  } else if (cat === 'mulheres' || cat === 'homens') {
    const list = d[cat];
    list.push({ id: `npc${stamp}`, nome: `Novo ${cat === 'mulheres' ? 'personagem' : 'homem'}`, cabelo: 'liso', corCabelo: '#2b1a12', pele: '#d9a066', roupa: '#ff2d95', roupaTipo: 'camiseta', altura: 1.7 });
  } else if (cat === 'upgrades') {
    d.upgrades.push({ id: `up${stamp}`, nome: 'Novo Upgrade', descricao: '', max: 3, precos: [1000, 2500, 5000], stats: 'som' });
  } else if (cat === 'trabalhos') {
    d.jogo.economia.trabalhos[`trab${stamp}`] = { nome: 'Novo Trabalho', local: 'qualquer', descricao: '', pagamento: [80, 140], minutos: 120, energia: 18, reputacao: 1 };
  } else if (cat === 'audio') {
    d.audio.radios.push({ id: `radio${stamp}`, nome: 'Nova Rádio', genero: 'funk', url: '', procedural: 'funk' });
  } else {
    setStatus('Esta categoria não cria itens novos.'); return;
  }
  scheduleRebuild();
  renderList();
  setStatus('Item criado. Edite à direita.');
}

function deleteEntity() {
  const cat = state.cat;
  const item = targetOf(cat);
  if (!item) return;
  const label = item.nome || item.id || item._key;
  if (!confirm(`Excluir "${label}"?`)) return;
  const d = state.data;
  if (cat === 'cidades') {
    d.cidades = d.cidades.filter((c) => c.id !== item.id);
  } else if (cat === 'venues') {
    d.venues = d.venues.filter((v) => v.id !== item.id);
    for (const c of d.cidades) if (Array.isArray(c.venues)) c.venues = c.venues.filter((x) => x !== item.id);
  } else if (cat === 'carros') d.carros = d.carros.filter((c) => c.id !== item.id);
  else if (cat === 'itens') d.itens = d.itens.filter((c) => c.id !== item.id);
  else if (cat === 'mulheres' || cat === 'homens') d[cat] = d[cat].filter((c) => c.id !== item.id);
  else if (cat === 'upgrades') d.upgrades = d.upgrades.filter((c) => c.id !== item.id);
  else if (cat === 'trabalhos') delete d.jogo.economia.trabalhos[item._key];
  else if (cat === 'audio') {
    const i = d.audio.radios.findIndex((r) => r.id === item.id);
    if (i >= 0) d.audio.radios.splice(i, 1);
  }
  state.sel = null;
  scheduleRebuild();
  renderList();
  renderInspector();
}

/* ============================ pointer / câmera ============================ */
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tmpVec = new THREE.Vector3();
let pointer = { down: false, dragging: false, mode: '', lastX: 0, lastY: 0, dragNode: null };

function pointerNDC(ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  return new THREE.Vector2(
    ((ev.clientX - rect.left) / rect.width) * 2 - 1,
    -((ev.clientY - rect.top) / rect.height) * 2 + 1
  );
}

function pickObject(ev) {
  raycaster.setFromCamera(pointerNDC(ev), camera);
  const nodes = [...world.customNodes.values()];
  const hits = raycaster.intersectObjects(nodes, true);
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o && !o.userData.customObject) o = o.parent;
  return o ? { node: o, index: o.userData.customIndex } : null;
}

function groundPoint(ev) {
  raycaster.setFromCamera(pointerNDC(ev), camera);
  if (!raycaster.ray.intersectPlane(groundPlane, tmpVec)) return null;
  const c = locCenter(state.loc);
  return { x: tmpVec.x - c.x, z: tmpVec.z - c.z };
}

function attachPointer() {
  const el = renderer.domElement;
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (ev) => {
    pointer.down = true; pointer.dragging = false;
    pointer.lastX = ev.clientX; pointer.lastY = ev.clientY;
    if (ev.button === 2) { pointer.mode = 'pan'; return; }
    if (state.placeMode) { pointer.mode = 'place'; return; }
    const pick = pickObject(ev);
    if (pick) {
      pointer.mode = 'drag';
      pointer.dragNode = pick.node;
      state.objIndex = pick.index; state.sel = null;
      if (state.cat !== 'objetos') { state.cat = 'objetos'; renderCats(); }
      renderList(); renderInspector();
    } else {
      pointer.mode = 'orbit';
    }
  });
  el.addEventListener('pointermove', (ev) => {
    if (!pointer.down) return;
    const dx = ev.clientX - pointer.lastX;
    const dy = ev.clientY - pointer.lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) pointer.dragging = true;
    if (pointer.mode === 'orbit') {
      state.cam.theta -= dx * 0.008;
      state.cam.phi = Math.max(0.15, Math.min(1.5, state.cam.phi - dy * 0.006));
      updateCamera();
    } else if (pointer.mode === 'pan') {
      const scale = state.cam.dist * 0.0018;
      state.cam.target.x -= dx * scale; state.cam.target.z -= dy * scale;
      updateCamera();
    } else if (pointer.mode === 'drag' && pointer.dragNode) {
      const g = groundPoint(ev);
      if (g) {
        const obj = selectedObject();
        if (obj) { obj.x = round(g.x); obj.z = round(g.z); liveUpdateObject(); }
      }
    }
    pointer.lastX = ev.clientX; pointer.lastY = ev.clientY;
  });
  window.addEventListener('pointerup', (ev) => {
    if (!pointer.down) return;
    pointer.down = false;
    if (!pointer.dragging && pointer.mode === 'place') {
      const g = groundPoint(ev);
      if (g) addObject(state.placeType || 'caixaSom', round(g.x), round(g.z));
    }
    if (pointer.mode === 'drag' && pointer.dragging) renderInspector();
    pointer.mode = '';
    pointer.dragNode = null;
  });
  el.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    state.cam.dist = Math.max(4, Math.min(600, state.cam.dist * (1 + Math.sign(ev.deltaY) * 0.1)));
    updateCamera();
  }, { passive: false });
}

function round(v) { return Math.round((Number(v) || 0) * 100) / 100; }

function togglePlace(on) {
  state.placeMode = on;
  const btn = $('place-toggle');
  btn.classList.toggle('on', on);
  btn.textContent = on ? '➕ Colocar: ON (clique no chão)' : '➕ Colocar: OFF';
  setStatus(on ? 'Clique no chão do mapa para colocar o objeto.' : 'Pronto');
}

/* ============================ render info / loop ============================ */
function renderVpInfo() {
  const loc = world.locations.get(state.loc);
  const obj = selectedObject();
  if (obj) {
    $('vp-info').textContent = `${PROP_TYPES[obj.type]?.label || obj.type} — x:${round(obj.x)} z:${round(obj.z)} rot:${round(obj.rot)} escala:${round(obj.scale)}`;
  } else {
    $('vp-info').textContent = `Editando: ${loc ? world.locationLabel(loc) : state.loc}`;
  }
}

function resize() {
  const c = $('view');
  const w = c.clientWidth, h = c.clientHeight;
  if (w === 0 || h === 0) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  try { world.update(dt); } catch (e) { /* preview não deve quebrar o editor */ }
  if (gridHelper) gridHelper.visible = state.grid;
  renderer.render(scene, camera);
}

/* ============================ export / import / build ============================ */
function exportSub15() {
  const d = state.data;
  const overlay = {
    formato: 'laureta-sub15',
    geradoPor: 'Laureta Dev Engine',
    geradoEm: new Date().toISOString(),
    jogo: d.jogo,
    jogador: d.jogador,
    cidades: d.cidades,
    venues: d.venues,
    carros: d.carros,
    itens: d.itens,
    mulheres: d.mulheres,
    homens: d.homens,
    upgrades: d.upgrades,
    paletas: d.paletas,
    graficos: d.graficos,
    audio: d.audio
  };
  download('meu-jogo.sub15', JSON.stringify(overlay, null, 2));
  setStatus('meu-jogo.sub15 baixado. Coloque na raiz do projeto e rode o build dev.');
}

function exportProject() {
  download('projeto.json', JSON.stringify({ formato: 'laureta-dev-projeto', geradoEm: new Date().toISOString(), data: state.data }, null, 2));
  setStatus('projeto.json baixado.');
}

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function importFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const json = JSON.parse(reader.result);
      const patch = json.formato === 'laureta-dev-projeto' ? json.data : json;
      state.data = deepMerge(state.data, patch);
      normalizeData();
      scheduleRebuild();
      renderList(); renderInspector();
      setStatus('Arquivo importado.');
    } catch (e) { setStatus('Arquivo inválido: ' + e.message); }
  };
  reader.readAsText(file);
}

function showBuildHelp() {
  const abs = location.origin;
  modal('Gerar build dev (renderiza no webwinapp)', `
Passos para ver o que você criou renderizado:

1. Exporte <b>meu-jogo.sub15</b> (botão da barra superior).
2. Salve o arquivo na <b>raiz do projeto</b> (onde está o <code>package.json</code>).
3. No terminal, rode: <code>npm run dev</code>
   <small>Isso copia o seu .sub15 para <code>src/config/</code>, registra na engine e gera o build.</small>
4. Abra com <code>ABRIR-PS1.bat</code> / <code>webwinapp.exe</code> — o jogo renderiza as suas criações.

Também dá para testar sem build: rodando <code>npm start</code> o jogo já carrega o sub15 se estiver em <code>src/config/</code>.
  `.trim());
}

function modal(title, bodyHTML) {
  const back = document.createElement('div');
  back.className = 'modal-back show';
  back.innerHTML = `<div class="modal"><h3>${esc(title)}</h3><div class="modal-body">${bodyHTML}</div>
    <div class="modal-actions"><button class="btn primary" id="modal-ok">OK</button></div></div>`;
  document.body.appendChild(back);
  back.querySelector('#modal-ok').onclick = () => back.remove();
  back.onclick = (e) => { if (e.target === back) back.remove(); };
}

/* ============================ utils ============================ */
function setStatus(msg) { $('status').textContent = msg; }

function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2400);
}

function normalizeData() {
  const d = state.data;
  d.cidades ||= [];
  d.venues ||= [];
  d.carros ||= [];
  d.itens ||= [];
  d.mulheres ||= [];
  d.homens ||= [];
  d.upgrades ||= [];
  d.paletas ||= {};
  d.graficos ||= { presets: {} };
  d.graficos.presets ||= {};
  d.audio ||= {};
  d.audio.radios ||= [];
  d.jogo ||= {};
  d.jogo.economia ||= {};
  d.jogo.economia.trabalhos ||= {};
  for (const c of d.cidades) if (!Array.isArray(c.venues)) c.venues = [];
}

function autosave() {
  try { localStorage.setItem('lbf_dev_project_v1', JSON.stringify(state.data)); } catch (e) { /* grande demais, ok */ }
}

/* ============================ boot ============================ */
async function boot() {
  try {
    const three = await initThree();
    renderer = three.renderer; scene = three.scene; camera = three.camera;

    const saved = localStorage.getItem('lbf_dev_project_v1');
    if (saved) {
      try { state.data = JSON.parse(saved); setStatus('Projeto salvo carregado'); }
      catch (e) { state.data = await loadDefaultProject(); }
    } else {
      state.data = await loadDefaultProject();
    }
    normalizeData();

    world.build(state.data);
    setLoc(state.data.cidades[0] ? `city:${state.data.cidades[0].id}` : [...world.locations.keys()][0]);

    renderCats(); renderList(); renderInspector();
    resize();
    attachPointer();
    requestAnimationFrame(loop);

    window.addEventListener('resize', resize);
    const ro = new ResizeObserver(resize);
    ro.observe($('view'));

    // botões
    $('btn-add').onclick = null; // definido em renderList
    $('btn-del').onclick = () => { if (state.cat === 'objetos') deleteObject(state.objIndex); else deleteEntity(); };
    $('btn-rebuild').onclick = rebuild;
    $('place-toggle').onclick = () => { if (state.cat !== 'objetos') { state.cat = 'objetos'; renderCats(); renderList(); renderInspector(); } state.placeType ||= 'caixaSom'; togglePlace(!state.placeMode); };
    $('grid-toggle').onclick = () => { state.grid = !state.grid; $('grid-toggle').textContent = `⌗ Grid: ${state.grid ? 'ON' : 'OFF'}`; };
    $('btn-new').onclick = () => { if (!confirm('Começar um projeto novo (descarta as mudanças não exportadas)?')) return; state.data = deepClone(BASE); normalizeData(); scheduleRebuild(); renderList(); renderInspector(); setStatus('Projeto novo'); };
    $('btn-export').onclick = exportSub15;
    $('btn-build').onclick = showBuildHelp;
    $('btn-import').onclick = () => $('file-input').click();
    $('file-input').onchange = (e) => { if (e.target.files[0]) importFile(e.target.files[0]); };

    // teclado
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.cat === 'objetos') deleteObject(state.objIndex); else deleteEntity();
      }
      if (e.key === 'Escape') togglePlace(false);
    });

    // autosave
    setInterval(autosave, 2500);
    window.addEventListener('beforeunload', autosave);

    setStatus('Editor pronto — edite e exporte o .sub15');
  } catch (err) {
    console.error(err);
    setStatus('Erro: ' + (err?.message || err));
  }
}

boot();
