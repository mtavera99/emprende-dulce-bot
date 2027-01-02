// 1-ene (pedido del dueño): imagen de pasos para pagar con Yape en el link de pago de Perú. Solo lleva el precio.
// Los campos son los que pide la página real (revisada el 1-ene): nombre, apellido, tipo y número de documento, correo y "Confirmar pago".
// 2-ene: después viene otra pantalla (vista en un cobro real): número de Yape, "Solicitar aprobación", y en la app "Aprobar compras". Por eso son 4.
// El mensaje no nombra al procesador (regla del dueño).
const { pintar, guardar } = require('./yapeNequi');
const W = 1500, H = 1000, MORADO = '#6b1f7c', VERDE = '#00b8a5', TINTA = '#2b1b33', GRIS = '#75697c';
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
function svg(pen) {
  const t = (x, y, s, txt, o = {}) => `<text x="${x}" y="${y}" font-family="Inter" font-size="${s}" font-weight="${o.w || 400}" fill="${o.c || TINTA}"${o.a ? ` text-anchor="${o.a}"` : ''}>${txt}</text>`;
  const AN = 348, X = [24, 392, 760, 1128], Y = 158, AL = 680, P = 24, IN = AN - 2 * P; // 4 pasos
  const paso = (i, a, b) => `<rect x="${X[i]}" y="${Y}" width="${AN}" height="${AL}" rx="32" fill="#fff"/><circle cx="${X[i] + 62}" cy="${Y + 68}" r="38" fill="${VERDE}"/>${t(X[i] + 62, Y + 85, 48, i + 1, { w: 700, c: '#fff', a: 'middle' })}${t(X[i] + 112, Y + 59, 35, a, { w: 700 })}${t(X[i] + 112, Y + 99, 35, b, { w: 700 })}`;
  const sigue = (x) => `<circle cx="${x}" cy="${Y + 330}" r="28" fill="${VERDE}" stroke="${MORADO}" stroke-width="6"/><path d="M${x - 11} ${Y + 330} h21 m-10 -10 l10 10 l-10 10" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  const opcion = (k, txt, on) => { const y = Y + 150 + k * 92, x = X[0] + P; return `<rect x="${x}" y="${y}" width="${IN}" height="${on ? 112 : 76}" rx="20" fill="${on ? MORADO : '#f3eff5'}"/><circle cx="${x + 42}" cy="${y + (on ? 56 : 38)}" r="17" fill="none" stroke="${on ? '#fff' : '#b9aebf'}" stroke-width="5"/>${on ? `<circle cx="${x + 42}" cy="${y + 56}" r="9" fill="#fff"/>` : ''}${t(x + 78, y + (on ? 73 : 50), on ? 48 : 32, txt, { w: on ? 700 : 400, c: on ? '#fff' : GRIS })}`; };
  const campo = (i, y, txt) => `<rect x="${X[i] + P}" y="${y}" width="${IN}" height="74" rx="18" fill="#fff" stroke="#cfc5d4" stroke-width="4"/>${t(X[i] + P + 24, y + 49, 34, txt, { w: 600 })}`;
  const boton = (i, y, a, b) => `<rect x="${X[i] + P}" y="${y}" width="${IN}" height="${b ? 118 : 92}" rx="22" fill="#1f78e6"/>${t(X[i] + AN / 2, y + (b ? 50 : 58), 35, a, { w: 700, c: '#fff', a: 'middle' })}${b ? t(X[i] + AN / 2, y + 92, 35, b, { w: 700, c: '#fff', a: 'middle' }) : ''}`;
  const c3 = X[2] + AN / 2, c4 = X[3] + AN / 2, mano = (x, y) => `<path d="M${x} ${y} l0 66 l17 -15 l12 27 l15 -7 l-12 -26 l23 -2 z" fill="${VERDE}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${MORADO}"/><circle cx="1440" cy="20" r="210" fill="#7d2b90"/><circle cx="30" cy="990" r="190" fill="#7d2b90"/>
  ${t(W / 2, 106, 68, 'Paga con tu Yape en 4 pasos', { w: 700, c: '#fff', a: 'middle' })}
  ${paso(0, 'Abre el link', 'y elige Yape')}${opcion(0, 'Tarjeta')}${opcion(1, 'Efectivo')}${opcion(2, 'Banco')}${opcion(3, 'Yape', true)}${mano(X[0] + 262, Y + 490)}
  ${t(X[0] + AN / 2, Y + 612, 29, 'En el celular donde', { c: GRIS, a: 'middle' })}${t(X[0] + AN / 2, Y + 648, 29, 'tienes tu Yape', { c: GRIS, a: 'middle' })}
  ${paso(1, 'Pon tus', 'datos')}${['Nombre', 'Apellido', 'DNI', 'Correo'].map((x, k) => campo(1, Y + 150 + k * 90, x)).join('')}${boton(1, Y + 530, 'Confirmar pago')}
  ${paso(2, 'Escribe tu', 'número')}${t(c3, Y + 180, 31, 'El celular de tu Yape', { c: GRIS, a: 'middle' })}${campo(2, Y + 206, '9•• ••• •••')}${boton(2, Y + 316, 'Solicitar', 'aprobación')}${mano(X[2] + 270, Y + 412)}
  ${t(c3, Y + 548, 30, 'Este paso es clave:', { w: 700, a: 'middle' })}${t(c3, Y + 588, 30, 'así te llega el', { a: 'middle' })}${t(c3, Y + 626, 30, 'cobro a tu Yape', { a: 'middle' })}
  ${paso(3, 'Aprueba', 'en tu app')}
  <rect x="${c4 - 130}" y="${Y + 144}" width="260" height="384" rx="34" fill="${MORADO}"/><rect x="${c4 - 112}" y="${Y + 166}" width="224" height="340" rx="18" fill="#fff"/>
  ${t(c4, Y + 210, 28, 'Entra a', { c: GRIS, a: 'middle' })}<rect x="${c4 - 102}" y="${Y + 226}" width="204" height="92" rx="16" fill="${VERDE}"/>${t(c4, Y + 264, 32, 'Aprobar', { w: 700, c: '#fff', a: 'middle' })}${t(c4, Y + 301, 32, 'compras', { w: 700, c: '#fff', a: 'middle' })}
  ${t(c4, Y + 366, 28, 'y aprueba', { c: GRIS, a: 'middle' })}${t(c4, Y + 414, 42, soles(pen), { w: 700, a: 'middle' })}<circle cx="${c4}" cy="${Y + 460}" r="28" fill="${VERDE}"/><path d="M${c4 - 13} ${Y + 461} l9 10 l17 -20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  ${t(c4, Y + 588, 30, 'Tu guía te llega', { w: 700, a: 'middle' })}${t(c4, Y + 626, 30, 'sola a este chat', { w: 700, a: 'middle' })}
  ${sigue(382)}${sigue(750)}${sigue(1118)}
  <rect x="24" y="862" width="1452" height="76" rx="30" fill="${VERDE}"/>
  ${t(W / 2, 913, 38, 'Sin comisión para ti · Nunca te pedimos tu clave', { w: 700, c: '#fff', a: 'middle' })}
  ${t(W / 2, 977, 30, 'Novika', { c: '#eed9f3', a: 'middle' })}
  </svg>`;
}
const render = (pen) => pintar(svg(pen));
const url = (pen) => guardar(svg(pen));
// true = salió. Si falla, el método va igual en el texto
async function enviar(phone, flow, pen) {
  try { return await flow.enviarImagen(phone, url(pen), 'Así pagas con tu Yape 👆'); } catch (e) { console.error('[YAPE] Sin imagen de pasos:', e.message); return false; }
}
module.exports = { svg, render, url, enviar };
