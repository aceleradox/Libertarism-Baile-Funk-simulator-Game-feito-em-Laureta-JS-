# Changelog

Todas as mudanças relevantes deste projeto são documentadas aqui.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/)
e o projeto usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.0.0] — 2026-12-14

### Adicionado
- Quatro cidades visualmente distintas (Vila Aurora, Praia do Sol, Centro Neon,
  Serra Verde), cada uma com layout, ponto turístico, clima e carros de som
  próprios.
- Seis pistas de baile funk/frevo, cada uma com regras e cenário diferentes.
- Carros de som reformulados: formatos por tipo (hatch, sedan, picape, cupê,
  van, SUV, esportivo), capô, porta-malas, para-choques, retrovisores, spoiler e
  **paredão traseiro completo** com grade de falantes, subwoofers, corneta,
  módulo, moldura neon e **neon piscante** específico por carro.
- Interiores acessíveis com **porta de entrada** (casa, loja, pousada, adega,
  garagem, distribuidora, pista de baile) e atendentes/barman/mecânico.
- Abas de **Trabalhos/Mapa** no mapa (`M`) e no celular (`Tab`), com lista de
  empregos, viagens e interação.
- **Modo PS1 retrô**: baixa resolução, sem sombras, canvas pixelado, scanlines e
  vinheta, com `laureta.sub15` próprio.
- **Launcher portátil**: `weblauncher.js` (servidor estático + janela de app,
  encerra o servidor ao fechar a janela, sobe na próxima porta livre),
  `webwinapp.bat`, `webwinapp.exe` e `ABRIR-PS1.exe`/`ABRIR-PS1.bat` com ícone.
- `tools/build-exe.js`: converte o ícone SVG em `.ico` (16–256 px) via Edge/Chrome
  headless e compila o launcher C# com `csc.exe` (`/win32icon`).
- Documentação para GitHub: `README.md`, `CONTRIBUTING.md`, `LICENSE`,
  `.gitignore`, `.gitattributes`, `.editorconfig`, workflows de CI/Release e
  modelos de issue/PR.

### Corrigido
- Botões do menu inicial não abriam por cima da tela inicial (z-index).
- Movimento WASD diagonal após girar a câmera (eixo X invertido).
- Compras de NTC/premium cobrando duas vezes; limite diário respeitado.
- Entregas que concluíam na cidade errada.
- Bug do launcher do PS1: a pasta base do .NET terminava com `\` e, dentro das
  aspas, escapava a aspa de fechamento e colava a porta ao caminho
  (`dist\ps1" 8931`); agora a barra final é removida e o launcher se recupera.
- Launcher abria um servidor alheio quando a porta estava ocupada; agora sobe na
  próxima porta livre. `/api/health` reporta a porta real.
- Strings com mojibake literal (`?`) corrigidas em `world.js`, `game.js`,
  `audio.js` e `npc.js`.

### Testado
- `npm run check`: 45 arquivos, 0 erros de sintaxe; 26 módulos, 0 problemas de
  import/export.
- `npm run bughunt:static`: 19 suítes, 106/106 asserções, 0 bugs, 0 erros de JS.
- Builds `itch` (1.87 MB) e `ps1` + `.exe` (51 KB, ícone 44.5 KB) gerados.

[1.0.0]: https://github.com/SEU-USUARIO/libertarism-baile-funk-simulator/releases/tag/v1.0.0
