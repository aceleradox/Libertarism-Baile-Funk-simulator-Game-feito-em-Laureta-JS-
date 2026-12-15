#!/usr/bin/env node
/* ============================================================
   promtp.js — gera o prompt/contexto para uma IA editar o jogo
   usando o editor (dev-editor) + mcp.js por comandos shell/JS.

   Uso:
     node promtp.js              -> imprime o prompt pronto
     node promtp.js --json       -> imprime o contexto em JSON
     node promtp.js --short      -> versão curta
   ============================================================ */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const short = args.includes('--short');

function read(p) {
  try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (e) { return ''; }
}
function readJson(p) {
  try { return JSON.parse(read(p)); } catch (e) { return null; }
}

const ctx = readJson('iacontext.json') || {};
const regras = read('REGRAS.md').trim();

const prompt = `
Você é a IA de edição do projeto "Libertarism Baile Funk Simulator" (engine Laureta JS).
Seu trabalho: criar/editar/deletar/reconstruir conteúdo do jogo SEM programar o jogo,
usando o EDITOR (dev-editor) e os comandos do mcp.js.

REGRAS OBRIGATÓRIAS (violar = PR/conteúdo rejeitado):
- Proibido bailes/mapas com nome "The choice" ou referências a Enaldinho ou a pessoas presas.
- Proibido facções, crime organizado, torcida organizada.
- Proibido entorpecentes, drogas ilícitas ou remédios em contexto de festa.
- Música é OPCIONAL: o jogo roda sem MP3. MP3 ficam em pasta separada (audio/audios) ou link externo; NÃO subir MP3 no repositório.
- Conteúdo fictício e respeitoso. NTC é moeda fictícia.

COMO COMANDAR (shell + JS):
- Ver ajuda:            node mcp.js help
- Ver contexto JSON:    node mcp.js context
- Iniciar projeto:      node mcp.js init
- Listar:               node mcp.js list cidades
- Ler valor:            node mcp.js get cidades.0.nome
- Definir valor:        node mcp.js set jogo.nome '"Meu Jogo"'
- Adicionar item:       node mcp.js add-item itens '{"id":"suco_uva","nome":"Suco de Uva","categoria":"bebida","preco":8,"efeitos":{"sede":20}}'
- Deletar item:         node mcp.js delete-item itens suco_uva
- Add objeto no mapa:   node mcp.js add-object city:vila '{"type":"letreiro","x":0,"y":0,"z":8,"params":{"text":"OLA","color":"#ff2d95"}}'
- Remover objeto:       node mcp.js delete-object city:vila <objId>
- Executar script JS:   node mcp.js exec ./meu-script.js
- Aplicar lote JSON:    node mcp.js apply ./comandos.json
- Renderizar no jogo:   node mcp.js render
- Abrir editor visual:  node tools/open-editor.js 8950

SCRIPT JS (node mcp.js exec ./meu-script.js):
O script roda com Node e recebe um contexto global "api":
  // api.project  -> objeto do projeto (edite livremente)
  // api.save()   -> salva o projeto
  // api.data     -> alias de api.project
  // api.addItem(collection, item)
  // api.deleteItem(collection, id)
  // api.addObject(location, object)  // location: "city:<id>" ou "venue:<id>"
  // api.list(collection)
  // api.set(path, value)
  // api.get(path)
Exemplo de script:
  const vila = api.project.cidades.find(c => c.id === 'vila');
  vila.objects.push({ id:'obj_1', type:'caixaSom', x:4, y:0, z:4, rot:0, scale:1, params:{height:4,color:'#ff2d95',scale:1} });
  api.save();

FORMATO DO PROJETO:
- Arquivo: meu-jogo.sub15 (ou projeto.json) na raiz. Overlay mesclado sobre o jogo base.
- Arrays são SUBSTITUÍDOS no merge (para deletar, remova do array e salve).
- Depois de editar: "node mcp.js render" instala em src/config/ e gera o build.
- O jogo/editor carrega src/config/index.sub15; meu-jogo.sub15 deve ficar por ÚLTIMO.

O QUE PODE EDITAR (coleções): cidades, venues, carros, itens, mulheres, homens, upgrades,
graficos.presets, audio.radios, e objetos dentro de cidades/venues (campo objects[]).

OBJETO (colocável no mapa):
  { "id":"obj_x", "type":"TIPO", "x":0,"y":0,"z":0,"rot":0,"scale":1,
    "params": { ... }, "interaction": { "label":"Texto", "action":"acao", "radius":3.4 } }

TIPOS DE OBJETO: caixaSom, poste, arvore, palmeira, banco, mesa, umbrella, discoBall, cone,
letreiro, carro, npc, bloco, cilindro, esfera, conePrim.
AÇÕES (interaction.action): openShop, openBar, barDrink, quickAdegaDrink, sitAdega, sitChill,
dance, dj, toast, crowdVibe, party, homeMusic, sleep, shower, fridge, sleepPousada,
jobAdega, jobDistributor, jobDelivery, jobMontagem, buyHouse, openGarage, enterVenue,
enterHome, enterStore, enterAdega.

FLUXO RECOMENDADO:
1) node mcp.js init                  (cria meu-jogo.sub15 se não existir)
2) edite com comandos / exec script
3) node mcp.js render                (renderiza no jogo/webwinapp)
4) (opcional) node tools/open-editor.js 8950  para conferir no editor visual

Seja preciso: ids únicos, cores em #hex, coords numéricas. Não invente campos fora do schema.
`.trim();

if (asJson) {
  console.log(JSON.stringify({ contexto: ctx, regrasResumo: ctx.restricoesConteudo || [], prompt }, null, 2));
} else if (short) {
  console.log(prompt.split('\n').slice(0, 42).join('\n') + '\n...(use node promtp.js para ver completo)');
} else {
  console.log(prompt);
  if (regras) {
    console.log('\n--- REGRAS.md (resumo carregado) ---');
    console.log('Arquivo: REGRAS.md (leia completo antes de publicar conteúdo).');
  }
}
