// 28-dic: código de OXXO con un botón (/ox/<token>). Apagado sin el correo; el código sale una sola vez y llega al chat.
//   node scripts/test_oxxo_pagina.js   (carpeta de datos temporal; no envía ni cobra nada real)
const fs = require('fs'), os = require('os'), path = require('path'), express = require('express');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ox-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', PANEL_TOKEN: 'prueba', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', INTL_TASA_COP: '3430',
  WHOP_API_KEY: 'secreta', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'prod_g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'PAYPAL_COMERCIO', 'LINK_PAGO']) delete process.env[k];
const G = path.join(process.env.DATA_DIR, 'guias', 'apicultura-mx'); fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', titulo: 'Apicultura en México', pais: 'MX', mxn: 149, mxnDescuento: 119, precio: 31900, paginas: 60, fichas: 49, unidades: ['A'], metaIds: ['12'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x');
const REF = '871017038645202701090000149009', FICHA = 'https://pay.dlocal.com/gmf-apm/payments/N-1';
const real = global.fetch; let creados = [], estados = [], falla = false;
const voucher = () => ({ status: 'requires_action', next_action: { type: 'display_instructions', data: { kind: 'voucher', voucher: { reference: REF, document_url: FICHA, expires_at: new Date(Date.now() + 12 * 864e5).toISOString() } } } });
global.fetch = async (u, o) => {
  u = String(u);
  if (u.startsWith('http://127.0.0.1')) return real(u, o);
  const r = (d, s = 200) => ({ ok: s < 300, status: s, json: async () => d, text: async () => '', arrayBuffer: async () => 0 });
  if (/\/payments\/pay_\w+\/status/.test(u)) return r(estados.length > 1 ? estados.shift() : estados[0]);
  if (/\/payments$/.test(u)) { creados.push({ b: JSON.parse(o.body), h: o.headers }); return falla ? r({ error: { message: 'invalid_billing_address' } }, 400) : r({ id: 'pay_' + creados.length }, 201); }
  if (/checkout_configurations/.test(u)) return r({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' });
  return r({ candidates: [{ content: { parts: [{ text: 'Con gusto.' }] }, finishReason: 'STOP' }] });
};
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const envio = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => t); wa.sendImage = envio((to, u) => 'img ' + u); wa.sendAudio = envio(() => 'audio'); wa.sendDocument = envio((to, u) => 'doc ' + u);
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b); wa.sendList = envio(() => 'lista'); wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), ox = require(R + 'oxxoPagina'), intl = require(R + 'internacional');
ox.PAUSA.corta = ox.PAUSA.larga = 5;
let mal = 0, n = 0; const di = console.log; const check = (ok, t) => { n++; di(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; di(env.join('\n').slice(0, 1500)); } };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di(...a)); console.warn = console.error = () => {};
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_type: 'ad', source_id: ref } } : {}) }); return env.join('\n'); };
const token = (r) => (r.match(/\/ox\/([0-9a-f]{16})/) || [])[1];
(async () => {
  const app = express(); app.use(express.json()); const auth = (q, r, s) => (q.headers['x-panel-token'] === 'prueba' ? s() : r.status(401).end()); ox.montar(app, flow, auth);
  const srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r)); const H = `http://127.0.0.1:${srv.address().port}`;
  const sacar = async (k, d = {}) => { env = []; const r = await real(`${H}/ox/${k}/codigo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ctok: 'ctok_prueba123', nombre: 'Ana López', ...d }) }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };

  di('1. Apagada (sin el correo): todo sigue igual');
  let p = '5215500000001'; await t(p, 'Hola', '12'); let r = await t(p, 'puedo pagar en oxxo?');
  check(!token(r) && /whop\.com\/checkout/.test(r) && /Escribe tu correo/.test(r), 'OXXO va por el link de Whop con sus pasos');

  di('2. Encendida: pide OXXO');
  store.updateSettings({ oxxoCorreo: 'pagos@example.com', oxxoDireccion: 'Calle 1 | Centro | Ciudad | Estado | 01000' });
  check(ox.listo(), 'se enciende con el correo');
  p = '5215500000002'; store.actualizarPerfil(p, { nombre: 'Ana López 🐝' }); await t(p, 'Hola', '12'); r = await t(p, 'puedo pagar en oxxo?'); let k = token(r);
  check(k && /toca el botón/.test(r) && !/Escribe tu correo|whop\.com/.test(r), 'manda el link de un botón, sin formulario');
  check(/código/i.test(intl.reglasIAGuia(p, intl.guiaDe(p, store.getLead(p)), store.getLead(p))) && !/\$\{/.test(intl.reglasIAGuia(p, intl.guiaDe(p, store.getLead(p)), {})), 'la IA lo sabe explicar');
  let h = await (await real(`${H}/ox/${k}`)).text();
  check(/Sacar mi código de OXXO/.test(h) && /\$149/.test(h) && /"nombre":"Ana López"/.test(h) && /id="nom" hidden/.test(h), 'la página trae la guía, el precio y el nombre ya puesto');
  check(!h.includes(p) && !h.includes('secreta'), 'la página no lleva el teléfono ni la llave de Whop');
  check(/ch_1/.test(h), 'queda el link de siempre por si no funciona');

  di('3. Toca el botón');
  estados = [{ status: 'requires_confirmation', next_action: null }, { status: 'confirming', next_action: null }, voucher()]; creados = [];
  const [a, b] = await Promise.all([sacar(k), sacar(k)]);
  check(a.ok && b.ok && creados.length === 1, 'dos toques seguidos crean un solo pago');
  check(a.codigo.referencia.replace(/ /g, '') === REF && a.codigo.ficha === FICHA && a.codigo.vence, 'la página recibe el número, la ficha y el vencimiento');
  const c = creados[0].b; check(c.metadata.phone === p && c.metadata.producto === 'guias' && c.metadata.guia === 'apicultura-mx' && c.metadata.mxn === '149' && c.line_items[0].variant.initial_price === 149 && c.line_items[0].variant.currency === 'mxn' && c.line_items[0].variant.product_id === 'prod_g', 'el pago lleva el valor y a quién entregarle');
  check((r = store.obtenerConversacion(p).messages.filter((m) => m.from === 'bot' && /87101 70386/.test(m.text))).length === 1 && /código de barras/.test(r[0].text) && /149 MXN/.test(r[0].text) && /foto del ticket/.test(r[0].text), 'el código llega al chat una sola vez');
  h = await (await real(`${H}/ox/${k}`)).text(); check(/87101 70386/.test(h) && !/elements\.js/.test(h), 'si abre el link otra vez, ve el mismo código');
  creados = []; await sacar(k); check(!creados.length, 'y no se crea otro pago');
  r = await t(p, 'me pasas el código para el oxxo?'); check(/87101 70386/.test(r) && !/toca el botón/.test(r), 'si lo pide otra vez, el bot se lo repite');
  // 1-ene: imagen del código de barras
  const img = `img https://emprende-dulce-bot.onrender.com/ox/${k}/codigo.png`;
  check(r.startsWith(img) && /Muestra la imagen en la caja/.test(r) && !r.includes(FICHA), 'va la imagen del código de barras, sin el enlace de la ficha');
  r = await t(p, 'No me sale el código de barra'); check(r.startsWith(img) && /87101 70386/.test(r) && !store.getLead(p).pidePersona, '"No me sale el código de barra": va la imagen, sin esperar a una persona');
  check(store.obtenerConversacion(p).messages.filter((m) => m.from === 'bot' && m.mediaUrl && /codigo\.png/.test(m.mediaUrl)).length === 3, 'también salió la primera vez, al sacar el código');
  const ima = await real(`${H}/ox/${k}/codigo.png`), b0 = Buffer.from(await ima.arrayBuffer());
  check(ima.status === 200 && /image\/png/.test(ima.headers.get('content-type')) && b0.slice(1, 4).toString() === 'PNG' && b0.length > 5000 && b0.length < 300000, 'la imagen se abre y pesa poco');
  check((await real(`${H}/ox/0000000000000000/codigo.png`)).status === 404, 'sin código no hay imagen');
  const bar = require(R + 'codigoBarras').barras('871017046968202701130000119004'); // leído pixel a pixel de una ficha real
  check(bar.join('') === '2112324211122213121232211213221122141412212212313122122221221221322122222122222312122141211213221212232331112', 'las barras son iguales a las de la ficha real');
  check(require(R + 'codigoBarras').barras('123') === null && require(R + 'codigoBarras').barras('ABC1234567') === null, 'si la referencia no sirve, no inventa barras');
  { const wi = wa.sendImage; wa.sendImage = async () => { throw new Error('sin red'); }; r = await t(p, 'mándame el código de barras'); wa.sendImage = wi; check(/87101 70386/.test(r) && r.includes(FICHA) && !/Arriba está/.test(r), 'si la imagen no sale, va el enlace de la ficha'); }
  r = await t(p, 'ok'); check(/OXXO/.test(r) && /ticket/.test(r) && !/transferencia/.test(r), '"Ok": le pide el ticket, no una transferencia');

  di('4. Llega el pago por Whop');
  env = []; await intl.procesarPago({ id: 'pay_1', metadata: c.metadata, usd_total: 8 }, flow);
  check(store.pedidosDeTelefono(p).filter((o) => o.status === 'VERIFICADO' || o.status === 'ENTREGADO').length === 1 && /\/acceso\//.test(env.join()), 'entrega la guía y queda una venta');

  di('5. Cuando algo falla');
  p = '5215500000003'; store.actualizarPerfil(p, { nombre: '🌵' }); await t(p, 'Hola', '12'); r = await t(p, 'quiero pagar'); k = token(r);
  store.updateSettings({ clabeMx: '' }); check(k, 'también sale con todos los medios de pago');
  h = await (await real(`${H}/ox/${k}`)).text(); check(!/id="nom" hidden/.test(h), 'sin nombre de persona, la página lo pregunta');
  falla = true; r = await sacar(k); check(r.s === 502 && !r.ok && !env.length, 'Whop lo rechaza: la página avisa y al chat no llega nada');
  falla = false; estados = [voucher()]; r = await sacar(k); check(r.ok && r.codigo.referencia, 'al intentar otra vez, sale');
  check((await sacar(k, { ctok: '<x>' })).s === 400 && (await sacar('0000000000000000')).s === 400, 'datos raros o enlace que no existe: no hace nada');
  check((await real(`${H}/ox/nada`, { redirect: 'manual' })).headers.get('location') === 'https://wa.me/573000000000', 'un enlace viejo lleva a WhatsApp');
  check(ox.codigoDeEstado({ next_action: { type: 'redirect', data: { url: FICHA } } }).ficha === FICHA && ox.codigoDeEstado({ status: 'processing' }) === null, 'si Whop solo da la ficha, sirve');
  check(ox.nombrePersona('Juan Pérez') && ox.nombrePersona('José A. Ruiz Mora') && !ox.nombrePersona('Tacos') && !ox.nombrePersona('.') && !ox.nombrePersona('5512345678'), 'reconoce un nombre de persona');
  check(ox.direccion('').country === 'MX' && Object.keys(ox.direccion('')).length === 1 && ox.direccion('Calle 1 | Centro | Ciudad | Estado | 01000').postal_code === '01000', 'la dirección sale del panel');

  di('6. Con la CLABE cargada');
  const cl = '64618011100000000'; let sum = 0; [...cl].forEach((x, i) => (sum += ((x * [3, 7, 1][i % 3]) % 10))); store.updateSettings({ clabeMx: cl + ((10 - (sum % 10)) % 10), clabeTitularMx: 'Titular Prueba' });
  p = '5215500000004'; await t(p, 'Hola', '12'); r = await t(p, 'quiero pagar'); if (process.argv[2]) di(r);
  check(/TRANSFERENCIA/.test(r) && token(r) && /TARJETA\*\n👉 https:\/\/whop/.test(r) && !/escribe tu correo/i.test(r), 'transferencia, OXXO con un botón y tarjeta, cada uno en su bloque');

  di('7. Prueba del dueño desde el panel');
  check((await real(H + '/api/oxxo-prueba?guia=apicultura-mx&mxn=119', { method: 'POST' })).status === 401, 'pide el token del panel');
  store.updateSettings({ oxxoCorreo: '' });
  r = await (await real(H + '/api/oxxo-prueba?guia=apicultura-mx&mxn=119&correo=yo@example.com', { method: 'POST', headers: { 'x-panel-token': 'prueba' } })).json(); creados = [];
  const q = await sacar(r.token); check(r.ok && q.ok && !env.length && !creados[0].b.metadata.phone, 'saca un código sin escribirle a nadie, con la página apagada');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
