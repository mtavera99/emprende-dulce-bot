// ============================================================================
// Topes de gasto de las guías en prueba (27-dic, pedido del dueño)
// ----------------------------------------------------------------------------
// Antes lo hacía un programa en el Mac: el 27-dic el Mac se durmió y 5 guías se pasaron ~14.500 pesos.
// Cada TOPES_MIN (10) minutos: si una campaña con tope lo alcanza SIN ventas, se pausa. Nunca sube presupuestos.
//
// 27-dic (aprobado por el dueño): sinOtra = la guía que YA vendió se pausa si gasta eso sin otra venta (40.000 pesos).
// Se cuenta desde el día siguiente a la última venta, hora de Colombia.
//
// 27-dic (aprobado por el dueño): RELEVOS. Cuando esta vuelta pausa una guía de Colombia ([CO]), entra la siguiente de la fila:
// una por cada pausa, con el presupuesto que ya tiene (máx. RELEVO_MAX_DIA) y solo con los anuncios anotados en la fila.
// Lo que se apague a mano no llama relevo. Sin fila o con los relevos apagados, solo se pausa.
//   POST /api/relevos  {"fila":[{"campana","conjunto","anuncios":[],"guia"}]}  reemplaza la fila;  {"activos":false} los apaga
//
// 27-dic (aprobado por el dueño): POR ANUNCIO. Cada hora: si un anuncio lleva ANUNCIO_TOPE (15.000) pesos sin vender nunca y otro
// anuncio activo de su misma campaña sí ha vendido, se pausa ese anuncio. El presupuesto pasa a los que quedan. ANUNCIO_TOPE=0 lo apaga.
//
// Reglas en DATA_DIR/topes.json: { campana, tope?, sinOtra?, guia?, desde? } (desde: solo cuentan ventas posteriores a esa fecha).
//   GET  /api/topes[?ahora=1]                              reglas, últimos datos e historial
//   POST /api/topes?campana=&tope=&sinOtra=&guia=&desde=  crea o cambia una regla
//   POST /api/topes?campana=&quitar=1                      la quita
// Ante la duda no se pausa: si Meta falla o no hay ventas legibles, se espera a la siguiente vuelta.
// TOPES_ACTIVO=0 lo apaga. Usa META_ADS_TOKEN.
// ============================================================================
const fs = require('fs');
const path = require('path');
const store = require('./store');

const G = 'https://graph.facebook.com/v21.0/';
const archivo = () => path.join(store.dataDir(), 'topes.json');
const token = () => String(process.env.META_ADS_TOKEN || '').trim();

