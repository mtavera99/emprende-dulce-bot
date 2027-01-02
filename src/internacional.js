// ============================================================================
// Venta internacional de Moldes (México, Ecuador y demás países fuera de Colombia)
// ----------------------------------------------------------------------------
// Quien escribe desde un número que no es de Colombia y llega por Moldes recibe el embudo en dólares:
//   pitch corto con 2 planes → link de pago de Whop (tarjeta, Apple/Google Pay) creado para él →
//   Whop avisa al webhook /webhooks/whop → el bot registra la venta y entrega su enlace /acceso/<token>.
// No hay Nequi, ni comprobantes, ni OCR: el pago lo confirma Whop.
//
// Variables (Render):
//   WHOP_API_KEY, WHOP_WEBHOOK_SECRET (ws_...), WHOP_ACCOUNT_ID (biz_...), WHOP_PRODUCT_ID (prod_...)
//   Opcionales: WHOP_VARIANT_BASICO / WHOP_VARIANT_COMPLETO (plan_...), WHOP_LINK_BASICO / WHOP_LINK_COMPLETO
//   (link fijo si no hay API), INTL_PRECIO_BASICO (4.99), INTL_PRECIO_COMPLETO (9.99),
//   INTL_PRECIO_COMPLETO_DESCUENTO (6.99), INTL_TASA_COP (3430), INTERNACIONAL_ACTIVO=0 para apagarlo.
//   WHOP_METODOS_MX: medios locales ya activos en Whop para México, separados por coma ("oxxo,spei"). Whop los activa solo
//   después de verificar la identidad del dueño; mientras esté vacío el bot no los ofrece.
//   WHOP_METODOS_PE: igual para Perú. Por defecto "yape" (29-dic); "ninguno" deja solo tarjeta.
//
// Guías en soles (29-dic): info.json con "pen" (22.9), "penDescuento" (17.9), "penAntes" (39), "pais":"PE" y "base". Todo por el link de Whop.
// Guías en pesos mexicanos (26-dic): info.json con "mxn" (149), "mxnDescuento" (119), "mxnAntes" (289), "pais":"MX" y "base".
// ============================================================================
const { fetchReintento } = require('./reintento');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Prefijo → país. Colombia (57) no está: allá sigue el flujo de siempre en pesos.
const PAISES = {
  '52': { codigo: 'MX', nombre: 'México', bandera: '🇲🇽', moneda: 'MXN', porUsd: 19.9, local: (v) => `$${Math.round(v)} MXN` },
  '593': { codigo: 'EC', nombre: 'Ecuador', bandera: '🇪🇨', moneda: 'USD', porUsd: 1, local: null },
  '51': { codigo: 'PE', nombre: 'Perú', bandera: '🇵🇪', moneda: 'PEN', porUsd: 3.5, local: (v) => `S/ ${Math.round(v)}` },
  '56': { codigo: 'CL', nombre: 'Chile', bandera: '🇨🇱', moneda: 'CLP', porUsd: 950, local: (v) => `$${Math.round(v / 100) * 100} CLP` },
  '54': { codigo: 'AR', nombre: 'Argentina', bandera: '🇦🇷', moneda: 'USD', porUsd: 1, local: null },
  '591': { codigo: 'BO', nombre: 'Bolivia', bandera: '🇧🇴', moneda: 'USD', porUsd: 1, local: null },
  '502': { codigo: 'GT', nombre: 'Guatemala', bandera: '🇬🇹', moneda: 'USD', porUsd: 1, local: null },
  '503': { codigo: 'SV', nombre: 'El Salvador', bandera: '🇸🇻', moneda: 'USD', porUsd: 1, local: null },
  '504': { codigo: 'HN', nombre: 'Honduras', bandera: '🇭🇳', moneda: 'USD', porUsd: 1, local: null },
  '505': { codigo: 'NI', nombre: 'Nicaragua', bandera: '🇳🇮', moneda: 'USD', porUsd: 1, local: null },
  '506': { codigo: 'CR', nombre: 'Costa Rica', bandera: '🇨🇷', moneda: 'USD', porUsd: 1, local: null },
  '507': { codigo: 'PA', nombre: 'Panamá', bandera: '🇵🇦', moneda: 'USD', porUsd: 1, local: null },
  '1': { codigo: 'US', nombre: 'Estados Unidos', bandera: '🇺🇸', moneda: 'USD', porUsd: 1, local: null },
  '34': { codigo: 'ES', nombre: 'España', bandera: '🇪🇸', moneda: 'USD', porUsd: 1, local: null },
  '598': { codigo: 'UY', nombre: 'Uruguay', bandera: '🇺🇾', moneda: 'USD', porUsd: 1, local: null },
  '595': { codigo: 'PY', nombre: 'Paraguay', bandera: '🇵🇾', moneda: 'USD', porUsd: 1, local: null },
  '58': { codigo: 'VE', nombre: 'Venezuela', bandera: '🇻🇪', moneda: 'USD', porUsd: 1, local: null },
  '1809': { codigo: 'DO', nombre: 'República Dominicana', bandera: '🇩🇴', moneda: 'USD', porUsd: 1, local: null }
};
const PREFIJOS = Object.keys(PAISES).sort((a, b) => b.length - a.length);

function activo() { return process.env.INTERNACIONAL_ACTIVO !== '0'; }

function pais(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d || d.startsWith('57')) return null;
  // 27-dic: número de Estados Unidos (u otro país) de alguien que dijo que está en México: paga como en México
  const pre = (require('./store').getLead(d) || {}).paisDicho === 'MX' ? '52' : PREFIJOS.find((p) => d.startsWith(p));
  return pre ? { prefijo: pre, ...PAISES[pre] } : null;
}

// Afuera se venden Moldes y las guías marcadas con precio en dólares ("usd" en su info.json).
// Un número extranjero que pregunta por un kit colombiano (o una guía solo para Colombia) sigue el flujo normal.
function guiaDe(phone, lead) {
  const l = lead || require('./store').getLead(phone) || {};
  const g = l.guia && require('./guias/catalogo').get(l.guia);
  return g && (Number(g.usd) > 0 || local(g, phone)) ? g : null;
}
// "Estoy en México, ¿cómo puedo pagar?" ("soy de México" no cuenta: puede vivir afuera)
function diceQueEstaEnMexico(texto) {
  const n = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /\b(estoy|vivo|resido|radico|me encuentro|ando|estamos|vivimos)( \w+){0,2} en (el |la )?(ciudad de |estado de )?mexico\b/.test(n) && !/\bno (estoy|vivo|resido|radico|me encuentro|ando)\b/.test(n);
}
// ¿Esta guía se le cobra en pesos mexicanos a este número?
function enMxn(g, phone) { const p = pais(phone); return !!(g && Number(g.mxn) > 0 && p && p.codigo === 'MX'); }
// ¿Y en soles? (29-dic, guías de Perú)
function enPen(g, phone) { const p = pais(phone); return !!(g && Number(g.pen) > 0 && p && p.codigo === 'PE'); }
// Moneda propia en la que se le cobra: 'MXN', 'PEN' o null (dólares)
function local(g, phone) { return enMxn(g, phone) ? 'MXN' : enPen(g, phone) ? 'PEN' : null; }
const conYape = () => String(process.env.WHOP_METODOS_PE == null ? 'yape' : process.env.WHOP_METODOS_PE).toLowerCase().includes('yape');
// OXXO y SPEI solo se nombran si ya están activos en Whop
function metodosMx() { return String(process.env.WHOP_METODOS_MX || '').toLowerCase().split(/[ ,]+/).filter((m) => ['oxxo', 'spei'].includes(m)); }
// 27-dic: cuenta mexicana del dueño para recibir SPEI directo (se carga en el panel; nunca va en el código). Sin ella, todo por Whop.
// 2-ene (dueño): Littio rechaza pagos cuando entran muchos seguidos, así que hay una segunda CLABE (clabeMx2). clabeTurno dice cuál
// reciben los clientes: '1' a '4' (solo esa), 'sin1' (turnar todas menos la 1) o 'turnar'. Hasta 4 cuentas. Cada cliente conserva la suya (lead.cuentaMx = últimos 4) mientras siga en uso.
function cuentasMx() {
  const s = require('./store').getSettings() || {};
  const c = require('./comprobanteMx'), titular = s.clabeTitularMx || s.nequiTitular || '';
  // titular = completo, solo para comparar; al cliente le sale tapado (solo se dice si lo necesita para transferir: textoTitular)
  // La 3 y la 4 pueden estar a nombre de otra persona (clabeTitularMx3, clabeTitularMx4); vacío = el titular de siempre
  return [s.clabeMx, s.clabeMx2, s.clabeMx3, s.clabeMx4].map((v, i) => ({ clabe: String(v || '').replace(/\D/g, ''), n: i + 1, titular: s['clabeTitularMx' + (i + 1)] || titular })).filter((x) => c.clabeValida(x.clabe))
    .map((x) => ({ ...x, tapado: c.taparTitular(x.titular), banco: c.bancoDe(x.clabe) }));
}
// La cuenta que ya recibió el cliente. Quien la recibió antes del 2-ene no la tiene anotada: era la primera
const suCuentaMx = (phone) => { const t = cuentasMx(); return t.find((x) => x.clabe.slice(-4) === (require('./store').getLead(phone) || {}).cuentaMx) || t[0] || null; };
// 2-ene: Littio (STP) pide más o menos un pago por hora. Turnando, la que recibió uno hace menos de una hora descansa, si hay otra libre
function descansaMx(x) {
  if (x.banco !== 'STP') return false;
  const fin = x.clabe.slice(-4), desde = Date.now() - 3600e3;
  return require('./store').todosLosPedidos().some((o) => o.pais === 'MX' && o.paymentMethod === 'SPEI' && (o.createdAt || 0) > desde && !['DESCARTADO', 'RECHAZADO'].includes(o.status) && String(o.notas || '').includes(`···${fin}`));
}
// Con teléfono: la cuenta que le toca a ese cliente (y se le deja asignada). Sin teléfono: solo para saber si hay cuenta y el titular.
function cuentaMx(phone = null) {
  const store = require('./store'), s = store.getSettings() || {}, todas = cuentasMx();
  const modo = String(s.clabeTurno || 'turnar'), solo = modo === 'sin1' ? todas.filter((x) => x.n !== 1) : todas.filter((x) => String(x.n) === modo);
  const uso = solo.length ? solo : todas;
  if (!phone || !uso.length) return uso[0] || null;
  const suya = uso.find((x) => x.clabe.slice(-4) === (store.getLead(phone) || {}).cuentaMx);
  if (suya) return suya;
  let c = uso[0];
  if (uso.length > 1) { const t = (Number(s.turnoMx) || 0) + 1, fila = uso.map((_, i) => uso[(t + i) % uso.length]); c = fila.find((x) => !descansaMx(x)) || fila[0]; store.updateSettings({ turnoMx: t % 1000 }); }
  store.saveLead(phone, { cuentaMx: c.clabe.slice(-4) });
  return c;
}
function textoMetodos(moneda) {
  if (moneda === 'PEN' && require('./dlocal').listo()) return 'Yape, Plin, código PagoEfectivo, tu banco o tarjeta';
  if (moneda === 'PEN') return `${conYape() ? 'Yape, ' : ''}tarjeta de débito o crédito, Apple Pay o Google Pay`;
  const mxn = !!moneda;
  const loc = mxn ? metodosMx() : [], cta = mxn && cuentaMx();
  return `${cta ? 'transferencia, ' : ''}${loc.includes('oxxo') ? 'OXXO, ' : ''}${loc.includes('spei') && !cta ? 'transferencia SPEI, ' : ''}tarjeta de débito o crédito, Apple Pay o Google Pay`;
}
const pesosMx = (v) => `$${Number(v)} MXN`;
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
function esInternacional(phone, producto = 'moldes', lead = null) {
  if (!activo() || !pais(phone)) return false;
  if (producto === 'moldes') return true;
  return producto === 'guias' && !!guiaDe(phone, lead);
}
// Precio de la guía en la moneda del cliente (lleno y con el descuento del último seguimiento)
function precioGuia(g, lead = {}, phone = '') {
  const mxn = enMxn(g, phone);
  if (enPen(g, phone)) return lead.intlDescuento ? Number(g.penDescuento) || +(g.pen * 0.8).toFixed(2) : Number(g.pen);
  const lleno = mxn ? Number(g.mxn) : Number(g && g.usd) || 7.99;
  const desc = Number(mxn ? g.mxnDescuento : g && g.usdDescuento) || (mxn ? Math.round(lleno * 0.8) : Math.max(1, +(lleno - 2).toFixed(2)));
  return lead.intlDescuento ? desc : lleno;
}
// "$149 MXN" en México, "S/ 22.90" en Perú; "US$7.99" en los demás
function monto(g, phone, v) { return enMxn(g, phone) ? pesosMx(v) : enPen(g, phone) ? soles(v) : usd(v); }
function montoTexto(g, phone, v) { return local(g, phone) ? `*${monto(g, phone, v)}*` : precioTexto(v, pais(phone)); }

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
function planes() {
  return {
    basico: { id: 'basico', planAcceso: 'basico', nombre: 'Plan Básico', usd: num(process.env.INTL_PRECIO_BASICO, 4.99), emoji: '🧵' },
    completo: { id: 'completo', planAcceso: 'master', nombre: 'Plan Completo', usd: num(process.env.INTL_PRECIO_COMPLETO, 9.99), emoji: '👑',
      descuento: num(process.env.INTL_PRECIO_COMPLETO_DESCUENTO, 6.99) }
  };
}
function usd(v) { return `US$${Number(v).toFixed(2)}`; }
// "US$9.99 (≈ $185 MXN)"
function precioTexto(v, p) {
  const extra = p && p.local ? ` (≈ ${p.local(v * p.porUsd)})` : '';
  return `*${usd(v)}*${extra}`;
}

