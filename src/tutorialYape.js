// 1-ene (pedido del dueño): imagen de 3 pasos para pagar con Yape en el link de pago de Perú. Solo lleva el precio.
// Los campos son los que pide la página real (revisada el 1-ene): nombre, apellido, tipo y número de documento, correo y "Confirmar pago".
// El mensaje no nombra al procesador (regla del dueño).
const { pintar, guardar } = require('./yapeNequi');
const W = 1500, H = 1000, MORADO = '#6b1f7c', VERDE = '#00b8a5', TINTA = '#2b1b33', GRIS = '#75697c';
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
function svg(pen) {
  const t = (x, y, s, txt, o = {}) => `<text x="${x}" y="${y}" font-family="Inter" font-size="${s}" font-weight="${o.w || 400}" fill="${o.c || TINTA}"${o.a ? ` text-anchor="${o.a}"` : ''}>${txt}</text>`;
  const AN = 462, X = [32, 519, 1006], Y = 168, AL = 660;
  const paso = (i, tit) => `<rect x="${X[i]}" y="${Y}" width="${AN}" height="${AL}" rx="34" fill="#fff"/><circle cx="${X[i] + 66}" cy="${Y + 68}" r="40" fill="${VERDE}"/>${t(X[i] + 66, Y + 86, 50, i + 1, { w: 700, c: '#fff', a: 'middle' })}${t(X[i] + 122, Y + 83, 41, tit, { w: 700 })}`;
  const sigue = (x) => `<circle cx="${x}" cy="${Y + AL / 2}" r="31" fill="${VERDE}"/><path d="M${x - 13} ${Y + AL / 2} h25 m-11 -11 l11 11 l-11 11" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  const opcion = (k, txt, on) => { const y = Y + 196 + k * 104, x = X[0] + 34; return `<rect x="${x}" y="${y}" width="${AN - 68}" height="${on ? 118 : 88}" rx="22" fill="${on ? MORADO : '#f3eff5'}"/><circle cx="${x + 50}" cy="${y + (on ? 59 : 44)}" r="19" fill="none" stroke="${on ? '#fff' : '#b9aebf'}" stroke-width="5"/>${on ? `<circle cx="${x + 50}" cy="${y + 59}" r="10" fill="#fff"/>` : ''}${t(x + 92, y + (on ? 76 : 56), on ? 50 : 33, txt, { w: on ? 700 : 400, c: on ? '#fff' : GRIS })}`; };
  const campo = (k, txt) => { const y = Y + 144 + k * 92; return `<rect x="${X[1] + 34}" y="${y}" width="${AN - 68}" height="76" rx="18" fill="#fff" stroke="#cfc5d4" stroke-width="4"/>${t(X[1] + 62, y + 50, 35, txt, { w: 600 })}`; };
  const cx = X[2] + AN / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${MORADO}"/><circle cx="1440" cy="20" r="210" fill="#7d2b90"/><circle cx="30" cy="990" r="190" fill="#7d2b90"/>
  ${t(W / 2, 108, 68, 'Paga con tu Yape en 3 pasos', { w: 700, c: '#fff', a: 'middle' })}
  ${paso(0, 'Abre el link')}${t(X[0] + 36, Y + 166, 33, 'y elige <tspan font-weight="700">Yape</tspan>')}
  ${opcion(0, 'Tarjeta')}${opcion(1, 'Efectivo')}${opcion(2, 'Banco')}${opcion(3, 'Yape', true)}
  <path d="M${X[0] + 348} ${Y + 560} l0 66 l17 -15 l12 27 l15 -7 l-12 -26 l23 -2 z" fill="${VERDE}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
  ${paso(1, 'Pon tus datos')}${campo(0, 'Nombre')}${campo(1, 'Apellido')}${campo(2, 'DNI')}${campo(3, 'Correo')}
  <rect x="${X[1] + 34}" y="${Y + 532}" width="${AN - 68}" height="92" rx="22" fill="#1f78e6"/>${t(X[1] + AN / 2, Y + 590, 35, 'Confirmar pago', { w: 700, c: '#fff', a: 'middle' })}
  ${paso(2, 'Aprueba')}${t(cx, Y + 166, 33, 'en tu app <tspan font-weight="700">Yape</tspan>', { a: 'middle' })}
  <rect x="${cx - 118}" y="${Y + 196}" width="236" height="330" rx="34" fill="${MORADO}"/><rect x="${cx - 98}" y="${Y + 222}" width="196" height="278" rx="18" fill="#fff"/>
  <circle cx="${cx}" cy="${Y + 300}" r="46" fill="${VERDE}"/><path d="M${cx - 21} ${Y + 301} l15 16 l28 -32" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  ${t(cx, Y + 396, 29, 'Pagas', { c: GRIS, a: 'middle' })}${t(cx, Y + 446, 39, soles(pen), { w: 700, a: 'middle' })}
  ${t(cx, Y + 582, 34, 'Tu guía te llega sola', { w: 700, a: 'middle' })}${t(cx, Y + 624, 32, 'a este chat', { a: 'middle' })}
  ${sigue(506.5)}${sigue(993.5)}
  <rect x="32" y="852" width="1436" height="76" rx="30" fill="${VERDE}"/>
  ${t(W / 2, 903, 38, 'Sin comisión para ti · Nunca te pedimos tu clave', { w: 700, c: '#fff', a: 'middle' })}
  ${t(W / 2, 972, 31, 'Ábrelo en el celular donde tienes tu Yape · Novika', { c: '#eed9f3', a: 'middle' })}
  </svg>`;
}
const render = (pen) => pintar(svg(pen));
const url = (pen) => guardar(svg(pen));
// true = salió. Si falla, el método va igual en el texto
async function enviar(phone, flow, pen) {
  try { return await flow.enviarImagen(phone, url(pen), 'Así pagas con tu Yape 👆'); } catch (e) { console.error('[YAPE] Sin imagen de pasos:', e.message); return false; }
}
module.exports = { svg, render, url, enviar };
