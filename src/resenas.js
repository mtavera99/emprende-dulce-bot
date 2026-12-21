// 21-dic: reseñas reales de compradores.
// Unas horas después de la entrega (dentro de las 24 h de WhatsApp) el bot le pregunta qué le pareció;
// si responde algo positivo, le pide permiso para compartirlo solo con su primer nombre.
// Solo las que tienen permiso se le muestran a quien desconfía. Nunca se inventa una.
const fs = require('fs');
const path = require('path');
const store = require('./store');
const ventas = require('./ventas');

const ARCHIVO = () => path.join(store.dataDir(), 'resenas.json');
const DESDE_MS = 2 * 3600e3;   // se pide 2 h después de pagar
const HASTA_MS = 20 * 3600e3;  // y hasta 20 h después (después se pierde la ventana de 24 h)
const ACTIVO = process.env.RESENAS_ACTIVO !== '0';

function leer() { try { return JSON.parse(fs.readFileSync(ARCHIVO(), 'utf8')); } catch (e) { return []; } }
function escribir(lista) { const f = ARCHIVO(); fs.writeFileSync(f + '.tmp', JSON.stringify(lista, null, 2)); fs.renameSync(f + '.tmp', f); }

function nombreDe(lead) {
  try { return require('./cambioProducto').nombre(lead.producto, lead.guia) || ''; } catch (e) { return ''; }
}
function primerNombre(phone) {
  const p = ((store.obtenerConversacion(phone) || {}).perfil || {}).nombre || '';
  const n = String(p).trim().split(/\s+/)[0].replace(/[^\p{L}]/gu, '');
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : '';
}

function textoPedir(lead) {
  const nom = nombreDe(lead);
  return `¡Hola! 🙌 ¿Ya pudiste abrir ${nom ? `tu *${nom}*` : 'tu material'}? ¿Qué te pareció?\n\nCuéntame en una frase o en un audio 😊 Nos ayuda mucho a mejorar.`;
}

// Quién está listo para que se le pida la reseña
function candidato(lead, conv, ahora = Date.now()) {
  if (!lead || lead.status !== 'PAGADO' || !lead.paidAt || lead.resena || lead.intl) return false;
  const t = ahora - lead.paidAt;
  if (t < DESDE_MS || t > HASTA_MS) return false;
  if (!conv || conv.pausado || lead.paused || lead.optOut || ventas.esperaPersona(lead)) return false;
  const ult = store.ultimoDelCliente(conv);
  if (!ult || ahora - ult > 22 * 3600e3) return false;          // fuera de la ventana de 24 h
  if (ahora - ult < 30 * 60e3) return false;                     // está conversando: no se interrumpe
  if (lead.oferta2 && !lead.oferta2.respuesta && ahora - (lead.oferta2.at || 0) < 3 * 3600e3) return false;
  if (store.comprobantePendiente(lead.phone)) return false;
  if (require('./aporte').esAporte(lead, lead.phone)) return false; // aporte voluntario: ya tiene su propio flujo
  return true;
}

async function pedirPendientes(waService, ahora = Date.now()) {
  if (!ACTIVO || ventas.enHorarioSilencio(ahora)) return 0;
  const convs = store.todasLasConversaciones();
  let n = 0;
  for (const lead of store.getAllLeads()) {
    if (!candidato(lead, convs[lead.phone], ahora)) continue;
    const texto = textoPedir(lead);
    try {
      await waService.sendTextMessage(lead.phone, texto);
      store.agregarMensaje(lead.phone, { from: 'bot', text: `[PIDE RESEÑA] ${texto}`, type: 'text' });
      store.saveLead(lead.phone, { resena: { estado: 'pedida', pedidaAt: ahora } });
      n++;
    } catch (e) {
      console.error(`[RESEÑA] No salió a +${lead.phone}:`, e.message);
    }
  }
  return n;
}

const esNegativa = (t) => /\b(no me (gusto|sirvio|sirve|convence)|malo|mala|pesim\w*|no sirve|esperaba (mas|otra)|estafa\w*|no vale|no es lo que|incomplet\w*|no trae)\b/.test(ventas.normalizar(t));

// ¿Este mensaje es la respuesta a "¿qué te pareció?"? (soporte, pagos y preguntas siguen su camino normal)
function esRespuestaOpinion(texto) {
  const n = ventas.normalizar(texto);
  if (!n || n.split(' ').length < 2 && !/^(excelente|buenisim\w*|genial|super|espectacular|perfect\w*|muy buena?|bacan\w*|chever\w*)$/.test(n)) return false;
  if (ventas.esSoporteDescarga(texto) || ventas.esNoAbre(texto) || ventas.esAvisoPago(texto)) return false;
  // "Muchas gracias" u "ok" solos no son una opinión de la guía
  if (!/\b(buen\w*|excelente|complet\w*|gust\w*|encant\w*|sirv\w*|sirve|genial|super|util|clar\w*|recomend\w*|aprend\w*|bacan\w*|chever\w*|espectacular|perfect\w*|mal\w*|esperaba)\b/.test(n)) return false;
  if (/\b(no (me )?(abre|abrio|carga|descarga|sale|llego)|no he podido|todavia no|aun no|no la he|no lo he|enlace|link)\b/.test(n)) return false;
  if (/[?¿]/.test(texto) && !/\b(excelente|buen\w*|me gusto|me encanto|completa|genial|super)\b/.test(n)) return false;
  return true;
}

