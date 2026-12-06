// Prueba local del embudo internacional de Moldes (dólares + Whop), sin Meta, Gemini ni Whop reales.
//   node scripts/test_internacional.js
// Usa una carpeta de datos temporal; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'intl-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN;
process.env.META_CAPI_TOKEN = 'x'; process.env.META_PIXEL_ID = '1';
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
process.env.WHOP_API_KEY = 'k'; process.env.WHOP_ACCOUNT_ID = 'biz_test'; process.env.WHOP_PRODUCT_ID = 'prod_test';
process.env.WHOP_WEBHOOK_SECRET = 'ws_' + 'ab'.repeat(32); process.env.BOT_WHATSAPP = '573000000000';
delete process.env.INTL_PRECIO_BASICO; delete process.env.INTL_PRECIO_COMPLETO; delete process.env.INTL_PRECIO_COMPLETO_DESCUENTO;

// fetch simulado: Whop devuelve un checkout; Meta CAPI responde OK
const llamadas = [];
global.fetch = async (url, opts = {}) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  llamadas.push({ url, body, headers: opts.headers });
  if (/checkout_configurations/.test(url)) return { ok: true, status: 200, json: async () => ({ id: 'ch_1', purchase_url: `https://whop.com/checkout/ch_${llamadas.length}` }) };
  return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
};

const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u, c) => { enviados.push({ to, tipo: 'imagen', t: u.split('/').pop() + (c ? ' | ' + c : '') }); return {}; };
wa.sendButtons = async (to, body, botones) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + botones.map((b) => b.id + ':' + b.title).join(' | ') + ']', botones }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u, url: u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'image/jpeg' });
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const seg = require(R + 'seguimiento');
const intl = require(R + 'internacional');
const ventas = require(R + 'ventas');

let fallos = 0;
function check(cond, msg) { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) fallos++; }
function log(phone, quien, out) {
  console.log(`\n[${phone.slice(0, 3)}…${phone.slice(-4)}] CLIENTE: ${quien}`);
  out.forEach((e) => console.log(`   → ${e.tipo}: ${e.t.replace(/\n+/g, ' ⏎ ').slice(0, 180)}`));
}
async function txt(phone, body, referral) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'text', text: { body }, ...(referral ? { referral } : {}) });
  const out = enviados.slice(n); log(phone, body, out); return out;
}
async function boton(phone, id, title) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title } } });
  const out = enviados.slice(n); log(phone, '🔘 ' + title, out); return out;
}
const todo = (o) => o.map((e) => e.t).join(' \n ');
const sinPesos = (o) => !/Nequi|Daviplata|COP|\$\d{1,3}\.\d{3}/.test(todo(o));

function firmar(cuerpo, id = 'msg_' + Math.random().toString(36).slice(2), ts = Math.floor(Date.now() / 1000)) {
  const sig = crypto.createHmac('sha256', Buffer.from(process.env.WHOP_WEBHOOK_SECRET, 'utf8')).update(`${id}.${ts}.${cuerpo}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${sig}` };
}

