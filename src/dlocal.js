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

// 31-dic (pedido del dueño): el QR de PagoEfectivo (se paga con Yape o Plin) sale directo en el chat, sin que el cliente llene nada.
// Cada QR sirve para UN pago: se sacan por adelantado, a nombre del dueño (sus datos se escriben en el panel, nunca aquí), y cada cliente
// recibe uno distinto; así el aviso de dLocal dice qué chat pagó. Sin QR libres, sigue el link. La página de dLocal no deja sacarlos por API.
const DIAS_QR = 15;
function pagador() {
  const s = require('./store').getSettings() || {}, v = (k) => String(s[k] || '').trim();
  const d = { name: v('peNombre'), email: v('peCorreo'), document_type: v('peTipoDoc') || 'PASS', document: v('peDocumento').replace(/[\s.-]/g, '') };
  return d.name.split(/\s+/).length >= 2 && /^[^@\s]+@[^@\s]+\.\w+$/.test(d.email) && /^[A-Za-z0-9]{6,15}$/.test(d.document) ? d : null;
}
const carpetaQr = () => path.join(require('./store').dataDir(), 'qrpe');
const libre = (c, pen) => c.reserva && c.qr && !c.phone && !c.pagado && c.vence > Date.now() + 3 * 24 * 3600e3 && (pen === undefined || c.pen === pen);
function libres() { const r = {}; for (const c of Object.values(leer())) if (libre(c)) r[c.pen] = (r[c.pen] || 0) + 1; return r; }
function hayQr() { return listo() && Object.keys(libres()).length > 0; }
// QR para este cliente: repite el suyo si ya tiene uno con esa guía y ese precio; si no, toma el más antiguo que esté libre
function tomarQr(phone, { guia, pen, titulo }) {
  if (!listo()) return null;
  const t = leer(), ya = Object.values(t).find((c) => c.reserva && c.qr && c.phone === String(phone) && c.guia === guia && c.pen === pen && !c.pagado && c.vence > Date.now() + 3600e3);
  if (ya) return ya;
  const id = Object.keys(t).filter((k) => libre(t[k], pen)).sort((a, b) => t[a].at - t[b].at)[0];
  return id ? cambiar(id, { phone: String(phone), guia, titulo, dadoAt: Date.now() }) : null;
}
const urlQr = (c) => `${require('./ventas').host()}/qrpe/${c.qr}.png`;

