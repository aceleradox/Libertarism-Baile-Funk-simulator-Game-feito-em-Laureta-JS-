#!/usr/bin/env node
/* ============================================================
   mcp.js — ponte de comandos (shell/JS) para a IA editar o
   editor/dev-editor do Libertarism Baile Funk Simulator.

   Sem dependências. Node.js >= 18.

   Uso:
     node mcp.js help
     node mcp.js context
     node mcp.js init
     node mcp.js status
     node mcp.js list <colecao>                 (cidades|venues|carros|itens|mulheres|homens|upgrades|objetos:city:<id>|objetos:venue:<id>)
     node mcp.js get <path>                     (ex: cidades.0.nome  ou jogo.nome)
     node mcp.js set <path> <jsonValue>         (ex: jogo.nome '"Meu Jogo"')
     node mcp.js add-item <colecao> <json>
     node mcp.js delete-item <colecao> <id>
     node mcp.js add-object <city:vila|venue:id> <json>
     node mcp.js delete-object <city:vila|venue:id> <objId>
     node mcp.js apply <comandos.json>          (lote)
     node mcp.js exec <script.js>               (roda JS com api)
     node mcp.js render                         (instala .sub15 e gera build)
     node mcp.js prompt                         (imprime prompt da IA)

   O "script.js" do exec recebe:
     api.project / api.data, api.save(), api.get(path), api.set(path,val),
     api.list(col), api.addItem(col,item), api.deleteItem(col,id),
     api.addObject(location,item), api.deleteObject(location,id), api.root
   ============================================================ */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const CWD = process.cwd();
const HERE = __dirname;
function detectRoot() {
  // prefer cwd se parece o projeto/kit
  for (const base of [CWD, HERE]) {
    if (fs.existsSync(path.join(base, 'src', 'config')) || fs.existsSync(path.join(base, 'editor')) || fs.existsSync(path.join(base, 'gamelogic'))) return base;
  }
  return CWD;
}
const ROOT = detectRoot();

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function writeJson(p, obj) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    if (Array.isArray(v)) out[k] = clone(v);
    else if (isObj(v) && isObj(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = clone(v);
  }
  return out;
}
function getByPath(obj, p) {
  if (!p || p === '.') return obj;
  const parts = String(p).replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}
function setByPath(obj, p, value) {
  const parts = String(p).replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  if (!parts.length) throw new Error('path vazio');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    const next = parts[i + 1];
    const idx = /^\d+$/.test(next) ? Number(next) : null;
    if (cur[part] == null) cur[part] = idx === null ? {} : [];
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = value;
  return obj;
}
function parseValue(s) {
  if (s === undefined) return undefined;
  try { return JSON.parse(s); } catch (e) { return s; } // permite string simples
}
function uid(prefix) { return `${prefix}_${Math.random().toString(36).slice(2, 8)}`; }

const PROJECT_CANDIDATES = ['meu-jogo.sub15', 'projeto.json'];
function projectPath() {
  for (const name of PROJECT_CANDIDATES) {
    const p = path.join(ROOT, name);
    if (exists(p)) return p;
  }
  return path.join(ROOT, 'meu-jogo.sub15');
}

function loadProject() {
  const p = projectPath();
  if (!exists(p)) {
    throw new Error(`Projeto não encontrado (${p}). Rode: node mcp.js init`);
  }
  const json = readJson(p);
  const data = (json && json.formato === 'laureta-dev-projeto' && json.data) ? json.data : json;
  normalize(data);
  return { p, json, data };
}

function saveProject(p, data, original) {
  if (original && original.formato === 'laureta-dev-projeto') {
    original.data = data;
    original.geradoEm = new Date().toISOString();
    writeJson(p, original);
  } else {
    const out = isObj(data) ? { ...data } : {};
    out.formato = 'laureta-sub15';
    out.geradoPor = out.geradoPor || 'mcp.js';
    out.geradoEm = new Date().toISOString();
    writeJson(p, out);
  }
  return p;
}

