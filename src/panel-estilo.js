// Archivos de la página del panel (se leen una vez al prender): estilos, guion, avisos (service worker), ícono y ficha de la app
const fs = require('fs');
const path = require('path');

const leer = (f) => fs.readFileSync(path.join(__dirname, 'panel-ui', f), 'utf8');
const ESTILOS = leer('estilo.css');
const GUION = leer('guion.js');
const SW = leer('sw.js');
const VOZ = leer('voz.js');
if (/<\/(script|style)/i.test(ESTILOS + GUION + VOZ)) throw new Error('panel-ui: el texto no puede cerrar la etiqueta');

// Ícono de la app: barras que suben sobre el verde de la marca. Se dibuja aquí (sin archivos de imagen en Git).
const iconos = {};
function icono(lado) {
  if (![180, 192, 512].includes(lado)) return null;
  if (!iconos[lado]) {
    const { Resvg } = require('@resvg/resvg-js');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f766e"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><rect x="25" y="54" width="13" height="21" rx="4" fill="#fff" opacity=".75"/><rect x="43.5" y="41" width="13" height="34" rx="4" fill="#fff" opacity=".88"/><rect x="62" y="26" width="13" height="49" rx="4" fill="#34d399"/></svg>';
    iconos[lado] = new Resvg(svg, { font: { loadSystemFonts: false }, fitTo: { mode: 'width', value: lado } }).render().asPng();
  }
  return iconos[lado];
}

function manifiesto(tk) {
  return {
    name: 'Novika · Panel', short_name: 'Novika', lang: 'es', id: '/panel', scope: '/panel', start_url: `/panel?token=${encodeURIComponent(tk)}`,
    display: 'standalone', background_color: '#0b0f17', theme_color: '#0b0f17',
    icons: [192, 512].map((n) => ({ src: `/panel-icono-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })).concat([{ src: '/panel-icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }])
  };
}

module.exports = { ESTILOS, GUION, SW, VOZ, icono, manifiesto };
