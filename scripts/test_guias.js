// Prueba local del embudo de guías PDF (sin Meta ni Gemini).
//   node scripts/test_guias.js
// Usa una carpeta de datos temporal con una guía de prueba; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'guias-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';

// Guía de prueba en el disco temporal
const G = path.join(process.env.DATA_DIR, 'guias', 'gallinas-ponedoras');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({
  titulo: 'Gallinas Ponedoras: Crianza, Manejo y Negocio de Huevos', icono: '🐔', precio: 31900, paginas: 60, fichas: 49,
  keywords: 'gallinas? ponedoras?|ponedoras|galp[oó]n de gallinas|negocio de huevos', metaIds: ['999000111'],
  unidades: ['Fundamentos del negocio de huevos', 'Galpón y equipos', 'Cría y levante de pollitas'],
}));
fs.writeFileSync(path.join(G, 'guia.pdf'), '%PDF-1.4 guia');
fs.writeFileSync(path.join(G, 'muestra.pdf'), '%PDF-1.4 muestra');
fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');

const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u, c) => { enviados.push({ to, tipo: 'imagen', t: u + (c ? ' | ' + c : '') }); return {}; };
wa.sendButtons = async (to, body, botones) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + botones.map((b) => b.id + ':' + b.title).join(' | ') + ']', botones }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u, url: u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const accesos = require(R + 'accesos');
const ventas = require(R + 'ventas');
const catalog = require(R + 'productCatalog');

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

(async () => {
  // 1. Llega por el anuncio de la guía (ID registrado en info.json)
  const A = '573100000101';
  let o = await txt(A, 'Hola, quiero más información', { source_id: '999000111', headline: 'Guía', body: '' });
  const lA = store.getLead(A);
  check(lA.producto === 'guias' && lA.guia === 'gallinas-ponedoras', 'anuncio → producto guias y guía gallinas-ponedoras');
  check(o.some((e) => e.tipo === 'imagen' && /\/guias\/gallinas-ponedoras\/portada\.jpg/.test(e.t)), 'envía la portada');
  const b = o.find((e) => e.tipo === 'botones');
  check(b && /\$31\.900/.test(b.t) && b.botones.map((x) => x.id).join() === 'comprar,muestra', 'precio $31.900 y botones comprar / muestra');
  check(ventas.precioDe(store.getLead(A)) === 31900, 'precio del lead = precio de la guía');

  // 2. Muestra gratis
  o = await boton(A, 'muestra', '🎁 Muestra gratis');
  check(o.some((e) => e.tipo === 'doc' && /\/guias\/gallinas-ponedoras\/muestra\.pdf/.test(e.url)), 'envía el PDF de muestra');
  check(/datos de pago/.test(todo(o)), 'ofrece los datos de pago');

  // 3. Acepta → cuentas con el precio de la guía
  o = await txt(A, 'sí');
  check(/\$31\.900/.test(todo(o)) && /Gallinas Ponedoras/.test(todo(o)), 'cuentas con $31.900 y el nombre de la guía');
  check(store.getLead(A).status === 'ESPERA_PAGO', 'queda en ESPERA_PAGO');

  // 4. Pago aprobado → acceso de la guía + PDF en el chat
  const n = enviados.length;
  const acceso = await flow.enviarEntregaProducto(A, store.getSettings(), {});
  o = enviados.slice(n); log(A, '(pago aprobado)', o);
  check(acceso && acceso.producto === 'guias' && acceso.guia === 'gallinas-ponedoras', 'acceso de la guía correcta');
  check(/\/acceso\//.test(todo(o)) && /Gallinas Ponedoras/.test(todo(o)), 'mensaje con enlace y nombre de la guía');
  check(o.some((e) => e.tipo === 'doc' && /\/d\/[^/]+\/guia$/.test(e.url)), 'envía la guía completa en PDF por el chat');
  const c = accesos.contenido('guias', acceso);
  check(c.items.some((it) => it.id === 'guia' && it.ruta && it.ruta.endsWith('guia.pdf')), 'la página de acceso lista la guía');
  check(!!accesos.archivoPermitido(acceso, 'guia'), 'el acceso completo puede descargar la guía');
  check(flow.esComprador(A), 'queda como comprador de esta guía');

  // 5. Otra guía: una compra no desbloquea otra
  check(!accesos.completoDe(A, 'guias', 'cerdos-de-engorde'), 'no tiene acceso a otra guía');

  // 6. Llega por texto (sin anuncio)
  const B = '573100000102';
  o = await txt(B, 'Buenas, me interesa la guía de gallinas ponedoras');
  check(store.getLead(B).producto === 'guias' && store.getLead(B).guia === 'gallinas-ponedoras', 'texto → guía detectada por palabras clave');
  check(o.some((e) => e.tipo === 'botones'), 'recibe la presentación');

  // 7. Los otros productos no cambian
  check(catalog.identificarProducto('573100000103', 'quiero el kit de fotomultas').producto === 'fotomultas', 'fotomultas sigue detectándose');
  check(catalog.identificarProducto('573100000104', 'moldes de costura').producto === 'moldes', 'moldes sigue detectándose');

  // 8. Seguimientos y texto para la IA
  check(/Gallinas Ponedoras/.test(ventas.textoSeguimiento(1, 'guias', 31900, store.getLead(B))), 'seguimiento 1 nombra la guía');
  check(/49 fichas/.test(ventas.conocimiento('guias', store.getLead(B))), 'la IA conoce el contenido de la guía');

  console.log(fallos ? `\n✘ ${fallos} fallas` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
