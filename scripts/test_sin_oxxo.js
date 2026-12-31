// 31-dic (México): "el lunes deposito, donde estoy no hay Oxxo" y "aquí no hay OXXO" no reciben el código de OXXO: node scripts/test_sin_oxxo.js
// Carpeta de datos temporal; no envía ni cobra nada real.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sinox-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', INTL_TASA_COP: '3430',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'PAYPAL_COMERCIO', 'LINK_PAGO']) delete process.env[k];
const guia = (slug, d) => { const g = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(g, { recursive: true });
  fs.writeFileSync(path.join(g, 'info.json'), JSON.stringify({ slug, activa: true, precio: 31900, paginas: 60, fichas: 49, unidades: ['A'], ...d }));
  for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(g, f), 'x'); };
guia('apicultura-mx', { titulo: 'Apicultura en México', pais: 'MX', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
guia('arepas-negocio', { titulo: 'Producción de Arepas y Masas', metaIds: ['31'], palabrasClave: ['guía de arepas'] });
let ia = 'RESPUESTA IA.';
global.fetch = async (u) => { const r = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => '', arrayBuffer: async () => 0 });
  return /checkout_configurations/.test(String(u)) ? r({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) : r({ candidates: [{ content: { parts: [{ text: ia }] }, finishReason: 'STOP' }] }); };
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const envio = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => t); wa.sendImage = envio((to, u) => 'img ' + u); wa.sendAudio = envio(() => 'audio'); wa.sendDocument = envio((to, u) => 'doc ' + u);
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b); wa.sendList = envio((to, t) => 'LISTA ' + t); wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'image/jpeg' });
const ocr = require(R + 'ocrValidator'); let lectura = {}; ocr.validateReceipt = async () => lectura;
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), ox = require(R + 'oxxoPagina'), v = require(R + 'ventas'), intl = require(R + 'internacional');
let mal = 0, n = 0; const di = console.log; const check = (ok, t) => { n++; di(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; di(env.join('\n').slice(0, 1200)); } };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di(...a)); console.warn = console.error = () => {};
const ref = (r) => (r ? { referral: { source_type: 'ad', source_id: r, ctwa_clid: 'c' } } : {});
const t = async (p, b, r) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...ref(r) }); return env.join('\n'); };
const foto = async (p, caption, r, l = {}) => { env = []; lectura = { isValid: false, esComprobante: false, reason: 'no', ...l }; await flow.handleIncomingMessage(p, { type: 'image', image: { id: 'm1', ...(caption ? { caption } : {}) }, ...ref(r) }); return env.join('\n'); };
(async () => {
  const seg = require(R + 'seguimiento'), H = 3600e3, MIN = 60e3;
  const pagos = (x) => /Elige cómo pagar|\/ox\/|whop\.com/.test(x), hayMuestra = (x) => /Ahí tienes la muestra/.test(x);
  const g = require(R + 'guias/catalogo').get('apicultura-mx');
  const s1 = (p) => { const x = intl.textoSeguimientoGuia(1, g, store.getLead(p), p); store.agregarMensaje(p, { from: 'bot', text: `[SEGUIMIENTO 1/4] ${x}`, type: 'text' }); return x; };
  let p, r, k = 100; const nuevo = async () => { p = '5215500000' + (++k); await t(p, 'Hola', '12'); return p; };
  store.updateSettings({ oxxoCorreo: 'pagos@example.com', clabeMx: '032180000118359719', oxxoDireccion: 'Calle 1 | Centro | Ciudad | Estado | 01000' });

  const pag = (x) => /\/ox\//.test(x);
  di('1. Reconoce que no tiene OXXO');
  for (const x of ['Si pero el lunes deposito donde estoy no hay Oxxo', 'Pero yo vivo en la sierra aquí no ay Oxxo', 'Donde vivo es un rancho.no ai oxxo ni bancos', 'Aquí  no hay  tiendas.OXXO. para  hacer  los pagos.', 'no tengo un oxxo cerca', 'Oxxo no hay por acá', 'aquí estoy sin oxxo']) check(intl.sinOxxo(x) && intl.pideMedioMx(x, true) !== 'oxxo', x);
  for (const x of ['¿Cuál es la cuenta en oxxo?', 'No tengo el código de oxxo', 'No manejo tarjeta ni banco, yo siempre pago en oxxo', 'Sin un número de 16 dígitos, no podré hacer el depósito en Oxxo', 'No. D cuenta en oxxo por favor', 'mañana le deposito en oxxo', 'no hay número para pagar en oxxo?']) check(!intl.sinOxxo(x) && intl.pideMedioMx(x, true) === 'oxxo', `sigue pidiendo OXXO: ${x}`);
  di('2. Dice qué día paga');
  await nuevo(); await t(p, 'quiero pagar'); store.saveLead(p, { intlDescuento: true }); r = await t(p, 'Si pero el lunes deposito donde estoy no hay Oxxo');
  check(/te respeto el precio/.test(r) && /119/.test(r) && /transferencia/.test(r) && !pag(r), 'le respeta el precio y no manda el código');
  check(store.getLead(p).pagoPospuesto.dia, 'queda anotado el día');
  { const real = Date.now, antes = store.obtenerConversacion(p).messages.length; for (const m of [16, 30, 120, 600, 1100]) { const a = real() + m * MIN; Date.now = () => a; await seg.ejecutarRescate15(a); await seg.ejecutarSeguimientos(a); } Date.now = real; check(store.obtenerConversacion(p).messages.length === antes, 'no le insiste antes'); }
  di('3. No dice qué día');
  await nuevo(); r = await t(p, 'Aquí no hay OXXO'); check(/No necesitas tener un OXXO/.test(r) && /CLABE/.test(r), 'recibe la transferencia y la tarjeta');
  check(store.getLead(p).status === 'ESPERA_PAGO', 'queda esperando el pago');
  r = await t(p, 'es que aquí no hay oxxo'); check(!/No necesitas tener un OXXO/.test(r), 'la segunda vez sigue la IA, sin repetir');
  await nuevo(); r = await t(p, 'Mañana le deposito en oxxo'); check(pag(r), 'quien sí va a OXXO recibe su link');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
