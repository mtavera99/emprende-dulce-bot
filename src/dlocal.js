// dLocal Go (31-dic, aprobado por el dueño): cobro en soles a Perú con Yape, PagoEfectivo (código), transferencia o tarjeta en un solo link.
// Las llaves solo se pueden usar con la página registrada en la cuenta (si no, la bloquean): por eso el cliente va directo a la página
// de dLocal, sin una página nuestra en medio, y al terminar vuelve al sitio de Novika. La confirmación entra por POST /webhooks/dlocal.
// DLOCALGO_API_KEY y DLOCALGO_SECRET_KEY (solo en Render) permiten probar; con DLOCALGO_PE=1 lo reciben los clientes. Apagado, todo sigue por Whop.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fetchReintento } = require('./reintento');
const { nombrePersona } = require('./oxxoPagina');

const API = () => (process.env.DLOCALGO_API_URL || 'https://api.dlocalgo.com').replace(/\/$/, '');
const llave = () => String(process.env.DLOCALGO_API_KEY || '').trim();
const secreto = () => String(process.env.DLOCALGO_SECRET_KEY || '').trim();
const sitio = () => process.env.DLOCALGO_SITIO || 'https://mtavera99.github.io/novika-guias/';
const cab = () => ({ Authorization: `Bearer ${llave()}:${secreto()}`, 'Content-Type': 'application/json' });
function conLlaves() { return !!(llave() && secreto()); }
function listo() { return conLlaves() && process.env.DLOCALGO_PE === '1'; }
const DIAS = 3; // lo que dura el link
const REPITE = 2 * 24 * 3600e3; // con la misma guía y el mismo precio se repite el mismo link

