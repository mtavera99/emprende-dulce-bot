const store = require('./store');
const waService = require('./whatsappService');
const ventas = require('./ventas');
const accesos = require('./accesos');
const kits = require('./kits');
const internacional = require('./internacional');
const aporte = require('./aporte');
const audiosDueno = require('./audiosDueno');

// 20-dic: plantillas HSM que piden el nombre ("Hola {{1}}"): tras el primer rechazo #132000 se mandan con él de una
const pidenNombre = new Set();

const ACTIVO = process.env.SEGUIMIENTO_ACTIVO !== '0'; // Activo por defecto

async function enviarImagen(phone, url) {
  try {
    await waService.sendImage(phone, url);
    store.agregarMensaje(phone, { from: 'bot', text: `🖼️ [Imagen] ${url.split('/').pop()}`, type: 'image', mediaUrl: url });
  } catch (e) {
    console.error(`[SEGUIMIENTO] No se pudo enviar la imagen a +${phone}:`, e.message);
  }
}

// 17-dic: a las 7 a. m. se acumulan los de la noche y una ronda tarda más de 5 min; la siguiente arrancaba encima
// y le mandaba el mismo seguimiento otra vez a ~77 clientes. Una sola ronda a la vez por tipo.
const corriendo = new Set();
function unaALaVez(nombre, fn) {
  return async (...args) => {
    if (corriendo.has(nombre)) { console.log(`[SEGUIMIENTO] ${nombre} sigue corriendo; se salta esta vuelta`); return; }
    corriendo.add(nombre);
    try { return await fn(...args); } finally { corriendo.delete(nombre); }
  };
}

