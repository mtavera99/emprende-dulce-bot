const store = require('./store');
const paymentVerifier = require('./paymentVerifier');
const productCatalog = require('./productCatalog');
const accesos = require('./accesos');
const exportarChats = require('./exportarChats');
const saldoIA = require('./saldo-ia');
const resumenNegocio = require('./resumenNegocio');
const pautaMeta = require('./pautaMeta');
const catalogoGuias = require('./guias/catalogo');
const paises = require('./paises');
const avisosCel = require('./avisos');
const { ESTILOS, GUION } = require('./panel-estilo');

// ============================================================================
// Panel de administración (HTML generado en el servidor, sin librerías externas)
// Diseño mobile-first: el dueño lo usa casi siempre desde el celular.
// Las acciones (formularios y rutas) son las mismas de siempre; aquí solo cambia
// la presentación y se suma el resumen del negocio (hoy / ayer / 7 días).
// ============================================================================

// Etiqueta del producto: punto de color + nombre (legible en modo claro y oscuro)
function chipProducto(id, extra = '') {
  const i = productCatalog.infoProducto(id);
  return `<span class="chip-prod" style="--c:${i.color}"><i></i>${i.emoji} ${esc(i.etiqueta)}${extra ? ` · ${esc(extra)}` : ''}</span>`;
}

// 19-dic: llegó sin dato del anuncio y aún no dice qué quiere; "moldes" es solo el valor por defecto
function sinDefinir(lead) {
  return !!lead && (lead.esperaProducto || lead.productoSinAclarar) && !lead.productoFijado && lead.producto !== 'guias' && lead.status !== 'PAGADO';
}

function tituloGuia(slug) {
  if (!slug) return '';
  const g = catalogoGuias.get(slug);
  return (g && g.titulo) || String(slug).replace(/-/g, ' ');
}

// Estado de la configuración en Render (solo dice si cada clave existe, nunca su valor)
function diagnostico() {
  const env = process.env;
  const ia = !!(env.GEMINI_API_KEY || env.OPENAI_API_KEY || env.IA_API_KEY);
  const tokenPropio = !!env.PANEL_TOKEN && env.PANEL_TOKEN !== 'lowticket_panel_token_2026';
  const saldo = saldoIA.obtener();
  const detalleIa = saldo && saldo.ok
    ? `IA activa (${saldo.proveedor}) · Modelo: ${env.GEMINI_MODEL || 'gemini-3.1-flash'} · Saldo: $${saldo.restanteUsd} USD de $${saldo.totalUsd} (${saldo.porcentaje}%)`
    : (ia ? `IA activa (${env.GEMINI_MODEL || 'gemini-3.1-flash'}) · Lectura de comprobantes, audios y respuestas` : 'Sin clave de IA: se aprueba CUALQUIER imagen sin leerla');
  return [
    { ok: !!env.META_ACCESS_TOKEN, nombre: 'META_ACCESS_TOKEN', que: 'Enviar y recibir mensajes y fotos de WhatsApp', grave: true },
    { ok: !!env.META_PHONE_NUMBER_ID, nombre: 'META_PHONE_NUMBER_ID', que: 'Número de WhatsApp del bot en Meta', grave: true },
    { ok: !!env.BOT_WHATSAPP, nombre: 'BOT_WHATSAPP', que: 'Número que aparece en los botones «Escribir por WhatsApp»', grave: false },
    { ok: ia, nombre: 'IA (Gemini / VNAI Pro)', que: detalleIa, grave: true },
    { ok: tokenPropio, nombre: 'PANEL_TOKEN', que: tokenPropio ? 'Clave propia del panel' : 'Usa la clave por defecto, que es pública en GitHub: cualquiera puede entrar al panel', grave: true },
    { ok: store.esDiscoPersistente(), nombre: 'Disco persistente', que: store.esDiscoPersistente() ? `Datos guardados en ${store.dataDir()}` : 'Sin disco: pedidos, chats y fotos se borran en cada despliegue', grave: true },
    { ok: env.SEGUIMIENTO_ACTIVO !== '0', nombre: 'SEGUIMIENTO_ACTIVO', que: 'Mensajes de remarketing y de la prueba HONESTIDAD', grave: false },
    { ok: pautaMeta.conectada(), nombre: 'Pauta de Meta (META_ADS_TOKEN + META_AD_ACCOUNT)', que: pautaMeta.conectada() ? 'El resumen muestra gasto, ROAS y costo por venta' : 'Sin conectar: el resumen no muestra el gasto de los anuncios', grave: false },
  ];
}

function panelToken() {
  return process.env.PANEL_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN || 'lowticket_panel_token_2026';
}

function numeroDelBot() {
  const n = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
  if (!n) return null;
  const sinPais = n.startsWith('57') && n.length > 10 ? n.slice(2) : n;
  return sinPais.length === 10
    ? `+57 ${sinPais.slice(0, 3)} ${sinPais.slice(3)}`
    : `+${n}`;
}

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fmtCOP = (n) =>
  '$' + Math.round(Number(n || 0)).toLocaleString('es-CO').replace(/,/g, '.');

const fmtPct = (x) => (x == null || !isFinite(x) ? '—' : `${x > 0 && x < 10 ? x.toFixed(1).replace('.', ',') : Math.round(x)} %`);
const fmtRoas = (x) => (x == null || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));

function hace(ms) {
  if (!ms) return 'hace un momento';
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

const F_FECHA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true });
const F_HORA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true });
const F_DIA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });
function fechaHora(ms) { return ms ? F_FECHA.format(ms) : '—'; }
function horaCorta(ms) { return ms ? F_HORA.format(ms) : ''; }

function conToken(url, tk) {
  if (!url || !String(url).startsWith('/panel/media/')) return url;
  return `${url}?token=${encodeURIComponent(tk)}`;
}

function origenTexto(p) {
  const o = p.origen || store.origenDeLead(store.getLead(p.phone));
  return { canal: o.canal || 'Directo / sin dato', detalle: o.detalle || '' };
}

// ---------------------------------------------------------------------------
// Pauta de Meta para los 3 períodos. No frena el panel: se muestra el último dato guardado y se pide el nuevo por detrás;
// la página vuelve a preguntar a los pocos segundos (viejo / cargando).
// ---------------------------------------------------------------------------
async function cargarPauta(esperaMs = 0) {
  try {
    if (!pautaMeta.conectada()) return {};
    const P = resumenNegocio.periodos();
    const ids = Object.keys(P);
    const todas = Promise.all(ids.map((k) => pautaMeta.obtener(P[k].fDesde, P[k].fHasta)));
    todas.catch(() => {});
    const r = await Promise.race([todas, new Promise((ok) => setTimeout(() => ok(null), esperaMs))]);
    const out = {};
    ids.forEach((k, i) => {
      const g = r ? r[i] : pautaMeta.enCache(P[k].fDesde, P[k].fHasta);
      out[k] = r ? g : g ? { ...g, viejo: true } : { conectada: true, filas: [], total: 0, cargando: true };
    });
    return out;
  } catch (e) {
    console.warn('[PANEL] Pauta no disponible:', e.message);
    return {};
  }
}
const pautaPendiente = (pautas) => Object.values(pautas || {}).some((p) => p && (p.viejo || p.cargando));

