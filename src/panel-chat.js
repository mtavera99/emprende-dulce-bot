const store = require('./store');
const productCatalog = require('./productCatalog');
const accesos = require('./accesos');
const VOZ = require('./panel-estilo').VOZ;

function panelToken() {
  return process.env.PANEL_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN || 'lowticket_panel_token_2026';
}

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function horaCorta(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function diaCorto(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', weekday: 'short', day: 'numeric', month: 'short' });
}

function tituloGuia(slug) {
  const g = require('./guias/catalogo').get(slug);
  return (g && g.titulo) || String(slug).replace(/-/g, ' ');
}

// Las imágenes guardadas en el disco del bot se sirven por /panel/media y piden el token
function conToken(url, tk) {
  if (!url || !String(url).startsWith('/panel/media/')) return url;
  return `${url}?token=${encodeURIComponent(tk)}`;
}

// 29-dic: combo de dos guías: se ve abierto cuando el cliente lo pidió (48 h); si no, cerrado en la misma barra
function cajaCombo(phone, lead, tk) {
  const l = lead || {}, pide = l.pideCombo && Date.now() - l.pideCombo < 48 * 3600e3 && !(l.pideComboAtendido > l.pideCombo);
  if (l.intl || !/^57/.test(String(phone)) || (!pide && l.producto !== 'guias')) return '';
  const accesos = require('./accesos'), lista = require('./guias/catalogo').lista().filter((g) => !accesos.completoDe(phone, 'guias', g.slug)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
  const ops = (sel) => '<option value="">Elige la guía…</option>' + lista.map((g) => `<option value="${esc(g.slug)}" ${g.slug === sel ? 'selected' : ''}>${esc(g.titulo)}</option>`).join('');
  const of = l.oferta2 && l.oferta2.slug !== l.guia ? l.oferta2.slug : l.guiaAnterior;
  return `<details class="combo" ${pide ? 'open' : ''}><summary>🎁 ${pide ? 'Pidió un combo: mándale el precio de las dos' : 'Armar combo de 2 guías'}</summary>
    <form method="POST" action="/api/chats/${esc(phone)}/combo?token=${esc(tk)}" onsubmit="return confirm('¿Mandarle el combo con el precio y las cuentas?');">
      <select name="guia1" required aria-label="Primera guía">${ops(l.guia)}</select>
      <select name="guia2" required aria-label="Segunda guía">${ops(of)}</select>
      <div class="combo-fin"><input type="number" name="precio" required min="10000" max="200000" step="100" inputmode="numeric" placeholder="Total por las dos, ej. 49900"><button type="submit" class="btn btn-green">Enviar</button></div>
    </form></details>`;
}

function renderChat(phone, aviso = '') {
  const tk = panelToken();
  const conv = store.obtenerConversacion(phone);
  const msgs = conv.messages || [];
  const nombre = conv.perfil?.nombre || conv.perfil?.username || `+${phone}`;
  const esPausado = conv.pausado;
  const pedido = store.obtenerPedidoPorTelefono(phone);
  const settings = store.getSettings();
  // 16-dic: el atajo "Enviar cuentas" lleva el precio y el texto del producto de este chat (antes decía $10.000 de Moldes)
  let textoCuentas = '';
  try {
    const ventas = require('./ventas');
    const ld = store.getLead(phone) || {};
    textoCuentas = ventas.textoPago(ld.producto || 'guias', settings, ventas.precioDe(ld), { guia: ld.guia, plan: ld.plan });
  } catch (e) { textoCuentas = ''; }
  if (!textoCuentas) textoCuentas = 'Estas son las cuentas para tu transferencia:\n\n' + require('./ventas').cuentas(settings);

  const lead = store.getLead(phone) || {};
  const info = productCatalog.infoProducto(lead.producto);
  const o = store.origenDeLead(lead);
  const acc = accesos.deTelefono(phone)[0];
  const host = process.env.RENDER_EXTERNAL_URL || '';
  const guia = lead.producto === 'guias' && lead.guia ? tituloGuia(lead.guia) : '';
  const pend = store.pedidosDeTelefono(phone).some((p) => p.status === 'PENDIENTE');
  const opts = Object.keys(productCatalog.PRODUCTOS).map((id) => { const i = productCatalog.infoProducto(id); return `<option value="${esc(id)}" ${id === (lead.producto || 'helados') ? 'selected' : ''}>${i.emoji} ${esc(i.etiqueta)}</option>`; }).join('');
  const estado = lead.status === 'PAGADO' ? ['ok', '💰 Pagó'] : lead.status === 'ESPERA_PAGO' ? ['warn', '💳 Recibió datos de pago'] : lead.muestraEnviada ? ['info', '📄 Recibió la muestra'] : null;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
  <meta name="color-scheme" content="light dark">
  <title>Chat · ${esc(nombre)}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f4f6fb; --card: #ffffff; --card2: #f1f4f9; --border: #e2e8f0; --text: #0f172a; --muted: #64748b;
      --green: #059669; --green-bg: #d1fae5; --amber: #b45309; --amber-bg: #fef3c7; --red: #dc2626; --blue: #2563eb; --blue-bg: #dbeafe;
      --accent: #10b981; --on-accent: #052e1c; --nav: rgba(255,255,255,.94); --input: #ffffff;
      --chat-bg: #eef1f6; --in: #ffffff; --out: #d9fbe8; --op: #dbe7ff;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b0f17; --card: #141b27; --card2: #1a2333; --border: #253247; --text: #eef2f7; --muted: #94a3b8;
        --green: #34d399; --green-bg: rgba(52,211,153,.14); --amber: #fbbf24; --amber-bg: rgba(251,191,36,.14); --red: #f87171; --blue: #60a5fa; --blue-bg: rgba(96,165,250,.14);
        --accent: #34d399; --on-accent: #052e1c; --nav: rgba(13,19,29,.95); --input: #0b0f17;
        --chat-bg: #080c13; --in: #1a2333; --out: #0b3b2c; --op: #1e2f5c;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; }
    body { font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); display: flex; flex-direction: column; height: 100vh; height: 100dvh; overflow: hidden; }
    a { color: inherit; }
    .meta { font-size: .8rem; color: var(--muted); }
    .aviso { background: var(--green-bg); color: var(--green); padding: 10px 16px; font-size: .9rem; font-weight: 700; }

    header { background: var(--nav); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-bottom: 1px solid var(--border); padding: calc(8px + env(safe-area-inset-top, 0px)) 10px 8px; flex-shrink: 0; }
    .top { display: flex; align-items: center; gap: 8px; max-width: 960px; margin: 0 auto; }
    .icon-btn { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--border); background: var(--card); display: grid; place-items: center; font-size: 1.15rem; text-decoration: none; cursor: pointer; color: var(--text); flex-shrink: 0; font-family: inherit; }
    .avatar { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-size: 1.1rem; background: var(--card2); border: 2px solid var(--c); flex-shrink: 0; }
    .who { flex: 1; min-width: 0; }
    html, body { max-width: 100%; overflow-x: clip; }
    .who b { display: block; font-size: 1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .who span { font-size: .78rem; color: var(--muted); }
    .estado-bot { height: 44px; border-radius: 12px; padding: 0 12px; font-weight: 800; font-size: .8rem; border: 0; cursor: pointer; font-family: inherit; white-space: nowrap; }
    .estado-bot.activo { background: var(--green-bg); color: var(--green); }
    .estado-bot.pausado { background: var(--amber-bg); color: var(--amber); }

    .tags { display: flex; flex-wrap: wrap; gap: 6px; max-width: 960px; margin: 8px auto 0; }
    .tag { display: inline-flex; align-items: center; gap: 5px; font-size: .72rem; font-weight: 750; padding: 3px 9px; border-radius: 999px; background: var(--card2); color: var(--muted); border: 1px solid var(--border); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tag i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex-shrink: 0; }
    .tag.ok { background: var(--green-bg); color: var(--green); border-color: transparent; }
    .tag.warn { background: var(--amber-bg); color: var(--amber); border-color: transparent; }
    .tag.info { background: var(--blue-bg); color: var(--blue); border-color: transparent; }

    /* Panel de acciones (se abre con ⚙️) */
    .acciones { display: none; max-width: 960px; margin: 10px auto 0; max-height: 60vh; overflow-y: auto; }
    .acciones.on { display: grid; gap: 10px; }
    .caja { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 12px; display: grid; gap: 8px; }
    .caja h4 { font-size: .85rem; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    input, select { font: inherit; font-size: 16px; color: var(--text); background: var(--input); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; min-height: 44px; width: 100%; }
    input[type=checkbox] { width: 20px; height: 20px; min-height: 0; accent-color: var(--accent); }
    .chk { display: flex; gap: 8px; align-items: center; font-size: .85rem; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 10px 16px; border-radius: 12px; font: inherit; font-size: .9rem; font-weight: 800; text-decoration: none; cursor: pointer; border: 1px solid transparent; width: 100%; }
    .btn-green { background: var(--accent); color: var(--on-accent); }
    .btn-amber { background: var(--amber-bg); color: var(--amber); }
    .btn-ghost { background: var(--card2); color: var(--text); border-color: var(--border); }

    .order-banner { background: var(--card); border-bottom: 1px solid var(--border); padding: 8px 12px; font-size: .85rem; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; flex-shrink: 0; }
    .order-banner form { display: inline; }
    .order-banner .btn { width: auto; min-height: 40px; padding: 6px 12px; font-size: .8rem; }

    .chat-body { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 10px; display: flex; flex-direction: column; gap: 6px; background: var(--chat-bg); }
    .chat-inner { max-width: 960px; width: 100%; margin: 0 auto; display: flex; flex-direction: column; gap: 6px; }
    .msg { max-width: 86%; padding: 8px 12px; border-radius: 16px; font-size: .92rem; line-height: 1.4; word-break: break-word; box-shadow: 0 1px 1px rgba(0,0,0,.06); }
    .msg.client { align-self: flex-start; background: var(--in); border-bottom-left-radius: 4px; }
    .msg.bot { align-self: flex-end; background: var(--out); border-bottom-right-radius: 4px; }
    .msg.operator { align-self: flex-end; background: var(--op); border-bottom-right-radius: 4px; }
    .msg .txt { white-space: pre-wrap; }
    .msg-badge { font-size: .66rem; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin-bottom: 2px; font-weight: 800; white-space: normal; }
    .msg-time { font-size: .68rem; color: var(--muted); text-align: right; margin-top: 2px; }
    .msg img { max-width: 100%; max-height: 300px; border-radius: 10px; margin-top: 6px; cursor: zoom-in; display: block; }
    .dia { align-self: center; font-size: .72rem; font-weight: 800; color: var(--muted); background: var(--card); border: 1px solid var(--border); border-radius: 999px; padding: 3px 10px; margin: 6px 0; }

    .combo { background: var(--card); border-top: 1px solid var(--border); padding: 0 12px; flex-shrink: 0; }
    .combo summary { min-height: 44px; display: flex; align-items: center; font-weight: 750; font-size: .88rem; cursor: pointer; list-style: none; }
    .combo summary::-webkit-details-marker { display: none; }
    .combo form { display: grid; gap: 8px; padding-bottom: 10px; max-width: 960px; margin: 0 auto; }
    .combo select, .combo input { width: 100%; min-width: 0; min-height: 44px; font: inherit; font-size: 16px; color: var(--text); background: var(--input); border: 1px solid var(--border); border-radius: 12px; padding: 8px 12px; }
    .combo-fin { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
    .snippets-bar { background: var(--card); padding: 8px 10px 0; display: flex; gap: 8px; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; flex-shrink: 0; border-top: 1px solid var(--border); }
    .snippets-bar::-webkit-scrollbar { display: none; }
    .chip { flex-shrink: 0; background: var(--card2); border: 1px solid var(--border); color: var(--text); min-height: 36px; padding: 6px 12px; border-radius: 999px; font: inherit; font-size: .8rem; font-weight: 700; white-space: nowrap; cursor: pointer; }

    footer { background: var(--card); padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)); flex-shrink: 0; }
    .chat-form { display: flex; gap: 8px; max-width: 960px; margin: 0 auto; align-items: flex-end; }
    .chat-input { flex: 1; min-height: 46px; max-height: 140px; resize: none; border-radius: 22px; padding: 11px 16px; font: inherit; font-size: 16px; color: var(--text); background: var(--input); border: 1px solid var(--border); outline: none; }
    .chat-input:focus { border-color: var(--blue); }
    .send-btn { width: 46px; height: 46px; border-radius: 50%; border: 0; background: var(--accent); color: var(--on-accent); font-size: 1.2rem; font-weight: 900; cursor: pointer; flex-shrink: 0; }
    .send-btn.mic { background: var(--card2); border: 1px solid var(--border); }
    .msg audio { display: block; width: 240px; max-width: 100%; height: 40px; margin-top: 6px; }
    .who span { white-space: nowrap; }
    [hidden] { display: none !important; }
    .voz { max-width: 960px; margin: 0 auto; display: grid; gap: 8px; }
    .voz-top { display: flex; align-items: center; justify-content: space-between; font-weight: 750; font-size: .92rem; }
    .voz.graba .voz-top span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--red); margin-right: 8px; animation: late 1s infinite alternate; }
    @keyframes late { to { opacity: .2; } }
    .voz-x { width: 44px; height: 44px; border: 0; background: none; color: var(--muted); font-size: 1.1rem; cursor: pointer; }
    .voz audio { width: 100%; }
    .btn-parar { background: var(--red); color: #fff; }
    @media (min-width: 720px) { .msg { max-width: 70%; } .acciones.on { grid-template-columns: 1fr 1fr; } }
  </style>
</head>
<body>

  ${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}
  ${require('./ventas').esperaPersona(lead) ? `<form method="POST" action="/api/chats/${esc(phone)}/atendido?token=${esc(tk)}" class="aviso" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--amber-bg);color:var(--amber)"><span>🙋 Espera que le escribas. Al responderle se quita este aviso.</span><button type="submit" style="border:0;border-radius:10px;padding:8px 12px;font-weight:700;background:var(--amber);color:#fff">Quitar</button></form>` : ''}
  <header>
    <div class="top">
      <a href="/panel?token=${esc(tk)}#chats" class="icon-btn" title="Volver al panel">←</a>
      <div class="avatar" style="--c:${info.color}">${info.emoji}</div>
      <div class="who">
        <b>${require('./paises').deTelefono(phone).bandera} ${esc(nombre)}</b>
        <span>+${esc(phone)}</span>
      </div>
      <form method="POST" action="/api/chats/${esc(phone)}/pausar?token=${esc(tk)}" style="margin:0">
        <input type="hidden" name="pausar" value="${esPausado ? '0' : '1'}">
        <button type="submit" class="estado-bot ${esPausado ? 'pausado' : 'activo'}" title="${esPausado ? 'Reanudar el bot' : 'Silenciar el bot (atención humana)'}">
          ${esPausado ? '⏸️ Pausado' : '🟢 Activo'}
        </button>
      </form>
      <button type="button" class="icon-btn" id="btnAcc" onclick="toggleAcc()" title="Acciones">⚙️</button>
    </div>
    <div class="tags">
      <span class="tag" style="--c:${info.color}"><i></i>${(lead.esperaProducto || lead.productoSinAclarar) && !lead.productoFijado && !guia && lead.status !== 'PAGADO' ? '❓ Sin definir' : `${info.emoji} ${esc(info.etiqueta)}`}${guia ? ` · ${esc(guia)}` : ''}</span>
      ${estado ? `<span class="tag ${estado[0]}">${estado[1]}</span>` : ''}
      <span class="tag info">${esc(o.canal)}${o.detalle ? ' · ' + esc(o.detalle) : ''}</span>
      ${acc ? `<span class="tag">${acc.tipo === 'prueba' ? '🤝 Prueba' : '🔑 Acceso'} ${acc.activo ? '' : '(desactivado) '}· ${acc.vistas || 0} visitas · ${acc.descargas || 0} descargas · <a target="_blank" href="${host}/${acc.tipo === 'prueba' ? 'prueba' : 'acceso'}/${esc(acc.token)}">abrir</a></span>` : ''}
    </div>

    <div class="acciones" id="acciones">
      <form method="POST" action="/api/chats/${esc(phone)}/dar-acceso?token=${esc(tk)}" class="caja" onsubmit="return confirm('¿Desbloquear el acceso completo y enviarle su enlace personal por WhatsApp?');">
        <h4>🔓 Dar acceso completo</h4>
        <div class="grid2">
          <select name="producto">${opts}</select>
          <select name="plan">
            <option value="">Plan: auto (según monto)</option>
            <option value="basico" ${lead.plan === 'basico' ? 'selected' : ''}>🧵 Moldes Básico</option>
            <option value="emprendedor" ${lead.plan === 'emprendedor' ? 'selected' : ''}>⭐ Moldes Emprendedor</option>
            <option value="master" ${lead.plan === 'master' ? 'selected' : ''}>👑 Moldes Taller Master</option>
            <option value="personalizado" ${lead.plan === 'personalizado' ? 'selected' : ''}>📋 Sanidad Personalizado</option>
            <option value="llave" ${lead.plan === 'llave' ? 'selected' : ''}>🔑 Sanidad Llave en Mano</option>
          </select>
        </div>
        <input type="number" name="amount" placeholder="Monto en pesos (opcional, ej. 31900)" min="0" step="100" inputmode="numeric">
        <label class="chk"><input type="checkbox" name="venta" value="1" checked> Registrar como venta${pend ? ' (tiene pedido pendiente)' : ''}</label>
        <button type="submit" class="btn btn-green">🔓 Dar acceso completo</button>
      </form>
      <form method="POST" action="/api/chats/${esc(phone)}/extender-prueba?token=${esc(tk)}" class="caja">
        <h4>⏱ Reabrir prueba</h4>
        <input type="hidden" name="producto" value="${esc(lead.producto || 'helados')}">
        <select name="minutos"><option value="60">1 hora</option><option value="1440">24 horas</option></select>
        <button type="submit" class="btn btn-amber">⏱ Reabrir prueba</button>
      </form>
    </div>
  </header>

  ${pedido ? `
    <div class="order-banner">
      <div>Pedido <b>${esc(pedido.id)}</b> · <b style="color: var(--green);">${pedido.amount ? '$' + Number(pedido.amount).toLocaleString('es-CO') : '$10.000'}</b> · ${esc(pedido.status)}</div>
      <div>
        ${pedido.status === 'PENDIENTE' ? `
          <form method="POST" action="/api/pedidos/${esc(pedido.id)}/aprobar?token=${esc(tk)}">
            <button type="submit" class="btn btn-green">✅ Aprobar</button>
          </form>
          <form method="POST" action="/api/pedidos/${esc(pedido.id)}/descartar?token=${esc(tk)}" onsubmit="return confirm('¿Quitar este pedido de pendientes? NO se enviará mensaje al cliente.');">
            <button type="submit" class="btn btn-ghost">✕ Descartar</button>
          </form>
        ` : (pedido.status === 'VERIFICADO' || pedido.status === 'ENTREGADO' ? `<span style="color: var(--green); font-weight: 800;">✓ Entregado</span>` : `<span class="meta">${pedido.status === 'POR_ACREDITAR' ? '🕐 OXXO pendiente de acreditación' : esc(pedido.status)}</span>`)}
      </div>
    </div>
  ` : ''}

  <div class="chat-body" id="chatContainer">
    <div class="chat-inner">
    ${msgs.length === 0 ? `
      <div class="meta" style="text-align: center; margin: 40px auto;">No hay mensajes registrados con este cliente.</div>
    ` : (() => {
      let diaAnterior = '';
      return msgs.map(m => {
        const esBot = m.from === 'bot';
        const esOperador = m.from === 'operador';
        const rol = esBot ? 'bot' : (esOperador ? 'operator' : 'client');
        const label = esBot ? '🤖 Bot' : (esOperador ? '👤 Operador' : esc(nombre));
        const dia = diaCorto(m.timestamp);
        const sep = dia && dia !== diaAnterior ? `<div class="dia">${dia}</div>` : '';
        diaAnterior = dia || diaAnterior;
        return `${sep}
        <div class="msg ${rol}">
          <div class="msg-badge">${label}</div>
          <div class="txt">${esc(m.text || '')}</div>
          ${m.type === 'audio' && (m.mediaUrl || m.mediaId) ? `<audio controls preload="none" src="${m.mediaUrl ? esc(conToken(m.mediaUrl, tk)) : `/panel/audio/${esc(phone)}/${esc(m.mediaId)}?token=${esc(tk)}`}"></audio>` : m.mediaUrl ? `<img src="${esc(conToken(m.mediaUrl, tk))}" alt="Adjunto" loading="lazy" onclick="window.open(this.src)">` : ''}
          <div class="msg-time">${horaCorta(m.timestamp)}</div>
        </div>`;
      }).join('');
    })()}
    </div>
  </div>

  ${cajaCombo(phone, lead, tk)}
  ${require('./qrPeru').caja(phone, lead, tk, esc)}
  <!-- Atajos de respuesta rápida -->
  <div class="snippets-bar">
    <button type="button" class="chip" data-texto="${esc(textoCuentas)}" onclick="pegarTexto(this.dataset.texto)">💳 Enviar cuentas</button>
    <button type="button" class="chip" onclick="pegarTexto('¡Hola! 📄 Ya recibí tu comprobante, estamos verificando el ingreso en la cuenta. En 1 minuto te entrego tus accesos 🙌')">⏳ Verificando comprobante</button>
    <button type="button" class="chip" onclick="pegarTexto('¡Confirmadísimo tu pago! 🎉 Aquí tienes el enlace oficial para descargar tus 3 Libros y los 3 Bonos de Regalo:\\n\\n🔗 ${esc(settings.driveLink)}\\n\\n¡Muchos éxitos en tu emprendimiento dulce! 🍰')">🚀 Enviar link Drive</button>
  </div>

  <footer>
    <form class="chat-form" id="formTexto" method="POST" action="/api/chats/${esc(phone)}/responder?token=${esc(tk)}">
      <textarea name="mensaje" id="inputMensaje" class="chat-input" rows="1" placeholder="Escribe o graba…" title="Al responder, el bot se queda callado en este chat" required autocomplete="off"></textarea>
      <button type="button" class="send-btn mic" id="btnMic" title="Grabar una nota de voz" aria-label="Grabar una nota de voz">🎙️</button>
      <button type="submit" class="send-btn" title="Enviar" aria-label="Enviar">➤</button>
    </form>
    <div class="voz" id="vozCaja" hidden>
      <div class="voz-top"><span id="vozTexto"></span><button type="button" class="voz-x" id="vozCancelar" aria-label="Cancelar">✕</button></div>
      <audio id="vozAudio" controls hidden></audio>
      <div class="grid2">
        <button type="button" class="btn btn-ghost" id="vozOtra" hidden>🔄 Grabar otra vez</button>
        <button type="button" class="btn btn-green" id="vozMandar" hidden>➤ Mandar</button>
      </div>
      <button type="button" class="btn btn-parar" id="vozParar" hidden>⏹ Terminar</button>
    </div>
  </footer>

  <script>window.CHAT = ${JSON.stringify({ id: String(phone), tk }).replace(/</g, '\\u003c')};</script>
  <script>${VOZ}</script>
  <script>
    var container = document.getElementById('chatContainer');
    container.scrollTop = container.scrollHeight;
    var input = document.getElementById('inputMensaje');
    function ajustar() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }
    input.addEventListener('input', ajustar);
    // Pidió un combo y el mensaje lleva un precio: que quede claro qué incluye (29-dic)
    var pideCombo = !!document.querySelector('.combo[open]');
    document.getElementById('formTexto').addEventListener('submit', function (e) {
      if (pideCombo && /\d{2}[.,]?\d{3}/.test(input.value) && !confirm('Este cliente espera el precio de un combo. ¿Tu mensaje dice si el precio es por las dos guías o por una? Si no, usa el cuadro del combo.')) e.preventDefault();
    });
    function pegarTexto(t) { input.value = t; ajustar(); input.focus(); }
    function toggleAcc() { document.getElementById('acciones').classList.toggle('on'); }
  </script>
</body>
</html>`;
}

module.exports = {
  renderChat
};
