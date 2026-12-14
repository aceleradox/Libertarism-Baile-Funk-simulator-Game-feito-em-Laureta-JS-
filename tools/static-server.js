/* Servidor estático mínimo para testar o build do itch.io (sem /api). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist', 'itch'));
const PORT = Number(process.argv[2]) || 3101;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.sub15': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

/* ---- varredura de áudios para o modo estático local ---- */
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
  const files = [];
  for (const d of ['audio', 'audios']) {
    const full = path.join(ROOT, d);
    if (fs.existsSync(full)) files.push(...walkAudio(full, d));
  }
  return files;
}

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(url.parse(req.url).pathname);
  if (pathname === '/api/audios') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, files: collectAudios(), radios: [], scanned: ['audio', 'audios'], at: Date.now() }));
  }
  if (pathname === '/' || pathname === '') return send(path.join(ROOT, 'index.html'), res);
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return send(file, res);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('not found');
});

function send(file, res) {
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Estático em http://127.0.0.1:${PORT} (raiz: ${ROOT})`);
});