// ---------------------------------------------------------------------------
// Bloques del resumen
// ---------------------------------------------------------------------------
// 16-dic: un chat "espera respuesta" solo si lo último del cliente es un mensaje de verdad, reciente (48 h),
// y no una reacción, sticker, "ok gracias" o un "no me interesa" (eso el bot lo deja sin contestar a propósito).
function esperaRespuesta(c, incluirPausados = false) {
  if (!c || (c.pausado && !incluirPausados) || c.atendido) return false;
  if ((c.ultimoDelCliente || 0) <= (c.ultimoDelBot || 0)) return false;
  if (Date.now() - (c.ultimoDelCliente || 0) > 48 * 3600e3) return false;
  const ult = [...(c.messages || [])].reverse().find((m) => m.from === 'cliente');
  const t = String((ult && ult.text) || '').trim();
  if (!t) return false;
  if (/^📎 \[Archivo tipo (reaction|sticker|unsupported)/i.test(t)) return false;
  const n = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return false; // solo emojis
  if (/^(ok|oki|okay|okey|vale|listo|gracias|muchas gracias|ok gracias|listo gracias|bueno|bien|perfecto|dale|de nada|amen|bendiciones|si|no|no gracias)( .{0,20})?$/.test(n) && n.length <= 30) return false;
  if (/\bno (me )?interesa|\bno estoy interesad|\bno gracias\b/.test(n)) return false;
  return true;
}

// 19-dic: cliente esperando a una persona: el bot se lo prometió, o contestó en un chat que tomó el operador (bot en pausa)
function esperaPersona(lead, c) {
  if (require('./ventas').esperaPersona(lead)) return true;
  if (!c || !c.pausado) return false;
  const msgs = c.messages || [];
  const ult = msgs[msgs.length - 1];
  return !!ult && ult.from === 'cliente' && msgs.some((m) => m.from === 'operador') && esperaRespuesta(c, true);
}

function kpi(lbl, num, sub = '', tono = '') {
  return `<div class="kpi ${tono}"><div class="kpi-lbl">${lbl}</div><div class="kpi-num">${num}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;
}

function estadoPauta(R) {
  const p = R.pauta;
  if (!p || !p.conectada) return `<div class="nota"><span class="dot off"></span><span><b>Pauta: sin conectar.</b> Para ver gasto, ROAS y costo por venta agrega <code>META_ADS_TOKEN</code> y <code>META_AD_ACCOUNT</code> en Render.</span></div>`;
  if (p.error) return `<div class="nota mal"><span class="dot bad"></span><span><b>Pauta: no se pudo leer Meta.</b> ${esc(p.error)}</span></div>`;
  if (!p.at) return `<div class="nota"><span class="dot warn"></span><span><b>Pauta: cargando…</b> Meta está tardando; aparece sola en unos segundos.</span></div>`;
  return `<div class="nota"><span class="dot ok"></span><span>Pauta de Meta leída ${hace(p.at)}${p.sinAsignar ? ` · ${fmtCOP(p.sinAsignar)} en campañas sin producto asignado` : ''}.</span></div>`;
}

// 16-dic: "libre" = recaudo − pauta (lo que queda después de la publicidad)
function libreDe(b) { return (b.recaudo || 0) - (b.pauta || 0); }
function fmtLibre(n) { return `${n < 0 ? '−' : '+'}${fmtCOP(Math.abs(n))}`; }

function statsFila(b, conPauta) {
  const s = [
    `<span><b>${b.ventas}</b> ${b.ventas === 1 ? 'venta' : 'ventas'}</span>`,
    ...(b.oxxo ? [`<span class="tag warn">🕐 ${b.oxxo} por acreditar</span>`] : []),
    `<span><b>${b.chats}</b> chats</span>`,
    `<span>cierre <b>${fmtPct(b.cierre)}</b></span>`,
    `<span>datos de pago <b>${b.datosPago}</b>${b.chats ? ` (${fmtPct(b.pctDatos)})` : ''}</span>`,
    `<span>muestra <b>${b.muestras}</b></span>`
  ];
  if (conPauta) {
    s.push(`<span>pauta <b>${fmtCOP(b.pauta)}</b></span>`);
    if (b.pauta || b.recaudo) s.push(`<span>libre <b class="${libreDe(b) >= 0 ? 't-ok' : 't-bad'}">${fmtLibre(libreDe(b))}</b></span>`);
    s.push(`<span>ROAS <b class="${b.roas == null ? '' : b.roas >= 1 ? 't-ok' : 't-bad'}">${fmtRoas(b.roas)}</b></span>`);
    if (b.costoChat) s.push(`<span>$/chat <b>${fmtCOP(b.costoChat)}</b></span>`);
    if (b.costoVenta) s.push(`<span>$/venta <b>${fmtCOP(b.costoVenta)}</b></span>`);
  }
  return `<div class="stats">${s.join('')}</div>`;
}

function bloqueResumen(R, metricas, pendientes) {
  const T = R.total;
  const conPauta = !!(R.pauta && R.pauta.conectada && !R.pauta.error && R.pauta.at);
  const embudo = [
    ['Chats nuevos', T.chats, 'var(--blue)'],
    ['Recibieron la muestra', T.muestras, 'var(--violet)'],
    ['Recibieron datos de pago', T.datosPago, 'var(--amber)'],
    ['Compraron', T.ventas, 'var(--green)']
  ];
  const max = Math.max(1, T.chats, T.ventas);
  const guiasCero = R.guias.filter((g) => g.ventas === 0 && (g.chats || g.pauta));
  return `
    <div class="hero">
      <div>
        <div class="hero-lbl">Recaudo · ${esc(R.periodo.nombre.toLowerCase())}</div>
        <div class="hero-num">${fmtCOP(T.recaudo)}</div>
        <div class="hero-sub">${T.ventas} ${T.ventas === 1 ? 'venta' : 'ventas'} · ${T.chats} chats nuevos</div>
        ${T.oxxo ? `<div class="hero-oxxo">🕐 Incluye <b>${T.oxxo} de OXXO pendiente${T.oxxo === 1 ? '' : 's'} de acreditación</b> (${fmtCOP(T.oxxoMonto)})</div>` : ''}
      </div>
      <div class="hero-side">
        ${conPauta ? `
          <div><span>Pauta</span><b>${fmtCOP(T.pauta)}</b></div>
          <div><span>Libre</span><b class="${libreDe(T) >= 0 ? 't-ok' : 't-bad'}">${fmtLibre(libreDe(T))}</b></div>
          <div><span>ROAS</span><b class="${T.roas == null ? '' : T.roas >= 1 ? 't-ok' : 't-bad'}">${fmtRoas(T.roas)}</b></div>
        ` : `<div><span>Datos de pago</span><b>${fmtPct(T.pctDatos)}</b></div>`}
      </div>
    </div>

    <div class="kpi-grid">
      ${kpi('Cierre', fmtPct(T.cierre), 'ventas / chats', T.cierre >= 2.1 ? 'ok' : '')}
      ${kpi('Pidieron datos de pago', fmtPct(T.pctDatos), `${T.datosPago} de ${T.chats} chats`)}
      ${kpi('Muestras entregadas', T.muestras, T.chats ? `${fmtPct(T.pctMuestra)} de los chats` : '')}
      ${kpi('Chats nuevos', T.chats, conPauta && T.costoChat ? `${fmtCOP(T.costoChat)} c/u` : '')}
      ${conPauta ? kpi('Costo por venta', T.costoVenta ? fmtCOP(T.costoVenta) : '—', T.ventas ? `${T.ventas} ventas` : 'sin ventas', '') : ''}
    </div>

    ${estadoPauta(R)}

    ${R.paises && R.paises.length ? `
    <h3 class="h3">Por país</h3>
    <div class="list-grid">
      ${R.paises.map((b) => `
        <div class="card fila pais ${b.ventas === 0 && b.pauta ? 'cero' : ''}">
          <div class="fila-top"><button type="button" class="g-tit enlace" data-chats-pais="${b.codigo}"><span class="bandera">${b.bandera}</span>${esc(b.nombre)}</button><b class="monto">${fmtCOP(b.recaudo)}</b></div>
          ${b.mxn ? `<div class="meta">$${esc(b.mxn.toLocaleString('es-MX'))} pesos mexicanos</div>` : ''}
          ${statsFila(b, conPauta)}
        </div>`).join('')}
    </div>` : ''}

    <h3 class="h3">Embudo</h3>
    <div class="card embudo">
      ${embudo.map(([n, v, c]) => `
        <div class="emb-row">
          <div class="emb-top"><span>${n}</span><b>${v}${T.chats && n !== 'Chats nuevos' ? ` <small>${fmtPct((v / T.chats) * 100)}</small>` : ''}</b></div>
          <div class="bar"><div style="width:${Math.max(v ? 2 : 0, Math.round((v / max) * 100))}%;background:${c}"></div></div>
        </div>`).join('')}
    </div>

    <h3 class="h3">Por producto</h3>
    ${R.productos.length === 0 ? '<div class="vacio">Sin movimiento en este período.</div>' : `
    <div class="list-grid">
      ${R.productos.map((b) => `
        <div class="card fila ${b.ventas === 0 && (b.chats || b.pauta) ? 'cero' : ''}" style="--c:${productCatalog.infoProducto(b.id).color}">
          <div class="fila-top">${chipProducto(b.id)}<b class="monto">${fmtCOP(b.recaudo)}</b></div>
          ${statsFila(b, conPauta)}
        </div>`).join('')}
    </div>`}

    <h3 class="h3" id="guias-${esc(R.periodo.id)}">Por guía <small>${R.guias.length} con movimiento${guiasCero.length ? ` · <span class="t-bad">${guiasCero.length} sin ventas</span>` : ''}</small></h3>
    ${R.guias.length === 0 ? '<div class="vacio">Ninguna guía tuvo chats ni ventas en este período.</div>' : `
    <div class="list-grid">
      ${R.guias.map((g) => {
        const cero = g.ventas === 0;
        const tags = [];
        if (cero) tags.push('<span class="tag bad">0 ventas</span>');
        if (cero && g.datosPago) tags.push(`<span class="tag warn">${g.datosPago} pidieron datos</span>`);
        if (g.ventas >= 2) tags.push('<span class="tag ok">vende</span>');
        return `
        <div class="card fila ${cero ? 'cero' : ''}">
          <div class="fila-top"><span class="g-tit">📘 ${esc(g.titulo)}</span><b class="monto">${fmtCOP(g.recaudo)}</b></div>
          ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}
          ${statsFila(g, conPauta)}
        </div>`;
      }).join('')}
    </div>`}
  `;
}

// ===========================================================================
// 27-dic: el panel abría armando TODOS los chats de una vez (6 MB). Ahora la página trae el resumen y cada pestaña se pide
// aparte (/panel/parte/<nombre>); los chats y las ventas llegan de a 40 y los filtros los resuelve el servidor.
// ===========================================================================
const POR_PAGINA = 40;

function chatsOrdenados() {
  return Object.entries(store.todasLasConversaciones())
    .filter(([tel]) => tel && tel !== 'undefined' && tel !== 'null' && !tel.startsWith('prueba-'))
    .map(([tel, c]) => {
      const msgs = c.messages || [];
      const ultimo = msgs.length ? msgs[msgs.length - 1] : null;
      return { tel, c, msgs, cuando: c.ultimoDelCliente || (ultimo && ultimo.timestamp) || 0 };
    })
    .sort((a, b) => b.cuando - a.cuando);
}

const cuandoPago = (p) => p.verifiedAt || p.pagadoAt || p.createdAt || 0;
function ventasConfirmadas() {
  const oxxos = require('./oxxo').lista();
  return [...store.pedidosVerificados(), ...oxxos].sort((a, b) => cuandoPago(b) - cuandoPago(a));
}

// Lo que comparten las pestañas (contadores y avisos de arriba)
function datosBase() {
  const chatsLista = chatsOrdenados();
  const bankTxs = paymentVerifier.getAllTransactions();
  return {
    tk: panelToken(),
    settings: store.getSettings(),
    pendientes: store.pedidosPendientes(),
    oxxos: require('./oxxo').lista(),
    confirmados: ventasConfirmadas(),
    chatsLista,
    sinAtender: chatsLista.filter((x) => esperaRespuesta(x.c)).length,
    // 16-dic: clientes que pidieron un combo (la IA los dejó en pausa para atención manual), últimas 48 h
    piden: chatsLista.filter((x) => { const l = store.getLead(x.tel) || {}; return l.pideCombo && Date.now() - l.pideCombo < 48 * 3600e3 && !x.c.atendido && !(l.pideComboAtendido > l.pideCombo); }),
    esperan: chatsLista.filter((x) => esperaPersona(store.getLead(x.tel) || {}, x.c)),
    bankTxs,
    unclaimedTxs: bankTxs.filter((t) => t.status === 'UNCLAIMED')
  };
}
const contadores = (D) => ({ pendientes: D.pendientes.length, sinAtender: D.sinAtender, chats: D.chatsLista.length, ventas: D.confirmados.length, banco: D.unclaimedTxs.length });

function contarPorPais(telefonos) {
  const n = {};
  for (const t of telefonos) { const c = paises.deTelefono(t).codigo; n[c] = (n[c] || 0) + 1; }
  return Object.keys(n).map((c) => ({ ...paises.porCodigo(c), n: n[c] })).sort((a, b) => b.n - a.n);
}

// --- Listas por páginas -----------------------------------------------------
const plano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cuantas = (v) => Math.min(Math.max(Number(v) || POR_PAGINA, POR_PAGINA), 1000);
const botonMas = (quedan, n) => (quedan > 0 ? `<button type="button" class="btn btn-ghost mas-filas" data-mas="${n + POR_PAGINA}">Ver más (${quedan})</button>` : '');

function listaChats(f = {}, D = null) {
  const tk = panelToken();
  const n = cuantas(f.n);
  const q = plano(f.q).trim();
  const digitos = q.replace(/\D/g, '');
  const esNumero = digitos.length >= 3 && digitos.length === q.replace(/[\s+()-]/g, '').length;
  const filas = (D ? D.chatsLista : chatsOrdenados()).filter((x) => {
    const lead = store.getLead(x.tel) || {};
    if (f.pais && paises.deTelefono(x.tel).codigo !== f.pais) return false;
    if (f.prod && (lead.producto || 'ninguno') !== f.prod) return false;
    if (f.estado === 'esperan' && !esperaRespuesta(x.c) && !esperaPersona(lead, x.c)) return false;
    if (f.estado === 'cuentas' && lead.status !== 'ESPERA_PAGO') return false;
    if (f.estado === 'pagaron' && lead.status !== 'PAGADO') return false;
    if (f.estado === 'pausa' && !x.c.pausado) return false;
    if (!q) return true;
    if (esNumero && x.tel.includes(digitos)) return true;
    const ult = x.msgs.length ? x.msgs[x.msgs.length - 1].text : '';
    return plano(`${x.c.perfil?.nombre || ''} ${x.c.perfil?.username || ''} ${productCatalog.infoProducto(lead.producto).etiqueta} ${lead.guia ? tituloGuia(lead.guia) : ''} ${ult || ''}`).includes(q);
  });
  if (!filas.length) return { total: 0, html: '<div class="vacio">No hay chats con ese filtro.</div>' };
  const P = resumenNegocio.periodos();
  let grupo = '';
  let html = '';
  for (const x of filas.slice(0, n)) {
    const g = x.cuando >= P.hoy.desde ? 'Hoy' : x.cuando >= P.ayer.desde ? 'Ayer' : 'Anteriores';
    if (g !== grupo) { html += `${grupo ? '</div>' : ''}<div class="grupo">${g}</div><div class="card-list">`; grupo = g; }
    html += renderFilaChat(x, tk);
  }
  return { total: filas.length, html: `${html}</div>${botonMas(filas.length - n, n)}` };
}

// Ventas agrupadas por día, con el total de cada uno
function listaVentas(f = {}) {
  const tk = panelToken();
  const n = cuantas(f.n);
  const filas = ventasConfirmadas().filter((p) => !f.pais || paises.deTelefono(p.phone).codigo === f.pais);
  if (!filas.length) return { total: 0, html: '<div class="vacio">No hay ventas confirmadas aún.</div>' };
  const P = resumenNegocio.periodos();
  const porDia = {};
  for (const p of filas) {
    const d = porDia[resumenNegocio.fechaCO(cuandoPago(p))] || (porDia[resumenNegocio.fechaCO(cuandoPago(p))] = { n: 0, v: 0 });
    d.n += 1; d.v += Number(p.amount) || 0;
  }
  let grupo = '';
  let html = '';
  for (const p of filas.slice(0, n)) {
    const k = resumenNegocio.fechaCO(cuandoPago(p));
    if (k !== grupo) {
      const nombre = k === P.hoy.fDesde ? 'Hoy' : k === P.ayer.fDesde ? 'Ayer' : F_DIA.format(cuandoPago(p));
      html += `${grupo ? '</div>' : ''}<div class="grupo con-total"><span>${esc(nombre)}</span><span>${porDia[k].n} ${porDia[k].n === 1 ? 'venta' : 'ventas'} · ${fmtCOP(porDia[k].v)}</span></div><div class="card-list ventas">`;
      grupo = k;
    }
    html += ventaCard(p, tk);
  }
  return { total: filas.length, html: `${html}</div>${botonMas(filas.length - n, n)}` };
}

function ventaCard(p, tk) {
    const prod = p.producto || 'helados';
    const guia = prod === 'guias' ? (p.guia || (store.getLead(p.phone) || {}).guia) : null;
    const o = origenTexto(p);
    const a = accesos.completoDe(p.phone, prod);
    const aprob = p.status === 'POR_ACREDITAR' ? ['warn', '🕐 OXXO · pendiente de acreditación'] : p.paymentMethod === 'OXXO' ? ['ok', '✅ OXXO · acreditado'] : p.aprobadoPor === 'ia_leona_auto' ? ['ok', '🦁 IA Leona'] : (p.aprobadoPor && p.aprobadoPor.startsWith('banco_')) ? ['info', '💰 ' + p.aprobadoPor.replace('banco_', '').toUpperCase()] : ['warn', p.aprobadoPor || 'Operador'];
    return `
      <div class="card venta">
        <div class="venta-top">
          ${p.comprobanteUrl ? `<a href="${esc(conToken(p.comprobanteUrl, tk))}" target="_blank" class="venta-img"><img src="${esc(conToken(p.comprobanteUrl, tk))}" alt="Comprobante" loading="lazy"></a>` : '<div class="venta-img vacia">🧾</div>'}
          <div class="venta-main">
            <div class="fila-top"><a class="tel" href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}">+${esc(p.phone)}</a><b class="monto">${fmtCOP(p.amount)}${p.montoMxn ? `<small class="mxn">$${esc(p.montoMxn)} MXN</small>` : ''}</b></div>
            <div class="chips"><span class="tag">${paises.deTelefono(p.phone).bandera} ${esc(paises.deTelefono(p.phone).nombre)}</span>${chipProducto(prod, guia ? tituloGuia(guia) : '')}<span class="tag ${aprob[0]}">${esc(aprob[1])}</span></div>
            <div class="meta">${fechaHora(cuandoPago(p))} · ${esc(o.canal)}${o.detalle ? ` · ${esc(o.detalle)}` : ''} · Ref <code>${esc(p.reference || (p.status === 'POR_ACREDITAR' ? p.ticket || 'ticket' : 'MANUAL-OK'))}</code></div>
          </div>
        </div>
        <div class="venta-acc">
          ${a ? `
            <div class="meta">🔑 ${a.vistas || 0} visitas · ${a.descargas || 0} descargas${a.bytes ? ` · ${a.bytes >= 1e9 ? (a.bytes / 1e9).toFixed(2) + ' GB' : Math.round(a.bytes / 1e6) + ' MB'}` : ''}${a.dia && a.dia.fecha === accesos.hoyCO() && a.dia.bytes ? ` (hoy ${Math.round(a.dia.bytes / 1e6)} MB)` : ''}</div>
            <div class="btn-row">
              <form method="POST" action="/api/accesos/reenviar?token=${esc(tk)}"><input type="hidden" name="phone" value="${esc(p.phone)}"><input type="hidden" name="producto" value="${esc(prod)}"><button class="btn btn-ghost btn-sm">📤 Reenviar enlace</button></form>
              <form method="POST" action="/api/accesos/${esc(a.token)}/desactivar?token=${esc(tk)}" onsubmit="return confirm('¿Desactivar este enlace? El cliente ya no podrá descargar con él (se le puede reenviar uno nuevo).');"><button class="btn btn-ghost btn-sm">⛔ Desactivar</button></form>
              <a href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}" class="btn btn-ghost btn-sm">💬 Chat</a>
            </div>` : `
            <div class="btn-row"><span class="meta">Sin enlace personal</span><a href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}" class="btn btn-ghost btn-sm">💬 Chat</a></div>`}
          <details class="mini">
            <summary>✏️ Corregir producto</summary>
            <form method="POST" action="/api/pedidos/${esc(p.id)}/producto?token=${esc(tk)}" class="form-inline" onsubmit="return confirm('¿Cambiar el producto de esta venta y enviarle al cliente el enlace del producto correcto?');">
              <select name="producto">
                ${Object.keys(productCatalog.PRODUCTOS).map(id => `<option value="${esc(id)}" ${id === prod ? 'selected' : ''}>${productCatalog.infoProducto(id).emoji} ${esc(productCatalog.infoProducto(id).etiqueta)}</option>`).join('')}
              </select>
              <input type="hidden" name="reenviar" value="1">
              <button class="btn btn-ghost btn-sm">Corregir y reenviar</button>
            </form>
          </details>
        </div>
      </div>`;
}


// --- Pestañas ---------------------------------------------------------------
function seccionResumen(D, pautas) {
  const { tk, pendientes, oxxos, sinAtender, piden, esperan } = D;
  const metricas = store.metricas();
  let resumen = null;
  try { resumen = resumenNegocio.calcular(pautas || {}); } catch (e) { console.error('[PANEL] Error calculando el resumen:', e); }
  return `
      ${pendientes.length || oxxos.length || sinAtender || piden.length || esperan.length ? `
      <div class="alertas">
        ${pendientes.length ? `<a href="#pendientes" class="alerta warn" data-ir="pendientes"><span>💸 ${pendientes.length} ${pendientes.length === 1 ? 'pago' : 'pagos'} por verificar</span><span>Revisar →</span></a>` : ''}
        ${oxxos.length ? `<a href="#pendientes" class="alerta info" data-ir="pendientes"><span>🏪 ${oxxos.length} ${oxxos.length === 1 ? 'pago de OXXO pendiente' : 'pagos de OXXO pendientes'} de acreditación</span><span>Ver →</span></a>` : ''}
        ${esperan.slice(0, 4).map(x => `<a href="/panel/chat?id=${esc(x.tel)}&token=${esc(tk)}" class="alerta warn"><span>🙋 ${esc(x.c.perfil?.nombre || '+' + x.tel)} espera que le escribas</span><span>Atender →</span></a>`).join('')}
        ${esperan.length > 4 ? `<a href="#chats" class="alerta warn" data-ir="chats"><span>🙋 Y ${esperan.length - 4} más esperan que les escribas</span><span>Ver →</span></a>` : ''}
        ${piden.length ? `<a href="/panel/chat?id=${esc(piden[0].tel)}&token=${esc(tk)}" class="alerta warn"><span>🛍️ ${piden.length} ${piden.length === 1 ? 'cliente quiere' : 'clientes quieren'} un combo</span><span>Atender →</span></a>` : ''}
        ${sinAtender ? `<a href="#chats" class="alerta info" data-ir="chats"><span>💬 ${sinAtender} ${sinAtender === 1 ? 'chat' : 'chats'} con mensaje sin respuesta</span><span>Ver →</span></a>` : ''}
      </div>` : ''}
      <div class="alerta info invita" id="invitaAvisos" hidden><span>🔔 Recibe un aviso en este equipo con cada venta</span><button type="button" class="btn btn-green btn-sm" id="btnInvita">Activar</button><button type="button" class="cerrar" id="cierraInvita" aria-label="Cerrar">✕</button></div>
      ${resumen ? `
      <div class="seg" role="tablist">
        <button type="button" data-per="hoy">Hoy</button>
        <button type="button" data-per="ayer">Ayer</button>
        <button type="button" data-per="d7">7 días</button>
      </div>
      ${['hoy', 'ayer', 'd7'].map((k) => `<div class="per" data-per="${k}">${bloqueResumen(resumen[k], metricas, pendientes)}</div>`).join('')}
      ` : '<div class="vacio">No se pudo calcular el resumen (revisa los logs del servidor).</div>'}

      <h3 class="h3">Histórico</h3>
      <div class="kpi-grid">
        ${kpi('Recaudo total', fmtCOP(metricas.totalRecaudo), `${metricas.totalVentas} ventas`)}
        ${kpi('Leads totales', metricas.leadsTotales, `${metricas.leadsHoy} hoy`)}
        ${kpi('Cierre histórico', `${String(metricas.tasaCierre).replace('.', ',')} %`, 'ventas / leads')}
      </div>
    `;
}

function seccionPendientes(D) {
  const { tk, pendientes, oxxos } = D;
  return `
      <h2 class="titulo"><span>💸 Pagos por verificar</span><span class="tag ${pendientes.length ? 'warn' : 'ok'}">${pendientes.length}</span></h2>
      ${pendientes.length === 0 ? `
        <div class="vacio"><div style="font-size:2.2rem">🎉</div><b>No hay pagos pendientes</b><p class="meta" style="margin-top:4px">Todos los comprobantes ya fueron atendidos.</p></div>
      ` : `
        <div class="card-list">
          ${pendientes.map(p => {
            const lead = store.getLead(p.phone) || {};
            const prod = p.producto || lead.producto;
            const guia = prod === 'guias' ? (p.guia || lead.guia) : null;
            return `
            <div class="card pago">
              <div class="thumb" onclick="abrirZoom('${esc(conToken(p.comprobanteUrl || '', tk))}')">
                ${p.comprobanteUrl ? `<img src="${esc(conToken(p.comprobanteUrl, tk))}" alt="Comprobante" loading="lazy"><span class="lupa">🔍 Ampliar</span>` : '📷 Sin imagen adjunta'}
              </div>
              <div style="min-width:0">
                <div class="fila-top"><a class="tel" href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}">+${esc(p.phone)}</a><b class="monto">${p.montoMxn ? `$${esc(p.montoMxn)} MXN` : fmtCOP(p.amount)}</b></div>
                <div class="chips">${chipProducto(prod, guia ? tituloGuia(guia) : '')}<span class="tag warn">Revisar</span></div>
                <div class="meta" style="margin:6px 0 8px">Pedido <b>${esc(p.id)}</b> · ${hace(p.createdAt)}</div>
                <div class="ocr">
                  <b>Lectura automática (OCR)</b><br>
                  ${p.ocrData ? `
                    Banco: <b>${esc(p.ocrData.bank || 'Nequi / Bancolombia')}</b> · Monto leído: <b>${p.ocrData.moneda === 'MXN' ? `$${esc(p.ocrData.amount)} MXN` : fmtCOP(p.ocrData.amount || 10000)}</b>${p.ocrData.sender ? ` · De: <b>${esc(p.ocrData.sender)}</b>` : ''} · Ref: <b>${esc(p.ocrData.reference || 'Detectada')}</b>
                    ${p.ocrData.reason ? `<div class="meta" style="margin-top:4px">${esc(p.ocrData.reason)}</div>` : ''}
                  ` : '<i>El cliente anunció el pago o mandó una foto. Revisa la cuenta o la captura para confirmar el monto.</i>'}
                </div>
              </div>
              <div class="pago-acc">
                <form method="POST" action="/api/pedidos/${esc(p.id)}/aprobar?token=${esc(tk)}" class="full">
                  <button type="submit" class="btn btn-green">✅ Aprobar y entregar</button>
                </form>
                <a href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}" class="btn btn-ghost">💬 Ver chat</a>
                <form method="POST" action="/api/pedidos/${esc(p.id)}/descartar?token=${esc(tk)}" onsubmit="return confirm('¿Quitar este pedido de la lista? NO se enviará ningún mensaje al cliente.');">
                  <button type="submit" class="btn btn-ghost">✕ Descartar</button>
                </form>
                <form method="POST" action="/api/pedidos/${esc(p.id)}/rechazar?token=${esc(tk)}" class="full" onsubmit="return confirm('¿Rechazar este pago? Se enviará un mensaje por WhatsApp al cliente diciendo que no se validó la transferencia.');">
                  <button type="submit" class="btn btn-ghost" style="color:var(--red)">⚠️ Rechazar y avisar al cliente</button>
                </form>
              </div>
            </div>`;
          }).join('')}
        </div>
      `}
      ${oxxos.length ? `
      <h2 class="titulo" style="margin-top:22px"><span>🏪 OXXO pendientes de acreditación</span><span class="tag warn">${oxxos.length}</span></h2>
      <p class="meta" style="margin-bottom:10px">Ya mandaron el ticket y cuentan como venta del día en que pagaron. Si el ticket se ve completo y válido, la guía se entrega sola. Cuando Whop avise pasan a acreditados.</p>
      <div class="card-list">
        ${oxxos.map(p => {
          const t = p.pagadoAt || p.createdAt, tarde = Date.now() - t > 48 * 3600e3;
          return `
          <div class="card pago">
            <div class="thumb" onclick="abrirZoom('${esc(conToken(p.comprobanteUrl || '', tk))}')">
              ${p.comprobanteUrl ? `<img src="${esc(conToken(p.comprobanteUrl, tk))}" alt="Ticket de OXXO" loading="lazy"><span class="lupa">🔍 Ampliar</span>` : '📷 Ticket en el chat'}
            </div>
            <div style="min-width:0">
              <div class="fila-top"><a class="tel" href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}">+${esc(p.phone)}</a><b class="monto">$${esc(p.montoMxn)} MXN</b></div>
              <div class="chips">${chipProducto('guias', tituloGuia(p.guia))}<span class="tag ${tarde ? 'bad' : 'warn'}">${tarde ? 'Más de 2 días: revisar en Whop' : '🕐 Pendiente de acreditación'}</span><span class="tag ${p.entregadoAt ? 'ok' : ''}">${p.entregadoAt ? 'Guía entregada' : 'Guía sin entregar'}</span></div>
              <div class="meta" style="margin:6px 0 8px">Pagó ${fechaHora(t)} · ≈ ${fmtCOP(p.amount)}${p.dudas && !p.entregadoAt ? `<br><b>Por revisar:</b> ${esc(p.dudas)}` : ''}</div>
            </div>
            <div class="pago-acc">
              ${p.entregadoAt ? '' : `<form method="POST" action="/api/pedidos/${esc(p.id)}/entregar?token=${esc(tk)}" class="full" onsubmit="return confirm('¿Entregarle la guía ya, sin esperar a Whop? El pago sigue pendiente de acreditación.');">
                <button type="submit" class="btn btn-green">📦 Entregar la guía ya</button>
              </form>`}
              <form method="POST" action="/api/pedidos/${esc(p.id)}/aprobar?token=${esc(tk)}" class="full" onsubmit="return confirm('¿Ya viste el pago como Exitoso en Whop? Queda como acreditado.');">
                <button type="submit" class="btn btn-ghost">✅ Ya entró la plata</button>
              </form>
              <a href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}" class="btn btn-ghost">💬 Ver chat</a>
              <form method="POST" action="/api/pedidos/${esc(p.id)}/descartar?token=${esc(tk)}" onsubmit="return confirm('¿Este pago no entró? Deja de contar como venta. No se le escribe al cliente.');">
                <button type="submit" class="btn btn-ghost">✕ No entró</button>
              </form>
            </div>
          </div>`;
        }).join('')}
      </div>` : ''}
    `;
}

function seccionChats(D, _pautas, filtro = {}) {
  const { chatsLista } = D;
  const hoy0 = resumenNegocio.periodos().hoy.desde;
  const chatsHoy = chatsLista.filter((x) => x.cuando >= hoy0).length;
  const porAtender = chatsLista.filter((x) => esperaRespuesta(x.c) || esperaPersona(store.getLead(x.tel) || {}, x.c)).length;
  const porPais = contarPorPais(chatsLista.map((x) => x.tel));
  const cuenta = {};
  chatsLista.forEach((x) => { const p = (store.getLead(x.tel) || {}).producto || 'ninguno'; cuenta[p] = (cuenta[p] || 0) + 1; });
  const porProd = Object.entries(cuenta).filter(([id]) => id === 'ninguno' || productCatalog.PRODUCTOS[id]).sort((a, b) => b[1] - a[1]);
  return `
      <h2 class="titulo"><span>💬 Chats</span><span class="meta">${chatsLista.length} en total · ${chatsHoy} hoy</span></h2>
      <div class="buscador">
        <input type="search" id="chatSearch" placeholder="🔍 Buscar por teléfono, nombre o guía" autocomplete="off">
        <div class="filtros-prod" data-grupo="estado" style="margin-top:8px">
          <button type="button" data-valor="" class="on">Todos</button>
          <button type="button" data-valor="esperan">🙋 Por atender${porAtender ? ` ${porAtender}` : ''}</button>
          <button type="button" data-valor="cuentas">💳 Con cuentas</button>
          <button type="button" data-valor="pagaron">💰 Pagaron</button>
          <button type="button" data-valor="pausa">⏸️ En pausa</button>
        </div>
        <div class="dos-sel">
          <select id="fPais" aria-label="País"><option value="">🌎 Todos los países</option>${porPais.map((x) => `<option value="${x.codigo}">${x.bandera} ${esc(x.nombre)} (${x.n})</option>`).join('')}</select>
          <select id="fProd" aria-label="Producto"><option value="">Todos los productos</option>${porProd.map(([id, n]) => { const i = productCatalog.infoProducto(id); return `<option value="${esc(id)}">${id === 'ninguno' ? '❔ Sin identificar' : `${i.emoji} ${esc(i.etiqueta)}`} (${n})</option>`; }).join('')}</select>
        </div>
      </div>
      <div id="lista-chats">${listaChats(filtro, D).html}</div>
    `;
}

function seccionPedidos(D, _pautas, filtro = {}) {
  const { tk, confirmados } = D;
  const porPais = contarPorPais(confirmados.map((p) => p.phone));
  return `
      <h2 class="titulo"><span>📋 Ventas</span><a href="/api/pedidos/csv?token=${esc(tk)}" class="btn btn-ghost btn-sm">⬇️ CSV</a></h2>

      ${(() => {
        const R = store.resumenVentas();
        const prods = Object.keys(R.porProducto).sort((a, b) => R.porProducto[b].recaudo - R.porProducto[a].recaudo);
        return `
        <div class="meta" style="margin-bottom:8px">Histórico por producto</div>
        ${prods.length ? `<div class="resumen-prod">
          ${prods.map(k => {
            const v = R.porProducto[k];
            return `<div class="card rp" style="--c:${productCatalog.infoProducto(k).color}">
              ${chipProducto(k)}
              <b class="monto">${fmtCOP(v.recaudo)}</b>
              <div class="meta">${v.ventas} ventas · ${R.leadsPorProducto[k] || 0} chats${v.manuales ? ` · ${v.manuales} a mano` : ''}</div>
            </div>`;
          }).join('')}
        </div>` : '<div class="vacio">Sin ventas todavía.</div>'}

        ${R.porOrigen.length ? `
        <details class="mas card" style="margin-top:10px;padding:12px 14px">
          <summary><b>De dónde vino cada venta</b> <span class="meta">(${R.porOrigen.length})</span></summary>
          <div class="card-list" style="margin-top:10px">
            ${R.porOrigen.map(o => `<div class="fila-top" style="padding:6px 0;border-top:1px solid var(--border)"><span style="min-width:0">${chipProducto(o.producto)} <span class="meta">${esc(o.origen)}</span></span><b>${o.ventas} · ${fmtCOP(o.recaudo)}</b></div>`).join('')}
          </div>
        </details>` : ''}`;
      })()}

      ${(() => {
        const A = exportarChats.resumenPorAnuncio();
        const url = (anuncio, solo) => `/api/chats/exportar?anuncio=${encodeURIComponent(anuncio)}${solo ? '&solo=compradores' : ''}&token=${encodeURIComponent(tk)}`;
        return `
        <details class="mas card" style="margin-top:10px;padding:12px 14px">
          <summary><b>💬 Exportar chats por anuncio</b> <span class="meta">(${A.length})</span></summary>
          <p class="meta" style="margin:8px 0">Archivo de texto con el embudo y las conversaciones. Teléfonos con los últimos 4 dígitos y enlaces de acceso ocultos.</p>
          <a href="${esc(url('todos'))}" class="btn btn-ghost btn-sm">⬇️ Todos los chats</a>
          <div class="card-list" style="margin-top:10px">
            ${A.length === 0 ? '<div class="vacio">Sin conversaciones todavía.</div>' : A.map(g => `
              <div class="anuncio" style="border-top:1px solid var(--border)">
                <div class="t">${esc(g.anuncio)}</div>
                <div class="meta">${g.adId !== exportarChats.SIN_ANUNCIO ? `ID ${esc(g.adId)} · ` : ''}${g.conversaciones} chats · <b>${g.compradores}</b> compradores (${g.conversaciones ? Math.round((g.compradores / g.conversaciones) * 100) : 0} %) · ${fmtCOP(g.recaudo)}</div>
                <div class="btn-row" style="margin-top:6px">
                  <a href="${esc(url(g.adId))}" class="btn btn-ghost btn-sm">⬇️ Todos</a>
                  <a href="${esc(url(g.adId, true))}" class="btn btn-ghost btn-sm">⬇️ Compradores</a>
                </div>
              </div>`).join('')}
          </div>
        </details>`;
      })()}

      <h3 class="h3">Ventas día por día</h3>
      <div class="filtros-prod" data-grupo="paisVentas">
        <button type="button" data-valor="" class="on">🌎 Todos ${confirmados.length}</button>
        ${porPais.map((x) => `<button type="button" data-valor="${x.codigo}">${x.bandera} ${esc(x.nombre)} ${x.n}</button>`).join('')}
      </div>
      <div id="lista-ventas">${listaVentas(filtro).html}</div>
    `;
}

function seccionLedger(D) {
  const { tk, bankTxs, unclaimedTxs } = D;
  const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
  return `
      <h2 class="titulo"><span>💰 Banco · Nequi / Daviplata / Bre-B</span>
        <form method="POST" action="/api/payment-ledger/simulate?token=${esc(tk)}" style="margin:0">
          <button type="submit" class="btn btn-amber btn-sm">⚡ Simular pago Nequi ($10.000)</button>
        </form>
      </h2>

      <div class="kpi-grid" style="margin-top:0">
        ${kpi('Recibido en banco', fmtCOP(bankTxs.reduce((sum, t) => sum + (t.amount || 0), 0)), `${bankTxs.length} transacciones`)}
        ${kpi('Disponibles', unclaimedTxs.length, 'esperando comprobante', unclaimedTxs.length ? 'ok' : '')}
        ${kpi('Reclamados', bankTxs.filter(t => t.status === 'CLAIMED').length, 'entregados')}
      </div>

      <details class="mas card" style="margin-top:12px;padding:14px">
        <summary><b>➕ Registrar pago acreditado a mano</b></summary>
        <form method="POST" action="/api/payment-ledger/manual-add?token=${esc(tk)}" class="form-grid" style="margin-top:12px">
          <div>
            <label class="lbl">Banco</label>
            <select name="bank">
              <option value="NEQUI">Nequi</option>
              <option value="DAVIPLATA">Daviplata</option>
              <option value="LLAVE_BRE_B">Llave / Bre-B</option>
              <option value="BANCOLOMBIA">Bancolombia</option>
            </select>
          </div>
          <div><label class="lbl">Monto (pesos)</label><input type="number" name="amount" value="10000" inputmode="numeric"></div>
          <div><label class="lbl">Referencia</label><input type="text" name="reference" placeholder="Ej: M1234567" required></div>
          <div><label class="lbl">Remitente</label><input type="text" name="sender" placeholder="Nombre del cliente"></div>
          <button type="submit" class="btn btn-green">Acreditar</button>
        </form>
      </details>

      <h3 class="h3">Transacciones</h3>
      ${bankTxs.length === 0 ? '<div class="vacio">No hay transacciones registradas. Puedes simular una o conectar el webhook (MacroDroid / Gmail).</div>' : `
      <div class="card-list">
        ${bankTxs.map(t => `
          <div class="card tx">
            <div class="tx-main">
              <div class="chips" style="margin:0"><span class="tag ${t.bank === 'NEQUI' ? 'ok' : t.bank === 'DAVIPLATA' ? 'warn' : 'info'}">${esc(t.bank)}</span><span class="tag ${t.status === 'UNCLAIMED' ? 'ok' : 'info'}">${t.status === 'UNCLAIMED' ? 'Disponible' : 'Reclamado'}</span></div>
              <div class="meta" style="margin-top:6px">${fechaHora(t.timestamp)} · Ref <code>${esc(t.reference)}</code> · ${esc(t.sender || 'Cliente')}</div>
              ${t.claimedByPhone ? `<div class="meta">Reclamado por <a href="/panel/chat?id=${esc(t.claimedByPhone)}&token=${esc(tk)}">+${esc(t.claimedByPhone)}</a></div>` : ''}
            </div>
            <b class="monto t-ok">${fmtCOP(t.amount)}</b>
          </div>`).join('')}
      </div>`}

      <details class="mas card" style="margin-top:14px;padding:14px">
        <summary><b>🔗 Cómo conectar la verificación automática</b></summary>
        <p class="meta" style="margin:10px 0">Cualquier notificación de pago puede enviarse a este webhook protegido:</p>
        <div class="codigo">POST ${esc(host)}/api/payment-notification<br>Header: x-api-key: (valor de PAYMENT_WEBHOOK_KEY en Render)<br>Body JSON: { "text": "{notificación_del_celular}" }</div>
        <div class="card-list" style="margin-top:10px;font-size:.84rem">
          <div><b>Opción 1 · MacroDroid (Android), método principal.</b> Nequi y Daviplata solo avisan con notificación en el celular. Disparador: notificación de Nequi/Daviplata → acción: solicitud HTTP POST a la URL de arriba con el texto.</div>
          <div><b>Opción 2 · Bancolombia / pasarelas con correo.</b> Google Apps Script escucha los correos de transferencia y hace el POST. O valida en 1 toque desde <a href="#pendientes" data-ir="pendientes">Pagos</a>.</div>
        </div>
      </details>
    `;
}

function seccionConfig(D) {
  const { tk, settings, bankTxs, unclaimedTxs, confirmados } = D;
  const metricas = { discoPersistente: store.esDiscoPersistente(), rutaDisco: store.dataDir() };
  const av = avisosCel.resumen();
  const avisosN = av.equipos.length;
  return `
      <h2 class="titulo"><span>⚙️ Más</span></h2>
      <div class="menu-mas">
        <a href="#mexico" class="card" data-ir="mexico">🇲🇽 Cuentas de México<span>Lo que llegó y lo que falta mover</span></a>
        <a href="#ledger" class="card" data-ir="ledger">💰 Banco<span>${bankTxs.length} transacciones${unclaimedTxs.length ? ` · ${unclaimedTxs.length} disponibles` : ''}</span></a>
        <a href="/api/pedidos/csv?token=${esc(tk)}" class="card">⬇️ Ventas CSV<span>Todas las ventas</span></a>
        <a href="/api/chats/exportar?anuncio=todos&token=${esc(tk)}" class="card">💬 Exportar chats<span>Texto anonimizado</span></a>
        <a href="#pedidos" class="card" data-ir="pedidos">📋 Ventas<span>${confirmados.length} confirmadas</span></a>
      </div>

      <h3 class="h3" id="avisos">🔔 Avisos al celular</h3>
      <div class="card avisos-caja">
        <p class="meta" id="avisosEstado">Te llega una notificación cuando entra una venta, aunque el panel esté cerrado.</p>
        <div class="btn-row">
          <button type="button" class="btn btn-green" id="btnAvisos">🔔 Activar en este equipo</button>
          <button type="button" class="btn btn-ghost" id="btnProbar" ${avisosN ? '' : 'hidden'}>Mandar una prueba</button>
        </div>
        <div class="avisos-tipos">${Object.entries(av.nombres).map(([k, n]) => `<label><input type="checkbox" data-aviso="${k}" ${av.tipos[k] === false ? '' : 'checked'}> ${esc(n)}</label>`).join('')}</div>
        <div class="meta">${avisosN ? `${avisosN === 1 ? 'Los recibe' : 'Los reciben'}: ${av.equipos.map((e) => `${esc(e.equipo || 'un equipo')}${e.error ? ' (⚠️ el último no salió)' : ''}`).join(', ')}.` : 'Ningún equipo los recibe todavía.'}</div>
      </div>

      <h3 class="h3">🩺 Diagnóstico de Render <small>solo dice si cada clave existe</small></h3>
      <div class="diag">${diagnostico().map(d => `<div class="${d.ok ? '' : (d.grave ? 'mal' : '')}"><span>${d.ok ? '✅' : (d.grave ? '❌' : '⚠️')}</span><span><b>${esc(d.nombre)}</b><br><span class="meta">${esc(d.que)}</span></span></div>`).join('')}</div>
      <div class="meta" style="margin-top:8px">💾 ${metricas.discoPersistente ? 'Disco persistente activo (' + esc(metricas.rutaDisco) + ')' : 'Disco local efímero (configura DATA_DIR o /var/data)'} · El panel se actualiza solo cada 30 s (nunca mientras escribes)</div>

      <h3 class="h3">Configuración del bot</h3>
      <form method="POST" action="/api/settings?token=${esc(tk)}" class="card" style="padding:16px">
        <label style="display:flex;gap:12px;align-items:flex-start;background:var(--green-bg);border-radius:12px;padding:12px;margin-bottom:16px;cursor:pointer">
          <input type="checkbox" name="modoAutoEntregaLeona" value="1" ${settings.modoAutoEntregaLeona !== false ? 'checked' : ''} style="margin-top:2px">
          <span><b>🦁 Auto-entrega con IA (Leona)</b><br><span class="meta">La IA lee la captura de Nequi/Daviplata, revisa que la referencia no esté usada y entrega el acceso en segundos.</span></span>
        </label>
        <div class="form-grid">
          <div><label class="lbl">Número Nequi</label><input type="text" name="nequiNumero" value="${esc(settings.nequiNumero)}" inputmode="tel"></div>
          <div><label class="lbl">Titular de la cuenta</label><input type="text" name="nequiTitular" value="${esc(settings.nequiTitular)}"></div>
          <div><label class="lbl">Número Daviplata</label><input type="text" name="daviplataNumero" value="${esc(settings.daviplataNumero)}" inputmode="tel"></div>
          <div><label class="lbl">Llave / Bre-B / Transfiya</label><input type="text" name="llaveNumero" value="${esc(settings.llaveNumero || settings.nequiNumero)}"></div>
          ${settings.clabeAviso ? `<div style="grid-column:1/-1;color:#b42318;font-weight:600">⚠️ ${esc(settings.clabeAviso)}</div>` : ''}
          <div><label class="lbl">🇲🇽 CLABE de México 1 (Littio, 18 números)</label><input type="text" name="clabeMx" value="${esc(settings.clabeMx || '')}" inputmode="numeric" autocomplete="off" placeholder="Vacía = solo link de pago"></div>
          <div><label class="lbl">🇲🇽 CLABE de México 2 (Morse, 18 números)</label><input type="text" name="clabeMx2" value="${esc(settings.clabeMx2 || '')}" inputmode="numeric" autocomplete="off" placeholder="Vacía = solo la primera"></div>
          ${[3, 4].map((i) => `<div><label class="lbl">🇲🇽 CLABE de México ${i} (18 números)</label><input type="text" name="clabeMx${i}" value="${esc(settings['clabeMx' + i] || '')}" inputmode="numeric" autocomplete="off" placeholder="Opcional"></div><div><label class="lbl">🇲🇽 Titular de la CLABE ${i}</label><input type="text" name="clabeTitularMx${i}" value="${esc(settings['clabeTitularMx' + i] || '')}" autocomplete="off" placeholder="Vacío = el mismo de las otras"></div>`).join('')}
          <div><label class="lbl">🇲🇽 ¿Cuál CLABE reciben los clientes?</label><select name="clabeTurno">${[['turnar', 'Turnar todas'], ['sin1', 'Turnar todas menos la 1'], ['1', 'Solo la 1'], ['2', 'Solo la 2'], ['3', 'Solo la 3'], ['4', 'Solo la 4']].map(([v, t]) => `<option value="${v}"${(settings.clabeTurno || 'turnar') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
          <div><label class="lbl">🇲🇽 Titular de las CLABE 1 y 2</label><input type="text" name="clabeTitularMx" value="${esc(settings.clabeTitularMx || settings.nequiTitular || '')}"></div>
          <div><label class="lbl">🇲🇽 OXXO y 🇵🇪 Yape con un botón: correo para el código</label><input type="email" name="oxxoCorreo" value="${esc(settings.oxxoCorreo || '')}" autocomplete="off" placeholder="Vacío = apagado"></div>
          <div><label class="lbl">🇲🇽 OXXO: dirección en México (calle | colonia | ciudad | estado | código postal)</label><input type="text" name="oxxoDireccion" value="${esc(settings.oxxoDireccion || '')}" autocomplete="off" placeholder="Opcional"></div>
          <div><label class="lbl">🇵🇪 Yape a tu Nequi: departamento</label><input type="text" name="yapeNequiDepto" value="${esc(settings.yapeNequiDepto || '')}" autocomplete="off" placeholder="Vacío = apagado"></div>
          <div><label class="lbl">🇵🇪 Yape a tu Nequi: nombre completo (como sale en Nequi)</label><input type="text" name="yapeNequiNombre" value="${esc(settings.yapeNequiNombre || '')}" autocomplete="off" placeholder="${esc(settings.nequiTitular || '')}"></div>
          <div><label class="lbl">🇵🇪 QR de Perú: nombre y apellido del titular</label><input type="text" name="peNombre" value="${esc(settings.peNombre || '')}" autocomplete="off" placeholder="Como sale en el documento"></div>
          <div><label class="lbl">🇵🇪 QR de Perú: tipo de documento</label><select name="peTipoDoc">${[['PASS', 'Pasaporte'], ['DNI', 'DNI'], ['CE', 'Carné de extranjería'], ['RUC', 'RUC']].map(([k, t]) => `<option value="${k}"${(settings.peTipoDoc || 'PASS') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
          <div><label class="lbl">🇵🇪 QR de Perú: número del documento</label><input type="text" name="peDocumento" value="${esc(settings.peDocumento || '')}" autocomplete="off" autocapitalize="characters"></div>
          <div><label class="lbl">🇵🇪 QR de Perú: correo</label><input type="email" name="peCorreo" value="${esc(settings.peCorreo || '')}" autocomplete="off"></div>
          <div><label class="lbl">PayPal: ID de comercio (13 letras y números)</label><input type="text" name="paypalComercio" value="${esc(settings.paypalComercio || '')}" autocomplete="off" autocapitalize="characters" placeholder="Vacío = sin PayPal"></div>
          <div><label class="lbl">Línea de WhatsApp (bot)</label><input type="text" name="botWhatsApp" value="${esc(settings.botWhatsApp)}" inputmode="tel"></div>
          <div><label class="lbl">Producto si no viene de un anuncio</label>
            <select name="productoPorDefecto">
              ${Object.keys(productCatalog.PRODUCTOS).map((k) => `<option value="${esc(k)}" ${settings.productoPorDefecto === k ? 'selected' : ''}>${esc(productCatalog.infoProducto(k).etiqueta)}</option>`).join('')}
            </select>
          </div>
          <div><label class="lbl">Precio oferta · moldes y postres</label><input type="number" name="precioOferta" value="${esc(settings.precioOferta)}" inputmode="numeric"></div>
          <div><label class="lbl">Precio con descuento · moldes y postres</label><input type="number" name="precioDescuento" value="${esc(settings.precioDescuento || 8000)}" inputmode="numeric"></div>
        </div>
        <details class="mini" style="margin-top:12px">
          <summary>Enlaces de Google Drive (packs viejos)</summary>
          <div class="form-grid" style="margin-top:8px">
            <div><label class="lbl">Drive · postres y helados</label><input type="text" name="driveLink" value="${esc(settings.driveLink)}"></div>
            <div><label class="lbl">Drive · moldes de costura</label><input type="text" name="driveLinkMoldes" value="${esc(settings.driveLinkMoldes || '')}" placeholder="https://drive.google.com/drive/folders/..."></div>
          <div><label class="lbl">Drive · moldes Plan Taller Master (aporte)</label><input type="text" name="driveLinkMoldesMaster" value="${esc(settings.driveLinkMoldesMaster || '')}" placeholder="https://drive.google.com/drive/folders/..."></div>
            <div><label class="lbl">Drive · muebles en melamina</label><input type="text" name="driveLinkMuebles" value="${esc(settings.driveLinkMuebles || '')}" placeholder="https://drive.google.com/drive/folders/..."></div>
          </div>
        </details>
        <button type="submit" class="btn btn-green" style="margin-top:16px;width:100%">💾 Guardar cambios</button>
      </form>
    `;
}

const SECCIONES = { resumen: seccionResumen, pendientes: seccionPendientes, chats: seccionChats, pedidos: seccionPedidos, ledger: seccionLedger, config: seccionConfig, mexico: (D) => require('./cuentasMx').html({ esc, tk: D.tk }) };

// Cambia con cada publicación: la página que quedó abierta en el celular se actualiza sola
const VERSION = require('crypto').createHash('md5').update(GUION + ESTILOS).digest('hex').slice(0, 8);

// Una pestaña suelta: la pide la página al abrirla y cada 30 s mientras está a la vista
function parte(nombre, { pautas = {}, filtro = {} } = {}) {
  if (nombre === 'lista-chats' || nombre === 'lista-ventas') {
    const D = filtro.cnt ? datosBase() : null;
    return { ...(nombre === 'lista-chats' ? listaChats(filtro, D) : listaVentas(filtro)), ...(D ? { contadores: contadores(D) } : {}) };
  }
  if (!Object.prototype.hasOwnProperty.call(SECCIONES, nombre)) return null;
  const D = datosBase();
  return { v: VERSION, html: SECCIONES[nombre](D, pautas, filtro), contadores: contadores(D), pautaPendiente: nombre === 'resumen' && pautaPendiente(pautas) };
}

// ligero: solo el resumen; las demás pestañas las trae la página. Sin ligero sale todo junto (lo usan las pruebas).
function render(aviso = '', opciones = {}) {
  const { pautas = {}, ligero = false } = opciones || {};
  const D = datosBase();
  const { tk, settings } = D;
  const C = contadores(D);
  const numBot = numeroDelBot() || 'Línea de WhatsApp sin configurar (BOT_WHATSAPP en Render)';
  const cnt = (id, clase = '') => `<span class="cnt ${clase}" data-cnt="${id}" ${C[id] ? '' : 'hidden'}>${C[id]}</span>`;
  const seccion = (id) => {
    const vacia = ligero && id !== 'resumen';
    return `<section id="sec-${id}" class="tab-sec${id === 'resumen' ? ' on' : ''}"${vacia ? ' data-vacia="1"' : ''}>${vacia ? '<div class="esqueleto"><i></i><i></i><i></i><i></i></div>' : SECCIONES[id](D, pautas)}</section>`;
  };
  const datosPagina = JSON.stringify({ tk, v: VERSION, vapid: avisosCel.resumen().publica, pautaPendiente: pautaPendiente(pautas) }).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f4f6fb" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0b0f17" media="(prefers-color-scheme: dark)">
  <meta name="referrer" content="same-origin">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Novika">
  <link rel="manifest" href="/panel/app.webmanifest?token=${encodeURIComponent(tk)}">
  <link rel="apple-touch-icon" href="/panel-icono-180.png?v=2">
  <link rel="icon" type="image/png" href="/panel-icono-192.png?v=2">
  <title>Novika · Panel</title>
  <style>${ESTILOS}</style>
</head>
<body>

  <header>
    <div class="hdr">
      <div class="brand">
        <img class="logo" src="/panel-icono-192.png?v=2" alt="" width="34" height="34">
        <span>Novika<small>${esc(numBot)} · <span id="alDia">al día</span></small></span>
      </div>
      <div class="hdr-acc">
        <form method="POST" action="/api/settings/toggle-leona?token=${esc(tk)}" style="margin:0" onsubmit="return confirm('¿Cambiar la auto-entrega con IA (Leona)?');">
          <button type="submit" class="pill-leona ${settings.modoAutoEntregaLeona !== false ? 'on' : ''}" title="Auto-entrega con IA: aprueba comprobantes y entrega sola">
            🦁 ${settings.modoAutoEntregaLeona !== false ? 'Auto' : 'Manual'}
          </button>
        </form>
        <button type="button" class="icon-btn" id="btnRecargar" title="Actualizar" aria-label="Actualizar">↻</button>
      </div>
    </div>
    <nav class="tabs" id="tabNav">
      <a href="#resumen">📊 Resumen</a>
      <a href="#pendientes">💸 Pagos ${cnt('pendientes')}</a>
      <a href="#chats">💬 Chats ${cnt('chats', 'gris')}</a>
      <a href="#pedidos">📋 Ventas ${cnt('ventas', 'gris')}</a>
      <a href="#mexico">🇲🇽 México</a>
      <a href="#ledger">💰 Banco ${cnt('banco', 'verde')}</a>
      <a href="#config">⚙️ Más</a>
    </nav>
  </header>

  <div class="container">
    ${aviso ? `<div class="aviso" id="avisoArriba">${esc(aviso)}</div>` : ''}
    ${Object.keys(SECCIONES).map(seccion).join('\n    ')}
  </div>

  <!-- Barra inferior (móvil) -->
  <nav class="bottom-nav" id="bottomNav">
    <a href="#resumen" class="bn" data-tabs="resumen"><span class="ico">📊</span>Resumen</a>
    <a href="#pendientes" class="bn" data-tabs="pendientes"><span class="ico">💸</span>Pagos${cnt('pendientes')}</a>
    <a href="#chats" class="bn" data-tabs="chats"><span class="ico">💬</span>Chats${cnt('sinAtender', 'azul')}</a>
    <a href="#pedidos" class="bn" data-tabs="pedidos"><span class="ico">📋</span>Ventas</a>
    <a href="#config" class="bn" data-tabs="config ledger mexico"><span class="ico">⚙️</span>Más</a>
  </nav>

  <div class="modal" id="modalZoom" onclick="cerrarZoom()">
    <span class="modal-close">&times;</span>
    <img id="modalImg" src="" alt="Comprobante">
  </div>

  <script>window.PANEL = ${datosPagina};</script>
  <script>${GUION}</script>
</body>
</html>`;
}

function renderFilaChat({ tel, c, msgs, cuando }, tk) {
  const lead = store.getLead(tel) || {};
  const info = productCatalog.infoProducto(lead.producto);
  const ultimo = msgs.length ? msgs[msgs.length - 1] : null;
  const texto = ultimo ? ultimo.text || (ultimo.type === 'image' ? '📷 [Comprobante/Imagen]' : 'Archivo') : 'Sin mensajes';
  const quien = ultimo && ultimo.from !== 'cliente' ? (ultimo.from === 'operador' ? 'Tú: ' : 'Bot: ') : '';
  const nombre = c.perfil?.nombre || c.perfil?.username || `+${tel}`;
  const sinResponder = esperaRespuesta(c);
  const guia = lead.producto === 'guias' && lead.guia ? tituloGuia(lead.guia) : '';

  return `
    <a href="/panel/chat?id=${esc(tel)}&token=${esc(tk)}" class="chat-row" data-prod="${esc(info.id || 'ninguno')}">
      <div class="avatar" style="--c:${info.color}">${sinDefinir(lead) ? '❓' : info.emoji}</div>
      <div class="chat-main">
        <div class="r1"><b>${sinResponder ? '<span class="nuevo-dot"></span>' : ''}<span class="bandera">${paises.deTelefono(tel).bandera}</span>${esc(nombre)}</b><span title="${fechaHora(cuando)}">${Date.now() - cuando < 12 * 3600e3 ? horaCorta(cuando) : hace(cuando)}</span></div>
        <div class="r2">${esc(quien + texto)}</div>
        <div class="r3">
          ${sinDefinir(lead) ? '<span class="tag warn">❓ Sin definir</span>' : chipProducto(lead.producto, guia)}
          ${lead.status === 'PAGADO' ? '<span class="tag ok">💰 Pagó</span>' : ''}
          ${lead.status === 'ESPERA_PAGO' ? '<span class="tag warn">Datos de pago</span>' : ''}
          ${lead.muestraEnviada && lead.status !== 'PAGADO' ? '<span class="tag">📄 Muestra</span>' : ''}
          ${lead.prueba && lead.status !== 'PAGADO' ? '<span class="tag warn">🤝 En prueba</span>' : ''}
          ${esperaPersona(lead, c) ? '<span class="tag warn">🙋 Espera que le escribas</span>' : ''}
          ${c.pausado ? '<span class="tag warn">⏸️ Silenciado</span>' : ''}
        </div>
      </div>
    </a>
  `;
}

module.exports = {
  render,
  panelToken,
  cargarPauta,
  parte
};
