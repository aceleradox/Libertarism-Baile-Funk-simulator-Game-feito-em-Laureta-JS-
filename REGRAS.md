# Regras do projeto — Libertarism Baile Funk Simulator

Este projeto é **ficção** e existe para celebrar a cultura do baile funk e do frevo
de forma **respeitosa**. As regras abaixo são **obrigatórias** e valem para o jogo,
o editor (`editor/`), os mapas/conteúdos criados, os `.sub15`, o áudio, a
documentação e **todos os Pull Requests**.

> Resumo: **nada de crime real, drogas, torcida organizada ou referência a pessoas
> presas. Música é opcional e nunca entra no repositório.**

---

## 1. Conteúdo proibido (não será aceito em nenhuma hipótese)

### 1.1 Referências a pessoas presas / casos reais
- É **proibido** criar bailes, mapas, objetos, NPCs, letreiros, legendas ou textos
  com o nome **"The choice"** ou que façam referência ao **Enaldinho** ou a
  **quaisquer pessoas envolvidas em polemicas, presas, condenadas, investigadas ou envolvidas em crimes
  reais**.
- Também é proibido homenagear, imitar ou citar figuras do crime, mesmo de forma
  indireta, irônica ou "de zoeira".

### 1.2 Crime organizado e facções
- É **proibido** colocar **facções** (qualquer facção, real ou fictícia que
  remeta a uma real) e **qualquer referência a crime organizado**, milícias,
  tráfico, hierarquia do crime, siglas, símbolos ou linguagem associada.

### 1.3 Torcidas organizadas
- É **proibido** colocar **torcida organizada** dentro do jogo (nomes, cânticos,
  bandeiras, símbolos, cores ou referências a torcidas reais).

### 1.4 Drogas e medicamentos
- É **proibido** mencionar **entorpecentes, drogas ilícitas** ou **remédios em
  contexto de festa** (nas músicas, nos itens, nos diálogos, nos nomes de lugares,
  letreiros ou qualquer texto do jogo/editor).
- O jogo trata somente de bebidas **fictícias** de bar/adega (gin, whisky, vodka,
  energéticos, sucos, coquetéis) e comida — nada além disso.

### 1.5 Outros
- Nada de apologia à violência, armas, abuso, conteúdo sexual explícito,
  discurso de ódio, preconceito ou conteúdo ilegal.

---

## 2. Música é **opcional** (e fica fora do repositório)

- O jogo **funciona 100% sem nenhum MP3**: o som padrão é gerado em tempo real
  (WebAudio procedural).
- Se você quiser usar **MP3**, faça assim:
  1. Coloque as faixas em um **arquivo/pasta separado** (`audio/` ou `audios/`),
     **localmente**, ou **hospede em outro link** (Drive, Dropbox, rádio etc.).
  2. **Não suba os MP3 junto no GitHub.** O `.gitignore` já bloqueia
     `audio/*.mp3`, `audios/*.mp3` e similares.
  3. Você é **responsável pelos direitos autorais** do que usar. **Não** inclua
     música protegida no projeto.
- Para empacotar músicas fixas localmente, use `audio/manifest.json` /
  `audios/manifest.json` (campo `tracks`). Esses arquivos e os MP3 **não** vão para
  o repositório.
- Rádios online podem ser adicionadas por URL/token/código; ainda assim, sem
  conteúdo proibido pelas regras acima.

---

## 3. Pull Requests

- **Pull Requests que violarem qualquer regra desta página NÃO serão aceitos**
  (serão fechados sem merge).
- O mantenedor pode remover, sem aviso, qualquer conteúdo que viole estas regras,
  inclusive mapas, `.sub15`, áudio ou assets.
- Ao abrir um PR, você confirma que leu e respeita estas regras e o
  [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 4. Editor de mapas (`dist/dev-editor`)

O editor permite criar conteúdo **sem programar** — e as mesmas regras valem para
o que você criar:

- Sem nomes de baile/mapa referenciando pessoas presas (ex.: **"The choice"**,
  **Enaldinho**), facções, crime organizado, torcidas organizadas, drogas ou
  remédios.
- Antes de publicar/distribuir seus `.sub15`, revise nomes, letreiros, NPCs e
  itens.
- Conteúdo criado no editor que viole as regras **não pode** ser publicado neste
  projeto.

---

## 5. Se você vir algo errado

- Abra uma *issue* (modelo **Bug report** / **Feature request**) ou avise o
  mantenedor. Conteúdo que viole estas regras será removido.

---

Ao contribuir, jogar ou criar mapas, você concorda em **respeitar estes
princípios**. O objetivo é um jogo **fictício, leve e respeitoso** para curtir a
cultura do baile e do frevo. 🎶
