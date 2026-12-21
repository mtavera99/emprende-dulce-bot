// Prueba de Sanidad por sector (panadería, comidas rápidas, carnes): node scripts/test_sanidad_sectores.js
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


(async () => {
  // Anuncio registrado como panadería (ID de prueba)
  kits.ANUNCIOS_SECTOR.panaderia.push('999000111');
  require(R + 'productCatalog').PRODUCTOS.sanidad.metaIds.push('999000111');
  const A = '573100000101';
  let o = await txt(A, 'Hola, quiero más información', { source_id: '999000111', source_type: 'ad', headline: 'Plan de Saneamiento' });
  check(store.getLead(A).producto === 'sanidad', 'panadería: producto sanidad');
  check(store.getLead(A).sector === 'panaderia', 'panadería: sector por ID de anuncio');
  check(/para tu panader/.test(todo(o)) && !/\$\d/.test(todo(o)), 'panadería: gancho de panadería sin precios');
  o = await boton(A, 'muestra', '🎁 Sí, la quiero');
  check(/Panadería La Espiga/.test(todo(o)), 'panadería: ejemplo de panadería');
  o = await txt(A, 'Panadería Mi Pan 901234567');
  check(o.some((e) => e.tipo === 'doc'), 'panadería: envía la muestra en PDF');
  check(/\$49\.900/.test(todo(o)), 'panadería: precios de Sanidad');

  // Comidas rápidas por lo que escribe el cliente
  const B = '573100000102';
  o = await txt(B, 'Hola, quiero el plan de saneamiento para mi negocio de hamburguesas');
  check(store.getLead(B).sector === 'comidas_rapidas', 'comidas rápidas: sector por texto');
  check(/comidas r[aá]pidas/.test(todo(o)), 'comidas rápidas: gancho propio');

  // Carnes por titular del anuncio
  const C = '573100000103';
  o = await txt(C, 'Hola', { source_id: '999000222', source_type: 'ad', headline: 'Plan de Saneamiento para Expendios de Carne', body: 'plan de saneamiento carnicería' });
  check(store.getLead(C).producto === 'sanidad' && store.getLead(C).sector === 'charcuteria', 'carnes: sector por titular');
  check(/expendio de carnes/.test(todo(o)) && /240/.test(todo(o)), 'carnes: gancho con Res. 240');

  // Restaurante sigue igual
  const D = '573100000104';
  o = await txt(D, '¡Hola! Quiero mi plan de saneamiento!');
  check(!store.getLead(D).sector && /nombre y NIT de tu negocio/.test(todo(o)) && !/panader/.test(todo(o)), 'sin sector: gancho de siempre');

  // 21-dic: "muestre para ver" no es el nombre del negocio
  const E = '573100000105';
  await txt(E, '¡Hola! Quiero el plan de saneamiento para mi carnicería');
  await boton(E, 'muestra', '🎁 Sí, la quiero');
  o = await txt(E, 'muestre para ver');
  check(!o.some((e) => e.tipo === 'doc') && /nombre de tu negocio/.test(todo(o)), '"muestre para ver": pide el nombre, no arma la planilla');
  o = await txt(E, 'Carnes El Ejemplo');
  check(o.some((e) => e.tipo === 'doc' && /Carnes_El_Ejemplo/.test(e.t)), 'con el nombre real sale la planilla');
  const F = '573100000106';
  await txt(F, '¡Hola! Quiero el plan de saneamiento para mi carnicería');
  await boton(F, 'muestra', '🎁 Sí, la quiero');
  await txt(F, 'a ver'); o = await txt(F, 'muéstreme');
  check(o.some((e) => e.tipo === 'doc' && /Tu_Negocio/.test(e.t)), 'si insiste sin dar el nombre: ejemplo con "Tu Negocio"');

  // 21-dic: nombre con ciudad y años de servicio, o presentado: sale la planilla con solo el nombre
  const largos = [
    ['Centro natural El Ejemplo   Pitalito Huila 15de servicio.', /Centro_natural_El_Ejemplo\.pdf/],
    ['Mi negocio se llama\nLos Ejemplos del Parque', /Recepcion_Los_Ejemplos_del_Parque/],
  ];
  for (let i = 0; i < largos.length; i++) {
    const G = `57310000011${i}`;
    await txt(G, '¡Hola! Quiero mi plan de saneamiento!');
    await boton(G, 'muestra', '🎁 Sí, la quiero');
    o = await txt(G, largos[i][0]);
    check(o.some((e) => e.tipo === 'doc' && largos[i][1].test(e.t)), `nombre largo ${i + 1}: planilla con solo el nombre`);
  }
  const ventasT = require(R + 'ventas');
  check(ventasT.nombreNegocioLargo('Restaurante El Ejemplo 10 años de servicio') === 'Restaurante El Ejemplo', 'quita los años de servicio del nombre');
  for (const t of ['Gracias por tu mensaje. En este momento no podemos responder, pero lo haremos lo antes posible.', 'El restaurante es de un hijo tengo que hablar con el', 'Comidas rápidas pero es que necesito saber cuánto cuesta todo eso completo', '¿Mi negocio se llama igual?', 'Hola me llamo Pedro y el nombre es lo de menos', 'Mi negocio es una quesera donde fabrico productos lácteos']) {
    check(ventasT.nombreNegocioLargo(t) === null, `no es un nombre: "${t.slice(0, 40)}…"`);
  }

  // Formulario del comprador: tipo preseleccionado
  const accesos = require(R + 'accesos');
  const pagina = require(R + 'sanidad/pagina');
  const a = accesos.crear(A, 'sanidad', 'completo', { sector: 'panaderia' });
  check(/value="panaderia" selected/.test(pagina.paginaCompleta(a)), 'formulario: panadería preseleccionada');

  console.log(fallos ? `\n✘ ${fallos} fallos` : '\n✔ todo correcto');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
