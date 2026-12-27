// 21-dic: tarjetas de entrega real (imagen PNG) para quien desconfía.
// Cada tarjeta muestra una entrega verdadera del registro: el comprobante que mandó el cliente, el mensaje de
// "pago verificado" con la portada de la guía, la hora real de cada uno y, si el cliente respondió algo corto y
// positivo ("¡Gracias, ya me llegó!"), esa respuesta. El número sale casi todo oculto (+57 3** *** **42, pedido
// del dueño para que se vea real); nunca nombre ni el comprobante.
// Se dibuja con SVG + resvg (sin IA) y letra Inter (OFL, en ./fonts).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const W = 1080, H = 1350;
const FONTS = ['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf', 'Inter_700Bold.ttf'].map((f) => path.join(__dirname, 'fonts', f));

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sinEmojis = (s) => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu, '').replace(/\s{2,}/g, ' ').trim();

const horaCO = (ms) => new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true })
  .replace(/\s/g, ' ').replace(/a\.\s?m\./, 'a. m.').replace(/p\.\s?m\./, 'p. m.');
const diaCO = (ms) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fechaLarga(ms, ahora = Date.now()) {
  const d = diaCO(ms);
  if (d === diaCO(ahora)) return 'Hoy';
  if (d === diaCO(ahora - 24 * 3600e3)) return 'Ayer';
  return `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;
}

// Corta un texto en líneas de ~max caracteres (Inter: ~0,52 em por letra en promedio)
function lineas(texto, max, tope = 3) {
  const out = [];
  let l = '';
  for (const p of String(texto).split(/\s+/)) {
    if ((l + ' ' + p).trim().length > max && l) { out.push(l); l = p; } else l = (l + ' ' + p).trim();
  }
  if (l) out.push(l);
  if (out.length > tope) { out.length = tope; out[tope - 1] = out[tope - 1].replace(/\s*\S*$/, '') + '…'; }
  return out;
}

const dobleCheck = (x, y, color = '#53bdeb') =>
  `<path d="M${x} ${y + 9} l6 6 l12 -14 M${x + 9} ${y + 15} l3 0 l12 -14" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;

// Número del cliente con casi todos los dígitos ocultos: +57 3** *** **42
// `todo`: sin ningún dígito propio (a quien autorizó compartir su comentario se le prometió "sin tu número")
function mascara(phone, todo = false) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length < 8) return 'Cliente';
  if (todo) return d.startsWith('57') && d.length === 12 ? '+57 3** *** ****' : '+** *** *** ****';
  if (d.startsWith('57') && d.length === 12) return `+57 ${d[2]}** *** **${d.slice(-2)}`;
  return `+${d.slice(0, Math.max(1, d.length - 9))} *** *** **${d.slice(-2)}`;
}

