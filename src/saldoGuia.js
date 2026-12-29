// 28-dic, caso real: pagó 20.000 de los 24.900 de Apicultura, se le entregó y a los 3 minutos se le ofreció Gallinas. El comprobante de los
// 5.000 que faltaban y su "Ok" se tomaron como la compra de Gallinas, y terminó recibiendo una guía que no pidió.
//   · Guía entregada con un pago menor: se anota el saldo, no se le ofrece otra guía y el comprobante del resto completa ESA compra.
//   · "Ok" solo acepta la 2.ª guía si lo último que dijo el bot fue la oferta.
//   · "Yo no pedí esa, compré la de abejas": vuelve a su guía y la recibe otra vez.
const ventas = require('./ventas');
const catalogo = require('./guias/catalogo');
const cambio = require('./cambioProducto');

const VALE_MS = 7 * 24 * 3600e3;

// Lo que quedó faltando al entregar, o null si pagó completo (se perdonan 500 pesos)
function alEntregar(lead, pedido, guia) {
  if (!pedido || !guia || !lead || lead.producto !== 'guias' || lead.guia !== guia || lead.aporte || pedido.aporte) return null;
  if (pedido.montoMxn || (pedido.moneda && pedido.moneda !== 'COP')) return null;
  // Pagar el precio con descuento, o el que una persona le escribió en el chat ("te la dejo en 24.900"), es pago completo
  const g = catalogo.get(guia), pagado = Number(pedido.amount) || 0;
  const falta = (require('./combo').activo(lead) ? ventas.precioDe(lead) : Math.min(ventas.precioDe(lead), (g && catalogo.precioDescuento(g)) || Infinity)) - pagado;
  const loOfrecio = (require('./store').obtenerConversacion(lead.phone || pedido.phone).messages || []).some((m) => m.from === 'operador' && String(m.text || '').replace(/\D/g, ' ').replace(/(\d) (?=\d{3}\b)/g, '$1').split(' ').includes(String(pagado)));
  if (loOfrecio) return null;
  return pagado > 0 && falta > 500 ? { guia, pedidoId: pedido.id, pagado, falta, at: Date.now() } : null;
}
function abierto(lead) {
  const s = lead && lead.saldoGuia;
  return s && !s.completadoAt && Date.now() - (s.at || 0) < VALE_MS ? s : null;
}
// ¿El valor del comprobante es el resto? (acepta redondeos: debía 4.900 y mandó 5.000)
const esElResto = (s, monto) => Number(monto) >= s.falta - 500 && Number(monto) <= s.falta + 2000;

// ¿Lo último que dijo el bot fue la oferta de la 2.ª guía, o una pregunta sobre ella?
function ofertaEnPantalla(lead, ultimo) {
  const t = (ultimo && ultimo.text) || '', of = lead && lead.oferta2;
  if (!of || !/\?/.test(t)) return false;
  const g = catalogo.get(of.slug);
  return /¿La agregas\?/.test(t) || (!!g && t.includes(g.titulo)) || (Number(of.precio) > 0 && t.includes(ventas.cop(of.precio)));
}

const NO_ERA = /\b(no (te |le |les |se |lo |la )*(estoy pidiendo|estaba pidiendo|pedi|pido|compre|pague|era|he pedido|he comprado)|(esa|esta|ese|este) no (es|era)|equivoc\w*|la que no (es|era))\b/;
const YA_COMPRO = /\b(compre|pague|pedi|he comprado|he pagado|estoy pidiendo|envie|mande)\b/;
const PREGUNTA = /[?¿]|\b(cuanto|precio|ahora quiero|tambien quiero|quisiera)\b/;

// Las guías que tiene y nombra en el mensaje (tolera "avejas")
function suyasNombradas(texto, suyas) {
  const pal = ventas.normalizar(texto).split(' ').filter((w) => w.length >= 4);
  return suyas.filter((s) => {
    const g = catalogo.get(s);
    if (!g) return false;
    if (cambio.nombrados(texto).has(`guias:${s}`)) return true;
    const alias = Object.keys(catalogo.ALIAS).filter((a) => catalogo.ALIAS[a] === (g.base || g.slug));
    return pal.some((w) => alias.some((a) => a.length >= 5 && cambio.parecida(w, a)));
  });
}
// ¿Dice que la guía de la que se le habla (o la que recibió) no es la suya? Devuelve la que sí compró
function reclamaOtra(texto, lead, suyas) {
  if (!lead || lead.producto !== 'guias' || !suyas.length) return null;
  const n = ventas.normalizar(texto), noEra = NO_ERA.test(n);
  if (n.length > 200 || (!noEra && (!YA_COMPRO.test(n) || PREGUNTA.test(texto) || PREGUNTA.test(n)))) return null;
  if (ventas.esNoAbre(texto) || ventas.esSoporteDescarga(texto)) return null;
  const enOferta = !suyas.includes(lead.guia) && !!lead.oferta2 && lead.oferta2.slug === lead.guia;
  if (!enOferta && suyas.length < 2) return null;
  const hits = suyasNombradas(texto, suyas);
  if (noEra && suyas.length > 1 && !enOferta) { // recibió dos: la suya es la que nombra y no niega
    const quedan = hits.filter((s) => !niega(n, s));
    return quedan.length === 1 ? quedan[0] : hits.length === 1 && suyas.length === 2 && niega(n, hits[0]) ? suyas.find((s) => s !== hits[0]) : null;
  }
  if (hits.length === 1) return hits[0];
  return !hits.length && enOferta && noEra && suyas.includes(lead.guiaAnterior) ? lead.guiaAnterior : null;
}
// "no te compré guía de gallinas": la guía nombrada va justo después de la negación
function niega(n, slug) {
  const m = n.match(NO_ERA);
  return !!m && suyasNombradas(n.slice(m.index, m.index + m[0].length + 45), [slug]).length > 0;
}

module.exports = { alEntregar, abierto, esElResto, ofertaEnPantalla, reclamaOtra };
