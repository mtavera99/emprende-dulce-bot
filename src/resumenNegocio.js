// ============================================================================
// Resumen del negocio para el panel: hoy / ayer / 7 días
// ----------------------------------------------------------------------------
// - Chats nuevos: leads creados en el período (primer mensaje).
// - Muestra / datos de pago: de esos chats, cuántos recibieron la muestra y cuántos
//   recibieron los datos de pago (reutiliza el embudo de exportarChats.js más los
//   indicadores que guarda el lead).
// - Ventas y recaudo: pedidos aprobados en el período (aunque el chat sea anterior).
// - Pauta (opcional): gasto de Meta por anuncio, cruzado con producto/guía por los IDs
//   de metaIds (productCatalog.js) e info.json de cada guía, o por el nombre de la campaña.
// ============================================================================
const store = require('./store');
const productCatalog = require('./productCatalog');
const exportarChats = require('./exportarChats');
const catalogo = require('./guias/catalogo');

const DIA = 24 * 60 * 60 * 1000;
const OFFSET_CO = 5 * 60 * 60 * 1000; // Colombia: UTC-5 todo el año

function fechaCO(ms) { return new Date(ms - OFFSET_CO).toISOString().slice(0, 10); }

// Inicio del día en Colombia (en ms UTC)
function inicioDiaCO(ms) {
  const d = fechaCO(ms);
  return Date.parse(`${d}T00:00:00Z`) + OFFSET_CO;
}

function periodos(ahora = Date.now()) {
  const hoy0 = inicioDiaCO(ahora);
  return {
    hoy: { id: 'hoy', nombre: 'Hoy', desde: hoy0, hasta: ahora, fDesde: fechaCO(hoy0), fHasta: fechaCO(hoy0) },
    ayer: { id: 'ayer', nombre: 'Ayer', desde: hoy0 - DIA, hasta: hoy0, fDesde: fechaCO(hoy0 - DIA), fHasta: fechaCO(hoy0 - DIA) },
    d7: { id: 'd7', nombre: '7 días', desde: hoy0 - 6 * DIA, hasta: ahora, fDesde: fechaCO(hoy0 - 6 * DIA), fHasta: fechaCO(hoy0) }
  };
}

// POR_ACREDITAR: ticket de OXXO ya pagado. Cuenta el día del pago y además se muestra aparte (oxxo / oxxoMonto)
const esVenta = (o) => o.status === 'VERIFICADO' || o.status === 'ENTREGADO' || o.status === 'POR_ACREDITAR';

