// 29-dic (México): "Sí" a ver unas páginas manda la muestra, y a quien dijo qué día paga no se le cobra antes: node scripts/test_fallas_29dic_b.js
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
  store.updateSettings({ oxxoCorreo: 'pagos@example.com', oxxoDireccion: 'Calle 1 | Centro | Ciudad | Estado | 01000' });

  di('1. "Sí" a ver unas páginas');
  await nuevo(); r = s1(p); check(/Responde \*SÍ\* y te las envío/.test(r) && /\*COMPRAR\*/.test(r) && !/te paso los datos|te paso tu link/.test(r), 'el mensaje pide el SÍ para una sola cosa');
  for (const x of ['Si', 'Sí, por favor!!!', 'si claro', 'Si ,claro', 'Si estavien', 'Si fuera posible si por favor', 'ok']) { await nuevo(); s1(p); r = await t(p, x); check(hayMuestra(r) && !pagos(r), `${x}: recibe la muestra`); }
  for (const x of ['comprar', 'la quiero', 'pásame los datos de pago', 'Si, la quiero comprar']) { await nuevo(); s1(p); r = await t(p, x); check(pagos(r) && !hayMuestra(r), `${x}: recibe los datos de pago`); }
  await nuevo(); await t(p, 'quiero pagar'); s1(p); r = await t(p, 'Si'); check(hayMuestra(r) && !pagos(r), 'también si ya tenía los datos');
  await nuevo(); store.agregarMensaje(p, { from: 'bot', text: '[SEGUIMIENTO 1/4] ¿Quieres ver antes unas páginas de la guía *X*? Escribe *MUESTRA* y te las envío gratis 🎁 Si la quieres, responde *SÍ* y te paso los datos de pago ($149 MXN).', type: 'text' });
  r = await t(p, 'Si'); check(hayMuestra(r) && !pagos(r), 'los que ya recibieron el mensaje viejo, igual');
  r = await t(p, 'Si'); check(pagos(r), 'después de la muestra, el "Sí" sí es para pagar');
  await nuevo(); store.agregarMensaje(p, { from: 'bot', text: '[SEGUIMIENTO 2/4] ' + intl.textoSeguimientoGuia(2, g, {}, p), type: 'text' }); r = await t(p, 'Si'); check(pagos(r), 'el seguimiento 2 no cambia');

  di('2. Dijo qué día paga');
  for (const x of ['me pagan hasta el 1ro de Enero... Consideras poderme esperar para ese día por favor?', 'regreso en enero, para hacer la compra', 'Pago hasta mañana', 'el viernes te deposito', 'cobro el 15', 'me pagan la próxima semana']) check(v.diaDePago(x), `sí: ${x}`);
  for (const x of ['cuánto cuesta?', 'puedo pagar mañana?', 'más tarde te pago', 'ya pagué el lunes', 'pago con tarjeta', 'el 1 de la lista', 'quiero comprar', 'buenos días, por la mañana', 'pago los 149 pesos', 'trae el 3 tema de compras?']) check(!v.diaDePago(x), `no: ${x}`);
  const historia = async (conDatos) => {
    await nuevo(); if (conDatos) await t(p, 'quiero pagar'); store.saveLead(p, { intlDescuento: true });
    ia = '[ENVIAR_DATOS_PAGO]';
    r = await t(p, 'Me interesa mucho pero me pagan hasta el 1ro de Enero... Consideras poderme esperar para ese día por favor?');
    check(/te respeto el precio/.test(r) && /119/.test(r) && !pagos(r), `le respeta el precio (${conDatos ? 'ya tenía' : 'sin'} datos)`);
    for (const x of ['Te lo agradezco mucho.. entonces me pongo en contacto para ese día ☺️', 'Muchas gracias nuevamente', 'Que pase bonita tarde con su familia', 'Ok']) { r = await t(p, x); check(!pagos(r) && !/comprobante/.test(r), `"${x.slice(0, 30)}": no le cobra`); }
    const real = Date.now; env = []; const antes = store.obtenerConversacion(p).messages.length;
    for (const m of [16, 30, 60, 120, 400, 600, 1100]) { const a = real() + m * MIN; Date.now = () => a; await seg.ejecutarRescate15(a); await seg.ejecutarSeguimientos(a); }
    Date.now = real; check(store.obtenerConversacion(p).messages.length === antes, 'ni rescate ni seguimientos en 18 horas');
    r = await t(p, 'pásame los datos de pago'); check(pagos(r) && !store.getLead(p).pagoPospuesto, 'si los pide antes, se los manda');
    ia = 'RESPUESTA IA.';
  };
  await historia(true); await historia(false);
  await nuevo(); { const real = Date.now; const antes = store.obtenerConversacion(p).messages.length; const a = real() + 40 * MIN; Date.now = () => a; await seg.ejecutarSeguimientos(a); Date.now = real; check(store.obtenerConversacion(p).messages.length > antes, 'control: a los demás sí les sale el seguimiento'); }
  await nuevo(); await t(p, 'quiero pagar'); { const real = Date.now; const antes = store.obtenerConversacion(p).messages.length; const a = real() + 16 * MIN; Date.now = () => a; await seg.ejecutarRescate15(a); Date.now = real; check(store.obtenerConversacion(p).messages.length > antes, 'control: a los demás sí les sale el rescate'); }
  await nuevo(); r = await t(p, 'Mañana le deposito en oxxo'); check(/\/ox\//.test(r) && store.getLead(p).pagoPospuesto.dia, 'si además pide OXXO, recibe su link y queda anotado');
  await nuevo(); r = await t(p, 'mañana te deposito'); const pp = store.getLead(p).pagoPospuesto; check(/Mañana te escribo/.test(r) && pp.recordarAt > Date.now(), '"mañana": queda un recordatorio');
  env = []; await seg.ejecutarRecordatorioPago(pp.recordarAt + MIN); r = env.join('\n'); check(/Como quedamos/.test(r) && /MXN|pesos mexicanos/.test(r) && !/Nequi|\$31\.900/.test(r), 'el recordatorio va en pesos mexicanos'); r = await t(p, 'Si'); check(pagos(r), 'y su "Sí" recibe los datos');
  p = '573000000200'; await t(p, 'Hola', '31'); r = await t(p, 'mañana le consigno'); check(/Te guardo el precio/.test(r) && !store.getLead(p).pagoPospuesto.dia, 'Colombia sigue igual');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
