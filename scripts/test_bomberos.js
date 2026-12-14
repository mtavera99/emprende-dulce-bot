// Prueba local del Kit Visita de Bomberos (sin Meta ni Gemini).
//   node scripts/test_bomberos.js
// Usa una carpeta de datos temporal; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bomberos-'));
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
  const D = require(R + 'bomberos/documentos');
  const datos = require(R + 'bomberos/datos');
  const planes = require(R + 'bomberos/planes');
  const accesos = require(R + 'accesos');

  // 1. Detección del producto
  check(catalogo.identificarProducto('1', 'Hola, necesito el plan de emergencias para la visita de bomberos').producto === 'bomberos', 'texto "plan de emergencias ... bomberos" → bomberos');
  check(catalogo.identificarProducto('1', 'Hola, quiero el plan de saneamiento').producto === 'sanidad', 'saneamiento sigue yendo a sanidad');
  check(catalogo.productoPedido('me van a visitar los bomberos') === 'bomberos', 'productoPedido reconoce "bomberos"');

  // 2. Embudo: gancho → muestra con solo el nombre → precios → plan 2 → cuentas
  const A = '573100000201';
  let o = await txt(A, 'Hola, info del kit para la visita de bomberos');
  check(store.getLead(A).producto === 'bomberos', 'el lead queda en bomberos');
  check(o.some((e) => e.tipo === 'botones' && /Plan de Emergencias/i.test(e.t) && !/\$\d/.test(e.t)), 'gancho del kit sin precios');
  check(!/certificad/i.test(todo(o)), 'el gancho no habla de certificados');
  o = await boton(A, 'muestra', '🎁 Sí, la quiero');
  check(/nombre de tu negocio/.test(todo(o)) && !/NIT\*/.test(todo(o)), 'pide solo el nombre del negocio');
  o = await txt(A, 'Asadero El Fogón');
  const doc = o.find((e) => e.tipo === 'doc');
  check(!!doc && /Lista_Chequeo_Bomberos_Asadero_El_Fogon\.pdf/.test(doc.t), 'envía la lista de chequeo con el nombre del negocio');
  check(/\$49\.900/.test(todo(o)) && /\$79\.900/.test(todo(o)), 'después de la muestra: precios $49.900 y $79.900');
  const m = kits._MUESTRAS.get(doc.url.split('/mc/')[1]);
  const pdf = m && kits.generarPdf(m.producto, m.datos);
  check(!!pdf && pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 3000, 'la muestra es un PDF real');
  o = await txt(A, '2');
  check(/Nequi/.test(todo(o)) && /\$79\.900/.test(todo(o)) && /Llave en Mano/.test(todo(o)), '"2": cuentas del Llave en Mano por $79.900');

  // 3. Textos de venta
  const pitch = ventas.textoPitch('bomberos', {});
  check(/Plan de Emergencias/.test(pitch) && /\$49\.900/.test(pitch), 'pitch con plan de emergencias y precio');
  check(ventas.botonesPitch('bomberos', {}).some((b) => /Llave/.test(b.title)), 'botón del plan 2 dice "Llave"');
  check(/prueba-bomberos/.test(ventas.enlaceVistaPrevia('bomberos')), 'enlace de vista previa propio');
  check(/Lista de Chequeo/.test(ventas.descripcionMuestra('bomberos')), 'descripción de la muestra correcta');
  for (const p of [1, 2, 3, 4]) check(/bomberos|emergencias|🧯/i.test(ventas.textoSeguimiento(p, 'bomberos', 34900, {})), `seguimiento ${p} propio del kit`);
  const textos = [pitch, ventas.textoPago('bomberos', {}, 49900, {}), ...[1, 2, 3, 4].map((p) => ventas.textoSeguimiento(p, 'bomberos', 34900, {})), kits.textoGancho('bomberos')].join(' ');
  check(!/certificad/i.test(textos), 'ningún texto de venta promete un certificado');
  check(ventas.precioNormal('bomberos', 'llave') === 79900 && ventas.precioNormal('bomberos', 'personalizado') === 49900, 'precios normales por plan');
  check(planes.deMonto(79900) === 'llave' && planes.deMonto(34900) === 'personalizado', 'plan según el monto pagado');

  // 4. Datos del negocio
  const v = datos.validar({ nombre: 'Panadería La Espiga', nit: '900555111-2', direccion: 'Cra 7 # 45-10', ciudad: 'Bogotá', tipo: 'panaderia', responsable: 'Carolina Prueba', telefono: '3001234567', autoriza: 1 });
  check(v.ok && v.datos.gas === 'si' && v.datos.extintores === 2, 'validar: panadería con gas y 2 extintores por defecto');
  check(!datos.validar({ nombre: 'X' }).ok, 'validar: rechaza datos incompletos');

  // 5. Documentos por plan
  check(D.generar('simulacro', 'pdf', v.datos, 'personalizado') === null, 'Kit Visita no descarga el simulacro');
  check(!!D.generar('simulacro', 'docx', v.datos, 'llave'), 'Llave en Mano sí lo descarga (Word)');
  let todos = true;
  for (const dc of D.CATALOGO) for (const f of dc.formatos) { const g = D.generar(dc.id, f, v.datos, 'llave'); if (!g || g.datos.length < 1500) todos = false; }
  check(todos, `los ${D.CATALOGO.length} documentos se generan en todos sus formatos`);
  const z1 = D.zipTodo(v.datos, 'personalizado'), z2 = D.zipTodo(v.datos, 'llave');
  check(z2.datos.length > z1.datos.length && /Kit_Bomberos_Panaderia_La_Espiga\.zip/.test(z1.nombre), 'ZIP por plan');

  // 6. Página del comprador
  const acc = accesos.crear(A, 'bomberos', 'completo', { plan: 'llave' });
  const html1 = require(R + 'paginaAcceso').paginaCompleta(acc, {});
  check(/datos-bo/.test(html1) && /Bomberos/.test(html1), 'página de acceso: formulario del kit');
  accesos.actualizar(acc.token, { negocio: v.datos });
  const html2 = require(R + 'bomberos/pagina').paginaCompleta(accesos.estado(acc.token).acceso);
  check(/\/bo\/[^/]+\/plan\.pdf/.test(html2) && /todo\.zip/.test(html2), 'página de acceso: enlaces de descarga');

  console.log(fallos ? `\n✘ ${fallos} comprobaciones fallaron` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