async function _ejecutarSeguimientos() {
  if (!ACTIVO) return;
  if (ventas.enHorarioSilencio()) return; // de 9 p. m. a 7 a. m. no se escribe

  const candidatos = store.obtenerCandidatosSeguimiento();
  if (candidatos.length === 0) return;

  console.log(`[SEGUIMIENTO] Evaluando ${candidatos.length} prospectos para seguimiento...`);

  for (const { phone, paso, lead } of candidatos) {
    try {
      if (String(phone).startsWith('52') && ventas.enHorarioSilencio(Date.now() - 3600e3)) continue; // México va una hora atrás
      // Doble verificación justo antes de enviar
      const actual = store.getLead(phone) || {};
      // Ya se envió este paso (otra ronda o un reinicio): no se repite
      if ((Number(actual.seguimientosEnviados) || 0) >= paso) continue;
      if (actual.status === 'PAGADO' || actual.paused || actual.optOut || actual.noLeSirve || ventas.esperaPersona(actual) || actual.esperaProducto || store.compradorDe(phone, actual.producto) || (!aporte.esAporte(actual, phone) && accesos.completoDe(phone, actual.producto)) || store.isPaused(phone)) continue;
      const producto = actual.producto || lead.producto || 'helados';

      // 29-dic: combo acordado: un solo recordatorio, con las dos guías y el total
      const co = require('./combo').activo(actual);
      if (co) {
        if (paso === 2) {
          const tc = require('./combo').textoRecordatorio(co);
          await waService.sendTextMessage(phone, tc);
          store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${tc}`, type: 'text' });
        }
        store.registrarSeguimientoEnviado(phone, paso);
        continue;
      }

      // Moldes con aporte voluntario: ya tiene el pack; solo 2 recordatorios (2 h y 18 h), sin precio ni plantilla
      if (aporte.esAporte(actual, phone)) {
        store.saveLead(phone, { step: `SEGUIMIENTO_${paso}` });
        if (paso === 2 || paso === 4) {
          const ta = aporte.textoRecordatorio(paso, ventas.cuentas(store.getSettings()), actual);
          await waService.sendTextMessage(phone, ta);
          store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${ta}`, type: 'text' });
          console.log(`[SEGUIMIENTO] Paso ${paso} (${actual.producto} aporte) enviado a +${phone}`);
        }
        store.registrarSeguimientoEnviado(phone, paso);
        continue;
      }

      // Guía en dólares (número de afuera): seguimientos con link de Whop; el descuento solo en el último
      const gIntl = actual.intl && producto === 'guias' && internacional.esInternacional(phone, 'guias', actual) ? internacional.guiaDe(phone, actual) : null;
      if (gIntl) {
        if (paso === 4) store.saveLead(phone, { intlDescuento: true });
        store.saveLead(phone, { step: `SEGUIMIENTO_${paso}` });
        const tg = internacional.textoSeguimientoGuia(paso, gIntl, store.getLead(phone) || {}, phone);
        await waService.sendTextMessage(phone, tg);
        store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${tg}`, type: 'text' });
        store.registrarSeguimientoEnviado(phone, paso);
        console.log(`[SEGUIMIENTO] Paso ${paso} (guía internacional) enviado a +${phone}`);
        continue;
      }

      // Moldes internacional: seguimientos en dólares con link de Whop; el descuento solo en el último (18 h)
      if (actual.intl && producto === 'moldes' && internacional.activo()) {
        if (paso === 1) {
          const img = ventas.imagenes('moldes');
          if (!actual.muestraEnviada) { await enviarImagen(phone, img.portada); await enviarImagen(phone, img.mapa); }
        }
        if (paso === 4) store.saveLead(phone, { intlDescuento: true });
        store.saveLead(phone, { step: `SEGUIMIENTO_${paso}` });
        const textoIntl = internacional.textoSeguimiento(paso, store.getLead(phone) || {}, phone);
        await waService.sendTextMessage(phone, textoIntl);
        store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${textoIntl}`, type: 'text' });
        store.registrarSeguimientoEnviado(phone, paso);
        console.log(`[SEGUIMIENTO] Paso ${paso} (moldes internacional) enviado a +${phone}`);
        continue;
      }

      // Paso 1 (25 min): muestra visual / vista previa gratis SIN descuento (protege precio lleno mientras está caliente)
      // Paso 2 (3 h) y Paso 3 (6 h): ahí sí entra el descuento; quien ya tenía un precio menor lo conserva
      const esKit = kits.esKit(producto);
      // Kits: sin descuento hasta el último seguimiento (18 h); el resto de productos, desde el paso 2
      if (esKit ? paso === 4 : (paso === 2 || paso === 3)) {
        // Moldes con planes y sin plan elegido: el descuento se muestra en los 3 planes; se acepta desde el del Básico
        if (ventas.conPlanes(producto) && !actual.plan) store.saveLead(phone, { descuentoPlanes: true });
        if (!actual.precioOfrecido || ventas.precioDe(actual) >= ventas.precioNormal(producto, actual.plan)) store.setLeadPrecio(phone, ventas.precioDescuento(producto, actual.plan));
      }
      const precio = ventas.precioDe(store.getLead(phone));

      // Sanidad: a quien solo saludó, el último seguimiento va en texto normal y no con la plantilla de marketing (587 personas, 1 venta)
      const sinPlantilla = producto === 'sanidad' && store.soloSaludo(store.obtenerConversacion(phone));
      // 22-dic (dueño): la plantilla de marketing salía a las 18 h, cuando todavía se puede escribir normal. Mientras el número
      // esté en amarillo, el último seguimiento va en texto normal para todos. Para volver a usarla: PLANTILLAS_ACTIVAS=1
      const templateName = paso === 4 && !sinPlantilla && process.env.PLANTILLAS_ACTIVAS === '1'
        ? (process.env[`META_TEMPLATE_REMARKETING_${String(producto).toUpperCase()}`] || process.env.META_TEMPLATE_REMARKETING || '').trim()
        : '';
      if (paso === 4 && templateName) {
        const idiomas = [...new Set([(process.env.META_TEMPLATE_LANG || '').trim(), 'es', 'es_CO', 'es_ES', 'es_MX'].filter(Boolean))];
        let enviadoHsm = false;
        // Algunas plantillas traen "Hola {{1}}": si Meta pide parámetros (#132000), se reintenta con el primer nombre
        const perfil = (store.obtenerConversacion(phone) || {}).perfil || {};
        const primerNombre = String(perfil.nombre || '').trim().split(/\s+/)[0].replace(/[^\p{L}]/gu, '') || 'de nuevo';
        const conNombre = [{ type: 'body', parameters: [{ type: 'text', text: primerNombre }] }];
        for (const lang of idiomas) {
          const clave = `${templateName}|${lang}`;
          try {
            try {
              await waService.sendTemplate(phone, templateName, lang, pidenNombre.has(clave) ? conNombre : []);
            } catch (e) {
              if (!/132000|parameters? does not match|number of params/i.test(e.message)) throw e;
              // La plantilla cambió o es la primera vez: se prueba de la otra forma y se recuerda cuál sirvió
              const conN = !pidenNombre.has(clave);
              await waService.sendTemplate(phone, templateName, lang, conN ? conNombre : []);
              if (conN) pidenNombre.add(clave); else pidenNombre.delete(clave);
            }
            store.agregarMensaje(phone, { from: 'bot', text: `[PLANTILLA HSM REMARKETING: ${templateName} (${lang})]`, type: 'text' });
            store.registrarSeguimientoEnviado(phone, paso);
            enviadoHsm = true;
            break;
          } catch (tplErr) {
            console.warn(`[SEGUIMIENTO HSM] Falló ${templateName} (${lang}) para +${phone}:`, tplErr.message);
          }
        }
        if (enviadoHsm) continue;
        // Si falló con todos los idiomas, cae al texto normal de seguimiento 4/4 para no atascar el paso 4
      }

      if (esKit) {
        if (paso === 1 && !actual.muestraChat) {
          const img = ventas.imagenes(producto);
          if (img && img.planilla && !actual.muestraImagenVista) { await enviarImagen(phone, img.planilla); store.saveLead(phone, { muestraImagenVista: true }); }
          // Un mensaje con nombre y NIT después de este seguimiento genera la muestra (conversationFlow, punto B2)
          store.saveLead(phone, { step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false });
        } else {
          store.saveLead(phone, { step: `SEGUIMIENTO_${paso}` });
        }
        const textoKit = kits.textoSeguimientoKit(paso, producto, store.getLead(phone) || {}, ventas);
        await waService.sendTextMessage(phone, textoKit);
        store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${textoKit}`, type: 'text' });
        store.registrarSeguimientoEnviado(phone, paso);
        if (paso === 1) await audioSeguimiento1(phone);
        console.log(`[SEGUIMIENTO] Paso ${paso} (kit ${producto}) enviado a +${phone}`);
        continue;
      }

      if (paso === 1) {
        const img = ventas.imagenes(producto);
        if (producto === 'moldes') {
          await enviarImagen(phone, img.portada);
          await enviarImagen(phone, img.mapa);
        } else if (producto === 'sanidad') {
          await enviarImagen(phone, img.planilla);
        } else if (['bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
          if (img && img.planilla) await enviarImagen(phone, img.planilla);
        } else if (producto === 'muebles') {
          await enviarImagen(phone, img.plano);
          await enviarImagen(phone, img.cortes);
        } else if (producto !== 'guias') { // las guías ya mostraron su portada en la presentación
          await enviarImagen(phone, img.catalogo);
        }
        if (!actual.muestraEnviada) store.saveLead(phone, { step: 'MUESTRA_OFRECIDA' });
      } else {
        // Un "sí" a este mensaje significa "pásame los datos" (ver conversationFlow, punto J)
        store.saveLead(phone, { step: `SEGUIMIENTO_${paso}` });
      }

      // En ventas.textoSeguimiento: plantilla 2 = muestra visual/prueba gratis, plantilla 1 = oferta con descuento
      const pasoTexto = producto === 'guias' ? paso : paso === 1 ? 2 : paso === 2 ? 1 : paso;
      let texto = ventas.textoSeguimiento(pasoTexto, producto, precio, store.getLead(phone) || {});
      if (paso === 1 && actual.muestraEnviada && !['guias', 'sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
        texto = texto.split('\n\n')[0] + `\n\nLa muestra gratis te la envié arriba. ¿Te paso los datos para el pack completo por *${ventas.cop(precio)}*?`;
      }
      await waService.sendTextMessage(phone, texto);
      store.agregarMensaje(phone, { from: 'bot', text: `[SEGUIMIENTO ${paso}/4] ${texto}`, type: 'text' });
      store.registrarSeguimientoEnviado(phone, paso);
      console.log(`[SEGUIMIENTO] Paso ${paso} enviado a +${phone}`);
      if (paso === 1) await audioSeguimiento1(phone);
    } catch (err) {
      console.error(`[SEGUIMIENTO ERROR] Falló envío a +${phone}:`, err.message);
    }
  }
}

// ----------------------------------------------------------------------------
// Seguimiento del acceso de prueba (estrategia HONESTIDAD)
// 1) a los 10 minutos: ¿qué te pareció? + cuentas
// 2) 10 minutos antes de vencer: aviso de cierre
// 3) al vencer: se cerró la prueba, la oferta sigue hasta mañana
// Se detiene solo cuando el cliente paga (lead PAGADO) o el chat está pausado.
// ----------------------------------------------------------------------------
function textoPrueba(paso, lead, settings) {
  const precio = Number(ventas.precioDe(lead)).toLocaleString('es-CO');
  const moldes = lead.producto === 'moldes';
  const muebles = lead.producto === 'muebles';
  const num = settings.nequiNumero || '3058742138';
  const cuentas = ventas.cuentas(settings);
  if (paso === 1) {
    return `¿Qué tal te pareció? 😊 Ya pudiste ver por dentro la calidad ${moldes ? 'de los moldes' : muebles ? 'de los planos' : 'de las recetas'}.\n\n` +
      `Si es lo que buscabas, te dejo las cuentas para tus *$${precio} COP*:\n\n${cuentas}\n\n` +
      `Apenas me envíes la foto del comprobante te desbloqueo ${moldes ? 'las 10 colecciones completas' : muebles ? `los ${ventas.infoPack('muebles').totales.planos.toLocaleString('es-CO')} planos, las guías y los bonos` : 'los 3 libros y todos los bonos'} al instante ${moldes ? '🧵' : muebles ? '🪚' : '🍰'}`;
  }
  if (paso === 2) {
    return `Tu acceso de prueba se cierra en 10 minutos ⏳\n\n` +
      `Si ya te convenció, envíame el comprobante de *$${precio}* y te dejo todo el pack desbloqueado de por vida 🙌`;
  }
  return `Se cerró tu acceso de prueba. Confié en tu palabra 🤝\n\n` +
    `Si todavía lo quieres, la oferta de *$${precio} COP* sigue en pie hasta mañana; solo envíame la foto del comprobante por aquí y te llega tu enlace personal con todo.`;
}

async function _ejecutarSeguimientoPruebas() {
  if (!ACTIVO) return;
  const settings = store.getSettings();
  const ahora = Date.now();
  for (const { phone, lead } of store.leadsConPrueba()) {
    try {
      const pr = lead.prueba;
      if (lead.status === 'PAGADO' || lead.paused || lead.optOut || lead.noLeSirve || ventas.esperaPersona(lead) || lead.esperaProducto || store.isPaused(phone) || store.compradorDe(phone, lead.producto)) continue;
      if (ventas.enHorarioSilencio()) continue;
      const pasos = pr.pasos || 0;
      let paso = 0;
      if (pasos === 0 && ahora >= pr.inicio + 10 * 60 * 1000 && ahora < pr.vence - 5 * 60 * 1000) paso = 1;
      else if (pasos <= 1 && ahora >= pr.vence - 10 * 60 * 1000 && ahora < pr.vence) paso = 2;
      else if (pasos <= 2 && ahora >= pr.vence && ahora < pr.vence + 6 * 60 * 60 * 1000) paso = 3;
      if (!paso) continue;
      const texto = textoPrueba(paso, lead, settings);
      await waService.sendTextMessage(phone, texto);
      store.agregarMensaje(phone, { from: 'bot', text: `[PRUEBA HONESTIDAD ${paso}/3] ${texto}`, type: 'text' });
      store.saveLead(phone, { prueba: { ...pr, pasos: paso } });
      console.log(`[SEGUIMIENTO PRUEBA] Paso ${paso} enviado a +${phone}`);
    } catch (err) {
      console.error(`[SEGUIMIENTO PRUEBA ERROR] +${phone}:`, err.message);
    }
  }
}

// ----------------------------------------------------------------------------
// Rescate a los 15 minutos: a quien recibió los datos de pago o la muestra y no ha
// vuelto a escribir. Una sola vez cada 24 h por cliente; nunca a compradores, a quien
// tiene un comprobante en revisión, pidió no recibir mensajes o está en horario de silencio.
// ----------------------------------------------------------------------------
async function _ejecutarRescate15(ahora = Date.now()) {
  if (!ACTIVO || ventas.enHorarioSilencio(ahora)) return;
  const convs = store.todasLasConversaciones();
  for (const lead of store.getAllLeads()) {
    const r = lead.rescate;
    if (!r || r.enviado) continue;
    const phone = lead.phone;
    if (String(phone).startsWith('52') && ventas.enHorarioSilencio(ahora - 3600e3)) continue; // México va una hora atrás
    const espera = ahora - r.at;
    if (espera < 15 * 60 * 1000 || espera > 90 * 60 * 1000) continue;
    const conv = convs[phone];
    if (!conv || conv.pausado || (conv.ultimoDelCliente || 0) > r.at) continue; // ya respondió
    if (lead.paused || lead.optOut || lead.noLeSirve || ventas.esperaPersona(lead) || lead.esperaProducto || lead.status === 'PAGADO' || store.compradorDe(phone, lead.producto) || accesos.completoDe(phone, lead.producto) || store.comprobantePendiente(phone)) continue;
    // 26-dic: dijo que paga mañana y volvió a pedir las cuentas: solo recibe el recordatorio acordado, no "¿pudiste hacer la transferencia?"
    if ((r.tipo === 'datos' || (lead.pagoPospuesto || {}).espera) && ventas.pagoPospuestoActivo(lead, ahora)) { store.saveLead(phone, { rescate: { ...r, enviado: true }, pagoPospuesto: { ...lead.pagoPospuesto, at: ahora } }); continue; }
    // 27-dic: solo saludó y la muestra salió con la presentación: el seguimiento 1 (25 min) pregunta lo mismo. Dos seguidos cansan y bloquean el número.
    if (r.tipo === 'muestra' && store.soloSaludo(conv)) { store.saveLead(phone, { rescate: { ...r, enviado: true, omitido: true } }); continue; }
    if (lead.rescateEnviadoAt && ahora - lead.rescateEnviadoAt < 24 * 60 * 60 * 1000) { store.saveLead(phone, { rescate: { ...r, enviado: true } }); continue; }
    try {
      // 16-dic, prueba mitad y mitad: si pidió la muestra de un kit y no mandó el nombre, se la mandamos con "Tu Negocio"
      const ik = kits.esKit(lead.producto) && kits.info(lead.producto, lead);
      if (r.tipo === 'pide_datos' && ik && ik.soloNombre && !lead.muestraEnviada && lead.step === 'ESPERA_DATOS_MUESTRA' && ventas.grupoPrueba(phone) === 'prueba') {
        const datos = { nombre: 'Tu Negocio' };
        const { url, nombre } = kits.crearEnlace(ventas.host(), lead.producto, datos);
        await waService.sendDocument(phone, url, nombre, `${ik.regalo} · ejemplo`);
        store.agregarMensaje(phone, { from: 'bot', text: `📄 [Documento] ${nombre}`, type: 'document', mediaUrl: url });
        const tx = `Te dejo un ejemplo 👆 así queda tu *${ik.regalo}*, lista para imprimir ${ik.emoji}\n\nEscríbeme el *nombre de tu negocio* y te la mando gratis con el tuyo.`;
        await waService.sendTextMessage(phone, tx);
        store.agregarMensaje(phone, { from: 'bot', text: `[RESCATE 15 MIN] ${tx}`, type: 'text' });
        store.saveLead(phone, { rescate: { ...r, enviado: true }, rescateEnviadoAt: ahora, abNombre: 'prueba', muestraEjemplo: true });
        console.log(`[RESCATE] Muestra de ejemplo a +${phone}`);
        continue;
      }
      if (r.tipo === 'pide_datos' && ik && ik.soloNombre && !lead.abNombre) store.saveLead(phone, { abNombre: 'control' });
      const un = r.tipo === 'unidad' && require('./guias/unidad').de(lead);
      if (r.tipo === 'unidad' && !un) { store.saveLead(phone, { rescate: { ...r, enviado: true } }); continue; }
      const texto = un ? require('./guias/unidad').textoPregunta(un, internacional.esInternacional(phone, 'guias', lead) ? 'tu link de pago' : 'los datos de pago') : ventas.textoRescate(r.tipo, lead.producto, { ...lead, phone });
      await waService.sendTextMessage(phone, texto);
      store.agregarMensaje(phone, { from: 'bot', text: `[RESCATE 15 MIN] ${texto}`, type: 'text' });
      store.saveLead(phone, { rescate: { ...r, enviado: true }, rescateEnviadoAt: ahora });
      console.log(`[RESCATE] Enviado a +${phone} (${r.tipo})`);
    } catch (err) {
      console.error(`[RESCATE ERROR] +${phone}:`, err.message);
    }
  }
}

// ----------------------------------------------------------------------------
// Recordatorio de pago acordado: el cliente dijo "pago mañana al mediodía" y no ha vuelto a escribir.
// Un solo mensaje a la hora acordada, dentro de las 24 h de WhatsApp y fuera del horario de silencio.
// ----------------------------------------------------------------------------
async function _ejecutarRecordatorioPago(ahora = Date.now()) {
  if (!ACTIVO || ventas.enHorarioSilencio(ahora)) return;
  const convs = store.todasLasConversaciones();
  for (const lead of store.getAllLeads()) {
    const pp = lead.pagoPospuesto;
    if (!pp || pp.enviado || !pp.recordarAt || ahora < pp.recordarAt) continue;
    const phone = lead.phone;
    const conv = convs[phone];
    const ultC = conv && [...(conv.messages || [])].reverse().find((m) => m.from !== 'bot' && m.from !== 'operador');
    // ya volvió a escribir (salvo que lo último que dijo fue otra vez "mañana")
    if (!conv || conv.pausado || ((conv.ultimoDelCliente || 0) > pp.at && !(ultC && (ventas.esPagoPospuesto(ultC.text || '') || ventas.pideEspera(ultC.text || ''))))) continue;
    if (ahora - store.ultimoDelCliente(conv) >= 23.5 * 60 * 60 * 1000) { store.saveLead(phone, { pagoPospuesto: { ...pp, enviado: true, vencido: true } }); continue; }
    if (lead.paused || lead.optOut || lead.noLeSirve || ventas.esperaPersona(lead) || lead.esperaProducto || store.compradorDe(phone, lead.producto) || accesos.completoDe(phone, lead.producto) || store.comprobantePendiente(phone)) continue;
    try {
      // 29-dic: México recibe el recordatorio con su precio en pesos mexicanos (una hora atrás de Colombia)
      const gMx = lead.intl && lead.producto === 'guias' ? internacional.guiaDe(phone, lead) : null;
      if (gMx && String(phone).startsWith('52') && ventas.enHorarioSilencio(ahora - 3600e3)) continue;
      const g = pp.espera && lead.producto === 'guias' ? require('./guias/catalogo').get(lead.guia) : null;
      const texto = pp.espera ? ventas.textoRecordatorioEspera(g ? `*${g.titulo}*` : 'tu material', gMx ? internacional.montoTexto(gMx, phone, internacional.precioGuia(gMx, lead, phone)).replace(/\*/g, '') : ventas.cop(ventas.precioDe(lead)), lead.status === 'ESPERA_PAGO') : gMx ? internacional.textoRecordatorioDia(gMx, lead, phone) : ventas.textoRecordatorioPago(ventas.precioDe(lead), ventas.cuentas(store.getSettings()));
      await waService.sendTextMessage(phone, texto);
      store.agregarMensaje(phone, { from: 'bot', text: `[RECORDATORIO DE PAGO ACORDADO] ${texto}`, type: 'text' });
      store.saveLead(phone, { pagoPospuesto: { ...pp, enviado: true, enviadoAt: ahora } });
      console.log(`[RECORDATORIO PAGO] Enviado a +${phone}`);
    } catch (err) {
      console.error(`[RECORDATORIO PAGO ERROR] +${phone}:`, err.message);
    }
  }
}

// 21-dic: después del seguimiento 1, la nota de voz del dueño (mitad de los clientes, ver audiosDueno.js)
async function audioSeguimiento1(phone) {
  const lead = store.getLead(phone) || {};
  const conCuentas = lead.status === 'ESPERA_PAGO' || ((store.obtenerConversacion(phone) || {}).messages || []).some((m) => m.from === 'bot' && /Nequi \/ Llave/.test(m.text || ''));
  // Si ya oyó el audio de la muestra al recibirla, no se le manda otro audio sobre la muestra
  const clave = conCuentas ? 'cuentas' : lead.muestraEnviada && !(lead.audiosDueno || {}).muestra_envio ? 'muestra' : null;
  if (clave) await audiosDueno.enviar(waService, phone, clave);
}

// Iniciar cron / intervalo en segundo plano (cada 5 minutos; la prueba se revisa cada minuto)
function iniciarScheduler(intervaloMs = 5 * 60 * 1000) {
  console.log(`[SEGUIMIENTO] Scheduler iniciado (revisa cada ${intervaloMs / 60000} minutos).`);
  setInterval(() => {
    ejecutarSeguimientos().catch(err => {
      console.error('[SEGUIMIENTO CRON ERROR]:', err);
    });
  }, intervaloMs);
  setInterval(() => {
    ejecutarSeguimientoPruebas().catch(err => console.error('[SEGUIMIENTO PRUEBA CRON ERROR]:', err));
    ejecutarRescate15().catch(err => console.error('[RESCATE CRON ERROR]:', err));
    ejecutarRecordatorioPago().catch(err => console.error('[RECORDATORIO PAGO CRON ERROR]:', err));
  }, 60 * 1000);
}

const ejecutarSeguimientos = unaALaVez('seguimientos', _ejecutarSeguimientos);
const ejecutarSeguimientoPruebas = unaALaVez('pruebas', _ejecutarSeguimientoPruebas);
const ejecutarRescate15 = unaALaVez('rescate15', _ejecutarRescate15);
const ejecutarRecordatorioPago = unaALaVez('recordatorioPago', _ejecutarRecordatorioPago);

module.exports = {
  ejecutarSeguimientos,
  ejecutarSeguimientoPruebas,
  ejecutarRescate15,
  ejecutarRecordatorioPago,
  textoPrueba,
  iniciarScheduler
};