// id del pago en dLocal → { phone, guia, pen, titulo, url, at, pagado, estado, medio, prueba }
const archivo = () => path.join(require('./store').dataDir(), 'dlocal_pagos.json');
function leer() { try { return JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (_) { return {}; } }
function guardar(t) { fs.writeFileSync(archivo() + '.tmp', JSON.stringify(t)); fs.renameSync(archivo() + '.tmp', archivo()); }
function cambiar(id, d) { const t = leer(); if (!t[id]) return null; Object.assign(t[id], d); guardar(t); return t[id]; }

async function crear(phone, { guia, pen, titulo, nombre = '', prueba = false }) {
  if (prueba ? !conLlaves() : !listo()) return null;
  const igual = !prueba && Object.values(leer()).find((c) => !c.prueba && !c.pagado && c.phone === String(phone) && c.guia === guia && c.pen === pen
    && c.at > Date.now() - REPITE && !/EXPIRED|CANCELLED|REJECTED/.test(c.estado || ''));
  if (igual) return igual;
  const nom = nombrePersona(nombre);
  const res = await fetchReintento(`${API()}/v1/payments`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({
      currency: 'PEN', amount: pen, country: 'PE', order_id: `NVK-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
      description: `Guía ${titulo} (PDF)`.slice(0, 100), ...(nom ? { payer: { name: nom } } : {}), // DNI y correo los escribe el cliente en la página de dLocal
      success_url: sitio(), back_url: sitio(), notification_url: `${require('./ventas').host()}/webhooks/dlocal`, expiration_type: 'DAYS', expiration_value: DIAS
    })
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok || !p.id || !/^https:\/\//.test(p.redirect_url || '')) throw new Error(`dLocal HTTP ${res.status}: ${JSON.stringify(p).slice(0, 200)}`);
  const t = leer(), limite = Date.now() - 60 * 24 * 3600e3;
  for (const k of Object.keys(t)) if (t[k].at < limite) delete t[k];
  t[p.id] = { phone: prueba ? '' : String(phone), guia, pen, titulo, url: p.redirect_url, at: Date.now(), ...(prueba ? { prueba: true } : {}) };
  guardar(t);
  return t[p.id];
}

// La firma es HMAC-SHA256(llave + cuerpo exacto, secreto)
function firmaValida(raw, cabecera) {
  const m = /Signature:\s*([a-f0-9]{64})/i.exec(String(cabecera || ''));
  if (!m || !raw || !conLlaves()) return false;
  const e = crypto.createHmac('sha256', secreto()).update(llave()).update(raw).digest();
  return crypto.timingSafeEqual(e, Buffer.from(m[1], 'hex'));
}

async function consultar(id) {
  const r = await fetchReintento(`${API()}/v1/payments/${encodeURIComponent(id)}`, { headers: cab() });
  if (!r.ok) throw new Error(`dLocal HTTP ${r.status} al consultar ${id}`);
  return r.json();
}

// Aviso con firma buena: se le pregunta a dLocal el estado real y, si está pagado y cuadra, se entrega. Devuelve qué hizo.
async function procesar(id, flow) {
  const c = leer()[id];
  if (!c) return 'sin cobro';
  if (c.pagado) return 'repetido';
  const p = await consultar(id), store = require('./store'), intl = require('./internacional');
  cambiar(id, { estado: p.status, detalle: p.status_detail || null, medio: p.payment_method_type || null });
  if (p.status !== 'PAID') return `estado ${p.status}`;
  if (c.prueba) { cambiar(id, { pagado: Date.now() }); return 'prueba pagada'; }
  if (p.currency !== 'PEN' || !(Number(p.amount) >= c.pen - 0.01)) {
    store.marcarAtendido(c.phone, false);
    console.warn(`[DLOCAL] El valor no cuadra: ${p.amount} ${p.currency} y eran ${c.pen} PEN (${id}).`);
    return 'no cuadra';
  }
  cambiar(id, { pagado: Date.now() }); // antes de entregar: un aviso repetido no entrega dos veces
  const soles = `S/ ${Number(c.pen).toFixed(2)}`;
  const ya = store.pedidosDeTelefono(c.phone).find((o) => ['VERIFICADO', 'ENTREGADO'].includes(o.status) && o.producto === 'guias' && o.guia === c.guia && Date.now() - (o.verifiedAt || o.createdAt) < 48 * 3600e3);
  if (ya) { store.actualizarPedido(ya.id, { notas: `${ya.notas || ''} · También confirmado por dLocal (${id})` }); return 'ya entregado'; }
  const montoUsd = +(c.pen / intl.PAISES['51'].porUsd).toFixed(2);
  store.saveLead(c.phone, { producto: 'guias', productoFijado: true, intl: true, pais: 'PE', guia: c.guia });
  const ped = store.crearPedido(c.phone, { producto: 'guias', guia: c.guia, amount: Math.round(montoUsd * (Number(process.env.INTL_TASA_COP) || 3430)), paymentMethod: 'DLOCAL',
    reference: id, moneda: 'USD', montoUsd, pais: 'PE', notas: `dLocal Go ${soles} (US$${montoUsd.toFixed(2)})${p.payment_method_type ? ` · ${p.payment_method_type}` : ''} · guía ${c.guia}` });
  store.aprobarPedido(ped.id, { reference: id, aprobadoPor: 'dlocal' });
  await flow.enviarEntregaProducto(c.phone, store.getSettings(), { pedidoId: ped.id, producto: 'guias', sinUpsell: true });
  console.log(`[DLOCAL] ✅ Venta ${ped.id} por ${soles} entregada.`);
  return 'entregado';
}

function montar(app, flow, authPanel) {
  let cola = Promise.resolve(); // de a uno: dos avisos del mismo pago no se cruzan
  app.post('/webhooks/dlocal', (req, res) => {
    if (!firmaValida(req.rawBody, req.headers.authorization)) { console.warn('[DLOCAL] Aviso con firma inválida'); return res.status(401).send('firma'); }
    const id = String((req.body || {}).payment_id || '');
    cola = cola.then(async () => { const r = await procesar(id, flow); console.log(`[DLOCAL] Aviso ${id} → ${r}`); res.status(200).send('ok'); })
      .catch((e) => { console.error('[DLOCAL] Error con el aviso:', e.message); if (!res.headersSent) res.status(503).end(); }); // dLocal lo repite cada 10 minutos
  });
  // Link de prueba sin cliente (panel): confirma que las llaves sirven. No le escribe a nadie.
  app.post('/api/dlocal-prueba', authPanel, async (req, res) => {
    const b = { ...req.query, ...(req.body || {}) }, g = require('./guias/catalogo').get(b.guia);
    if (!conLlaves() || !g || !(Number(b.pen) >= 3)) return res.status(400).json({ ok: false, error: 'Faltan las llaves, la guía o el valor' });
    try { const c = await crear('', { guia: g.slug, pen: Number(b.pen), titulo: g.titulo, prueba: true }); res.json({ ok: true, url: c.url }); }
    catch (e) { res.status(502).json({ ok: false, error: e.message }); }
  });
  app.get('/api/dlocal-pagos', authPanel, (req, res) => {
    const l = Object.entries(leer()).map(([id, c]) => ({ id, tel: c.phone.slice(-4), guia: c.guia, pen: c.pen, at: c.at, estado: c.estado || 'CREATED', detalle: c.detalle, medio: c.medio, pagado: !!c.pagado, prueba: !!c.prueba }));
    res.json({ encendida: listo(), llaves: conLlaves(), total: l.length, pagados: l.filter((c) => c.pagado && !c.prueba).length, lista: l.sort((a, b) => b.at - a.at).slice(0, 60) });
  });
}

module.exports = { conLlaves, listo, crear, firmaValida, consultar, procesar, montar };
