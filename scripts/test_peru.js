// Prueba local de las guías de Perú: precio en soles y pago con Yape o tarjeta por el link de Whop. Sin Meta, IA ni Whop reales.
//   node scripts/test_peru.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'spei-'));
for (const k of ['GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'INTL_TASA_COP', 'GEMINI_BASE_URL', 'GEMINI_MODEL']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'k', META_CAPI_TOKEN: 'x', META_PIXEL_ID: '1', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', WHOP_API_KEY: 'k', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'prod', WHOP_PRODUCT_ID_GUIAS: 'prod_guias', WHOP_METODOS_MX: 'oxxo,spei', BOT_WHATSAPP: '573000000000', NEQUI_TITULAR: 'Titular Prueba' });
const guia = (slug, extra) => {
  const G = path.join(process.env.DATA_DIR, 'guias', slug);
  fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], ...extra }));
  for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
  fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');
};
guia('apicultura', { titulo: 'Apicultura desde Cero', metaIds: ['11'] });
guia('apicultura-mx', { titulo: 'Apicultura en México', metaIds: ['12'], base: 'apicultura', pais: 'MX', mxn: 149, mxnDescuento: 119, mxnAntes: 289, usd: 7.99, usdDescuento: 5.99 });
guia('apicultura-pe', { titulo: 'Apicultura en Perú', metaIds: ['13'], base: 'apicultura', pais: 'PE', pen: 22.9, penDescuento: 17.9, penAntes: 39 });

