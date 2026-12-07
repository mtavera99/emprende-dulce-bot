// Prueba local del Kit Asamblea de Propiedad Horizontal (sin Meta ni Gemini).
//   node scripts/test_asambleas.js
// Usa una carpeta de datos temporal; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'asambleas-'));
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

(async () => {
  const ventas = require(R + 'ventas');
  const catalogo = require(R + 'productCatalog');
  const D = require(R + 'asambleas/documentos');
  const datos = require(R + 'asambleas/datos');
  const planes = require(R + 'asambleas/planes');
  const accesos = require(R + 'accesos');

  // 1. Detección del producto
  check(catalogo.identificarProducto('1', 'Hola, quiero el kit de asamblea de propiedad horizontal').producto === 'asambleas', 'texto "asamblea de propiedad horizontal" → asambleas');
  check(catalogo.identificarProducto('1', 'quiero un contrato de arriendo').producto === 'arriendos', 'arriendo sigue yendo a arriendos');
  check(catalogo.productoPedido('necesito la convocatoria a la asamblea') === 'asambleas', 'productoPedido reconoce "asamblea"');

  // 2. Embudo: gancho → muestra en el chat con nombre del conjunto + NIT → precios → plan 2 → cuentas
  const A = '573100000101';
  let o = await txt(A, 'Hola, info del Kit Asamblea de Propiedad Horizontal');
  check(store.getLead(A).producto === 'asambleas', 'el lead queda en asambleas');
  check(o.some((e) => e.tipo === 'botones' && /convocatoria/i.test(e.t) && !/\$\d/.test(e.t)), 'gancho del kit sin precios');
  o = await boton(A, 'muestra', '🎁 Sí, la quiero');
  check(/nombre del conjunto/.test(todo(o)) && /NIT/.test(todo(o)), 'pide nombre del conjunto y NIT');
  o = await txt(A, 'Conjunto Residencial Los Pinos 900123456-1');
  const doc = o.find((e) => e.tipo === 'doc');
  check(!!doc && /Convocatoria_Asamblea_Conjunto_Residencial_Los_Pinos\.pdf/.test(doc.t), 'envía la convocatoria con el nombre del conjunto');
  check(/\$49\.900/.test(todo(o)) && /\$79\.900/.test(todo(o)), 'después de la muestra: precios $49.900 y $79.900');
  const m = kits._MUESTRAS.get(doc.url.split('/mc/')[1]);
  const pdf = m && kits.generarPdf(m.producto, m.datos);
  check(!!pdf && pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 3000, 'la muestra es un PDF real');
  o = await txt(A, '2');
  check(/Nequi/.test(todo(o)) && /\$79\.900/.test(todo(o)) && /copropiedad/.test(todo(o)), '"2": cuentas de Administración Total por $79.900');

  // 3. Textos de venta
  const pitch = ventas.textoPitch('asambleas', {});
  check(/Ley 675/.test(pitch) && /\$49\.900/.test(pitch), 'pitch con Ley 675 y precio');
  check(ventas.botonesPitch('asambleas', {}).some((b) => /Total/.test(b.title)), 'botón del plan 2 dice "Total"');
  check(/prueba-asambleas/.test(ventas.enlaceVistaPrevia('asambleas')), 'enlace de vista previa propio');
  check(/Convocatoria/.test(ventas.descripcionMuestra('asambleas')), 'descripción de la muestra correcta');
  for (const p of [1, 2, 3, 4]) check(/asamblea|conjunto|🏢/i.test(ventas.textoSeguimiento(p, 'asambleas', 34900, {})) && !/inmueble|negocio/.test(ventas.textoSeguimiento(p, 'asambleas', 34900, {})), `seguimiento ${p} propio del kit`);
  check(ventas.precioNormal('asambleas', 'llave') === 79900 && ventas.precioNormal('asambleas', 'personalizado') === 49900, 'precios normales por plan');
  check(planes.deMonto(79900) === 'llave' && planes.deMonto(49900) === 'personalizado', 'plan según el monto pagado');

  // 4. Datos de la copropiedad
  const v = datos.validar({ nombre: 'Edificio Torre Alta', nit: '900555111-2', direccion: 'Cra 7 # 45-10', ciudad: 'Bogotá', administrador: 'Carolina Prueba', telefono: '3001234567', autoriza: 1 });
  check(v.ok && v.datos.hora === '19:00' && v.datos.unidades === '', 'validar: valores por defecto (hora 19:00, unidades vacías)');
  check(!datos.validar({ nombre: 'X' }).ok, 'validar: rechaza datos incompletos');

  // 5. Documentos por plan
  check(D.generar('cobro', 'pdf', v.datos, 'personalizado') === null, 'plan Kit Asamblea no descarga cartas de cobro');
  check(!!D.generar('cobro', 'docx', v.datos, 'llave'), 'Administración Total sí las descarga (Word)');
  let todos = true;
  for (const dc of D.CATALOGO) for (const f of dc.formatos) { const g = D.generar(dc.id, f, v.datos, 'llave'); if (!g || g.datos.length < 1500) todos = false; }
  check(todos, `los ${D.CATALOGO.length} documentos se generan en todos sus formatos`);
  const z1 = D.zipTodo(v.datos, 'personalizado'), z2 = D.zipTodo(v.datos, 'llave');
  check(z2.datos.length > z1.datos.length && /Kit_Asamblea_PH_Edificio_Torre_Alta\.zip/.test(z1.nombre), 'ZIP por plan');

  // 6. Página del comprador
  const acc = accesos.crear(A, 'asambleas', 'completo', { plan: 'llave' });
  const html1 = require(R + 'paginaAcceso').paginaCompleta(acc, {});
  check(/datos-as/.test(html1) && /Ley 675/.test(html1), 'página de acceso: formulario del kit');
  accesos.actualizar(acc.token, { negocio: v.datos });
  const html2 = require(R + 'asambleas/pagina').paginaCompleta(accesos.estado(acc.token).acceso);
  check(/\/as\/[^/]+\/convocatoria\.pdf/.test(html2) && /todo\.zip/.test(html2), 'página de acceso: enlaces de descarga');

  console.log(fallos ? `\n✘ ${fallos} comprobaciones fallaron` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