function moldesDe(plan) {
  try { return require('./planes').moldesDe(plan); } catch (_) { return plan === 'master' ? 5258 : 2420; }
}
const miles = (n) => Number(n).toLocaleString('es-CO');

// Plan que nombra el cliente: "el completo", "el de 9.99", "el básico", "1", "2"
// phone/lead (opcionales): reconoce también el precio en moneda local que se mostró ("el de $185")
function elegido(texto, phone = null, lead = {}) {
  const n = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\$/g, '');
  const p = phone ? pais(phone) : null;
  if (p && p.porUsd) {
    const montos = (n.match(/\d[\d.,]*/g) || []).map((x) => Number(x.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')));
    const cerca = (usd) => montos.some((m) => m >= 20 && Math.abs(m - usd * p.porUsd) <= Math.max(3, usd * p.porUsd * 0.06));
    if (cerca(precioPara('completo', lead)) || cerca(planes().completo.usd)) return 'completo';
    if (cerca(planes().basico.usd)) return 'basico';
  }
  if (/^(1|uno|el 1|opcion 1)$/.test(n.trim()) || /\b(plan|el|opcion) (1|uno|primero)\b|\bel primero\b/.test(n) || /\b(completo|master|todo|el mas completo|premium|9[.,]99|el de 9|el de 10)\b/.test(n)) return 'completo';
  if (/^(2|dos|el 2|opcion 2)$/.test(n.trim()) || /\b(plan|el|opcion) (2|dos|segundo)\b|\bel segundo\b/.test(n) || /\b(basico|sencillo|el mas barato|4[.,]99|el de 4|el de 5)\b/.test(n)) return 'basico';
  return null;
}

// ---------------------------------------------------------------------------- textos
function textoPitch(phone) {
  const p = pais(phone);
  const pl = planes();
  const bas = moldesDe('basico'), comp = moldesDe('master');
  return `${p ? p.bandera + ' ' : ''}¡Hola! Bienvenida 🙌 Este es el *Mega Pack de Patrones de Costura en PDF* para imprimir en casa (hoja Carta o A4), con todas las tallas.\n\n` +
    `👑 *1. Plan Completo* ${precioTexto(pl.completo.usd, p)} ⭐ _el más elegido_\n` +
    `+${miles(comp)} patrones: vestidos, blusas, pantalones, faldas, deportiva en licra, lencería, corsetería, infantil, bebé, mascotas, bolsos, uniformes y *tallas grandes 3XL–5XL* + bonos (manual de costura, guía de telas, tabla de medidas y calculadora de costos para vender tus prendas).\n\n` +
    `🧵 *2. Plan Básico* ${precioTexto(pl.basico.usd, p)}\n` +
    `+${miles(bas)} patrones de las 10 colecciones principales + los 4 bonos.\n\n` +
    `💳 Pago único y seguro con tarjeta de débito o crédito, Apple Pay o Google Pay. Recibes tu acceso aquí mismo al instante, de por vida.\n\n` +
    `¿Cuál prefieres? También te puedo enviar *gratis* un patrón completo para que veas la calidad 🎁`;
}
function botonesPitch() {
  const pl = planes();
  return [
    { id: 'intl_completo', title: `👑 Completo ${usd(pl.completo.usd)}`.slice(0, 20) },
    { id: 'intl_basico', title: `🧵 Básico ${usd(pl.basico.usd)}`.slice(0, 20) },
    { id: 'muestra', title: '🎁 Muestra gratis' }
  ];
}
function textoLink(phone, planId, precio, url) {
  const p = pais(phone);
  const pl = planes()[planId];
  return `¡Excelente elección! ${pl.emoji} *${pl.nombre}* por ${precioTexto(precio, p)} (pago único).\n\n` +
    `👉 Paga aquí, es seguro: ${url}\n\n` +
    `Aceptamos tarjeta de débito o crédito, Apple Pay y Google Pay. Apenas se apruebe el pago te llega por este chat tu *enlace personal de descarga* automáticamente (1 a 2 minutos) 🙌`;
}
function textoDespuesMuestra(phone) {
  const p = pais(phone);
  const pl = planes();
  return `Así de completo viene cada patrón 👆 Imprimes al 100 %, unes las hojas por las marcas y cortas.\n\n` +
    `Si te gustó, el *Plan Completo* (+${miles(moldesDe('master'))} patrones) queda en ${precioTexto(pl.completo.usd, p)} y el *Básico* en ${precioTexto(pl.basico.usd, p)}. Responde *1* o *2* y te envío tu link de pago 🧵`;
}
// Con OXXO el pago tarda más que con tarjeta: no se le dice "1 a 2 minutos"
function textoAvisoPago(phone = '', g = null) {
  if (enMxn(g, phone) && cuentaMx()) return `¡Gracias! 🙌 Si pagaste por *transferencia*, mándame aquí la captura del comprobante y te llega tu guía. ` +
    `Si pagaste con el link (OXXO o tarjeta), se confirma solo y tu guía te llega a este chat; en OXXO puede tardar, guarda tu ticket.`;
  if (enMxn(g, phone) && metodosMx().includes('oxxo')) return `¡Gracias! 🙌 El pago se confirma solo y tu guía te llega aquí. Con tarjeta o SPEI es en minutos; si pagaste en *OXXO*, puede tardar más en confirmarse (guarda tu ticket). ` +
    `Si pagaste con tarjeta y ya pasaron más de 5 minutos, escríbeme el *correo* con el que pagaste y lo reviso.`;
  if (enPen(g, phone)) return `¡Gracias! 🙌 El pago con el link se confirma solo y tu guía te llega a este chat en 1 a 2 minutos. ` +
    `Si ya pasaron más de 5 minutos, escríbeme el *correo* que pusiste al pagar, o mándame la captura, y lo revisamos.`;
  return `¡Gracias! 🙌 El pago se confirma solo: apenas Whop lo aprueba te llega aquí tu enlace de descarga (1 a 2 minutos). ` +
    `Si ya pasaron más de 5 minutos y no te llegó, escríbeme el *correo* con el que pagaste y lo reviso de inmediato.`;
}
function textoImagen(phone = '', g = null) {
  if (enMxn(g, phone) && metodosMx().includes('oxxo')) return `Recibí tu imagen 🙌 Si es tu ticket de *OXXO* o tu comprobante, guárdalo: el pago con el link se confirma solo y tu guía te llega a este chat. OXXO puede tardar más que la tarjeta. ` +
    `Si necesitas ayuda, escríbeme el *correo* que pusiste al pagar y lo reviso.`;
  return `Recibí tu imagen 🙌 Si es un comprobante: aquí no hace falta enviarlo, el pago con el link se confirma solo y tu enlace llega automáticamente. ` +
    `Si pagaste y no te ha llegado en 5 minutos, escríbeme el *correo* con el que pagaste y lo reviso.`;
}
// Cliente de afuera que desconfía: sin cuentas a nombre de nadie ni Nequi; paga en la página de Whop
function textoConfianzaGuia(phone, g, { lineaCompras = '', entregas = '', vioMuestra = false } = {}) {
  if (!vioMuestra) return `Te entiendo, hay mucho engaño en internet 🙏 No te pido que confíes: *mira primero el material*.${lineaCompras ? ` ${lineaCompras.trim()}` : ''}\n\n` +
    `Te mando gratis unas páginas de la guía para que las revises antes de pagar. Si te convence, la compras; si no, no pierdes nada.`;
  return ['Te entiendo 🙏 Por internet roban mucho y está bien que preguntes. Así funciona con nosotros:',
    [lineaCompras ? `✅ ${lineaCompras.trim()}` : '',
      enMxn(g, phone) && cuentaMx()
        ? `✅ Pagas por transferencia desde tu banco${suCuentaMx(phone).tapado && ((require('./store').getLead(phone) || {}).cuentaMx || new Set(cuentasMx().map((x) => x.titular)).size < 2) ? ` a nombre de ${suCuentaMx(phone).tapado}` : ''}, o con OXXO y tarjeta en la página segura de *Whop*. Nosotros nunca vemos los datos de tu tarjeta.`
        : `✅ Pagas en la página segura ${enPen(g, phone) && require('./dlocal').listo() ? 'del *procesador de pagos*' : 'de *Whop*'} (${textoMetodos(local(g, phone))}). Nosotros nunca vemos los datos de tu tarjeta.`,
      '✅ Apenas se confirma el pago, la guía te llega aquí mismo en PDF.'].filter(Boolean).join('\n'),
    entregas, '¿Tienes alguna otra duda antes de decidir?'].filter(Boolean).join('\n\n');
}
function textoRescate(tipo, lead = {}) {
  return tipo === 'muestra'
    ? `¿Pudiste abrir el patrón de muestra? 🙌 Si te gustó, responde *1* (Completo) o *2* (Básico) y te paso tu link de pago.`
    : `¿Tuviste algún problema con el pago? 🙌 Si tu tarjeta no pasó, prueba con Apple Pay o Google Pay, o cuéntame qué te salió y te ayudo.`;
}
function textoSeguimiento(paso, lead = {}, phone = '') {
  const p = pais(phone || lead.phone);
  const pl = planes();
  if (paso === 1) return `¿Ya viste cómo vienen los patrones? 👆 Cada uno trae todas las tallas a escala real para imprimir en casa.\n\nResponde *1* (Completo ${usd(pl.completo.usd)}) o *2* (Básico ${usd(pl.basico.usd)}) y te paso tu link de pago 🧵`;
  if (paso === 2) return `Dato real: con un solo vestido o un conjunto de licra que vendas ya recuperas lo que cuesta el pack 💸\n\nEl *Plan Completo* trae +${miles(moldesDe('master'))} patrones y la calculadora de costos para ponerle precio a tus prendas. ¿Te paso el link? Responde *1*.`;
  if (paso === 3) return `¿Te quedó alguna duda? 🙌 Puedes pagar con tarjeta de débito, crédito, Apple Pay o Google Pay, y el acceso es de por vida (lo descargas cuando quieras).\n\nResponde *1* (Completo) o *2* (Básico).`;
  return `Último mensaje, no te escribo más 🙏 Solo por hoy te dejo el *Plan Completo* en ${precioTexto(pl.completo.descuento, p)} en lugar de ${usd(pl.completo.usd)}.\n\nResponde *1* y te envío el link con ese precio 🎁`;
}
// Reglas para la IA cuando conversa con un cliente de afuera
function reglasIA(phone, lead = {}) {
  const p = pais(phone);
  const pl = planes();
  const precioComp = lead.intlDescuento ? pl.completo.descuento : pl.completo.usd;
  return `- ESTE CLIENTE ESCRIBE DESDE ${p ? p.nombre.toUpperCase() : 'FUERA DE COLOMBIA'}. Los precios son SOLO en dólares: Plan Completo ${usd(precioComp)} (+${miles(moldesDe('master'))} patrones, tallas grandes, corsetería y licra) y Plan Básico ${usd(pl.basico.usd)} (+${miles(moldesDe('basico'))} patrones). Pago único.
- Se paga con un link seguro (tarjeta de débito o crédito, Apple Pay, Google Pay). NUNCA menciones Nequi, Daviplata, Bancolombia, transferencias, pesos colombianos ni COP.
- Si quiere comprar o pagar, responde SOLO con la palabra [ENVIAR_DATOS_PAGO] y el sistema le envía su link.
- No digas que eres de Colombia ni hables de envíos: es un producto digital que llega por este chat.`;
}

// ---------------------------------------------------------------------------- textos de las guías (dólares o pesos mexicanos)
function textoPitchGuia(phone, g, lead = {}) {
  const p = pais(phone);
  const tam = require('./guias/catalogo').tamano(g);
  const unidades = (g.unidades || []).slice(0, 8).map((u) => `✓ ${u}`).join('\n');
  const precio = precioGuia(g, lead, phone), antes = antesGuia(g, lead, phone);
  return `${p ? p.bandera + ' ' : ''}¡Hola! 🙌 Esta es la guía *${g.titulo}*${tam ? ` (${tam})` : ''}.\n\n` +
    `Cada tema en una ficha ilustrada: paso a paso, dato clave, error común y aplicación práctica.\n\n` +
    (unidades ? `📚 *Qué trae:*\n${unidades}\n\n` : '') +
    `💰 ${antes ? `~${monto(g, phone, antes)}~ ` : ''}${montoTexto(g, phone, precio)} pago único con ${textoMetodos(local(g, phone))}. Te llega en PDF por este chat apenas se confirma el pago.\n\n` +
    (lead.paginasMuestra ? `👆 Así vienen ${g.fichas ? `las ${g.fichas} fichas` : 'todas las fichas'}. ¿La quieres?` : '¿Quieres ver primero una muestra gratis? 🎁');
}
// Precio tachado de la tarjeta (usdAntes / mxnAntes en info.json; por defecto US$12.99 y 289 pesos mexicanos)
function antesGuia(g, lead = {}, phone = '') {
  const a = enMxn(g, phone) ? Number(g.mxnAntes) || 289 : enPen(g, phone) ? Number(g.penAntes) || 39 : Number(g.usdAntes) || 12.99;
  return a > precioGuia(g, lead, phone) ? a : 0;
}
function botonesGuia(g, lead = {}, phone = '') {
  return lead.paginasMuestra
    ? [{ id: 'intl_guia', title: '✅ Sí, la quiero' }, { id: 'muestra', title: '📄 Ver más páginas' }]
    : [{ id: 'intl_guia', title: `💳 Comprar ${monto(g, phone, precioGuia(g, lead, phone))}`.slice(0, 20) }, { id: 'muestra', title: '🎁 Muestra gratis' }];
}
// 27-dic: lo que de verdad pide el link de Whop en OXXO: correo, nombre y dirección, "Pagar", y ahí sale la referencia.
// El primer cliente de México se fue porque esperaba un número de cuenta y no se le explicó.
function pasosMx(medio, precio) {
  return medio === 'spei'
    ? `🏦 *Con SPEI:*\n1️⃣ Abre el link y elige *SPEI*\n2️⃣ Escribe tu correo, tu nombre y tu dirección, y toca *Pagar*\n3️⃣ Te salen los datos para transferir ${pesosMx(precio)} desde tu banco`
    : `🏪 *En OXXO:*\n1️⃣ Abre el link y elige *OXXO*\n2️⃣ Escribe tu correo, tu nombre y tu dirección, y toca *Pagar*\n3️⃣ Te sale tu referencia: enséñala en la caja y paga ${pesosMx(precio)}`;
}
// 29-dic: pide "el número de 16 dígitos" (una tarjeta) para depositar en OXXO: no hay, se paga con un código
function pideTarjeta16(texto) {
  const n = require('./ventas').normalizar(texto);
  if (/\b(pague|deposite|transferi|ticket|comprobante|pago con|pagar con)\b/.test(n)) return false;
  return /\b(16|dieciseis) ?(digitos?|dijitos?|numeros?|cifras)\b/.test(n) || /\b(numero|no|num) de (la |tu |su |una )?tarjeta\b/.test(n);
}
const textoSin16 = () => 'No manejamos número de tarjeta de 16 dígitos 🙌 En OXXO pagas con un *código* que lo reemplaza: en la caja pides pagar un servicio, lo escanean y listo.\n_(La CLABE de 18 dígitos es solo para transferir desde la app de tu banco.)_';
const textoSacamosCodigo = () => 'No te preocupes 🙌 Una persona del equipo te ayuda: saca tu código de OXXO y te lo manda por aquí en un rato, no tienes que llenar nada.\n\nEse código reemplaza el número de 16 dígitos, que no manejamos.';
// 31-dic: "el lunes deposito, donde estoy no hay Oxxo", "vivo en la sierra, aquí no ay Oxxo": no está pidiendo el código de OXXO
function sinOxxo(texto) {
  const n = require('./ventas').normalizar(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ');
  return /\bno (hay|ay|ai|existen?|encuentro|tengo)( (un|una|ningun|ninguna|ni un|ni|tiendas?|cerca|aqui|por aqui|de|algun|mas)){0,3} oxx?os?\b|\boxx?os?\b( (aqui|cerca|por aqui|donde vivo|donde estoy|en mi pueblo))? no (hay|ay|ai|existen?)\b|\bsin oxx?o\b/.test(n);
}
// 31-dic, Perú: "la deseo en Word para mi máquina, sería para el domingo que recargo Yape": se le aclara el formato junto con la espera
const pideWord = (t) => /\b(en|formato) word\b/.test(require('./ventas').normalizar(t));
const textoNoWord = () => 'La guía viene en *PDF*, no en Word, y te sirve igual en la computadora: abres tu enlace ahí y la descargas, sin ocupar espacio en el celular 💻';
// 31-dic: "No tengo cuenta bancaria" recibía otra vez la CLABE: paga en efectivo en OXXO
function sinCuenta(texto) {
  const n = require('./ventas').normalizar(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ');
  return /\bno (tengo|manejo|uso|ocupo|cuento con|dispongo de)( (una|ninguna|ni una|alguna|ni|mi))? (cuentas?|tarjetas?|bancos?)\b(?! (mas|otra|con saldo|suficiente))/.test(n) || /\bsin (cuenta|tarjeta)( bancaria| de banco)?$/.test(n);
}
const textoSinCuenta = (g, lead, phone, codigo) => `Tranquilo 🙌 No necesitas cuenta bancaria. Cuando pases por un *OXXO* pagas en efectivo con un código y te respeto los ${montoTexto(g, phone, precioGuia(g, lead, phone))}.\n\n` +
  (codigo ? require('./oxxoPagina').textoLlevar(codigo) : 'Escríbeme el día que vayas y te mando el código por aquí 😊');
const textoSinOxxo = () => 'Sin problema 🙌 No necesitas tener un OXXO cerca: puedes pagar por *transferencia* desde la app de tu banco o con *tarjeta*. Aquí te dejo los datos 👇';
const textoOtrasFormasMx = () => `Si no tienes un OXXO cerca, también puedes pagar ${cuentaMx() ? 'por *transferencia* desde la app de tu banco o ' : ''}con *tarjeta*.`;
// ¿Pregunta por OXXO, SPEI o un número de cuenta? conLink: ya recibió el link, "la cuenta" a secas también cuenta
function pideMedioMx(texto, conLink = false) {
  const n = require('./ventas').normalizar(texto);
  if (/\b(pague|deposite|transferi|ticket|comprobante)\b/.test(n)) return null; // ya pagó: no es una pregunta
  if (/\boxx?o\b/.test(n) && !sinOxxo(texto)) return 'oxxo';
  if (!/\b(oxx?o|spei|clabe)\b/.test(n) && sinCuenta(texto)) return 'oxxo';
  if (/\b(spei|clabe|transferencia|transferir)\b/.test(n)) return 'spei';
  if (conLink && cuentaMx() && /\bcuenta\b/.test(n)) return 'spei';
  return conLink && !sinOxxo(texto) && /\b(cuenta|numero de (la )?tarjeta|deposito|depositar)\b/.test(n) ? 'oxxo' : null;
}
// 28-dic: avisa que va a pagar en OXXO ("en 2 horas podré ir al oxxo", "mañana le deposito en oxxo"): no está enredado ni pide nada
function avisaQueVaOxxo(texto) {
  const n = require('./ventas').normalizar(texto);
  if (n.includes('?') || !/\b(oxx?o|tienda)\b/.test(n) || seEnredaPagando(texto) || /\b(cuentas?|numero|tarjeta|codigo|referencia|link|datos|como (se )?(pag|hag|deposit)\w*|(reenvi|envi|mand)\w*|pague|deposite|ya (fui|pag\w+)|no (puedo|tengo|hay|voy))\b/.test(n)) return false;
  return /\b(voy|ire|vamos|(podre|puedo|podria|voy a|puedo) (ir|pasar)|paso|pasare|salgo|lo hare|la hare|hago|pagare|(le|te|lo|la) (pago|deposito)|depositare|voy a (pagar|depositar))\b/.test(n);
}
// ¿Se enredó con el pago? (solo se mira cuando ya tiene el link)
function seEnredaPagando(texto) {
  const n = require('./ventas').normalizar(texto);
  return /\b(enred\w*|complic\w*|confus\w*|no (me )?(sale|aparece|deja|abre|carga|funciona|sirve)|no (le )?entiend\w*|no entendi|no se como|no (es|son|esta) (nada )?practic\w*|no puedo (pagar|abrir|entrar|hacer)|(me )?(marca|sale|da) error)\b/.test(n) && !/\b(muestra|pdf|archivo|audio)\b/.test(n);
}
// "Por favor la cuenta", "número de cuenta": quiere pagar, aunque todavía no tenga el link
function pideCuentaMx(texto) {
  const n = require('./ventas').normalizar(texto);
  return n.split(/\s+/).length <= 9 && /\b(la|su|una|de|numero|que) cuenta\b|^cuenta\b/.test(n) && !/\bcuenta (con|que)\b|\bpague\b/.test(n);
}
// 29-dic (dueño): el titular sale tapado; el nombre solo se dice a quien ya tiene la cuenta y lo pregunta o su app se lo pide para transferir
function pideTitular(texto) {
  const o = String(texto || ''), n = require('./ventas').normalizar(texto).replace(/[^a-z0-9? ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 30 || /\b(mi nombre|a mi nombre|factura|recibo|constancia|certificado|diploma)\b/.test(n)) return false;
  if (/^(el )?(titular|beneficiario)( de la cuenta)?\??$/.test(n) || /\basteriscos?\b/.test(n) || /[A-Za-z]{2,4}\*{2,}/.test(o)) return true;
  if (/\b(a|de) (nombre de )?(kien|quien|qien|quen|que persona)\b.{0,25}\b(cuenta|clabe|transf\w*|deposit\w*|nombre)\b|\ba nombre de (kien|quien|qien|quen)\b|\ba que nombre\b/.test(n)) return true;
  if (/\b(que|cual|como|k) (es (el )?)?nombre( completo)? (le )?(pongo|ponemos|escribo|va|lleva|sale|aparece|es|del|de la cuenta)\b|\bnombre (completo )?(del|de el|de la) (beneficiari[oa]|titular|destinatari[oa]|cuenta|dueno|propietari[oa]|persona)\b/.test(n)) return true;
  if (/\b(beneficiari[oa]|titular|destinatari[oa])\b/.test(n) && (/\?/.test(o) || /\b(nombre|quien|cual|completo|pide|piden|falta|pongo|es)\b/.test(n))) return true;
  if (/\b(pide|piden|exige|solicita|necesito|falta|ocupo|dame|deme|pasame|paseme)\b.{0,25}\bnombre\b/.test(n) && !/\b(negocio|guia|correo|producto)\b/.test(n)) return true;
  return /\?/.test(o) && palabrasTitular().some((w) => new RegExp(`\\b${w}\\b`).test(n)) && /\b(cuenta|nombre|es|clabe|transf\w*)\b/.test(n);
}
const palabrasTitular = () => [...new Set(cuentasMx().flatMap((c) => require('./ventas').normalizar(c.titular).split(/\s+/)).filter((w) => w.length > 3))];
const textoTitular = (g, precio, phone = null) => { const c = phone ? suCuentaMx(phone) : cuentaMx(); return `Claro 🙌 La cuenta está a nombre de *${c.titular.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase())}*${c.banco ? `, banco *${c.banco}*` : ''}. Escríbelo así en tu app, sin asteriscos.\n\nRevisa que la CLABE sea la misma que te mandé y que el valor sea *${pesosMx(precio)}*. Cuando la hagas, mándame aquí la captura y te llega tu guía.`; };
const textoAyudaPago = () => 'Qué pena la vuelta 🙏 No tienes que resolverlo solo: una persona del equipo te escribe por aquí y te ayuda paso a paso con el pago. Si puedes, mándame una captura de la pantalla donde te quedaste.';
// Cuenta para transferir + (si hay link) OXXO y tarjeta. La CLABE sale además sola en otro mensaje, para copiarla con un toque.
// Un bloque con título por medio de pago (27-dic, orden tomado de AprendIA). Con medio 'spei' o sin link ni PayPal sale solo la cuenta.
// ox (28-dic): página de un botón que saca el código de OXXO (oxxoPagina.js). Sin ella, OXXO va dentro del link de Whop.
function textoCuentaMx(g, precio, url, medio = null, paypal = '', ox = '', c = cuentaMx()) {
  const oxxo = metodosMx().includes('oxxo');
  const cuenta = `🏦 *TRANSFERENCIA (SPEI)* — llega en minutos\n👉 CLABE: *${c.clabe}*\n` +
    (c.banco ? `Banco: *${c.banco}*${c.banco === 'STP' ? ' (en algunas apps sale como Cuenca)' : ''}\n` : '') +
    (c.tapado ? `A nombre de: ${c.tapado}\n` : '') + `Valor: *${pesosMx(precio)}*`;
  const captura = 'mándame aquí la *captura del comprobante*, donde se vea el valor y a quién se la enviaste, y te llega tu *guía completa en PDF* 🙌';
  if (medio === 'spei' || (!url && !paypal && !ox)) return `¡Claro! ${g.icono || '📘'} *${g.titulo}* por *${pesosMx(precio)}*, pago único.\n\n${cuenta}\n\n📸 Cuando la hagas, ${captura}` +
    (oxxo && url !== null ? '\n\nSi prefieres pagar en *OXXO*, dímelo y te paso los pasos.' : '');
  const link = ox ? `\n\n🏪 *OXXO (efectivo)*\n👉 ${ox}\nAbre el link, toca el botón y te sale tu código para la caja.${url ? `\n\n💳 *TARJETA*\n👉 ${url}` : ''}` : !url ? '' : `\n\n${oxxo ? '🏪 *OXXO O TARJETA*' : '💳 *TARJETA*'}\n👉 ${url}` +
    (oxxo ? '\nPara OXXO: abre el link, elige *OXXO*, escribe tu correo, nombre y dirección, y toca *Pagar*. Te sale la referencia para la caja.' : '');
  return `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${pesosMx(precio)}*, pago único\n\n✅ *Elige cómo pagar:*\n\n${cuenta}${link}` +
    (paypal ? `\n\n🅿️ *PAYPAL*\n👉 ${paypal}` : '') +
    `\n\n📸 *Si transfieres:* ${captura}\n⚡ *Si pagas con ${ox ? `${url ? 'tarjeta' : ''}${url && paypal ? ' o ' : ''}${paypal ? 'PayPal' : ''}${url || paypal ? ':* tu guía te llega sola a este chat.\n🎫 *Si pagas en ' : ''}OXXO:* mándame la foto del ticket y te la envío.` : `${url && paypal ? 'el link o PayPal' : url ? 'el link' : 'PayPal'}:* tu guía te llega sola a este chat${oxxo && url ? ' (en OXXO puede tardar; guarda tu ticket)' : ''}.`}`;
}
// 29-dic, Perú: todo por el link de Whop. Allá esperan "el número de Yape": se les explica que lo eligen en el link.
// yp (29-dic): página de un botón que abre Yape sin llenar el formulario de Whop (yapePagina.js)
// pp (29-dic): link y valor de PayPal; cobra en dólares, por eso va de último y con su monto
// 1-ene: quien no tiene Yape recibe el pago en efectivo, sin el botón de Yape
const textoSinYape = (precio, url) => `Sin Yape también puedes 🙌 Pagas *${soles(precio)}* *en efectivo*, con un código:\n\n1️⃣ Abre este link:\n👉 ${url}\n2️⃣ Elige *Efectivo* → *PagoEfectivo* y te sale tu código\n3️⃣ Díctalo en un *agente o bodega* y pagas ahí\n\nTe pide nombre, DNI y correo: son los datos que pide el *procesador de pagos* para poner el pago a tu nombre.\n\nSi no puedes ir, un familiar o amigo puede pagar tu código por ti. En el mismo link también puedes pagar desde *tu banco* o con *tarjeta*.\n\n✅ Apenas se confirme, tu guía en PDF te llega sola a este chat.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌`;
// 31-dic: link único de dLocal Go (dlocal.js). El dueño vio que "Efectivo → PagoEfectivo" da un código y un QR que se paga con Yape o Plin:
// va de primero, porque allá piden un número y desconfían de un botón
function textoDlocal(g, precio, url, medio = null, pp = null) {
  if (medio === 'efectivo') return textoSinYape(precio, url);
  const opciones = `🟣 *YAPE O PLIN CON QR*\nElige *Efectivo* → *PagoEfectivo*. Te sale un QR: guárdalo y súbelo en tu app desde *Escanear QR*.\n\n🔢 *CÓDIGO PARA AGENTE, BODEGA O TU BANCO*\nEn la misma opción te sale un *código*. Lo das en caja o lo pagas en la app de tu banco como *PagoEfectivo*.\n\n📱 *YAPE DIRECTO*, 🏦 *BANCO* o 💳 *TARJETA*\nTambién los ves ahí.${pp ? `\n\n🅿️ *PAYPAL* (${pp.texto}, cobra en dólares)\n👉 ${pp.url}` : ''}`;
  const fin = 'Te pide nombre, DNI y correo: son los datos que pide el *procesador de pagos* para poner el pago a tu nombre. 🔒 Nunca te pedimos la clave de tu Yape ni de tu banco.\n\n✅ Apenas se confirme, tu guía en PDF te llega sola a este chat.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌';
  const cabeza = medio === 'yape' ? `¡Claro que sí! 🙌 Pagas *${soles(precio)}* con tu Yape. No es un número, es un *QR* que sacas aquí:`
    : medio === 'plin' ? `¡Sí! 🙌 Con *Plin* pagas *${soles(precio)}* usando el *QR* que sacas aquí:`
    : medio === 'cuenta' ? `No manejamos número de cuenta 🙌 En su lugar sacas un *código* aquí y pagas *${soles(precio)}* con él:`
    : `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${soles(precio)}*, pago único\n\n✅ *Abre este link y elige cómo pagar:*`;
  return `${cabeza}\n👉 ${url}\n\n${opciones}\n\n${fin}`;
}
// 31-dic: el QR ya va en la imagen de arriba; aquí van el código y las demás formas de pago
function textoQrPe(g, precio, qr, url, medio = null, pp = null, banco = true) {
  if (medio === 'efectivo') medio = 'cuenta';
  const vence = new Date(qr.vence).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' });
  const cabeza = medio === 'yape' ? `¡Claro que sí! 🙌 Con tu *Yape* pagas *${soles(precio)}* con el QR de arriba 👆`
    : medio === 'plin' ? `¡Sí! 🙌 Con tu *Plin* pagas *${soles(precio)}* con el QR de arriba 👆`
    : medio === 'cuenta' ? `En lugar de un número de cuenta te dejo un *código de pago* 🙌 Pagas *${soles(precio)}* así:`
    : `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${soles(precio)}*, pago único`;
  const codigo = `🔢 *TU BANCO, AGENTE O BODEGA*\nPaga a *PagoEfectivo* con este código: *${qr.cip}*\nVence el ${vence}.`;
  const yape = `🟣 *YAPE O PLIN*\n1️⃣ Guarda la imagen del QR\n2️⃣ Abre tu app y toca *Escanear QR*\n3️⃣ Elige la imagen de tu galería y paga`;
  return `${cabeza}\n\n${medio === 'cuenta' ? `${codigo}\n\n${yape}` : `${yape}\n\n${codigo}`}` +
    (url ? `\n\n💳 *${banco ? 'TARJETA O TRANSFERENCIA' : 'TARJETA'}*\n👉 ${url}` : '') + (pp ? `\n\n🅿️ *PAYPAL* (${pp.texto}, cobra en dólares)\n👉 ${pp.url}` : '') +
    `\n\n🔒 El QR y el código son solo tuyos. El cobro sale a nombre de *PagoEfectivo*, la empresa que recibe el pago.\n\n✅ Apenas se confirme, tu guía en PDF te llega sola a este chat.`;
}
function textoLinkPe(g, precio, url, medio = null, yp = '', pp = null, dl = '') {
  const y = conYape();
  const conPp = pp ? `\n\n🅿️ *Con PayPal* (${pp.texto}, cobra en dólares):\n👉 ${pp.url}` : '';
  if (yp) {
    const boton = `📱 *Con Yape:*\n👉 ${yp}\n1️⃣ Abre el link en el celular donde tienes Yape\n2️⃣ Toca el botón morado y luego *Abrir Yape*\n3️⃣ Aprueba *${soles(precio)}* en tu app`;
    const tarjeta = (url ? `\n\n💳 *Con tarjeta:*\n👉 ${url}` : '') + conPp, cierre = '\n\n✅ Apenas se confirme, tu guía en PDF te llega sola a este chat. No tienes que mandar captura.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌';
    if (dl) { // 31-dic: segunda opción, un solo link de dLocal con QR, código, bancos y tarjeta (2,99 %; en Whop la tarjeta cuesta 4,9 % + US$0,30)
      // Pedido del dueño: no nombrar a dLocal (genera desconfianza); se dice que los datos los pide el procesador de pagos. El DNI se avisa antes de abrir.
      const datos = 'Te pide nombre, DNI y correo: son los datos que pide el *procesador de pagos* para poner el pago a tu nombre.';
      const conQr = '🔳 *QR para Yape o Plin:* elige *Efectivo* → *PagoEfectivo*. Ahí también te sale un *código* para agente o bodega', conBanco = '🏦 *Tu banco:* elige *Transferencia bancaria* (BCP, Interbank, BBVA, Scotiabank, Banco de la Nación y más)', conTarjeta = '💳 *Tarjeta:* débito o crédito';
      const otras = (...l) => `👉 ${dl}\n${l.join('\n')}\n\n${datos}`, titulo = '*Con QR, tu banco o tarjeta:*';
      if (medio === 'plin') return `¡Sí! 🙌 Con *Plin* pagas *${soles(precio)}* con un QR que sacas aquí:\n${otras(conQr, conBanco, conTarjeta)}\n\n¿Tienes Yape? Es más rápido, sin llenar datos:\n👉 ${yp}${conPp}${cierre}`;
      if (medio === 'cuenta') return `¡Claro! 🙌 Puedes pagar *${soles(precio)}* desde tu banco. No es un número de cuenta: eliges tu banco en este link y sigues los pasos:\n${otras(conBanco, conQr, conTarjeta)}\n\n${boton}${conPp}${cierre}`;
      if (medio === 'efectivo') return textoSinYape(precio, dl);
      if (medio === 'yape') return `¡Claro que sí! 🙌 Pagas *${soles(precio)}* con tu Yape. No es un número: así el pago queda a tu nombre y tu guía te llega sola. Tienes dos formas:\n\n${boton}\n\n${titulo}\n${otras(conQr, conBanco, conTarjeta)}\n\n🔒 Apruebas dentro de tu Yape. Nunca te pedimos tu clave.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌`;
      return `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${soles(precio)}*, pago único\n\n${boton.replace('*Con Yape:*', '*Con Yape* (lo más rápido, sin DNI):')}\n\n${titulo}\n${otras(conQr, conBanco, conTarjeta)}${conPp}${cierre}`;
    }
    if (medio === 'plin') return `Por ahora no recibimos *Plin* 🙏 Puedes pagar así:\n\n${boton}${tarjeta}${cierre}`;
    if (medio === 'cuenta' || medio === 'efectivo') return `No manejamos número de cuenta ni depósito 🙌 Pagas *${soles(precio)}* así:\n\n${boton}${tarjeta}${cierre}`;
    // 30-dic: 5 clientes recibieron el botón y ninguno lo tocó; 3 pidieron "el número". Se explica por qué es un botón, y detrás van entregas reales
    if (medio === 'yape') return `¡Claro que sí! 🙌 Pagas con tu Yape, pero *con un botón en lugar de un número*: así el pago queda a tu nombre y tu guía te llega sola, sin mandar captura.\n\n📱 *Paga ${soles(precio)} con Yape:*\n👉 ${yp}\n\nÁbrelo en el celular donde tienes Yape, toca *Pagar con Yape* y aprueba en tu app.\n\n🔒 Apruebas dentro de tu Yape. Nunca te pedimos tu clave.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌`;
    return `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${soles(precio)}*, pago único\n\n${boton}${tarjeta}${cierre}`;
  }
  const pasos = y ? `📱 *Con Yape:*\n1️⃣ Abre el link y elige *Yape*\n2️⃣ Escribe tu correo, celular, nombre y dirección (los pide la plataforma de pago) y toca *Pagar*\n3️⃣ Se abre Yape: ahí apruebas el pago de *${soles(precio)}*` : '';
  const fin = '✅ Apenas se confirme, tu guía en PDF te llega sola a este chat. No tienes que mandar captura.\n\nSi te atoras en un paso, dime en cuál y te ayudo 🙌';
  if (medio === 'plin') return `Por ahora no recibimos *Plin* 🙏 Puedes pagar con ${textoMetodos('PEN')}:\n\n👉 ${url}${pasos ? '\n\n' + pasos : ''}${conPp}\n\n${fin}`;
  if (medio === 'cuenta' || medio === 'efectivo') return `No manejamos número de cuenta ni depósito 🙌 Pagas *${soles(precio)}* en este link seguro${y ? ', con *Yape* o tarjeta' : ', con tarjeta'}:\n\n👉 ${url}${pasos ? '\n\n' + pasos : ''}${conPp}\n\n${fin}`;
  if (medio === 'yape' && y) return `¡Claro que sí! 🙌 El Yape se hace desde este link: así tu pago se confirma solo y no tienes que copiar ningún número.\n\n👉 ${url}\n\n${pasos}\n\n${fin}`;
  return `¡Excelente! ${g.icono || '📘'} *${g.titulo}*\n*Total: ${soles(precio)}*, pago único\n\n👉 Paga aquí, es seguro: ${url}\n\n${pasos ? pasos + '\n\n💳 También puedes pagar con tarjeta, Apple Pay o Google Pay en el mismo link.' : `Puedes pagar con ${textoMetodos('PEN')}.`}${conPp}\n\n${fin}`;
}
// "No tengo Yape", "no tengo pues yape" (1-ene: recibía otra vez cómo pagar con Yape). "No tengo tarjeta, solo Yape" sí lo tiene.
const sinYape = (n) => /\bsin yape\b|\bno (tengo|uso|manejo|cuento con|hay)( (pues|ni|el|la|mi|un|app|aplicacion|aplicativo|de|del|cuenta|todavia|aun|en|nada|ese|eso|plin|tarjeta ni|plin ni))* yape\b|\byape (pues )?no (tengo|uso|manejo)\b/.test(n);
// ¿Pregunta por Yape, Plin o un número de cuenta? (Perú)
function pideMedioPe(texto) {
  const n = require('./ventas').normalizar(texto);
  if (/\b(yapee|yapie|pague|transferi|deposite|comprobante)\b/.test(n)) return null; // ya pagó: no es una pregunta
  if (/\bplin(ear|eo)?\b/.test(n) && !/\byap\w*/.test(n)) return 'plin';
  if (/\byap(e|es|ear|eo|earte|earle|iar)\b/.test(n)) return sinYape(n) ? 'efectivo' : 'yape';
  return n.split(' ').length <= 14 && /\b(numero|nro) de cuenta\b|\b(la|su|tu|una|que) cuenta\b(?! (con|que|de que))|\b(cci|bcp|interbank|bbva|scotiabank|transferencia|transferir|deposito|depositar|pagoefectivo)\b/.test(n) ? 'cuenta' : null;
}
function yaYapeo(texto) {
  const n = require('./ventas').normalizar(texto);
  return /\b(yapee|yapie)\b/.test(n) && !/\b(no|cuando|si|apenas) (te |le |les )?(yapee|yapie)\b/.test(n);
}
function textoLinkGuia(phone, g, precio, url, medio = null, paypal = '', ox = '', yp = '', pp = null, dl = '') {
  if (enPen(g, phone)) return textoLinkPe(g, precio, url, medio, yp, pp, dl);
  const mxn = enMxn(g, phone);
  if (mxn && cuentaMx() && medio !== 'oxxo') return textoCuentaMx(g, precio, url, medio, paypal, ox, cuentaMx(phone));
  if (ox && medio === 'oxxo') return `Claro 🙌 En OXXO no necesitas número de cuenta: pagas con un código. Aquí sacas el tuyo para pagar *${pesosMx(precio)}*:\n\n👉 ${ox}\n\nAbre el link y toca el botón rojo. El código te sale ahí mismo y también te llega a este chat 🏪\n\nPagas en efectivo en la caja, me mandas la *foto del ticket* y te envío tu guía 📘`;
  if (ox) return `¡Excelente! ${g.icono || '📘'} *${g.titulo}* por *${pesosMx(precio)}*, pago único.\n\n🏪 *OXXO (efectivo)*\n👉 ${ox}\nAbre el link, toca el botón y te sale tu código para la caja.` +
    (url ? `\n\n💳 *Tarjeta${metodosMx().includes('spei') ? ' o SPEI' : ''}*\n👉 ${url}` : '') + '\n\nSi pagas en OXXO, mándame la *foto del ticket* y te envío tu guía 📘';
  const loc = mxn ? metodosMx() : [];
  if (medio && loc.includes(medio)) return `Claro 🙌 ${mxn && cuentaMx() ? 'En OXXO se paga con una referencia que te da el link' : `Aquí no hay un número de cuenta fijo: el link te da ${medio === 'spei' ? 'los datos para transferir' : 'tu propia referencia'}`}.\n\n` +
    `👉 ${url}\n\n${pasosMx(medio, precio)}\n\nTu guía te llega sola por este chat apenas se confirme${medio === 'oxxo' ? ' (en OXXO puede tardar; guarda tu ticket)' : ''}. Si te atoras en un paso, dime en cuál y te ayudo.`;
  return `¡Excelente! ${g.icono || '📘'} *${g.titulo}* por ${montoTexto(g, phone, precio)} (pago único).\n\n` +
    `👉 Paga aquí, es seguro: ${url}\n\n` +
    (loc.includes('oxxo')
      ? `${pasosMx('oxxo', precio)}\n\n💳 También puedes con ${textoMetodos(mxn).replace('OXXO, ', '')}.\n\nTu guía en PDF te llega por este chat apenas se confirme el pago. En OXXO puede tardar: guarda tu ticket. Si te atoras en un paso, dime en cuál y te ayudo 🙌`
      : `Puedes pagar con ${textoMetodos(mxn)}. Apenas se confirme el pago te llega por este chat tu guía en PDF y tu enlace personal 🙌`);
}
function textoDespuesMuestraGuia(phone, g, lead = {}) {
  return `Ahí tienes la muestra 👆 con la portada y las primeras fichas.\n\nLa guía completa trae ${require('./guias/catalogo').tamano(g) || 'todas las fichas'} así, por ${montoTexto(g, phone, precioGuia(g, lead, phone))}. ¿Te paso ${enMxn(g, phone) && cuentaMx() ? 'los datos de pago' : 'el link de pago'}? ${g.icono || '📘'}`;
}
function textoSeguimientoGuia(paso, g, lead = {}, phone = '') {
  const tel = phone || lead.phone;
  const lleno = monto(g, tel, precioGuia(g, {}, tel));
  const cta = enMxn(g, tel) && cuentaMx(), datos = cta ? 'los datos de pago' : 'tu link de pago';
  const un = lead.unidadEnviada && lead.unidadGuia === g.slug && paso === 1 && require('./guias/unidad').de(lead);
  if (un) return require('./guias/unidad').textoPregunta(un, `${datos} (${lleno})`);
  // 29-dic: sin muestra, el "sí" es para las páginas. Antes el mismo mensaje pedía "SÍ" para los datos de pago (24 de 31 recibieron las cuentas sin ver nada)
  if (paso === 1 && !(lead.muestraEnviada || lead.paginasMuestra)) return `¿Quieres ver antes unas páginas de la guía *${g.titulo}*? Son gratis 🎁 Responde *SÍ* y te las envío.\n\nCada ficha te dice qué hacer, el dato clave y el error que debes evitar. Si ya la quieres completa (${lleno}), escribe *COMPRAR*.`;
  if (paso === 1) return `¿Pudiste ver la muestra de la guía *${g.titulo}*? 👀 Cada ficha te dice qué hacer, el dato clave y el error que debes evitar.\n\nSi la quieres, responde *SÍ* y te paso ${datos} (${lleno}).`;
  if (paso === 2) return `Son ${require('./guias/catalogo').tamano(g) || '60 páginas'} ilustradas para consultar cuando las necesites, en el celular o impresas 📘\n\n¿Te paso ${cta ? 'los datos de pago' : 'el link'}? Responde *SÍ*.`;
  if (paso === 3) return `¿Te quedó alguna duda? 🙌 Pagas una sola vez con ${textoMetodos(local(g, tel))} y la guía te llega a este chat.\n\nResponde *SÍ* y te envío ${cta ? 'los datos de pago' : 'el link'}.`;
  return `Último mensaje, no te escribo más 🙏 Solo por hoy te dejo la guía en ${montoTexto(g, tel, precioGuia(g, { intlDescuento: true }, tel))} en lugar de ${lleno}.\n\nResponde *SÍ* y te envío ${cta ? 'los datos' : 'el link'} con ese precio 🎁`;
}
// 29-dic: dijo qué día paga: se le respeta el precio y no se le cobra antes
const textoDiaDePago = (g, lead, phone, conDatos, manana) => `¡Claro que sí! 🙌 Sin afán, te respeto el precio de ${montoTexto(g, phone, precioGuia(g, lead, phone))}.\n\n` +
  (conDatos ? 'Ya tienes los datos de pago más arriba. Cuando pagues, mándame aquí la captura o la foto del ticket y te llega tu guía.' : 'Cuando ya puedas, escríbeme aquí *COMPRAR* y te paso los datos de pago.') + (manana ? ` ${manana === 'hoy' ? 'Más tarde' : 'Mañana'} te escribo para recordarte 😊` : ' 😊');
const textoRecordatorioDia = (g, lead, phone) => `¡Hola! 🙌 Como quedamos, te recuerdo tu guía *${g.titulo}*. Sigue en ${montoTexto(g, phone, precioGuia(g, lead, phone))}.\n\n¿Te paso los datos de pago? Responde *SÍ*.`;
function textoRescateGuia(tipo, g, phone) {
  if (tipo === 'muestra') return `¿Pudiste ver las páginas de muestra? 👀 Si te gustó, responde *sí* y te envío ${enMxn(g, phone) && cuentaMx() ? 'los datos de pago' : 'tu link de pago'} para que te llegue la guía completa en PDF.`;
  if (enMxn(g, phone) && cuentaMx()) return `¿Pudiste hacer el pago? 🙌 Si ya transferiste, mándame aquí la captura del comprobante. También puedes pagar ${metodosMx().includes('oxxo') ? 'en OXXO o ' : ''}con tarjeta en el link. Si algo no te salió, cuéntame y te ayudo.`;
  if (enPen(g, phone) && require('./qrPeru').activo()) return '¿Pudiste pagar? 🙌 Si ya pusiste tus datos en el link, te faltan 2 pasos:\n\n1️⃣ Escribe tu número de Yape y toca *Solicitar aprobación*\n2️⃣ Abre tu app Yape, entra a *Aprobar compras* y aprueba\n\nSi prefieres un *QR*, escribe *QR*. Si algo no te salió, mándame una captura y te ayudo.';
  return `¿Pudiste abrir tu link de pago? 🙌 Se paga con ${textoMetodos(local(g, phone))}, y la guía te llega por este chat apenas se confirme. Si tuviste algún problema, cuéntame y te ayudo por aquí.`;
}
function reglasIAGuia(phone, g, lead = {}) {
  const p = pais(phone);
  const mxn = enMxn(g, phone), pe = enPen(g, phone), loc = mxn ? metodosMx() : [];
  const cta = mxn && cuentaMx();
  const faltan = mxn ? ['oxxo', 'spei'].filter((m) => !loc.includes(m) && !(m === 'spei' && cta)).map((m) => (m === 'oxxo' ? 'en OXXO' : 'por transferencia o SPEI')) : [];
  return `- ESTE CLIENTE ESCRIBE DESDE ${p ? p.nombre.toUpperCase() : 'FUERA DE COLOMBIA'}. Precio de la guía: ${monto(g, phone, precioGuia(g, lead, phone))}, pago único, SOLO en ${mxn ? 'pesos mexicanos (di "pesos" o "MXN", nunca dólares)' : pe ? 'soles (di "soles" o "S/", nunca dólares ni pesos)' : 'dólares'}.
- ${cta ? `Se paga por transferencia SPEI a nuestra cuenta${(require('./store').getLead(phone) || {}).cuentaMx || new Set(cuentasMx().map((x) => x.titular)).size < 2 ? ` a nombre de ${suCuentaMx(phone).tapado}` : ''} (nunca des el nombre completo: si lo necesita para transferir, dile que escriba *TITULAR* y el sistema se lo muestra; manda aquí la captura del comprobante, el sistema la revisa y le entrega la guía) o con un link seguro (OXXO o tarjeta)` : `Se paga con un link seguro: ${textoMetodos(local(g, phone))}${pe ? (require('./qrPeru').activo() ? '. El sistema le manda un link para pagar con su Yape (si está disponible) o con tarjeta. Si prefiere un QR para Yape, Plin o su banco, o un código para pagar en agente o bodega, dile que escriba *QR*: el sistema le pide nombre, DNI y correo (los exige el procesador de pagos para que el QR salga a su nombre) y se lo manda a este chat. No pidas tú esos datos ni prometas una hora. ' + (require('./yapeNequi').activo() ? 'También puede enviar desde su Yape a nuestro Nequi en Colombia (Remesas → Quiero yapear → Colombia → Nequi; Yape cobra S/ 10 de comisión, que asumimos nosotros: el cliente paga en total el mismo precio de la guía) y mandar la captura: si pide el Yape o el número, dile que escriba *YAPE* y el sistema le manda los pasos y los datos. No escribas tú el número ni el nombre, ni digas que el pago ya entró' : 'No hay un número de Yape ni de cuenta: dilo con honestidad y ofrece el QR') : require('./dlocal').hayQr() ? '. El sistema le manda aquí mismo un QR para pagar con Yape o Plin y un código de PagoEfectivo para la app de su banco, agente o bodega (no tiene que llenar datos), y un link para tarjeta o transferencia. El cobro sale a nombre de PagoEfectivo. No hay un número de Yape ni de cuenta: dilo con honestidad y ofrece el QR' : require('./dlocal').listo() ? '. El sistema le manda primero un botón que abre su app de Yape (no pide DNI) y, como segunda opción, un link del procesador de pagos con todo lo demás: Efectivo → PagoEfectivo (QR para pagar con Yape o Plin y código para agente o bodega), Transferencia bancaria (BCP, Interbank, BBVA, Scotiabank, Banco de la Nación, cajas) y tarjeta. Ese link sí pide nombre, DNI y correo: son los datos que pide el procesador de pagos (si pregunta cuál es, dile que es dLocal). NUNCA le pidas el DNI en el chat. No hay un número de Yape ni de cuenta para darle: dilo con honestidad' : '. Yape se paga desde el link: abre su app de Yape en el celular y ahí lo aprueba: no hay un número de Yape para darle. Plin, depósito y transferencia a cuenta no están disponibles, dilo con honestidad') : ''}`}. NUNCA menciones Nequi, Daviplata, Bancolombia, ${loc.includes('spei') || cta ? '' : 'transferencias, '}pesos colombianos ni COP.
${faltan.length ? `- Si pide pagar ${faltan.join(' o ')}: dile con honestidad que por ahora no está disponible y que el link acepta ${textoMetodos(mxn)}.\n` : ''}${loc.includes('oxxo') ? `- ${require('./oxxoPagina').listo() ? 'Para pagar en OXXO recibe un link: lo abre, toca un botón y le sale su código para la caja (también le llega a este chat). Paga en efectivo y manda la foto del ticket. Si pide el código, la cuenta o la tarjeta para OXXO, responde SOLO [ENVIAR_DATOS_PAGO].' : 'El pago en OXXO se elige dentro del link: ahí escribe correo, nombre y dirección, toca Pagar y le sale su referencia para la caja.'} Puede tardar en confirmarse; la guía le llega sola cuando entra. No prometas una hora.\n` : ''}- NUNCA des números de cuenta, CLABE ni de tarjeta: ${cta ? 'los manda el sistema. NUNCA digas que un pago ya entró o quedó confirmado: eso lo avisa el sistema' : 'todo se paga dentro del link'}.
- Si quiere comprar o pagar, responde SOLO con la palabra [ENVIAR_DATOS_PAGO] y el sistema le envía ${cta ? 'la cuenta y el link' : 'su link'}.
- Es un PDF que llega por este chat: no hay envíos físicos.`;
}

// ---------------------------------------------------------------------------- Whop
const API = () => (process.env.WHOP_API_URL || 'https://api.whop.com/api/v1').replace(/\/$/, '');
function whopListo() { return !!(process.env.WHOP_API_KEY && process.env.WHOP_ACCOUNT_ID && (process.env.WHOP_PRODUCT_ID || process.env.WHOP_VARIANT_BASICO)); }

// Precio que se le cobra según el plan y si ya se le ofreció el descuento final
function precioPara(planId, lead = {}) {
  const pl = planes()[planId] || planes().completo;
  return planId === 'completo' && lead.intlDescuento ? pl.descuento : pl.usd;
}

// Link de pago para este cliente: checkout de Whop con su teléfono en la metadata (así el webhook sabe a quién entregar)
async function linkPago(phone, planId, lead = {}) {
  if (planId === 'guia') return linkPagoGuia(phone, lead);
  const pl = planes()[planId] || planes().completo;
  const precio = precioPara(pl.id, lead);
  const fijo = (process.env[`WHOP_LINK_${pl.id.toUpperCase()}`] || '').trim();
  if (!whopListo()) {
    if (fijo) return { url: fijo, precio, fijo: true };
    throw new Error('Whop no está configurado (WHOP_API_KEY, WHOP_ACCOUNT_ID, WHOP_PRODUCT_ID)');
  }
  const varianteFija = (process.env[`WHOP_VARIANT_${pl.id.toUpperCase()}`] || '').trim();
  const wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
  const body = {
    account_id: process.env.WHOP_ACCOUNT_ID,
    mode: 'payment',
    metadata: { phone: String(phone), producto: 'moldes', plan: pl.id, planAcceso: pl.planAcceso, usd: String(precio) },
    ...(wa ? { redirect_url: `https://wa.me/${wa}?text=${encodeURIComponent('Ya pagué ✅')}` } : {})
  };
  if (varianteFija && precio === pl.usd) body.variant_id = varianteFija;
  else {
    body.variant = { product_id: process.env.WHOP_PRODUCT_ID, initial_price: precio, currency: 'usd', billing_type: 'one_time',
      title: `Patrones PDF ${pl.nombre}`.slice(0, 30), visibility: 'hidden' };
  }
  const res = await fetchReintento(`${API()}/checkout_configurations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${phone}-${pl.id}-${precio}-${Math.floor(Date.now() / 60000)}` },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.purchase_url) {
    console.error(`[WHOP] No se pudo crear el checkout (HTTP ${res.status}):`, JSON.stringify(data).slice(0, 300));
    if (fijo) return { url: fijo, precio, fijo: true };
    throw new Error(`Whop HTTP ${res.status}`);
  }
  return { url: data.purchase_url, precio, id: data.id };
}

// Link de pago de una guía: precio en dólares de la guía, con la guía y el teléfono en la metadata.
// Producto de Whop: WHOP_PRODUCT_ID_GUIAS (si no está, el mismo de Moldes) o link fijo WHOP_LINK_GUIA_<SLUG>.
async function linkPagoGuia(phone, lead = {}) {
  const g = guiaDe(phone, lead);
  if (!g) throw new Error('La guía no tiene precio para ese país');
  const moneda = local(g, phone) || 'USD';
  const precio = precioGuia(g, lead, phone);
  const fijo = (process.env[`WHOP_LINK_GUIA_${g.slug.toUpperCase().replace(/-/g, '_')}`] || '').trim();
  const producto = (process.env.WHOP_PRODUCT_ID_GUIAS || process.env.WHOP_PRODUCT_ID || '').trim();
  if (!process.env.WHOP_API_KEY || !process.env.WHOP_ACCOUNT_ID || !producto) {
    if (fijo) return { url: fijo, precio, fijo: true };
    throw new Error('Whop no está configurado para guías (WHOP_API_KEY, WHOP_ACCOUNT_ID, WHOP_PRODUCT_ID_GUIAS)');
  }
  const wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
  const body = {
    account_id: process.env.WHOP_ACCOUNT_ID,
    mode: 'payment',
    metadata: { phone: String(phone), producto: 'guias', guia: g.slug, [moneda.toLowerCase()]: String(precio) },
    ...(wa ? { redirect_url: `https://wa.me/${wa}?text=${encodeURIComponent('Ya pagué ✅')}` } : {}),
    variant: { product_id: producto, initial_price: precio, currency: moneda.toLowerCase(), billing_type: 'one_time', title: `Guía ${g.titulo}`.slice(0, 30), visibility: 'hidden' }
  };
  const res = await fetchReintento(`${API()}/checkout_configurations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${phone}-guia-${g.slug}-${precio}-${Math.floor(Date.now() / 60000)}` },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.purchase_url) {
    console.error(`[WHOP] No se pudo crear el checkout de la guía (HTTP ${res.status}):`, JSON.stringify(data).slice(0, 300));
    if (fijo) return { url: fijo, precio, moneda, fijo: true };
    throw new Error(`Whop HTTP ${res.status}`);
  }
  return { url: data.purchase_url, precio, moneda, id: data.id };
}

// Valor del pago en dólares: Whop manda usd_total aunque se cobre en pesos mexicanos. Si faltara, se convierte el total por su
// moneda (149 MXN no son 149 dólares).
function montoEnUsd(pago, meta = {}) {
  const val = (m) => Number(m && typeof m === 'object' ? m.amount : m) || 0;
  if (val(pago.usd_total) > 0) return val(pago.usd_total);
  const total = val(pago.total);
  const moneda = String((pago.total && pago.total.currency) || pago.currency || (meta.mxn ? 'mxn' : meta.pen ? 'pen' : 'usd')).toUpperCase();
  const t = Object.values(PAISES).find((x) => x.moneda === moneda);
  if (total > 0) return +(total / (moneda === 'USD' ? 1 : (t && t.porUsd) || 1)).toFixed(2);
  if (Number(meta.mxn) > 0) return +(Number(meta.mxn) / PAISES['52'].porUsd).toFixed(2);
  if (Number(meta.pen) > 0) return +(Number(meta.pen) / PAISES['51'].porUsd).toFixed(2);
  return Number(meta.usd) || 0;
}

// Firma Standard Webhooks: HMAC-SHA256 de "{id}.{timestamp}.{cuerpo}" en base64, con tolerancia de 5 minutos.
// Whop indica usar el secreto ws_... tal cual; por compatibilidad también se acepta la clave decodificada en base64.
function firmaValida(raw, headers, secreto = process.env.WHOP_WEBHOOK_SECRET, ahora = Date.now()) {
  if (!secreto || !raw) return false;
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sig = headers['webhook-signature'];
  if (!id || !ts || !sig) return false;
  if (Math.abs(ahora / 1000 - Number(ts)) > 300) return false;
  const contenido = `${id}.${ts}.${Buffer.isBuffer(raw) ? raw.toString('utf8') : raw}`;
  const claves = [Buffer.from(secreto, 'utf8')];
  const sinPrefijo = secreto.replace(/^(ws|whsec)_/, '');
  try { const b = Buffer.from(sinPrefijo, 'base64'); if (b.length) claves.push(b); } catch (_) {}
  const esperadas = claves.map((k) => crypto.createHmac('sha256', k).update(contenido).digest('base64'));
  const recibidas = String(sig).split(' ').map((s) => s.split(',')[1]).filter(Boolean);
  return recibidas.some((r) => esperadas.some((e) => r.length === e.length && crypto.timingSafeEqual(Buffer.from(r), Buffer.from(e))));
}

// webhook-id ya procesados (Whop reintenta y puede repetir)
function archivoVistos() { return path.join(require('./store').dataDir(), 'whop_webhooks.json'); }
function yaVisto(id) {
  let vistos = {};
  try { vistos = JSON.parse(fs.readFileSync(archivoVistos(), 'utf8')); } catch (_) {}
  if (vistos[id]) return true;
  vistos[id] = Date.now();
  const limite = Date.now() - 30 * 24 * 3600 * 1000;
  for (const k of Object.keys(vistos)) if (vistos[k] < limite) delete vistos[k];
  try { fs.writeFileSync(archivoVistos(), JSON.stringify(vistos)); } catch (_) {}
  return false;
}

// Pago aprobado: pedido VERIFICADO en el panel (en pesos de referencia) + entrega por WhatsApp
async function procesarPago(pago, flow) {
  const store = require('./store');
  const meta = pago.metadata || {};
  const phone = String(meta.phone || '').replace(/\D/g, '');
  if (!phone) { console.warn(`[WHOP] Pago ${pago.id} sin teléfono en la metadata; revisar a mano en Whop.`); return null; }
  if (store.todosLosPedidos().some((o) => o.reference === pago.id || o.whopId === pago.id)) { console.log(`[WHOP] Pago ${pago.id} ya registrado.`); return null; }
  const montoUsd = montoEnUsd(pago, meta);
  const tasa = num(process.env.INTL_TASA_COP, 3430);
  const p0 = pais(phone);
  if (meta.producto === 'guias') {
    const slug = meta.guia || (store.getLead(phone) || {}).guia;
    // Ticket de OXXO que ya estaba anotado: se acredita ese pedido, con la fecha del pago
    const oxxo = require('./oxxo'), anotado = oxxo.de(phone, slug);
    if (anotado) {
      console.log(`[WHOP] ✅ Acreditado el pago de OXXO ${anotado.id}`);
      return await oxxo.acreditar(anotado, flow, { reference: pago.id, whopId: pago.id, amount: Math.round(montoUsd * tasa), montoUsd, aprobadoPor: 'whop' });
    }
    // El dueño lo acreditó a mano antes del aviso: no es otra venta
    const aMano = store.pedidosDeTelefono(phone).find((o) => o.paymentMethod === 'OXXO' && o.guia === slug && o.acreditadoAt && !o.whopId && o.status === 'VERIFICADO');
    if (aMano) return store.actualizarPedido(aMano.id, { whopId: pago.id });
    store.saveLead(phone, { producto: 'guias', productoFijado: true, intl: true, pais: p0 && p0.codigo, guia: slug });
    const pg = store.crearPedido(phone, { producto: 'guias', guia: slug, amount: Math.round(montoUsd * tasa), paymentMethod: 'WHOP',
      reference: pago.id, moneda: 'USD', montoUsd, pais: p0 && p0.codigo, notas: `Whop ${meta.mxn ? `${pesosMx(meta.mxn)} (${usd(montoUsd)})` : meta.pen ? `${soles(meta.pen)} (${usd(montoUsd)})` : usd(montoUsd)} · guía ${slug}` });
    store.aprobarPedido(pg.id, { reference: pago.id, aprobadoPor: 'whop' });
    await flow.enviarEntregaProducto(phone, store.getSettings(), { pedidoId: pg.id, producto: 'guias', sinUpsell: true });
    console.log(`[WHOP] ✅ Venta ${pg.id} de +${phone} por ${usd(montoUsd)} entregada (guía ${slug}).`);
    return store.obtenerPedido(pg.id);
  }
  const planAcceso = meta.planAcceso || 'basico';
  const p = pais(phone);
  store.saveLead(phone, { producto: 'moldes', productoFijado: true, intl: true, pais: p && p.codigo, plan: planAcceso });
  const ped = store.crearPedido(phone, { producto: 'moldes', amount: Math.round(montoUsd * tasa), plan: planAcceso, paymentMethod: 'WHOP',
    reference: pago.id, moneda: 'USD', montoUsd, pais: p && p.codigo, email: undefined, notas: `Whop ${usd(montoUsd)} · ${meta.plan || ''}` });
  store.aprobarPedido(ped.id, { reference: pago.id, aprobadoPor: 'whop' });
  await flow.enviarEntregaProducto(phone, store.getSettings(), { pedidoId: ped.id, producto: 'moldes', plan: planAcceso, sinUpsell: true });
  console.log(`[WHOP] ✅ Venta ${ped.id} de +${phone} por ${usd(montoUsd)} entregada (${planAcceso}).`);
  return store.obtenerPedido(ped.id);
}

function montar(app, flow) {
  app.post('/webhooks/whop', (req, res) => {
    const raw = req.rawBody;
    if (!firmaValida(raw, req.headers)) { console.warn('[WHOP] Webhook con firma inválida o sin WHOP_WEBHOOK_SECRET'); return res.status(401).send('firma'); }
    const id = req.headers['webhook-id'];
    res.status(200).send('ok');
    if (yaVisto(id)) return;
    const ev = req.body || {};
    if (ev.type !== 'payment.succeeded' || !ev.data) return;
    procesarPago(ev.data, flow).catch((e) => console.error('[WHOP] Error procesando el pago:', e.message));
  });
}

// Comprobante de una transferencia SPEI. Igual que en Colombia: si el titular y el valor cuadran, se aprueba y se entrega solo
// ({ pedidoId, ref }); si algo no cuadra, queda PENDIENTE en el panel y devuelve el texto para el cliente. null = no es un comprobante de transferencia (foto, ticket de OXXO, pago con el link)
async function recibirComprobanteMx(phone, buffer, { mimeType, url = null } = {}) {
  const store = require('./store'), cmx = require('./comprobanteMx');
  const lead = store.getLead(phone) || {}, g = guiaDe(phone, lead);
  let c = cuentaMx();
  if (!c || !enMxn(g, phone)) return null;
  const precio = precioGuia(g, lead, phone);
  const j = await cmx.leer(buffer, mimeType);
  const oxxo = require('./oxxo'), anotado = oxxo.de(phone, g.slug);
  // Ticket de OXXO ya pagado: cuenta como venta pendiente de acreditación. La referencia sin pagar no cuenta.
  if (j && j.es_comprobante && j.tipo === 'ticket_oxxo') {
    if (j.estado === 'pendiente' || j.estado === 'rechazada') return anotado ? oxxo.textoRecibido(anotado.montoMxn) : null;
    const ajeno = oxxo.ajeno(j, phone, Math.max(precio, Number(g.mxn) || 0));
    if (ajeno) return anotado ? oxxo.textoRecibido(anotado.montoMxn) : oxxo.preguntarTicket(phone, ajeno);
    const mxn = Number(j.monto) || precio;
    const d = oxxo.dudas(j, { precio, phone });
    const ped = oxxo.registrar(phone, { guia: g.slug, mxn, montoUsd: +(mxn / PAISES['52'].porUsd).toFixed(2), url, referencia: String(j.referencia || '').slice(0, 40) || null, nota: d.join(' · ') });
    // Se ve completo y válido: la guía sale de una
    if (!d.length && !ped.entregadoAt && (store.getSettings() || {}).modoAutoEntregaLeona !== false) return { oxxo: ped };
    return oxxo.textoRecibido(mxn);
  }
  if (!j && anotado) return oxxo.textoRecibido(anotado.montoMxn);
  const esperaba = lead.status === 'ESPERA_PAGO' || store.comprobantePendiente(phone);
  if (j ? !j.es_comprobante || j.tipo === 'tarjeta' : !esperaba) return null;
  const ref = String((j && j.referencia) || '').replace(/\s+/g, '').toUpperCase().slice(0, 40) || null;
  const usado = !!ref && store.todosLosPedidos().some((o) => o.reference && String(o.reference).toUpperCase() === ref &&
    !['DESCARTADO', 'RECHAZADO'].includes(o.status) && !(o.phone === phone && o.status === 'PENDIENTE'));
  // Pago en dos partes: el segundo comprobante (otra clave) completa el que quedó corto
  const prev = store.pedidosDeTelefono(phone).find((o) => o.status === 'PENDIENTE' && o.guia === g.slug && Number(o.montoMxn) > 0 && Number(o.montoMxn) < precio - 1 && ref && o.reference && o.reference !== ref);
  if (prev && j && Number(j.monto) > 0) j.monto = Number(j.monto) + Number(prev.montoMxn);
  // Puede pagar a cualquiera de las dos cuentas (también a la que ya no se está dando): vale la que se ve en el comprobante
  const dest = cmx.soloDigitos(j && j.cuenta_destino);
  c = (dest.length >= 3 && cuentasMx().find((x) => (dest.length >= 18 ? dest === x.clabe : x.clabe.endsWith(dest.slice(-4))))) || (dest.length < 3 && cmx.titularCuadra(j && j.beneficiario, suCuentaMx(phone).titular) === false && cuentasMx().find((x) => cmx.titularCuadra(j.beneficiario, x.titular))) || suCuentaMx(phone) || c;
  const e = cmx.evaluar(j, { precio, clabe: c.clabe, titular: c.titular, repetida: usado });
  // Un pago en dos partes lo revisa una persona, como en Colombia
  const auto = !!j && !e.avisos.length && !prev && (store.getSettings() || {}).modoAutoEntregaLeona !== false;
  const h = require('./ventas').horaColombia();
  const cuando = h >= 7 && h < 21 ? 'en un rato' : 'mañana temprano';
  store.marcarAtendido(phone, false);
  if (e.estado === 'rechazada') return `Recibí tu captura 🙌 Ahí sale que la transferencia *no se completó*. Revisa en tu banco y, si la vuelves a hacer, mándame el nuevo comprobante.`;
  const mxn = e.monto || precio;
  const montoUsd = +(mxn / PAISES['52'].porUsd).toFixed(2);
  const nota = !j ? 'no se pudo leer' : e.avisos.length ? e.avisos.join(' · ') : e.cuentaCuadra ? 'el valor y la cuenta coinciden' : 'el valor y el titular coinciden';
  const ped = store.crearPedido(phone, { producto: 'guias', guia: g.slug, amount: Math.round(montoUsd * num(process.env.INTL_TASA_COP, 3430)), paymentMethod: 'SPEI',
    moneda: 'USD', montoUsd, montoMxn: mxn, pais: 'MX', reference: ref, status: 'PENDIENTE', comprobanteUrl: url,
    ocrData: { bank: (j && j.banco) || 'SPEI', amount: mxn, moneda: 'MXN', reference: ref || '', sender: (j && j.ordenante) || '',
      reason: auto ? `Aprobado solo: ${nota}.` : `Antes de aprobar, mira en tu cuenta de México (${c.banco || 'banco'} ···${c.clabe.slice(-4)}) que haya entrado. En la imagen: ${nota}.` },
    notas: `${auto ? 'Aprobado solo por el comprobante. ' : ''}Transferencia SPEI ${pesosMx(mxn)}${prev ? ' (en dos pagos)' : ''} · guía ${g.slug} · cuenta ${c.banco || ''} ···${c.clabe.slice(-4)}${e.avisos.length ? ` · ${e.avisos.join(' · ')}` : ''}` });
  if (auto) return { pedidoId: ped.id, ref: ref || `SPEI-${Date.now().toString().slice(-6)}` };
  if (usado) return `Recibí tu comprobante 🙌 Esa clave de rastreo ya aparece en otra compra, así que una persona lo revisa ${cuando} y te confirma por aquí. Si hiciste otra transferencia, mándame esa captura.`;
  if (e.otroTitular) return `Recibí tu comprobante 🙌 No alcanzo a confirmar que el destino sea nuestra cuenta, a nombre de ${c.tapado}. Una persona lo revisa ${cuando} y te confirma por aquí.`;
  if (e.otraCuenta) return `Recibí tu comprobante 🙌 La cuenta de destino que veo no coincide con la nuestra, que termina en *${c.clabe.slice(-4)}*. Una persona lo revisa ${cuando} y te confirma por aquí. ¿Me dices a qué cuenta la enviaste?`;
  if (e.corto) return `Recibí tu comprobante 🙌 Veo un valor de *${pesosMx(e.monto)}* y la guía cuesta *${pesosMx(precio)}*. Una persona lo revisa ${cuando} y te confirma por aquí.`;
  return `¡Recibí tu comprobante! 🙌 Estamos confirmando que el pago haya entrado. Apenas quede, te llega tu guía en PDF por este chat (${cuando}). No tienes que enviar nada más.`;
}

// Países con guías propias (26-dic: México). Un número de allá sin dato del anuncio recibe la lista de sus guías, no Moldes en dólares
function paisConGuias(phone) {
  if (!activo()) return null;
  const p = pais(phone);
  return p && require('./guias/catalogo').lista(p.codigo).length ? p.codigo : null;
}

// Link de prueba sin cliente (panel): confirma que Whop acepta el precio y la moneda de la guía. Nadie lo recibe.
async function linkPrueba(slug, phone = null) {
  const g = require('./guias/catalogo').get(slug), pe = !!(g && g.pais === 'PE');
  const l = await linkPagoGuia(phone || (pe ? '51000000000' : '5210000000000'), { guia: slug });
  return { ...l, metodos: pe ? (conYape() ? ['yape'] : []) : metodosMx() };
}

module.exports = { pideWord, textoNoWord, sinCuenta, textoSinCuenta, sinOxxo, textoSinOxxo, textoOtrasFormasMx, textoQrPe, textoDlocal, pideTitular, textoTitular, enPen, conYape, local, pideMedioPe, yaYapeo, textoDiaDePago, textoRecordatorioDia, pideTarjeta16, textoSin16, textoSacamosCodigo, avisaQueVaOxxo, diceQueEstaEnMexico, cuentaMx, cuentasMx, recibirComprobanteMx, montoTexto, pideCuentaMx, pideMedioMx, seEnredaPagando, textoAyudaPago, textoConfianzaGuia, paisConGuias, linkPrueba, enMxn, metodosMx, montoEnUsd, textoRescateGuia, guiaDe, precioGuia, textoPitchGuia, botonesGuia, textoLinkGuia, textoDespuesMuestraGuia, textoSeguimientoGuia, reglasIAGuia, linkPagoGuia,
  PAISES, activo, pais, esInternacional, planes, usd, precioTexto, elegido, textoPitch, botonesPitch, textoLink,
  textoDespuesMuestra, textoAvisoPago, textoImagen, textoRescate, textoSeguimiento, reglasIA, whopListo, precioPara, linkPago,
  firmaValida, procesarPago, montar };
