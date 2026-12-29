// 29-dic: chat en pausa por no saber el anuncio y "Empanadas" a la guía correcta: node scripts/test_fallas_29dic_c.js
// Carpeta de datos temporal; no envía ni cobra nada real.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'f29-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', INTL_TASA_COP: '3430',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'PAYPAL_COMERCIO', 'LINK_PAGO']) delete process.env[k];
const guia = (slug, d) => { const g = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(g, { recursive: true });
  fs.writeFileSync(path.join(g, 'info.json'), JSON.stringify({ slug, activa: true, precio: 31900, paginas: 60, fichas: 49, unidades: ['A'], ...d }));
  for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(g, f), 'x'); };
guia('apicultura-mx', { titulo: 'Apicultura en México', pais: 'MX', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
guia('arepas-negocio', { titulo: 'Producción de Arepas y Masas', metaIds: ['31'], palabrasClave: ['guía de arepas'] });
guia('comida-callejera', { titulo: 'Comida Callejera Colombiana para Vender', palabrasClave: ['empanadas', 'comida callejera', 'salchipapas'] });
guia('empanadas-negocio', { titulo: 'Empanadas para Vender: Masa, Rellenos y Costos', metaIds: ['41'] });
global.fetch = async (u) => { const r = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => '', arrayBuffer: async () => 0 });
  return /checkout_configurations/.test(String(u)) ? r({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) : r({ candidates: [{ content: { parts: [{ text: 'RESPUESTA IA.' }] }, finishReason: 'STOP' }] }); };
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
  const cat = require(R + 'guias/catalogo'), G = 'empanadas-negocio', info = '¡Hola! Me gustaría conseguir más información sobre esto.';
  let p, r, k = 100; const otro = () => (p = '573000000' + (++k)); const real = Date.now, adelanta = (h) => { const a = real(); Date.now = () => a + h * 3600e3 + (real() - a); };
  di('1. Vuelve a escribir sin decir qué anuncio vio');
  otro(); r = await t(p, info); check(/LISTA/.test(r), 'pregunta con la lista');
  r = await t(p, info); check(/LISTA/.test(r) && !store.isPaused(p), 'lo repite: vuelve a mandar la lista');
  store.saveLead(p, { preguntasProducto: 2, listasReenviadas: 2, esperaProducto: true }); adelanta(70);
  r = await t(p, info); check(/LISTA/.test(r) && !store.isPaused(p), 'vuelve 3 días después: la lista otra vez, sin pausa'); Date.now = real;
  di('2. En pausa por no saber el anuncio');
  const pausado = async () => { otro(); await t(p, 'Hola'); store.saveLead(p, { preguntasProducto: 2, listasReenviadas: 2 }); r = await t(p, 'algo raro que vi por ahi xyz'); check(store.isPaused(p) && /una persona del equipo/.test(r), 'queda en pausa'); };
  await pausado(); r = await t(p, 'no se'); check(!r && store.isPaused(p), 'si no aclara, sigue en silencio');
  r = await t(p, 'Quiero vender empanafa'); check(store.getLead(p).guia === G && /31\.900/.test(r) && !store.isPaused(p), '"empanafa": recibe la guía de empanadas');
  await pausado(); r = await t(p, 'era el de saneamiento'); check(store.getLead(p).producto === 'sanidad' && r && !store.isPaused(p), 'también los kits');
  await pausado(); store.agregarMensaje(p, { from: 'operador', text: 'Hola, soy Manuel', type: 'text' }); r = await t(p, 'empanadas'); check(!r && store.isPaused(p), 'si ya lo atiende una persona, el bot no se mete');
  otro(); await t(p, 'Hola', '31'); store.setPaused(p, true); r = await t(p, 'empanadas'); check(!r && store.isPaused(p), 'una pausa puesta a mano se respeta');
  di('3. "Empanadas"');
  for (const x of ['Empanadas', 'empanada', 'Quiero vender empanadas', 'Empanadas congeladas y fritura', 'empanafas']) { otro(); await t(p, info); await t(p, x); check(store.getLead(p).guia === G, x); }
  for (const x of ['comida callejera', 'salchipapas y empanadas']) { otro(); await t(p, info); await t(p, x); check(store.getLead(p).guia === 'comida-callejera', `${x}: comida callejera`); }
  otro(); await t(p, info); await t(p, 'arepas'); check(store.getLead(p).guia === 'arepas-negocio', 'arepas sigue igual');
  for (const x of ['buenos dias señor', 'cuanto cuesta el envio', 'quiero trabajar con ustedes', 'necesito empleo']) check(!cat.porNombre(x), `no adivina: ${x}`);
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
