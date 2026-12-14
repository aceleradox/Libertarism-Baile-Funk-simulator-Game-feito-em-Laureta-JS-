/* ============================================================
   WEBLAUNCHER.JS
   Servidor estático mínimo (sem dependências) + abertura do jogo
   em uma janela de "aplicativo" do Edge/Chrome (modo webwinapp).
   Compatível com a engine Laureta JS.

   Uso:
     node tools/weblauncher.js [pasta] [porta]

   Padrão: dist/ps1 na porta 8931.
   Variáveis de ambiente:
     LBF_NO_BROWSER=1  -> só sobe o servidor, não abre navegador
     LBF_BROWSER=<path> -> força um executável de navegador
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

// Caminho do build (argv[2], padrão dist/ps1). Se vier "sujo" pela linha de
// comando (caso clássico: barra final dentro de aspas no Windows junta a porta
// ao caminho, ex.: "dist\ps1" 8931), tenta recuperar o caminho real.
const DIR_ARG = process.argv[2] || 'dist/ps1';
function resolveDir(p) {
  // Aceita caminho absoluto, relativo ao diretorio atual (o .bat faz "cd /d %~dp0"),
  // ou relativo a pasta do script / pasta mae (uso via "node tools/weblauncher.js").
  const candidates = [
    path.resolve(process.cwd(), p),
    path.resolve(__dirname, p),
    path.resolve(__dirname, '..', p)
  ];
  for (const c of candidates) { if (fs.existsSync(c)) return c; }
  return path.resolve(process.cwd(), p);
}
let DIR = resolveDir(DIR_ARG);
if (!fs.existsSync(DIR)) {
  const cleaned = DIR_ARG.replace(/["']/g, ' ').replace(/\s+\d{2,5}\s*$/, '').trim();
  const alt = cleaned && cleaned !== DIR_ARG ? resolveDir(cleaned) : null;
  if (alt && fs.existsSync(alt)) DIR = alt;
}
const PORT = Number(process.argv[3] || process.env.LBF_PORT || 8931);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.sub15': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.opus': 'audio/opus',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

/* ---- varredura de áudios (igual ao server.js) ---- */
const AUDIO_EXT = new Set(['.mp3', '.ogg', '.oga', '.wav', '.m4a', '.aac', '.flac', '.opus', '.webm']);

function styleFromName(name) {
  const s = String(name || '').toLowerCase();
  if (/frevo|sombrinha|olinda|recife|passo/.test(s)) return 'frevo';
  if (/casa|house|resenha|chill|lofi|after/.test(s)) return 'casa';
  if (/menu|abertura|intro/.test(s)) return 'menu';
  return 'funk';
}

function walkAudio(dir, base = '') {
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...walkAudio(full, rel));
    } else if (AUDIO_EXT.has(path.extname(entry.name).toLowerCase())) {
      let size = 0;
      try { size = fs.statSync(full).size; } catch (e) {}
      out.push({
        nome: entry.name.replace(/\.[^.]+$/, ''),
        file: entry.name,
        path: rel,
        url: '/' + rel.split('/').map(encodeURIComponent).join('/'),
        size,
        style: styleFromName(entry.name)
      });
    }
  }
  return out;
}

function collectAudios() {
  const dirs = ['audio', 'audios'];
  const files = [];
  for (const d of dirs) {
    const full = path.join(DIR, d);
    if (fs.existsSync(full)) files.push(...walkAudio(full, d));
  }
  let radios = [];
  for (const manifest of ['audio/manifest.json', 'audios/manifest.json']) {
    const p = path.join(DIR, manifest);
    if (!fs.existsSync(p)) continue;
    try {
      const json = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (Array.isArray(json.radios)) radios = radios.concat(json.radios);
    } catch (e) { /* manifesto inválido é ignorado */ }
  }
  return { files, radios };
}

