// Sección "Cuentas de México" del panel: cuánto debió llegar a cada CLABE, qué llegó y qué ya se movió. Datos inventados.
//   node scripts/test_cuentas_mx.js
const fs = require('fs'), os = require('os'), path = require('path');
const dir = process.env.SOLO_DATOS || fs.mkdtempSync(path.join(os.tmpdir(), 'cuentasmx-'));
Object.assign(process.env, { DATA_DIR: dir, PANEL_TOKEN: 'tk-prueba', META_ACCESS_TOKEN: '', META_PHONE_NUMBER_ID: '', META_ADS_TOKEN: '' });
const R = path.join(__dirname, '..', 'src') + '/';
const store = require(R + 'store'), cm = require(R + 'cuentasMx'), panel = require(R + 'panel');
let n = 0, mal = 0;
const check = (ok, que, v) => { n++; if (!ok) mal++; console.log(`${ok ? '  ✔' : '  ✘'} ${que}${ok || v === undefined ? '' : ` → ${String(typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 300)}`}`); };
const dv = (c) => c + ((10 - ([...c].reduce((s, d, i) => s + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0) % 10)) % 10);
const UNO = dv('64618000000011111'), DOS = dv('71000000000022222'), TRES = dv('64618000000033333');
const ahora = Date.now();
let k = 0;
const pago = (mxn, { dias = 0, notas = '', quien = '', metodo = 'SPEI', estado = 'VERIFICADO' } = {}) => {
  const phone = `5215500${20000 + ++k}`;
  const o = store.crearPedido(phone, { producto: 'guias', guia: 'x-mx', amount: mxn * 172, paymentMethod: metodo, montoMxn: mxn, pais: 'MX', status: estado, notas, createdAt: ahora - dias * 86400e3, ocrData: { sender: quien } });
  return o;
};
const de = (fin) => cm.datos().find((c) => c.fin === fin);

// El id del pedido sale de la hora: se espera un momento entre uno y otro para que no se repita
(async () => {
  const otro = async (...a) => { await new Promise((r) => setTimeout(r, 3)); return pago(...a); };
  store.updateSettings({ clabeMx: UNO, clabeMx2: DOS, clabeTitularMx: 'Titular Prueba', clabeTitularMx3: 'Otro Ejemplo' });
  const f1 = UNO.slice(-4), f2 = DOS.slice(-4), f3 = TRES.slice(-4);

  console.log('1) Agregar la cuenta desde la sección');
  let r = cm.agregar(''); check(!r.ok && /No llegó ningún número/.test(r.aviso), 'vacía: lo dice', r);
  r = cm.agregar(TRES.slice(0, 17)); check(!r.ok && /17 números/.test(r.aviso), 'con 17: dice cuántos llegaron', r);
  r = cm.agregar(TRES.slice(0, 17) + ((Number(TRES[17]) + 1) % 10)); check(!r.ok && /alguno está cambiado/.test(r.aviso), 'un número cambiado: lo dice', r);
  check(/Falta el número de la cuenta de Otro Ejemplo/.test(panel.parte('mexico').html), 'el panel avisa a quién le falta el número');
  r = cm.agregar(`CLABE: ${TRES.replace(/(.{4})/g, '$1 ')}\nBanco: STP`, 'Otro Ejemplo');
  check(r.ok && store.getSettings().clabeMx3 === TRES && store.getSettings().clabeTitularMx3 === 'Otro Ejemplo', 'con texto y espacios: queda en la 3, con su titular', r);
  cm.agregar(TRES, 'Otro Ejemplo'); check(!store.getSettings().clabeMx4, 'pegarla dos veces no la repite');

  console.log('2) Cuánto debió llegar');
  const a = await otro(149, { dias: 1 }), b = await otro(119, { notas: `guía x · cuenta STP ···${f1}` });
  await otro(149, { notas: `guía x · cuenta NVIO ···${f2}`, quien: 'Ana <b>' });
  const j = []; for (const m of [149, 119, 149]) j.push(await otro(m, { notas: `guía x · cuenta STP ···${f3}` }));
  await otro(149, { metodo: 'OXXO' }); await otro(149, { estado: 'RECHAZADO', notas: `cuenta STP ···${f3}` });
  check(de(f3).hoy.n === 3 && de(f3).hoy.debe === 149 + 119 + 149 - 9, 'la 3: 3 pagos hoy, con los 3 pesos de Littio descontados', de(f3).hoy);
  check(de(f2).hoy.debe === 149, 'Morse no descuenta', de(f2).hoy);
  check(de(f1).hoy.n === 1 && de(f1).dias.length === 2, 'uno viejo sin cuenta anotada es de la primera', de(f1).dias);
  check(cm.datos().reduce((s, c) => s + c.sin.n, 0) === 6, 'OXXO y rechazados no cuentan');

  console.log('3) Marcar y mover');
  check(cm.marcar([j[0].id, j[1].id], 'si') === 2 && cm.marcar([j[2].id], 'no') === 1 && cm.marcar(['nada'], 'si') === 0, 'marca los que existen');
  check(de(f3).mover.total === 149 + 119 - 6 && de(f3).sin.n === 0 && de(f3).dias[0].no === 1, 'por mover: solo lo que llegó', de(f3).mover);
  check(cm.mover(f3) === 2 && de(f3).mover.n === 0 && de(f3).movs[0].total === 262, 'movido: queda en el historial', de(f3).movs);
  check(cm.deshacer(f3, de(f3).movs[0].at) === 2 && de(f3).mover.n === 2 && !de(f3).movs.length, 'se puede deshacer');
  cm.mover(f3); cm.marcar([j[0].id], ''); check(de(f3).sin.n === 1 && de(f3).movs[0].n === 1, 'quitar la marca lo saca de lo movido', de(f3).movs);
  cm.marcar([a.id], 'no'); cm.marcar([a.id], '', f2);
  check(de(f2).hoy.n === 2 && de(f1).dias.length === 1, 'un rechazado que vuelve a pagar a otra cuenta pasa a esa, con la fecha de hoy', de(f2).hoy);
  check(store.obtenerPedido(b.id).status === 'VERIFICADO' && store.obtenerPedido(j[2].id).status === 'VERIFICADO', 'marcar no toca la venta');

  console.log('4) Panel');
  const h = panel.parte('mexico').html;
  check(/Littio · Titular Prueba/.test(h) && /Morse · Titular Prueba/.test(h) && /Littio · Otro Ejemplo/.test(h), 'una tarjeta por cuenta, con su titular');
  check(/Ana &lt;b&gt;/.test(h) && !h.includes(UNO) && !h.includes(DOS) && !h.includes(TRES) && !/undefined|NaN/.test(h), 'escapa nombres y no muestra la CLABE completa');
  check(/href="#mexico"/.test(panel.render('', { ligero: true })), 'se llega desde el menú');
  store.updateSettings({ clabeMx3: '' }); check(de(f3) && de(f3).vieja, 'si se quita la cuenta, sus pagos siguen a la vista');
  store.updateSettings({ clabeMx3: TRES });
  console.log(`\n${n - mal} de ${n} bien`);
  setTimeout(() => process.exit(mal ? 1 : 0), 300);
})();
