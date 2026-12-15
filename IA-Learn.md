# IA-Learn — como a IA edita o jogo (Laureta Dev Engine)

Este arquivo ensina uma IA (ou agente) a **criar/editar/deletar/reconstruir** o
conteúdo do *Libertarism Baile Funk Simulator* sem programar o jogo — usando o
**editor (dev-editor)** e os comandos do `mcp.js`.

> Leia também: `REGRAS.md` (obrigatório), `iacontext.json` (contexto de máquina) e
> `promtp.js` (gera o prompt pronto).

---

## 1) Regra de ouro (leia antes de tudo)

Respeite `REGRAS.md`. Conteúdo que viole as regras **não será aceito**:

- 🚫 Proibido bailes/mapas com nome **"The choice"** ou referências a **Enaldinho**
  ou a **pessoas presas**.
- 🚫 Proibido **facções**, **crime organizado**, **torcida organizada**.
- 🚫 Proibido **entorpecentes, drogas ilícitas ou remédios** em contexto de festa.
- 🎵 **Música é opcional**: o jogo roda sem MP3. MP3 ficam em `audio/`/`audios/`
  (pasta separada) ou link externo — **nunca subir MP3 no repositório**.
- Conteúdo fictício e respeitoso. NTC é moeda fictícia.

---

## 2) O que você está editando

- O jogo é dirigido por dados (`gamelogic/data.js`) + overlays `.sub15` (JSON).
- O **editor visual** (`editor/`) edita o mesmo modelo de dados e tem preview 3D
  real (usa a mesma engine do jogo).
- O seu trabalho vira um arquivo **`meu-jogo.sub15`** (overlay). Ele é mesclado
  por cima do jogo base e deve carregar **por último** em `src/config/index.sub15`.

Arquivos-chave:
- `editor/` — editor visual (HTML+CSS+JS)
- `iacontext.json` — contexto/manifesto para IA
- `promtp.js` — gera o prompt para a IA (`node promtp.js`)
- `mcp.js` — ponte de comandos (shell/JS) para editar o projeto
- `meu-jogo.sub15` — o seu projeto (overlay que o jogo renderiza)
- `src/config/index.sub15` — ordem de carregamento (meu-jogo.sub15 por último)
- `REGRAS.md` — regras obrigatórias

---

## 3) Modo de trabalho (shell + JS)

Você controla o projeto por comandos de terminal (PowerShell/cmd) e por scripts JS.

### Comandos principais (`mcp.js`)

```bash
node mcp.js help                         # ajuda
node mcp.js context                      # mostra iacontext.json
node promtp.js                           # prompt pronto para IA
node mcp.js init                         # cria meu-jogo.sub15 (base completa)
node mcp.js status                       # resumo do projeto

node mcp.js list cidades                 # lista coleção
node mcp.js list objetos:city:vila      # lista objetos de um mapa
node mcp.js get cidades.0.nome           # lê um valor (path com ponto/índice)
node mcp.js set jogo.nome "\"Meu Jogo\"" # define um valor (JSON)

node mcp.js add-item itens "{\"id\":\"suco_uva\",\"nome\":\"Suco de Uva\",\"categoria\":\"bebida\",\"preco\":8,\"efeitos\":{\"sede\":20}}"
node mcp.js delete-item itens suco_uva

node mcp.js add-object city:vila "{\"type\":\"letreiro\",\"x\":0,\"y\":0,\"z\":8,\"params\":{\"text\":\"OLA\",\"color\":\"#ff2d95\",\"color2\":\"#00e5ff\",\"width\":6,\"height\":1.6}}"
node mcp.js delete-object city:vila obj_x

node mcp.js apply comandos.json          # aplica lote
node mcp.js exec meu-script.js           # executa script JS com API
node mcp.js render                       # instala e gera build (renderiza no webwinapp)
```

> No PowerShell, prefira passar JSON entre aspas simples ou use um arquivo `.json`/`.js`.

### Script JS (o jeito mais poderoso)

Crie um arquivo `.js` e rode `node mcp.js exec meu-script.js`. Dentro dele você tem `api`:

```js
// api.project / api.data  -> o projeto inteiro (edite livremente)
// api.save()              -> salva
// api.get(path) / api.set(path, value)
// api.list('cidades') / api.addItem('itens', {...}) / api.deleteItem('itens', 'id')
// api.addObject('city:vila', {...}) / api.deleteObject('city:vila', 'objId')
// api.uid('obj')          -> gera id

const vila = api.project.cidades.find(c => c.id === 'vila');
vila.nome = 'Vila Aurora (editada)';
vila.objects.push({
  id: api.uid('obj'),
  type: 'caixaSom',
  x: 6, y: 0, z: 6, rot: 0, scale: 1,
  params: { height: 5, color: '#ff2d95', scale: 1 }
});
api.save();
api.log('ok');
```

Depois: `node mcp.js render`.

### Lote JSON (`apply`)

