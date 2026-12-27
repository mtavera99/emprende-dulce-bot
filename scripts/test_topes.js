// Prueba local de los topes de gasto (src/topes.js), sin Meta real.  node scripts/test_topes.js
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'topes-'));
process.env.META_ADS_TOKEN = 't';
const camps = {
  '10000000001': { name: 'A sin venta', st: 'ACTIVE', spend: '15000', ads: ['900000000001'] },
  '10000000002': { name: 'B con venta por anuncio', st: 'ACTIVE', spend: '40000', ads: ['900000000002'] },
  '10000000003': { name: 'C con venta por guía', st: 'ACTIVE', spend: '20000', ads: ['900000000003'] },
  '10000000004': { name: 'D bajo el tope', st: 'ACTIVE', spend: '14999', ads: ['900000000004'] },
  '10000000005': { name: 'E ya pausada', st: 'PAUSED', spend: '30000', ads: ['900000000005'] },
  '10000000006': { name: 'F venta vieja', st: 'ACTIVE', spend: '30000', ads: ['900000000006'] },
  '10000000007': { name: 'G Meta falla', st: 'ACTIVE', spend: '30000', ads: [], falla: true },
  '10000000008': { name: 'H venta con ID en el detalle', st: 'ACTIVE', spend: '30000', ads: ['900000000008'] }
};
const posts = [], rangos = [];
global.fetch = async (url, o = {}) => {
  const id = (String(url).match(/v21\.0\/(\d+)/) || [])[1], c = camps[id];
  if (o.method === 'POST') { posts.push([id, String(o.body)]); c.st = 'PAUSED'; return { ok: true, status: 200, json: async () => ({ success: true }) }; }
  if (c.falla) return { ok: false, status: 500, json: async () => ({ error: { message: 'caído' } }) };
  const tr = new URL(url).searchParams.get('time_range');
  if (tr) { rangos.push([id, JSON.parse(tr)]); return { ok: true, status: 200, json: async () => ({ data: c.desde ? [{ spend: c.desde }] : [] }) }; }
  if (/insights/.test(url)) return { ok: true, status: 200, json: async () => ({ data: [{ spend: c.spend }] }) };
  return { ok: true, status: 200, json: async () => ({ name: c.name, effective_status: c.st, ads: { data: c.ads.map((x) => ({ id: x })) } }) };
};
const store = require('../src/store'), topes = require('../src/topes');
console.log = ((o) => (...a) => (/^\[/.test(String(a[0])) ? null : o(...a)))(console.log); console.warn = () => {};
let n = 0, f = 0; const check = (c, m) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) f++; };
(async () => {
  let pedidos = [];
  store.pedidosVerificados = () => pedidos;
  for (const c of Object.keys(camps)) topes.poner({ campana: c, tope: 15000, ...(c.endsWith('3') ? { guia: 'soldadoras' } : {}), ...(c.endsWith('6') ? { desde: '2026-12-24T00:00:00Z' } : {}) });
  await topes.vuelta();
  check(!posts.length && /sin ventas legibles/.test(topes.resumen().ultima.errores[0]), 'sin ventas legibles no pausa nada');
  pedidos = [
    { phone: '1', origen: { adId: '900000000002' }, createdAt: Date.now() },
    { phone: '2', guia: 'soldadoras', origen: { detalle: '' }, createdAt: Date.now() },
    { phone: '3', origen: { adId: '900000000006' }, createdAt: Date.parse('2026-12-20') },
    { phone: '4', origen: { detalle: 'Guía X · ID 900000000008' }, createdAt: Date.now() }
  ];
  const r = await topes.vuelta();
  const p = posts.map((x) => x[0].slice(-1)).sort().join('');
  check(p === '16', `pausa solo A (sin venta) y F (venta anterior a la fecha): ${p}`);
  check(posts.every((x) => x[1] === 'status=PAUSED'), 'lo único que hace es pausar');
  check(r.errores.length === 1 && /caído/.test(r.errores[0]), 'si Meta falla en una, sigue con las demás y no la pausa');
  check(topes.resumen().historial.length === 2, 'queda el historial');
  posts.length = 0; await topes.vuelta();
  check(!posts.length, 'no vuelve a pausar lo pausado');
  check(topes.quitar('10000000004') === 1 && topes.resumen().reglas.length === 7, 'quita una regla');
  topes.poner({ campana: '10000000001', tope: 30000 });
  check(topes.resumen().reglas.filter((x) => x.campana === '10000000001').length === 1, 'cambiar una regla no la duplica');
  let err = 0; for (const x of [{ campana: 'x', tope: 15000 }, { campana: '10000000001', tope: 5 }, { campana: '10000000001', tope: 15000, guia: '../a' }]) try { topes.poner(x); } catch (_) { err++; }
  check(err === 3, 'rechaza datos inválidos');
  // Regla de las que ya vendieron
  for (const x of topes.resumen().reglas) topes.quitar(x.campana);
  const D = 864e5, hoy = Date.now(), G = { 1: ['40000', 5], 2: ['39999', 5], 3: ['90000', 0], 4: [null, 3], 5: [null, null] };
  pedidos = [{ phone: '9', origen: {}, createdAt: hoy }];
  for (const k in G) {
    const id = `2000000000${k}`; camps[id] = { name: `V${k}`, st: 'ACTIVE', spend: '99000', desde: G[k][0], ads: [`91000000000${k}`] };
    if (G[k][1] !== null) pedidos.push({ phone: k, guia: `g-${k}`, origen: {}, createdAt: hoy - 20 * D }, { phone: k, guia: `g-${k}`, origen: {}, createdAt: hoy - G[k][1] * D });
    topes.poner({ campana: id, sinOtra: 40000, guia: `g-${k}` });
  }
  posts.length = 0; const w = await topes.vuelta();
  check(posts.length === 1 && posts[0][0] === '20000000001', 'pausa solo la que gastó 40.000 desde su última venta');
  check(/sin otra venta/.test(topes.resumen().historial[0].motivo), 'guarda el motivo');
  check(!rangos.some((x) => x[0] === '20000000003'), 'vendió hoy: no se cuenta gasto');
  const col = (ms) => new Date(ms - 5 * 36e5).toISOString().slice(0, 10), r1 = rangos.find((x) => x[0] === '20000000001')[1];
  check(r1.since === col(hoy - 4 * D) && r1.until === col(hoy), 'cuenta desde el día siguiente a la última venta');
  check(camps['20000000005'].st === 'ACTIVE' && w.datos.length === 5, 'sin ventas y sin tope de prueba: no se toca');
  topes.poner({ campana: '20000000005', tope: 15000, sinOtra: 40000, guia: 'g-5' }); await topes.vuelta();
  check(camps['20000000005'].st === 'PAUSED', 'con las dos reglas y sin ventas aplica el tope de prueba');
  let e2 = 0; try { topes.poner({ campana: '20000000005' }); } catch (_) { e2++; } check(e2 === 1, 'exige algún tope');
  console.log(f ? `\n✘ ${f} fallos de ${n}` : `\n✔ ${n} comprobaciones bien`); process.exit(f ? 1 : 0);
})();
