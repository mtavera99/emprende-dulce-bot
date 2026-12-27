// 27-dic (pedido del dueño): pagos en OXXO con el ticket en la mano. OXXO le avisa a Whop hasta 1 día hábil después.
// El pedido queda POR_ACREDITAR: cuenta como venta del día en que llegó el ticket (pagadoAt), marcado "pendiente de acreditación".
// Cuando Whop avisa (o el dueño lo confirma) ese mismo pedido queda acreditado CON LA FECHA DEL PAGO, sin duplicarse.
// Si se descarta, deja de contar.
const store = require('./store');

const ESTADO = 'POR_ACREDITAR';
const TASA_COP = () => Number(process.env.INTL_TASA_COP) || 3430;
const lista = () => store.todosLosPedidos().filter((o) => o.status === ESTADO);
const de = (phone, guia = null) => store.pedidosDeTelefono(phone).find((o) => o.status === ESTADO && (!guia || o.guia === guia)) || null;

// Anota el pago. Otra foto del mismo ticket solo actualiza el pedido.
function registrar(phone, { guia, mxn, montoUsd, url = null, referencia = null, pagadoAt = Date.now(), nota = '', entregado = false }) {
  const datos = { amount: Math.round(montoUsd * TASA_COP()), montoMxn: mxn, montoUsd, ...(url ? { comprobanteUrl: url } : {}), ...(referencia ? { ticket: referencia } : {}) };
  const ya = de(phone, guia);
  if (ya) return store.actualizarPedido(ya.id, datos);
  const p = store.crearPedido(phone, { producto: 'guias', guia, paymentMethod: 'OXXO', moneda: 'USD', pais: 'MX', status: ESTADO, reference: null, pagadoAt, ...datos,
    ...(entregado ? { entregadoAt: Date.now() } : {}),
    notas: `Ticket de OXXO por $${mxn} MXN · guía ${guia}${nota ? ` · ${nota}` : ''}` });
  if (entregado) store.saveLead(phone, { status: 'PAGADO' });
  return p;
}

// Entró la plata: el mismo pedido queda acreditado, con la fecha del pago. Si la guía no se había entregado, se entrega.
async function acreditar(pedido, flow, { reference = null, amount = null, montoUsd = null, aprobadoPor = 'operador', whopId = null } = {}) {
  store.aprobarPedido(pedido.id, { reference: reference || pedido.ticket || 'OXXO', aprobadoPor });
  const p = store.actualizarPedido(pedido.id, { verifiedAt: pedido.pagadoAt || pedido.createdAt, acreditadoAt: Date.now(),
    ...(amount ? { amount } : {}), ...(montoUsd ? { montoUsd } : {}), ...(whopId ? { whopId } : {}) });
  if (!p.entregadoAt) await flow.enviarEntregaProducto(p.phone, store.getSettings(), { pedidoId: p.id, producto: 'guias', sinUpsell: true });
  else require('./metaCapi').sendPurchase({ phone: p.phone, pedido: p, lead: store.getLead(p.phone) || {}, producto: 'guias' }).catch(() => {});
  return store.obtenerPedido(p.id);
}

// El dueño decide no esperar: se entrega la guía y el pago sigue pendiente de acreditación
async function entregarYa(pedido, flow) {
  const a = require('./accesos').crear(pedido.phone, 'guias', 'completo', { manual: true, guia: pedido.guia });
  store.actualizarPedido(pedido.id, { entregadoAt: Date.now(), accesoToken: a.token });
  store.saveLead(pedido.phone, { status: 'PAGADO', accesoToken: a.token });
  const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
  await flow.decir(pedido.phone, `¡Gracias por tu compra! 🙌 Ya vi tu ticket de OXXO. El aviso del pago tarda, pero no te hacemos esperar: este es tu enlace personal para descargar tu guía. Guárdalo, es solo tuyo y no vence:\n\n${host}/acceso/${a.token}`);
}

const textoRecibido = (mxn) => `¡Recibí tu ticket de *OXXO* por *$${mxn} MXN*! 🙌 Tu pago ya quedó anotado.\n\nOXXO nos avisa con algo de retraso, normalmente en 1 día hábil. Apenas se acredite, tu guía en PDF te llega sola a este chat. Guarda tu ticket; no tienes que enviar nada más.`;

module.exports = { ESTADO, lista, de, registrar, acreditar, entregarYa, textoRecibido };
