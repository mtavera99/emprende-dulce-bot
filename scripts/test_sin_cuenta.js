// 31-dic: "No tengo cuenta bancaria" (México), "el domingo que recargo Yape" (Perú) y "pailería": node scripts/test_sin_cuenta.js
// Carpeta de datos temporal; no envía ni cobra nada real.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sincta-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', INTL_TASA_COP: '3430',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'PAYPAL_COMERCIO', 'LINK_PAGO']) delete process.env[k];
const guia = (slug, d) => { const g = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(g, { recursive: true });
  fs.writeFileSync(path.join(g, 'info.json'), JSON.stringify({ slug, activa: true, precio: 31900, paginas: 60, fichas: 49, unidades: ['A'], ...d }));
  for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(g, f), 'x'); };
guia('apicultura-mx', { titulo: 'Apicultura en México', pais: 'MX', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
guia('caldereria-mx', { titulo: 'Calderería y Trazado de Lámina y Placa: Guía Práctica del Taller', base: 'caldereria', pais: 'MX', mxn: 149, mxnDescuento: 119, metaIds: ['13'] });
guia('soldadoras-inverter', { titulo: 'Reparación de Soldadoras Inverter', metaIds: ['32'] });
guia('cuyes-pe', { titulo: 'Cría de Cuyes para Carne y Venta', pais: 'PE', pen: 22.9, penDescuento: 17.9, metaIds: ['51'] });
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

  const cod = (x) => /\/ox\//.test(x), clabe = (x) => /CLABE/.test(x);
  di('1. No tiene cuenta (México)');
  for (const x of ['No tengo cuenta bancaria', 'Que no tengo cuenta bancaria', 'Hola buenos días cómo es el pago no tengo cuenta', 'No cuento con tarjeta.', 'no manejo bancos', 'estoy sin tarjeta']) check(intl.sinCuenta(x) && intl.pideMedioMx(x, true) === 'oxxo', x);
  for (const x of ['¿cuál es la cuenta?', 'no tengo la cuenta, mándamela', 'no tengo dinero en la cuenta', 'Si pero no tengo plata todavía en la cuenta', 'no tengo cuenta con saldo', 'ya pagué sin problema', 'no me sale la cuenta']) check(!intl.sinCuenta(x), `no aplica: ${x}`);
  check(intl.pideMedioMx('pásame la cuenta', true) === 'spei', '"pásame la cuenta" sigue dando la transferencia');
  await nuevo(); await t(p, 'quiero pagar'); r = await t(p, 'No tengo cuenta bancaria'); check(cod(r) && !clabe(r), 'recibe el link de su código de OXXO y no la CLABE');
  await nuevo(); await t(p, 'quiero pagar'); await t(p, 'el lunes deposito, donde estoy no hay Oxxo'); r = await t(p, 'Que no tengo cuenta bancaria');
  check(/No necesitas cuenta bancaria/.test(r) && !clabe(r) && !cod(r) && /149/.test(r), 'si quedó en pagar el lunes, le explica y espera');
  check(store.getLead(p).pagoPospuesto.dia, 'se mantiene la espera');
  di('2. Paga otro día al recargar (Perú)');
  for (const x of ['sería para el día domingo o lunes para recargar yape', 'el sábado recargo mi yape', 'mañana recargo y te pago', 'para el día viernes te pago']) check(v.diaDePago(x), x);
  for (const x of ['¿el lunes atienden?', 'el domingo es la feria', 'recargo el celular', 'quiero comprar']) check(!v.diaDePago(x), `no aplica: ${x}`);
  p = '51999000111'; await t(p, 'Hola', '51'); r = await t(p, 'Pero deseo en Word y en WhatsApp para poder descargarlo a mi maquina porque ya no cuento con el suficiente almacenamiento en mi celular. Y sería para el día domingo o lunes pata recargar yape.');
  check(/te respeto el precio/.test(r) && /22\.90/.test(r) && /PDF/.test(r) && !/\/yp\/|whop/.test(r), 'le respeta el precio, aclara el PDF y no manda las cuentas');
  { const real = Date.now, antes = store.obtenerConversacion(p).messages.length; for (const m of [16, 30, 120, 600, 1100]) { const a = real() + m * MIN; Date.now = () => a; await seg.ejecutarRescate15(a); await seg.ejecutarSeguimientos(a); } Date.now = real; check(store.obtenerConversacion(p).messages.length === antes, 'no le insiste antes'); }
  di('3. Pailería');
  const cat = require(R + 'guias/catalogo');
  check((cat.porNombre('Cuánto cobrar por un trabajo de paileria o soldadura en general', 'MX') || {}).slug === 'caldereria-mx', 'lleva a Calderería de México');
  p = '5215500000900'; await t(p, '¡Hola! Quiero más información'); r = await t(p, 'Cuánto cobrar por un trabajo de paileria'); check(/Calderería/.test(r) && !/una persona/.test(r), 'sin anuncio: recibe la guía y no queda en espera');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((e) => { di('ERROR', e.stack); process.exit(1); });
