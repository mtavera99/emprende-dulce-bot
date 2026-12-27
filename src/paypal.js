// PayPal (27-dic, pedido del dueño): botón de pago clásico con el ID de comercio de la cuenta, sin llaves de API.
// El cliente recibe un enlace corto (/pp/<token>) que abre el cobro con el valor exacto. Cuando PayPal lo aprueba avisa a
// POST /webhooks/paypal (IPN); se le pregunta a PayPal si el aviso es suyo y, si cuadran cuenta, moneda y valor, se entrega solo.
// Se enciende con el ID de comercio en el panel (Configuración) o en PAYPAL_COMERCIO. Vacío = apagado.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const COBRO = 'https://www.paypal.com/cgi-bin/webscr';
const VERIFICAR = 'https://ipnpb.paypal.com/cgi-bin/webscr';
const MONEDAS = { USD: 'US$', MXN: '$' };

function comercio() {
  const s = require('./store').getSettings() || {};
  const id = String(s.paypalComercio || process.env.PAYPAL_COMERCIO || '').trim().toUpperCase();
  return comercioValido(id) ? id : '';
}
function comercioValido(id) { return /^[A-Z0-9]{13}$/.test(String(id || '')); }
function listo() { return !!comercio(); }

// Cobros creados: token → { phone, producto, guia, plan, monto, moneda, cop, titulo, at, pagado }
const archivo = () => path.join(require('./store').dataDir(), 'paypal.json');
function leer() { try { return JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (_) { return {}; } }
function guardar(t) { fs.writeFileSync(archivo() + '.tmp', JSON.stringify(t)); fs.renameSync(archivo() + '.tmp', archivo()); }

// PayPal no cobra en pesos colombianos: se pasa a dólares con la misma tasa de los demás pagos del exterior
function usdDe(cop) { return +(Number(cop) / (Number(process.env.INTL_TASA_COP) || 3430)).toFixed(2); }
function texto(c) { return c.moneda === 'MXN' ? `$${c.monto} MXN` : `US$${Number(c.monto).toFixed(2)}`; }

// Cobro para este cliente. Si ya tiene uno igual sin pagar, se le repite el mismo enlace.
function crear(phone, d) {
  if (!listo()) return null;
  const t = leer(), limite = Date.now() - 60 * 24 * 3600e3;
  for (const k of Object.keys(t)) if (!t[k].pagado && t[k].at < limite) delete t[k];
  const igual = Object.keys(t).find((k) => { const c = t[k]; return !c.pagado && c.phone === String(phone) && c.producto === d.producto && (c.guia || null) === (d.guia || null) && (c.plan || null) === (d.plan || null) && c.monto === d.monto && c.moneda === d.moneda; });
  const token = igual || crypto.randomBytes(8).toString('hex');
  t[token] = { ...d, phone: String(phone), at: Date.now() };
  guardar(t);
  return { token, url: `${require('./ventas').host()}/pp/${token}`, monto: d.monto, moneda: d.moneda, texto: texto(d) };
}

function urlCobro(token, c) {
  const host = require('./ventas').host(), wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
  const q = new URLSearchParams({ cmd: '_xclick', business: comercio(), item_name: String(c.titulo || 'Guía en PDF').slice(0, 120), amount: Number(c.monto).toFixed(2),
    currency_code: c.moneda, no_shipping: '1', no_note: '1', charset: 'utf-8', custom: token, invoice: `NOV-${token}`, notify_url: `${host}/webhooks/paypal`,
    ...(c.moneda === 'MXN' ? { lc: 'MX' } : {}), ...(wa ? { return: `https://wa.me/${wa}?text=${encodeURIComponent('Ya pagué ✅')}` } : {}) });
  return `${COBRO}?${q}`;
}

// ¿El aviso lo mandó PayPal? Se le devuelve tal cual y contesta VERIFIED o INVALID. Si no responde, lanza error (PayPal reintenta).
async function esDePaypal(raw) {
  const r = await fetch(VERIFICAR, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Node-IPN-Verification' },
    body: `cmd=_notify-validate&${raw}`, signal: AbortSignal.timeout(15000) });
  const t = (await r.text()).trim();
  if (t !== 'VERIFIED' && t !== 'INVALID') throw new Error(`PayPal no confirmó el aviso (HTTP ${r.status})`);
  return t === 'VERIFIED';
}