const VACIO = () => ({ reglas: [], historial: [], fila: [], relevosActivos: true, porEntrar: 0 });
function leer() {
  try { const d = JSON.parse(fs.readFileSync(archivo(), 'utf8')); return { ...VACIO(), ...d }; }
  catch (e) { if (e.code === 'ENOENT') return VACIO(); throw e; }
}
function guardar(d) {
  const tmp = `${archivo()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
  fs.renameSync(tmp, archivo());
}

function poner({ campana, tope, sinOtra, guia, desde }) {
  if (!/^\d{10,25}$/.test(String(campana || ''))) throw new Error('campana inválida');
  const valor = (v, n) => {
    if (v === undefined || v === '') return null;
    if (!(Number(v) >= 1000 && Number(v) <= 1000000)) throw new Error(`${n} inválido (1.000 a 1.000.000 pesos)`);
    return Number(v);
  };
  const t = valor(tope, 'tope'), so = valor(sinOtra, 'sinOtra');
  if (!t && !so) throw new Error('falta tope o sinOtra');
  if (guia && !/^[a-z0-9-]{2,60}$/.test(guia)) throw new Error('guia inválida');
  const ms = desde ? Date.parse(desde) : null;
  if (desde && !Number.isFinite(ms)) throw new Error('desde inválido');
  const d = leer();
  const regla = { campana: String(campana), ...(t ? { tope: t } : {}), ...(so ? { sinOtra: so } : {}), ...(guia ? { guia } : {}), ...(ms ? { desde: ms } : {}) };
  d.reglas = d.reglas.filter((r) => r.campana !== regla.campana).concat(regla);
  guardar(d);
  return regla;
}
function quitar(campana) {
  const d = leer();
  const antes = d.reglas.length;
  d.reglas = d.reglas.filter((r) => r.campana !== String(campana));
  guardar(d);
  return antes - d.reglas.length;
}

const ID = /^\d{10,25}$/;
function ponerFila({ fila, activos }) {
  const d = leer();
  if (fila !== undefined) {
    if (!Array.isArray(fila) || fila.length > 40) throw new Error('fila inválida');
    d.fila = fila.map((x) => {
      const y = { campana: String(x.campana || ''), conjunto: String(x.conjunto || ''), anuncios: (x.anuncios || []).map(String), guia: String(x.guia || '') };
      if (!ID.test(y.campana) || !ID.test(y.conjunto) || !y.anuncios.length || !y.anuncios.every((a) => ID.test(a)) || !/^[a-z0-9-]{2,60}$/.test(y.guia)) throw new Error(`relevo inválido: ${y.guia || y.campana}`);
      return y;
    });
    if (new Set(d.fila.map((x) => x.campana)).size !== d.fila.length) throw new Error('campaña repetida en la fila');
  }
  if (activos !== undefined) { d.relevosActivos = activos === true; if (!d.relevosActivos) d.porEntrar = 0; }
  guardar(d);
  return { fila: d.fila, relevosActivos: d.relevosActivos, porEntrar: d.porEntrar };
}

// Entra la siguiente de la fila. La campaña se prende de última: si algo falla antes, no gasta y se reintenta en la otra vuelta.
async function entrarRelevos(errores) {
  for (let n = 0; n < 5; n++) {
    const d = leer(), r = d.fila[0];
    if (!d.relevosActivos || d.porEntrar < 1 || !r) return;
    try {
      const c = await meta(r.campana, { fields: 'name,effective_status,adsets{id,daily_budget},ads.limit(100){id}' });
      const sacar = (extra) => { const y = leer(); y.fila = y.fila.filter((x) => x.campana !== r.campana); extra(y); guardar(y); };
      if (c.effective_status === 'ACTIVE') { sacar(() => {}); continue; } // ya la prendieron a mano: no gasta el turno
      const conj = ((c.adsets || {}).data || []).find((x) => x.id === r.conjunto), ads = ((c.ads || {}).data || []).map((x) => x.id);
      const max = Number(process.env.RELEVO_MAX_DIA) || 7500;
      if (!conj || !r.anuncios.every((a) => ads.includes(a))) throw new Error('el conjunto o los anuncios no son de esa campaña');
      if (!(Number(conj.daily_budget) > 0 && Number(conj.daily_budget) <= max)) throw new Error(`presupuesto ${conj.daily_budget} por encima de ${max}`);
      // Sin tope no entra: si no tiene regla, se le pone la de prueba
      if (!d.reglas.some((x) => x.campana === r.campana)) poner({ campana: r.campana, tope: 15000, sinOtra: 40000, guia: r.guia });
      for (const id of [...r.anuncios, r.conjunto, r.campana]) await meta(id, { status: 'ACTIVE' }, 'POST');
      sacar((y) => {
        y.porEntrar = Math.max(0, y.porEntrar - 1);
        y.historial = [{ at: Date.now(), campana: r.campana, nombre: c.name, relevo: true, motivo: 'entra de relevo' }].concat(y.historial).slice(0, 100);
      });
      console.log(`[TOPES] Entra de relevo: ${c.name}`);
    } catch (e) { errores.push(`relevo ${r.guia}: ${e.message}`); return; }
  }
}

// Anuncios que sobran: gastaron el tope sin una venta propia y tienen un hermano activo que sí vende
function anunciosSobrantes(ads, gasto, pedidos, tope) {
  const activos = ads.filter((a) => a.effective_status === 'ACTIVE').map((a) => ({ ...a, gasto: gasto[a.id] || 0, ventas: ventasDe({}, [a.id], pedidos) }));
  return activos.some((a) => a.ventas > 0) ? activos.filter((a) => a.ventas === 0 && a.gasto >= tope) : [];
}
let ultimoPorAnuncio = 0;
async function revisarAnuncios(campanas, pedidos, errores) {
  const tope = process.env.ANUNCIO_TOPE === undefined ? 15000 : Number(process.env.ANUNCIO_TOPE) || 0;
  const cuenta = String(process.env.META_AD_ACCOUNT || '').replace(/^act_/, '');
  const varias = campanas.filter((c) => c.ads.filter((a) => a.effective_status === 'ACTIVE').length > 1);
  if (!tope || !cuenta || !varias.length || Date.now() - ultimoPorAnuncio < 55 * 60e3) return;
  try {
    const j = await meta(`act_${cuenta}/insights`, { level: 'ad', fields: 'ad_id,spend', date_preset: 'maximum', limit: 500,
      filtering: JSON.stringify([{ field: 'campaign.id', operator: 'IN', value: varias.map((c) => c.id) }]) });
    ultimoPorAnuncio = Date.now();
    const gasto = Object.fromEntries((j.data || []).map((x) => [x.ad_id, Math.round(Number(x.spend) || 0)]));
    for (const c of varias) for (const a of anunciosSobrantes(c.ads, gasto, pedidos, tope)) {
      await meta(a.id, { status: 'PAUSED' }, 'POST');
      const y = leer();
      y.historial = [{ at: Date.now(), campana: c.id, anuncio: a.id, nombre: `${c.name} · ${a.name || a.id}`, gasto: a.gasto, tope, motivo: 'anuncio sin ventas; otro de la campaña sí vende' }].concat(y.historial).slice(0, 100);
      guardar(y);
      console.log(`[TOPES] Anuncio pausado: ${a.name || a.id} (gasto ${a.gasto}, 0 ventas)`);
    }
  } catch (e) { errores.push(`por anuncio: ${e.message}`); }
}

async function meta(ruta, params = {}, metodo = 'GET') {
  const q = new URLSearchParams(params);
  const r = await fetch(metodo === 'GET' ? `${G}${ruta}?${q}` : `${G}${ruta}`, {
    method: metodo, signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${token()}`, ...(metodo === 'GET' ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }) },
    ...(metodo === 'GET' ? {} : { body: q.toString() })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Meta ${r.status}: ${String((j.error && j.error.message) || 'sin detalle').slice(0, 140)}`);
  return j;
}

// Ventas de esa campaña: por el ID del anuncio que trajo al cliente o por la guía vendida
function pedidosDe(regla, anuncios, pedidos) {
  const ids = new Set(anuncios.map(String));
  return pedidos.filter((p) => {
    if (regla.desde && (p.verifiedAt || p.pagadoAt || p.createdAt || 0) < regla.desde) return false;
    const o = p.origen || store.origenDeLead(store.getLead(p.phone)) || {};
    const enDetalle = String(o.detalle || '').match(/\d{12,}/g) || [];
    return (regla.guia && p.guia === regla.guia) || ids.has(String(o.adId || '')) || enDetalle.some((x) => ids.has(x));
  });
}
const ventasDe = (regla, anuncios, pedidos) => pedidosDe(regla, anuncios, pedidos).length;

const dia = (ms) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
const gastoDe = (i) => Math.round(Number(((i.data || [])[0] || {}).spend) || 0);
// Gasto desde el día siguiente a la última venta (el día de la venta no se cuenta: Meta no lo parte por hora aquí)
async function gastoDesde(campana, ultimaVenta) {
  const since = dia(ultimaVenta + 864e5), until = dia(Date.now());
  if (since > until) return 0;
  return gastoDe(await meta(`${campana}/insights`, { fields: 'spend', time_range: JSON.stringify({ since, until }) }));
}

let ultima = { at: 0, datos: [], errores: [] };
let corriendo = null;
function vuelta() { return corriendo || (corriendo = _vuelta().finally(() => { corriendo = null; })); }
async function _vuelta() {
  const d = leer();
  const datos = [], errores = [], vivas = [];
  // Un pago de OXXO pendiente de acreditación también cuenta: no se apaga una campaña que ya vendió
  const pedidos = store.pedidosVerificados(), porAcreditar = require('./oxxo').lista();
  if (!token()) errores.push('falta META_ADS_TOKEN');
  else if (d.reglas.length && !pedidos.length) errores.push('sin ventas legibles: no se pausa nada');
  else for (const r of d.reglas) {
    try {
      const c = await meta(r.campana, { fields: 'name,effective_status,ads.limit(100){id,name,effective_status}' });
      const i = await meta(`${r.campana}/insights`, { fields: 'spend', date_preset: 'maximum' });
      const gasto = gastoDe(i);
      const suyos = pedidosDe(r, ((c.ads || {}).data || []).map((a) => a.id), [...pedidos, ...porAcreditar]), ventas = suyos.length;
      const x = { campana: r.campana, nombre: c.name, estado: c.effective_status, gasto, tope: r.tope, ventas };
      let motivo = r.tope && ventas === 0 && gasto >= r.tope ? 'sin venta' : '';
      if (r.sinOtra && ventas > 0) {
        const ult = Math.max(...suyos.map((p) => p.verifiedAt || p.pagadoAt || p.createdAt || 0));
        if (!ult) throw new Error('venta sin fecha: no se pausa');
        Object.assign(x, { sinOtra: r.sinOtra, ultimaVenta: dia(ult), desdeUltima: await gastoDesde(r.campana, ult) });
        if (x.desdeUltima >= r.sinOtra) motivo = `${x.desdeUltima} sin otra venta desde ${x.ultimaVenta}`;
      }
      if (c.effective_status === 'ACTIVE' && motivo) {
        await meta(r.campana, { status: 'PAUSED' }, 'POST');
        x.estado = 'PAUSED'; x.pausada = true;
        const y = leer();
        y.historial = [{ at: Date.now(), campana: r.campana, nombre: c.name, gasto, tope: r.tope, motivo }].concat(y.historial).slice(0, 100);
        if (y.relevosActivos && y.fila.length && /^\[CO\]/.test(c.name || '')) y.porEntrar += 1;
        guardar(y);
        console.log(`[TOPES] Pausada por tope: ${c.name} (gasto ${gasto}; ${motivo})`);
      }
      if (x.estado === 'ACTIVE' && ventas > 0) vivas.push({ id: r.campana, name: c.name, ads: (c.ads || {}).data || [] });
      datos.push(x);
    } catch (e) { errores.push(`${r.campana}: ${e.message}`); }
  }
  if (vivas.length) await revisarAnuncios(vivas, [...pedidos, ...porAcreditar], errores);
  if (token()) await entrarRelevos(errores);
  if (errores.length) console.warn('[TOPES]', errores.join(' | '));
  ultima = { at: Date.now(), datos, errores };
  return ultima;
}

function resumen() { return { activo: process.env.TOPES_ACTIVO !== '0', ...leer(), ultima }; }

function iniciar() {
  if (process.env.TOPES_ACTIVO === '0' || !token()) return;
  const min = Math.max(5, Number(process.env.TOPES_MIN) || 10);
  const correr = () => vuelta().catch((e) => console.error('[TOPES]', e.message));
  setTimeout(correr, 60e3);
  setInterval(correr, min * 60e3);
}

module.exports = { anunciosSobrantes, ponerFila, poner, quitar, vuelta, resumen, iniciar, ventasDe, meta };
