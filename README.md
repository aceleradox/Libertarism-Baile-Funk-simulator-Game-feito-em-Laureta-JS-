# 🎶 Libertarism — Baile Funk Simulator

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
[![Node.js ≥ 18](https://img.shields.io/badge/node-%E2%89%A5%2018-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Three.js](https://img.shields.io/badge/three.js-WebGL-000000?logo=three.js&logoColor=white)](https://threejs.org)
[![Build estático](https://img.shields.io/badge/itch.io-static%20build-fa5c5c)](https://itch.io)
[![Testes](https://img.shields.io/badge/ca%C3%A7a--bugs-0%20bugs-brightgreen)](#testes-e-verificação)

Simulador 3D em primeira pessoa de **baile funk e frevo**, feito em JavaScript com
Three.js sobre a engine **Laureta JS**. Você começa na Vila Aurora com o carro de som
**Foguetinho**, monta a resenha, ganha dinheiro e NTC, compra carros e bebidas, conversa
com o pessoal, dança, trabalha e viaja entre quatro cidades e seis pistas.

Tudo é **ficção**: não há facções reais, conteúdo criminoso nem apologia. O jogo é
respeitoso e feito para curtir a cultura do baile e do frevo.

> 🚀 **Início rápido:** [`npm start`](#como-jogar-no-windows-jeito-mais-fácil) ·
> [build itch.io](#build-estático-para-itchio-sem-backend) ·
> [modo PS1 + `.exe`](#build-ps1-retro--launcher-exe-webwinapp)
> — 🤝 [Contribuir](CONTRIBUTING.md) · 📜 Licença [MIT](LICENSE)

---

## Como jogar no Windows (jeito mais fácil)

1. Instale o [Node.js LTS](https://nodejs.org) (uma vez só).
2. Dê **duplo clique em `start.bat`**.
3. Uma janela de servidor abre e o jogo aparece em uma janela de aplicativo
   (Chrome/Edge em modo `--app`), em `http://127.0.0.1:3000`.
4. **Feche a janela do servidor para encerrar o jogo.** O servidor é finalizado junto.

Na primeira execução o launcher instala as dependências sozinho. Se preferir o
terminal:

```powershell
npm install
npm start
```

Depois abra `http://127.0.0.1:3000` no navegador.

> Dica: use fones. A música padrão é gerada em tempo real (WebAudio), então o jogo
> funciona sem nenhum MP3.

### Porta ocupada

O servidor usa a porta `3000` por padrão. Para trocar:

```powershell
$env:PORT = "3333"; npm start
```

---

## Controles

| Tecla | Ação |
| --- | --- |
| `W A S D` / setas | Andar |
| `Shift` | Correr |
| `Mouse` | Olhar (clique para travar o ponteiro) |
| `E` / `X` | Interagir / entrar e sair do carro |
| `G` | Ligar/desligar a música do carro (ou iniciar resenha em casa) |
| `F` | Buzina |
| `V` / `C` | Alternar 1ª e 3ª pessoa |
| `Tab` | Celular (mensagens, contatos, chamadas) |
| `I` | Inventário |
| `J` | Trabalhos |
| `M` | Mapa / viagens |
| `O` | Central de Áudio |
| `Esc` | Pausa e opções |
| `F3` | Painel de desempenho |

No celular/tablet há controles na tela. O jogo também aceita arrastar o mouse
quando o ponteiro não está travado.

---

## O que tem no jogo

- **Quatro cidades:** Vila Aurora, Praia do Sol, Centro Neon e Serra Verde.
- **Seis pistas com regras próprias:** Baile da Laje, Frevo da Ladeira,
  Baile do Tubarão, Frevo da Orla, Baile Neon e Frevo da Serra.
- **Carros de som:** o Foguetinho inicial e mais sete carros compráveis
  (Trovão 2000, Mangueirão, Coração de Neon, Subgrave, Pancadão GT, Laje Rover e
  Aurora Turbo), cada um com som e estilo.
- **Casa própria:** cama, chuveiro, geladeira, quintal e **resenha em casa** com o
  seu carro ligado. Upgrades aumentam a capacidade da resenha.
- **Necessidades estilo Sims:** energia, sede, fome, higiene e social, com
  consequências leves (cansaço, desmaio protegido, etc.).
- **Bar e mercadinho:** gins clássicos e saborizados, whisky, vodka, energéticos,
  sucos, coquetéis prontos, gelo saborizado, comida e itens de estilo.
- **Mixer de drinks:** combine bebidas e gelo para criar drinks com efeitos.
- **NPCs com personalidade:** 21 mulheres e 8 homens, com conversa, papo com gírias
  (“nossa juro”, “juro amiga, juroo”, “vei juroo”, “santo duro, amiga”, “a-mo”),
  dança e convite para a revoada em casa. Modelos arredondados, sem caixas.
- **Celular:** mensagens, contatos, chamadas e a Ex **Nina** mandando “up up up”.
  Há também mensagens de amigos, do baile e do trabalho.
- **Trabalhos:** turno na distribuidora, entregas de bebidas e conteúdo de
  influencer (seguidores, fama e dinheiro).
- **Economia:** dinheiro normal + **NTC (Notoriety Coin)**, moeda fictícia do jogo.
- **Estilo e reputação:** roupas, acessórios, sombrinhas de frevo e itens
  exclusivos NTC.
- **Saves:** localStorage do navegador e, no modo com servidor, também a pasta
  `servers/`.
- **Gráficos adaptáveis:** presets `ultra`, `alto`, `medio`, `baixo`, `batata` e
  `minimo` (low-end: dual-core, 2 GB e vídeo antigo), com escala de renderização,
  sombras, partículas, distância de visão e limite de NPCs. A qualidade automática
  reduz detalhes se o FPS cair; em PCs fracos (pouca RAM, 2 núcleos, GPU antiga
  como Radeon HD 5450, Intel HD 530 ou renderização por software) o preset mínimo
  já é escolhido no primeiro uso. O usuário pode trocar tudo em
  `Opções → Gráficos`, inclusive para valores abaixo do preset.
- **Áudio robusto:** batidas procedurais de funk, frevo, casa e menu; importação de
  MP3; rádios por URL/token/código; descoberta automática no servidor.
- **Inspeção e QA:** `IA-agent-inspector.js`, `bug-hunt.js` e `lag-detector.js` sobem
  junto com o jogo e alimentam o painel de diagnóstico em `Esc → Diagnóstico`.
  O detector mede FPS real, travadas, tempo de render e latência dos cliques do menu.

---

## Áudio e MP3

O jogo **não inclui músicas com direitos autorais**. O som padrão é sintetizado em
JavaScript/WebAudio, então funciona offline e no itch.io.

### Escanear a pasta `audio/` e `audios/`

Funciona com servidor (`npm start`), com o **webwinapp/PS1** e localmente
(`npm run static`):

1. Coloque seus MP3 em `audio/` **ou** em `audios/` (na raiz do jogo).
   No build **PS1/webwinapp**, coloque em `dist/ps1/audio/` ou `dist/ps1/audios/`.
2. Abra a **Central de Áudio** (`O`) e clique em **🔍 Escanear áudios**
   (disponível nas abas **Biblioteca**, **Importar** e **Rádios**).
3. Os arquivos aparecem em **Servidor / pasta audio**.

O jogo lê a lista em `/api/audios`, servido pelo `server.js`, pelo
`tools/weblauncher.js` (webwinapp) e pelo `tools/static-server.js`.

> Os MP3 que você colocar dentro de `dist/ps1` são **preservados** quando você
> roda `npm run build:ps1` de novo.

Formatos aceitos: `mp3`, `ogg`, `wav`, `m4a`, `aac`, `flac`, `opus`, `webm`.

### Em qualquer modo

- **Importar MP3**: selecione vários arquivos de uma vez.
- **Importar pasta**: escolha uma pasta inteira.
- Os arquivos ficam salvos no navegador (metadados e arquivos pequenos em
  localStorage; arquivos grandes em IndexedDB) e continuam disponíveis depois de
  recarregar.
- **Rádio online**: cole uma URL direta, `nome | url`, JSON, código `lbf1.` /
  `lbfradio:` ou token/parâmetro. O player tenta reconectar e volta para a batida
  procedural se a rádio falhar.

Para empacotar músicas fixas no build estático, edite
`audio/manifest.json` ou `audios/manifest.json` (campo `tracks`) e coloque os
arquivos ao lado do manifesto.

---

## NTC (Notoriety Coin)

NTC é uma **moeda fictícia de jogo**, sem criptomoeda, sem dinheiro real e sem
qualquer valor fora do jogo. Você ganha NTC jogando (tempo real, tempo de jogo,
dançar, primeira visita, amizades, carro novo e bônus de sequência diária), com
**limite diário**. Dá para converter NTC em dinheiro do jogo:

- mínimo de **5 NTC** por conversão;
- **18 de dinheiro** por NTC;
- máximo de **200 NTC** por vez.

Os valores ficam em `gamelogic/data.js` e podem ser ajustados via `.sub15`.

---

## Modding com `.sub15`

Os arquivos `.sub15` são **JSON de configuração** carregados em tempo de execução
e mesclados por cima dos dados-base. Eles ficam em:

```
src/config/jogo.sub15
src/config/cidades.sub15
src/config/audio.sub15
src/config/index.sub15
src/modelos/personagens.sub15
src/modelos/carros.sub15
src/modelos/itens.sub15
src/designer/paletas.sub15
src/designer/interface.sub15
```

Para editar o jogo, o fluxo recomendado é:

1. Altere `gamelogic/data.js` (fonte da verdade) **ou** edite direto o `.sub15`.
2. Se mudou o `data.js`, regenere os `.sub15` com:

   ```powershell
   node tools/build-sub15.js
   ```

3. Recarregue o jogo. O console mostra quantos `.sub15` foram aplicados.

Texturas, animações e logos também são SVG editáveis em `src/texturas/`,
`src/animator/` e `src/designer/`. O módulo `gamelogic/engine/3D-SVG.js` converte
formas SVG em geometria 3D.

Estrutura no estilo de engine:

```
gamelogic/engine/
  mesh.js          fábrica de malhas e materiais
  prefab.js        personagens, carros e objetos prontos
  gameobject.js    objeto de jogo base
  collider.js      colisões
  texture.js       texturas SVG
  palette.js       paletas
  animator.js      clipes SVG
  3D-SVG.js        SVG -> 3D
```

---

## Editor de mapas — Laureta Dev Engine (sem programar)

Além do jogo, o projeto inclui um **editor visual** (`editor/`) para criar, editar e
excluir conteúdo **sem escrever código**: cidades, mapas (bailes/venues), carros,
itens, personagens, trabalhos, upgrades, presets gráficos, rádios e **objetos
colocados no mundo** (torres de som, postes, letreiros neon, carros, NPCs, blocos de
parede e mais).

O editor roda no navegador, com **preview 3D em tempo real** usando a mesma engine do
jogo (`gamelogic/world.js` + `gamelogic/engine/props.js`). Ou seja: o que você vê no
editor é o que o jogo renderiza.

### Abrir o editor

```powershell
npm run editor        # abre em janela de app na porta 8950 -> /editor/
# ou manualmente:
node tools/weblauncher.js . 8950   # e acesse http://127.0.0.1:8950/editor/
```

### Fluxo de trabalho

1. Edite/adicione/exclua o que quiser no editor (o preview se atualiza sozinho).
2. Clique em **📤 Exportar .sub15** → baixa `meu-jogo.sub15`.
3. Salve o arquivo na **raiz do projeto** e rode:

   ```powershell
   npm run dev
   ```

   Isso copia o `meu-jogo.sub15` para `src/config/`, registra-o **por último** em
   `src/config/index.sub15` (para sobrescrever o resto) e gera o build.
4. Abra `dist/ps1/ABRIR-PS1.bat` (ou `webwinapp.exe`) — **as suas criações
   renderizam no webwinapp**.

> Para testar rápido, rode `npm start` depois do passo 3: o jogo já carrega o
> `src/config/meu-jogo.sub15`.

Os objetos também podem receber **funções prontas do jogo** (abrir loja, dançar,
dormir, turno de trabalho, etc.) pelo campo *Função no jogo* do inspetor — sem
programar.

### Kit de desenvolvimento pronto (`dist/dev-editor`)

Para gerar um pacote autônomo (editor + engine + jogo + ferramentas) pronto para
outro dev:

```powershell
npm run build:editor   # gera dist/dev-editor/
```

O kit é um projeto completo, com `package.json` (scripts) e `tools/`. Para usar,
basta ter o Node.js instalado — é **zero-dependência** (não precisa de `npm install`):

- **`ABRIR-EDITOR.bat`** — abre o editor de mapas.
- **`ABRIR-JOGO.bat`** — abre o jogo (modo servidor).
- **`RENDERIZAR.bat`** — instala o `meu-jogo.sub15` exportado e abre o jogo já com
  as suas criações (rápido, sem build).
- **`GERAR-WEBWINAPP.bat`** — gera o build `dist/ps1` (webwinapp/PS1) com o `.sub15`.

Equivalente por terminal, dentro do kit:

```powershell
npm run editor        # abre o editor
npm run render        # instala o .sub15 e (com LBF_NO_PS1=1) abre no modo servidor
npm run jogo          # abre o jogo
npm run ps1           # gera o build webwinapp (dist/ps1)
```

O guia `LEIA-DEV.txt` explica o fluxo passo a passo.

---

## Build estático para itch.io (sem backend)

```powershell
npm run build:itch
```

Isso gera `dist/itch/` com `index.html` na raiz e `lbf-mode=static`. Nesse modo:

- saves, configurações e MP3 importados usam o navegador;
- `/api/*` não é chamado;
- não existe varredura automática de pastas: importe os MP3 pelo jogo ou use os
  manifestos.

Para gerar o `.zip` de envio (com `index.html` na raiz):

```powershell
npm run zip:itch
# ou manualmente:
Compress-Archive -Path "dist\itch\*" -DestinationPath "dist\libertarism-itch.zip" -Force
```

No itch.io, crie um projeto **HTML**, envie o `.zip` e marque
“This file will be played in the browser”. Tamanho sugerido: **1366 x 820**.

Teste local do build estático:

```powershell
npm run static
# abra http://127.0.0.1:3101
```

---

## Build PS1 (retro) + launcher `.exe` (webwinapp)

Além do build normal, o jogo tem um **modo PS1** (console antigo) com baixa
resolução, sem sombras, canvas pixelado, scanlines e vinheta — compatível com a
engine Laureta JS (`laureta.js` + `laureta.sub15`).

```powershell
npm run build:ps1   # gera dist/ps1 (visual PS1, 100% estático)
npm run ps1         # abre dist/ps1 em janela de app na porta 8931
```

O `dist/ps1` sai pronto para rodar com:

- **`ABRIR-PS1.bat`** — duplo clique (precisa do Node.js instalado);
- **`ABRIR-PS1.exe`** — launcher portátil com ícone próprio (gerado abaixo);
- **`npm run ps1`** — na raiz do projeto;
- ou qualquer host estático servindo a pasta (`index.html` na raiz).

Para gerar o `.EXE` com ícone a partir do SVG (`src/designer/icon.svg`):

```powershell
npm run build:exe
```

Isso rasteriza o SVG em PNGs (16–256 px) com o Edge/Chrome headless, monta
`webwinapp.ico` e compila `webwinapp.exe` com o `csc.exe` do .NET Framework.
Os arquivos `webwinapp.ico` e `ABRIR-PS1.exe` também são copiados para `dist/ps1`.

> Windows **não** aceita SVG como ícone de `.exe`; por isso o SVG é sempre
> convertido para `.ico` automaticamente. Sem .NET Framework o script ainda gera
> o `.ico` e avisa — nesse caso use `webwinapp.bat`.

O `webwinapp.bat` (raiz) e o `weblauncher.js` sobem o servidor e abrem a janela do
jogo. **Ao fechar a janela do jogo, o servidor é encerrado junto** (sem processo
fantasma). Se a porta padrão (`8931`) estiver ocupada, o launcher sobe
automaticamente na próxima porta livre. Para manter o servidor rodando mesmo
fechando a janela, use `LBF_KEEP_SERVER=1`.

---

## Testes e verificação

```powershell
npm run check        # sintaxe dos módulos + imports/exports
npm run build:itch   # gera o pacote estático
npm run zip:itch     # gera dist/libertarism-itch.zip
npm run qa           # teste de navegador (com o servidor em :3099)
npm run bughunt      # caça-bugs automático no modo servidor
npm run bughunt:static # o mesmo teste no build estático do itch.io
```

O `game-ia-bughunt.js` sobe o servidor e o Chrome/Edge sozinho, joga 19 suítes
(boot, cliques reais no menu, novo jogo, movimento WASD/diagonal, modais, loja,
mixer, garagem, trabalhos, celular, festa, sono, NTC, save/load, áudio, gráficos
low-end, checagens internas, lag detector e detecção de PC fraco), tira
screenshots e grava `tools/qa/bughunt-report.json`.

Os cliques do menu são disparados como eventos de ponteiro reais (`Input.dispatchMouseEvent`)
e validados com `elementFromPoint`, então botões cobertos por outra camada falham no
teste. O `lag-detector.js` expõe `window.__LAG_DETECTOR__` (e `__LBF__.lag()`),
com `reset()` e `report()` para medir fluidez no console ou pelo inspetor
(`invoke("lag_report")`).

O teste de navegador usa Chrome/Edge headless via CDP, inicia um novo jogo,
teleporta para um baile, abre todos os modais, testa economia, save/load,
áudio, diagnóstico e telemetria, e salva screenshots em `tools/qa/`.

Servidor para o QA:

```powershell
$env:PORT = "3099"; npm start
# em outro terminal:
npm run qa
```

---

## Estrutura do projeto

```
index.html                 shell do jogo (import map do Three.js)
server.js                  servidor Express: estático + /api/audios + /api/servers
start.bat / start.ps1      launcher Windows em janela de aplicativo
game-ia-bughunt.js         teste automatizado por CDP (19 suítes + relatório)
gamelogic/
  data.js                  dados-base (cidades, pistas, NPCs, itens, carros...)
  main.js                  bootstrap, render, luzes, qualidade
  game.js                  tempo, necessidades, economia, NTC, trabalhos, saves
  world.js                 cidades, pistas, casa, carros no mundo
  player.js                entrada, 1ª/3ª pessoa, direção
  npc.js                   NPCs, conversas, dança
  audio.js                 música procedural, MP3, rádio, descoberta
  ui.js                    HUD, menus, modais, celular, loja, mixer...
  servers.js               saves localStorage + backend
  assets.js                carregamento de .sub15, SVG, animações
  bug-hunt.js              checagens automáticas
  lag-detector.js          FPS real, travadas e latência dos cliques
  IA-agent-inspector.js    inspetor estilo MCP + telemetria
  ia-tokenpreserve.js      utilitário de economia de limites
  engine/                  engine estilo Unity (mesh, prefab, collider...)
  engine/props.js          catálogo de objetos colocáveis + buildProp (jogo e editor)
editor/                    Laureta Dev Engine: editor visual (HTML+CSS+JS)
  index.html               shell do editor (preview 3D + painéis)
  editor.js                preview, formulários, colocar/mover objetos, export .sub15
  editor.css               tema do editor
src/                       .sub15, texturas, animações, CSS, logos, vendor
audio/ e audios/           pastas de MP3 + manifestos
servers/                   saves do modo servidor
tools/                     build, QA, checkers, servidor estático
  weblauncher.js           servidor estático + janela de app (webwinapp)
  build-editor.js          gera o kit de dev em dist/dev-editor
  build-dev.js             instala o .sub15 exportado e regenera o build
  open-editor.js           abre o editor em janela de app
  build-ps1.js             build retro (PS1) em dist/ps1
  build-exe.js             SVG -> .ico + compila webwinapp.exe
dist/itch/                 build estático gerado (itch.io)
dist/ps1/                  build retrô PS1 + ABRIR-PS1.bat/.exe
dist/dev-editor/           kit de dev (editor + jogo) gerado por build:editor
webwinapp.bat              launcher portátil (sem .exe)
webwinapp.exe/.ico         launcher compilado + ícone (após build:exe)
```

---

## Solução de problemas

- **“Node.js não encontrado”**: instale o Node LTS e rode `start.bat` de novo.
- **Porta em uso**: defina outra porta com `$env:PORT = "3333"; npm start`.
- **Sem áudio**: clique uma vez na tela (navegadores exigem gesto para liberar o
  WebAudio). Verifique também o volume no jogo e no sistema.
- **MP3 não aparece no itch.io**: importe pelo jogo ou preencha o `manifest.json`.
- **Jogo pesado**: em `Esc → Gráficos`, escolha `batata` ou `minimo`. O preset
  `minimo` foi feito para dual-core, 2 GB de RAM e placas de 128 MB ou inferiores:
  renderização em 0.45×, sem sombras, 3 NPCs e limite de 30 FPS. Você também pode
  ajustar cada item manualmente (escala 0.4×, pixel ratio 0.5, distância 40, 2 NPCs
  e 15 FPS). Em PCs com 4+ núcleos mas GPU antiga (ex.: Radeon HD 5450), o jogo
  também detecta e começa no `minimo`; se quiser forçar o vídeo integrado em vez
  da placa antiga, use `Configurações de Gráficos` do Windows para o navegador.
- **Tela preta ou “contexto 3D perdido”**: confirme que a aceleração de hardware
  está ligada no navegador (`chrome://gpu` / `edge://gpu`) e atualize o driver de
  vídeo. O jogo usa WebGL: em placas muito antigas, tente Edge/Chrome atualizados
  ou outro computador. Se o WebGL cair para software (SwiftShader), o preset
  `minimo` entra sozinho, mas o FPS fica baixo.
- **Save não aparece**: os saves do modo servidor ficam em `servers/`; no modo
  estático eles ficam no localStorage do navegador usado.

---

Conteúdo ficcional e respeitoso. Divirta-se na resenha. 🎶

---

## Como contribuir

Pull requests são muito bem-vindos! Veja o guia completo em
[CONTRIBUTING.md](CONTRIBUTING.md) e as **regras obrigatórias** em
[REGRAS.md](REGRAS.md) (conteúdo proibido — sem crime real, facções, torcidas
organizadas, drogas ou referências a pessoas presas; música é opcional e fica
fora do repositório). Em resumo:

1. Faça um *fork* e crie um *branch* (`fix/...`, `feat/...`).
2. Rode `npm run check` e, quando aplicável, `npm run build:itch` e
   `npm run bughunt:static`.
3. **Não inclua músicas/imagens de terceiros com direitos autorais** nem conteúdo
   que viole o [REGRAS.md](REGRAS.md).
4. Abra o Pull Request descrevendo o que mudou e por quê.

O CI (GitHub Actions) roda `npm run check`, os builds web/PS1 e, no Windows, o
launcher `.exe` a cada push/PR. Veja [`.github/workflows/`](.github/workflows/).

---

## Licença

Distribuído sob a licença **MIT** — veja [LICENSE](LICENSE). O código e as artes
são de autoria própria e ficcionais; o projeto não inclui conteúdo de terceiros
com direitos autorais.

---

## Créditos

Feito com [Three.js](https://threejs.org/) sobre a engine **Laureta JS**, usando
SVG, WebAudio e JavaScript puro. Documentação do itch.io em
[`gameinfo.md`](gameinfo.md) e [`devlog.md`](devlog.md).
