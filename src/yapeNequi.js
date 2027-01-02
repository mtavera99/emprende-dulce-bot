// 1-ene (idea del dueño): en Perú, a quien pide "el Yape" se le enseña a pagar desde su Yape al Nequi de Colombia
// (Remesas → Quiero yapear → Colombia → Nequi), con una imagen de 3 pasos y el mismo método en texto.
// Ayuda oficial: https://www.yape.com.pe/preguntas-frecuentes/remesas/que-es-remesas-al-exterior · Yape cobra S/ 10 fijos (envíos de 0 a 300 soles).
// La comisión la asumimos nosotros (dueño, 1-ene): el cliente envía el precio menos S/ 10 y en total paga lo mismo que vale la guía.
// Si no le sale esa opción: el link con el botón de Yape, el QR y lo demás, como antes (qrPeru.js).
// Se enciende en el panel al escribir el departamento que Yape pide del destinatario. El número y el nombre salen de la configuración.
// El comprobante queda en "Pagos por verificar": aún no se ha visto un pago real. Con YAPE_NEQUI_AUTO=1 se entrega solo si todo cuadra.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fetchReintento } = require('./reintento');
const { titularCuadra, soloDigitos } = require('./comprobanteMx');

const COMISION = 10;
const envio = (pen) => +(Number(pen) - COMISION).toFixed(2); // lo que nos llega
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
const store = () => require('./store');
function cuenta() {
  const s = store().getSettings() || {}, numero = soloDigitos(s.nequiNumero).slice(-10), depto = String(s.yapeNequiDepto || '').trim();
  const nombre = String(s.yapeNequiNombre || s.nequiTitular || '').replace(/\s+/g, ' ').trim(), p = nombre.split(' ');
  if (!depto || !/^3\d{9}$/.test(numero) || p.length < 2) return null;
  const corte = p.length >= 4 ? p.length - 2 : p.length === 3 ? 1 : 1; // "Ana María Pérez Gil" → Ana María / Pérez Gil
  return { numero, bonito: numero.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3'), nombre, nombres: p.slice(0, corte).join(' '), apellidos: p.slice(corte).join(' '), depto };
}
const activo = () => !!cuenta();

// ---------------------------------------------------------------- imagen de 3 pasos
const W = 1500, H = 1000; // horizontal (pedido del dueño): los 3 pasos uno al lado del otro
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MORADO = '#6b1f7c', VERDE = '#00b8a5', TINTA = '#2b1b33', GRIS = '#75697c';
function svg(c, pen) {
  const t = (x, y, s, txt, o = {}) => `<text x="${x}" y="${y}" font-family="Inter" font-size="${s}" font-weight="${o.w || 400}" fill="${o.c || TINTA}"${o.a ? ` text-anchor="${o.a}"` : ''}>${esc(txt)}</text>`;
  const AN = 462, X = [32, 519, 1006], Y = 168, AL = 660;
  const paso = (i, tit) => `<rect x="${X[i]}" y="${Y}" width="${AN}" height="${AL}" rx="34" fill="#fff"/><circle cx="${X[i] + 66}" cy="${Y + 68}" r="40" fill="${VERDE}"/>${t(X[i] + 66, Y + 86, 50, i + 1, { w: 700, c: '#fff', a: 'middle' })}${t(X[i] + 124, Y + 83, 42, tit, { w: 700 })}`;
  const baja = (x, y) => `<path d="M${x} ${y} v40 m-17 -17 l17 17 l17 -17" fill="none" stroke="${VERDE}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  const sigue = (x) => `<circle cx="${x}" cy="${Y + AL / 2}" r="31" fill="${VERDE}"/><path d="M${x - 13} ${Y + AL / 2} h25 m-11 -11 l11 11 l-11 11" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  const boton = (i, y, txt, dib, sub) => `<rect x="${X[i] + 34}" y="${y}" width="${AN - 68}" height="180" rx="30" fill="${MORADO}"/>${dib(X[i] + 96, y + 90)}${sub ? t(X[i] + 156, y + 72, 30, sub, { c: '#eed9f3' }) + t(X[i] + 156, y + 126, 48, txt, { w: 700, c: '#fff' }) : t(X[i] + 156, y + 106, txt.length > 9 ? 37 : 44, txt, { w: 700, c: '#fff' })}`;
  const globo = (x, y) => `<g fill="none" stroke="#fff" stroke-width="6"><circle cx="${x}" cy="${y}" r="34"/><ellipse cx="${x}" cy="${y}" rx="15" ry="34"/><path d="M${x - 34} ${y} h68"/></g>`;
  const avion = (x, y) => `<path d="M${x - 34} ${y + 3} l70 -34 l-25 65 l-16 -24 z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`;
  const bandera = (x, y) => `<clipPath id="b"><circle cx="${x}" cy="${y}" r="38"/></clipPath><g clip-path="url(#b)"><rect x="${x - 38}" y="${y - 38}" width="76" height="38" fill="#fcd116"/><rect x="${x - 38}" y="${y}" width="76" height="19" fill="#003893"/><rect x="${x - 38}" y="${y + 19}" width="76" height="19" fill="#ce1126"/></g>`;
  const cel = (x, y) => `<rect x="${x - 21}" y="${y - 37}" width="42" height="74" rx="10" fill="none" stroke="#fff" stroke-width="6"/><path d="M${x - 7} ${y + 22} h14" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;
  const dato = (k, rot, v, max) => { const y = Y + 152 + k * 104, g = Math.max(25, Math.min(max, Math.floor((AN - 76) / (v.length * 0.585)))); return `${t(X[2] + 40, y, 28, rot, { c: GRIS })}${t(X[2] + 40, y + 47, g, v, { w: 700 })}`; };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${MORADO}"/><circle cx="1440" cy="20" r="210" fill="#7d2b90"/><circle cx="30" cy="990" r="190" fill="#7d2b90"/>
  ${t(W / 2, 108, 68, 'Paga desde tu Yape en 3 pasos', { w: 700, c: '#fff', a: 'middle' })}
  ${paso(0, 'Abre tu Yape')}${boton(0, Y + 162, 'Remesas', globo)}${baja(X[0] + AN / 2, Y + 370)}${boton(0, Y + 440, 'Quiero yapear', avion)}
  ${paso(1, 'Elige')}${boton(1, Y + 162, 'Colombia', bandera)}${baja(X[1] + AN / 2, Y + 370)}${boton(1, Y + 440, 'Nequi', cel, 'Billetera digital')}
  ${paso(2, 'Pon y envía')}${dato(0, 'Monto a enviar', soles(envio(pen)), 50)}${dato(1, 'Celular', `+57 ${c.bonito}`, 46)}${dato(2, 'Nombres', c.nombres, 46)}${dato(3, 'Apellidos', c.apellidos, 46)}${dato(4, 'Departamento', c.depto, 46)}
  ${sigue(506.5)}${sigue(993.5)}
  <rect x="32" y="852" width="1436" height="76" rx="30" fill="${VERDE}"/>
  ${t(W / 2, 903, 38, 'Mándanos la captura por este chat y te enviamos tu guía en PDF', { w: 700, c: '#fff', a: 'middle' })}
  ${t(W / 2, 972, 31, `Con la comisión de Yape (S/ ${COMISION}) pagas ${soles(pen)} en total · Novika`, { c: '#eed9f3', a: 'middle' })}
  </svg>`;
}
function pintar(s) {
  const { Resvg } = require('@resvg/resvg-js');
  const fonts = ['Inter_400Regular.ttf', 'Inter_600SemiBold.ttf', 'Inter_700Bold.ttf'].map((f) => path.join(__dirname, 'tarjetas/fonts', f));
  return new Resvg(s, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
}
// Se dibuja una vez y se guarda con las demás tarjetas; si cambian los datos, sale otra
function guardar(s) {
  const d = path.join(store().dataDir(), 'tarjetas'), n = crypto.createHash('sha1').update(s).digest('hex').slice(0, 20) + '.png';
  fs.mkdirSync(d, { recursive: true });
  if (!fs.existsSync(path.join(d, n))) fs.writeFileSync(path.join(d, n), pintar(s));
  return `${require('./ventas').host()}/tarjetas/${n}`;
}
const render = (c, pen) => pintar(svg(c, pen));
const url = (c, pen) => guardar(svg(c, pen));

// ---------------------------------------------------------------- mensajes
function texto(c, pen, link = '') {
  return `¡Claro! 🙌 Pagas desde tu *Yape* a nuestro *Nequi*, en Colombia:\n\n1️⃣ Abre Yape y toca *Remesas* → *Quiero yapear*\n2️⃣ Elige *Colombia* → *Billetera digital* → *Nequi*\n3️⃣ Envía *${soles(envio(pen))}* con estos datos:\n\n` +
    `📱 Celular: *${c.numero}*\n👤 Nombres: *${c.nombres}*\n👤 Apellidos: *${c.apellidos}*\n📍 Departamento: *${c.depto}*\n\n📸 Mándame aquí la *captura* y te llega tu guía en PDF.\n\nℹ️ Yape suma S/ ${COMISION} de comisión y *la asumimos nosotros*: en total pagas *${soles(pen)}*, el mismo precio de tu guía.` +
    `\n\n*¿No te sale esa opción?*${link ? `\n👉 ${link}\nÁbrelo en tu celular y elige *Yape* (te pide nombre, DNI y correo). Ahí también puedes pagar con tu banco o tarjeta.` : ''}\n🔳 O escribe *QR* y te lo envío por aquí.`;
}
const vigente = (lead) => !!(activo() && lead && lead.yapeNequiAt && Date.now() - lead.yapeNequiAt < 72 * 3600e3);
// "No me sale Remesas", "no me deja", "no tengo esa opción": van las otras formas de pagar
function noLeSale(t) {
  const n = require('./ventas').normalizar(t);
  return n.split(' ').length <= 25 && /\bno (me |le |nos )?(sale|aparece|figura|deja|permite|funciona|abre)\b|\bno (tengo|hay|encuentro|veo|existe|esta) (esa |la |el |lo de |eso de )?(opcion|remesas?|nequi|colombia|quiero yapear)\b|\b(otra|otro) (forma|opcion|manera|medio|modo)\b|\b(muy )?(cara|caro|alta) (la )?comision\b|\bcomision (muy |es |esta )?(alta|cara)\b|\bsin comision\b/.test(n) && !/\b(muestra|pdf|archivo|guia|audio|paginas)\b/.test(n);
}
const repiteNumero = (t) => /\b(numero|nro|num|nombre|apellidos?|departamento|datos|celular)\b/.test(require('./ventas').normalizar(t));
const textoDatos = (c, pen) => `Claro 🙌 Estos son los datos para tu Yape (*Remesas* → *Quiero yapear* → *Colombia* → *Nequi*):\n\n📱 Celular: *${c.numero}*\n👤 Nombres: *${c.nombres}*\n👤 Apellidos: *${c.apellidos}*\n📍 Departamento: *${c.depto}*\n💰 Monto a enviar: *${soles(envio(pen))}* (con la comisión de Yape pagas ${soles(pen)} en total)\n\n📸 Cuando envíes, mándame aquí la captura.\n\nSi no te sale esa opción, dime *no me sale* y te paso otra forma.`;

async function enviar(phone, flow, { guia, pen }) {
  const c = cuenta();
  const link = await require('./qrPeru').linkDe(phone, guia, pen);
  store().saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', intlLinkAt: Date.now(), intlPasos: 'yape', yapeNequiAt: Date.now(), yapeNequiPen: pen, rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
  try { await flow.enviarImagen(phone, url(c, pen), 'Así pagas desde tu Yape 👆'); } catch (e) { console.error('[YAPE→NEQUI] Sin imagen:', e.message); } // el método va completo en el texto
  return await flow.decir(phone, texto(c, pen, link));
}

// ---------------------------------------------------------------- comprobante
const PROMPT = `Eres un auditor de pagos. El cliente está en Perú y debió enviar dinero desde su app Yape (Perú) a una billetera Nequi en Colombia ("¡Yapeaste a Colombia!", Remesas).
Analiza la imagen y responde ÚNICAMENTE un JSON estricto con:
{"es_comprobante": boolean, "app": "yape" | "plin" | "banco" | "pagoefectivo" | "otro", "a_colombia": boolean, "destino": "nequi" | "daviplata" | "bancolombia" | "otro" | "", "monto_soles": number, "comision_soles": number, "recibe_cop": number, "celular_destino": string, "beneficiario": string, "operacion": string, "fecha": string, "estado": "en_proceso" | "recibido" | "rechazado" | "no_se_ve"}
Reglas:
1. "es_comprobante": true solo si el pago ya se hizo. El formulario, el resumen antes de confirmar, un anuncio o una foto cualquiera: false.
2. "monto_soles": lo enviado en soles SIN la comisión. "recibe_cop": lo que recibe el contacto en pesos colombianos. Si no se ve, 0.
3. "celular_destino": solo los dígitos que se vean del celular de quien recibe (si está tapado, los visibles). Si no se ve, "".
4. "operacion": número de operación. Si no se ve, "".
No inventes nada.`;
async function leer(buffer, mimeType = 'image/jpeg') {
  if (!buffer || !buffer.length || !process.env.GEMINI_API_KEY) return null;
  const G = 'https://generativelanguage.googleapis.com';
  for (const [key, model, base] of [[process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL || 'gemini-3.8-flash', process.env.GEMINI_BASE_URL || G], [process.env.GEMINI_AUDIO_API_KEY, process.env.GEMINI_AUDIO_MODEL || 'gemini-3.8-flash', G]].filter(([k]) => k)) {
    try {
      const res = await fetchReintento(`${base.replace(/\/$/, '')}/v1beta/models/${model.trim()}:generateContent?key=${key.trim()}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType, data: buffer.toString('base64') } }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
      if (!res.ok) { console.error(`[YAPE→NEQUI] Lectura del comprobante: HTTP ${res.status}`); continue; }
      const d = await res.json(), j = JSON.parse((d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').replace(/^\s*```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
      if (j && typeof j.es_comprobante === 'boolean') return j;
    } catch (e) { console.error('[YAPE→NEQUI] No se pudo leer el comprobante:', e.message); }
  }
  return null;
}
function evaluar(j, c, pen, repetida) {
  const avisos = [], dig = soloDigitos(j.celular_destino), monto = Number(j.monto_soles) || 0;
  if (repetida) avisos.push('⚠️ ese número de operación ya se usó en otra compra');
  if (j.destino !== 'nequi') avisos.push(j.destino ? `⚠️ el destino es ${j.destino}, no Nequi` : 'no se ve que el destino sea Nequi');
  if (dig.length >= 3 && !c.numero.endsWith(dig.slice(-10))) avisos.push(`⚠️ el celular de destino termina en ${dig.slice(-3)} y el tuyo en ${c.numero.slice(-3)}`);
  if (titularCuadra(j.beneficiario, c.nombre) === false) avisos.push(`⚠️ el nombre de quien recibe (${String(j.beneficiario).slice(0, 60)}) no es el tuyo`);
  if (dig.length < 3 && titularCuadra(j.beneficiario, c.nombre) === null) avisos.push('no se ve a quién se le envió');
  if (!monto) avisos.push('no se lee el valor'); else if (monto < envio(pen) - 0.5) avisos.push(`⚠️ el valor es menor al que debía enviar (${soles(envio(pen))})`);
  if (j.estado === 'rechazado') avisos.push('⚠️ sale como rechazado');
  if (!soloDigitos(j.operacion)) avisos.push('no se ve el número de operación');
  return { avisos, monto };
}
// { pedidoId, ref } = entregar ya · texto = qué decirle al cliente · null = no es un envío de Yape a Colombia
async function recibir(phone, buffer, { mimeType, url: imagen = null } = {}) {
  const s = store(), lead = s.getLead(phone) || {}, c = cuenta();
  if (!vigente(lead) || !c) return null;
  const intl = require('./internacional'), g = intl.guiaDe(phone, lead);
  if (!g || !intl.enPen(g, phone)) return null;
  const pen = Number(lead.yapeNequiPen) || intl.precioGuia(g, lead, phone), j = await leer(buffer, mimeType);
  if (j && (!j.es_comprobante || (!j.a_colombia && !['nequi', 'daviplata', 'bancolombia'].includes(j.destino)))) return null; // otra foto, o un pago de PagoEfectivo o del link
  const h = require('./ventas').horaColombia(), cuando = h >= 7 && h < 22 ? 'en un rato' : 'mañana temprano';
  s.marcarAtendido(phone, false);
  if (j && j.estado === 'rechazado') return 'Recibí tu captura 🙌 Ahí sale que el envío *no se completó*. Revísalo en tu Yape y, si lo vuelves a hacer, mándame la nueva captura.';
  const ref = (j && soloDigitos(j.operacion)) || null;
  const repetida = !!ref && s.todosLosPedidos().some((o) => String(o.reference || '') === `YN-${ref}` && !['DESCARTADO', 'RECHAZADO'].includes(o.status) && !(o.phone === phone && o.status === 'PENDIENTE'));
  const e = j ? evaluar(j, c, pen, repetida) : { avisos: ['no se pudo leer la imagen'], monto: 0 };
  const auto = process.env.YAPE_NEQUI_AUTO === '1' && !e.avisos.length && (s.getSettings() || {}).modoAutoEntregaLeona !== false;
  const montoPen = e.monto || envio(pen), montoUsd = +(montoPen / intl.PAISES['51'].porUsd).toFixed(2), cop = j && Number(j.recibe_cop) > 1000 ? Math.round(Number(j.recibe_cop)) : Math.round(montoUsd * (Number(process.env.INTL_TASA_COP) || 3430));
  const nota = e.avisos.length ? e.avisos.join(' · ') : 'el valor y el destino coinciden';
  const ped = s.crearPedido(phone, { producto: 'guias', guia: g.slug, amount: cop, paymentMethod: 'YAPE_NEQUI', moneda: 'USD', montoUsd, montoPen, pais: 'PE', reference: ref ? `YN-${ref}` : null, status: 'PENDIENTE', comprobanteUrl: imagen,
    ocrData: { bank: 'Yape → Nequi', amount: montoPen, moneda: 'PEN', reference: ref || '', sender: '', reason: auto ? `Aprobado solo: ${nota}.` : `Antes de aprobar, mira en tu Nequi que hayan entrado unos ${cop.toLocaleString('es-CO')} pesos desde Perú. En la imagen: ${nota}.` },
    notas: `Yape → Nequi ${soles(montoPen)} · guía ${g.slug}${e.avisos.length ? ` · ${e.avisos.join(' · ')}` : ''}` });
  if (auto) return { pedidoId: ped.id, ref: `YN-${ref}` };
  return `¡Recibí tu comprobante! 🙌 Estamos confirmando que tu envío haya llegado. Apenas entre, te mando tu guía en PDF por este chat (${cuando}). No tienes que enviar nada más.`;
}

module.exports = { pintar, guardar, activo, cuenta, svg, render, texto, textoDatos, vigente, noLeSale, repiteNumero, enviar, leer, evaluar, recibir };