function normalize(d) {
  d.cidades = d.cidades || [];
  d.venues = d.venues || [];
  d.carros = d.carros || [];
  d.itens = d.itens || [];
  d.mulheres = d.mulheres || [];
  d.homens = d.homens || [];
  d.upgrades = d.upgrades || [];
  d.paletas = d.paletas || {};
  d.graficos = d.graficos || { presets: {} };
  d.graficos.presets = d.graficos.presets || {};
  d.audio = d.audio || { radios: [] };
  d.audio.radios = d.audio.radios || [];
  d.jogo = d.jogo || {};
  d.jogo.economia = d.jogo.economia || {};
  d.jogo.economia.trabalhos = d.jogo.economia.trabalhos || {};
  d.jogador = d.jogador || {};
  for (const c of d.cidades) { c.objects = c.objects || []; c.venues = c.venues || []; }
  for (const v of d.venues) { v.objects = v.objects || []; }
  return d;
}

function loadBaseProject() {
  // Monta um projeto completo a partir dos .sub15 do src/config (igual ao editor).
  let base = {
    formato: 'laureta-sub15', geradoPor: 'mcp.js (base)',
    cidades: [], venues: [], carros: [], itens: [], mulheres: [], homens: [], upgrades: [],
    paletas: {}, graficos: { presets: {} }, audio: { radios: [] }, jogo: { economia: { trabalhos: {} } }, jogador: {}
  };
  // tenta base JS? (ESM) — pula; usa .sub15 de config.
  const indexPath = path.join(ROOT, 'src', 'config', 'index.sub15');
  let ordem = [];
  if (exists(indexPath)) {
    try {
      const idx = readJson(indexPath);
      ordem = Array.isArray(idx.ordem) ? idx.ordem : [];
    } catch (e) { /* ignore */ }
  }
  if (!ordem.length) {
    ordem = [
      'src/config/jogo.sub15', 'src/config/audio.sub15', 'src/config/cidades.sub15',
      'src/modelos/personagens.sub15', 'src/modelos/carros.sub15', 'src/modelos/itens.sub15',
      'src/designer/paletas.sub15', 'src/designer/interface.sub15'
    ];
  }
  let loaded = 0;
  for (const rel of ordem) {
    if (String(rel).includes('meu-jogo')) continue;
    const p = path.join(ROOT, rel);
    if (!exists(p)) continue;
    try { base = deepMerge(base, readJson(p)); loaded++; } catch (e) { /* ignora */ }
  }
  // fallback: se nada carregou, tenta ler data do build embutido? não.
  normalize(base);
  base._baseLoaded = loaded;
  return base;
}

function ensureProject() {
  const p = projectPath();
  if (exists(p)) return loadProject();
  // init automático
  const base = loadBaseProject();
  delete base._baseLoaded;
  saveProject(p, base, null);
  return loadProject();
}

function collectionOf(data, name) {
  if (name === 'cidades') return data.cidades;
  if (name === 'venues') return data.venues;
  if (name === 'carros') return data.carros;
  if (name === 'itens') return data.itens;
  if (name === 'mulheres') return data.mulheres;
  if (name === 'homens') return data.homens;
  if (name === 'upgrades') return data.upgrades;
  if (name === 'radios' || name === 'audio.radios') return data.audio.radios;
  return null;
}

function findById(list, id) { return list.findIndex((x) => x && (x.id === id || x._key === id || String(x.id) === String(id))); }

function parseLocation(loc) {
  // "city:vila" ou "venue:laje" ou "cidade:vila"
  const s = String(loc || '');
  const m = s.match(/^(city|cidade|venue|mapa|baile):(.+)$/i);
  if (!m) return null;
  const kind = /^(city|cidade)$/i.test(m[1]) ? 'city' : 'venue';
  return { kind, id: m[2] };
}