(async () => {
  // 0. Países
  check(intl.pais('5215512345678').codigo === 'MX' && intl.pais('593991234567').codigo === 'EC', 'detecta México y Ecuador por el prefijo');
  check(intl.pais('573001234567') === null, 'Colombia no es internacional');
  check(intl.pais('18095551234').codigo === 'DO' && intl.pais('12125551234').codigo === 'US', '1809 es Rep. Dominicana; 1 es EE. UU.');

  // 1. México llega por un anuncio de patrones: pitch en dólares con botones
  const MX = '5215512345678';
  let o = await txt(MX, 'Hola, quiero más información de los patrones', { source_id: '999', headline: 'Patrones de costura en PDF' });
  const b = o.find((e) => e.tipo === 'botones');
  check(!!b && /US\$9\.99/.test(b.t) && /US\$4\.99/.test(b.t), 'pitch con los dos planes en dólares');
  check(/MXN/.test(b.t), 'México: muestra el equivalente en pesos mexicanos');
  check(b.botones.map((x) => x.id).join() === 'intl_completo,intl_basico,muestra', 'botones: Completo, Básico, Muestra');
  check(b.botones.every((x) => x.title.length <= 20), 'títulos de botón de máximo 20 caracteres');
  check(sinPesos(o), 'sin Nequi ni pesos colombianos');
  check(store.getLead(MX).intl === true && store.getLead(MX).pais === 'MX' && store.getLead(MX).producto === 'moldes', 'lead marcado como internacional (MX, moldes)');

  // 2. Muestra gratis: PDF y cierre en dólares
  o = await boton(MX, 'muestra', '🎁 Muestra gratis');
  check(o.some((e) => e.tipo === 'doc'), 'envía el patrón de muestra en PDF');
  check(/US\$9\.99/.test(todo(o)) && sinPesos(o), 'después de la muestra: precios en dólares, sin pesos colombianos');

  // 3. Elige el Completo con "1": link de Whop con su teléfono en la metadata
  const antes = llamadas.length;
  o = await txt(MX, '1');
  const ch = llamadas.slice(antes).find((l) => /checkout_configurations/.test(l.url));
  check(!!ch && ch.body.metadata.phone === MX && ch.body.metadata.planAcceso === 'master', 'crea el checkout con el teléfono y plan master en la metadata');
  check(ch && ch.body.variant && ch.body.variant.initial_price === 9.99 && ch.body.variant.currency === 'usd', 'precio 9.99 USD en el checkout');
  check(ch && /wa\.me\/573000000000/.test(ch.body.redirect_url || ''), 'después de pagar vuelve al WhatsApp del bot');
  check(/whop\.com\/checkout/.test(todo(o)) && sinPesos(o), 'envía el link de pago de Whop');
  const ic = llamadas.slice(antes).find((l) => /graph\.facebook/.test(l.url));
  check(ic && ic.body.data[0].event_name === 'InitiateCheckout' && ic.body.data[0].custom_data.currency === 'USD', 'InitiateCheckout a Meta en USD');
  check(store.getLead(MX).status === 'ESPERA_PAGO', 'queda esperando el pago');

  // 4. Manda una captura: no se procesa con OCR
  let n = enviados.length;
  await flow.handleIncomingMessage(MX, { type: 'image', image: { id: 'img1' } });
  o = enviados.slice(n); log(MX, '📷 captura', o);
  check(/se confirma solo/.test(todo(o)) && store.pedidosDeTelefono(MX).length === 0, 'captura: explica que el pago se confirma solo, sin crear pedido');

  // 5. "Ya pagué"
  o = await txt(MX, 'ya pagué');
  check(/automáticamente|se confirma solo/.test(todo(o)), '"ya pagué": avisa que llega automático');

  // 6. Webhook: firma inválida → 401; válida → venta y entrega
  const pago = { type: 'payment.succeeded', data: { id: 'pay_123', metadata: { phone: MX, plan: 'completo', planAcceso: 'master', usd: '9.99' }, usd_total: { amount: '9.99', currency: 'usd' } } };
  const raw = JSON.stringify(pago);
  check(!intl.firmaValida(raw, { ...firmar(raw), 'webhook-signature': 'v1,AAAA' }), 'rechaza una firma falsa');
  check(!intl.firmaValida(raw, firmar(raw, 'msg_viejo', Math.floor(Date.now() / 1000) - 900)), 'rechaza un webhook de hace 15 minutos');
  check(intl.firmaValida(raw, firmar(raw)), 'acepta la firma correcta');
  const antesP = llamadas.length;
  n = enviados.length;
  const ped = await intl.procesarPago(pago.data, flow);
  o = enviados.slice(n); log(MX, '[webhook Whop payment.succeeded]', o);
  check(ped && ped.status === 'VERIFICADO' && ped.paymentMethod === 'WHOP' && ped.montoUsd === 9.99 && ped.moneda === 'USD', 'pedido VERIFICADO por Whop con 9.99 USD');
  check(ped && ped.amount === Math.round(9.99 * 3900), 'en el panel queda en pesos de referencia (USD × 3.900)');
  check(/\/acceso\//.test(todo(o)) && /Plan Taller Master/.test(todo(o)), 'entrega el enlace personal del plan Master');
  check(!/mejorar mi plan/.test(todo(o)), 'no ofrece "mejorar mi plan" (se paga por Nequi)');
  const pur = llamadas.slice(antesP).find((l) => /graph\.facebook/.test(l.url) && l.body.data[0].event_name === 'Purchase');
  check(pur && pur.body.data[0].custom_data.currency === 'USD' && pur.body.data[0].custom_data.value === 9.99, 'Purchase a Meta en USD por 9.99');
  check(pur && pur.body.data[0].user_data.country[0] === crypto.createHash('sha256').update('mx').digest('hex'), 'Purchase con país México');
  check((await intl.procesarPago(pago.data, flow)) === null, 'el mismo pago no se registra dos veces');
  check(flow.motivoSinUpsell(MX) && /internacional/.test(flow.motivoSinUpsell(MX)), 'no se ofrece el upsell en pesos');

  // 7. Ecuador: sin equivalente local (usa dólares); el Básico por botón
  const EC = '593991234567';
  o = await txt(EC, 'Info de los moldes porfa');
  check(/US\$4\.99/.test(todo(o)) && !/MXN/.test(todo(o)), 'Ecuador: precios en dólares sin conversión');
  const antesEC = llamadas.length;
  o = await boton(EC, 'intl_basico', '🧵 Básico US$4.99');
  const chEC = llamadas.slice(antesEC).find((l) => /checkout_configurations/.test(l.url));
  check(chEC && chEC.body.variant.initial_price === 4.99 && chEC.body.metadata.planAcceso === 'basico', 'botón Básico: checkout por 4.99 USD');

  // 8. Pide pagar sin plan: pregunta cuál
  const EC2 = '593981111111';
  await txt(EC2, 'Hola moldes');
  o = await txt(EC2, 'como pago?');
  check(o.some((e) => e.tipo === 'botones' && /Qué plan prefieres/.test(e.t)), 'pide pagar sin elegir plan: pregunta cuál con botones');

  // 8b. Anuncio "muestra gratis": el primer mensaje ya pide la muestra → PDF de una y precios en dólares
  const MX2 = '5215598765432';
  o = await txt(MX2, 'Hola, quiero la muestra gratis de patrones 🎁');
  check(o.some((e) => e.tipo === 'doc') && /US\$9\.99/.test(todo(o)) && sinPesos(o), 'primer mensaje "muestra gratis": envía el PDF y luego los precios en USD');

  // 9. Seguimientos: en dólares; el 4 con descuento 6.99 y el "1" después usa ese precio
  const EC3 = '593971111111';
  await txt(EC3, 'Hola, info de los patrones');
  const ahora = Date.now();
  for (const paso of [1, 2, 3, 4]) {
    store.saveLead(EC3, { ultimoMensajeBot: 0, seguimientosEnviados: paso - 1, lastContactAt: ahora - 48 * 3600 * 1000 });
    n = enviados.length;
    const orig = store.obtenerCandidatosSeguimiento;
    store.obtenerCandidatosSeguimiento = () => [{ phone: EC3, paso, lead: store.getLead(EC3) }];
    await seg.ejecutarSeguimientos();
    store.obtenerCandidatosSeguimiento = orig;
    o = enviados.slice(n); log(EC3, `[seguimiento ${paso}]`, o);
    check(o.length > 0 && sinPesos(o), `seguimiento ${paso}: en dólares, sin Nequi`);
  }
  check(/US\$6\.99/.test(todo(enviados.slice(-1))), 'seguimiento 4: Completo a 6.99 USD');
  const antesD = llamadas.length;
  await txt(EC3, '1');
  const chD = llamadas.slice(antesD).find((l) => /checkout_configurations/.test(l.url));
  check(chD && chD.body.variant.initial_price === 6.99, 'tras el seguimiento 4, "1" crea el checkout a 6.99 USD');

  // 10. Rescate de 15 min en dólares
  check(!/Nequi/.test(ventas.textoRescate('datos', 'moldes', { intl: true })), 'rescate de 15 min sin Nequi');

  // 11. Colombia sigue igual
  const CO = '573005555555';
  o = await txt(CO, 'Hola, quiero los moldes');
  check(/\$10\.000|10\.000/.test(todo(o)) && !/US\$/.test(todo(o)), 'Colombia: flujo de siempre en pesos');

  // 12. Número extranjero que pregunta por un kit colombiano: no entra al flujo internacional
  const VE = '584121234567';
  o = await txt(VE, 'Hola, quiero el plan de saneamiento para mi restaurante');
  check(!/US\$/.test(todo(o)), 'extranjero preguntando por Sanidad: no recibe el embudo de moldes');

  // 13. Elección de plan como la escriben los clientes (casos reales del 6-dic)
  const el = (t) => intl.elegido(t, '5215511112222', {});
  check(el('El plan uno') === 'completo', '"El plan uno" → Completo');
  check(el('Al rato lo pago quiero el de $185') === 'completo', '"el de $185" (precio en MXN) → Completo');
  check(el('plan dos') === 'basico', '"plan dos" → Básico');
  check(el('tengo 15 años') === null, 'un número cualquiera no elige plan');
  const MX5 = '5215533334444';
  await txt(MX5, 'Hola, quiero los patrones de costura en PDF');
  o = await txt(MX5, 'Si quiero  el plan completo, solo que pagaría hasta el día de mañana,  si no tienen inconveniente');
  check(/US\$9\.99/.test(todo(o)) && !/Qué plan prefieres/.test(todo(o)), 'mensaje largo pidiendo el Completo: recibe el link sin volver a preguntar');

  console.log(`\n${fallos ? '✘ ' + fallos + ' fallos' : '✔ Todo bien'}`);
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
