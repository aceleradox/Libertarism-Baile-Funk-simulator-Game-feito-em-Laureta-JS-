/* ============================================================
   BUILD-PS1.JS
   Gera uma pasta dist/ps1 com visual de console antigo (PS1):
   baixa resolução, sem sombras, canvas pixelado e scanlines.

   Reaproveita o build estático do itch (dist/itch), troca o
   <meta name="lbf-mode"> para "ps1", injeta o modo retro e
   inclui usa engine Laureta JS (laureta.js + laureta.sub15).

   Uso: node tools/build-ps1.js
   ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(ROOT, 'dist/ps1');

function main() {
  console.log('\nGerando build PS1 (retro) em:\n  ' + OUT + '\n');

  // 1) Build estático base (mesmo conteúdo do itch, sem backend).
  execFileSync(process.execPath, [path.join(ROOT, 'tools/build-itch.js'), 'dist/ps1'], { stdio: 'inherit' });

  // 2) Marca o modo retrô no index.html.
  const indexOut = path.join(OUT, 'index.html');
  let html = fs.readFileSync(indexOut, 'utf8');
  html = html.replace(/(<meta\s+name=["']lbf-mode["']\s+content=["'])(static|server)(["'])/i, '$1ps1$3');
  if (!/name=["']lbf-retro["']/i.test(html)) {
    html = html.replace(/<\/head>/i, '  <meta name="lbf-retro" content="1">\n</head>');
  }
  html = html.replace(/<title>(.*?)<\/title>/i, '<title>$1 — PS1</title>');
  fs.writeFileSync(indexOut, html, 'utf8');
  console.log('  ~ index.html: lbf-mode=ps1 + lbf-retro');

  // 3) Config Laureta JS (low-spec) — compatível com laureta.sub15.
  const lauretaCfg = {
    formato: 'laureta-sub15',
    gerado: 'build-ps1.js',
    graphics: {
      pixelRatio: 0.55,
      renderScale: 0.45,
      shadows: false,
      antialias: false,
      renderDistance: 2,
      fog: true
    }
  };
  fs.writeFileSync(path.join(OUT, 'laureta.sub15'), JSON.stringify(lauretaCfg, null, 2) + '\n', 'utf8');
  console.log('  + laureta.sub15 (perfil retro)');

  // 4) Engine Laureta JS (compatibilidade total) + launcher portátil.
  for (const rel of ['laureta.js']) {
    const src = path.join(ROOT, rel);
    if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(OUT, rel)); console.log('  + ' + rel); }
  }
  fs.copyFileSync(path.join(ROOT, 'tools/weblauncher.js'), path.join(OUT, 'weblauncher.js'));
  console.log('  + weblauncher.js');

  // 5) Launcher .bat portátil (dentro da própria pasta).
  const bat = [
    '@echo off',
    'title Libertarism Baile Funk Simulator - PS1 (webwinapp)',
    'cd /d "%~dp0"',
    'echo.',
    'echo  Abrindo o Libertarism Baile Funk Simulator (modo PS1)...',
    'echo  Feche esta janela para encerrar o jogo.',
    'echo.',
    'node weblauncher.js "." 8931',
    'echo.',
    'echo  Servidor encerrado.',
    'pause'
  ].join('\r\n') + '\r\n';
  fs.writeFileSync(path.join(OUT, 'ABRIR-PS1.bat'), bat, 'utf8');
  console.log('  + ABRIR-PS1.bat');

  // 6) Documentos do GitHub (README, LICENSE, CONTRIBUTING, CHANGELOG).
  for (const doc of ['README.md', 'LICENSE', 'CONTRIBUTING.md', 'CHANGELOG.md']) {
    const src = path.join(ROOT, doc);
    if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(OUT, doc)); console.log('  + ' + doc); }
  }

  const note = [
    'LIBERTARISM BAILE FUNK SIMULATOR — build PS1 (retro)',
    '====================================================',
    '',
    'Como rodar:',
    '  - Clique em ABRIR-PS1.bat  (precisa de Node.js instalado), ou',
    '  - npm run ps1  (na raiz do projeto), ou',
    '  - sirva esta pasta em qualquer host estático (index.html na raiz).',
    '',
    'Visual PS1: baixa resolução, sem sombras, canvas pixelado, scanlines.',
    'Engine: Laureta JS (laureta.js) + Three.js. 100% compatível.',
    '',
    'Todo o conteúdo é ficcional. NTC é moeda fictícia de jogo.'
  ].join('\r\n') + '\r\n';
  fs.writeFileSync(path.join(OUT, 'LEIA-PS1.txt'), note, 'utf8');

  console.log('\nPronto! Abra com:  webwinapp.bat   ou   npm run ps1\n');
}

main();
