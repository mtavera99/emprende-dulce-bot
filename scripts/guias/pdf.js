// Arma el PDF completo y la muestra (3 fichas) de una guía desde src/guias/contenido/<slug>.json
//   node scripts/guias/pdf.js <slug> [carpeta_salida]
const fs = require('fs');
const path = require('path');
const { generar } = require('../../src/guias/render');

const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/guias/pdf.js <slug> [salida]'); process.exit(1); }
const guia = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/guias/contenido', `${slug}.json`), 'utf8'));
const out = process.argv[3] || path.join(__dirname, '../../data/guias');
fs.mkdirSync(out, { recursive: true });
const full = generar(guia);
fs.writeFileSync(path.join(out, `${slug}.pdf`), full.buffer);
const m = generar(guia, { muestra: 3 });
fs.writeFileSync(path.join(out, `${slug}_muestra.pdf`), m.buffer);
console.log(`${slug}: ${full.paginas} páginas, ${full.fichas} fichas → ${out}`);
