// 1-ene (pedido del dueño): el cliente de Perú escribe QR, da nombre, DNI y correo, y el QR y el código de PagoEfectivo le llegan a este mismo chat, sin link.
// dLocal no entrega el QR por API: el bot crea el cobro con los datos del cliente, avisa al panel (🙋), una persona abre la página ya llenada,
// saca el QR y lo sube desde el cuadro del chat; el bot se lo manda y, al pagar, la guía sale sola por el aviso de dLocal.
// El DNI y el correo NO se guardan: viven en memoria hasta crear el cobro, y en el chat quedan tapados.
// Se enciende con DLOCALGO_QR_PE=1 (además de DLOCALGO_PE=1).
const { nombrePersona } = require('./oxxoPagina');
const activo = () => process.env.DLOCALGO_QR_PE === '1' && require('./dlocal').listo();
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
const PLAZO = 24 * 3600e3;
const datos = new Map(); // teléfono → { nombre, documento, tipo, correo, at }

const CORREO = /[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[a-z]{2,}/i;
const NUMERO = /\d(?:[ .-]?\d){6,11}/g;
// Lo que se alcanza a leer en un mensaje: "Juan Pérez, DNI 12345678, juan@correo.com", en uno o varios mensajes
function leer(texto) {
  let t = String(texto || ''); const r = {};
  const c = t.match(CORREO); if (c) { r.correo = c[0].replace(/[.]+$/, '').toLowerCase(); t = t.replace(c[0], ' '); }
  const extranjero = /\b(c\.?\s?e\.?|carn[eé])\b/i.test(t);
  for (const x of t.match(NUMERO) || []) {
    const d = x.replace(/\D/g, '');
    if (d.length === 8) Object.assign(r, { documento: d, tipo: 'DNI' });
    else if (d.length === 9 && extranjero) Object.assign(r, { documento: d, tipo: 'CE' });
    else if (!r.documento && !(d.length === 9 && d[0] === '9') && d.length < 11) r.raro = true; // le sobra o le falta un número
  }
  const resto = t.replace(NUMERO, ' ').replace(/\d+/g, ' ')
    .replace(/(^|[^\p{L}])(mis? datos( son)?|nombres?( completos?)?|apellidos?|dni|documento|carn[eé]( de extranjer[ií]a)?|c\.?e\.?|correo( electr[oó]nico)?|e-?mail|gmail|me llamo|mi nombre es|soy|es|son|mi|y|n[uú]mero|nro|de dni)(?=$|[^\p{L}])/giu, '$1 ')
    .replace(/(^|[^\p{L}])(mi|es|y|el|de)(?=$|[^\p{L}])/giu, (m, a, b) => (/^de$/i.test(b) ? m : `${a} `)).replace(/[^\p{L}\s.'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const frase = /\b(hola|buen[oa]s|quiero|puedo|gracias|no|si|sí|ok|pagar|pago|yape|plin|qr|que|qué|para|como|cómo|cuanto|cuánto|link|gu[ií]a|aqu[ií]|est[aá]|tengo|luego|ma[ñn]ana|muestra|por|favor|ya|listo|bueno|dale)\b/i;
  if (resto && !/[?¿]/.test(texto) && !frase.test(resto) && nombrePersona(resto)) r.nombre = nombrePersona(resto);
  return r;
}
const tapar = (texto) => String(texto || '').replace(CORREO, (c) => `${c[0]}•••@•••`).replace(NUMERO, (x) => `••••••${x.replace(/\D/g, '').slice(-2)}`);
const pidiendo = (lead) => !!(activo() && lead && lead.qrPe && lead.qrPe.estado === 'datos' && Date.now() - lead.qrPe.at < PLAZO);
const pideQr = (texto) => /\b(qr|codigo de pago|pago ?efectivo)\b/.test(require('./ventas').normalizar(texto));

// Ya vio cómo pagar y contesta "Yape", "Número" o "pásame el número": se le piden los datos de una, sin hacerle escribir QR
const PIDE_NUMERO = /\b(que|qui|ke|k|q|cual es( el| tu| su)?|cual) (numero|nro|num|celular|yape)\b|\b(numero|nro|num) (de |del |para |pa )?(el |tu |su )?(yape|yapear|yapeo|plin)\b|\b(pasa|pasame|paseme|dame|deme|manda|mandame|envia|enviame|dime|digame) (me )?(el |tu |su |un )?(numero|nro|num)\b/;
const NO_PIDE = /\b(ya (te |le |lo )?(pague|yapee|deposite|transferi|envie|hice)|no (tengo|uso|manejo) (yape|numero)|mi (numero|yape|celular)|otro numero)\b|\b(numero|nro|num) (de|del) (?!(el |tu |su |la )?(yape|plin|cuenta|celular|cel|telefono|pago|contacto)\b)/;
const insiste = (lead, texto) => {
  if (!(lead && lead.intlLinkAt && lead.status === 'ESPERA_PAGO' && Date.now() - lead.intlLinkAt < 72 * 3600e3)) return false;
  const t = require('./ventas').normalizar(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^((el|tu|su|un|con|por|a|de|si|ok|me|das|da|dame|deme|pasa|pasame|paseme|manda|mandame|envia|enviame|cual|es|quiero|prefiero|seria|hola) )*(numero|numerito|nro|num|yape|yapeo|yapear|codigo|celular|cel)( (de|del|para|tu|su|el|yape|yapear|plin|cuenta|celular|numero|pago|pagar|por|favor|porfa|porfavor|gracias))*$/.test(t)) return true;
  // 1-ene: "¿a qué número de Yape pagaría y cuándo me envías?" también es pedir el número
  return t.split(' ').length <= 20 && PIDE_NUMERO.test(t) && !NO_PIDE.test(t);
};

// Primer mensaje de pago: corto. El DNI solo se le pide a quien quiere el QR, para no espantar.
function textoPago(g, precio, yp, tarjeta, medio = null, pp = null) {
  const paypal = pp ? `\n\n🅿️ Con PayPal (${pp.texto}):\n${pp.url}` : ''; // de último, para no enredar (pedido del dueño)
  const cabeza = medio === 'yape' ? `¡Claro! 🙌 Pagas *${soles(precio)}* con tu Yape.` : `¡Claro! 🙌 ${g.icono || '📘'} *${g.titulo}*\n*${soles(precio)}*, pago único`;
  // 1-ene (lo vio el dueño): el link de pago tiene su propio botón de Yape, que abre la app. Va de primero; el QR queda de segunda opción
  if (!yp && /dlocalgo\.com/.test(tarjeta || '')) return `${cabeza}\n\n📱 *Paga directo con tu Yape:*\n👉 ${tarjeta}\nÁbrelo en tu celular, elige *Yape* y pon tus datos. Luego escribe tu número de Yape, toca *Solicitar aprobación* y aprueba en tu app, en *Aprobar compras*.\n\n💳 Ahí mismo puedes pagar con tarjeta o con tu banco.\n\n🔳 ¿Prefieres un *QR* para Yape o Plin? Escribe *QR* y te lo envío por aquí.${paypal}`;
  if (!yp) return `${cabeza}\n\n🔳 Pagas con un *QR* desde *Yape*, *Plin* o *tu banco*, o con un *código* en un agente o bodega.\n\n👉 Escribe *QR* y te lo envío por aquí.${tarjeta ? `\n\n💳 ¿Prefieres tarjeta?\n${tarjeta}` : ''}${paypal}`;
  return `${cabeza}\n\n📱 *Paga con Yape aquí, es súper fácil:*\n👉 ${yp}\nToca el botón y aprueba en tu app.\n\n🔳 ¿Prefieres un *QR* para Yape, Plin o tu banco? Escribe *QR* y te lo envío por aquí.${tarjeta ? `\n\n💳 Con tarjeta:\n${tarjeta}` : ''}${paypal}`;
}
const PIDE = { nombre: '• Nombre y apellido', documento: '• DNI', correo: '• Correo' };
// 1-ene (idea del dueño): dos formas, para que nadie se espante con el DNI. Sin link, solo la segunda.
function textoDatos(precio, medio = null, link = '') {
  const codigo = medio === 'efectivo' || medio === 'cuenta', q = codigo ? 'código de pago' : 'QR';
  if (!link) return `¡Listo! 🙌 Tu *${q}* es único: sale a tu nombre y por *${soles(precio)}* exactos. Por eso el procesador de pagos pide:\n\n${Object.values(PIDE).join('\n')}\n\nMándamelos en un solo mensaje y te lo envío por aquí.\n\n🔒 Solo se usan para tu pago. Nunca te pedimos claves ni códigos de tu Yape o tu banco.`;
  if (!codigo && medio !== 'plin') return `¡Claro! 🙌 Puedes pagar *${soles(precio)}* con tu *Yape* de dos formas:\n\n1️⃣ *Directo, en este link:*\n${link}\nÁbrelo en tu celular, elige *Yape* y pon tus datos. Luego escribe tu número de Yape, toca *Solicitar aprobación* y aprueba en tu app, en *Aprobar compras*.\n\n2️⃣ *Con un QR:*\nMándame tu *nombre y apellido*, *DNI* y *correo*, y te envío el QR a este chat. También sirve con Plin.\n\n🔒 Los datos los pide el procesador de pagos para poner el pago a tu nombre. Nunca te pedimos claves.`;
  return `¡Claro! 🙌 Puedes pagar *${soles(precio)}* ${codigo ? 'con un *código de pago*, en tu banco, un agente o una bodega,' : 'con *Plin*'} de dos formas:\n\n1️⃣ *Tú mismo, en este link:*\n${link}\nElige *Efectivo* y luego *PagoEfectivo*, pon tus datos y te sale el ${q} al momento.\n\n2️⃣ *Te lo saco yo:*\nMándame tu *nombre y apellido*, *DNI* y *correo*, y te envío el ${q} a este chat.\n\n🔒 Los datos los pide el procesador de pagos para poner el pago a tu nombre. Nunca te pedimos claves.`;
}
// 1-ene (dueño): a quien pide "el Yape" le va la imagen de 4 pasos (tutorialYape.js) y este texto con los mismos pasos
const textoPasos = (precio, link) => `¡Claro! 🙌 Paga *${soles(precio)}* con tu *Yape* en 4 pasos:\n\n1️⃣ Abre este link en tu celular y elige *Yape*:\n👉 ${link}\n2️⃣ Pon tu nombre, DNI y correo, y toca *Confirmar pago*\n3️⃣ Escribe tu número de Yape y toca *Solicitar aprobación*\n4️⃣ Abre tu app Yape, entra a *Aprobar compras* y aprueba\n\n✅ Apenas se confirme, tu guía te llega sola a este chat.\n\n🔳 ¿Prefieres un *QR*? Mándame aquí tu *nombre y apellido*, *DNI* y *correo*, y te lo envío.\n\n🔒 Los datos los pide el procesador de pagos para poner el pago a tu nombre. Nunca te pedimos claves.`;
const cuando = () => { const h = (new Date().getUTCHours() + 19) % 24; return h >= 7 && h < 22 ? 'en unos minutos' : 'mañana temprano'; };

// El mismo link de pago que ya tiene; si dLocal falla, sigue solo la opción por el chat
async function linkDe(phone, guia, pen) {
  const g = require('./guias/catalogo').get(guia), perfil = (require('./store').obtenerConversacion(phone) || {}).perfil || {};
  try { return ((await require('./dlocal').crear(phone, { guia, pen, titulo: g ? g.titulo : guia, nombre: perfil.nombre || '' })) || {}).url || ''; }
  catch (e) { console.error('[QR PE] sin link:', e.message.replace(/\d{7,}/g, '•••')); return ''; }
}
// Le pide los datos (o le repite el QR que ya tiene)
async function pedir(phone, flow, { guia, pen, medio = null, pasos = false }) {
  const store = require('./store'), dlocal = require('./dlocal');
  const ya = dlocal.qrDe(phone, guia, pen);
  if (ya && ya.qr) return await enviar(phone, flow, ya);
  if (ya) return await flow.decir(phone, `Ya tengo tus datos 🙌 Estoy sacando tu QR y te llega por aquí ${cuando()}.`);
  store.saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', intlLinkAt: Date.now(), intlPasos: 'qr', rescate: null, qrPe: { estado: 'datos', at: Date.now(), guia, pen, medio } });
  const link = await linkDe(phone, guia, pen);
  if (pasos && link) { await require('./tutorialYape').enviar(phone, flow, pen); return await flow.decir(phone, textoPasos(pen, link)); }
  return await flow.decir(phone, textoDatos(pen, medio, link));
}

// Mensaje mientras se esperan los datos. true = ya quedó contestado; false = sigue el flujo normal
async function recibir(phone, texto, flow) {
  const store = require('./store'), lead = store.getLead(phone) || {}, q = lead.qrPe, n = require('./ventas').normalizar(texto);
  if (!pidiendo(lead)) return false;
  if (/\bno\b.{0,25}\b(dni|datos|documento|correo)\b|\bpara que\b.{0,25}\b(dni|datos|documento|correo)\b|\b(desconfi|estafa|inseguro)/.test(n)) {
    const pago = require('./yapePagina').listo();
    await flow.decir(phone, `Te entiendo 🙌 El *DNI* lo pide el procesador de pagos para que el QR salga a tu nombre y nadie más pueda usarlo. No pedimos claves ni fotos de tu documento.${pago ? '\n\nSi prefieres no darlo, puedes pagar directo con el botón de Yape que te envié.' : ''}\n\n¿Te lo saco? Mándame nombre, DNI y correo.`);
    return true;
  }
  const nuevo = leer(texto), d = { ...(datos.get(phone) || {}), ...Object.fromEntries(Object.entries(nuevo).filter(([k]) => k !== 'raro')), at: Date.now() };
  if (!nuevo.nombre && !nuevo.documento && !nuevo.correo && !nuevo.raro) {
    if (/^((la|el|opcion|con|por) )*(1|uno|primera|link|enlace)$/.test(n.replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim())) {
      const url = await linkDe(phone, q.guia, q.pen);
      if (url) { await flow.decir(phone, `¡Dale! 🙌 Entra aquí:\n${url}\n\n${q.medio ? 'Elige *Efectivo* y luego *PagoEfectivo*, pon tus datos y te sale el QR con su código.' : 'Ábrelo en tu celular, elige *Yape* y pon tus datos. Luego escribe tu número de Yape, toca *Solicitar aprobación* y aprueba en tu app, en *Aprobar compras*.'} Apenas se confirme, tu guía te llega sola a este chat.`); return true; }
    }
    if (/^(2|2️⃣|dos|la 2|la dos|la segunda|opcion 2|ok|okay|listo|dale|si+|ya|claro|qr|el qr|quiero el qr)$/.test(n)) { await flow.decir(phone, `¡Dale! 🙌 Mándame *nombre y apellido*, *DNI* y *correo* en un solo mensaje y te envío tu QR.`); return true; }
    return false; // preguntó otra cosa: contesta la IA y se siguen esperando los datos
  }
  datos.set(phone, d);
  const faltan = Object.keys(PIDE).filter((k) => !d[k]);
  if (faltan.length) {
    await flow.decir(phone, nuevo.raro && !d.documento ? `El *DNI* debe tener *8 números* 🙏 ¿Me lo escribes otra vez?${faltan.length > 1 ? `\n\nTambién me falta:\n${faltan.filter((k) => k !== 'documento').map((k) => PIDE[k]).join('\n')}` : ''}` : `¡Gracias! 🙌 Me falta:\n${faltan.map((k) => PIDE[k]).join('\n')}`);
    return true;
  }
  const g = require('./guias/catalogo').get(q.guia);
  try {
    const c = await require('./dlocal').crearConDatos(phone, { guia: q.guia, pen: q.pen, titulo: g ? g.titulo : q.guia, payer: { name: d.nombre, email: d.correo, document_type: d.tipo || 'DNI', document: d.documento } });
    datos.delete(phone);
    store.saveLead(phone, { qrPe: { estado: 'sacar', at: Date.now(), guia: q.guia, pen: q.pen, id: c.id }, pidePersona: Date.now() }); // 🙋 aviso al celular; sin seguimientos mientras tanto
    store.marcarAtendido(phone, false);
    await flow.decir(phone, `¡Gracias, ${d.nombre.split(' ')[0]}! 🙌 Ya estoy sacando tu QR por *${soles(q.pen)}*. Te llega a este chat ${cuando()}.`);
  } catch (e) {
    console.error('[QR PE] dLocal no creó el cobro:', e.message.replace(/\d{7,}/g, '•••').replace(CORREO, '•••'));
    if (/document/i.test(e.message)) { datos.set(phone, { ...d, documento: undefined, tipo: undefined }); await flow.decir(phone, 'El procesador de pagos no reconoció ese *DNI* 🙏 Revísalo y mándamelo otra vez (son 8 números).'); return true; }
    if (/e-?mail/i.test(e.message)) { datos.set(phone, { ...d, correo: undefined }); await flow.decir(phone, 'El procesador de pagos no reconoció ese *correo* 🙏 Revísalo y mándamelo otra vez.'); return true; }
    datos.delete(phone);
    store.saveLead(phone, { qrPe: null, pidePersona: Date.now() }); store.marcarAtendido(phone, false);
    await flow.decir(phone, `Se me complicó sacar tu QR en este momento 🙏 Una persona lo revisa y te escribe por aquí ${cuando()}.`);
  }
  return true;
}

// El QR con su código, listo para pagar
function textoQr(c) {
  const vence = c.vence ? `\nVence el ${new Date(c.vence).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' })}.` : '';
  return `¡Listo! 🙌 Arriba está tu QR por *${soles(c.pen)}* 👆\n\n🟣 *Con Yape o Plin*\n1️⃣ Guarda la imagen\n2️⃣ Abre tu app y toca *Escanear QR*\n3️⃣ Elige la imagen de tu galería y paga\n\n🔢 *En tu banco, agente o bodega*\nPaga a *PagoEfectivo* con este código: *${c.cip}*${vence}\n\n✅ Apenas se confirme, tu guía en PDF te llega sola a este chat.`;
}
async function enviar(phone, flow, c) {
  const dlocal = require('./dlocal'), store = require('./store');
  const ok = await flow.enviarImagen(phone, dlocal.urlQr(c), `Tu QR para pagar con *Yape* o *Plin* · ${soles(c.pen)}`);
  await flow.decir(phone, ok ? textoQr(c) : textoQr(c).replace(/^[\s\S]*?(?=🔢)/, `¡Listo! 🙌 Este es tu código para pagar *${soles(c.pen)}*:\n\n`));
  store.saveLead(phone, { status: 'ESPERA_PAGO', intlLinkAt: Date.now(), intlPasos: 'qr', pidePersona: null, qrPe: { estado: 'enviado', at: Date.now(), guia: c.guia, pen: c.pen, id: c.id } });
  return ok;
}

// Cuadro en el chat del panel: abrir la página ya llenada, sacar el QR y subirlo
function caja(phone, lead, tk, esc) {
  const q = lead && lead.qrPe;
  if (!activo() || !q || q.estado !== 'sacar') return '';
  const c = require('./dlocal').cobro(q.id);
  if (!c || c.qr || c.pagado) return '';
  return `<details class="combo" open><summary>🔳 Espera su QR por ${soles(q.pen)}</summary>
    <form onsubmit="var f=this,b=f.querySelector('button');b.disabled=true;fetch('/api/dlocal-qr-cliente/${esc(q.id)}?token=${encodeURIComponent(tk)}&cip='+encodeURIComponent(f.cip.value.replace(/\\D/g,''))+'&vence='+encodeURIComponent(f.vence.value),{method:'POST',headers:{'Content-Type':f.img.files[0].type||'image/png'},body:f.img.files[0]}).then(function(r){return r.json()}).then(function(j){if(j.ok)location.reload();else{alert(j.error||'No se pudo enviar');b.disabled=false}}).catch(function(){alert('Sin conexión');b.disabled=false});return false">
      <a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">1. Abrir su página y elegir PagoEfectivo</a>
      <label>2. Imagen del QR <input type="file" name="img" accept="image/png,image/jpeg" required></label>
      <input name="cip" required inputmode="numeric" placeholder="3. Código de PagoEfectivo" aria-label="Código de PagoEfectivo">
      <div class="combo-fin"><input type="date" name="vence" aria-label="Fecha en que vence"><button type="submit" class="btn btn-green">Enviar</button></div>
    </form></details>`;
}

module.exports = { textoPasos, linkDe, activo, leer, tapar, pidiendo, pideQr, insiste, textoPago, textoDatos, textoQr, pedir, recibir, enviar, caja };
