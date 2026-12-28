// Archivos de la página del panel (se leen una vez al prender): estilos, guion, avisos (service worker), ícono y ficha de la app
const fs = require('fs');
const path = require('path');

const leer = (f) => fs.readFileSync(path.join(__dirname, 'panel-ui', f), 'utf8');
const ESTILOS = leer('estilo.css');
const GUION = leer('guion.js');
const SW = leer('sw.js');
const VOZ = leer('voz.js');
if (/<\/(script|style)/i.test(ESTILOS + GUION + VOZ)) throw new Error('panel-ui: el texto no puede cerrar la etiqueta');

// Ícono de la app y de los avisos: la N de Novika sobre su azul (redibujada del logo de la página de Facebook)
const iconos = {};
function icono(lado) {
  if (![180, 192, 512].includes(lado)) return null;
  if (!iconos[lado]) {
    const { Resvg } = require('@resvg/resvg-js');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="52 45 640 640"><defs><radialGradient id="g" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#064a7d"/><stop offset="1" stop-color="#021e3c"/></radialGradient><linearGradient id="v" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#d4f512"/><stop offset="1" stop-color="#6fd321"/></linearGradient></defs><rect x="52" y="45" width="640" height="640" fill="url(#g)"/><path d="M165 215Q165 193 187 193H238Q259 193 274 210L567 537H450Q414 537 388 506L277 386V537H187Q165 537 165 515Z" fill="#fff"/><path d="M400 193H495Q579 193 579 278V527L436 360Q400 316 400 268Z" fill="url(#v)"/></svg>';
    iconos[lado] = new Resvg(svg, { font: { loadSystemFonts: false }, fitTo: { mode: 'width', value: lado } }).render().asPng();
  }
  return iconos[lado];
}

function manifiesto(tk) {
  return {
    name: 'Novika', short_name: 'Novika', lang: 'es', id: '/panel', scope: '/panel', start_url: `/panel?token=${encodeURIComponent(tk)}`,
    display: 'standalone', background_color: '#0b0f17', theme_color: '#0b0f17',
    icons: [192, 512].map((n) => ({ src: `/panel-icono-${n}.png?v=2`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })).concat([{ src: '/panel-icono-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'maskable' }])
  };
}

module.exports = { ESTILOS, GUION, SW, VOZ, icono, manifiesto };
