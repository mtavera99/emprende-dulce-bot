// 1-ene (aprobado por el dueño): imagen con el código de barras de OXXO. Un cliente no lograba abrir la ficha del procesador;
// con la imagen en el chat pagó a los 3 minutos. Es Code 128 (juego C, solo números), igual barra por barra al de la ficha.
// Se dibuja con SVG + resvg, como las tarjetas de entrega. Si la referencia no es de números en pares, no hay imagen.
const path = require('path');
const ANCHOS = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232').split(' ');
const FIN = '2331112';
const INICIO_C = 105;

// Anchos de las barras y los espacios, en orden (empieza con barra). null si no se puede.
function barras(referencia) {
  const r = String(referencia || '').replace(/\s/g, '');
  if (!/^(\d\d){5,30}$/.test(r)) return null;
  const v = r.match(/\d\d/g).map(Number);
  const control = v.reduce((s, x, i) => s + x * (i + 1), INICIO_C) % 103;
  return ([INICIO_C, ...v, control].map((x) => ANCHOS[x]).join('') + FIN).split('').map(Number);
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (x) => ESC[x]);

function svg({ referencia, mxn, vence }) {
  const b = barras(referencia);
  if (!b) return null;
  const W = 1080;
  const m = Math.floor((W - 130) / b.reduce((s, x) => s + x, 0)); // ancho entero por módulo: el lector necesita barras exactas
  let x = Math.round((W - m * b.reduce((s, n) => s + n, 0)) / 2);
  let rects = '';
  b.forEach((n, i) => {
    if (i % 2 === 0) rects += `<rect x="${x}" y="300" width="${n * m}" height="250"/>`;
    x += n * m;
  });
  const num = String(referencia).replace(/\s/g, '').replace(/(.{5})(?=.)/g, '$1 ');
  const t = (y, size, peso, txt, color = '#1c1917') => `<text x="${W / 2}" y="${y}" font-family="Inter" font-size="${size}" font-weight="${peso}" fill="${color}" text-anchor="middle">${esc(txt)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="800" viewBox="0 0 ${W} 800"><rect width="${W}" height="800" fill="#fff"/><rect width="${W}" height="110" fill="#d9121f"/>` +
    t(75, 48, 700, 'Muestra este código en la caja de OXXO', '#fff') + t(215, 72, 700, `$${mxn} pesos`) +
    `<g fill="#000" shape-rendering="crispEdges">${rects}</g>` + t(625, 46, 700, num) +
    t(695, 32, 400, 'Si no lo pueden escanear, dicta este número') + (vence ? t(750, 32, 600, `Vence el ${vence}`, '#57534e') : '') + '</svg>';
}

function png(datos) {
  const s = svg(datos);
  if (!s) return null;
  const { Resvg } = require('@resvg/resvg-js');
  const fontFiles = ['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf', 'Inter_700Bold.ttf'].map((f) => path.join(__dirname, 'tarjetas', 'fonts', f));
  return new Resvg(s, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
}

module.exports = { barras, png };