function getLocationList(data, locStr) {
  const loc = parseLocation(locStr);
  if (!loc) throw new Error(`Local inválido: "${locStr}". Use city:<id> ou venue:<id>.`);
  if (loc.kind === 'city') {
    const c = data.cidades.find((x) => x.id === loc.id);
    if (!c) throw new Error(`Cidade não encontrada: ${loc.id}`);
    c.objects = c.objects || [];
    return c.objects;
  }
  const v = data.venues.find((x) => x.id === loc.id);
  if (!v) throw new Error(`Venue/mapa não encontrado: ${loc.id}`);
  v.objects = v.objects || [];
  return v.objects;
}

function cmdHelp() {
  console.log(`Laureta MCP (editor/dev-editor) — comandos:
  node mcp.js help
  node mcp.js context                      mostra iacontext.json
  node mcp.js prompt                       mostra prompt da IA (promtp.js)
  node mcp.js init                         cria meu-jogo.sub15 (base completa)
  node mcp.js status                       resumo do projeto
  node mcp.js list <colecao>               lista (cidades, venues, carros, itens, mulheres, homens, upgrades, radios)
  node mcp.js list objetos:city:<id>       lista objetos de uma cidade
  node mcp.js list objetos:venue:<id>      lista objetos de um venue
  node mcp.js get <path>                   lê valor (ex: cidades.0.nome)
  node mcp.js set <path> <jsonValue>       define valor
  node mcp.js add-item <colecao> <json>   adiciona item
  node mcp.js delete-item <colecao> <id>   remove item por id
  node mcp.js add-object <city:id|venue:id> <json>   adiciona objeto no mapa
  node mcp.js delete-object <city:id|venue:id> <objId>
  node mcp.js apply <comandos.json>        aplica lote de comandos
  node mcp.js exec <script.js>             executa script JS com "api"
  node mcp.js render                       instala .sub15 e gera build (webwinapp)

Exemplos:
  node mcp.js init
  node mcp.js add-item itens '{"id":"suco_uva","nome":"Suco de Uva","categoria":"bebida","preco":8,"efeitos":{"sede":20}}'
  node mcp.js add-object city:vila '{"type":"letreiro","x":0,"y":0,"z":8,"params":{"text":"OLA","color":"#ff2d95"}}'
  node mcp.js exec ./meus-comandos.js
  node mcp.js render`);
}

function cmdInit() {
  const p = projectPath();
  if (exists(p)) {
    console.log('Projeto já existe: ' + path.relative(ROOT, p));
    console.log('Dica: use "node mcp.js status" ou apague o arquivo para recriar.');
    return;
  }
  const base = loadBaseProject();
  const loaded = base._baseLoaded || 0;
  delete base._baseLoaded;
  saveProject(p, base, null);
  console.log('Projeto criado: ' + path.relative(ROOT, p));
  console.log('Overlays base carregados: ' + loaded);
  console.log('Edite com: node mcp.js add-item / set / exec ... e depois: node mcp.js render');
}

function cmdStatus() {
  const { p, data } = loadProject();
  const objs = (arr) => arr.reduce((n, x) => n + ((x.objects || []).length), 0);
  console.log('Projeto: ' + path.relative(ROOT, p));
  console.log(`cidades: ${data.cidades.length} (objetos: ${objs(data.cidades)})`);
  console.log(`venues:  ${data.venues.length} (objetos: ${objs(data.venues)})`);
  console.log(`carros:  ${data.carros.length}`);
  console.log(`itens:   ${data.itens.length}`);
  console.log(`mulheres:${data.mulheres.length}  homens:${data.homens.length}`);
  console.log(`upgrades:${data.upgrades.length}`);
  console.log(`radios:  ${(data.audio.radios||[]).length}`);
  console.log(`trabalhos:${Object.keys(data.jogo.economia.trabalhos||{}).length}`);
}