// Atiende la respuesta del comprador. Devuelve el texto a decir, o null si el mensaje no era para esto.
function atender(phone, texto, ahora = Date.now()) {
  const lead = store.getLead(phone) || {};
  const r = lead.resena;
  if (!r || ahora - (r.pedidaAt || 0) > 24 * 3600e3) return null;
  const n = ventas.normalizar(texto);
  if (r.estado === 'pedida') {
    if (!esRespuestaOpinion(texto)) return null;
    const limpio = String(texto).replace(/^🎙️\s*/, '').replace(/^"|"$/g, '').trim().slice(0, 400);
    const lista = leer();
    const item = { id: `${phone.slice(-4)}-${ahora}`, phone, nombre: primerNombre(phone), producto: lead.producto, guia: lead.guia || null, titulo: nombreDe(lead), texto: limpio, fecha: ahora, permiso: null, negativa: esNegativa(texto) };
    lista.push(item); escribir(lista);
    if (item.negativa) {
      store.saveLead(phone, { resena: { ...r, estado: 'negativa', id: item.id, respondioAt: ahora } });
      store.marcarAtendido(phone, false); // que el dueño la vea en el panel
      return { texto: 'Gracias por decírmelo con sinceridad 🙏 ¿Qué le faltó o qué esperabas encontrar? Así la mejoramos.' };
    }
    store.saveLead(phone, { resena: { ...r, estado: 'permiso', id: item.id, respondioAt: ahora } });
    return { texto: '¡Qué bueno leer eso, mil gracias! 🙏\n\n¿Nos das permiso de compartir tu comentario con otras personas que están por comprar? Va solo con tu primer nombre, sin tu número.', botones: [{ id: 'resena_si', title: '✅ Sí, compártanlo' }, { id: 'resena_no', title: 'No, gracias' }] };
  }
  if (r.estado === 'permiso') {
    const si = /^(si|sii+|claro|dale|de una|listo|ok|okay|con gusto|si claro|claro que si|si se[nñ]or|si se[nñ]ora|si,? compartanlo|si compartanlo|por supuesto|si puede|si pueden|si,? claro)\b/.test(n) || /compartanlo|compartirlo|pueden compartir/.test(n);
    const no = /^(no|nop|no gracias|mejor no|prefiero que no)\b/.test(n);
    if (!si && !no) { store.saveLead(phone, { resena: { ...r, estado: 'cerrada' } }); return null; }
    const lista = leer(); const it = lista.find((x) => x.id === r.id);
    if (it) { it.permiso = si && !no; it.permisoAt = ahora; escribir(lista); }
    store.saveLead(phone, { resena: { ...r, estado: 'cerrada', permiso: si && !no } });
    return { texto: si && !no ? '¡Mil gracias! 🙌 Le ayuda mucho a otras personas a animarse. Cualquier cosa con tu material, aquí estoy.' : '¡Listo, no lo compartimos! Gracias por contarme 🙌 Cualquier cosa con tu material, aquí estoy.' };
  }
  return null;
}

// Hasta `max` reseñas con permiso: primero de la misma guía o producto, luego de otras guías
function paraMostrar(producto, guia, max = 2) {
  const ok = leer().filter((x) => x.permiso === true && !x.negativa && x.texto && x.texto.length >= 12 && x.texto.length <= 300);
  const misma = ok.filter((x) => (guia ? x.guia === guia : x.producto === producto));
  const familia = ok.filter((x) => !misma.includes(x) && (producto === 'guias' ? x.producto === 'guias' : x.producto === producto));
  return [...misma.reverse(), ...familia.reverse()].slice(0, max);
}

function textoMostrar(producto, guia) {
  const rs = paraMostrar(producto, guia);
  if (!rs.length) return '';
  return '💬 *Lo que nos escribieron compradores* (mensajes reales, con su permiso):\n' +
    rs.map((x) => `“${x.texto}” — ${x.nombre || 'Comprador'}${x.titulo ? `, ${x.titulo.replace(/^gu[ií]a /, 'Guía ')}` : ''}`).join('\n');
}

function todas() { return leer().map(({ phone, ...x }) => ({ ...x, cliente: `···${String(phone).slice(-4)}` })); }

module.exports = { textoPedir, candidato, pedirPendientes, atender, esRespuestaOpinion, esNegativa, paraMostrar, textoMostrar, todas, _leer: leer, _escribir: escribir };