// id del pago en dLocal → { phone, guia, pen, titulo, url, at, pagado, estado, medio, prueba }
const archivo = () => path.join(require('./store').dataDir(), 'dlocal_pagos.json');
function leer() { try { return JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (_) { return {}; } }
function guardar(t) { fs.writeFileSync(archivo() + '.tmp', JSON.stringify(t)); fs.renameSync(archivo() + '.tmp', archivo()); }
function cambiar(id, d) { const t = leer(); if (!t[id]) return null; Object.assign(t[id], d); guardar(t); return t[id]; }

async function crear(phone, { guia, pen, titulo, nombre = '', prueba = false }) {
  if (prueba ? !conLlaves() : !listo()) return null;
  const igual = !prueba && Object.values(leer()).find((c) => !c.prueba && !c.reserva && !c.deCliente && !c.pagado && c.phone === String(phone) && c.guia === guia && c.pen === pen
    && c.at > Date.now() - REPITE && !/EXPIRED|CANCELLED|REJECTED/.test(c.estado || ''));
  if (igual) return igual;
  const nom = nombrePersona(nombre);
  return await cobrar({ description: `Guía ${titulo} (PDF)`.slice(0, 100), ...(nom ? { payer: { name: nom } } : {}) }, DIAS, // DNI y correo los escribe el cliente en la página de dLocal
    { phone: prueba ? '' : String(phone), guia, pen, titulo, ...(prueba ? { prueba: true } : {}) });
}
// Cobro sin cliente, a nombre del dueño y solo con pago en efectivo: de su página se saca el QR y el código
async function reservar(pen) {
  const payer = pagador();
  if (!conLlaves() || !payer) throw new Error('Faltan las llaves o los datos del titular en el panel');
  return await cobrar({ description: 'Guía digital en PDF · Novika', payer, payment_type: 'VOUCHER' }, DIAS_QR, { phone: '', guia: '', pen, titulo: '', reserva: true });
}

// 1-ene: cobro con los datos que dio el cliente en el chat (qrPeru.js); de su página se saca el QR para mandárselo. Los datos no se guardan aquí.
async function crearConDatos(phone, { guia, pen, titulo, payer }) {
  return await cobrar({ description: `Guía ${titulo} (PDF)`.slice(0, 100), payer, payment_type: 'VOUCHER' }, DIAS_QR, { phone: String(phone), guia, pen, titulo, deCliente: true });
}
const cobro = (id) => leer()[id] || null;
function qrDe(phone, guia, pen) {
  return Object.values(leer()).filter((c) => c.deCliente && c.phone === String(phone) && c.guia === guia && c.pen === pen && !c.pagado && !/EXPIRED|CANCELLED|REJECTED/.test(c.estado || '') &&
    (c.vence ? c.vence > Date.now() + 3600e3 : c.at > Date.now() - 3 * 24 * 3600e3)).sort((a, b) => b.at - a.at)[0] || null;
}

async function cobrar(datos, dias, registro) {
  const res = await fetchReintento(`${API()}/v1/payments`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({
      currency: 'PEN', amount: registro.pen, country: 'PE', order_id: `NVK-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`, ...datos,
      success_url: sitio(), back_url: sitio(), notification_url: `${require('./ventas').host()}/webhooks/dlocal`, expiration_type: 'DAYS', expiration_value: dias
    })
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok || !p.id || !/^https:\/\//.test(p.redirect_url || '')) throw new Error(`dLocal HTTP ${res.status}: ${JSON.stringify(p).slice(0, 200)}`);
  const t = leer(), limite = Date.now() - 60 * 24 * 3600e3;
  for (const k of Object.keys(t)) if (t[k].at < limite) { if (t[k].qr) fs.rmSync(path.join(carpetaQr(), `${t[k].qr}.png`), { force: true }); delete t[k]; }
  t[p.id] = { ...registro, id: p.id, url: p.redirect_url, at: Date.now() };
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
  if (c.reserva && !c.phone) { cambiar(id, { pagado: Date.now() }); return 'QR sin cliente pagado'; }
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

// El cliente manda la captura o dice que ya pagó: se mira en dLocal de una, sin esperar el aviso. true = quedó entregado ahora
let cola = Promise.resolve(); // de a uno: dos avisos del mismo pago no se cruzan
async function revisar(phone, flow) {
  if (!conLlaves()) return false;
  const ids = Object.entries(leer()).filter(([, c]) => c.phone === String(phone) && !c.pagado && !c.prueba && c.at > Date.now() - 20 * 24 * 3600e3).map(([id]) => id).slice(-4);
  let ok = false;
  for (const id of ids) {
    const r = cola.then(() => procesar(id, flow)); cola = r.catch(() => {});
    try { if (/entregado/.test(await r)) ok = true; } catch (e) { console.error('[DLOCAL] No se pudo revisar', id, e.message); }
  }
  return ok;
}
// ¿Este cliente tiene un cobro de dLocal sin pagar?
function pendiente(phone) { return Object.values(leer()).some((c) => c.phone === String(phone) && !c.pagado && !c.prueba); }

function montar(app, flow, authPanel) {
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
  // QR por adelantado: 1) se crea el cobro, 2) en su página se saca el QR, 3) se sube la imagen con su código
  app.post('/api/dlocal-reserva', authPanel, async (req, res) => {
    const pen = Number(req.query.pen);
    if (!(pen >= 5 && pen <= 200)) return res.status(400).json({ ok: false, error: 'Falta el valor' });
    try { const c = await reservar(pen); res.json({ ok: true, id: c.id, url: c.url, pen }); } catch (e) { res.status(502).json({ ok: false, error: e.message }); }
  });
  app.post('/api/dlocal-qr/:id', authPanel, require('express').raw({ type: () => true, limit: '2mb' }), (req, res) => {
    const c = leer()[req.params.id], cip = String(req.query.cip || ''), vence = Number(req.query.vence);
    if (!c || !c.reserva || c.qr || !/^\d{6,12}$/.test(cip) || !(vence > Date.now()) || !Buffer.isBuffer(req.body) || req.body.slice(1, 4).toString() !== 'PNG') return res.status(400).json({ ok: false, error: 'Datos del QR incompletos' });
    if (Object.values(leer()).some((x) => x.cip === cip)) return res.status(400).json({ ok: false, error: 'Ese código ya está cargado' });
    const qr = crypto.randomBytes(12).toString('hex');
    fs.mkdirSync(carpetaQr(), { recursive: true }); fs.writeFileSync(path.join(carpetaQr(), `${qr}.png`), req.body);
    cambiar(req.params.id, { qr, cip, vence }); res.json({ ok: true, libres: libres() });
  });
  // QR sacado con los datos de un cliente: se sube desde su chat en el panel y el bot se lo manda
  app.post('/api/dlocal-qr-cliente/:id', authPanel, require('express').raw({ type: () => true, limit: '6mb' }), async (req, res) => {
    const c = leer()[req.params.id], cip = String(req.query.cip || '').replace(/\D/g, ''), b = req.body, v = String(req.query.vence || '');
    const jpg = Buffer.isBuffer(b) && b[0] === 0xff && b[1] === 0xd8, png = Buffer.isBuffer(b) && b.slice(1, 4).toString() === 'PNG';
    const vence = v ? (/^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(`${v}T23:59:00-05:00`) : Number(v)) : null;
    const mal = (error) => res.status(400).json({ ok: false, error });
    if (!c || !c.deCliente || !c.phone) return mal('Ese cobro no existe');
    if (c.pagado) return mal('Ese cobro ya está pagado');
    if (c.qr) return mal('Ese QR ya se envió');
    if (!jpg && !png) return mal('La imagen debe ser PNG o JPG');
    if (!/^\d{6,12}$/.test(cip)) return mal('Revisa el código de PagoEfectivo');
    if (v && !(vence > Date.now())) return mal('Revisa la fecha en que vence');
    if (Object.values(leer()).some((x) => x.cip === cip)) return mal('Ese código ya está cargado');
    try {
      const qr = crypto.randomBytes(12).toString('hex');
      fs.mkdirSync(carpetaQr(), { recursive: true }); fs.writeFileSync(path.join(carpetaQr(), `${qr}.png`), b);
      const imagen = await require('./qrPeru').enviar(c.phone, flow, cambiar(req.params.id, { qr, cip, vence, dadoAt: Date.now() }));
      res.json({ ok: true, imagen: !!imagen });
    } catch (e) { console.error('[DLOCAL] No se pudo enviar el QR:', e.message); res.status(502).json({ ok: false, error: 'No se pudo enviar. Revisa el chat.' }); }
  });
  app.get('/qrpe/:archivo', (req, res) => {
    const m = /^([a-f0-9]{24})\.png$/.exec(req.params.archivo), f = m && path.join(carpetaQr(), m[0]);
    if (!f || !fs.existsSync(f)) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400').type(fs.readFileSync(f)[0] === 0xff ? 'image/jpeg' : 'image/png').send(fs.readFileSync(f));
  });
  app.get('/api/dlocal-pagos', authPanel, (req, res) => {
    const l = Object.entries(leer()).map(([id, c]) => ({ id, tel: c.phone.slice(-4), guia: c.guia, pen: c.pen, at: c.at, estado: c.estado || 'CREATED', detalle: c.detalle, medio: c.medio, pagado: !!c.pagado, prueba: !!c.prueba, qr: c.reserva ? (c.phone ? 'dado' : c.qr ? 'libre' : 'sin imagen') : undefined }));
    const porSacar = Object.entries(leer()).filter(([id, c]) => c.deCliente && !c.qr && !c.pagado && c.at > Date.now() - 3 * 24 * 3600e3 && ((require('./store').getLead(c.phone) || {}).qrPe || {}).id === id).map(([id, c]) => ({ id, tel: c.phone.slice(-4), guia: c.guia, pen: c.pen, at: c.at, url: c.url }));
    res.json({ qrPorChat: require('./qrPeru').activo(), porSacar, encendida: listo(), llaves: conLlaves(), titular: !!pagador(), qrLibres: libres(), total: l.length, pagados: l.filter((c) => c.pagado && !c.prueba).length, lista: l.sort((a, b) => b.at - a.at).slice(0, 60) });
  });
}

module.exports = { crearConDatos, cobro, qrDe, conLlaves, listo, crear, reservar, tomarQr, urlQr, hayQr, libres, revisar, pendiente, firmaValida, consultar, procesar, montar };