function cmdList(name) {
  const { data } = loadProject();
  if (!name) throw new Error('Informe a coleção. Ex: node mcp.js list cidades');
  if (name.startsWith('objetos:')) {
    const loc = name.slice('objetos:'.length);
    const list = getLocationList(data, loc);
    console.log(JSON.stringify(list.map((o, i) => ({ i, id: o.id, type: o.type, x: o.x, y: o.y, z: o.z })), null, 2));
    return;
  }
  const col = collectionOf(data, name);
  if (!col) {
    // tenta caminho direto
    const v = getByPath(data, name);
    console.log(JSON.stringify(v, null, 2));
    return;
  }
  if (Array.isArray(col)) {
    console.log(JSON.stringify(col.map((it, i) => ({ i, id: it.id || it.nome || it._key, nome: it.nome || it.rotulo || it.genero || it.label || undefined })), null, 2));
  } else {
    console.log(JSON.stringify(col, null, 2));
  }
}

function cmdGet(pth) {
  const { data } = loadProject();
  const v = getByPath(data, pth);
  console.log(JSON.stringify(v, null, 2));
}

function cmdSet(pth, raw) {
  if (!pth) throw new Error('Uso: node mcp.js set <path> <jsonValue>');
  const { p, data, json } = loadProject();
  const value = parseValue(raw);
  setByPath(data, pth, value);
  saveProject(p, data, json);
  console.log('OK set ' + pth);
}

function cmdAddItem(colName, raw) {
  const { p, data, json } = loadProject();
  const item = parseValue(raw);
  if (!isObj(item)) throw new Error('Item deve ser um objeto JSON.');
  const col = collectionOf(data, colName);
  if (!col || !Array.isArray(col)) throw new Error('Coleção inválida: ' + colName);
  if (!item.id) item.id = uid(colName.slice(0, 3));
  if (findById(col, item.id) >= 0) throw new Error('Já existe id: ' + item.id);
  col.push(item);
  // se for venue, vincula na cidade se houver
  if (colName === 'venues' && item.cidade) {
    const city = data.cidades.find((c) => c.id === item.cidade);
    if (city) { city.venues = city.venues || []; if (!city.venues.includes(item.id)) city.venues.push(item.id); }
  }
  saveProject(p, data, json);
  console.log('OK add-item ' + colName + ' id=' + item.id);
}

function cmdDeleteItem(colName, id) {
  const { p, data, json } = loadProject();
  const col = collectionOf(data, colName);
  if (!col || !Array.isArray(col)) throw new Error('Coleção inválida: ' + colName);
  const i = findById(col, id);
  if (i < 0) throw new Error('Não encontrado: ' + id);
  col.splice(i, 1);
  if (colName === 'venues') {
    for (const c of data.cidades) { if (Array.isArray(c.venues)) c.venues = c.venues.filter((x) => x !== id); }
  }
  saveProject(p, data, json);
  console.log('OK delete-item ' + colName + ' id=' + id);
}

function cmdAddObject(locStr, raw) {
  const { p, data, json } = loadProject();
  const obj = parseValue(raw);
  if (!isObj(obj)) throw new Error('Objeto deve ser um JSON.');
  if (!obj.type) throw new Error('Objeto precisa de "type" (ex: caixaSom, letreiro, bloco).');
  obj.id = obj.id || uid('obj');
  obj.x = Number(obj.x) || 0; obj.y = Number(obj.y) || 0; obj.z = Number(obj.z) || 0;
  obj.rot = Number(obj.rot) || 0; obj.scale = Number(obj.scale) || 1;
  obj.params = obj.params || {};
  const list = getLocationList(data, locStr);
  list.push(obj);
  saveProject(p, data, json);
  console.log('OK add-object ' + locStr + ' id=' + obj.id + ' type=' + obj.type);
}

function cmdDeleteObject(locStr, id) {
  const { p, data, json } = loadProject();
  const list = getLocationList(data, locStr);
  const i = list.findIndex((o) => o && o.id === id);
  if (i < 0) throw new Error('Objeto não encontrado: ' + id);
  list.splice(i, 1);
  saveProject(p, data, json);
  console.log('OK delete-object ' + locStr + ' id=' + id);
}

