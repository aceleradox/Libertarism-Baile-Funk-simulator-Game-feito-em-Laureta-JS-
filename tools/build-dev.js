/* ============================================================
   BUILD-DEV.JS
   Pega o projeto criado na engine de mapas (editor) e "instala"
   no jogo, para ele renderizar as suas criações:

     1. procura meu-jogo.sub15 (ou projeto.json) na raiz / editor;
     2. copia para src/config/meu-jogo.sub15;
     3. registra no src/config/index.sub15 (carrega por último);
     4. gera o build (dist/ps1) -> abra no webwinapp / ABRIR-PS1.bat.

   Uso: node tools/build-dev.js   (ou npm run dev)
   ============================================================ */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TARGET = path.join(ROOT, 'src', 'config', 'meu-jogo.sub15');
const INDEX = path.join(ROOT, 'src', 'config', 'index.sub15');

function findProject() {
  const candidates = [
    path.join(ROOT, 'meu-jogo.sub15'),
    path.join(ROOT, 'editor', 'meu-jogo.sub15'),
    path.join(ROOT, 'projeto.json'),
    path.join(ROOT, 'editor', 'projeto.json')
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}

function toOverlay(json) {
  if (json && json.formato === 'laureta-dev-projeto' && json.data) {
    const d = json.data;
    return {
      formato: 'laureta-sub15',
      geradoPor: 'Laureta Dev Engine',
      geradoEm: new Date().toISOString(),
      jogo: d.jogo, jogador: d.jogador, cidades: d.cidades, venues: d.venues,
      carros: d.carros, itens: d.itens, mulheres: d.mulheres, homens: d.homens,
      upgrades: d.upgrades, paletas: d.paletas, graficos: d.graficos, audio: d.audio
    };
  }
  return json;
}

function main() {
  const src = findProject();
  if (!src) {
    console.error('\n  Nao encontrei meu-jogo.sub15 (nem projeto.json).');
    console.error('  No editor, clique em "Exportar .sub15" e salve na raiz do projeto.');
    console.error('  Depois rode:  npm run dev\n');
    process.exit(1);
  }
  console.log(`\n  Projeto: ${path.relative(ROOT, src)}`);

  let json;
  try { json = JSON.parse(fs.readFileSync(src, 'utf8')); }
  catch (e) { console.error('  Arquivo invalido: ' + e.message); process.exit(1); }

  const overlay = toOverlay(json);
  if (!overlay || !overlay.cidades) {
    console.error('  O arquivo nao parece um projeto valido (sem "cidades").');
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, JSON.stringify(overlay, null, 2) + '\n', 'utf8');
  console.log('  + src/config/meu-jogo.sub15');

  // registra o overlay para carregar por ULTIMO (sobrepoe o resto)
  let index = { formato: 'laureta-sub15', versao: 2, ordem: [] };
  try { index = JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch (e) { /* cria novo */ }
  if (!Array.isArray(index.ordem)) index.ordem = [];
  index.ordem = index.ordem.filter((u) => u !== 'src/config/meu-jogo.sub15');
  index.ordem.push('src/config/meu-jogo.sub15');
  fs.writeFileSync(INDEX, JSON.stringify(index, null, 2) + '\n', 'utf8');
  console.log('  ~ index.sub15: meu-jogo.sub15 registrado (carrega por ultimo)');

  // espelha no kit dev-editor, se existir
  const kit = path.join(ROOT, 'dist', 'dev-editor', 'src', 'config');
  if (fs.existsSync(kit)) {
    try {
      fs.copyFileSync(TARGET, path.join(kit, 'meu-jogo.sub15'));
      fs.copyFileSync(INDEX, path.join(kit, 'index.sub15'));
      console.log('  ~ dist/dev-editor atualizado');
    } catch (e) { /* ok */ }
  }

  // gera o build do jogo (dist/ps1) -> webwinapp / ABRIR-PS1.bat (se disponivel)
  const builder = path.join(ROOT, 'tools', 'build-ps1.js');
  if (process.env.LBF_NO_PS1 === '1') {
    console.log('\n  (build PS1 pulado: LBF_NO_PS1=1). O .sub15 ja renderiza no modo servidor.');
    console.log('  Abra com ABRIR-JOGO.bat, ou rode "npm run ps1" para gerar o build webwinapp.\n');
    return;
  }
  if (fs.existsSync(builder)) {
    console.log('\n  Gerando o build do jogo...\n');
    try {
      execFileSync(process.execPath, [builder], { stdio: 'inherit' });
      console.log('\nPronto! Suas criacoes renderizam em dist/ps1 (ABRIR-PS1.bat / webwinapp).');
    } catch (e) {
      console.log('\n  Aviso: nao foi possivel gerar o build PS1 (' + e.message + ').');
      console.log('  Sem problema: o jogo ja carrega o .sub15 em src/config/ no modo servidor.');
    }
  } else {
    console.log('\n  (build PS1 indisponivel neste kit) — abra com ABRIR-JOGO.bat que o .sub15 ja renderiza.');
  }
  console.log('Para testar:  ABRIR-JOGO.bat   (ou: node weblauncher.js . 8951)\n');
}

main();
