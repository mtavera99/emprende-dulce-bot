// Prueba local del cobro de Perú con dLocal Go. Sin Meta, IA, Whop ni dLocal reales.
//   node scripts/test_dlocal.js
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dlocal-'));
for (const k of ['GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'INTL_TASA_COP', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'DLOCALGO_API_URL', 'DLOCALGO_SITIO', 'DLOCALGO_PE']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'k', META_CAPI_TOKEN: 'x', META_PIXEL_ID: '1', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', WHOP_API_KEY: 'k', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'prod', WHOP_PRODUCT_ID_GUIAS: 'prod_guias', BOT_WHATSAPP: '573000000000', NEQUI_TITULAR: 'Titular Prueba', DLOCALGO_API_KEY: 'llave', DLOCALGO_SECRET_KEY: 'secreto' });
const G = path.join(process.env.DATA_DIR, 'guias', 'apicultura-pe');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], titulo: 'Apicultura en Perú', metaIds: ['13'], pais: 'PE', pen: 22.9, penDescuento: 17.9, penAntes: 39 }));
for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');

const llamadas = [], pagos = {}; let cae = false, k = 0;
const real = global.fetch;
global.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.startsWith('http://127.0.0.1')) return real(url, o);
  const body = o.body && String(o.body).startsWith('{') ? JSON.parse(o.body) : null;
  llamadas.push({ url, body, auth: o.headers && o.headers.Authorization });
  const ok = (j, s = 200) => ({ ok: s < 400, status: s, json: async () => j, text: async () => JSON.stringify(j) });
  if (/dlocalgo\.com\/v1\/payments$/.test(url)) {
    if (cae) return ok({ code: 5000 }, 400);
    const id = `DP-${++k}`; pagos[id] = { id, amount: body.amount, currency: body.currency, status: 'PENDING', status_detail: 'CREATED' };
    return ok({ ...pagos[id], redirect_url: `https://checkout.dlocalgo.com/validate/${id}` });
  }
  const m = /dlocalgo\.com\/v1\/payments\/(DP-\d+)$/.exec(url);
  if (m) return ok(pagos[m[1]] || {}, pagos[m[1]] ? 200 : 404);
  if (/checkout_configurations/.test(url)) return ok({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' });
  if (/generateContent/.test(url)) return ok({}, 400);
  return ok({});
};
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService'), env = [];
wa.sendTextMessage = async (to, t) => { env.push({ to, t }); return {}; };
wa.sendImage = async (to, u) => { env.push({ to, t: u }); return {}; };
wa.sendButtons = async (to, b, x) => { env.push({ to, t: b + JSON.stringify(x) }); return {}; };
wa.sendList = async (to, b) => { env.push({ to, t: b }); return {}; };
wa.sendDocument = async (to, u, n) => { env.push({ to, t: n + ' <- ' + u }); return {}; };
wa.markAsRead = async () => {};
const store = require(R + 'store'), flow = require(R + 'conversationFlow'), intl = require(R + 'internacional'), dl = require(R + 'dlocal'), cat = require(R + 'guias/catalogo');
console.log = ((o) => (...a) => (/^\[/.test(String(a[0])) ? null : o(...a)))(console.log); console.error = () => {}; console.warn = () => {};
let n = 0, fallos = 0;
const check = (c, m, v) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) { fallos++; if (v !== undefined) console.log('     →', String(v).slice(0, 500)); } };
const t = async (p, texto, ad) => { const i = env.length; await flow.handleIncomingMessage(p, { type: 'text', text: { body: texto }, ...(ad ? { referral: { source_id: ad, headline: 'Guía' } } : {}) }); return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const creados = () => llamadas.filter((l) => /dlocalgo\.com\/v1\/payments$/.test(l.url));
const pedidos = (p) => store.pedidosDeTelefono(p).filter((o) => o.paymentMethod === 'DLOCAL');

(async () => {
  const app = require('express')();
  app.use(require('express').json({ verify: (q, _r, b) => { q.rawBody = b; } }));
  dl.montar(app, flow, (q, r, s) => (q.headers['x-panel-token'] === 'ok' ? s() : r.status(401).end()));
  const srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  const H = `http://127.0.0.1:${srv.address().port}`;
  const avisar = async (id, firma) => { const b = JSON.stringify({ payment_id: id }); return (await real(H + '/webhooks/dlocal', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `V2-HMAC-SHA256, Signature: ${firma || crypto.createHmac('sha256', 'secreto').update('llave' + b).digest('hex')}` }, body: b })).status; };
  let r;

  console.log('1. Con llaves pero sin encender');
  const p0 = '51900000001'; await t(p0, '¡Hola! Quiero más información', '13'); r = await t(p0, 'La quiero');
  check(/whop\.com/.test(r) && !/dlocal/i.test(r) && !creados().length, 'los clientes siguen con Whop', r);
  check(!/PagoEfectivo/.test(intl.reglasIAGuia(p0, cat.get('apicultura-pe'), {})), 'la IA no ofrece PagoEfectivo');
  r = await (await real(H + '/api/dlocal-prueba?guia=apicultura-pe&pen=22.9', { method: 'POST', headers: { 'x-panel-token': 'ok' } })).json();
  check(r.ok && /checkout\.dlocalgo\.com/.test(r.url), 'el link de prueba del panel sí sale', JSON.stringify(r));
  check((await real(H + '/api/dlocal-prueba?guia=apicultura-pe&pen=22.9', { method: 'POST' })).status === 401, 'sin la clave del panel no');
  pagos['DP-1'].status = 'PAID'; const antes = env.length;
  check(await avisar('DP-1') === 200 && env.length === antes, 'la prueba pagada no le escribe a nadie');

  console.log('2. Encendido');
  process.env.DLOCALGO_PE = '1';
  const p = '51900000002'; r = await t(p, '¡Hola! Quiero más información', '13');
  check(/S\/ 22\.90/.test(r) && /PagoEfectivo/.test(r), 'la presentación nombra PagoEfectivo', r);
  r = await t(p, 'La quiero');
  check(/checkout\.dlocalgo\.com\/validate\/DP-2/.test(r) && /S\/ 22\.90/.test(r) && /DNI/.test(r) && !/whop\.com|\/yp\//.test(r), 'pide pagar: un solo link, con los pasos y el aviso del DNI', r);
  const c = creados().slice(-1)[0];
  check(c.auth === 'Bearer llave:secreto' && c.body.currency === 'PEN' && c.body.amount === 22.9 && c.body.country === 'PE', 'cobro en soles', JSON.stringify(c));
  check(/\/webhooks\/dlocal$/.test(c.body.notification_url) && c.body.success_url === c.body.back_url && /github\.io/.test(c.body.success_url), 'avisa al bot y vuelve al sitio registrado', JSON.stringify(c.body));
  check(!JSON.stringify(c.body).includes(p), 'no le manda el teléfono del cliente a dLocal');
  r = await t(p, '¿Cuál es el número de Yape?');
  check(/DP-2/.test(r) && /es un \*QR\*/.test(r) && creados().length === 2, 'pide el número: el mismo link, sin crear otro cobro', r);
  const q = '51900000003'; await t(q, '¡Hola! Quiero más información', '13'); r = await t(q, 'Pásame tu número de cuenta');
  check(/sacas un \*código\*/.test(r) && /DP-3/.test(r), 'pide una cuenta: se le ofrece el código', r);
  r = await t(q, '¿Aceptan Plin?'); check(/Con \*Plin\* pagas/.test(r) && !/no recibimos/i.test(r), 'pregunta por Plin: sí, con el QR', r);
  if (process.argv[2] === 'ver') console.log(intl.textoDlocal(cat.get('apicultura-pe'), 22.9, 'https://checkout.dlocalgo.com/validate/XXXX', null, { texto: 'US$6.54', url: 'https://…/pp/…' }));

  console.log('3. Pago');
  check(await avisar('DP-2', 'a'.repeat(64)) === 401 && !pedidos(p).length, 'aviso con firma falsa: se rechaza');
  pagos['DP-2'].status_detail = 'PENDING_PAYMENT';
  check(await avisar('DP-2') === 200 && !pedidos(p).length, 'código sin pagar: no entrega');
  pagos['DP-2'].status = 'PAID'; pagos['DP-2'].payment_method_type = 'BANK_TRANSFER';
  const i = env.length; const st = await avisar('DP-2'); r = env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n');
  check(st === 200 && /acceso\//.test(r) && /\.pdf/i.test(r), 'pagado: le llega la guía sola', r);
  check(pedidos(p).length === 1 && pedidos(p)[0].amount === 22432 && /S\/ 22\.90/.test(pedidos(p)[0].notas), 'queda la venta en el panel', JSON.stringify(pedidos(p)));
  const j = env.length; await avisar('DP-2'); check(pedidos(p).length === 1 && env.length === j, 'aviso repetido: no entrega ni cuenta dos veces');
  pagos['DP-3'] = { ...pagos['DP-3'], status: 'PAID', amount: 5 };
  await avisar('DP-3'); check(!pedidos(q).length, 'valor menor: no entrega y lo mira una persona');
  check(await avisar('DP-999') === 200, 'cobro que no es del bot: se ignora');

  console.log('3b. QR directo en el chat');
  const J = { headers: { 'x-panel-token': 'ok' } }, png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG....')]);
  const reserva = async (pen) => (await real(`${H}/api/dlocal-reserva?pen=${pen}`, { method: 'POST', ...J })).json();
  const subir = async (id, cip, vence = Date.now() + 14 * 864e5) => (await real(`${H}/api/dlocal-qr/${id}?cip=${cip}&vence=${vence}`, { method: 'POST', ...J, body: png })).status;
  check(!(await reserva(22.9)).ok, 'sin los datos del titular no se crean');
  store.updateSettings({ peNombre: 'Titular Prueba', peTipoDoc: 'PASS', peDocumento: 'AB123456', peCorreo: 'titular@ejemplo.com' });
  const a1 = await reserva(22.9), a2 = await reserva(22.9), b1 = await reserva(17.9), viejo = await reserva(22.9);
  const cb = creados().slice(-1)[0].body;
  check(a1.ok && cb.payer.document === 'AB123456' && cb.payer.document_type === 'PASS' && cb.payment_type === 'VOUCHER' && cb.expiration_value === 15, 'el cobro va a nombre del titular', JSON.stringify(cb));
  check(await subir(viejo.id, '999999999', Date.now() + 864e5) === 200 && await subir(a1.id, '111111111') === 200 && await subir(a2.id, '111111111') === 400 && await subir(a2.id, '222222222') === 200 && await subir(b1.id, '333333333') === 200, 'se suben con su código, sin repetir');
  const q1 = '51900000011', q2 = '51900000012';
  await t(q1, '¡Hola! Quiero más información', '13'); r = await t(q1, 'La quiero');
  check(/qrpe\/[a-f0-9]{24}\.png/.test(r) && /111111111/.test(r) && /S\/ 22\.90/.test(r) && /checkout\.dlocalgo\.com/.test(r) && !r.includes(a1.url) && !/DNI/.test(r), 'el primer cliente recibe su QR, su código y el link de tarjeta', r);
  if (process.argv[2] === 'ver') console.log(r);
  const img = /\/qrpe\/[a-f0-9]{24}\.png/.exec(r)[0];
  check((await real(H + img)).status === 200 && (await real(H + '/qrpe/..%2Fdlocal_pagos.json')).status === 404, 'la imagen abre y nada más');
  await t(q2, '¡Hola! Quiero más información', '13'); r = await t(q2, '¿Cuál es tu número de Yape?');
  check(/222222222/.test(r) && !/111111111|999999999/.test(r), 'el segundo recibe otro distinto (el que está por vencer no sale)', r);
  r = await t(q1, '¿Aceptan Plin?'); check(/111111111/.test(r) && /Plin/.test(r), 'si lo pide otra vez, el mismo', r);
  check(/QR para pagar con Yape o Plin/.test(intl.reglasIAGuia(q1, cat.get('apicultura-pe'), store.getLead(q1))) , 'la IA sabe que hay QR');
  const L = store.getLead(q1), claves = Object.keys(L).filter((x) => /desc|precio/i.test(x));
  store.saveLead(q1, { ofertaDescuento: true, descuentoOfrecido: true, intlDescuento: true, conDescuento: true });
  const pd = intl.precioGuia(cat.get('apicultura-pe'), store.getLead(q1), q1);
  check(pd === 17.9, 'con descuento vale 17.90', pd + ' ' + claves);
  r = await t(q1, 'La quiero'); check(/333333333/.test(r) && /S\/ 17\.90/.test(r), 'en el último seguimiento sale el QR con descuento', r);
  r = await t(q2, 'Ya yapeé'); check(/confirmando tu pago/.test(r) && !pedidos(q2).length, 'dice que pagó y no ha entrado: no entrega', r);
  pagos[a2.id] = { ...pagos[a2.id], status: 'PAID', amount: 22.9 };
  r = await t(q2, 'Ya pagué'); check(/acceso\//.test(r) && pedidos(q2).length === 1, 'pagó con su QR: se entrega de una', r);
  await avisar(a2.id); check(pedidos(q2).length === 1, 'el aviso que llega después no repite');
  const q3 = '51900000013'; await t(q3, '¡Hola! Quiero más información', '13'); r = await t(q3, 'La quiero');
  check(!/qrpe/.test(r) && /DNI/.test(r) && /checkout\.dlocalgo/.test(r), 'sin QR libres sale el link de siempre', r);

  console.log('4. dLocal falla');
  cae = true; const f = '51900000004'; await t(f, '¡Hola! Quiero más información', '13'); r = await t(f, 'La quiero');
  check(/whop\.com/.test(r), 'el cliente recibe el link de Whop', r);
  cae = false;
  r = await (await real(H + '/api/dlocal-pagos', { headers: { 'x-panel-token': 'ok' } })).json();
  check(r.encendida && r.pagados === 2 && !JSON.stringify(r).includes(p), 'diagnóstico sin teléfonos completos', JSON.stringify(r));
  srv.close();
  console.log(`\n${n - fallos} de ${n} bien`); process.exit(fallos ? 1 : 0);
})().catch((e) => { process.stdout.write('ERROR ' + e.stack + '\n'); process.exit(1); });
