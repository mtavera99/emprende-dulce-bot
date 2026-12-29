// 29-dic, caso real: a un cliente se le habló de un combo de Vivero con Gallinas y enseguida se le escribió "el mayor descuento es de 24.900"
// sin decir qué incluía. Pagó creyendo que eran las dos guías y recibió una. Ahora el combo se arma en el panel: el mensaje nombra las dos
// guías y el precio total, y al verificar el pago se entregan las dos.
const catalogo = require('./guias/catalogo');

const VALE_MS = 7 * 24 * 3600e3, MIN = 10000, MAX = 200000;

function activo(lead) {
  const c = lead && lead.combo;
  return c && !c.entregadoAt && lead.producto === 'guias' && Array.isArray(c.guias) && c.guias.includes(lead.guia) && Date.now() - (c.at || 0) < VALE_MS ? c : null;
}
const titulos = (c) => c.guias.map((s) => (catalogo.get(s) || { titulo: s }).titulo);
const cop = (v) => require('./ventas').cop(v);
const nombres = (c) => titulos(c).map((t) => `*${t}*`).join(' y ');
const linea = (c) => `🎁 *Combo de 2 guías por ${cop(c.precio)} en total:*\n${titulos(c).map((t) => `✅ ${t}`).join('\n')}`;

// Lo que revisa el panel antes de mandarlo. tiene(slug) = el cliente ya compró esa guía
function crear(guias, precio, tiene = () => false) {
  const lista = [...new Set((guias || []).map((s) => String(s || '').trim()).filter(Boolean))];
  const valor = Math.round(Number(String(precio || '').replace(/\D/g, '')) || 0);
  if (lista.length !== 2) return { error: 'Elige dos guías distintas' };
  const g = lista.map((s) => catalogo.get(s));
  if (g.some((x) => !x || x.activa === false)) return { error: 'Una de las guías no está activa' };
  const ya = g.find((x) => tiene(x.slug));
  if (ya) return { error: `El cliente ya tiene ${ya.titulo}: véndele solo la otra` };
  if (valor < MIN || valor > MAX) return { error: 'El precio total debe estar entre 10.000 y 200.000 pesos' };
  return { combo: { guias: lista, precio: valor, at: Date.now() } };
}

const textoOferta = (c, cuentas) => `¡Listo! 🙌 Este es tu combo:\n\n${linea(c)}\n\nCon *un solo pago de ${cop(c.precio)}* te llegan las dos en PDF por este chat.\n\n${cuentas}\n\n_Toca el número para copiarlo._\n\nCuando hagas la transferencia, *envíame la captura del comprobante por aquí* 📲`;
const textoRecordatorio = (c) => `¡Hola! 🙌 Tu combo sigue guardado: ${nombres(c)}, las dos por *${cop(c.precio)}* en total.\n\nSi quieres llevarlo, escríbeme *CUENTAS* y te las paso, o mándame la captura si ya hiciste la transferencia.`;
const paraIA = (c) => `COMBO ACORDADO CON ESTE CLIENTE: ${titulos(c).join(' + ')}, las dos por ${cop(c.precio)} EN TOTAL, un solo pago. Con ese pago recibe las dos. No le des otro precio, no le cobres una aparte ni le digas que una persona le arma el combo: ya está armado.`;

module.exports = { activo, crear, linea, nombres, titulos, textoOferta, textoRecordatorio, paraIA };
