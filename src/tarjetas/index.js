// 21-dic: tarjetas de entrega real (imagen PNG) para quien desconfía.
// Cada tarjeta muestra una entrega verdadera del registro: el comprobante que mandó el cliente, el mensaje de
// "pago verificado" con la portada de la guía, la hora real de cada uno y, si el cliente respondió algo corto y
// positivo ("¡Gracias, ya me llegó!"), esa respuesta. Nunca lleva nombre, número ni datos del comprobante.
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

function svg(d) {
  const titulo = sinEmojis(d.titulo || 'Guía Visual PDF');
  const tituloLineas = lineas(titulo, 26, 2);
  const respuesta = d.respuesta ? lineas(sinEmojis(d.respuesta), 34, 2) : null;
  const min = d.min && d.min <= 60 ? d.min : null;
  const cover = d.cover ? `data:image/jpeg;base64,${d.cover.toString('base64')}` : null;

  let y = 330; // arranque del chat
  const partes = [];

  // Burbuja del cliente: comprobante (sin mostrar el comprobante)
  const cY = y;
  partes.push(`
    <rect x="96" y="${cY}" width="560" height="150" rx="22" fill="#ffffff"/>
    <path d="M96 ${cY + 22} q-18 -16 -26 -22 h40 z" fill="#ffffff"/>
    <text x="128" y="${cY + 46}" font-family="Inter" font-weight="600" font-size="24" fill="#7a7f87">Cliente (datos ocultos)</text>
    <rect x="128" y="${cY + 66}" width="58" height="58" rx="12" fill="#eef1f4"/>
    <rect x="141" y="${cY + 83}" width="32" height="24" rx="5" fill="none" stroke="#8a93a0" stroke-width="3"/>
    <circle cx="157" cy="${cY + 95}" r="6" fill="none" stroke="#8a93a0" stroke-width="3"/>
    <text x="206" y="${cY + 102}" font-family="Inter" font-weight="600" font-size="30" fill="#1f2328">Comprobante de pago</text>
    <text x="620" y="${cY + 132}" text-anchor="end" font-family="Inter" font-size="22" fill="#8a919a">${esc(horaCO(d.pagoAt || d.entregaAt))}</text>`);
  y += 150 + 34;

  // Burbuja del bot: pago verificado + guía
  const bY = y;
  const bH = 128 + tituloLineas.length * 40;
  partes.push(`
    <rect x="300" y="${bY}" width="684" height="${bH}" rx="22" fill="#d9fdd3"/>
    <path d="M984 ${bY + 22} q18 -16 26 -22 h-40 z" fill="#d9fdd3"/>
    <text x="332" y="${bY + 54}" font-family="Inter" font-weight="700" font-size="32" fill="#1f2328">¡Pago verificado con éxito!</text>
    <text x="332" y="${bY + 98}" font-family="Inter" font-size="28" fill="#1f2328">Aquí tienes tu guía</text>
    ${tituloLineas.map((t, i) => `<text x="332" y="${bY + 140 + i * 40}" font-family="Inter" font-weight="700" font-size="30" fill="#0b6b3a">${esc(t)}</text>`).join('')}
    <text x="912" y="${bY + bH - 22}" text-anchor="end" font-family="Inter" font-size="22" fill="#5f7a66">${esc(horaCO(d.entregaAt))}</text>
    ${dobleCheck(922, bY + bH - 42)}`);
  y += bH + 18;

  // Burbuja del bot: el PDF con la portada real
  const dY = y;
  partes.push(`
    <rect x="300" y="${dY}" width="684" height="196" rx="22" fill="#d9fdd3"/>
    <rect x="318" y="${dY + 18}" width="648" height="124" rx="14" fill="#c8f0c0"/>
    ${cover ? `<clipPath id="cp"><rect x="332" y="${dY + 28}" width="78" height="104" rx="6"/></clipPath><image href="${cover}" x="332" y="${dY + 28}" width="78" height="104" preserveAspectRatio="xMidYMid slice" clip-path="url(#cp)"/>`
    : `<rect x="332" y="${dY + 28}" width="78" height="104" rx="6" fill="#e5484d"/><text x="371" y="${dY + 90}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="24" fill="#fff">PDF</text>`}
    <text x="432" y="${dY + 72}" font-family="Inter" font-weight="600" font-size="27" fill="#1f2328">${esc(lineas(titulo + '.pdf', 30, 1)[0])}</text>
    <text x="432" y="${dY + 112}" font-family="Inter" font-size="23" fill="#5f6b63">PDF · ${esc(d.paginas || '60 páginas')}</text>
    <text x="912" y="${dY + 176}" text-anchor="end" font-family="Inter" font-size="22" fill="#5f7a66">${esc(horaCO(d.entregaAt))}</text>
    ${dobleCheck(922, dY + 156)}`);
  y += 196 + 34;

  // Respuesta real del cliente (si la hay)
  if (respuesta) {
    const rH = 70 + respuesta.length * 40;
    partes.push(`
    <rect x="96" y="${y}" width="600" height="${rH}" rx="22" fill="#ffffff"/>
    <path d="M96 ${y + 22} q-18 -16 -26 -22 h40 z" fill="#ffffff"/>
    ${respuesta.map((t, i) => `<text x="128" y="${y + 52 + i * 40}" font-family="Inter" font-size="30" fill="#1f2328">${esc(t)}</text>`).join('')}
    <text x="664" y="${y + rH - 18}" text-anchor="end" font-family="Inter" font-size="22" fill="#8a919a">${esc(horaCO(d.respuestaAt || d.entregaAt))}</text>`);
    y += rH;
  }

  const chatFin = Math.max(y + 40, 1010);
  const alto = Math.max(H, chatFin + 250);
  const sello = min ? (min <= 1 ? 'Le llegó en 1 minuto' : `Le llegó en ${min} minutos`) : 'Entregada por este chat';
  const compras = Math.floor((Number(d.compras) || 0) / 10) * 10;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f3d2e"/><stop offset="1" stop-color="#0a2a20"/></linearGradient>
    <pattern id="pt" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="#d4ccc0" opacity="0.55"/></pattern>
  </defs>
  <rect width="${W}" height="${alto}" fill="url(#bg)"/>
  <text x="72" y="104" font-family="Inter" font-weight="700" font-size="44" letter-spacing="6" fill="#ffffff">NOVIKA</text>
  <rect x="${W - 72 - 330}" y="62" width="330" height="58" rx="29" fill="#25d366"/>
  <path d="M${W - 72 - 300} 92 l10 10 l20 -22" fill="none" stroke="#0a2a20" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="${W - 72 - 258}" y="101" font-family="Inter" font-weight="700" font-size="25" fill="#0a2a20">ENTREGA REAL</text>
  <text x="72" y="196" font-family="Inter" font-weight="700" font-size="50" fill="#ffffff">Así le llegó su guía a un cliente</text>
  <text x="72" y="248" font-family="Inter" font-size="30" fill="#b9d8c9">${esc(fechaLarga(d.entregaAt, d.ahora))} · tomado de nuestro chat de WhatsApp</text>
  <rect x="48" y="290" width="${W - 96}" height="${chatFin - 290}" rx="32" fill="#efe7de"/>
  <rect x="48" y="290" width="${W - 96}" height="${chatFin - 290}" rx="32" fill="url(#pt)"/>
  ${partes.join('\n')}
  <text x="72" y="${chatFin + 92}" font-family="Inter" font-weight="700" font-size="46" fill="#25d366">${esc(sello)}</text>
  <text x="72" y="${chatFin + 146}" font-family="Inter" font-weight="600" font-size="31" fill="#ffffff">${compras >= 50 ? `Más de ${compras} compras entregadas por este mismo chat` : 'Entregas reales por este mismo chat'}</text>
  <text x="72" y="${alto - 46}" font-family="Inter" font-size="23" fill="#8fb3a3">Nombre, número y comprobante del cliente ocultos por privacidad.</text>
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

// Últimas entregas reales de guías con portada (una por guía), más nuevas primero
function recientes(store, n = 2) {
  const cat = require('../guias/catalogo');
  const vistas = new Set();
  const out = [];
  const pedidos = store.todosLosPedidos()
    .filter((p) => (p.status === 'VERIFICADO' || p.status === 'ENTREGADO') && p.verifiedAt && !p.aporte && (Number(p.amount) || 0) >= 10000)
    .sort((a, b) => b.verifiedAt - a.verifiedAt);
  for (const p of pedidos) {
    if (out.length >= n) break;
    const slug = p.guia || (p.producto === 'guias' ? (store.getLead(p.phone) || {}).guia : null);
    const g = slug && cat.get(slug);
    if (!g || vistas.has(slug) || !cat.existe(slug, 'portada.jpg')) continue;
    const det = detalle(p, store);
    if (!det.pagoAt) continue; // sin comprobante en el chat (aprobado a mano): no se muestra
    vistas.add(slug);
    out.push({ id: p.id, titulo: g.titulo, slug, ...det });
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
    const nombre = crypto.createHash('sha1').update(`${e.id}|${e.respuesta || ''}|${Math.floor(compras / 10)}|${fechaLarga(e.entregaAt)}|v1`).digest('hex').slice(0, 20) + '.png';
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

module.exports = { render, svg, respuestaSegura, detalle, recientes, urls, ruta, horaCO, fechaLarga };
