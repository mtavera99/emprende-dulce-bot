// Arma solo el guion del reel de una guía hecha por la fábrica (sin editarlo a mano).
//   node scripts/guias/reel_auto.js <slug>           → escribe salida/<slug>/reel/reel.json (+ musica.mp3)
//   node scripts/guias/reel_auto.js <slug> --tiempos → después de voz.js: fija el inicio de cada escena en la voz
// Mismo esquema que los reels que ya están al aire: libro 3D → "60 páginas" → 5 unidades → detalle de ficha → precio y WhatsApp.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '../../guias-privadas');
const leer = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const NUM = { 52: 'cincuenta y dos', 56: 'cincuenta y seis', 60: 'sesenta', 64: 'sesenta y cuatro', 68: 'sesenta y ocho', 70: 'setenta' };
const pesos = (n) => '$' + Number(n).toLocaleString('es-CO').replace(/,/g, '.');

// Páginas: 1 portada, 2 cómo usar, 3 índice; cada unidad = apertura + sus fichas
function paginas(guia) {
  const ap = [];
  let n = 3;
  for (const u of guia.unidades) { ap.push(n + 1); n += 1 + u.fichas.length; }
  return { total: n + 1, apertura: ap, primeraFicha: ap.map((x) => x + 1) };
}

function armarReel(slug) {
  const guia = leer(path.join(RAIZ, `${slug}.json`));
  const an = leer(path.join(RAIZ, 'salida', slug, 'anuncio.json'));
  const pg = paginas(guia);
  // Con imágenes del banco (método del 15-dic) no todas las fichas tienen ilustración: se dice "a color"
  const adj = (guia.fabrica && guia.fabrica.imagenes === 'banco' ? 'a color' : 'ilustradas');
  // Ilustraciones de la escena de cifras: las que existan, prefiriendo aperturas de unidad
  const dirImg = path.join(RAIZ, 'img', slug);
  const hay = (k) => ['png', 'jpg', 'jpeg', 'webp'].some((e) => fs.existsSync(path.join(dirImg, `ficha_${k}.${e}`)));
  const ilus = ['u2', 'u3', 'u4', 'u5', 'u6', 'u1', 'u7'].filter(hay).slice(0, 3);
  const nU = guia.unidades.length;
  // 5 unidades del medio (de la 2 a la 6) para la escena de "hojear"
  const idx = nU >= 6 ? [1, 2, 3, 4, 5] : guia.unidades.map((_, i) => i).slice(0, 5);
  const etiquetas = idx.map((i) => String((an.etiquetas || [])[i] || guia.unidades[i].titulo).toLowerCase().replace(/[.,;:]+$/, ''));
  const lista = etiquetas.map((e, k) => (k === 0 ? e[0].toUpperCase() + e.slice(1) : e));
  const fraseTemas = lista.slice(0, -1).join(', ') + ', y ' + lista[lista.length - 1] + '.';
  const totalTxt = NUM[pg.total] || String(pg.total);
  const frases = [
    an.gancho,
    `Mira esta guía: ${totalTxt} páginas ${adj}, paso a paso.`,
    fraseTemas,
    'Cada ficha te dice qué hacer, y qué error evitar.',
    'Escríbenos por WhatsApp, y te enviamos una muestra gratis.',
  ];
  // Posición (frase, palabra) donde arranca cada escena: se convierte en segundos con --tiempos
  let w = 0;
  const posTemas = lista.map((e) => { const p = w; w += e.split(/\s+/).length + (e === lista[lista.length - 1] ? 1 : 0); return p; });
  // la última etiqueta va precedida de "y": su primera palabra está una posición después
  posTemas[posTemas.length - 1] += 1;
  const uDet = Math.min(4, nU - 1); // ficha 4 de la unidad 5 para el detalle
  const escenas = [
    { tipo: 'libro', chip: 'GUÍA VISUAL EN PDF', texto: an.gancho, portada: 1, pliegos: [[pg.apertura[0], pg.primeraFicha[0]], [pg.apertura[1], pg.primeraFicha[1]]], abreEn: 1 },
    { tipo: 'stats', _pos: [1, 3], grande: String(pg.total), texto: `páginas ${adj}`, sub: `${guia.unidades.reduce((n, u) => n + u.fichas.length, 0)} fichas · ${nU} unidades`, ilustraciones: ilus, top: 1000 },
    ...idx.map((i, k) => ({ tipo: 'pagina', _pos: [2, posTemas[k]], pagina: pg.primeraFicha[i], chip: etiquetas[k].toUpperCase() })),
    { tipo: 'detalle', _pos: [3, 0], pagina: pg.primeraFicha[uDet] + 3, texto: 'Cada ficha te dice qué hacer', zoom: 1060, x: -30, y: -580, alto: 790, top: 470,
      etiquetas: [{ t: '✓ Paso a paso', c: '#128477' }, { t: '💡 Dato clave', c: '#13355c' }, { t: '⚠ Error común', c: '#c4473a' }] },
    { tipo: 'cta', _pos: [4, 0], boton: 'Escríbenos por WhatsApp', texto: 'Te enviamos una muestra gratis' },
  ];
  const cfg = { marca: guia.marca || 'Guías Visuales Novika', precio: guia.mxn ? `$${guia.mxn} MXN` : guia.pen ? `S/ ${Number(guia.pen).toFixed(2)}` : guia.usd ? `US$${guia.usd}` : pesos(guia.precio || 31900), voz: 'voz_norm.wav', escenas, frases, sinSubtitulo: [1], cola: 1.6, fabrica: true };
  const dir = path.join(RAIZ, 'salida', slug, 'reel');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(cfg, null, 1));
  // Música: la misma pista de los reels anteriores (FABRICA_MUSICA para usar otra)
  const mus = path.join(dir, 'musica.mp3');
  if (!fs.existsSync(mus)) {
    const origen = process.env.FABRICA_MUSICA || fs.readdirSync(path.join(RAIZ, 'salida')).map((s) => path.join(RAIZ, 'salida', s, 'reel', 'musica.mp3')).find((f) => f !== mus && fs.existsSync(f));
    if (origen) fs.copyFileSync(origen, mus);
  }
  const usadas = [1, ...escenas[0].pliegos.flat(), ...escenas.filter((e) => e.pagina).map((e) => e.pagina)];
  return { reel: path.join(dir, 'reel.json'), paginasPng: [...new Set(usadas)].sort((a, b) => a - b) };
}

// Con tiempos.json de voz.js: cada escena arranca 0,12 s antes de su palabra
function fijarTiempos(slug) {
  const dir = path.join(RAIZ, 'salida', slug, 'reel');
  const cfg = leer(path.join(dir, 'reel.json'));
  const t = leer(path.join(dir, 'tiempos.json'));
  for (const e of cfg.escenas) {
    if (!e._pos) continue;
    const [f, w] = e._pos;
    const p = t[f] && t[f].palabras[w];
    if (!p) throw new Error(`reel: no hay palabra ${w} en la frase ${f + 1}`);
    e.en = +Math.max(0, p.ini - 0.12).toFixed(3);
  }
  fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(cfg, null, 1));
}

module.exports = { armarReel, fijarTiempos, paginas };

if (require.main === module) {
  const slug = process.argv[2];
  if (!slug) { console.error('Uso: node scripts/guias/reel_auto.js <slug> [--tiempos]'); process.exit(1); }
  if (process.argv.includes('--tiempos')) { fijarTiempos(slug); console.log('Tiempos fijados'); } else console.log(armarReel(slug));
}
