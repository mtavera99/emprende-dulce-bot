// Construye una guía con Chrome (HTML → PDF) y las imágenes de muestra (PNG por página).
//   node scripts/guias/construir.js <slug> [--png 1,6,7] [--salida carpeta]
// Lee guias-privadas/<slug>.json (fuera de Git: el repo es público) y escribe en guias-privadas/salida/<slug>/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { construir } = require('../../src/guias/html');

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/guias/construir.js <slug> [--png 1,6,7]'); process.exit(1); }
const raiz = path.join(__dirname, '../../guias-privadas');
const guia = JSON.parse(fs.readFileSync(path.join(raiz, `${slug}.json`), 'utf8'));
const out = arg('salida', path.join(raiz, 'salida', slug));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guia-'));

function pdf(html, archivo) {
  const f = path.join(tmp, 'g.html');
  fs.writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${archivo}`, `file://${f}`], { stdio: 'ignore' });
}
function png(html, archivo) {
  const f = path.join(tmp, `p${Date.now()}.html`);
  fs.writeFileSync(f, html.replace('</style>', 'html,body{width:8.5in;height:11in;overflow:hidden}</style>'));
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1.5', '--window-size=816,1056', `--screenshot=${archivo}`, `file://${f}`], { stdio: 'ignore' });
}

const full = construir(guia);
pdf(full.html, path.join(out, `${slug}.pdf`));
pdf(construir(guia, { muestra: 3 }).html, path.join(out, `${slug}_muestra.pdf`));
const pags = String(arg('png', '1,5,6,7')).split(',').map(Number).filter(Boolean);
for (const p of pags) png(construir(guia, { solo: [p] }).html, path.join(out, `pagina_${String(p).padStart(2, '0')}.png`));
console.log(`${slug}: ${full.paginas} páginas, ${full.fichas} fichas → ${out}`);