`comandos.json`:
```json
[
  { "op": "set", "path": "jogo.nome", "value": "Meu Jogo" },
  { "op": "add-item", "collection": "itens", "item": { "id": "refri", "nome": "Refri", "categoria": "bebida", "preco": 6, "efeitos": { "sede": 18 } } },
  { "op": "add-object", "location": "city:vila", "object": { "type": "poste", "x": 2, "y": 0, "z": 2, "params": { "height": 4.2, "color": "#ffd166" } } },
  { "op": "delete-item", "collection": "itens", "id": "item_velho" }
]
```
Rode: `node mcp.js apply comandos.json`.

---

## 4) Modelo de dados (o que existe)

Coleções: `cidades`, `venues`, `carros`, `itens`, `mulheres`, `homens`, `upgrades`,
`graficos.presets` (objeto), `audio.radios`, `jogo.economia.trabalhos` (objeto).

### Objeto colocável no mapa (`objects[]` de cidade/venue)
```json
{
  "id": "obj_1",
  "type": "caixaSom",
  "x": 0, "y": 0, "z": 0,
  "rot": 0,
  "scale": 1,
  "params": { "height": 4, "color": "#ff2d95", "scale": 1 },
  "interaction": { "label": "Abrir loja", "action": "openShop", "radius": 3.5 }
}
```
- `interaction` é **opcional** (dá função pronta ao objeto, sem programar).
- `type` define o visual. `params` dependem do tipo.

**Tipos (`type`)**: `caixaSom`, `poste`, `arvore`, `palmeira`, `banco`, `mesa`,
`umbrella`, `discoBall`, `cone`, `letreiro`, `carro`, `npc`, `bloco`, `cilindro`,
`esfera`, `conePrim`.

**Ações (`interaction.action`)**: `openShop`, `openBar`, `barDrink`,
`quickAdegaDrink`, `sitAdega`, `sitChill`, `dance`, `dj`, `toast`, `crowdVibe`,
`party`, `homeMusic`, `sleep`, `shower`, `fridge`, `sleepPousada`, `jobAdega`,
`jobDistributor`, `jobDelivery`, `jobMontagem`, `buyHouse`, `openGarage`,
`enterVenue`, `enterHome`, `enterStore`, `enterAdega`.

### Campos mínimos úteis
- **cidade**: `{id,nome,offset:[x,0,z],layout,landmark,clima,soundCars,cores{...},spawn{x,z},carSpot{x,z},casa,loja,garagem,pousada,venues:[],objects:[]}`
- **venue**: `{id,nome,tipo:"funk|frevo",cidade,cor,cor2,entrada,estiloMin,abre,fecha,npcs,bpm,reputacao,social,proibidoVidro,requer:[],descricao,objects:[]}`
- **carro**: `{id,nome,tipo:"hatch|sedan|pickup|coupe|van|suv|sport",preco,cor,cor2,neon,som,speakers,estilo,velocidade}`
- **item**: `{id,nome,categoria:"bebida|comida|item|premium",subcategoria,preco,precoNtc,efeitos:{sede,fome,energia,social,alegria}}`
- **personagem**: `{id,nome,altura,pele,corCabelo,cabelo,roupa,roupaTipo,...}`

Veja `iacontext.json` para o resumo de schema completo.

---

## 5) Renderizar (fazer aparecer no jogo/webwinapp)

1. Edite com `mcp.js` (ou no editor visual).
2. `node mcp.js render` — instala o `meu-jogo.sub15` em `src/config/`, registra no
   `index.sub15` e gera o build.
3. Abra `dist/ps1/ABRIR-PS1.bat` (ou `webwinapp.exe`) / `ABRIR-JOGO.bat`.

No kit `dist/dev-editor`: `RENDERIZAR.bat` faz instalar+abrir; `GERAR-WEBWINAPP.bat`
gera o build `dist/ps1`.

> Merge: **arrays são substituídos**. Para "deletar" um item, remova do array e
> salve o projeto completo. `mcp.js` já faz isso nos comandos de delete.

---

## 6) Boas práticas para a IA

- **Sempre** rode `node mcp.js init` se não houver `meu-jogo.sub15`.
- Use `node mcp.js status` e `node mcp.js list ...` antes de editar.
- Prefira `exec` (script JS) para mudanças grandes/coerentes em uma passada.
- Mantenha **ids únicos** e estáveis. Não quebre referências (`venue.cidade`,
  `cidade.venues`, ids de itens em `requer`).
- Cores em `#hex`. Coordenadas numéricas. `rot` em radianos.
- Não invente campos fora do schema; siga os exemplos do editor/`iacontext.json`.
- Não crie conteúdo proibido (ver `REGRAS.md`). Se o pedido violar regras, recuse
  e ofereça alternativa fictícia e respeitosa.
- Não coloque MP3 no repo. Música = opcional / externa.
- Após editar, valide com `node mcp.js status` e, se possível, `node mcp.js render`.

---

## 7) Checklist rápido

- [ ] Li `REGRAS.md`
- [ ] `node mcp.js init` (se preciso)
- [ ] Editei (add/set/delete/add-object/exec)
- [ ] `node mcp.js status` ok
- [ ] `node mcp.js render` (ou RENDERIZAR.bat)
- [ ] Conferi no jogo/editor
