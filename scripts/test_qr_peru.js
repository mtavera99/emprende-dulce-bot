// Prueba local del QR de Perú que se pide por el chat. Sin Meta, IA, Whop ni dLocal reales.
//   node scripts/test_qr_peru.js
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dlocal-'));
for (const k of ['GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'INTL_TASA_COP', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'DLOCALGO_API_URL', 'DLOCALGO_SITIO', 'DLOCALGO_PE']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'k', META_CAPI_TOKEN: 'x', META_PIXEL_ID: '1', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', WHOP_API_KEY: 'k', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'prod', WHOP_PRODUCT_ID_GUIAS: 'prod_guias', BOT_WHATSAPP: '573000000000', NEQUI_TITULAR: 'Titular Prueba', DLOCALGO_API_KEY: 'llave', DLOCALGO_SECRET_KEY: 'secreto' });
const G = path.join(process.env.DATA_DIR, 'guias', 'apicultura-pe');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], titulo: 'Apicultura en Perú', metaIds: ['13'], pais: 'PE', pen: 22.9, penDescuento: 17.9, penAntes: 39 }));
for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');

const llamadas = [], pagos = {}; let cae = '', yapeFalla = false, k = 0;
const real = global.fetch;
global.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.startsWith('http://127.0.0.1')) return real(url, o);
  const body = o.body && String(o.body).startsWith('{') ? JSON.parse(o.body) : null;
  llamadas.push({ url, body, auth: o.headers && o.headers.Authorization });
  const ok = (j, s = 200) => ({ ok: s < 400, status: s, json: async () => j, text: async () => JSON.stringify(j) });
  if (/dlocalgo\.com\/v1\/payments$/.test(url)) {
    if (cae) return ok({ code: 5000, message: cae }, 400);
    const id = `DP-${++k}`; pagos[id] = { id, amount: body.amount, currency: body.currency, status: 'PENDING', status_detail: 'CREATED' };
    return ok({ ...pagos[id], redirect_url: `https://checkout.dlocalgo.com/validate/${id}` });
  }
  const m = /dlocalgo\.com\/v1\/payments\/(DP-\d+)$/.exec(url);
  if (m) return ok(pagos[m[1]] || {}, pagos[m[1]] ? 200 : 404);
  if (yapeFalla && /whop\.com\S*\/payments$/.test(url)) return ok({ id: 'pay_1' });
  if (yapeFalla && /\/payments\/pay_1\/status$/.test(url)) return ok({ status: 'requires_confirmation', last_payment_error: { code: 'processing_error' } });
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
const store = require(R + 'store'), flow = require(R + 'conversationFlow'), intl = require(R + 'internacional'), dl = require(R + 'dlocal'), cat = require(R + 'guias/catalogo'), yapeP = require(R + 'yapePagina');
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
  yapeP.montar(app, (q, r, nx) => nx());
  const srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  const H = `http://127.0.0.1:${srv.address().port}`;
  const avisar = async (id, firma) => { const b = JSON.stringify({ payment_id: id }); return (await real(H + '/webhooks/dlocal', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `V2-HMAC-SHA256, Signature: ${firma || crypto.createHmac('sha256', 'secreto').update('llave' + b).digest('hex')}` }, body: b })).status; };
  let r;

  const Q = require(R + 'qrPeru'), J = { 'x-panel-token': 'ok' }, png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG....')]);
  const todo = (p) => JSON.stringify(store.obtenerConversacion(p)) + JSON.stringify(store.getLead(p));
  const subir = async (id, qs, b = png) => (await real(`${H}/api/dlocal-qr-cliente/${id}?${qs}`, { method: 'POST', headers: { ...J, 'Content-Type': 'image/png' }, body: b })).json();
  const nuevo = async (p) => { await t(p, '¡Hola! Quiero más información', '13'); };
  process.env.DLOCALGO_PE = '1';

  console.log('1. Apagado: todo sigue igual');
  await nuevo('51900000001'); r = await t('51900000001', 'La quiero');
  check(!/Escribe \*QR\*/.test(r) && /PagoEfectivo/.test(r), 'sin DLOCALGO_QR_PE sale el mensaje de siempre', r);

  console.log('2. Encendido');
  process.env.DLOCALGO_QR_PE = '1';
  const p = '51900000002'; await nuevo(p); r = await t(p, 'La quiero');
  check(/Escribe \*QR\*/.test(r) && /S\/ 22\.90/.test(r) && !/DNI/.test(r) && r.length < 520, 'mensaje corto, sin pedir el DNI de entrada', r);
  let a = creados().length; r = await t(p, 'QR');
  check(/1️⃣/.test(r) && /checkout\.dlocalgo\.com/.test(r) && /2️⃣/.test(r) && /nombre y apellido/i.test(r) && /DNI/.test(r) && /correo/i.test(r) && !/dlocal(?!go\.com)/i.test(r) && creados().length === a, 'escribe QR: las dos formas, con el mismo link que ya tenía', r);
  r = await t(p, 'La 1'); check(/checkout\.dlocalgo\.com/.test(r) && /elige \*Yape\*/.test(r) && !/PagoEfectivo|2️⃣/.test(r) && creados().length === a, 'escoge la 1: el link, con el botón de Yape', r);
  r = await t(p, '2'); check(/nombre y apellido/i.test(r) && /DNI/.test(r) && !/https?:/.test(r), 'escoge la 2: le pide los datos', r);
  r = await t(p, 'Ana Prueba Ficticia\nDNI 00000012'); check(/Me falta/.test(r) && /Correo/.test(r) && !/Nombre y apellido/.test(r) && creados().length === a, 'si falta uno, pide solo ese', r);
  r = await t(p, 'ana.prueba@example.com');
  const c = creados().slice(-1)[0].body;
  check(creados().length === a + 1 && c.payer.name === 'Ana Prueba Ficticia' && c.payer.document === '00000012' && c.payer.document_type === 'DNI' && c.payer.email === 'ana.prueba@example.com' && c.payment_type === 'VOUCHER' && c.amount === 22.9, 'crea el cobro con los datos del cliente', JSON.stringify(c));
  check(/Ana/.test(r) && /sacando tu QR/.test(r) && !/https?:/.test(r) && !!store.getLead(p).pidePersona, 'le avisa que ya va y queda el aviso en el panel', r);
  check(!/00000012|ana\.prueba@/.test(todo(p) + fs.readFileSync(path.join(process.env.DATA_DIR, 'dlocal_pagos.json'), 'utf8')), 'el DNI y el correo no quedan guardados', todo(p));
  const id = store.getLead(p).qrPe.id, html = Q.caja(p, store.getLead(p), 'tk', String);
  check(html.includes(`validate/${id}`) && /type="file"/.test(html), 'el panel muestra el cuadro para subir el QR');
  const lista = async () => (await (await real(H + '/api/dlocal-pagos', { headers: J })).json()).porSacar;
  let ps = await lista(); check(ps.length === 1 && ps[0].id === id && /validate/.test(ps[0].url) && !JSON.stringify(ps).includes(p), 'sale en la lista de QR por sacar, sin el teléfono completo', JSON.stringify(ps));
  a = creados().length; r = await t(p, 'y el QR?'); check(/Ya tengo tus datos/.test(r) && creados().length === a, 'si pregunta mientras tanto, no se le piden otra vez', r);

  console.log('3. Se sube el QR');
  check((await real(`${H}/api/dlocal-qr-cliente/${id}?cip=123456789`, { method: 'POST', body: png })).status === 401, 'sin la clave del panel no');
  check(!(await subir(id, 'cip=12')).ok && !(await subir(id, 'cip=123456789', Buffer.from('hola'))).ok && !(await subir(id, 'cip=123456789&vence=2020-01-01')).ok, 'código, imagen o fecha malos: no se manda');
  let i = env.length; const s = await subir(id, 'cip=123456789&vence=2030-01-15'); r = env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n');
  check(s.ok && /\/qrpe\/[a-f0-9]{24}\.png/.test(r) && /\*123456789\*/.test(r) && /Escanear QR/.test(r) && /Vence el 15 de enero/.test(r) && !/validate\//.test(r), 'al cliente le llegan el QR y el código, sin link', r);
  check(!(await lista()).length, 'y deja de estar en la lista');
  check(!store.getLead(p).pidePersona && Q.caja(p, store.getLead(p), 'tk', String) === '' && !(await subir(id, 'cip=555555555')).ok, 'se quita el aviso y no se manda dos veces');
  const im = await real(H + r.match(/\/qrpe\/\S+\.png/)[0]); check(im.status === 200 && Buffer.from(await im.arrayBuffer()).equals(png), 'la imagen abre');
  a = creados().length; r = await t(p, 'me mandas el qr otra vez'); check(/\/qrpe\//.test(r) && /123456789/.test(r) && creados().length === a, 'si lo pide otra vez, se le repite', r);
  pagos[id].status = 'PAID'; i = env.length; await avisar(id); r = env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n');
  check(/acceso\//.test(r) && pedidos(p).length === 1, 'al pagar, la guía sale sola', r);

  console.log('4. Casos');
  { process.env.WHOP_METODOS_PE = 'ninguno'; const z = '51900000005'; await nuevo(z); const x = await t(z, 'La quiero'); delete process.env.WHOP_METODOS_PE; check(!/\/yp\/|whop\.com|Paga con Yape aquí/.test(x) && /Escribe \*QR\*/.test(x), 'sin el botón de Whop: queda la opción del QR', x);
    check(/checkout\.dlocalgo\.com/.test(x) && x.indexOf('elige *Yape*') > 0 && x.indexOf('elige *Yape*') < x.indexOf('Escribe *QR*') && !/DNI/.test(x) && x.length < 620, 'primero el Yape directo del link de pago, mensaje corto', x);
    const pl = await t(z, '¿Aceptan Plin?'); check(/PagoEfectivo/.test(pl) && /con \*Plin\*/.test(pl) && !/elige \*Yape\*/.test(pl), 'Plin: sigue por PagoEfectivo', pl); }
  { process.env.WHOP_METODOS_PE = 'ninguno';
    for (const [i, f] of ['Yape', 'Numero', 'Pásame el número', 'Número de yape por favor', 'Con yape'].entries()) { const z = `5190000001${i}`; await nuevo(z); await t(z, 'La quiero'); const x = await t(z, f); check(/Nombre y apellido/i.test(x) && /DNI/.test(x), `ya vio cómo pagar y dice "${f}": le pide los datos de una`, x); }
    const z = '51900000019'; await nuevo(z); let x = await t(z, 'Comprar, enviar Yape y nombre'); check(/1️⃣/.test(x) && /2️⃣/.test(x) && !/📦|una persona/.test(x), 'pide el Yape de entrada: las dos formas de una', x);
    x = await t(z, 'Yape y nombre'); check(/una persona/i.test(x) && !/1️⃣/.test(x), 'lo pide otra vez después de verlas: lo ayuda una persona', x);
    { const y = '51900000021'; await nuevo(y); await t(y, 'La quiero'); x = await t(y, 'Yape y nombre'); check(/1️⃣/.test(x), 'vio el mensaje corto y pide "Yape y nombre": las dos formas', x); }
    for (const f of ['¿Cuál es el número de páginas?', 'numero de unidades', 'gracias', 'Ya pagué por yape', 'mi número es 900000000']) check(!Q.insiste({ intlLinkAt: Date.now(), status: 'ESPERA_PAGO' }, f), `"${f}" no pide los datos`);
    for (const f of ['A qui número de yape pagaría y cuando mi enbias', '¿A qué número te yapeo?', 'Buenas, pásame el número para pagar por favor', 'a q yape le deposito', 'cual es su numero de yape']) check(Q.insiste({ intlLinkAt: Date.now(), status: 'ESPERA_PAGO' }, f), `"${f}" pide los datos`);
    for (const f of ['Que numero de hojas tiene la guia', 'no tengo yape, otro medio?', 'ya te yapee al numero que me diste', 'mi numero de yape es otro', '¿qué trae la guía?', 'cuántos cuyes por jaula']) check(!Q.insiste({ intlLinkAt: Date.now(), status: 'ESPERA_PAGO' }, f), `"${f}" no pide los datos`);
    delete process.env.WHOP_METODOS_PE; }
  const q = '51900000003'; await nuevo(q); r = await t(q, '¿Cuál es el número de Yape?'); check(/1️⃣/.test(r) && /checkout\.dlocalgo\.com/.test(r) && /2️⃣/.test(r), 'pide el número de Yape: link o QR, de una', r);
  r = await t(q, '¿Aceptan Plin?'); check(/Nombre y apellido/i.test(r), 'Plin: directo al QR', r);
  r = await t(q, 'para qué quieren mi DNI?'); check(/a tu nombre/.test(r) && !/encontré|falta/.test(r), 'si desconfía del DNI, se le explica', r);
  r = await t(q, 'Luis Ejemplo Prueba 1234567 luis@example.com'); check(/8 números/.test(r), 'DNI con 7 números: lo pide otra vez', r);
  cae = 'Invalid document'; r = await t(q, '00000034'); check(/no reconoció ese \*DNI\*/.test(r), 'dLocal rechaza el DNI: lo pide otra vez', r);
  cae = ''; r = await t(q, '00000035'); check(/Luis/.test(r) && /sacando tu QR/.test(r), 'con el corregido sigue, sin repetir lo demás', r);
  const w = '51900000004'; await nuevo(w); r = await t(w, 'No tengo Yape'); check(/código de pago/.test(r) && /DNI/.test(r), 'sin Yape: código de pago', r);
  cae = 'boom'; r = await t(w, 'Eva Prueba Falsa 00000056 eva@example.com'); check(/Una persona lo revisa/.test(r) && !!store.getLead(w).pidePersona, 'si dLocal falla, lo ve una persona', r); cae = '';
  { const z = '51900000020'; await nuevo(z); cae = 'boom'; r = await t(z, '¿Aceptan Plin?'); cae = ''; check(/Nombre y apellido/.test(r) && !/https?:|1️⃣/.test(r), 'si dLocal no da el link, queda la opción por el chat', r); }
  const L = Q.leer;
  check(JSON.stringify(L('Nombre: María José Ñahui Quispe\nDNI: 00.000.078\nCorreo: MARIA@Example.com')) === JSON.stringify({ correo: 'maria@example.com', documento: '00000078', tipo: 'DNI', nombre: 'María José Ñahui Quispe' }), 'lee los datos con etiquetas', JSON.stringify(L('Nombre: María José Ñahui Quispe\nDNI: 00.000.078\nCorreo: MARIA@Example.com')));
  check(!L('Hola quiero pagar').nombre && !L('¿Y la guía cuándo llega?').nombre && !L('mi celular es 900000000').documento, 'una frase no es un nombre ni un celular es un DNI');
  check(Q.tapar('Ana 00000012 ana@example.com') === 'Ana ••••••12 a•••@•••', 'tapa los datos', Q.tapar('Ana 00000012 ana@example.com'));
  { const g = cat.get('apicultura-pe'), x = Q.textoPago(g, 22.9, 'https://yp', 'https://dl', null, { texto: 'US$6.54', url: 'https://pp' }); check(/US\$6\.54\):\nhttps:\/\/pp$/.test(x) && !/PayPal/.test(Q.textoPago(g, 22.9, 'https://yp', 'https://dl')), 'PayPal va de último, solo si está encendido', x); }
  if (process.argv[2] === 'ver') { const g = cat.get('apicultura-pe'); console.log([Q.textoPago(g, 22.9, 'https://…/yp/…', 'https://…'), Q.textoPago(g, 22.9, '', 'https://…'), Q.textoDatos(22.9, null, 'https://…'), Q.textoDatos(22.9, 'efectivo', 'https://…'), Q.textoQr({ pen: 22.9, cip: '123456789', vence: Date.parse('2030-01-15T12:00Z') })].join('\n\n=====\n\n')); }
  console.log(fallos ? `\n❌ ${fallos} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); srv.close(); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ERROR', e.stack); process.exit(1); });