function safeJoin(base, target) {
  const p = path.normalize(path.join(base, target));
  return p.startsWith(base) ? p : null;
}

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/api/health') {
    return send(res, 200, JSON.stringify({ ok: true, dir: path.basename(DIR), port: activePort }), 'application/json; charset=utf-8');
  }
  if (url === '/api/servers') {
    return send(res, 200, JSON.stringify({ ok: true, static: true, servers: [] }), 'application/json; charset=utf-8');
  }
  if (url === '/api/audios') {
    const { files, radios } = collectAudios();
    return send(res, 200, JSON.stringify({ ok: true, files, radios, scanned: ['audio', 'audios'], at: Date.now() }), 'application/json; charset=utf-8');
  }
  let rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  let file = safeJoin(DIR, rel);
  if (!file) return send(res, 403, 'Acesso negado');
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) {
    // fallback para SPA/index
    if (!path.extname(rel)) file = path.join(DIR, 'index.html');
    if (!fs.existsSync(file)) return send(res, 404, 'Arquivo não encontrado: ' + rel);
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

function findBrowser() {
  if (process.env.LBF_BROWSER && fs.existsSync(process.env.LBF_BROWSER)) return process.env.LBF_BROWSER;
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const pfx = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = process.env['LOCALAPPDATA'] || '';
  const candidates = [
    path.join(pfx, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pfx, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    local ? path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') : ''
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

let stopping = false;
function shutdown(reason) {
  if (stopping) return;
  stopping = true;
  if (reason) console.log(`\n  Encerrando servidor (${reason})...`);
  try { server.close(); } catch (_) {}
  setTimeout(() => process.exit(0), 150);
}
process.on('SIGINT', () => shutdown('Ctrl+C'));
process.on('SIGTERM', () => shutdown('sair'));

function openApp(url) {
  if (process.env.LBF_NO_BROWSER) return;
  const browser = findBrowser();
  const profileDir = path.join(process.env.TEMP || ROOT, 'lbf-ps1-profile');
  try {
    if (browser) {
      // Sem "detached": assim o servidor Node enxerga a janela do jogo.
      // Quando a janela de app é fechada, o navegador sai e o servidor
      // encerra junto (nada de servidor fantasma). Para manter o servidor
      // mesmo fechando a janela, rode com LBF_KEEP_SERVER=1.
      const child = spawn(browser, [
        `--app=${url}`,
        `--user-data-dir=${profileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--start-maximized'
      ], { stdio: 'ignore', windowsHide: true });
      const startedAt = Date.now();
      child.on('exit', () => {
        if (process.env.LBF_KEEP_SERVER) return;
        // Só encerra se a janela realmente viveu (evita o caso em que o
        // navegador repassa para uma instância já aberta e sai na hora).
        if (Date.now() - startedAt > 2500) shutdown('janela fechada');
      });
      child.on('error', () => {});
      return;
    }
  } catch (_) {}
  // Fallback: navegador padrão do sistema (não dá para rastrear a janela).
  try {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch (_) {}
}

if (!fs.existsSync(DIR)) {
  console.error(`\n  Pasta não encontrada: ${DIR}`);
  console.error('  Gere o build primeiro:  npm run build:ps1\n');
  process.exit(1);
}
if (!fs.existsSync(path.join(DIR, 'index.html'))) {
  console.error(`\n  index.html não encontrado em: ${DIR}`);
  console.error('  Gere o build primeiro:  npm run build:ps1\n');
  process.exit(1);
}

let activePort = PORT;
let bumps = 0;

server.on('listening', () => {
  const start = process.env.LBF_START || '/';
  const path0 = start.startsWith('/') ? start : '/' + start;
  const url = `http://127.0.0.1:${activePort}${path0}`;
  console.log('');
  console.log('  Libertarism Baile Funk Simulator — webwinapp');
  console.log(`  Servindo: ${DIR}`);
  console.log(`  URL:      ${url}`);
  console.log('  Feche esta janela para encerrar.');
  console.log('');
  openApp(url);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && bumps < 20) {
    // Nunca abrir uma porta ocupada por outro programa (isso mostraria
    // "index.html não encontrado"). Em vez disso, sobe na próxima livre.
    bumps++;
    const used = activePort;
    activePort++;
    console.error(`  Porta ${used} já está em uso; tentando ${activePort}...`);
    setTimeout(() => server.listen(activePort, '127.0.0.1'), 80);
    return;
  }
  console.error(err);
  process.exit(1);
});

server.listen(activePort, '127.0.0.1');
