// 29-dic: "16 dígitos" para OXXO, "en cuanto lo tenga lo envío" y foto como primer mensaje: node scripts/test_fallas_29dic.js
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
  let p, r, l;
  di('1. "El número de 16 dígitos"');
  for (const x of ['Pon el número de 16 dígitos', 'Cuál es el número de 16 dígitos para hacer depósitos vía Oxxo?', 'me han dicho que para depositar tiene que ser 16 dígitos no quiere 18', 'dame el numero de tarjeta', 'número de tarjeta para depositar']) check(intl.pideTarjeta16(x), `sí: ${x}`);
  for (const x of ['pago con tarjeta', 'puedo pagar con tarjeta?', 'ya pagué, el ticket trae 16 dígitos', 'la clabe', 'tengo 16 años']) check(!intl.pideTarjeta16(x), `no: ${x}`);
  store.updateSettings({ oxxoCorreo: 'pagos@example.com', oxxoDireccion: 'Calle 1 | Centro | Ciudad | Estado | 01000' });
  p = '5215500000001'; await t(p, 'Hola', '12'); await t(p, 'quiero pagar');
  r = await t(p, 'Pon el número de 16 dígitos'); check(/No manejamos número de tarjeta/.test(r) && /\/ox\/[0-9a-f]{16}/.test(r) && !/CLABE:/.test(r), 'explica que el código lo reemplaza y manda el link de OXXO');
  r = await t(p, 'Cuál es el número de 16 dígitos?'); l = store.getLead(p); check(/Una persona del equipo/.test(r) && !/\/ox\//.test(r) && l.pidePersona, 'si insiste: se lo saca una persona, con aviso en el panel');
  p = '5215500000002'; await t(p, 'Hola', '12'); r = await t(p, 'tienes el número de 16 dígitos para depositar?'); check(/No manejamos/.test(r) && /\/ox\//.test(r), 'también antes de pedir los datos');
  ox.codigoDe = () => ({ mxn: 149, referencia: '1'.repeat(30), ficha: 'https://x', vence: null });
  r = await t(p, 'y el de 16 dígitos?'); check(/No manejamos/.test(r) && /Este es tu código/.test(r), 'si ya lo sacó: se lo repite');

  di('2. "En cuanto lo tenga lo envío"');
  for (const x of ['en cuanto lo tenga lo envio, estoy ocupada', 'cuando lo tenga se lo envío', 'apenas pueda te lo mando']) check(!v.pideEnvioFisico(x) && v.esPagoPospuesto(x), x);
  for (const x of ['cuánto vale el envío', 'en cuanto sale el envio a Cali', 'cuanto cobran por envio', 'me lo mandan a mi casa']) check(v.pideEnvioFisico(x), `sigue siendo envío: ${x}`);
  check(!v.esPagoPospuesto('cuando lo tenga listo me lo envía'), 'pedir que se lo envíen no es pagar después');
  p = '5215500000003'; await t(p, 'Hola', '12'); await t(p, 'quiero pagar'); r = await t(p, 'en cuanto lo tenga lo envio, estoy ocupada');
  check(/Sin afán/.test(r) && !/envío físico/.test(r), 'México: queda pendiente');
  p = '573000000003'; await t(p, 'Hola', '31'); await t(p, 'pásame los datos de pago'); r = await t(p, 'en cuanto lo tenga lo envio');
  check(/Te guardo el precio/.test(r) && !/envío físico|contra entrega/.test(r), 'Colombia: guarda el precio');

  di('3. El primer mensaje es una foto');
  p = '573000000011'; r = await foto(p, 'Me interesa'); l = store.getLead(p); check(/LISTA/.test(r) && l.esperaProducto && !/comprobante|Mega Pack/.test(r), 'sin anuncio: pregunta qué le interesa');
  r = await t(p, 'Envié información'); check(!/RESPUESTA IA|Mega Pack|comprobante/.test(r), 'el siguiente mensaje no habla de comprobantes');
  r = await t(p, 'Yo elaboro arepas de maíz con queso'); l = store.getLead(p); check(l.guia === 'arepas-negocio' && /Arepas/.test(r), 'dice que hace arepas: recibe la guía de arepas');
  p = '573000000012'; r = await foto(p, '', '31'); l = store.getLead(p); check(l.guia === 'arepas-negocio' && l.adId === '31' && l.ctwaClid && /31\.900/.test(r) && !/LISTA/.test(r), 'con anuncio: guarda el anuncio y manda la presentación');
  p = '573000000013'; r = await foto(p, '', null, { tituloAnuncio: 'Guía Visual: Arepas y Masas' }); check(store.getLead(p).guia === 'arepas-negocio' && /31\.900/.test(r), 'pantallazo del anuncio: manda ese producto');
  p = '5215500000011'; r = await foto(p, '', '12'); check(store.getLead(p).guia === 'apicultura-mx' && /149/.test(r) && !/31\.900/.test(r), 'México con anuncio: presentación en pesos mexicanos');
  p = '5215500000012'; r = await foto(p); check(/LISTA/.test(r), 'México sin anuncio: pregunta');
  p = '51900000011'; r = await foto(p); check(!/LISTA/.test(r) && r, 'otros países: igual que antes');
  p = '573000000014'; await t(p, 'Hola', '31'); r = await foto(p); check(!/LISTA/.test(r) && /imagen/i.test(r), 'foto a mitad del chat: igual que antes');
  p = '573000000015'; await t(p, 'Hola', '31'); await t(p, 'pásame los datos de pago'); r = await foto(p, '', null, { isValid: true, esComprobante: true, amount: 31900, reference: 'M123', bank: 'NEQUI' }); check(/verificado/i.test(r), 'un comprobante normal se entrega igual');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