function applyCommand(data, cmd) {
  const op = cmd.op || cmd.cmd || cmd.command;
  switch (op) {
    case 'set': setByPath(data, cmd.path, cmd.value); return 'set ' + cmd.path;
    case 'add-item': case 'add': {
      const col = collectionOf(data, cmd.collection);
      if (!col || !Array.isArray(col)) throw new Error('Coleção inválida: ' + cmd.collection);
      const item = clone(cmd.item || cmd.value);
      if (!item.id) item.id = uid(String(cmd.collection).slice(0, 3));
      if (findById(col, item.id) < 0) col.push(item);
      if (cmd.collection === 'venues' && item.cidade) {
        const city = data.cidades.find((c) => c.id === item.cidade);
        if (city) { city.venues = city.venues || []; if (!city.venues.includes(item.id)) city.venues.push(item.id); }
      }
      return 'add-item ' + cmd.collection + ' ' + item.id;
    }
    case 'delete-item': case 'delete': {
      const col = collectionOf(data, cmd.collection);
      if (!col || !Array.isArray(col)) throw new Error('Coleção inválida: ' + cmd.collection);
      const i = findById(col, cmd.id);
      if (i >= 0) col.splice(i, 1);
      return 'delete-item ' + cmd.collection + ' ' + cmd.id;
    }
    case 'add-object': {
      const list = getLocationList(data, cmd.location);
      const obj = clone(cmd.object || cmd.item || cmd.value);
      if (!obj.type) throw new Error('add-object precisa de type');
      obj.id = obj.id || uid('obj');
      obj.x = Number(obj.x) || 0; obj.y = Number(obj.y) || 0; obj.z = Number(obj.z) || 0;
      obj.rot = Number(obj.rot) || 0; obj.scale = Number(obj.scale) || 1; obj.params = obj.params || {};
      list.push(obj);
      return 'add-object ' + cmd.location + ' ' + obj.id;
    }
    case 'delete-object': {
      const list = getLocationList(data, cmd.location);
      const i = list.findIndex((o) => o && o.id === cmd.id);
      if (i >= 0) list.splice(i, 1);
      return 'delete-object ' + cmd.location + ' ' + cmd.id;
    }
    case 'merge': {
      const merged = deepMerge(data, cmd.value || cmd.data || {});
      Object.keys(data).forEach((k) => delete data[k]);
      Object.assign(data, merged);
      normalize(data);
      return 'merge';
    }
    default:
      throw new Error('Comando desconhecido: ' + op);
  }
}

function cmdApply(file) {
  if (!file) throw new Error('Uso: node mcp.js apply <comandos.json>');
  const full = path.resolve(ROOT, file);
  const payload = readJson(full);
  const cmds = Array.isArray(payload) ? payload : (payload.commands || payload.comandos || []);
  if (!Array.isArray(cmds)) throw new Error('Arquivo deve ser um array de comandos ou {commands:[...]}');
  const { p, data, json } = exists(projectPath()) ? loadProject() : (() => { cmdInit(); return loadProject(); })();
  const results = [];
  for (const c of cmds) results.push(applyCommand(data, c));
  saveProject(p, data, json);
  console.log('OK apply: ' + results.length + ' comando(s)');
  results.forEach((r) => console.log(' - ' + r));
}

