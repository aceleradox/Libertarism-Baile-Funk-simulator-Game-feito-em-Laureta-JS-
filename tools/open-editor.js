/* Abre o EDITOR DE MAPAS no navegador (janela de app), servindo
   a raiz do projeto. Uso: node tools/open-editor.js [porta]
   ============================================================ */
process.env.LBF_START = process.env.LBF_START || '/editor/';
process.argv[2] = process.argv[2] || '.';
process.argv[3] = process.argv[3] || process.env.LBF_PORT || '8950';
require('./weblauncher.js');