function tituloGuia(slug) {
  const g = catalogo.get(slug);
  if (g && g.titulo) return g.titulo;
  const t = String(slug || '').replace(/-/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------------------------------------------------------------------------
// Cruce de una fila de pauta (anuncio) con producto / guía
// ---------------------------------------------------------------------------
const PALABRAS_PRODUCTO = [
  ['sanidad', /sanidad|saneamiento/i], ['bomberos', /bombero/i], ['asambleas', /asamblea|propiedad horizontal\b(?!.*gu[ií]a)/i],
  ['turismo', /\brnt\b|turismo|airbnb/i], ['bioseguridad', /bioseguridad/i], ['odontologia', /odontolog/i], ['drogueria', /droguer/i],
  ['fotomultas', /fotomulta/i], ['arriendos', /arriendo|arrendador/i], ['moldes', /moldes/i], ['muebles', /muebles/i], ['helados', /helado|postre/i]
];

function cruzarFila(f) {
  const ids = [f.ad_id, f.adset_id, f.campaign_id].filter(Boolean);
  for (const id of ids) {
    const g = catalogo.porAnuncio(id);
    if (g) return { producto: 'guias', guia: g.slug };
  }
  for (const id of ids) {
    const p = Object.values(productCatalog.PRODUCTOS).find((x) => (x.metaIds || []).map(String).includes(id));
    if (p) return { producto: p.id, guia: null };
  }
  const nombre = f.campaign_name || '';
  if (/gu[ií]a/i.test(nombre)) {
    const limpio = nombre.replace(/\[[^\]]*\]/g, ' ').replace(/gu[ií]a/ig, ' ').replace(/-\s*WA\b.*$/i, ' ').replace(/\b(CBO|ABO|1-1-5)\b/ig, ' ');
    const g = catalogo.porNombre(limpio) || catalogo.porTexto(limpio);
    return { producto: 'guias', guia: g ? g.slug : null };
  }
  for (const [id, re] of PALABRAS_PRODUCTO) if (re.test(nombre) && productCatalog.PRODUCTOS[id]) return { producto: id, guia: null };
  return { producto: null, guia: null };
}

// ---------------------------------------------------------------------------
function vacio() { return { chats: 0, muestras: 0, datosPago: 0, ventas: 0, recaudo: 0, pauta: 0, oxxo: 0, oxxoMonto: 0 }; }

function completar(b, conPauta) {
  b.cierre = b.chats ? (b.ventas / b.chats) * 100 : null;
  b.pctDatos = b.chats ? (b.datosPago / b.chats) * 100 : null;
  b.pctMuestra = b.chats ? (b.muestras / b.chats) * 100 : null;
  b.roas = conPauta && b.pauta ? b.recaudo / b.pauta : null;
  b.costoVenta = conPauta && b.ventas ? b.pauta / b.ventas : null;
  b.costoChat = conPauta && b.chats && b.pauta ? b.pauta / b.chats : null;
  return b;
}

/**
 * @param {Object} pautas  { hoy, ayer, d7 } cada uno el resultado de pautaMeta.obtener (o null)
 */
function calcular(pautas = {}, ahora = Date.now()) {
  const P = periodos(ahora);
  const leads = store.getAllLeads().filter((l) => l && l.phone && !String(l.phone).startsWith('prueba-'));
  const convs = store.todasLasConversaciones();
  const pedidos = store.todosLosPedidos();
  const leadDe = {};
  for (const l of leads) leadDe[l.phone] = l;
  const pedidosDe = {};
  for (const o of pedidos) (pedidosDe[o.phone] || (pedidosDe[o.phone] = [])).push(o);

  // Indicadores por chat (solo los que pueden caer en algún período: últimos 7 días)
  const desdeMin = P.d7.desde;
  const hitos = new Map();
  for (const l of leads) {
    const t = l.createdAt || 0;
    if (t < desdeMin) continue;
    const conv = convs[l.phone] || { messages: [] };
    const h = exportarChats.embudo(conv, l, []);
    const pedidosL = pedidosDe[l.phone] || [];
    hitos.set(l.phone, {
      t,
      producto: l.producto || null,
      guia: l.producto === 'guias' ? (l.guia || null) : null,
      muestra: !!(l.muestraEnviada || l.muestraEnviadaAt || l.muestraDatos || h.muestra),
      datosPago: !!(h.datosPago || l.intlLinkAt || ['ESPERA_PAGO', 'PAGADO'].includes(l.status) || l.step === 'DATOS_PAGO_ENVIADOS' || pedidosL.length)
    });
  }

  const salida = {};
  for (const per of Object.values(P)) {
    const pauta = pautas[per.id] || null;
    const conPauta = !!(pauta && pauta.conectada && !pauta.error);
    const total = vacio();
    const porProd = {};
    const porGuia = {};
    const prod = (id) => porProd[id || 'ninguno'] || (porProd[id || 'ninguno'] = { id: id || null, ...vacio() });
    const guia = (slug) => porGuia[slug || 'sin_guia'] || (porGuia[slug || 'sin_guia'] = { slug: slug || null, ...vacio() });

    for (const [, h] of hitos) {
      if (h.t < per.desde || h.t >= per.hasta) continue;
      for (const b of [total, prod(h.producto), ...(h.producto === 'guias' ? [guia(h.guia)] : [])]) {
        b.chats += 1;
        if (h.muestra) b.muestras += 1;
        if (h.datosPago) b.datosPago += 1;
      }
    }

    for (const o of pedidos) {
      if (!esVenta(o)) continue;
      const t = o.verifiedAt || o.pagadoAt || o.createdAt || 0;
      if (t < per.desde || t >= per.hasta) continue;
      const l = leadDe[o.phone] || {};
      const p = o.producto || l.producto || null;
      const monto = Number(o.amount) || 0;
      for (const b of [total, prod(p), ...(p === 'guias' ? [guia(o.guia || l.guia || null)] : [])]) {
        b.ventas += 1;
        b.recaudo += monto;
        if (o.status === 'POR_ACREDITAR') { b.oxxo += 1; b.oxxoMonto += monto; }
      }
    }

    let sinAsignar = 0;
    if (conPauta) {
      for (const f of pauta.filas) {
        if (!f.spend) continue;
        const x = cruzarFila(f);
        total.pauta += f.spend;
        if (!x.producto) { sinAsignar += f.spend; continue; }
        prod(x.producto).pauta += f.spend;
        if (x.producto === 'guias') guia(x.guia).pauta += f.spend;
      }
    }

    completar(total, conPauta);
    const productos = Object.values(porProd).map((b) => completar(b, conPauta))
      .sort((a, b) => b.recaudo - a.recaudo || b.pauta - a.pauta || b.chats - a.chats);
    const guias = Object.values(porGuia).map((b) => completar({ ...b, titulo: b.slug ? tituloGuia(b.slug) : 'Guía sin identificar' }, conPauta))
      .sort((a, b) => b.recaudo - a.recaudo || b.pauta - a.pauta || b.chats - a.chats);

    salida[per.id] = {
      periodo: per,
      total,
      productos,
      guias,
      pauta: pauta ? { conectada: !!pauta.conectada, error: pauta.error || null, at: pauta.at || null, sinAsignar } : null
    };
  }
  return salida;
}

module.exports = { calcular, periodos, cruzarFila, fechaCO };
