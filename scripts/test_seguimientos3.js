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
check(s1.map((x) => x[0]).join() === '1,2', 'Sanidad, solo saludó: pasos 1 y 2, sin plantilla');
check(s2.map((x) => x[0]).join() === '1,2,3,4', 'Sanidad, conversó: los 4, con plantilla');
check(b1.map((x) => x[0]).join() === '1,2,4', 'otros kits: no cambian');
check(store.soloSaludo({ messages: [{ from: 'cliente' }, { from: 'bot' }, { from: 'operador' }] }) && !store.soloSaludo({ messages: [{ from: 'cliente' }, { from: 'cliente' }] }), 'solo cuenta los mensajes del cliente');
const g = cat.get('jugos'), T = '60 páginas con 49 fichas';
const lead = { guia: 'jugos', producto: 'guias' };
check(cat.tamano(g) === T && cat.tamano({ paginas: 60 }) === '60 páginas' && cat.tamano({}) === '', 'tamaño de la guía');
check(ventas.textoSeguimiento(1, 'guias', 31900, lead).includes(T), 'seguimiento 1');
check(ventas.conocimiento('guias', lead).includes(`di siempre "${T}"`), 'instrucciones de la IA');
check(intl.textoSeguimientoGuia(2, g, lead, '51900000000').includes(T) && intl.textoDespuesMuestraGuia('51900000000', g, lead).includes(T) && intl.textoPitchGuia('51900000000', g, lead).includes(T), 'otros países');
console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
