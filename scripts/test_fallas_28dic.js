// 28-dic: (1) "no he recibido nada" manda la muestra; (2) avisar que va a OXXO o pedir su cuenta no promete una persona;
// (3) "reenvía los datos para pagarte y ya no me escribas más" es querer pagar; (4) pedir envío por transportadora aclara que es un PDF.
//   node scripts/test_fallas_28dic.js   (carpeta de datos temporal; no envía ni cobra nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'f28-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', PANEL_TOKEN: 'prueba', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
const guia = (slug, x, archivos) => { const G = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '📘', precio: 31900, paginas: 60, fichas: 49, ...x })); for (const f of archivos) fs.writeFileSync(path.join(G, f), 'x'); };
const F = ['guia.pdf', 'muestra.pdf', 'portada.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg'];
guia('bambu-mx', { titulo: 'Construcción con Bambú', pais: 'MX', mxn: 149, mxnDescuento: 119, keywords: 'bambu', metaIds: ['111'] }, F);
guia('acordeones', { titulo: 'Reparación de Acordeones', keywords: 'acordeon', metaIds: ['222'] }, [...F, 'unidad.pdf']);
global.fetch = async (u) => { const r = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => '', arrayBuffer: async () => 0 });
  return /checkout_configurations/.test(String(u)) ? r({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) : r({ candidates: [{ content: { parts: [{ text: 'RESPUESTA IA' }] }, finishReason: 'STOP' }] }); };
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const e = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = e((to, t) => t); wa.sendImage = e((to, u) => 'img ' + u); wa.sendAudio = e(() => 'audio'); wa.sendDocument = e((to, u) => 'doc ' + u);
wa.sendButtons = wa.sendInteractiveButtons = e((to, b) => 'btn ' + b); wa.sendList = e(() => 'lista'); wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), intl = require(R + 'internacional'), ox = require(R + 'oxxoPagina');
let mal = 0, n = 0; const di = console.log; const check = (ok, t) => { n++; di(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; di('     ', env.join('\n').slice(0, 700)); } };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di(...a)); console.warn = console.error = () => {};
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Guía' } } : {}) }); return env.join('\n'); };
const PERSONA = /una persona del equipo/;
(async () => {
  // Reconocer
  for (const x of ['No he recibido nada...', 'Pues ya, pero no me Yego nada...', 'Te digo que se borró..', 'Te digo que se borrooolo', 'Haber si me comparte la portada?!!!', 'Mi teléfono no guarda mensajes pasado, cada día se actualiza y se borró.']) check(v.esperaVerMuestra(x), 'espera la muestra: ' + x);
  for (const x of ['Por correo electrónico no me llega nada. Ya he realizado antes compra', 'No me abre el link', 'Ya pagué y no me llegó nada', 'Quiero más información', 'No tengo plata', 'Se borró el comprobante']) check(!v.esperaVerMuestra(x), 'no es la muestra: ' + x);
  for (const x of ['Reenvía los datos para pagarte y así ya no me escribas más', 'Mándame la cuenta para depositar y no me escribas más']) check(!v.esRechazo(x) && v.pideDatosYSilencio(x), 'quiere pagar: ' + x);
  for (const x of ['No me escribas más', 'No gracias', 'No me mandes más mensajes', 'No me mande los datos para pagar, no me escriba más', 'Ya no me escriban que no voy a comprar']) check(v.esRechazo(x) === 'fuerte', 'sigue siendo rechazo: ' + x);
  for (const x of ['Ok, como en 2 horas podré ir al oxxo', 'Mañana le deposito en oxxo', 'Ahorita voy al oxxo']) check(intl.avisaQueVaOxxo(x), 'va a OXXO: ' + x);
  for (const x of ['Me envia el número de cuenta para depositar en oxxo', '¿Cómo pago en oxxo?', 'Ya pagué en el oxxo', 'No puedo ir al oxxo', 'pago el OXXO mándeme la cuenta']) check(!intl.avisaQueVaOxxo(x), 'no avisa: ' + x);
  for (const x of ['enviemela por.intra Rapidisimo a mi pueblo. Pago contra entrega', '¿Por Inter Rapidísimo o cómo llega?', 'La envían por Servientrega?', 'Cuánto vale el envío a Cali', 'Envíemela a mi casa']) check(v.pideEnvioFisico(x) && !v.pideRecibirPrimero(x), 'envío físico: ' + x);
  for (const x of ['Le envío el pago mañana', 'Mándeme la guía y yo le pago', 'Pago contra entrega', '¿Cuánto le envío al nequi?', 'Envíame la muestra', 'Tengo una empresa de transporte']) check(!v.pideEnvioFisico(x), 'no es envío: ' + x);
  check(v.pideRecibirPrimero('Pago contra entrega'), '"pago contra entrega" sin transportadora sigue dando la unidad gratis');

  // México: muestra que no ve
  const a = '5215500000101';
  await t(a, '¡Hola! Quiero más información', '111');
  check(/doc .*muestra/.test(await t(a, 'No he recibido nada...')), 'México: "no he recibido nada" manda la muestra');
  check(/vista1/.test(await t(a, 'Haber si me comparte la portada?')), 'México: ya la tenía y la pide otra vez → en imágenes');
  check(/doc .*muestra/.test(await t(a, 'Te digo que se borró')), 'México: se le borró → otra vez el PDF');
  check(/RESPUESTA IA/.test(await t(a, 'No he recibido nada')), 'México: después de eso no se repite más, responde la IA');

  // México: OXXO con la página de un botón
  store.updateSettings({ oxxoCorreo: 'a@example.com' });
  const b = '5215500000102';
  await t(b, '¡Hola! Quiero más información', '111');
  let r = await t(b, 'Si pero será por oxxo');
  check(/\/ox\//.test(r) && !PERSONA.test(r), 'pide OXXO → link de su código');
  r = await t(b, 'Ok, como en 2 horas podré ir al oxxo');
  check(/\/ox\//.test(r) && !PERSONA.test(r), 'avisa que va y no ha sacado el código → se lo recuerda, sin prometer persona');
  r = await t(b, 'Me envia el número de cuenta para depositar en oxxo');
  check(/no necesitas número de cuenta/.test(r) && /\/ox\//.test(r), 'pide la cuenta para OXXO → le explica y le da el link');
  check(PERSONA.test(await t(b, 'La cuenta para depositar en oxxo')), 'si insiste otra vez lo ayuda una persona');
  const c = '5215500000103';
  await t(c, '¡Hola! Quiero más información', '111'); await t(c, 'Oxxo');
  const DB = path.join(process.env.DATA_DIR, 'oxxo_codigos.json'), db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  const cod = ox.codigoDe(c, 'bambu-mx', 149);
  if (!cod) { const k = Object.keys(db).find((x) => db[x].phone === c); Object.assign(db[k], { codigo: true, referencia: '871017000000000000000000149009', vence: Date.now() + 9e8 }); fs.writeFileSync(DB, JSON.stringify(db)); }
  r = await t(c, 'Ahorita voy al oxxo');
  check((ox.codigoDe(c, 'bambu-mx', 149) ? /87101/ : /\/ox\//).test(r) && !PERSONA.test(r), 'avisa que va y ya tiene código → le repite el número');
  check(PERSONA.test(await t(c, 'No entiendo como pagar en oxxo')) || /87101/.test(env.join()), 'si se enreda, sigue recibiendo ayuda');
  // Sin la página encendida
  store.updateSettings({ oxxoCorreo: '' });
  const d = '5215500000104';
  await t(d, '¡Hola! Quiero más información', '111'); await t(d, 'Oxxo');
  r = await t(d, 'Ok, como en 2 horas podré ir al oxxo');
  check(/Quedo pendiente/.test(r) && !PERSONA.test(r), 'página apagada: avisar que va → queda pendiente del ticket');

  // México: quiere pagar y que no le escriban más
  const f = '5215500000105';
  await t(f, '¡Hola! Quiero más información', '111');
  r = await t(f, 'Reenvía los datos para pagarte y así ya no me escribas más');
  check(/whop|\/ox\//.test(r) && !(store.getLead(f) || {}).optOut, 'manda los datos y no lo da de baja');
  check(/no te escribo más/.test(await t(f, 'No me escribas más')), 'el rechazo de verdad sigue funcionando');

  // Colombia: "reenvíame los datos" son las cuentas, no la muestra
  const h = '573100000107';
  await t(h, '¡Hola! Quiero más información', '222'); await t(h, 'Muestra gratis');
  r = await t(h, 'Me reenvía los datos por favor');
  check(!/doc .*muestra|vista1/.test(r), 'Colombia: "me reenvía los datos" no manda otra vez la muestra');

  // Colombia: transportadora
  const g = '573100000106';
  await t(g, '¡Hola! Quiero más información', '222');
  r = await t(g, 'Si quiero comprar la guia enviemela por.intra Rapidisimo a mi pueblo. Pago contra entrega');
  check(/no un libro impreso/.test(r) && !/unidad/.test(r), 'Colombia: transportadora → aclara que es un PDF');
  check(/Nequi/.test(await t(g, 'Sí')), 'y con "Sí" recibe las cuentas');
  di(mal ? `\n❌ ${mal} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
})().catch((x) => { di('ERROR', x); process.exit(1); });
