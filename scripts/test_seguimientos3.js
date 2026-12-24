// Quien solo saludó recibe 3 seguimientos (se salta el de las 6 h); quien conversó, los 4. Y el tamaño de la guía se dice igual en todo lado.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'seg3-'));
const G = path.join(process.env.DATA_DIR, 'guias', 'jugos'); fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Jugos', icono: '🥤', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno'], activo: true }));
fs.writeFileSync(path.join(G, 'guia.pdf'), 'x');
const store = require('../src/store'), ventas = require('../src/ventas'), cat = require('../src/guias/catalogo'), intl = require('../src/internacional'), aporte = require('../src/aporte');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) mal++; };
const H = 3600e3;
// Recorre las 23 h siguientes al último mensaje y anota qué pasos salen y a qué hora
function pasos(phone, mensajes, producto = 'guias') {
  const t0 = Date.now(), real = Date.now, out = [];
  store.saveLead(phone, { producto, guia: producto === 'guias' ? 'jugos' : undefined, seguimientosEnviados: 0, ultimoSeguimiento: 0 });
  mensajes.forEach((t, i) => store.agregarMensaje(phone, { from: 'cliente', text: t, timestamp: t0 - (mensajes.length - 1 - i) * 1000 }));
  for (let m = 5; m < 23.4 * 60; m += 5) {
    Date.now = () => t0 + m * 60e3;
    const c = store.obtenerCandidatosSeguimiento().find((x) => x.phone === phone);
    if (c) { out.push([c.paso, Math.round(m / 6) / 10]); store.registrarSeguimientoEnviado(phone, c.paso); }
  }
  Date.now = real; return out;
}
const a = pasos('573000000001', ['¡Hola! Quiero más información']), b = pasos('573000000002', ['¡Hola! Quiero más información', '¿Cuánto vale?']);
console.log('   solo saludó:', JSON.stringify(a), '| conversó:', JSON.stringify(b));
check(a.map((x) => x[0]).join() === '1,2,4', 'solo saludó: pasos 1, 2 y 4 (3 mensajes)');
check(a[2][1] >= 18, 'el último sale a las 18 h, no antes');
check(b.map((x) => x[0]).join() === '1,2,3,4', 'conversó: los 4 pasos de siempre');
const s1 = pasos('573000000003', ['¡Hola! Quiero más información'], 'sanidad'), s2 = pasos('573000000004', ['¡Hola!', '¿Cuánto vale?'], 'sanidad'), b1 = pasos('573000000005', ['¡Hola!'], 'bomberos');
check(s1.map((x) => x[0]).join() === '1,2,4', 'Sanidad, solo saludó: 3 mensajes');
check(s2.map((x) => x[0]).join() === '1,2,3,4', 'Sanidad, conversó: los 4');
check(b1.map((x) => x[0]).join() === '1,2,4', 'otros kits: no cambian');
check(store.soloSaludo({ messages: [{ from: 'cliente' }, { from: 'bot' }, { from: 'operador' }] }) && !store.soloSaludo({ messages: [{ from: 'cliente' }, { from: 'cliente' }] }), 'solo cuenta los mensajes del cliente');
const g = cat.get('jugos'), T = '60 páginas con 49 fichas';
const lead = { guia: 'jugos', producto: 'guias' };
check(cat.tamano(g) === T && cat.tamano({ paginas: 60 }) === '60 páginas' && cat.tamano({}) === '', 'tamaño de la guía');
check(ventas.textoSeguimiento(1, 'guias', 31900, lead).includes(T), 'seguimiento 1');
check(ventas.conocimiento('guias', lead).includes(`di siempre "${T}"`), 'instrucciones de la IA');
check(intl.textoSeguimientoGuia(2, g, lead, '51900000000').includes(T) && intl.textoDespuesMuestraGuia('51900000000', g, lead).includes(T) && intl.textoPitchGuia('51900000000', g, lead).includes(T), 'otros países');
// El operador escribe a mano a las 10 h: las 24 h siguen contando desde el cliente
(async () => {
  const p = '573000000006', t0 = Date.now(), real = Date.now;
  store.saveLead(p, { producto: 'bomberos', seguimientosEnviados: 3, ultimoSeguimiento: 0 });
  store.agregarMensaje(p, { from: 'cliente', text: 'Hola', timestamp: t0 }); store.agregarMensaje(p, { from: 'cliente', text: 'info', timestamp: t0 });
  store.agregarMensaje(p, { from: 'operador', text: 'Le cuento', timestamp: t0 + 10 * H });
  const c = store.obtenerConversacion(p);
  check(c.ultimoDelCliente === t0 && c.ultimoDelBot === t0 + 10 * H, 'lo del operador no cuenta como del cliente');
  const sale = (h) => { Date.now = () => t0 + h * H; const r = store.obtenerCandidatosSeguimiento().some((x) => x.phone === p); Date.now = real; return r; };
  check(sale(19) && !sale(24) && !sale(30), 'sale a las 19 h; pasadas las 24 h, no');
  c.ultimoDelCliente = t0 + 10 * H; check(!sale(26), 'chats guardados con el dato viejo: tampoco');
  // Último seguimiento de Sanidad: texto a quien solo saludó, y también a quien conversó (la plantilla solo con PLANTILLAS_ACTIVAS=1, ver test_plantillas.js)
  process.env.META_TEMPLATE_REMARKETING_SANIDAD = 'seguimiento_sanidad_2026'; process.env.SILENCIO_DESDE = process.env.SILENCIO_HASTA = '23';
  const wa = require('../src/whatsappService'), env = {};
  wa.sendTextMessage = async (to, t) => { (env[to] = env[to] || []).push('txt'); return {}; }; wa.sendTemplate = async (to) => { (env[to] = env[to] || []).push('plantilla'); return {}; }; wa.sendImage = async () => ({});
  for (const [q, n] of [['573000000007', 1], ['573000000008', 2]]) {
    store.saveLead(q, { producto: 'sanidad', seguimientosEnviados: 2, ultimoSeguimiento: 0 });
    for (let i = 0; i < n; i++) store.agregarMensaje(q, { from: 'cliente', text: 'Hola', timestamp: t0 - 19 * H });
  }
  await require('../src/seguimiento').ejecutarSeguimientos();
  check(String(env['573000000007']) === 'txt', 'Sanidad, solo saludó: un texto, sin plantilla');
  check(String(env['573000000008']) === 'txt', 'Sanidad, conversó: también texto normal (plantilla apagada desde el 22-dic)');
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
