// ============================================================================
// Topes de gasto de las guías en prueba (27-dic, pedido del dueño)
// ----------------------------------------------------------------------------
// Antes lo hacía un programa en el Mac: el 27-dic el Mac se durmió y 5 guías se pasaron ~14.500 pesos.
// Cada TOPES_MIN (10) minutos: si una campaña con tope lo alcanza SIN ventas, se pausa. Nunca prende ni sube nada.
//
// Reglas en DATA_DIR/topes.json: { campana, tope, guia?, desde? } (desde: solo cuentan ventas posteriores a esa fecha).
//   GET  /api/topes[?ahora=1]                              reglas, últimos datos e historial
//   POST /api/topes?campana=&tope=&guia=&desde=            crea o cambia una regla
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

function leer() {
  try { const d = JSON.parse(fs.readFileSync(archivo(), 'utf8')); return { reglas: d.reglas || [], historial: d.historial || [] }; }
  catch (e) { if (e.code === 'ENOENT') return { reglas: [], historial: [] }; throw e; }
}
function guardar(d) {
  const tmp = `${archivo()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
  fs.renameSync(tmp, archivo());
}

function poner({ campana, tope, guia, desde }) {
  if (!/^\d{10,25}$/.test(String(campana || ''))) throw new Error('campana inválida');
  const t = Number(tope);
  if (!(t >= 1000 && t <= 1000000)) throw new Error('tope inválido (1.000 a 1.000.000 pesos)');
  if (guia && !/^[a-z0-9-]{2,60}$/.test(guia)) throw new Error('guia inválida');
  const ms = desde ? Date.parse(desde) : null;
  if (desde && !Number.isFinite(ms)) throw new Error('desde inválido');
  const d = leer();
  const regla = { campana: String(campana), tope: t, ...(guia ? { guia } : {}), ...(ms ? { desde: ms } : {}) };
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
function ventasDe(regla, anuncios, pedidos) {
  const ids = new Set(anuncios.map(String));
  return pedidos.filter((p) => {
    if (regla.desde && (p.verifiedAt || p.createdAt || 0) < regla.desde) return false;
    const o = p.origen || store.origenDeLead(store.getLead(p.phone)) || {};
    const enDetalle = String(o.detalle || '').match(/\d{12,}/g) || [];
    return (regla.guia && p.guia === regla.guia) || ids.has(String(o.adId || '')) || enDetalle.some((x) => ids.has(x));
  }).length;
}

let ultima = { at: 0, datos: [], errores: [] };
let corriendo = null;
function vuelta() { return corriendo || (corriendo = _vuelta().finally(() => { corriendo = null; })); }
async function _vuelta() {
  const d = leer();
  const datos = [], errores = [];
  const pedidos = store.pedidosVerificados();
  if (!token()) errores.push('falta META_ADS_TOKEN');
  else if (d.reglas.length && !pedidos.length) errores.push('sin ventas legibles: no se pausa nada');
  else for (const r of d.reglas) {
    try {
      const c = await meta(r.campana, { fields: 'name,effective_status,ads.limit(100){id}' });
      const i = await meta(`${r.campana}/insights`, { fields: 'spend', date_preset: 'maximum' });
      const gasto = Math.round(Number(((i.data || [])[0] || {}).spend) || 0);
      const ventas = ventasDe(r, ((c.ads || {}).data || []).map((a) => a.id), pedidos);
      const x = { campana: r.campana, nombre: c.name, estado: c.effective_status, gasto, tope: r.tope, ventas };
      if (c.effective_status === 'ACTIVE' && gasto >= r.tope && ventas === 0) {
        await meta(r.campana, { status: 'PAUSED' }, 'POST');
        x.estado = 'PAUSED'; x.pausada = true;
        const y = leer();
        y.historial = [{ at: Date.now(), campana: r.campana, nombre: c.name, gasto, tope: r.tope }].concat(y.historial).slice(0, 100);
        guardar(y);
        console.log(`[TOPES] Pausada por tope sin venta: ${c.name} (${gasto} de ${r.tope})`);
      }
      datos.push(x);
    } catch (e) { errores.push(`${r.campana}: ${e.message}`); }
  }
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

module.exports = { poner, quitar, vuelta, resumen, iniciar, ventasDe, meta };
