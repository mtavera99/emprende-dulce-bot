// 27-dic: PayPal con el botón clásico. El link sale con el valor exacto y el aviso de PayPal entrega solo si todo cuadra.
//   node scripts/test_paypal.js   (carpeta de datos temporal; no envía ni cobra nada real)
const fs = require('fs'), os = require('os'), path = require('path'), express = require('express');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'paypal-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', PANEL_TOKEN: 'prueba', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', INTL_TASA_COP: '3430',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'p', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'PAYPAL_COMERCIO', 'LINK_PAGO']) delete process.env[k];
const guia = (slug, d) => {
  const G = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🎋', precio: 31900, paginas: 60, fichas: 49, unidades: ['A'], ...d }));
  for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x');
};
guia('bambu-guadua', { titulo: 'Construcción con Guadua', metaIds: ['11'] });
guia('apicultura-mx', { titulo: 'Apicultura en México', pais: 'MX', base: 'apicultura', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
const real = global.fetch; let respuesta = 'VERIFIED', devuelto = '';
global.fetch = async (u, o) => {
  if (String(u).startsWith('http://127.0.0.1')) return real(u, o);
  if (/ipnpb\.paypal/.test(u)) { devuelto = String(o.body); if (respuesta === 'CAIDO') throw new Error('sin red'); return { ok: true, status: 200, text: async () => respuesta }; }
  if (/checkout_configurations/.test(u)) return { ok: true, status: 200, json: async () => ({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) };
  return { ok: true, status: 200, text: async () => '', json: async () => ({ candidates: [{ content: { parts: [{ text: 'Con gusto.' }] }, finishReason: 'STOP' }] }) };
};
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const envio = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => t); wa.sendImage = envio((to, u) => 'img ' + u); wa.sendAudio = envio(() => 'audio'); wa.sendDocument = envio((to, u) => 'doc ' + u);
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b); wa.sendList = envio(() => 'lista'); wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), pp = require(R + 'paypal');
const ID = 'ABCDEFGH12345';
let mal = 0, n = 0; const di = console.log; const check = (ok, t) => { n++; di(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; di(env.join('\n').slice(0, 900)); } };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di(...a)); console.warn = console.error = () => {};
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_type: 'ad', source_id: ref } } : {}) }); return env.join('\n'); };
const token = (r) => (r.match(/\/pp\/([0-9a-f]+)/) || [])[1];
const vendidos = (p) => store.pedidosDeTelefono(p).filter((o) => ['VERIFICADO', 'ENTREGADO'].includes(o.status));
(async () => {
  const app = express(); app.use(express.urlencoded({ extended: true, verify: (q, _r, b) => { if (q.url.startsWith('/webhooks/')) q.rawBody = b; } })); pp.montar(app, flow);
  const srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r)); const H = `http://127.0.0.1:${srv.address().port}`;
  const aviso = async (d) => { env = []; const r = await real(H + '/webhooks/paypal', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ receiver_id: ID, payment_status: 'Completed', txn_id: 'TX' + Math.random().toString(36).slice(2, 9), item_name: 'Guía ñ', ...d }) }); await new Promise((s) => setTimeout(s, 250)); return r.status; };

  di('1. Sin el ID de comercio no cambia nada');
  let p = '573150000001'; await t(p, 'Hola', '11'); let r = await t(p, 'reciben paypal?'); check(!token(r), 'no manda link de PayPal');
  store.updateSettings({ paypalComercio: ID }); check(pp.listo() && !pp.comercioValido('corto') && pp.comercioValido(ID), 'se enciende con el ID');

  di('2. Colombia');
  p = '573150000002'; await t(p, 'Hola', '11'); r = await t(p, 'Quiero la guía completa, pásame los datos'); check(/PSE o PayPal/.test(r) && !token(r), 'las cuentas mencionan PayPal');
  r = await t(p, '¿puedo por pay pal?'); let k = token(r); check(k && /US\$9\.30/.test(r) && /31\.900/.test(r), 'manda el link con el valor en dólares y en pesos');
  check(token(await t(p, 'paypal')) === k, 'si lo pide otra vez, el mismo link');
  let red = await real(`${H}/pp/${k}`, { redirect: 'manual' }); let u = new URL(red.headers.get('location'));
  check(u.origin === 'https://www.paypal.com' && u.searchParams.get('business') === ID && u.searchParams.get('amount') === '9.30' && u.searchParams.get('currency_code') === 'USD' && u.searchParams.get('custom') === k && /\/webhooks\/paypal$/.test(u.searchParams.get('notify_url')), 'el link abre PayPal con cuenta, valor y aviso');
  check(!decodeURIComponent(red.headers.get('location')).includes(p), 'el teléfono del cliente no va en el link');
  r = await t(p, 'Ya pagué ✅'); check(/se confirma solo/.test(r), '"ya pagué": le explica que se confirma solo');

  di('3. Avisos que NO entregan');
  const base = { custom: k, mc_gross: '9.30', mc_currency: 'USD' };
  respuesta = 'INVALID'; await aviso(base); check(!vendidos(p).length, 'aviso falso (PayPal dice que no es suyo)');
  respuesta = 'CAIDO'; check((await aviso(base)) === 503 && !vendidos(p).length, 'PayPal no responde: pide que lo reintente');
  respuesta = 'VERIFIED';
  await aviso({ ...base, receiver_id: 'OTRACUENTA123' }); check(!vendidos(p).length, 'pago a otra cuenta');
  await aviso({ ...base, mc_gross: '1.00' }); check(!vendidos(p).length, 'valor menor');
  await aviso({ ...base, mc_currency: 'MXN' }); check(!vendidos(p).length, 'otra moneda');
  await aviso({ ...base, custom: 'nada' }); check(!vendidos(p).length, 'cobro que no existe');
  await aviso({ ...base, payment_status: 'Pending' }); check(!vendidos(p).length && /todavía lo está revisando/.test(env.join()), 'en revisión: avisa al cliente y espera');

  di('4. Pago aprobado');
  await aviso({ ...base, txn_id: 'BUENA1' }); const o = vendidos(p)[0];
  check(devuelto.startsWith('cmd=_notify-validate&receiver_id=') && /item_name=Gu%C3%ADa/.test(devuelto), 'le devuelve a PayPal el aviso tal cual');
  check(o && o.reference === 'PP-BUENA1' && o.amount === 31900 && o.guia === 'bambu-guadua' && o.paymentMethod === 'PAYPAL', 'queda la venta por 31.900 pesos');
  check(/\/acceso\//.test(env.join('\n')), 'le llega la guía');
  await aviso({ ...base, txn_id: 'BUENA1' }); check(vendidos(p).length === 1 && !env.length, 'aviso repetido: no entrega dos veces');
  red = await real(`${H}/pp/${k}`, { redirect: 'manual' }); check(/wa\.me/.test(red.headers.get('location')), 'el link ya pagado no vuelve a cobrar');

  di('5. México');
  p = '5215510000091'; await t(p, 'Hola', '12'); r = await t(p, 'La quiero'); k = token(r); check(k && /Con PayPal/.test(r) && /whop\.com/.test(r), 'el mensaje de pago trae también PayPal');
  red = await real(`${H}/pp/${k}`, { redirect: 'manual' }); u = new URL(red.headers.get('location')); check(u.searchParams.get('amount') === '149.00' && u.searchParams.get('currency_code') === 'MXN', 'cobra 149 pesos mexicanos');
  r = await t(p, 'mejor paypal'); check(token(r) === k && /\$149 MXN/.test(r) && !/Nequi|Colombia/.test(r), 'si lo pide, en pesos mexicanos');
  await aviso({ custom: k, mc_gross: '149.00', mc_currency: 'MXN' }); check(vendidos(p).length === 1 && vendidos(p)[0].montoMxn === 149 && /\/acceso\//.test(env.join('\n')), 'pago aprobado: se entrega');
  store.updateSettings({ clabeMx: '032180000118359719', clabeTitularMx: 'Titular Prueba' });
  p = '5215510000093'; await t(p, 'Hola', '12'); r = await t(p, 'La quiero');
  check(/\*TRANSFERENCIA[\s\S]*\*OXXO O TARJETA\*|\*TRANSFERENCIA[\s\S]*\*TARJETA\*/.test(r) && /\*PAYPAL\*\n👉 \S+\/pp\//.test(r) && (r.match(/\/pp\//g) || []).length === 1, 'con CLABE: un bloque por medio y PayPal una sola vez', r);
  store.updateSettings({ clabeMx: '' }); env = [];

  di('6. Kits con planes');
  p = '573150000009'; store.saveLead(p, { phone: p, producto: 'sanidad', productoFijado: true, pitchEnviado: true, step: 'PITCH' }); store.agregarMensaje(p, { from: 'bot', text: 'Hola', type: 'text' });
  await flow.enviarPaypal(p); r = env.join('\n'); check(!token(r) && /Cuál plan/.test(r) && /79\.900/.test(r), 'sin plan: pregunta cuál');
  store.saveLead(p, { plan: 'llave' }); env = []; await flow.enviarPaypal(p); r = env.join('\n'); k = token(r); check(k && /US\$/.test(r) && r.includes(require(R + 'ventas').cop(require(R + 'ventas').precioDe(store.getLead(p)))), 'con plan: link con su precio');
  const c = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'paypal.json')))[k]; await aviso({ custom: k, mc_gross: String(c.monto), mc_currency: 'USD' }); check(vendidos(p).length === 1 && vendidos(p)[0].plan === 'llave', 'pago aprobado: entrega el plan que pagó');
  di(mal ? `\n❌ ${mal} mal de ${n}` : `\n✅ ${n} bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di(String(e.stack)); process.exit(1); });
