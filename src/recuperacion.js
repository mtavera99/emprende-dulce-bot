// ============================================================================
// Recuperación de leads de la caída del 2 al 5 de diciembre de 2026
// ----------------------------------------------------------------------------
// Entre el 2-dic 18:59 UTC y el 5-dic 16:01 UTC faltó META_PHONE_NUMBER_ID en Render:
// el bot recibía mensajes pero no enviaba nada. Este módulo arma la lista de quienes
// escribieron en esa ventana y no han vuelto a escribir, y les manda un único mensaje:
//   - dentro de las 24 h de WhatsApp: texto libre pidiendo disculpas y reabriendo la conversación;
//   - fuera de las 24 h: la plantilla HSM aprobada del producto (META_TEMPLATE_REMARKETING_<PRODUCTO>).
// Quien pagó en la ventana NO recibe nada aquí: se lista aparte para revisión manual (puede no
// haber recibido su enlace).
//   GET  /api/recuperacion?token=...           → simulacro (cuántos, por producto y canal; sin teléfonos)
//   POST /api/recuperacion?token=...&enviar=1  → envía (una sola vez por lead)
// ============================================================================
const store = require('./store');
const waService = require('./whatsappService');
const ventas = require('./ventas');
const kits = require('./kits');
const internacional = require('./internacional');
const { PRODUCTOS } = require('./productCatalog');

const CAIDA = Date.parse('2026-12-02T18:59:00Z');
const ARREGLO = Date.parse('2026-12-05T16:01:00Z');
const H = 3600 * 1000;
const MARCA = 'recuperacion5dic';

const etiqueta = (p) => (PRODUCTOS[p] && (PRODUCTOS[p].etiqueta || PRODUCTOS[p].nombre)) || p;
const nombreLargo = (p) => (PRODUCTOS[p] && PRODUCTOS[p].nombre) || p;

function primerNombre(conv) {
  const n = String(((conv || {}).perfil || {}).nombre || '').trim().split(/\s+/)[0].replace(/[^\p{L}]/gu, '');
  return n || '';
}

function plantillaDe(producto) {
  return (process.env[`META_TEMPLATE_REMARKETING_${String(producto).toUpperCase()}`] || '').trim();
}

function textoLibre(phone, lead, conv) {
  const n = primerNombre(conv);
  const hola = n ? `¡Hola, ${n}! 👋` : '¡Hola! 👋';
  if (lead.intl) {
    return `${hola} Te escribo de nuevo porque tuvimos una falla técnica y no te llegaron nuestras respuestas, mil disculpas 🙏\n\n` +
      `¿Todavía te interesan los *patrones de costura en PDF*? Responde *MUESTRA* y te envío gratis un patrón completo para que lo imprimas, o *SÍ* y te paso los precios (desde US$4.99).`;
  }
  const prod = lead.producto || 'moldes';
  return `${hola} Te escribo de nuevo porque tuvimos una falla técnica y no te llegaron nuestras respuestas, mil disculpas 🙏\n\n` +
    `¿Todavía te interesa el *${nombreLargo(prod)}*? Responde *SÍ* y te envío ahora mismo toda la información` +
    (kits.esKit(prod) ? ' y tu muestra gratis.' : '.');
}

// Quiénes escribieron durante la caída y no han vuelto a escribir desde el arreglo
function candidatos(ahora = Date.now()) {
  const convs = store.todasLasConversaciones();
  const lista = [], pagaron = [];
  for (const [phone, conv] of Object.entries(convs)) {
    const ult = conv.ultimoDelCliente || 0;
    if (ult < CAIDA || ult > ARREGLO) continue;
    const lead = store.getLead(phone) || {};
    const producto = lead.producto || 'moldes';
    const pagoEnVentana = store.pedidosDeTelefono(phone).some((o) => Number(o.createdAt || 0) >= CAIDA);
    if (store.compradorDe(phone, producto) || pagoEnVentana || store.comprobantePendiente(phone)) {
      if (pagoEnVentana || store.comprobantePendiente(phone)) pagaron.push({ phone, producto });
      continue;
    }
    if (lead[MARCA] || lead.optOut || lead.paused || conv.pausado) continue;
    // Ya le llegó un mensaje real del bot después del arreglo (p. ej. un seguimiento automático)
    if ((conv.ultimoDelBot || 0) > ARREGLO) continue;
    const dentro24 = ahora - ult < 23 * H;
    const canal = dentro24 ? 'texto' : (plantillaDe(producto) ? 'plantilla' : 'sin_canal');
    lista.push({ phone, producto, canal, intl: !!lead.intl, ult });
  }
  return { lista, pagaron };
}

