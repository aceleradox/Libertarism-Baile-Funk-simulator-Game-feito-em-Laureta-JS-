/* ============================================================
   BUILD-ITCH.JS
   Gera uma pasta estática e autossuficiente para o itch.io,
   sem backend, sem server.js e sem /api. Saves, áudio importado
   e configurações usam localStorage/IndexedDB do navegador.
   Uso: node tools/build-itch.js [destino]
   ============================================================ */
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(ROOT, process.argv[2] || 'dist/itch');

/* Preserva áudios que o jogador colocou na própria pasta do build (audio/ e
   audios/). Sem isso, rodar o build de novo apagaria os MP3 do jogador. */
function mergeMissing(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  let kept = 0;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const t = path.join(dest, e.name);
    if (e.isDirectory()) kept += mergeMissing(s, t);
    else if (!fs.existsSync(t)) { fs.cpSync(s, t); kept++; }
  }
  return kept;
}

function snapshotUserAudio(out) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lbf-keep-'));
  const dirs = {};
  for (const d of ['audio', 'audios']) {
    const p = path.join(out, d);
    if (fs.existsSync(p)) {
      const dst = path.join(tmp, d);
      fs.cpSync(p, dst, { recursive: true });
      dirs[d] = dst;
    }
  }
  return { tmp, dirs };
}

function restoreUserAudio(snap) {
  let kept = 0;
  for (const [d, src] of Object.entries(snap.dirs)) {
    kept += mergeMissing(src, path.join(OUT, d));
  }
  try { fs.rmSync(snap.tmp, { recursive: true, force: true }); } catch (e) { /* ok */ }
  return kept;
}

const COPY = [
  'index.html',
  'gamelogic',
  'src/animator',
  'src/config',
  'src/css',
  'src/designer',
  'src/modelos',
  'src/texturas',
  'src/vendor',
  'audio',
  'audios'
];

const README = `LIBERTARISM BAILE FUNK SIMULATOR — versão itch.io (estática)
=============================================================

Esta pasta funciona SEM servidor e SEM Node.js. Basta subir o
conteúdo em um host estático (itch.io, GitHub Pages, Netlify etc).

COMO PUBLICAR NO ITCH.IO
1. Compacte TODO o conteúdo desta pasta em um .zip
   (o index.html precisa ficar na raiz do zip).
2. No itch.io, crie um projeto do tipo "HTML".
3. Envie o .zip e marque "This file will be played in the browser".
4. Tamanho sugerido da tela: 1366 x 820. Ative tela cheia se quiser.

O QUE FUNCIONA SEM BACKEND
- Novo jogo, saves e configurações (localStorage do navegador).
- Importação de vários MP3 pela Central de Áudio (ficam salvos no
  navegador; arquivos grandes usam IndexedDB).
- Rádios online por URL/token/código e batidas procedurais.
- Todos os sistemas de jogo, cidades, bailes, frevos, casa, carros.

O QUE MUDA SEM BACKEND
- Não existe varredura automática de pastas do computador.
  Use "Importar MP3" ou "Importar pasta" na Central de Áudio.
- Não existe /api/servers; os servidores/saves ficam no navegador.
- Para incluir músicas fixas no pacote, edite audio/manifest.json
  ou audios/manifest.json e coloque os arquivos ao lado.

CONTROLES
WASD mover · Shift correr · Mouse olhar · E interagir
V câmera · Tab celular · I inventário · J trabalhos
M mapa · O áudio · G som do carro · Esc pausa · F3 desempenho

NTC é uma moeda fictícia de jogo, sem cripto e sem valor real.
Todo o conteúdo é ficcional e respeitoso.
`;

const AUDIO_NOTE = `Coloque arquivos .mp3/.ogg/.wav nesta pasta para empacotar músicas fixas.
No itch.io (sem backend), a descoberta automática não roda: liste os arquivos
em manifest.json (campo "tracks") ou importe pelo jogo (Central de Áudio).
`;

// Arquivos que não devem ir para o pacote público por padrão (copyright/uso incerto).
const SKIP_COPY = new Set([
  'audio/petrus.wav, Kevo, Novin Yarp, mc dobella, and Mc Gw - NA ONDA DA BOLHA - (320 Kbps).mp3'
]);

function copy(src, dest) {
  const abs = path.join(ROOT, src);
  if (!fs.existsSync(abs)) {
    console.warn(`  aviso: ${src} não existe (ignorado)`);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(abs, dest, {
    recursive: true,
    filter: (p) => {
      const rel = path.relative(ROOT, p).replace(/\\/g, '/');
      if (SKIP_COPY.has(rel)) { console.log(`  ! pulado (copyright): ${rel}`); return false; }
      return true;
    }
  });
  console.log(`  + ${src}`);
}

function main() {
  console.log(`\nGerando build estático em:\n  ${OUT}\n`);
  const snap = snapshotUserAudio(OUT);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  for (const item of COPY) copy(item, path.join(OUT, item));

  const indexOut = path.join(OUT, 'index.html');
  if (fs.existsSync(indexOut)) {
    let html = fs.readFileSync(indexOut, 'utf8');
    html = html.replace(/(<meta\s+name=["']lbf-mode["']\s+content=["'])server(["'])/i, '$1static$2');
    fs.writeFileSync(indexOut, html, 'utf8');
    console.log('  ~ index.html: lbf-mode=static');
  }

  // Remove do manifest faixas que não existem no pacote (ex.: puladas por copyright).
  for (const dir of ['audio', 'audios']) {
    const manifestPath = path.join(OUT, dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(m.tracks)) {
        const before = m.tracks.length;
        m.tracks = m.tracks.filter((t) => {
          const f = t && (t.file || t.arquivo || t.url);
          if (!f) return false;
          return fs.existsSync(path.join(OUT, dir, String(f)));
        });
        if (m.tracks.length !== before) {
          fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2) + '\n', 'utf8');
          console.log(`  ~ ${dir}/manifest.json: ${before - m.tracks.length} faixa(s) removida(s) por arquivo ausente/copyright`);
        }
      }
    } catch (e) { console.warn(`  aviso: não foi possível sanitizar ${dir}/manifest.json`); }
  }

  fs.writeFileSync(path.join(OUT, 'LEIA-ME.txt'), README, 'utf8');
  fs.writeFileSync(path.join(OUT, 'audio', 'COLOQUE-MP3-AQUI.txt'), AUDIO_NOTE, 'utf8');
  fs.writeFileSync(path.join(OUT, 'audios', 'COLOQUE-MP3-AQUI.txt'), AUDIO_NOTE, 'utf8');

  const kept = restoreUserAudio(snap);
  if (kept) console.log(`  ~ preservados ${kept} arquivo(s) de audio/ ou audios/ que ja estavam no build`);

  const total = (function size(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      n += e.isDirectory() ? size(f) : fs.statSync(f).size;
    }
    return n;
  })(OUT);

  console.log(`\nPronto. ${(total / 1024 / 1024).toFixed(2)} MB.`);
  console.log('Compacte o conteúdo desta pasta em .zip e envie no itch.io.');
  console.log('Teste local: node tools/static-server.js 3101 dist/itch\n');
}

main();
