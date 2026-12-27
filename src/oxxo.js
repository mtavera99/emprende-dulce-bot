// 27-dic (pedido del dueño): pagos en OXXO con el ticket en la mano. OXXO le avisa a Whop hasta 1 día hábil después.
// El pedido queda POR_ACREDITAR: cuenta como venta del día en que llegó el ticket (pagadoAt), marcado "pendiente de acreditación".
// Cuando Whop avisa (o el dueño lo confirma) ese mismo pedido queda acreditado CON LA FECHA DEL PAGO, sin duplicarse.
// Si se descarta, deja de contar.
const store = require('./store');

const ESTADO = 'POR_ACREDITAR';
const TASA_COP = () => Number(process.env.INTL_TASA_COP) || 3430;
const lista = () => store.todosLosPedidos().filter((o) => o.status === ESTADO);
const de = (phone, guia = null) => store.pedidosDeTelefono(phone).find((o) => o.status === ESTADO && (!guia || o.guia === guia)) || null;

// Fecha del ticket (DD/MM/AAAA HH:MM, como la devuelve la lectura) en ms. null = no se lee
function fechaTicket(v) {
  const m = String(v || '').match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (!m) return null;
  const h = String(v).match(/(\d{1,2}):(\d{2})/);
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1], h ? +h[1] : 12, h ? +h[2] : 0) + 6 * 3600e3; // hora del centro de México
  return Number.isFinite(t) && +m[2] <= 12 ? t : null;
}
// ¿El ticket se ve completo y válido? Lista vacía = se entrega la guía de una (decisión del dueño, 27-dic).
// Lo que falte o no cuadre queda escrito en el panel y la guía espera a Whop o al dueño.
function dudas(j, { precio, phone, ahora = Date.now() }) {
  const d = [], monto = Number(j.monto) || 0, codigo = String(j.referencia || '').replace(/\W/g, '').toUpperCase(), t = fechaTicket(j.fecha);
  if (j.estado !== 'exitosa') d.push('no se ve que diga pagado');
  if (!monto) d.push('no se lee el valor'); else if (monto < precio - 1) d.push(`⚠️ pagó $${monto} y la guía cuesta $${precio} MXN`);
  if (codigo.replace(/\D/g, '').length < 10) d.push('no se lee el código completo');
  else if (store.todosLosPedidos().some((o) => o.ticket && String(o.ticket).replace(/\W/g, '').toUpperCase() === codigo && o.phone !== phone)) d.push('⚠️ ese código ya lo usó otro cliente');
  // Los pagos de Whop en OXXO los cobra dLocal: otro nombre puede ser el pago de otra cosa
  if (!/d\W*local/i.test(String(j.beneficiario || ''))) d.push('no se ve que el cobro sea de D LOCAL (Whop)');
  if (!t) d.push('no se lee la fecha'); else if (t > ahora + 864e5 || t < ahora - 3 * 864e5) d.push(`⚠️ la fecha del ticket es ${j.fecha}`);
  if (!(store.getLead(phone) || {}).intlLinkAt) d.push('⚠️ nunca recibió el link de pago');
  return d;
}

// Anota el pago. Otra foto del mismo ticket solo actualiza el pedido.
function registrar(phone, { guia, mxn, montoUsd, url = null, referencia = null, pagadoAt = Date.now(), nota = '', entregado = false }) {
  const datos = { amount: Math.round(montoUsd * TASA_COP()), montoMxn: mxn, montoUsd, ...(url ? { comprobanteUrl: url } : {}), ...(referencia ? { ticket: referencia } : {}),
    notas: `Ticket de OXXO por $${mxn} MXN · guía ${guia}${nota ? ` · ${nota}` : ''}`, dudas: nota || null };
  const ya = de(phone, guia);
  if (ya) return store.actualizarPedido(ya.id, datos);
  const p = store.crearPedido(phone, { producto: 'guias', guia, paymentMethod: 'OXXO', moneda: 'USD', pais: 'MX', status: ESTADO, reference: null, pagadoAt, ...datos,
    ...(entregado ? { entregadoAt: Date.now() } : {}) });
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

// Ticket válido, o el dueño decide no esperar: se entrega la guía (enlace y PDF) y el pago sigue pendiente de acreditación
async function entregarYa(pedido, flow) {
  const a = require('./accesos').crear(pedido.phone, 'guias', 'completo', { manual: true, guia: pedido.guia });
  store.actualizarPedido(pedido.id, { entregadoAt: Date.now(), accesoToken: a.token });
  store.saveLead(pedido.phone, { status: 'PAGADO', accesoToken: a.token });
  const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
  const g = require('./guias/catalogo').get(pedido.guia), titulo = (g && g.titulo) || 'Guía Visual';
  await flow.decir(pedido.phone, `¡Gracias por tu compra! 🎉 Recibí tu ticket de *OXXO* por *$${pedido.montoMxn} MXN*.\n\nAquí tienes tu guía *${titulo}*.\n\n📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${host}/acceso/${a.token}\n\nTe la envío también en PDF por este chat 👇 Guarda tu ticket por si acaso.`);
  store.saveLead(pedido.phone, { step: 'ENTREGADO' });
  await flow.enviarDocumento(pedido.phone, { url: `${host}/d/${a.token}/guia`, nombre: `${titulo.replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, '').slice(0, 90)}.pdf`, caption: '📘 Tu guía completa' });
}

const textoRecibido = (mxn) => `¡Recibí tu ticket de *OXXO* por *$${mxn} MXN*! 🙌 Tu pago ya quedó anotado.\n\nOXXO nos avisa con algo de retraso, normalmente en 1 día hábil. Apenas se acredite, tu guía en PDF te llega sola a este chat. Guarda tu ticket; no tienes que enviar nada más.`;

module.exports = { dudas, ESTADO, lista, de, registrar, acreditar, entregarYa, textoRecibido };