let lectura = null, whopCae = false; const llamadas = [];
const real = global.fetch; let estadosYp = [];
global.fetch = async (url, opts = {}) => {
  if (String(url).startsWith('http://127.0.0.1')) return real(url, opts);
  llamadas.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
  if (/checkout_configurations/.test(url)) return whopCae ? { ok: false, status: 400, json: async () => ({}), text: async () => '' } : { ok: true, status: 200, json: async () => ({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) };
  if (/\/payments\/pay_\w+\/status/.test(url)) return { ok: true, status: 200, json: async () => (estadosYp.length > 1 ? estadosYp.shift() : estadosYp[0]) };
  if (/\/payments$/.test(url)) return { ok: true, status: 201, json: async () => ({ id: 'pay_yp' }), text: async () => '' };
  if (/generateContent/.test(url)) return lectura ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(lectura) }] } }] }), text: async () => '' } : { ok: false, status: 400, text: async () => '', json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
};
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const env = [];
wa.sendTextMessage = async (to, t) => { env.push({ to, t }); return {}; };
wa.sendImage = async (to, u) => { env.push({ to, t: u }); return {}; };
wa.sendButtons = async (to, b, x) => { env.push({ to, t: b + JSON.stringify(x) }); return {}; };
wa.sendList = async (to, b) => { env.push({ to, t: b }); return {}; };
wa.sendDocument = async (to, u, n) => { env.push({ to, t: n + ' <- ' + u }); return {}; };
wa.markAsRead = async () => {};
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'image/jpeg' });
const store = require(R + 'store'), flow = require(R + 'conversationFlow'), intl = require(R + 'internacional'), cmx = require(R + 'comprobanteMx'), cat = require(R + 'guias/catalogo');
console.log = ((o) => (...a) => (/^\[/.test(String(a[0])) ? null : o(...a)))(console.log); console.error = () => {};
let n = 0, fallos = 0;
const check = (c, m, v) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) { fallos++; if (v !== undefined) console.log('     →', String(v).slice(0, 400)); } };
const nuevo = async (p, m) => { const i = env.length; await flow.handleIncomingMessage(p, m); return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const t = (p, texto, ad) => nuevo(p, { type: 'text', text: { body: texto }, ...(ad ? { referral: { source_id: ad, headline: 'Guía' } } : {}) });
const whop = () => llamadas.filter((l) => /checkout_configurations/.test(l.url)).slice(-1)[0].body;
(async () => {
  store.updateSettings ? store.updateSettings({ paypalMerchantId: '' }) : null;
  let r, k = 0; const otro = () => `5190000000${++k}`;
  let p = otro();
  console.log('1. Llega por el anuncio de Perú');
  r = await t(p, '¡Hola! Quiero más información', '13');
  check(/Apicultura en Perú/.test(r) && /S\/ 22\.90/.test(r) && /~S\/ 39\.00~/.test(r) && /Yape/.test(r), 'presentación en soles y con Yape', r);
  check(!/Nequi|Daviplata|US\$|MXN|OXXO|31\.900/.test(r), 'sin pesos, dólares ni medios de otros países', r);
  r = await t(p, 'Sí'); check(/Muestra|muestra\.pdf/.test(r) && !/whop\.com/.test(r), '"Sí" a la muestra: la manda, sin cobrar', r);
  check(/S\/ 22\.90/.test(r), 'después de la muestra repite el precio en soles', r);
  r = await t(p, 'La quiero'); check(/whop\.com/.test(r) && /elige \*Yape\*/.test(r) && /S\/ 22\.90/.test(r), 'pide pagar: link con los pasos de Yape', r);
  check(whop().variant.currency === 'pen' && whop().variant.initial_price === 22.9 && whop().metadata.pen === '22.9' && !whop().metadata.usd, 'Whop recibe el cobro en soles', JSON.stringify(whop()));
  check(!/paypal|Nequi|CLABE/i.test(r), 'no mezcla otros medios', r);
  console.log('2. Preguntas de pago');
  for (const [x, re] of [['¿Cuál es tu número de Yape?', /Yape se hace desde este link/], ['aceptan plin?', /no recibimos \*Plin\*/], ['pásame tu número de cuenta BCP', /No manejamos número de cuenta/], ['No tengo yape', /No manejamos número de cuenta/]]) {
    p = otro(); await t(p, 'hola', '13'); r = await t(p, x); check(re.test(r) && /whop\.com/.test(r), x, r);
  }
  r = await t(p, 'no me sale el pago, no entiendo'); check(/una persona del equipo/.test(r), 'si se enreda, lo ayuda una persona', r);
  p = otro(); await t(p, 'hola', '13'); await t(p, 'comprar'); r = await t(p, 'ya te yapeé'); check(/se confirma solo/.test(r) && !/whop\.com/.test(r), '"ya te yapeé": no repite el link', r);
  console.log('3. Reglas y precios');
  const g = cat.get('apicultura-pe');
  check(intl.precioGuia(g, { intlDescuento: true }, p) === 17.9 && /S\/ 17\.90/.test(intl.textoSeguimientoGuia(4, g, {}, p)), 'último seguimiento a S/ 17.90', intl.textoSeguimientoGuia(4, g, {}, p));
  const ia = intl.reglasIAGuia(p, g, {}); check(/PERÚ/.test(ia) && /soles/.test(ia) && /no hay un número de Yape/.test(ia) && !/OXXO|SPEI/.test(ia), 'la IA conoce las reglas de Perú', ia);
  for (let i = 1; i <= 4; i++) { const x = intl.textoSeguimientoGuia(i, g, {}, p); check(!/US\$|MXN|OXXO|undefined|NaN/.test(x), `seguimiento ${i} limpio`, x); }
  check(intl.montoEnUsd({ total: { amount: 22.9, currency: 'pen' } }, {}) === 6.54, 'convierte soles a dólares para el registro');
  process.env.WHOP_METODOS_PE = 'ninguno'; check(!/Yape/.test(intl.textoPitchGuia(p, g)) && !/Yape/.test(intl.textoLinkGuia(p, g, 22.9, 'u')), 'Yape se puede apagar'); delete process.env.WHOP_METODOS_PE;
  console.log('4. Pago confirmado por Whop');
  const i = env.length; await intl.procesarPago({ id: 'pay_1', usd_total: 6.55, metadata: { phone: p, producto: 'guias', guia: 'apicultura-pe', pen: '22.9' } }, flow);
  const ped = store.pedidosDeTelefono(p)[0]; r = env.slice(i).map((e) => e.t).join('\n');
  check(ped && ped.status === 'VERIFICADO' && ped.pais === 'PE' && /S\/ 22\.90/.test(ped.notas), 'queda la venta con el valor en soles', JSON.stringify(ped)); check(/acceso/.test(r), 'entrega la guía sola', r);
  console.log('5. Los demás países siguen igual');
  p = '573009999991'; r = await t(p, 'hola', '11'); check(/31\.900/.test(r) && !/S\//.test(r), 'Colombia en pesos', r);
  p = '573009999992'; r = await t(p, 'hola', '13'); check(/31\.900/.test(r) && !/Perú/.test(r), 'número de Colombia en el anuncio de Perú: la guía colombiana', r);
  p = '5215500000001'; r = await t(p, 'hola', '12'); check(/149 MXN/.test(r) && !/Yape/.test(r), 'México en pesos mexicanos', r);
  p = '593990000001'; r = await t(p, 'hola', '12'); check(!/Yape|S\/ /.test(r), 'Ecuador sin Yape', r);
  console.log('6. Yape con un botón (con el correo del panel)');
  const yp = require(R + 'yapePagina'), express = require('express'); yp.PAUSA.corta = yp.PAUSA.larga = 5;
  check(!yp.listo(), 'sin el correo está apagado'); store.updateSettings({ oxxoCorreo: 'pagos@example.com' }); check(yp.listo(), 'se enciende con el correo');
  p = '51987654321'; await t(p, 'hola', '13'); store.actualizarPerfil(p, { nombre: 'Rosa Quispe' }); r = await t(p, 'comprar');
  const tk = (r.match(/\/yp\/([0-9a-f]{16})/) || [])[1];
  check(tk && /botón morado/.test(r) && /Con tarjeta/.test(r) && /S\/ 22\.90/.test(r) && !/dirección|undefined/.test(r), 'manda el botón de Yape y la tarjeta, sin formulario', r);
  for (const [x, re] of [['¿Cuál es tu número de Yape?', /con un botón en lugar de un número/], ['aceptan plin?', /no recibimos \*Plin\*/], ['pásame tu número de cuenta BCP', /No manejamos número de cuenta/]]) {
    const q = otro(); await t(q, 'hola', '13'); r = await t(q, x); check(re.test(r) && /\/yp\//.test(r), x + ' (con botón)', r);
  }
  const app = express(); app.use(express.json()); yp.montar(app, (q, s, sig) => sig()); const srv = app.listen(0, '127.0.0.1'); await new Promise((ok) => srv.once('listening', ok)); const H = `http://127.0.0.1:${srv.address().port}`;
  r = await (await real(`${H}/yp/${tk}`)).text(); check(/Paga con Yape/.test(r) && /Por qué un botón y no un número/.test(r) && !/undefined|\[object/.test(r) && /S\/ 22\.90/.test(r) && /id="nom" hidden/.test(r) && /id="cel" hidden/.test(r) && !/"k"/.test(r), 'la página trae precio, nombre y celular puestos', r.slice(0, 300));
  const tocar = async (d = {}) => (await real(`${H}/yp/${tk}/pago`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ctok: 'ctok_prueba123', nombre: 'Rosa Quispe', celular: '987654321', ...d }) })).json();
  estadosYp = [{ status: 'confirming', next_action: null }, { status: 'requires_action', next_action: { type: 'redirect', data: { url: 'https://pay.dlocal.com/yape/1' } } }];
  const pagos = () => llamadas.filter((l) => /\/payments$/.test(l.url)); const [x1, x2] = await Promise.all([tocar(), tocar()]);
  check(x1.ok && x2.ok && x1.url === 'https://pay.dlocal.com/yape/1' && pagos().length === 1, 'dos toques: un solo pago, y lleva a Yape', JSON.stringify([x1, x2]));
  const bp = pagos()[0].body; check(bp.line_items[0].variant.currency === 'pen' && bp.line_items[0].variant.initial_price === 22.9 && bp.metadata.phone === p && bp.metadata.guia === 'apicultura-pe' && bp.metadata.pen === '22.9', 'Whop recibe soles y los datos para entregar', JSON.stringify(bp));
  check((await tocar()).ok && pagos().length === 1, 'si vuelve a tocar pronto, abre el mismo pago');
  const FY = path.join(process.env.DATA_DIR, 'yape_pagos.json'), viejo = JSON.parse(fs.readFileSync(FY, 'utf8')); viejo[tk].urlAt -= 10 * 60e3; fs.writeFileSync(FY, JSON.stringify(viejo)); estadosYp = [{ status: 'succeeded' }];
  const yaPago = await tocar(); check(yaPago.ok && /wa\.me/.test(yaPago.url) && pagos().length === 1, 'si ya pagó, vuelve al chat y no se crea otro pago', JSON.stringify(yaPago)); check(!(await tocar({ ctok: 'x' })).ok, 'rechaza un toque sin token');
  check(yp.celularPe('+51 987 654 321') === '987654321' && !yp.celularPe('573001112233') && !yp.celularPe('12345'), 'reconoce celulares de Perú');
  console.log('7. PayPal');
  store.updateSettings({ paypalComercio: 'ABCDEFGHJKLMN' }); const pay = require(R + 'paypal'); check(pay.listo(), 'PayPal encendido');
  p = otro(); await t(p, 'hola', '13'); r = await t(p, 'comprar'); check(/Con Yape[\s\S]*Con tarjeta[\s\S]*Con PayPal\* \(US\$6\.54, cobra en dólares\):\n👉 \S+\/pp\/\w+/.test(r) && (r.match(/PayPal/g) || []).length === 1, 'sale de último, con su valor en dólares', r);
  p = otro(); await t(p, 'hola', '13'); r = await t(p, 'aceptan plin?'); check(/\/pp\//.test(r) && !/undefined|null/.test(r), 'si pide Plin o cuenta, también se lo ofrece', r);
  p = otro(); await t(p, 'hola', '13'); r = await t(p, '¿Cuál es tu número de Yape?'); check(!/PayPal/.test(r), 'si pide Yape, solo Yape', r);
  // 30-dic: a quien pide "el número" le va el botón explicado y entregas reales, una sola vez
  const pru = (y) => (y.match(/Últimas entregas|entregas reales de estos días|\/tarjetas\//g) || []).length;
  check(/Nunca te pedimos tu clave/.test(r) && /\/yp\//.test(r) && !/undefined|null/.test(r), 'explica el botón y que no pide la clave', r);
  if (process.env.VER) console.log(r);
  check(!!store.getLead(p).pruebasYapeAt, 'queda anotado que ya se le mostraron las entregas'); r = await t(p, 'numero de yape'); check(pru(r) === 0, 'si insiste no se repiten las entregas', r);
  check(/Con PayPal/.test(intl.textoLinkGuia(p, g, 22.9, 'u', null, '', '', '', { url: 'x', texto: 'US$6.54' })), 'también sin el botón de Yape');
  store.updateSettings({ paypalComercio: '' });
  whopCae = true; p = otro(); await t(p, 'hola', '13'); r = await t(p, 'comprar'); check(/\/yp\//.test(r) && !/undefined|null/.test(r), 'si falla el link de tarjeta, queda Yape', r); whopCae = false; srv.close();
  console.log(fallos ? `\n❌ ${fallos} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ERROR', e.stack); process.exit(1); });
