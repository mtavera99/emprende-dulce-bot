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
const posts = [], rangos = [], gastoAd = {}; let nivelAd = 0;
global.fetch = async (url, o = {}) => {
  const id = (String(url).match(/v21\.0\/(\d+)/) || [])[1], c = camps[id];
  if (o.method === 'POST') { posts.push([id, String(o.body)]); if (c && c.noPrende) return { ok: false, status: 500, json: async () => ({ error: { message: 'no prende' } }) }; if (c) c.st = String(o.body).replace('status=', ''); return { ok: true, status: 200, json: async () => ({ success: true }) }; }
  if (c && c.falla) return { ok: false, status: 500, json: async () => ({ error: { message: 'caído' } }) };
  if (/act_77\/insights/.test(url)) { nivelAd++; return { ok: true, status: 200, json: async () => ({ data: Object.entries(gastoAd).map(([ad_id, spend]) => ({ ad_id, spend })) }) }; }
  const tr = new URL(url).searchParams.get('time_range');
  if (tr) { rangos.push([id, JSON.parse(tr)]); return { ok: true, status: 200, json: async () => ({ data: c.desde ? [{ spend: c.desde }] : [] }) }; }
  if (/insights/.test(url)) return { ok: true, status: 200, json: async () => ({ data: [{ spend: c.spend }] }) };
  return { ok: true, status: 200, json: async () => ({ name: c.name, effective_status: c.st, ...(c.conj ? { adsets: { data: [{ id: c.conj, daily_budget: c.ppto }] } } : {}), ads: { data: c.ads.map((x) => ({ id: x, name: `ad ${x}`, effective_status: (c.off || []).includes(x) ? 'PAUSED' : 'ACTIVE' })) } }) };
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
  // Relevos: por cada guía de Colombia que pausa el servidor entra la siguiente de la fila
  for (const x of topes.resumen().reglas) topes.quitar(x.campana);
  const sale = (k, name) => { const id = `3000000000${k}`; camps[id] = { name, st: 'ACTIVE', spend: '16000', ads: [`92000000000${k}`] }; topes.poner({ campana: id, tope: 15000, guia: `s-${k}` }); return id; };
  const entra = (k, x = {}) => { const id = `4000000000${k}`; camps[id] = { name: `[CO] Relevo ${k}`, st: 'PAUSED', spend: '0', conj: `5000000000${k}`, ppto: '7500', ads: [`9300000000${k}1`, `9300000000${k}2`, `9300000000${k}9`], ...x }; return { campana: id, conjunto: `5000000000${k}`, anuncios: [`9300000000${k}1`, `9300000000${k}2`], guia: `r-${k}` }; };
  const st = (r) => camps[r.campana].st, F = () => topes.resumen().fila.length;
  const a = entra(1), b = entra(2), c3 = entra(3), caro = entra(4, { ppto: '50000' }), e5 = entra(5);
  topes.ponerFila({ fila: [a, b, c3] }); posts.length = 0; await topes.vuelta();
  check(!posts.length && F() === 3, 'si no se apaga nada, no entra nadie');
  const s1 = sale(1, '[CO] Sale 1'); posts.length = 0; await topes.vuelta();
  check(camps[s1].st === 'PAUSED' && st(a) === 'ACTIVE' && st(b) === 'PAUSED' && F() === 2, 'sale una, entra una');
  check(posts.slice(1).map((x) => x[0]).join() === [...a.anuncios, a.conjunto, a.campana].join() && !posts.some((x) => /9$/.test(x[0]) && x[0].startsWith('93')), 'prende solo sus anuncios buenos y la campaña de última', JSON.stringify(posts));
  const ra = topes.resumen().reglas.find((x) => x.campana === a.campana);
  check(ra && ra.tope === 15000 && ra.sinOtra === 40000, 'el relevo entra con su tope');
  check(topes.resumen().historial[0].relevo === true, 'queda en el historial');
  await topes.vuelta(); check(st(b) === 'PAUSED', 'en la vuelta siguiente no entra otra');
  sale(2, '[MX] Sale México'); await topes.vuelta(); check(st(b) === 'PAUSED' && F() === 2, 'una pausa de México no llama relevo de Colombia');
  camps[b.campana].noPrende = true; sale(3, '[CO] Sale 3'); const w1 = await topes.vuelta();
  check(st(b) === 'PAUSED' && F() === 2 && /relevo r-2: Meta 500/.test(w1.errores.join()), 'si Meta falla, el turno queda guardado');
  delete camps[b.campana].noPrende; await topes.vuelta(); check(st(b) === 'ACTIVE' && st(c3) === 'PAUSED' && F() === 1, 'y entra en la vuelta siguiente, una sola');
  topes.ponerFila({ fila: [caro] }); sale(4, '[CO] Sale 4'); const w2 = await topes.vuelta(); check(st(caro) === 'PAUSED' && /presupuesto 50000/.test(w2.errores.join()), 'no prende una con presupuesto de más');
  camps[c3.campana].st = 'ACTIVE'; topes.ponerFila({ fila: [c3, e5] }); await topes.vuelta(); check(st(e5) === 'ACTIVE' && F() === 0, 'si la primera ya estaba prendida, pasa a la otra');
  const g6 = entra(6); sale(5, '[CO] Sale 5'); await topes.vuelta(); topes.ponerFila({ fila: [g6] }); await topes.vuelta(); check(st(g6) === 'PAUSED', 'lo que se apagó con la fila vacía no se acumula');
  topes.ponerFila({ activos: false }); sale(6, '[CO] Sale 6'); await topes.vuelta(); check(st(g6) === 'PAUSED' && F() === 1, 'con los relevos apagados solo pausa');
  topes.ponerFila({ activos: true }); await topes.vuelta(); check(st(g6) === 'PAUSED', 'al volver a encenderlos no entra por pausas viejas');
  let e3 = 0; for (const x of [[{ ...a, campana: 'x' }], [{ ...a, anuncios: [] }], [a, a], 'x']) try { topes.ponerFila({ fila: x }); } catch (_) { e3++; } check(e3 === 4 && F() === 1, 'rechaza filas inválidas');
  // Por anuncio: sobra el que gastó 15.000 sin vender cuando un hermano activo sí vende
  for (const x of topes.resumen().reglas) topes.quitar(x.campana);
  process.env.META_AD_ACCOUNT = 'act_77';
  const camp = (k, ads, off) => { const id = `6000000000${k}`; camps[id] = { name: `[CO] P${k}`, st: 'ACTIVE', spend: '30000', desde: '100', off, ads: ads.map((a) => `9400000000${k}${a}`) }; ads.forEach((a) => { gastoAd[`9400000000${k}${a}`] = { 1: '20000.4', 2: '15000', 3: '14999', 4: '40000' }[a]; }); topes.poner({ campana: id, sinOtra: 40000, guia: `p-${k}` }); };
  camp(1, [1, 2, 3]); camp(2, [1, 2]); camp(3, [2]); camp(4, [1, 4], ['94000000004' + '1']);
  pedidos = [{ phone: 'a', origen: { adId: '94000000001' + '1' }, createdAt: hoy }, { phone: 'b', guia: 'p-2', origen: {}, createdAt: hoy }, { phone: 'c', guia: 'p-3', origen: {}, createdAt: hoy }, { phone: 'd', origen: { detalle: 'x · ID 94000000004' + '1' }, createdAt: hoy }];
  posts.length = 0; await topes.vuelta();
  check(posts.length === 1 && posts[0][0] === '94000000001' + '2' && posts[0][1] === 'status=PAUSED', 'pausa solo el anuncio con 15.000 sin ventas; no toca al que vende ni al que va en 14.999: ' + JSON.stringify(posts));
  check(camps['60000000002'].st === 'ACTIVE' && camps['60000000004'].st === 'ACTIVE', 'si ningún anuncio activo ha vendido, no toca los anuncios');
  check(topes.resumen().historial[0].anuncio === '94000000001' + '2', 'queda en el historial con el anuncio');
  const antesAd = nivelAd; await topes.vuelta(); check(nivelAd === antesAd, 'no le pregunta a Meta por anuncio más de una vez por hora');
  console.log(f ? `\n✘ ${f} fallos de ${n}` : `\n✔ ${n} comprobaciones bien`); process.exit(f ? 1 : 0);
})();
