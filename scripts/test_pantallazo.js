// Pantallazo del anuncio cuando el chat llegó sin dato del anuncio (22-dic): node scripts/test_pantallazo.js
// Sin Meta ni Gemini; usa una carpeta de datos temporal.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u, c) => { enviados.push({ to, tipo: 'imagen', t: u.split('/').pop() + (c ? ' | ' + c : '') }); return {}; };
wa.sendButtons = async (to, body, botones) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + botones.map((b) => b.id + ':' + b.title).join(' | ') + ']', botones }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u, url: u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const seg = require(R + 'seguimiento');
const kits = require(R + 'kits');
const metaCapi = require(R + 'metaCapi');

let fallos = 0;
function check(cond, msg) { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) fallos++; }
function log(phone, quien, out) {
  console.log(`\n[${phone.slice(-4)}] CLIENTE: ${quien}`);
  out.forEach((e) => console.log(`   → ${e.tipo}: ${e.t.replace(/\n+/g, ' ⏎ ').slice(0, 170)}`));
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


const ocr = require(R + 'ocrValidator');
const G = [
  ['jugos-naturales', 'Jugos naturales, salpicón y limonadas para vender', ['guía de jugos naturales']],
  ['arepas-negocio', 'Arepas y masas para vender', ['guía de arepas']],
  ['helados-paletas', 'Paletas y Helados Artesanales para Vender', ['paletas artesanales', 'guía de helados y paletas']],
  ['apicultura', 'Apicultura en Colombia: colmenas, cosecha y venta de miel', ['guía de apicultura']],
];
for (const [slug, titulo, palabrasClave] of G) {
  const d = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'info.json'), JSON.stringify({ slug, titulo, palabrasClave, keywords: palabrasClave, precio: 31900, activa: true, paginas: 60, fichas: 49, metaIds: [] }));
}
require(R + 'guias/catalogo').limpiarCache();
wa.sendList = async (to, t, b, filas) => { enviados.push({ to, tipo: 'lista', t }); return {}; };
let lectura = {};
ocr.validateReceipt = async () => lectura;
async function imagen(phone, r) {
  lectura = { isValid: false, esComprobante: false, reason: 'no es comprobante', ...r };
  const n = enviados.length;
  await flow.handleImageMessage(phone, {}, { buffer: Buffer.from('x'), mimeType: 'image/jpeg', url: '/x.jpg' });
  const out = enviados.slice(n); log(phone, '📷 ' + (r.tituloAnuncio || 'foto'), out); return out;
}
(async () => {
  let o, l;
  const casos = [['573000000011', '🥤 Guía Visual: Jugos Naturales', 'guias', 'jugos-naturales'], ['573000000012', 'Guía Visual: Arepas y Masas', 'guias', 'arepas-negocio'],
    ['573000000013', 'Guía Visual: Apicultura', 'guias', 'apicultura'], ['573000000018', 'Guía Visual: Paletas y Helados Artesanales', 'guias', 'helados-paletas'], ['573000000014', 'Plan de Saneamiento 2026–2027 · Prueba Gratis', 'sanidad', null]];
  for (const [tel, titulo, prod, guia] of casos) {
    o = await txt(tel, '¡Hola! Quiero más información'); check(o.some((e) => e.tipo === 'lista'), 'sin anuncio: pregunta con la lista');
    o = await imagen(tel, { tituloAnuncio: titulo }); l = store.getLead(tel);
    check(l.producto === prod && (!guia || l.guia === guia) && !l.esperaProducto, `"${titulo}" → ${prod} ${guia || ''}`);
    check(o.length > 1 && !/prenda|modelo que est/i.test(todo(o)), 'manda la presentación y no habla de moldes');
  }
  o = await txt('573000000015', '¡Hola! Quiero más información');
  for (let i = 0; i < 2; i++) { o = await imagen('573000000015', { tituloAnuncio: '' }); check(o.some((e) => e.tipo === 'lista') && !/prenda/.test(todo(o)), 'foto sin título: repite la lista'); }
  o = await imagen('573000000015', { tituloAnuncio: 'Zapatos deportivos' }); check(/qué era el anuncio/.test(todo(o)) && !o.some((e) => e.tipo === 'lista'), 'tercera foto: pide el tema por escrito');
  // "paletas" → la guía; "helados" a secas → el pack de siempre; un negocio de paletas que pide saneamiento → Sanidad
  const C = require(R + 'productCatalog'), id = (m, lead = null) => { const d = C.identificarProducto('573000000099', m, null, lead); return d.producto + (d.guia ? ':' + d.guia : ''); };
  for (const [m, esp] of [['Quiero la guía de helados y paletas', 'guias:helados-paletas'], ['información de paletas artesanales', 'guias:helados-paletas'], ['moldes para paletas', 'guias:helados-paletas'],
    ['quiero montar una paletería', 'guias:helados-paletas'], ['quiero las recetas de helados', 'helados'], ['plan de saneamiento para mi paletería', 'sanidad'], ['moldes de costura', 'moldes']]) check(id(m) === esp, `"${m}" → ${id(m)}`);
  check(id('vendo paletas en mi local', { producto: 'guias', guia: 'apicultura' }) !== 'guias:helados-paletas', 'con producto asignado, nombrar paletas no lo cambia a la guía de paletas');
  // Con producto ya definido no cambia nada
  store.saveLead('573000000016', { producto: 'moldes', productoFijado: true, step: 'PITCH', status: 'INTERESADO' });
  o = await imagen('573000000016', { tituloAnuncio: 'Guía Visual: Jugos Naturales' }); check(/Qué prenda|qué prenda/.test(todo(o)) && store.getLead('573000000016').producto === 'moldes', 'moldes definido: sigue preguntando por la prenda');
  store.saveLead('573000000017', { producto: 'guias', guia: 'apicultura', step: 'DATOS_PAGO_ENVIADOS', status: 'ESPERA_PAGO' });
  o = await imagen('573000000017', { tituloAnuncio: '' }); check(/no parece un comprobante/.test(todo(o)), 'con cuentas enviadas: pide el comprobante');
  console.log(fallos ? `\n${fallos} fallas` : '\nTodo bien'); process.exit(fallos ? 1 : 0);
})();
