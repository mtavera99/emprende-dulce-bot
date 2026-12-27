const store = require('./store');
const paymentVerifier = require('./paymentVerifier');
const productCatalog = require('./productCatalog');
const accesos = require('./accesos');
const exportarChats = require('./exportarChats');
const saldoIA = require('./saldo-ia');
const resumenNegocio = require('./resumenNegocio');
const pautaMeta = require('./pautaMeta');
const catalogoGuias = require('./guias/catalogo');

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

function fechaHora(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function horaCorta(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function conToken(url, tk) {
  if (!url || !String(url).startsWith('/panel/media/')) return url;
  return `${url}?token=${encodeURIComponent(tk)}`;
}

function origenTexto(p) {
  const o = p.origen || store.origenDeLead(store.getLead(p.phone));
  return { canal: o.canal || 'Directo / sin dato', detalle: o.detalle || '' };
}

// ---------------------------------------------------------------------------
// Pauta de Meta para los 3 períodos. Nunca frena el panel más de ~3,5 s:
// si Meta tarda, se muestra lo que haya en caché y se avisa "cargando".
// ---------------------------------------------------------------------------
async function cargarPauta(esperaMs = 3500) {
  try {
    if (!pautaMeta.conectada()) return {};
    const P = resumenNegocio.periodos();
    const ids = Object.keys(P);
    const todas = Promise.all(ids.map((k) => pautaMeta.obtener(P[k].fDesde, P[k].fHasta)));
    const r = await Promise.race([todas, new Promise((ok) => setTimeout(() => ok(null), esperaMs))]);
    const out = {};
    ids.forEach((k, i) => {
      out[k] = r ? r[i] : (pautaMeta.enCache(P[k].fDesde, P[k].fHasta) || { conectada: true, filas: [], total: 0, cargando: true });
    });
    return out;
  } catch (e) {
    console.warn('[PANEL] Pauta no disponible:', e.message);
    return {};
  }
}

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
  if (!p.at) return `<div class="nota"><span class="dot warn"></span><span><b>Pauta: cargando…</b> Meta está tardando; aparece al recargar.</span></div>`;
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
      ${conPauta ? kpi('Libre (ventas − pauta)', fmtLibre(libreDe(T)), `${fmtCOP(T.recaudo)} vendidos − ${fmtCOP(T.pauta)} de pauta`, libreDe(T) >= 0 ? 'ok' : 'bad') : ''}
      ${conPauta ? kpi('Costo por venta', T.costoVenta ? fmtCOP(T.costoVenta) : '—', T.ventas ? `${T.ventas} ventas` : 'sin ventas', '') : ''}
      ${conPauta ? kpi('Pauta gastada', fmtCOP(T.pauta), `ROAS ${fmtRoas(T.roas)}`, T.roas != null && T.roas < 1 ? 'bad' : '') : ''}
    </div>

    ${estadoPauta(R)}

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

function render(aviso = '', opciones = {}) {
  const tk = panelToken();
  const numBot = numeroDelBot() || 'Línea de WhatsApp sin configurar (BOT_WHATSAPP en Render)';
  const metricas = store.metricas();
  const pendientes = store.pedidosPendientes();
  const oxxos = require('./oxxo').lista();
  const cuandoPago = (p) => p.verifiedAt || p.pagadoAt || p.createdAt || 0;
  const confirmados = oxxos.length ? [...store.pedidosVerificados(), ...oxxos].sort((a, b) => cuandoPago(b) - cuandoPago(a)) : store.pedidosVerificados();
  const convs = store.todasLasConversaciones();
  const settings = store.getSettings();
  const bankTxs = paymentVerifier.getAllTransactions();
  const unclaimedTxs = bankTxs.filter(t => t.status === 'UNCLAIMED');

  let resumen = null;
  try {
    resumen = resumenNegocio.calcular(opciones.pautas || {});
  } catch (e) {
    console.error('[PANEL] Error calculando el resumen:', e);
  }

  // Lista de chats ordenada por último mensaje
  const chatsLista = Object.entries(convs)
    .filter(([tel]) => tel && tel !== 'undefined' && tel !== 'null' && !tel.startsWith('prueba-'))
    .map(([tel, c]) => {
      const msgs = c.messages || [];
      const ultimo = msgs.length ? msgs[msgs.length - 1] : null;
      return {
        tel,
        c,
        msgs,
        cuando: c.ultimoDelCliente || (ultimo && ultimo.timestamp) || 0
      };
    })
    .sort((a, b) => b.cuando - a.cuando);

  const { dia } = require('./fechas');
  const hoyBogota = dia(Date.now());
  const esHoy = (ms) => dia(ms) === hoyBogota;
  const chatsHoy = chatsLista.filter(x => esHoy(x.cuando));
  const chatsMasViejos = chatsLista.filter(x => !esHoy(x.cuando));
  const sinAtender = chatsLista.filter(x => esperaRespuesta(x.c)).length;
  // 16-dic: clientes que pidieron un combo (la IA los dejó en pausa para atención manual), últimas 48 h
  const piden = chatsLista.filter(x => { const l = store.getLead(x.tel) || {}; return l.pideCombo && Date.now() - l.pideCombo < 48 * 3600e3 && !x.c.atendido && !(l.pideComboAtendido > l.pideCombo); });

  const esperan = chatsLista.filter(x => esperaPersona(store.getLead(x.tel) || {}, x.c));

  const VENTAS_VISIBLES = 40;
  const ventaCard = (p) => {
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
            <div class="fila-top"><a class="tel" href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}">+${esc(p.phone)}</a><b class="monto">${fmtCOP(p.amount)}</b></div>
            <div class="chips">${chipProducto(prod, guia ? tituloGuia(guia) : '')}<span class="tag ${aprob[0]}">${esc(aprob[1])}</span></div>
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
  };

  const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f4f6fb" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0b0f17" media="(prefers-color-scheme: dark)">
  <title>Panel del bot · Productos digitales</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f4f6fb; --card: #ffffff; --card2: #f1f4f9; --border: #e2e8f0; --text: #0f172a; --muted: #64748b;
      --green: #059669; --green-bg: #d1fae5; --amber: #b45309; --amber-bg: #fef3c7; --red: #dc2626; --red-bg: #fee2e2;
      --blue: #2563eb; --blue-bg: #dbeafe; --violet: #7c3aed; --accent: #10b981; --on-accent: #052e1c;
      --shadow: 0 1px 2px rgba(15,23,42,.06), 0 4px 14px rgba(15,23,42,.05);
      --nav: rgba(255,255,255,.92); --input: #ffffff;
      --hero1: #0f766e; --hero2: #1e3a8a;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b0f17; --card: #141b27; --card2: #1a2333; --border: #253247; --text: #eef2f7; --muted: #94a3b8;
        --green: #34d399; --green-bg: rgba(52,211,153,.14); --amber: #fbbf24; --amber-bg: rgba(251,191,36,.14); --red: #f87171; --red-bg: rgba(248,113,113,.14);
        --blue: #60a5fa; --blue-bg: rgba(96,165,250,.14); --violet: #a78bfa; --accent: #34d399; --on-accent: #052e1c;
        --shadow: 0 1px 2px rgba(0,0,0,.3); --nav: rgba(13,19,29,.94); --input: #0b0f17;
        --hero1: #065f46; --hero2: #1e3a8a;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { -webkit-text-size-adjust: 100%; }
    body { font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; background: var(--bg); color: var(--text); overflow-x: hidden; padding-bottom: calc(84px + env(safe-area-inset-bottom, 0px)); }
    a { color: inherit; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .85em; background: var(--card2); padding: 1px 5px; border-radius: 5px; }
    small { font-weight: 500; color: var(--muted); font-size: .78em; }

    /* Encabezado */
    header { position: sticky; top: 0; z-index: 50; background: var(--nav); backdrop-filter: saturate(1.4) blur(14px); -webkit-backdrop-filter: saturate(1.4) blur(14px); border-bottom: 1px solid var(--border); padding: calc(10px + env(safe-area-inset-top, 0px)) 16px 10px; }
    .hdr { max-width: 1180px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .brand { font-weight: 800; font-size: 1.05rem; letter-spacing: -.01em; display: flex; align-items: center; gap: 8px; min-width: 0; }
    .brand .logo { width: 32px; height: 32px; border-radius: 10px; background: linear-gradient(135deg, var(--hero1), var(--hero2)); color: #fff; display: grid; place-items: center; font-size: 1rem; flex-shrink: 0; }
    .brand { flex: 1 1 auto; } .brand > * { min-width: 0; }
    .brand small { display: block; font-weight: 500; font-size: .72rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hdr-acc { display: flex; gap: 6px; align-items: center; flex-shrink: 0; }
    .icon-btn { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--border); background: var(--card); display: grid; place-items: center; font-size: 1.1rem; text-decoration: none; cursor: pointer; color: var(--text); }
    .pill-leona { height: 44px; border-radius: 12px; border: 1px solid var(--border); background: var(--card); color: var(--text); padding: 0 12px; font-weight: 700; font-size: .8rem; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .pill-leona.on { background: var(--green-bg); border-color: transparent; color: var(--green); }

    /* Pestañas (escritorio) */
    nav.tabs { max-width: 1180px; margin: 0 auto; display: none; gap: 6px; padding: 12px 16px 0; }
    nav.tabs a { display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px; border-radius: 10px; font-size: .88rem; font-weight: 600; text-decoration: none; color: var(--muted); }
    nav.tabs a:hover { background: var(--card2); color: var(--text); }
    nav.tabs a.active { background: var(--text); color: var(--bg); }
    .cnt { background: var(--red); color: #fff; font-size: .7rem; font-weight: 800; border-radius: 999px; padding: 1px 7px; }
    .cnt.gris { background: var(--card2); color: var(--muted); }

    /* Barra inferior (móvil) */
    .bottom-nav { position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; background: var(--nav); backdrop-filter: saturate(1.4) blur(14px); -webkit-backdrop-filter: saturate(1.4) blur(14px); border-top: 1px solid var(--border); display: flex; padding: 6px 6px calc(6px + env(safe-area-inset-bottom, 0px)); }
    .bn { flex: 1; min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; text-decoration: none; color: var(--muted); font-size: .7rem; font-weight: 700; border-radius: 12px; position: relative; }
    .bn .ico { font-size: 1.3rem; line-height: 1; }
    .bn.active { color: var(--text); background: var(--card2); }
    .bn .cnt { position: absolute; top: 2px; left: 52%; font-size: .62rem; padding: 0 5px; border: 2px solid var(--bg); }

    .container { max-width: 1180px; margin: 0 auto; padding: 14px 14px 24px; }
    .aviso { background: var(--green-bg); color: var(--green); border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; font-weight: 600; font-size: .9rem; }
    .tab-sec { display: none; }
    .tab-sec.on { display: block; animation: fade .18s ease; }
    @keyframes fade { from { opacity: .4; transform: translateY(4px); } to { opacity: 1; transform: none; } }

    h2.titulo { font-size: 1.35rem; font-weight: 800; letter-spacing: -.02em; margin: 4px 0 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .h3 { font-size: 1rem; font-weight: 800; margin: 22px 0 10px; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--shadow); }
    .vacio { background: var(--card); border: 1px dashed var(--border); border-radius: 16px; padding: 22px; text-align: center; color: var(--muted); font-size: .9rem; }
    .meta { font-size: .8rem; color: var(--muted); }

    /* Botones (mínimo 44 px de alto) */
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 10px 16px; border-radius: 12px; font-size: .9rem; font-weight: 700; text-decoration: none; cursor: pointer; border: 1px solid transparent; font-family: inherit; }
    .btn-green { background: var(--accent); color: var(--on-accent); }
    .btn-red { background: var(--red); color: #fff; }
    .btn-amber { background: var(--amber-bg); color: var(--amber); }
    .btn-ghost { background: var(--card2); color: var(--text); border-color: var(--border); }
    .btn-sm { min-height: 40px; padding: 8px 12px; font-size: .82rem; }
    .btn:active { transform: scale(.98); }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .btn-row form { margin: 0; }
    input, select, textarea { font: inherit; font-size: 16px; color: var(--text); background: var(--input); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; min-height: 44px; width: 100%; }
    input[type=checkbox] { width: 20px; height: 20px; min-height: 0; accent-color: var(--accent); }
    label.lbl { display: block; font-size: .75rem; font-weight: 700; color: var(--muted); margin-bottom: 6px; text-transform: uppercase; letter-spacing: .03em; }

    /* Selector de período */
    .seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); background: var(--card2); border: 1px solid var(--border); border-radius: 14px; padding: 4px; gap: 4px; position: sticky; top: calc(66px + env(safe-area-inset-top, 0px)); z-index: 20; }
    .seg button { min-height: 40px; border: 0; border-radius: 10px; background: transparent; color: var(--muted); font: inherit; font-weight: 800; font-size: .9rem; cursor: pointer; }
    .seg button.on { background: var(--card); color: var(--text); box-shadow: var(--shadow); }
    .per { display: none; margin-top: 12px; }
    .per.on { display: block; }

    /* Tarjeta principal */
    .hero { background: linear-gradient(135deg, var(--hero1), var(--hero2)); color: #fff; border-radius: 20px; padding: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; box-shadow: 0 8px 24px rgba(15,23,42,.18); }
    .hero-lbl { font-size: .78rem; font-weight: 700; opacity: .85; text-transform: uppercase; letter-spacing: .05em; }
    .hero-num { font-size: 2.3rem; font-weight: 900; letter-spacing: -.03em; line-height: 1.1; margin-top: 2px; }
    .hero-sub { font-size: .9rem; opacity: .9; margin-top: 2px; }
    .hero-oxxo { font-size: .8rem; margin-top: 6px; color: #fde68a; line-height: 1.35; }
    .hero-side { display: flex; gap: 8px; }
    .hero-side div { background: rgba(255,255,255,.14); border-radius: 12px; padding: 8px 12px; min-width: 84px; }
    .hero-side span { display: block; font-size: .7rem; font-weight: 700; opacity: .85; text-transform: uppercase; }
    .hero-side b { font-size: 1.15rem; }
    .hero .t-ok { color: #a7f3d0; } .hero .t-bad { color: #fecaca; }

    .kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
    .kpi { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 12px 14px; box-shadow: var(--shadow); min-width: 0; }
    .kpi-lbl { font-size: .72rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; }
    .kpi-num { font-size: 1.45rem; font-weight: 850; letter-spacing: -.02em; margin-top: 2px; overflow-wrap: anywhere; }
    .kpi-sub { font-size: .76rem; color: var(--muted); }
    .kpi.ok .kpi-num { color: var(--green); } .kpi.bad .kpi-num { color: var(--red); } .kpi.warn .kpi-num { color: var(--amber); }
    .t-ok { color: var(--green); } .t-bad { color: var(--red); }

    .nota { display: flex; gap: 10px; align-items: flex-start; margin-top: 12px; font-size: .82rem; color: var(--muted); background: var(--card2); border-radius: 12px; padding: 10px 12px; }
    .nota.mal { background: var(--red-bg); color: var(--red); }
    .dot { width: 9px; height: 9px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; background: var(--muted); }
    .dot.ok { background: var(--green); } .dot.warn { background: var(--amber); } .dot.bad { background: var(--red); }

    .embudo { padding: 14px; display: grid; gap: 12px; }
    .emb-top { display: flex; justify-content: space-between; font-size: .88rem; margin-bottom: 5px; }
    .bar { height: 10px; background: var(--card2); border-radius: 999px; overflow: hidden; }
    .bar div { height: 100%; border-radius: 999px; }

    .list-grid { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); }
    .list-grid > *, .kpi-grid > *, .card { min-width: 0; }
    html, body { max-width: 100%; overflow-x: clip; }
    .fila { padding: 12px 14px; border-left: 4px solid var(--c, var(--border)); }
    .fila.cero { border-left-color: var(--red); }
    .fila-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-width: 0; }
    .g-tit { font-weight: 750; min-width: 0; flex: 1 1 auto; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .fila-top .monto { flex: 0 0 auto; }
    .monto { font-size: 1.05rem; font-weight: 850; white-space: nowrap; }
    .stats { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 6px; font-size: .8rem; color: var(--muted); }
    .stats b { color: var(--text); }
    .stats b.t-ok { color: var(--green); } .stats b.t-bad { color: var(--red); }
    .tags, .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .tag { display: inline-flex; align-items: center; font-size: .72rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; background: var(--card2); color: var(--muted); white-space: nowrap; }
    .tag.ok { background: var(--green-bg); color: var(--green); } .tag.warn { background: var(--amber-bg); color: var(--amber); }
    .tag.bad { background: var(--red-bg); color: var(--red); } .tag.info { background: var(--blue-bg); color: var(--blue); }
    .chip-prod { display: inline-flex; align-items: center; gap: 6px; font-size: .74rem; font-weight: 750; padding: 3px 10px 3px 8px; border-radius: 999px; background: var(--card2); border: 1px solid var(--border); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    .chip-prod i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex-shrink: 0; }

    /* Alertas rápidas */
    .alertas { display: grid; gap: 8px; margin-bottom: 12px; }
    .alerta { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-radius: 14px; text-decoration: none; font-weight: 700; font-size: .9rem; min-height: 52px; }
    .alerta.warn { background: var(--amber-bg); color: var(--amber); }
    .alerta.info { background: var(--blue-bg); color: var(--blue); }

    /* Pagos por verificar */
    .pago { padding: 14px; display: grid; gap: 12px; position: relative; }
    .thumb { width: 100%; height: 200px; border-radius: 12px; overflow: hidden; background: var(--card2); display: grid; place-items: center; cursor: zoom-in; position: relative; color: var(--muted); font-size: .85rem; }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .thumb .lupa { position: absolute; right: 8px; bottom: 8px; background: rgba(0,0,0,.65); color: #fff; font-size: .7rem; padding: 3px 8px; border-radius: 8px; font-weight: 700; }
    .ocr { background: var(--card2); border-radius: 12px; padding: 10px 12px; font-size: .84rem; border-left: 3px solid var(--blue); }
    .pago-acc { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .pago-acc form { margin: 0; } .pago-acc .btn { width: 100%; }
    .pago-acc .full { grid-column: 1 / -1; }
    .tel { font-weight: 800; text-decoration: none; font-size: 1rem; }

    /* Chats */
    .buscador { position: sticky; top: calc(66px + env(safe-area-inset-top, 0px)); z-index: 20; background: var(--bg); padding: 4px 0 8px; }
    .filtros-prod { display: flex; gap: 8px; overflow-x: auto; -webkit-overflow-scrolling: touch; padding: 2px 0 6px; scrollbar-width: none; }
    .filtros-prod::-webkit-scrollbar { display: none; }
    .filtros-prod button { flex-shrink: 0; min-height: 38px; background: var(--card); border: 1px solid var(--border); color: var(--muted); padding: 6px 12px; border-radius: 999px; font: inherit; font-size: .82rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .filtros-prod button i { width: 8px; height: 8px; border-radius: 50%; background: var(--c, var(--muted)); }
    .filtros-prod button.on { background: var(--text); color: var(--bg); border-color: var(--text); }
    .grupo { font-size: .75rem; font-weight: 800; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin: 14px 2px 8px; }
    .card-list { display: grid; gap: 8px; }
    .chat-row { display: flex; gap: 12px; align-items: flex-start; padding: 12px; text-decoration: none; color: inherit; background: var(--card); border: 1px solid var(--border); border-radius: 16px; min-width: 0; }
    .chat-row:active { background: var(--card2); }
    .avatar { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font-size: 1.15rem; flex-shrink: 0; background: var(--card2); border: 2px solid var(--c); }
    .chat-main { flex: 1; min-width: 0; }
    .r1 { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
    .r1 b { font-size: .95rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .r1 span { font-size: .74rem; color: var(--muted); white-space: nowrap; flex-shrink: 0; }
    .r2 { font-size: .85rem; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
    .r3 { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 6px; }
    .r3 .tag, .r3 .chip-prod { font-size: .68rem; padding: 2px 8px; }
    .nuevo-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); display: inline-block; margin-right: 4px; }

    /* Ventas */
    .resumen-prod { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .rp { padding: 12px; border-top: 4px solid var(--c); }
    .rp .monto { display: block; margin-top: 6px; }
    .venta { padding: 12px; }
    .venta-top { display: flex; gap: 12px; min-width: 0; }
    .venta-img { width: 56px; height: 56px; border-radius: 12px; overflow: hidden; flex-shrink: 0; background: var(--card2); display: grid; place-items: center; font-size: 1.4rem; }
    .venta-img img { width: 100%; height: 100%; object-fit: cover; }
    .venta-main { flex: 1; min-width: 0; }
    .venta-main .meta { margin-top: 6px; overflow-wrap: anywhere; }
    .venta-acc { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border); display: grid; gap: 8px; }
    details.mini summary { cursor: pointer; font-size: .82rem; font-weight: 700; color: var(--muted); min-height: 32px; display: flex; align-items: center; list-style: none; }
    details.mini summary::-webkit-details-marker { display: none; }
    .form-inline { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
    .form-inline select { flex: 1; min-width: 160px; width: auto; }
    details.mas > summary { list-style: none; cursor: pointer; }
    details.mas > summary::-webkit-details-marker { display: none; }

    .anuncio { padding: 12px 14px; }
    .anuncio .t { font-weight: 700; font-size: .9rem; overflow-wrap: anywhere; }

    /* Banco */
    .tx { padding: 12px 14px; display: flex; justify-content: space-between; gap: 10px; align-items: center; }
    .tx-main { min-width: 0; }
    .form-grid { display: grid; gap: 12px; grid-template-columns: 1fr; }

    /* Ajustes */
    .diag { display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
    .diag div > span:last-child { min-width: 0; overflow-wrap: anywhere; }
    .diag div { display: flex; gap: 10px; align-items: flex-start; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; font-size: .84rem; }
    .diag .mal { border-color: var(--red); background: var(--red-bg); }
    .menu-mas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
    .menu-mas a { padding: 14px; text-decoration: none; font-weight: 750; display: flex; flex-direction: column; gap: 4px; min-height: 72px; }
    .menu-mas a span { font-size: .78rem; color: var(--muted); font-weight: 500; }
    .codigo { background: var(--card2); border-radius: 12px; padding: 12px; font-family: ui-monospace, Menlo, monospace; font-size: .8rem; overflow-wrap: anywhere; color: var(--green); }

    /* Modal de zoom */
    .modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,.88); z-index: 100; align-items: center; justify-content: center; padding: 16px; }
    .modal.active { display: flex; }
    .modal img { max-width: 100%; max-height: 88vh; border-radius: 12px; }
    .modal-close { position: absolute; top: calc(12px + env(safe-area-inset-top, 0px)); right: 16px; font-size: 2rem; color: #fff; cursor: pointer; width: 44px; height: 44px; display: grid; place-items: center; }

    @media (min-width: 560px) {
      .kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .resumen-prod { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 900px) {
      body { padding-bottom: 32px; }
      .bottom-nav { display: none; }
      nav.tabs { display: flex; }
      .container { padding: 18px 16px 40px; }
      .kpi-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
      .list-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .pago { grid-template-columns: 180px 1fr 220px; align-items: start; }
      .thumb { height: 180px; }
      .pago-acc { grid-template-columns: 1fr; }
      .resumen-prod { grid-template-columns: repeat(4, 1fr); }
      .card-list.ventas { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .menu-mas { grid-template-columns: repeat(4, 1fr); }
      .seg { max-width: 420px; top: 74px; }
      .buscador { top: 74px; }
    }
  </style>
</head>
<body>

  <header>
    <div class="hdr">
      <div class="brand">
        <span class="logo">📊</span>
        <span>Panel del bot<small>📱 ${esc(numBot)}</small></span>
      </div>
      <div class="hdr-acc">
        <form method="POST" action="/api/settings/toggle-leona?token=${esc(tk)}" style="margin:0" onsubmit="return confirm('¿Cambiar la auto-entrega con IA (Leona)?');">
          <button type="submit" class="pill-leona ${settings.modoAutoEntregaLeona !== false ? 'on' : ''}" title="Auto-entrega con IA: aprueba comprobantes y entrega sola">
            🦁 ${settings.modoAutoEntregaLeona !== false ? 'Auto' : 'Manual'}
          </button>
        </form>
        <a href="/panel?token=${esc(tk)}" class="icon-btn" id="btnRecargar" title="Actualizar">↻</a>
      </div>
    </div>
    <nav class="tabs" id="tabNav">
      <a href="#resumen">📊 Resumen</a>
      <a href="#pendientes">💸 Pagos ${pendientes.length ? `<span class="cnt">${pendientes.length}</span>` : ''}</a>
      <a href="#chats">💬 Chats <span class="cnt gris">${chatsLista.length}</span></a>
      <a href="#pedidos">📋 Ventas <span class="cnt gris">${confirmados.length}</span></a>
      <a href="#ledger">💰 Banco ${unclaimedTxs.length ? `<span class="cnt" style="background:var(--green)">${unclaimedTxs.length}</span>` : ''}</a>
      <a href="#config">⚙️ Ajustes</a>
    </nav>
  </header>

  <div class="container">
    ${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}

    <!-- ===================== RESUMEN DEL NEGOCIO ===================== -->
    <section id="sec-resumen" class="tab-sec">
      ${pendientes.length || oxxos.length || sinAtender || piden.length || esperan.length ? `
      <div class="alertas">
        ${pendientes.length ? `<a href="#pendientes" class="alerta warn" data-ir="pendientes"><span>💸 ${pendientes.length} ${pendientes.length === 1 ? 'pago' : 'pagos'} por verificar</span><span>Revisar →</span></a>` : ''}
        ${oxxos.length ? `<a href="#pendientes" class="alerta info" data-ir="pendientes"><span>🏪 ${oxxos.length} ${oxxos.length === 1 ? 'pago de OXXO pendiente' : 'pagos de OXXO pendientes'} de acreditación</span><span>Ver →</span></a>` : ''}
        ${esperan.slice(0, 4).map(x => `<a href="/panel/chat?id=${esc(x.tel)}&token=${esc(tk)}" class="alerta warn"><span>🙋 ${esc(x.c.perfil?.nombre || '+' + x.tel)} espera que le escribas</span><span>Atender →</span></a>`).join('')}
        ${esperan.length > 4 ? `<a href="#chats" class="alerta warn" data-ir="chats"><span>🙋 Y ${esperan.length - 4} más esperan que les escribas</span><span>Ver →</span></a>` : ''}
        ${piden.length ? `<a href="/panel/chat?id=${esc(piden[0].tel)}&token=${esc(tk)}" class="alerta warn"><span>🛍️ ${piden.length} ${piden.length === 1 ? 'cliente quiere' : 'clientes quieren'} un combo</span><span>Atender →</span></a>` : ''}
        ${sinAtender ? `<a href="#chats" class="alerta info" data-ir="chats"><span>💬 ${sinAtender} ${sinAtender === 1 ? 'chat' : 'chats'} con mensaje sin respuesta</span><span>Ver →</span></a>` : ''}
      </div>` : ''}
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
    </section>

    <!-- ===================== PAGOS POR VERIFICAR ===================== -->
    <section id="sec-pendientes" class="tab-sec">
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
    </section>

    <!-- ===================== CHATS ===================== -->
    <section id="sec-chats" class="tab-sec">
      <h2 class="titulo"><span>💬 Chats</span><span class="meta">${chatsLista.length} en total · ${chatsHoy.length} hoy</span></h2>
      <div class="buscador">
        <input type="search" id="chatSearch" placeholder="🔍 Buscar por teléfono, nombre o guía" oninput="filtrarChats()" autocomplete="off">
        <div class="filtros-prod" style="margin-top:8px">
          <button type="button" class="on" onclick="filtrarProducto('todos', this)">Todos</button>
          ${(() => {
            const cuenta = {};
            chatsLista.forEach(x => { const p = (store.getLead(x.tel) || {}).producto || 'ninguno'; cuenta[p] = (cuenta[p] || 0) + 1; });
            return Object.keys(productCatalog.PRODUCTOS)
              .filter(id => cuenta[id])
              .sort((a, b) => cuenta[b] - cuenta[a])
              .map(id => { const i = productCatalog.infoProducto(id); return `<button type="button" style="--c:${i.color}" onclick="filtrarProducto('${esc(id)}', this)"><i></i>${i.emoji} ${esc(i.etiqueta)} ${cuenta[id]}</button>`; }).join('')
              + (cuenta.ninguno ? `<button type="button" onclick="filtrarProducto('ninguno', this)">❔ Sin identificar ${cuenta.ninguno}</button>` : '');
          })()}
        </div>
      </div>

      <div class="grupo">Hoy (${chatsHoy.length})</div>
      <div class="card-list" id="chatsListHoy">
        ${chatsHoy.length ? chatsHoy.map(item => renderFilaChat(item, tk)).join('') : '<div class="vacio">Todavía no hay chats hoy.</div>'}
      </div>

      ${chatsMasViejos.length > 0 ? `
        <div class="grupo">Anteriores (${chatsMasViejos.length})</div>
        <div class="card-list" id="chatsListOld">
          ${chatsMasViejos.map(item => renderFilaChat(item, tk)).join('')}
        </div>
      ` : ''}
    </section>

    <!-- ===================== VENTAS ===================== -->
    <section id="sec-pedidos" class="tab-sec">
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

      <h3 class="h3">Últimas ventas <small>${confirmados.length}</small></h3>
      ${confirmados.length === 0 ? '<div class="vacio">No hay ventas confirmadas aún.</div>' : `
        <div class="card-list ventas">${confirmados.slice(0, VENTAS_VISIBLES).map(ventaCard).join('')}</div>
        ${confirmados.length > VENTAS_VISIBLES ? `
        <details class="mas" style="margin-top:10px">
          <summary class="btn btn-ghost" style="width:100%">Ver las ${confirmados.length - VENTAS_VISIBLES} ventas anteriores</summary>
          <div class="card-list ventas" style="margin-top:8px">${confirmados.slice(VENTAS_VISIBLES).map(ventaCard).join('')}</div>
        </details>` : ''}
      `}
    </section>

    <!-- ===================== BANCO ===================== -->
    <section id="sec-ledger" class="tab-sec">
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
    </section>

    <!-- ===================== AJUSTES ===================== -->
    <section id="sec-config" class="tab-sec">
      <h2 class="titulo"><span>⚙️ Más</span></h2>
      <div class="menu-mas">
        <a href="#ledger" class="card" data-ir="ledger">💰 Banco<span>${bankTxs.length} transacciones${unclaimedTxs.length ? ` · ${unclaimedTxs.length} disponibles` : ''}</span></a>
        <a href="/api/pedidos/csv?token=${esc(tk)}" class="card">⬇️ Ventas CSV<span>Todas las ventas</span></a>
        <a href="/api/chats/exportar?anuncio=todos&token=${esc(tk)}" class="card">💬 Exportar chats<span>Texto anonimizado</span></a>
        <a href="#pedidos" class="card" data-ir="pedidos">📋 Ventas<span>${confirmados.length} confirmadas</span></a>
      </div>

      <h3 class="h3">🩺 Diagnóstico de Render <small>solo dice si cada clave existe</small></h3>
      <div class="diag">${diagnostico().map(d => `<div class="${d.ok ? '' : (d.grave ? 'mal' : '')}"><span>${d.ok ? '✅' : (d.grave ? '❌' : '⚠️')}</span><span><b>${esc(d.nombre)}</b><br><span class="meta">${esc(d.que)}</span></span></div>`).join('')}</div>
      <div class="meta" style="margin-top:8px">💾 ${metricas.discoPersistente ? 'Disco persistente activo (' + esc(metricas.rutaDisco) + ')' : 'Disco local efímero (configura DATA_DIR o /var/data)'} · Se refresca cada 45 s (nunca mientras escribes)</div>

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
          <div><label class="lbl">🇲🇽 CLABE de México (Littio, 18 números)</label><input type="text" name="clabeMx" value="${esc(settings.clabeMx || '')}" inputmode="numeric" autocomplete="off" placeholder="Vacía = solo link de pago"></div>
          <div><label class="lbl">🇲🇽 Titular de la cuenta de México</label><input type="text" name="clabeTitularMx" value="${esc(settings.clabeTitularMx || settings.nequiTitular || '')}"></div>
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
    </section>
  </div>

  <!-- Barra inferior (móvil) -->
  <nav class="bottom-nav" id="bottomNav">
    <a href="#resumen" class="bn" data-tabs="resumen"><span class="ico">📊</span>Resumen</a>
    <a href="#pendientes" class="bn" data-tabs="pendientes"><span class="ico">💸</span>Pagos${pendientes.length ? `<span class="cnt">${pendientes.length}</span>` : ''}</a>
    <a href="#chats" class="bn" data-tabs="chats"><span class="ico">💬</span>Chats${sinAtender ? `<span class="cnt" style="background:var(--blue)">${sinAtender}</span>` : ''}</a>
    <a href="#pedidos" class="bn" data-tabs="pedidos"><span class="ico">📋</span>Ventas</a>
    <a href="#config" class="bn" data-tabs="config ledger"><span class="ico">⚙️</span>Más</a>
  </nav>

  <div class="modal" id="modalZoom" onclick="cerrarZoom()">
    <span class="modal-close">&times;</span>
    <img id="modalImg" src="" alt="Comprobante">
  </div>

  <script>
    // Pestañas: #resumen, #pendientes, #chats, #pedidos, #ledger, #config (#metricas = resumen)
    var ALIAS = { metricas: 'resumen' };
    function activar(h, subir) {
      var id = String(h || '').replace('#', '') || 'resumen';
      id = ALIAS[id] || id;
      if (!document.getElementById('sec-' + id)) id = 'resumen';
      document.querySelectorAll('.tab-sec').forEach(function (s) { s.classList.toggle('on', s.id === 'sec-' + id); });
      document.querySelectorAll('nav.tabs a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + id); });
      document.querySelectorAll('.bn').forEach(function (a) { a.classList.toggle('active', (a.dataset.tabs || '').split(' ').indexOf(id) >= 0); });
      if (subir) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    document.querySelectorAll('nav.tabs a, .bn, [data-ir]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var href = a.getAttribute('href');
        if (href && href.charAt(0) === '#') { e.preventDefault(); history.replaceState(null, '', href); activar(href, true); }
      });
    });
    activar(location.hash, false);
    window.addEventListener('hashchange', function () { activar(location.hash, true); });

    // Período del resumen (se recuerda en el celular)
    function verPeriodo(p) {
      localStorage.setItem('periodoPanel', p);
      document.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.per === p); });
      document.querySelectorAll('.per').forEach(function (d) { d.classList.toggle('on', d.dataset.per === p); });
    }
    document.querySelectorAll('.seg button').forEach(function (b) { b.addEventListener('click', function () { verPeriodo(b.dataset.per); }); });
    verPeriodo(localStorage.getItem('periodoPanel') || 'hoy');

    function abrirZoom(url) {
      if (!url) return;
      document.getElementById('modalImg').src = url;
      document.getElementById('modalZoom').classList.add('active');
    }
    function cerrarZoom() { document.getElementById('modalZoom').classList.remove('active'); }

    // Filtro de chats
    var filtroProd = localStorage.getItem('filtroProd') || 'todos';
    function filtrarChats() {
      var q = (document.getElementById('chatSearch').value || '').toLowerCase();
      document.querySelectorAll('.chat-row').forEach(function (row) {
        var okProd = filtroProd === 'todos' || row.dataset.prod === filtroProd;
        row.style.display = row.innerText.toLowerCase().indexOf(q) >= 0 && okProd ? 'flex' : 'none';
      });
    }
    function filtrarProducto(id, btn) {
      filtroProd = id; localStorage.setItem('filtroProd', id);
      document.querySelectorAll('.filtros-prod button').forEach(function (b) { b.classList.remove('on'); });
      if (btn) btn.classList.add('on');
      filtrarChats();
    }
    (function () {
      var b = Array.prototype.find.call(document.querySelectorAll('.filtros-prod button'), function (x) { return (x.getAttribute('onclick') || '').indexOf("'" + filtroProd + "'") >= 0; });
      if (!b) { filtroProd = 'todos'; b = document.querySelector('.filtros-prod button'); }
      filtrarProducto(filtroProd, b);
    })();

    // Recarga cada 45 s sin perder la posición (nunca mientras se escribe o con un menú abierto)
    var escribiendo = false;
    document.addEventListener('focusin', function (e) { if (['INPUT', 'TEXTAREA', 'SELECT'].indexOf(e.target.tagName) >= 0) escribiendo = true; });
    document.addEventListener('focusout', function () { escribiendo = false; });
    try {
      var y = sessionStorage.getItem('panelScroll');
      if (y && sessionStorage.getItem('panelHash') === location.hash) window.scrollTo(0, Number(y));
      sessionStorage.removeItem('panelScroll');
    } catch (e) {}
    setInterval(function () {
      var abierto = document.querySelector('details[open]');
      if (!escribiendo && !abierto && !document.getElementById('modalZoom').classList.contains('active')) {
        try { sessionStorage.setItem('panelScroll', String(window.scrollY)); sessionStorage.setItem('panelHash', location.hash); } catch (e) {}
        location.reload();
      }
    }, 45000);
  </script>
</body>
</html>`;
}

function renderFilaChat({ tel, c, msgs, cuando }, tk) {
  const lead = store.getLead(tel) || {};
  const info = productCatalog.infoProducto(lead.producto);
  const anuncio = lead.referral && (lead.referral.source_id || lead.referral.headline);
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
        <div class="r1"><b>${sinResponder ? '<span class="nuevo-dot"></span>' : ''}${esc(nombre)}</b><span>${horaCorta(cuando)} · ${hace(cuando)}</span></div>
        <div class="r2">${esc(quien + texto)}</div>
        <div class="r3">
          ${sinDefinir(lead) ? '<span class="tag warn">❓ Sin definir</span>' : chipProducto(lead.producto, guia)}
          ${lead.status === 'PAGADO' ? '<span class="tag ok">💰 Pagó</span>' : ''}
          ${lead.status === 'ESPERA_PAGO' ? '<span class="tag warn">Datos de pago</span>' : ''}
          ${lead.muestraEnviada && lead.status !== 'PAGADO' ? '<span class="tag">📄 Muestra</span>' : ''}
          ${lead.prueba && lead.status !== 'PAGADO' ? '<span class="tag warn">🤝 En prueba</span>' : ''}
          ${esperaPersona(lead, c) ? '<span class="tag warn">🙋 Espera que le escribas</span>' : ''}
          ${c.pausado ? '<span class="tag warn">⏸️ Silenciado</span>' : ''}
          ${anuncio ? '<span class="tag info">📣 Anuncio</span>' : ''}
          <span class="tag">${msgs.length} msgs</span>
        </div>
      </div>
    </a>
  `;
}

module.exports = {
  render,
  panelToken,
  cargarPauta
};
