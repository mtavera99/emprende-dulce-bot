// 28-dic: la IA ofrece "la muestra gratis en PDF" con sus palabras y el cliente dice "Sí": sale la muestra, no las cuentas (México y Colombia).
//   node scripts/test_fallas_28dic_b.js   (carpeta de datos temporal; no envía ni cobra nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'f28b-'));
Object.assign(process.env, { GEMINI_API_KEY: 'x', GEMINI_BASE_URL: 'http://fake', PANEL_TOKEN: 'prueba', BOT_WHATSAPP: '573000000000', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23',
  WHOP_API_KEY: 'x', WHOP_ACCOUNT_ID: 'biz_x', WHOP_PRODUCT_ID: 'p', WHOP_PRODUCT_ID_GUIAS: 'g', WHOP_METODOS_MX: 'oxxo,spei' });
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
const guia = (slug, x, archivos) => { const G = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '📘', precio: 31900, paginas: 60, fichas: 49, ...x })); for (const f of archivos) fs.writeFileSync(path.join(G, f), 'x'); };
const F = ['guia.pdf', 'muestra.pdf', 'portada.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg'];
guia('bambu-mx', { titulo: 'Construcción con Bambú', pais: 'MX', mxn: 149, mxnDescuento: 119, keywords: 'bambu', metaIds: ['111'] }, F);
guia('acordeones', { titulo: 'Reparación de Acordeones', keywords: 'acordeon', metaIds: ['222'] }, [...F, 'unidad.pdf']);
global.fetch = async (u) => { const r = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => '', arrayBuffer: async () => 0 });
  return /checkout_configurations/.test(String(u)) ? r({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) : r({ candidates: [{ content: { parts: [{ text: global.RIA || 'RESPUESTA IA' }] }, finishReason: 'STOP' }] }); };
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const e = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = e((to, t) => t); wa.sendImage = e((to, u) => 'img ' + u); wa.sendAudio = e(() => 'audio'); wa.sendDocument = e((to, u) => 'doc ' + u);
wa.sendButtons = wa.sendInteractiveButtons = e((to, b) => 'btn ' + b); wa.sendList = e(() => 'lista'); wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), intl = require(R + 'internacional'), ox = require(R + 'oxxoPagina');
let mal = 0, n = 0; const di = console.log; const check = (ok, t) => { n++; di(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; di('     ', env.join('\n').slice(0, 700)); } };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di(...a)); console.warn = console.error = () => {};
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Guía' } } : {}) }); return env.join('\n'); };
(async () => {
  const OFRECE = ['La guía cuesta *$149 MXN* en pago único. ¿Quiere ver primero la muestra gratis en PDF, o le cuento más de algún tema? 🥡', '¿Te gustaría ver la muestra gratis con el nombre de tu negocio?',
    '¿Le envío gratis la muestra para que la revise?', '¿Te gustaría que te genere la planilla de muestra gratis con el nombre de tu bar?', '¿Te envío la muestra gratis?', 'Escribe *MUESTRA* y te las envío gratis 🎁'];
  for (const x of OFRECE) check(v.ofrecioMuestraGratis(x), 'ofrece la muestra: ' + x.slice(-70));
  for (const x of ['¿Te paso los datos de pago o prefieres ver la muestra?', '¿La aprovechas de una vez por los $149 pesos o prefieres revisar primero la muestra?', '¿Pudiste ver la muestra?', '¿Ya viste la muestra que te envié?',
    'Ahí tienes la muestra 👆 ¿Te gustó? ¿Quieres la guía completa?', '¿La quieres completa?', 'La muestra está arriba. ¿Te paso los datos?']) check(!v.ofrecioMuestraGratis(x), 'no es solo la muestra: ' + x.slice(-70));
  const IA = OFRECE[0];
  for (const [ref, pais, tel] of [['111', 'México', '52155000003'], ['222', 'Colombia', '57300555003']]) {
    let i = 0; const nuevo = async () => { const p = tel + String(10 + i++).slice(-2); await t(p, '¡Hola! Quiero más información', ref); const l = store.getLead(p) || {}; if (l.muestraEnviada) store.saveLead(p, { muestraEnviada: false, step: 'PITCH_ENVIADO' }); global.RIA = IA; await t(p, 'Tengo una inquietud sobre el material que ofrecen'); global.RIA = ''; return p; };
    for (const x of ['Si', 'Sí por favor', 'Claro']) { const p = await nuevo(); const r = await t(p, x); check(/doc .*muestra/.test(r) && !/CLABE|Nequi|whop/.test(r.replace(/^doc.*$/m, '')), `${pais}: "${x}" a la oferta de la IA → muestra, no cuentas`); }
    const p = await nuevo(); check(/whop|\/ox\/|CLABE|Nequi/.test(await t(p, 'La quiero comprar, pásame los datos de pago')), `${pais}: pedir los datos sigue mandando las cuentas`);
    check(/whop|\/ox\/|CLABE|Nequi/.test(await (async () => { const q = tel + '90'; await t(q, '¡Hola! Quiero más información', ref); store.saveLead(q, { muestraEnviada: true }); return t(q, 'Quiero comprar'); })()), `${pais}: comprar sigue igual`);
  }
  // 29-dic: la pregunta no repite "muestra" ("¿Te la envío?") o la IA la describe y no la manda
  const O29 = ['La guía te sirve para prepararte desde antes. Si gustas, te mando la muestra gratis para que la revises con calma. ¿Te la envío?', 'La guía no trae NIV confidenciales por marca. Con la muestra gratis puede comparar sin pagar 🚗 ¿Se la comparto?', 'Lo más cercano es la Unidad 3. Si gusta, le comparto la muestra gratis para que lo confirme.'];
  for (const x of O29) check(v.ofrecioMuestraGratis(x), 'ofrece la muestra: ' + x.slice(-60));
  for (const x of ['Ya te envié la muestra. ¿Te la envío otra vez con los datos de pago?', 'La muestra está arriba 👆 Son $149 MXN. Pagas por transferencia. ¿Te la envío?', 'Si gustas te paso los datos de pago.', 'Revisa la muestra y me cuentas.', 'La guía completa cuesta $149. ¿Te la envío?']) check(!v.ofrecioMuestraGratis(x), 'no es la muestra: ' + x.slice(-60));
  const DESC = '¡Va! 🎁 La muestra gratis es un PDF con la portada y las primeras fichas, para que veas cómo viene explicada la guía. Revísala con calma y me cuentas qué te parece.';
  check(v.iaCreeMuestraEnviada(DESC) && !v.iaCreeMuestraEnviada('La muestra es un PDF con las primeras fichas. ¿Te la envío?'), 'reconoce cuando la IA la describe sin mandarla');
  for (const [ref, pais, tel] of [['111', 'México', '52155000004'], ['222', 'Colombia', '57300555004']]) {
    let i = 0; const nuevo = async (ia, extra) => { const p = tel + String(10 + i++).slice(-2); await t(p, '¡Hola! Quiero más información', ref); store.saveLead(p, { muestraEnviada: false, step: 'PITCH_ENVIADO', ...(extra || {}) }); store.agregarMensaje(p, { from: 'bot', text: ia, type: 'text' }); return p; };
    const bien = (r) => /doc .*muestra/.test(r) && !/CLABE|Nequi|whop|\/ox\//.test(r.replace(/^doc.*$/m, ''));
    for (const [ia, x] of [[O29[0], 'si está bien'], [O29[1], 'Okey'], [O29[2], 'Ok']]) check(bien(await t(await nuevo(ia), x)), `${pais}: "${x}" → muestra, no cuentas`);
    check(bien(await t(await nuevo(O29[1], { step: 'DATOS_PAGO_ENVIADOS', status: 'ESPERA_PAGO' }), 'Okey')), `${pais}: ya tenía las cuentas y acepta la muestra → muestra`);
    global.RIA = DESC; check(/doc .*muestra/.test(await t(await nuevo('¿Tienes alguna duda del material?'), 'Tengo una inquietud sobre el material de la unidad cuatro')), `${pais}: la IA la describe → sale el PDF`);
    check(!/doc .*muestra/.test(await t(await nuevo('Tu pago es de $149. ¿Te paso los datos?'), 'Si')), `${pais}: "Si" a los datos no manda la muestra`);
  }
  // 30-dic: "te puedo pasar la muestra gratis, ¿te gustaría verla?" → "Si" mandaba las cuentas
  const O30 = ['Te sirve totalmente, empieza desde cero. Si quieres revisar el nivel antes, te puedo pasar la muestra gratis, ¿te gustaría verla?', 'Tengo una muestra gratis con las primeras fichas. ¿Quieres revisarla primero?', 'Le puedo compartir la muestra gratis. ¿Le gustaría recibirla?'];
  for (const x of O30) check(v.ofrecioMuestraGratis(x), 'ofrece la muestra: ' + x.slice(-60));
  for (const x of ['La guía trae 49 fichas. ¿Te gustaría verla?', 'La muestra está arriba 👆 ¿Quieres verla?', 'Ya te mandé la muestra. La guía cuesta $149. Pagas por transferencia. ¿Te gustaría recibirla?', 'Ya viste la muestra. ¿Quieres recibirla completa?']) check(!v.ofrecioMuestraGratis(x), 'no es la muestra: ' + x.slice(-60));
  for (const [ref, pais, tel] of [['111', 'México', '5215500000510'], ['222', 'Colombia', '5730055500510']]) {
    await t(tel, '¡Hola! Quiero más información', ref); store.saveLead(tel, { muestraEnviada: false, step: 'PITCH_ENVIADO' }); store.agregarMensaje(tel, { from: 'bot', text: O30[0], type: 'text' });
    const r = await t(tel, 'Si'); check(/doc .*muestra/.test(r) && !/CLABE|Nequi|whop|\/ox\//.test(r.replace(/^doc.*$/m, '')), `${pais}: "Si" a "¿te gustaría verla?" → muestra, no cuentas`);
  }
  di(`\n${n - mal}/${n} bien`); process.exit(mal ? 1 : 0);
})();
