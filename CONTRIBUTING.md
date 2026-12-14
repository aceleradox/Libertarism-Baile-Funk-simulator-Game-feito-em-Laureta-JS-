# Como contribuir

Obrigado por querer ajudar no **Libertarism — Baile Funk Simulator**! 🎶
Este projeto é uma obra de ficção feita pela comunidade. Toda ajuda é bem-vinda.

## Antes de começar

- Leia o [README.md](README.md) para entender o projeto e como rodar.
- Todo conteúdo deve ser **respeitoso e ficcional**. Não há facções reais,
  apologia, nem conteúdo criminoso.
- **Não envie músicas, imagens ou marcas com direitos autorais.** O jogo usa
  som procedural (WebAudio); qualquer MP3 que você importar fica só no seu
  navegador e nunca é publicado no repositório (veja o `.gitignore`).

## Fluxo de trabalho

1. Faça um *fork* do repositório.
2. Crie um *branch* com nome claro:

   ```bash
   git checkout -b fix/wasd-diagonal
   # ou
   git checkout -b feat/novo-carro-de-som
   ```

3. Faça suas alterações e rode as verificações (abaixo).
4. Faça *commit* com mensagens curtas e no imperativo
   (ex.: `corrige direção do WASD`, `adiciona carro Aurora Turbo`).
5. Abra um *Pull Request* explicando **o que** mudou e **por quê**.

## Verificações obrigatórias

```bash
npm install            # so uma vez
npm run check          # sintaxe + imports/exports (rapido)
npm run build:itch     # gera o build estatico
npm run bughunt:static # jogo automatico no build estatico (Chrome/Edge)
```

Se você mexeu nos launchers (PS1/EXE), rode também:

```bash
npm run build:ps1
npm run build:exe      # precisa de Edge/Chrome + .NET Framework (Windows)
```

O CI do GitHub roda `npm run check` e os builds em todo PR. PRs com erros de
sintaxe, imports quebrados ou que gerem erro de JS no `bughunt` não são aceitos.

## Estilo de código

- JavaScript **ES Modules**, 2 espaços de indentição, ponto e vírgula.
- Siga o estilo dos arquivos ao redor (nomes de variáveis podem ficar em
  português, como `cidades`, `jogador`).
- Textos da interface em **português**, sem depender de arquivos externos.
- Mantenha o desempenho em mente: o jogo mira em PCs dual-core / 2 GB de RAM.

## Onde mexer

| Área | Arquivo(s) |
| --- | --- |
| Dados base (cidades, pistas, NPCs, carros, itens) | `gamelogic/data.js` |
| Cidades, casa, carros no mundo | `gamelogic/world.js` |
| Entrada, 1a/3a pessoa, direção | `gamelogic/player.js` |
| NPCs, conversas, dança | `gamelogic/npc.js` |
| HUD, menus, celular, loja, mixer | `gamelogic/ui.js` |
| Áudio procedural, MP3, rádio | `gamelogic/audio.js` |
| Tempo, NTC, economia, trabalhos, saves | `gamelogic/game.js` |
| Prefabs (personagens, carros, objetos) | `gamelogic/engine/prefab.js` |
| Builds e launchers | `tools/` |

Depois de editar `gamelogic/data.js`, regenere os `.sub15`:

```bash
node tools/build-sub15.js
```

## Dúvidas

Abra uma *issue* usando o modelo de **Bug report** ou **Feature request**.
Bom baile! 🕺
