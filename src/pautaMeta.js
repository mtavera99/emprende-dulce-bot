// ============================================================================
// Pauta de Meta para el panel (opcional)
// ----------------------------------------------------------------------------
// Si existen META_ADS_TOKEN y META_AD_ACCOUNT (ej. act_1136356202211956), consulta
// el gasto por anuncio en la Graph API (v21) para un rango de fechas y lo guarda en
// memoria 10 minutos. Si faltan las variables o Meta falla, el panel sigue igual
// y muestra "Pauta: sin conectar" o el error.
//
// El token va en el encabezado Authorization (no en la URL) y nunca se escribe en
// logs ni en archivos.
// ============================================================================

const VERSION = 'v21.0';
const CACHE_MS = 10 * 60 * 1000;
const CACHE_ERROR_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 6000;
const MAX_PAGINAS = 6;

const buenos = new Map(); // último dato bueno de cada rango
const BUENO_MS = 60 * 60 * 1000;
const cache = new Map(); // clave "desde|hasta" -> { at, ms, datos, promesa }

function config() {
  const token = String(process.env.META_ADS_TOKEN || '').trim();
  let cuenta = String(process.env.META_AD_ACCOUNT || '').trim();
  if (cuenta && !cuenta.startsWith('act_')) cuenta = `act_${cuenta}`;
  if (!token || !/^act_\d{5,25}$/.test(cuenta)) return null;
  return { token, cuenta };
}

function conectada() { return !!config(); }

async function pedir(url, token) {
  let r;
  for (let i = 0; ; i++) { // 26-dic: un corte de red de un segundo ya no deja el panel sin pauta
    try { r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) }); break; }
    catch (e) { if (i >= 2) throw e; await new Promise((x) => setTimeout(x, 700 * (i + 1))); }
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = (j && j.error) || {};
    throw new Error(`Meta ${r.status}${e.code ? ` (#${e.code})` : ''}: ${String(e.message || 'sin detalle').slice(0, 140)}`);
  }
  return j;
}

// Filas de gasto por anuncio: { ad_id, adset_id, campaign_id, campaign_name, spend }
async function consultar(desde, hasta) {
  const c = config();
  if (!c) return { conectada: false, filas: [], total: 0 };
  const params = new URLSearchParams({
    level: 'ad',
    fields: 'ad_id,adset_id,campaign_id,campaign_name,spend',
    time_range: JSON.stringify({ since: desde, until: hasta }),
    limit: '500'
  });
  let url = `https://graph.facebook.com/${VERSION}/${c.cuenta}/insights?${params}`;
  const filas = [];
  for (let i = 0; url && i < MAX_PAGINAS; i++) {
    const j = await pedir(url, c.token);
    for (const f of j.data || []) {
      filas.push({
        ad_id: String(f.ad_id || ''),
        adset_id: String(f.adset_id || ''),
        campaign_id: String(f.campaign_id || ''),
        campaign_name: String(f.campaign_name || ''),
        spend: Math.round(Number(f.spend) || 0)
      });
    }
    url = j.paging && j.paging.next ? j.paging.next : null;
  }
  return { conectada: true, filas, total: filas.reduce((s, f) => s + f.spend, 0) };
}

/**
 * Gasto del rango (fechas AAAA-MM-DD en hora de Colombia, ambas incluidas).
 * maxMs: edad máxima que se acepta del dato guardado (el widget pide 1 minuto para hoy).
 * Devuelve siempre un objeto: { conectada, filas, total, error?, at }
 */
function obtener(desde, hasta, maxMs = CACHE_MS) {
  if (!conectada()) return Promise.resolve({ conectada: false, filas: [], total: 0 });
  const k = `${desde}|${hasta}`;
  const c = cache.get(k);
  if (c && c.datos && Date.now() - c.at < (c.datos.error ? c.ms : Math.min(c.ms, maxMs))) return Promise.resolve(c.datos);
  if (c && c.promesa) return c.promesa;
  const promesa = consultar(desde, hasta)
    .then((datos) => { datos.at = Date.now(); cache.set(k, { at: Date.now(), ms: CACHE_MS, datos }); buenos.set(k, datos); return datos; })
    .catch((e) => {
      // Si Meta falla pero hay un dato bueno de la última hora, se sigue usando ese (el panel dice hace cuánto se leyó)
      const b = buenos.get(k);
      if (b && Date.now() - b.at < BUENO_MS) { cache.set(k, { at: Date.now(), ms: CACHE_ERROR_MS, datos: b }); return b; }
      const datos = { conectada: true, filas: [], total: 0, error: e.name === 'TimeoutError' ? 'Meta no respondió a tiempo' : e.message, at: Date.now() };
      console.warn('[PAUTA] No se pudo leer el gasto de Meta:', datos.error);
      cache.set(k, { at: Date.now(), ms: CACHE_ERROR_MS, datos });
      return datos;
    });
  cache.set(k, { ...(c || {}), promesa });
  return promesa;
}

// Último dato guardado del rango sin esperar a Meta (para no frenar el panel)
function enCache(desde, hasta) {
  const c = cache.get(`${desde}|${hasta}`);
  return c && c.datos ? c.datos : null;
}

module.exports = { conectada, obtener, enCache };