function resumen(ahora = Date.now()) {
  const { lista, pagaron } = candidatos(ahora);
  const por = {};
  for (const c of lista) {
    const k = `${etiqueta(c.producto)}${c.intl ? ' (USD)' : ''}`;
    por[k] = por[k] || { texto: 0, plantilla: 0, sin_canal: 0 };
    por[k][c.canal]++;
  }
  const plantillas = [...new Set(lista.filter((c) => c.canal === 'plantilla').map((c) => `${c.producto}: ${plantillaDe(c.producto)}`))];
  return {
    ventana: { desde: new Date(CAIDA).toISOString(), hasta: new Date(ARREGLO).toISOString() },
    total: lista.length,
    porCanal: { texto: lista.filter((c) => c.canal === 'texto').length, plantilla: lista.filter((c) => c.canal === 'plantilla').length, sin_canal: lista.filter((c) => c.canal === 'sin_canal').length },
    porProducto: por,
    plantillas,
    ejemploTexto: textoLibre('', { producto: 'sanidad' }, { perfil: { nombre: 'Ana' } }),
    ejemploTextoIntl: textoLibre('', { intl: true, producto: 'moldes' }, { perfil: {} }),
    pagaronEnLaVentana: pagaron.length
  };
}

async function enviar({ pausaMs = 1200 } = {}) {
  const { lista } = candidatos();
  const res = { enviados: 0, fallidos: 0, omitidos: 0, errores: {} };
  for (const c of lista) {
    if (c.canal === 'sin_canal') { res.omitidos++; continue; }
    const conv = store.obtenerConversacion(c.phone);
    try {
      if (c.canal === 'texto') {
        const t = textoLibre(c.phone, store.getLead(c.phone) || {}, conv);
        await waService.sendTextMessage(c.phone, t);
        store.agregarMensaje(c.phone, { from: 'bot', text: t });
      } else {
        const nombre = plantillaDe(c.producto);
        const idioma = (process.env.META_TEMPLATE_LANG || 'es_CO').trim();
        try {
          await waService.sendTemplate(c.phone, nombre, idioma);
        } catch (e) {
          if (!/132000|parameters? does not match|number of params/i.test(e.message)) throw e;
          await waService.sendTemplate(c.phone, nombre, idioma, [{ type: 'body', parameters: [{ type: 'text', text: primerNombre(conv) || 'de nuevo' }] }]);
        }
        store.agregarMensaje(c.phone, { from: 'bot', text: `[PLANTILLA HSM RECUPERACIÓN: ${nombre}]` });
        // La plantilla ofrece el precio de descuento: se deja guardado para cuando responda
        const lead = store.getLead(c.phone) || {};
        if (ventas.conPlanes && ventas.conPlanes(c.producto) && !lead.plan) store.saveLead(c.phone, { descuentoPlanes: true });
        else store.setLeadPrecio(c.phone, ventas.precioDescuento(c.producto, lead.plan));
      }
      store.saveLead(c.phone, { [MARCA]: Date.now() });
      res.enviados++;
    } catch (e) {
      res.fallidos++;
      const k = String(e.message).slice(0, 90);
      res.errores[k] = (res.errores[k] || 0) + 1;
      store.saveLead(c.phone, { [MARCA]: -Date.now() });
    }
    if (pausaMs) await new Promise((r) => setTimeout(r, pausaMs));
  }
  console.log(`[RECUPERACIÓN] enviados=${res.enviados} fallidos=${res.fallidos} omitidos=${res.omitidos}`);
  return res;
}

let enCurso = false;
function montar(app, authPanel) {
  app.get('/api/recuperacion', authPanel, (req, res) => res.json(resumen()));
  app.post('/api/recuperacion', authPanel, async (req, res) => {
    if (String(req.query.enviar || req.body?.enviar) !== '1') return res.json(resumen());
    if (enCurso) return res.status(409).json({ error: 'Ya hay un envío en curso' });
    enCurso = true;
    const antes = resumen();
    res.json({ iniciado: true, aEnviar: antes.porCanal.texto + antes.porCanal.plantilla });
    try { await enviar(); } finally { enCurso = false; }
  });
}

module.exports = { candidatos, resumen, enviar, montar, textoLibre, CAIDA, ARREGLO };