function cmdExec(file) {
  if (!file) throw new Error('Uso: node mcp.js exec <script.js>');
  const full = path.resolve(ROOT, file);
  if (!exists(full)) throw new Error('Script não encontrado: ' + full);
  const project = exists(projectPath()) ? loadProject() : (() => { cmdInit(); return loadProject(); })();
  const { p, data, json } = project;
  const api = {
    root: ROOT,
    project: data,
    data,
    file: p,
    save() { saveProject(p, data, json); return p; },
    get(pth) { return getByPath(data, pth); },
    set(pth, value) { setByPath(data, pth, value); return value; },
    list(name) { const c = collectionOf(data, name); return c || getByPath(data, name); },
    addItem(collection, item) { applyCommand(data, { op: 'add-item', collection, item }); return item; },
    deleteItem(collection, id) { applyCommand(data, { op: 'delete-item', collection, id }); return true; },
    addObject(location, object) { applyCommand(data, { op: 'add-object', location, object }); return object; },
    deleteObject(location, id) { applyCommand(data, { op: 'delete-object', location, id }); return true; },
    uid,
    clone,
    log: (...a) => console.log('[ia]', ...a)
  };
  const code = fs.readFileSync(full, 'utf8');
  const sandbox = {
    api, project: data, data, ROOT,
    console, require, module, __filename: full, __dirname: path.dirname(full),
    process, Buffer, setTimeout, setInterval, clearTimeout, clearInterval
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: full, timeout: 120000 });
  // salva automaticamente se o script alterou
  api.save();
  console.log('OK exec: ' + path.relative(ROOT, full));
}

function cmdRender() {
  // garante que o projeto existe
  if (!exists(projectPath())) cmdInit();
  const dev = path.join(ROOT, 'tools', 'build-dev.js');
  if (!exists(dev)) {
    // fallback: só instala o sub15 manualmente
    const { p, data, json } = loadProject();
    const target = path.join(ROOT, 'src', 'config', 'meu-jogo.sub15');
    const overlay = (json && json.formato === 'laureta-dev-projeto') ? { formato: 'laureta-sub15', ...data } : data;
    writeJson(target, overlay);
    const indexPath = path.join(ROOT, 'src', 'config', 'index.sub15');
    let index = { formato: 'laureta-sub15', versao: 2, ordem: [] };
    try { index = readJson(indexPath); } catch (e) {}
    index.ordem = (index.ordem || []).filter((u) => u !== 'src/config/meu-jogo.sub15');
    index.ordem.push('src/config/meu-jogo.sub15');
    writeJson(indexPath, index);
    console.log('Instalado em src/config/meu-jogo.sub15. (build-dev.js ausente; rode o build manualmente.)');
    return;
  }
  console.log('Renderizando (build-dev)...');
  execFileSync(process.execPath, [dev], { cwd: ROOT, stdio: 'inherit' });
}

function cmdContext() {
  const p = path.join(ROOT, 'iacontext.json');
  if (exists(p)) { console.log(fs.readFileSync(p, 'utf8')); return; }
  console.log(JSON.stringify({ erro: 'iacontext.json não encontrado', root: ROOT }, null, 2));
}

function cmdPrompt() {
  const p = path.join(ROOT, 'promtp.js');
  if (exists(p)) { execFileSync(process.execPath, [p], { cwd: ROOT, stdio: 'inherit' }); return; }
  console.log('promtp.js não encontrado. Rode: node mcp.js context');
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    switch (cmd) {
      case 'help': case '--help': case '-h': case undefined: cmdHelp(); break;
      case 'context': cmdContext(); break;
      case 'prompt': cmdPrompt(); break;
      case 'init': cmdInit(); break;
      case 'status': cmdStatus(); break;
      case 'list': case 'ls': cmdList(rest[0]); break;
      case 'get': cmdGet(rest[0]); break;
      case 'set': cmdSet(rest[0], rest[1]); break;
      case 'add-item': case 'add': cmdAddItem(rest[0], rest[1]); break;
      case 'delete-item': case 'delete': case 'remove': case 'rm': cmdDeleteItem(rest[0], rest[1]); break;
      case 'add-object': cmdAddObject(rest[0], rest[1]); break;
      case 'delete-object': cmdDeleteObject(rest[0], rest[1]); break;
      case 'apply': cmdApply(rest[0]); break;
      case 'exec': case 'run': cmdExec(rest[0]); break;
      case 'render': case 'build': case 'dev': cmdRender(); break;
      default:
        console.error('Comando desconhecido: ' + cmd);
        cmdHelp();
        process.exit(2);
    }
  } catch (e) {
    console.error('ERRO: ' + (e && e.message ? e.message : e));
    process.exit(1);
  }
}

main();
