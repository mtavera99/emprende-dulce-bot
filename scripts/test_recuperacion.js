// Prueba local de la recuperación de leads de la caída 2→5 dic (sin Meta real).
//   node scripts/test_recuperacion.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'recup-'));
delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN; delete process.env.GEMINI_API_KEY;
process.env.META_TEMPLATE_LANG = 'es_CO';
process.env.META_TEMPLATE_REMARKETING_SANIDAD = 'seguimiento_sanidad_2026';
delete process.env.META_TEMPLATE_REMARKETING_MUEBLES;

const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const env = [];
wa.sendTextMessage = async (to, t) => { env.push({ to, tipo: 'texto', t }); return {}; };
wa.sendTemplate = async (to, name, lang, comps = []) => {
  if (name.includes('sanidad') && !comps.length) throw new Error('(#132000) Number of parameters does not match');
  env.push({ to, tipo: 'plantilla', t: name, n: comps.length }); return {};
};
const store = require(R + 'store');
const rec = require(R + 'recuperacion');

let fallos = 0;
const check = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallos++; };
const H = 3600 * 1000;
const ahora = rec.ARREGLO + 2 * H;
function lead(phone, producto, ult, extra = {}) {
  store.saveLead(phone, { producto, status: 'INTERESADO', ...extra });
  store.agregarMensaje(phone, { from: 'cliente', text: 'hola', timestamp: ult });
  store.actualizarPerfil(phone, { nombre: 'Laura Gómez' });
}
lead('573000000001', 'sanidad', rec.CAIDA + 5 * H);            // fuera de 24 h → plantilla
lead('573000000002', 'moldes', rec.ARREGLO - 3 * H);           // dentro de 24 h → texto
lead('573000000003', 'muebles', rec.CAIDA + 10 * H);           // fuera de 24 h sin plantilla → sin canal
lead('573000000004', 'sanidad', rec.CAIDA - 10 * H);           // antes de la caída → no
lead('573000000005', 'sanidad', rec.ARREGLO + 1 * H);          // escribió después del arreglo → no
lead('5215500000006', 'moldes', rec.ARREGLO - 1 * H, { intl: true }); // México dentro de 24 h → texto USD
lead('573000000007', 'sanidad', rec.CAIDA + 20 * H);
lead('573000000008', 'turismo', rec.CAIDA + 30 * H);
store.agregarMensaje('573000000008', { from: 'bot', text: 'seguimiento real', timestamp: rec.ARREGLO + 30 * 60 * 1000 }); // ya le llegó algo real → no
store.crearPedido('573000000007', { producto: 'sanidad', amount: 34900 }); // pagó en la ventana → revisión aparte

(async () => {
  const realNow = Date.now; Date.now = () => ahora;
  const r = rec.resumen(ahora);
  console.log(JSON.stringify(r.porCanal), JSON.stringify(r.porProducto));
  check(r.total === 4, 'cuenta 4 candidatos (excluye antes de la caída, después del arreglo y quien pagó)');
  check(r.porCanal.plantilla === 1 && r.porCanal.texto === 2 && r.porCanal.sin_canal === 1, 'canales: 1 plantilla, 2 texto, 1 sin canal');
  check(r.pagaronEnLaVentana === 1, 'quien pagó en la ventana se lista aparte');
  check(!JSON.stringify(r).match(/57300000000\d|52155/), 'el resumen no expone teléfonos');
  const out = await rec.enviar({ pausaMs: 0 });
  check(out.enviados === 3 && out.omitidos === 1, 'envía 3 y omite el que no tiene canal');
  const p = env.find((e) => e.to === '573000000001');
  check(p && p.tipo === 'plantilla' && p.n === 1, 'sanidad fuera de 24 h: plantilla con nombre');
  const t = env.find((e) => e.to === '573000000002');
  check(t && t.tipo === 'texto' && /falla técnica/.test(t.t) && /Laura/.test(t.t), 'moldes dentro de 24 h: texto de disculpa con nombre');
  const mx = env.find((e) => e.to === '5215500000006');
  check(mx && /US\$4\.99/.test(mx.t) && !/Nequi|COP/.test(mx.t), 'México: texto en dólares');
  const otra = await rec.enviar({ pausaMs: 0 });
  check(otra.enviados === 0, 'no se repite: un solo mensaje por lead');
  Date.now = realNow;
  console.log(fallos ? `\n✘ ${fallos} fallo(s)` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})();
