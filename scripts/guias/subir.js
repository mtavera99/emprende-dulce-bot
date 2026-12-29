// Sube una guía ya construida al disco de Render (no pasa por Git: el repo es público).
//   PANEL_TOKEN=... node scripts/guias/subir.js <slug> [--precio 31900] [--keywords "regex"] [--meta 1201,1202] [--usd 7.99] [--host https://…] [--solo-info]
// Toma guias-privadas/<slug>.json y guias-privadas/salida/<slug>/ (PDF completo y muestra) e img/<slug>/ficha_portada.*
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const slug = process.argv[2];
const TOKEN = process.env.PANEL_TOKEN;
const HOST = arg('host', process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com');
if (!slug || !TOKEN) { console.error('Uso: PANEL_TOKEN=... node scripts/guias/subir.js <slug> [--precio 31900] [--keywords "regex"] [--meta id1,id2]'); process.exit(1); }

const raiz = path.join(__dirname, '../../guias-privadas');
const guia = JSON.parse(fs.readFileSync(path.join(raiz, `${slug}.json`), 'utf8'));
const out = path.join(raiz, 'salida', slug);
const nFichas = guia.unidades.reduce((n, u) => n + u.fichas.length, 0);

// Lo que el bot necesita para vender: título, precio, qué trae y cómo reconocer la guía
const previo = (() => { try { return JSON.parse(execFileSync('curl', ['-sf', '-H', `x-panel-token: ${TOKEN}`, `${HOST}/api/guias`]).toString()).find((g) => g.slug === slug) || {}; } catch (_) { return {}; } })();
const info = {
  titulo: guia.titulo, corto: guia.corto || guia.titulo, icono: guia.icono || '📘',
  precio: Number(arg('precio', guia.precio || previo.precio || 31900)),
  precioDescuento: Number(arg('descuento', guia.precioDescuento || 24900)),
  paginas: nFichas + guia.unidades.length + 4, fichas: nFichas,
  unidades: guia.unidades.map((u) => u.titulo),
  resumen: guia.subtitulo || '', publico: guia.publico || '',
  keywords: arg('keywords', guia.keywords || ''),
  metaIds: (arg('meta', '') ? arg('meta').split(',') : (guia.metaIds || previo.metaIds || [])).map((x) => String(x).trim()).filter(Boolean),
  activa: true,
};
// Venta afuera en dólares por Whop: --usd 7.99 [--usd-descuento 5.99]; --usd 0 la deja solo para Colombia
const usdArg = arg('usd', guia.usd ?? previo.usd ?? null);
if (Number(usdArg) > 0) { info.usd = Number(usdArg); info.usdDescuento = Number(arg('usd-descuento', guia.usdDescuento ?? previo.usdDescuento ?? (info.usd - 2).toFixed(2))); }

// Edición de otro país (México): precio en su moneda y "base" = slug de la guía colombiana. El bot solo se la muestra a números de ese país
for (const k of ['pais', 'base', 'mxn', 'mxnDescuento', 'mxnAntes', 'pen', 'penDescuento', 'penAntes', 'usdAntes']) { const v = guia[k] ?? previo[k]; if (v) info[k] = v; }

function subir(archivo, origen) {
  const r = execFileSync('curl', ['-sS', '-X', 'POST', '-H', `x-panel-token: ${TOKEN}`, '-H', 'Content-Type: application/octet-stream',
    '--data-binary', `@${origen}`, `${HOST}/api/guias/${slug}/${archivo}`]).toString();
  console.log(`${archivo}: ${r}`);
}

const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'subir-'));
fs.writeFileSync(path.join(tmp, 'info.json'), JSON.stringify(info, null, 1));
subir('info.json', path.join(tmp, 'info.json'));
if (!process.argv.includes('--solo-info')) {
  subir('guia.pdf', path.join(out, `${slug}.pdf`));
  subir('muestra.pdf', path.join(out, `${slug}_muestra.pdf`));
  // Páginas de la muestra en imagen (para quien no puede abrir el PDF)
  try {
    execFileSync('python3', [path.join(__dirname, 'vistas.py'), path.join(out, `${slug}_muestra.pdf`), tmp]);
    for (const i of [1, 2, 3]) if (fs.existsSync(path.join(tmp, `vista${i}.jpg`))) subir(`vista${i}.jpg`, path.join(tmp, `vista${i}.jpg`));
  } catch (e) { console.warn('Sin imágenes de la muestra:', e.message); }
  // Índice completo en imagen (sale con la muestra) y los temas para la IA
  try {
    execFileSync('python3', [path.join(__dirname, 'indice.py'), path.join(out, `${slug}.pdf`), path.join(raiz, `${slug}.json`), tmp]);
    for (const f of ['indice.jpg', 'indice.json']) subir(f, path.join(tmp, f));
  } catch (e) { console.warn('Sin índice:', e.message); }
  // Unidad completa gratis para quien no quiere pagar por adelantado (src/guias/unidad.js)
  try {
    execFileSync('python3', [path.join(__dirname, 'unidad.py'), path.join(out, `${slug}.pdf`), path.join(tmp, 'unidad.pdf'), path.join(raiz, `${slug}.json`)]);
    subir('unidad.pdf', path.join(tmp, 'unidad.pdf'));
  } catch (e) { console.warn('Sin unidad gratis:', e.message); }
  const portada = ['png', 'jpg'].map((e) => path.join(raiz, 'img', slug, `ficha_portada.${e}`)).find((f) => fs.existsSync(f));
  if (portada) {
    const jpg = path.join(tmp, 'portada.jpg');
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1080', portada, '--out', jpg], { stdio: 'ignore' });
    subir('portada.jpg', jpg);
  }
}
console.log(`Listo: ${info.titulo} · ${info.mxn ? `${info.mxn} MXN` : info.pen ? `S/ ${info.pen}` : info.precio} · ${info.metaIds.length} anuncios · palabras: ${info.keywords || '(ninguna)'}`);