function svg(d) {
  const titulo = sinEmojis(d.titulo || 'Guía Visual PDF');
  const tituloL = lineas(titulo, 30, 3);
  const respuesta = !!d.respuesta;
  const min = d.min && d.min <= 60 ? d.min : null;
  const cover = d.cover ? `data:image/jpeg;base64,${d.cover.toString('base64')}` : null;
  const X0 = 60, X1 = W - 60; // pantalla del chat
  const hora = (ms) => esc(horaCO(ms));
  const ticks = (x, y) => dobleCheck(x, y);
  const partes = [];
  let y = 0;

  // --- encabezado de WhatsApp ---
  const top = 230;
  partes.push(`
  <path d="M${X0} ${top + 30} a30 30 0 0 1 30 -30 h${X1 - X0 - 60} a30 30 0 0 1 30 30 v96 h-${X1 - X0} z" fill="#075e54"/>
  <path d="M${X0 + 46} ${top + 63} l-16 -15 m0 0 l16 -15 m-16 15 h30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" transform="translate(4 15)"/>
  <circle cx="${X0 + 128}" cy="${top + 63}" r="34" fill="#cfd8dc"/>
  <circle cx="${X0 + 128}" cy="${top + 53}" r="13" fill="#ffffff"/>
  <path d="M${X0 + 104} ${top + 88} a24 20 0 0 1 48 0 z" fill="#ffffff"/>
  <text x="${X0 + 180}" y="${top + 57}" font-family="Inter" font-weight="600" font-size="31" fill="#ffffff">${esc(mascara(d.telefono, !!d.comentario))}</text>
  <text x="${X0 + 180}" y="${top + 92}" font-family="Inter" font-size="22" fill="#cde7e1">en línea</text>
  <rect x="${X1 - 168}" y="${top + 50}" width="34" height="26" rx="5" fill="none" stroke="#fff" stroke-width="3.5"/>
  <path d="M${X1 - 132} ${top + 58} l14 -8 v26 l-14 -8 z" fill="#fff"/>
  <path d="M${X1 - 76} ${top + 46} c-4 0 -7 4 -6 8 c3 14 13 24 27 27 c4 1 8 -2 8 -6 v-6 l-9 -3 l-5 5 c-6 -3 -11 -8 -14 -14 l5 -5 l-3 -9 z" fill="#fff"/>`);
  y = top + 126;
  const chatTop = y;
  y += 34;

  // --- chip de fecha ---
  const chip = fechaLarga(d.entregaAt, d.ahora).toUpperCase();
  const cw = 40 + chip.length * 15;
  partes.push(`<rect x="${W / 2 - cw / 2}" y="${y}" width="${cw}" height="46" rx="12" fill="#e1f3fb"/><text x="${W / 2}" y="${y + 31}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="22" fill="#54656f">${esc(chip)}</text>`);
  y += 46 + 28;

  // --- foto del comprobante (borrosa) ---
  const fx = X0 + 40, fw = 430, fh = 300;
  partes.push(`
  <rect x="${fx}" y="${y}" width="${fw}" height="${fh}" rx="16" fill="#ffffff"/>
  <path d="M${fx} ${y + 18} q-16 -14 -22 -18 h36 z" fill="#ffffff"/>
  <clipPath id="cf"><rect x="${fx + 8}" y="${y + 8}" width="${fw - 16}" height="${fh - 16}" rx="12"/></clipPath>
  <g clip-path="url(#cf)">
    <rect x="${fx + 8}" y="${y + 8}" width="${fw - 16}" height="${fh - 16}" fill="#f4f1f8"/>
    <g filter="url(#blur)">
      <rect x="${fx + 8}" y="${y + 8}" width="${fw - 16}" height="70" fill="#6b3fa0"/>
      <circle cx="${fx + fw / 2}" cy="${y + 120}" r="26" fill="#2fbf71"/>
      <rect x="${fx + 90}" y="${y + 160}" width="${fw - 180}" height="22" rx="6" fill="#2b2b3a"/>
      <rect x="${fx + 60}" y="${y + 200}" width="${fw - 120}" height="14" rx="5" fill="#9a97a8"/>
      <rect x="${fx + 60}" y="${y + 226}" width="${fw - 160}" height="14" rx="5" fill="#9a97a8"/>
      <rect x="${fx + 60}" y="${y + 252}" width="${fw - 200}" height="14" rx="5" fill="#9a97a8"/>
    </g>
    <rect x="${fx + fw / 2 - 150}" y="${y + 112}" width="300" height="48" rx="24" fill="#000000" opacity="0.55"/>
    <text x="${fx + fw / 2}" y="${y + 144}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="22" fill="#ffffff">Comprobante (oculto)</text>
    <text x="${fx + fw - 24}" y="${y + fh - 22}" text-anchor="end" font-family="Inter" font-weight="600" font-size="22" fill="#ffffff" filter="url(#sombra)">${hora(d.pagoAt || d.entregaAt)}</text>
  </g>`);
  y += fh + 26;

  // --- mensaje de entrega (texto real del bot) ---
  const bw = 640, bx = X1 - 40 - bw, tx = bx + 28;
  const filas = [];
  let yy = 50;
  filas.push(`<text x="${tx}" y="${y + yy}" font-family="Inter" font-weight="700" font-size="30" fill="#111b21">¡Pago verificado con éxito!</text>`); yy += 56;
  filas.push(`<text x="${tx}" y="${y + yy}" font-family="Inter" font-size="28" fill="#111b21">Aquí tienes tu guía</text>`); yy += 40;
  tituloL.forEach((t) => { filas.push(`<text x="${tx}" y="${y + yy}" font-family="Inter" font-weight="700" font-size="28" fill="#111b21">${esc(t)}</text>`); yy += 40; });
  yy += 16;
  filas.push(`<text x="${tx}" y="${y + yy}" font-family="Inter" font-weight="700" font-size="26" fill="#111b21">Tu enlace personal (guárdalo, es solo tuyo):</text>`); yy += 38;
  filas.push(`<text x="${tx}" y="${y + yy}" font-family="Inter" font-size="24" fill="#027eb5" text-decoration="underline">emprende-dulce-bot.onrender.com/acceso/•••</text>`); yy += 30;
  const bh = yy + 46;
  partes.push(`
  <rect x="${bx}" y="${y}" width="${bw}" height="${bh}" rx="16" fill="#d9fdd3"/>
  <path d="M${bx + bw} ${y + 18} q16 -14 22 -18 h-36 z" fill="#d9fdd3"/>
  ${filas.join('\n  ')}
  <text x="${bx + bw - 58}" y="${y + bh - 16}" text-anchor="end" font-family="Inter" font-size="21" fill="#667781">${hora(d.entregaAt)}</text>
  ${ticks(bx + bw - 50, y + bh - 36)}`);
  y += bh + 14;

  // --- el PDF (vista previa con la portada real) ---
  const dh = 330;
  partes.push(`
  <rect x="${bx}" y="${y}" width="${bw}" height="${dh}" rx="16" fill="#d9fdd3"/>
  <clipPath id="cd"><rect x="${bx + 8}" y="${y + 8}" width="${bw - 16}" height="190" rx="10"/></clipPath>
  ${cover ? `<image href="${cover}" x="${bx + 8}" y="${y + 8}" width="${bw - 16}" height="190" preserveAspectRatio="xMidYMin slice" clip-path="url(#cd)"/>` : `<rect x="${bx + 8}" y="${y + 8}" width="${bw - 16}" height="190" rx="10" fill="#c8e6c0"/>`}
  <rect x="${bx + 8}" y="${y + 198}" width="${bw - 16}" height="84" fill="#cdf3c5"/>
  <rect x="${bx + 24}" y="${y + 214}" width="42" height="52" rx="5" fill="#e5484d"/>
  <text x="${bx + 45}" y="${y + 247}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="15" fill="#ffffff">PDF</text>
  <text x="${bx + 82}" y="${y + 236}" font-family="Inter" font-weight="600" font-size="25" fill="#111b21">${esc(lineas(titulo + '.pdf', 34, 1)[0])}</text>
  <text x="${bx + 82}" y="${y + 266}" font-family="Inter" font-size="21" fill="#667781">${esc(d.paginas || '60 páginas')} • PDF</text>
  <text x="${bx + bw - 58}" y="${y + dh - 16}" text-anchor="end" font-family="Inter" font-size="21" fill="#667781">${hora(d.entregaAt)}</text>
  ${ticks(bx + bw - 50, y + dh - 36)}`);
  y += dh + 26;

  const burbuja = (texto, ms) => {
    const l = lineas(sinEmojis(texto), 30, 2);
    const rw = Math.min(52 + Math.max(...l.map((t) => t.length)) * 16.5 + 130, 640);
    const rh = 34 + l.length * 40 + 8;
    partes.push(`
  <rect x="${fx}" y="${y}" width="${rw}" height="${rh}" rx="16" fill="#ffffff"/>
  <path d="M${fx} ${y + 18} q-16 -14 -22 -18 h36 z" fill="#ffffff"/>
  ${l.map((t, i) => `<text x="${fx + 26}" y="${y + 50 + i * 40}" font-family="Inter" font-size="29" fill="#111b21">${esc(t)}</text>`).join('')}
  <text x="${fx + rw - 20}" y="${y + rh - 14}" text-anchor="end" font-family="Inter" font-size="21" fill="#667781">${hora(ms)}</text>`);
    y += rh + 26;
  };

  // --- respuesta real del cliente ---
  if (respuesta) burbuja(d.respuesta, d.respuestaAt || d.entregaAt);

  // --- comentario que el cliente autorizó compartir: la pregunta que se le hizo y lo que contestó ---
  if (d.comentario) {
    if (diaCO(d.comentarioAt) !== diaCO(d.entregaAt)) {
      const c2 = fechaLarga(d.comentarioAt, d.ahora).toUpperCase();
      const w2 = 40 + c2.length * 15;
      partes.push(`<rect x="${W / 2 - w2 / 2}" y="${y}" width="${w2}" height="46" rx="12" fill="#e1f3fb"/><text x="${W / 2}" y="${y + 31}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="22" fill="#54656f">${esc(c2)}</text>`);
      y += 46 + 24;
    }
    const pw = 520, ph = 128, px = X1 - 40 - pw;
    partes.push(`
  <rect x="${px}" y="${y}" width="${pw}" height="${ph}" rx="16" fill="#d9fdd3"/>
  <path d="M${px + pw} ${y + 18} q16 -14 22 -18 h-36 z" fill="#d9fdd3"/>
  <text x="${px + 28}" y="${y + 48}" font-family="Inter" font-size="28" fill="#111b21">¿Ya pudiste abrir tu guía?</text>
  <text x="${px + 28}" y="${y + 88}" font-family="Inter" font-size="28" fill="#111b21">¿Qué te pareció?</text>
  <text x="${px + pw - 58}" y="${y + ph - 16}" text-anchor="end" font-family="Inter" font-size="21" fill="#667781">${hora(d.preguntaAt)}</text>
  ${ticks(px + pw - 50, y + ph - 36)}`);
    y += ph + 26;
    burbuja(d.comentario, d.comentarioAt);
  }

  const chatFin = y + 10;
  const alto = chatFin + 230;
  const sello = min ? (min <= 1 ? 'Le llegó en 1 minuto' : `Le llegó en ${min} minutos`) : 'Entregada por este chat';
  const compras = Math.floor((Number(d.compras) || 0) / 10) * 10;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#103f30"/><stop offset="1" stop-color="#08261d"/></linearGradient>
    <pattern id="pt" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1.8" fill="#cfc4b6" opacity="0.6"/><circle cx="28" cy="26" r="1.4" fill="#cfc4b6" opacity="0.45"/></pattern>
    <filter id="blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="sombra"><feDropShadow dx="0" dy="1" stdDeviation="1.5" flood-color="#000" flood-opacity="0.6"/></filter>
    <filter id="marco" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#000" flood-opacity="0.45"/></filter>
  </defs>
  <rect width="${W}" height="${alto}" fill="url(#bg)"/>
  <text x="72" y="98" font-family="Inter" font-weight="700" font-size="40" letter-spacing="6" fill="#ffffff">NOVIKA</text>
  <rect x="${W - 72 - 300}" y="58" width="300" height="54" rx="27" fill="#25d366"/>
  <path d="M${W - 72 - 270} 86 l9 9 l18 -20" fill="none" stroke="#08261d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="${W - 72 - 232}" y="94" font-family="Inter" font-weight="700" font-size="23" fill="#08261d">ENTREGA REAL</text>
  <text x="72" y="178" font-family="Inter" font-weight="700" font-size="46" fill="#ffffff">Así le llegó su guía a un cliente</text>
  <g filter="url(#marco)"><rect x="${X0}" y="${top}" width="${X1 - X0}" height="${chatFin - top}" rx="30" fill="#efeae2"/></g>
  <rect x="${X0}" y="${chatTop}" width="${X1 - X0}" height="${chatFin - chatTop - 30}" fill="url(#pt)"/>
  ${partes.join('\n')}
  <text x="72" y="${chatFin + 86}" font-family="Inter" font-weight="700" font-size="46" fill="#25d366">${esc(sello)}</text>
  <text x="72" y="${chatFin + 138}" font-family="Inter" font-weight="600" font-size="30" fill="#ffffff">${compras >= 50 ? `Más de ${compras} compras entregadas por este mismo chat` : 'Entregas reales por este mismo chat'}</text>
  <text x="72" y="${alto - 36}" font-family="Inter" font-size="22" fill="#8fb3a3">Captura de nuestro chat · número del cliente y comprobante ocultos por privacidad.</text>
</svg>`;
}

function render(d) {
  const { Resvg } = require('@resvg/resvg-js');
  const r = new Resvg(svg(d), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'original' } });
  return r.render().asPng();
}

// ---------- datos reales del bot ----------
const POSITIVA = /(gracias|me lleg|ya lleg|recib|excelente|perfect|muy buen|buen[ií]sim|s[uú]per|genial|bendicion|chever|bac[aá]n|listo|qued[oó] (muy )?bien|completa|me gust|encant)/i;
const NEGATIVA = /(\d|@|http|no me|no le|no puedo|no abre|no sirve|no carga|no descarg|no funciona|no aparece|no veo|robo|robar|estafa|mentira|error|problema|ayuda|\?)/i;
const PERMITIDAS = new Set(['Dios', 'Manuel', 'Novika', 'Gracias', 'Muchas', 'Mil', 'Listo', 'Excelente', 'Perfecto', 'Ok', 'Que', 'Qué', 'Muy', 'Súper', 'Super', 'Bendiciones', 'Ya', 'Me', 'Recibido', 'Recibida', 'Genial', 'Buenas', 'Buenos', 'Buen', 'Hola', 'Amén', 'Feliz']);

// Respuesta corta y positiva del cliente, sin nombres propios ni números
function respuestaSegura(texto) {
  const t = sinEmojis(texto);
  if (t.length < 4 || t.length > 90 || !POSITIVA.test(t) || NEGATIVA.test(t)) return null;
  const palabras = t.split(/\s+/);
  if (palabras.slice(1).some((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p) && !PERMITIDAS.has(p.replace(/[^\wáéíóúñÁÉÍÓÚÑ]/g, '')))) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Una entrega del registro con sus horas reales tomadas del chat
function detalle(pedido, store) {
  const conv = (store.obtenerConversacion(pedido.phone) || {}).messages || [];
  const fin = pedido.verifiedAt;
  const entrega = conv.find((m) => m.from !== 'cliente' && /Pago verificado con éxito/.test(m.text || '') && m.timestamp >= fin - 10 * 60e3);
  const entregaAt = entrega ? entrega.timestamp : fin;
  const comprobantes = conv.filter((m) => m.from === 'cliente' && m.type === 'image' && /Comprobante enviado/.test(m.text || '') && m.timestamp <= entregaAt + 60e3 && m.timestamp >= entregaAt - 24 * 3600e3);
  const pagoAt = comprobantes.length ? comprobantes[comprobantes.length - 1].timestamp : null;
  let respuesta = null, respuestaAt = null;
  for (const m of conv) {
    if (m.from !== 'cliente' || !(m.timestamp > entregaAt) || m.timestamp > entregaAt + 24 * 3600e3) continue;
    if (m.type && m.type !== 'text') continue;
    respuesta = respuestaSegura(m.text);
    if (respuesta) { respuestaAt = m.timestamp; }
    break; // solo el primer mensaje después de la entrega
  }
  const min = pagoAt ? Math.max(1, Math.round((entregaAt - pagoAt) / 60e3)) : null;
  return { pagoAt, entregaAt, min, respuesta, respuestaAt };
}

// Comentario que el cliente autorizó compartir con el botón "Sí, compártanlo" (21-dic; ya no se piden)
function comentarioAutorizado(phone, store) {
  const conv = (store.obtenerConversacion(phone) || {}).messages || [];
  const iSi = conv.findIndex((m) => m.from === 'cliente' && /S[ií], comp[aá]rtanlo/i.test(m.text || ''));
  if (iSi < 0) return null;
  const iP = conv.findIndex((m, i) => i < iSi && m.from !== 'cliente' && /\[PIDE RESEÑA\]/.test(m.text || ''));
  if (iP < 0) return null;
  const m = conv.slice(iP + 1, iSi).find((x) => x.from === 'cliente' && (!x.type || x.type === 'text'));
  const texto = m && respuestaSegura(m.text);
  return texto ? { comentario: texto, comentarioAt: m.timestamp, preguntaAt: conv[iP].timestamp } : null;
}

// Últimas entregas reales de guías con portada (una por guía), más nuevas primero.
// La que trae un comentario autorizado va siempre de primera.
function recientes(store, n = 2) {
  const cat = require('../guias/catalogo');
  const vistas = new Set();
  const out = [];
  const pedidos = store.todosLosPedidos()
    .filter((p) => (p.status === 'VERIFICADO' || p.status === 'ENTREGADO') && p.verifiedAt && p.paymentMethod !== 'OXXO' && !p.aporte && (Number(p.amount) || 0) >= 10000)
    .sort((a, b) => b.verifiedAt - a.verifiedAt);
  const conComentario = pedidos.map((p) => ({ p, c: comentarioAutorizado(p.phone, store) })).filter((x) => x.c);
  const elegido = conComentario.length ? conComentario[0] : null;
  for (const p of elegido ? [elegido.p, ...pedidos.filter((x) => x !== elegido.p)] : pedidos) {
    if (out.length >= n) break;
    const slug = p.guia || (p.producto === 'guias' ? (store.getLead(p.phone) || {}).guia : null);
    const g = slug && cat.get(slug);
    if (!g || vistas.has(slug) || !cat.existe(slug, 'portada.jpg')) continue;
    const det = detalle(p, store);
    if (!det.pagoAt) continue; // sin comprobante en el chat (aprobado a mano): no se muestra
    vistas.add(slug);
    out.push({ id: p.id, titulo: g.titulo, slug, telefono: p.phone, ...det, ...(elegido && p === elegido.p ? elegido.c : {}) });
  }
  return out;
}

const dir = () => path.join(require('../store').dataDir(), 'tarjetas');

// Devuelve las URLs públicas de las últimas n tarjetas (las crea si no existen)
function urls(store, host, n = 2) {
  const compras = store.contarCompras();
  const d = dir();
  fs.mkdirSync(d, { recursive: true });
  const cat = require('../guias/catalogo');
  return recientes(store, n).map((e) => {
    const nombre = crypto.createHash('sha1').update(`${e.id}|${e.respuesta || ''}|${e.comentario || ''}|${Math.floor(compras / 10)}|${fechaLarga(e.entregaAt)}|v3`).digest('hex').slice(0, 20) + '.png';
    const f = path.join(d, nombre);
    if (!fs.existsSync(f)) {
      const png = render({ ...e, compras, cover: fs.readFileSync(cat.ruta(e.slug, 'portada.jpg')), paginas: '60 páginas' });
      fs.writeFileSync(f, png);
    }
    return `${host}/tarjetas/${nombre}`;
  });
}

function ruta(nombre) {
  if (!/^[a-f0-9]{20}\.png$/.test(nombre)) return null;
  const f = path.join(dir(), nombre);
  return fs.existsSync(f) ? f : null;
}

module.exports = { render, svg, mascara, respuestaSegura, detalle, comentarioAutorizado, recientes, urls, ruta, horaCO, fechaLarga };
