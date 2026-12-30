// 30-dic: a quien pide que lo esperen no se le insiste; solo recibe un recordatorio suave. Sin Meta, IA ni Whop reales.
//   node scripts/test_pide_espera.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'esp-'));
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
const v = require(R + 'ventas'), seg = require(R + 'seguimiento'), H = 3600e3;
const sale = async (p, ms) => { const i = env.length, D = Date.now; Date.now = () => D() + ms; try { await seg.ejecutarRescate15(D() + ms); const c = store.obtenerCandidatosSeguimiento().filter((x) => x.phone === p); return env.slice(i).filter((e) => e.to === p).length + c.length; } finally { Date.now = D; } };
(async () => {
  let r, k = 0, p; const pe = () => `5190000020${10 + ++k}`, mx = () => `52181000020${10 + ++k}`, co = () => `5731000020${10 + ++k}`;
  console.log('1. Qué cuenta como pedir espera');
  for (const x of ['Aguanta un par de horas', 'Calma ya los tengo solo q no e tenido chanza de ir al Oxxo', 'Ya estas calma', 'Dame una esperita y te escribo', 'No he tenido tiempo', 'Ok ya los revisare con calma', 'Tenme paciencia',
    'Estoy ocupado en otras cosas, apenas pueda la reviso', 'Más tarde reviso, gracias', 'Yo me comunico con ustedes luego', 'espéreme tantito', 'Es que ustedes acosan mucho', 'Dame unos días', 'un momento']) check(v.pideEspera(x), `sí: ${x}`);
  for (const x of ['Dame un ejemplo', '¿Cuánto me espera?', 'Regáleme un momento, no me abre Neki', 'Espere busco el nombre', 'quedo en espera de la guía', 'Sí', 'Ya pagué', 'La quiero', 'No he podido abrirlo', 'No he podido ver nada',
    'deme un número para enviarle el costo', 'mi motor no aguanta el mínimo', 'No me interesa', 'Quiero pagar', 'red caída y no he podido consignar', 'Restaurante La Esperanza']) check(!v.pideEspera(x), `no: ${x}`);
  const dia = Date.parse('2026-12-30T16:00:00Z'); // 11 a. m. en Colombia
  check(Math.round((v.momentoEspera('Aguanta un par de horas', dia) - dia) / H) === 3, 'un par de horas: recordatorio a las 3 h');
  check(v.momentoEspera('no he tenido tiempo', dia) - dia > 20 * H && v.momentoEspera('no he tenido tiempo', dia) - dia <= 23 * H, 'sin hora: al otro día, dentro de las 24 h');
  check(v.momentoEspera('dame unos días', dia) === null && v.momentoEspera('en febrero te aviso', dia) === null, 'pidió días o meses: sin recordatorio');
  const silencio = async (p, q) => { const s = await sale(p, 20 * 60e3), s2 = await sale(p, 7 * H); check(s === 0 && s2 === 0, `${q}: ni rescate ni seguimientos ese día`, JSON.stringify([s, s2])); };
  const recuerda = async (p, ms) => { const i = env.length, D = Date.now; Date.now = () => D() + ms; try { await seg.ejecutarRecordatorioPago(D() + ms); } finally { Date.now = D; } return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n'); };
  console.log('2. México, con los datos de pago ya enviados');
  p = mx(); await t(p, 'hola', '12'); r = await t(p, 'Quiero pagar'); check(/149/.test(r), 'recibe los datos', r);
  r = await t(p, 'Aguanta un par de horas'); check(/Sin afán/.test(r) && /149 MXN/.test(r) && !/whop|\/ox\/|CLABE/.test(r), 'contesta corto y respeta el precio', r);
  await silencio(p, 'México');
  r = await recuerda(p, 3.2 * H); check(/Ya tuviste un ratico/.test(r) && /149 MXN/.test(r), 'un recordatorio suave', r);
  r = await recuerda(p, 5 * H); check(!r, 'y no se repite', r);
  p = mx(); await t(p, 'hola', '12'); await t(p, 'Quiero pagar'); r = await t(p, 'Calma ya los tengo solo q no e tenido chanza de ir al Oxxo'); check(/Sin afán/.test(r) && !/\/ox\/|whop|C[oó]digo/i.test(r), 'no le vuelve a mandar el código ni el link', r);
  r = await t(p, 'Ya estas calma'); check(!r, 'no repite la misma respuesta', r); await silencio(p, 'México, dos mensajes');
  r = await t(p, 'Quiero pagar'); check(/149/.test(r) && /whop|\/ox\/|CLABE/.test(r), 'si pide pagar, recibe los datos', r);
  p = mx(); await t(p, 'hola', '12'); await t(p, 'Quiero pagar'); check(await sale(p, 20 * 60e3) > 0, 'control: sin pedir espera sí le llega el mensaje de los 15 minutos');
  console.log('3. Perú y Colombia');
  p = pe(); await t(p, 'hola', '13'); await t(p, 'quiero pagar'); r = await t(p, 'Espérame un rato'); check(/Sin afán/.test(r) && /22\.90/.test(r) && !/\/yp\/|whop/.test(r), 'Perú', r); await silencio(p, 'Perú');
  p = co(); await t(p, 'hola', '11'); await t(p, 'quiero pagar'); r = await t(p, 'No he tenido tiempo'); check(/Sin afán/.test(r) && /31\.900/.test(r) && /más arriba/.test(r) && !/Llave/.test(r), 'Colombia, con cuentas', r); await silencio(p, 'Colombia');
  p = co(); await t(p, 'hola', '11'); await t(p, 'muestra'); r = await t(p, 'Ok ya la reviso con calma'); check(/Sin afán/.test(r) && !/Nequi/.test(r), 'Colombia, solo con la muestra: no manda cuentas', r); await silencio(p, 'Colombia con muestra');
  r = await t(p, 'La quiero'); check(/Nequi/.test(r), 'y si después la quiere, van las cuentas', r);
  p = co(); await t(p, 'hola', '11'); r = await t(p, 'Pago mañana'); check(/Con gusto|guardo el precio/.test(r) && !/tómate tu tiempo/.test(r), '"pago mañana" sigue como antes', r);
  console.log(`\n${n - fallos}/${n} bien`); process.exit(fallos ? 1 : 0);
})();