// Aviso ya verificado: cuadra y entrega, o deja el chat para una persona. Devuelve qué hizo (para los registros y las pruebas).
async function procesar(ev, flow) {
  const store = require('./store');
  const token = String(ev.custom || ''), t = leer(), c = t[token];
  if (!c) return 'sin cobro';
  const estado = String(ev.payment_status || '');
  if (String(ev.receiver_id || '').toUpperCase() !== comercio()) return 'otra cuenta';
  if (estado === 'Refunded' || estado === 'Reversed') { store.marcarAtendido(c.phone, false); return 'devolución'; }
  if (c.pagado) return 'repetido';
  if (estado === 'Pending') {
    if (!c.avisoPendiente) {
      c.avisoPendiente = true; guardar(t);
      store.marcarAtendido(c.phone, false);
      await flow.decir(c.phone, 'Recibimos tu pago con PayPal 🙌 PayPal todavía lo está revisando. Apenas lo apruebe te llega tu compra por este chat, no tienes que hacer nada más.');
    }
    return 'en revisión';
  }
  if (estado !== 'Completed') return `estado ${estado || 'vacío'}`;
  const monto = Number(ev.mc_gross) || 0;
  if (ev.mc_currency !== c.moneda || monto < Number(c.monto) - 0.01) {
    store.marcarAtendido(c.phone, false);
    console.warn(`[PAYPAL] El valor no cuadra: llegó ${monto} ${ev.mc_currency} y eran ${c.monto} ${c.moneda} (${token}).`);
    return 'no cuadra';
  }
  const ref = `PP-${ev.txn_id}`;
  c.pagado = ref; guardar(t); // antes de entregar: un aviso repetido no entrega dos veces
  const lead = store.getLead(c.phone) || {};
  const usd = c.moneda === 'MXN' ? +(c.monto / require('./internacional').PAISES['52'].porUsd).toFixed(2) : Number(c.monto);
  const datos = { producto: c.producto, amount: c.cop || Math.round(usd * (Number(process.env.INTL_TASA_COP) || 3430)), paymentMethod: 'PAYPAL', reference: ref,
    ...(c.guia ? { guia: c.guia } : {}), ...(c.plan ? { plan: c.plan } : {}), ...(c.cop ? {} : { moneda: 'USD', montoUsd: usd, ...(c.moneda === 'MXN' ? { montoMxn: c.monto } : {}) }),
    notas: `PayPal ${texto(c)}${c.guia ? ` · guía ${c.guia}` : ''}` };
  // Si ya se le entregó por la captura del mismo pago, solo queda anotado
  const ya = store.pedidosDeTelefono(c.phone).find((o) => ['VERIFICADO', 'ENTREGADO'].includes(o.status) && o.producto === c.producto && (o.guia || null) === (c.guia || null) && (o.plan || null) === (c.plan || null) && Date.now() - (o.verifiedAt || o.createdAt) < 48 * 3600e3);
  if (ya) { store.actualizarPedido(ya.id, { notas: `${ya.notas || ''} · También confirmado por PayPal (${ref})` }); return 'ya entregado'; }
  store.saveLead(c.phone, { producto: c.producto, productoFijado: true, ...(c.guia ? { guia: c.guia } : {}), ...(c.plan ? { plan: c.plan } : {}) });
  const ped = store.crearPedido(c.phone, datos);
  store.aprobarPedido(ped.id, { reference: ref, aprobadoPor: 'paypal' });
  await flow.enviarEntregaProducto(c.phone, store.getSettings(), { pedidoId: ped.id, producto: c.producto, ...(c.plan ? { plan: c.plan } : {}), ...(lead.intl ? { sinUpsell: true } : {}) });
  console.log(`[PAYPAL] ✅ Venta ${ped.id} por ${texto(c)} entregada.`);
  return 'entregado';
}

function montar(app, flow) {
  app.get('/pp/:token', (req, res) => {
    const c = leer()[req.params.token];
    const wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
    if (!c || c.pagado || !listo()) return res.redirect(wa ? `https://wa.me/${wa}` : '/');
    res.set('Cache-Control', 'no-store').redirect(urlCobro(req.params.token, c));
  });
  let cola = Promise.resolve(); // de a uno: dos avisos del mismo pago no se cruzan
  app.post('/webhooks/paypal', (req, res) => {
    const raw = req.rawBody ? req.rawBody.toString('latin1') : '';
    if (!raw || !listo()) return res.status(400).send('vacío');
    cola = cola.then(async () => {
      if (!(await esDePaypal(raw))) { console.warn('[PAYPAL] Aviso que no es de PayPal, se ignora.'); return res.status(200).end(); }
      res.status(200).end();
      const r = await procesar(req.body || {}, flow);
      console.log('[PAYPAL] Aviso:', req.body && req.body.payment_status, '→', r);
    }).catch((e) => { console.error('[PAYPAL] Error con el aviso:', e.message); if (!res.headersSent) res.status(503).end(); });
  });
}

// "¿Reciben PayPal?", "por paypal", "peipal"
function pide(t) { return /\b(pay ?pal|paipal|peipal|pey ?pal|paypol)\b/.test(require('./ventas').normalizar(t)); }

module.exports = { comercio, comercioValido, listo, crear, urlCobro, esDePaypal, procesar, montar, pide, usdDe, texto, MONEDAS };
