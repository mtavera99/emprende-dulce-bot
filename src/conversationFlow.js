const store = require('./store');
const waService = require('./whatsappService');
const ocrValidator = require('./ocrValidator');
const paymentVerifier = require('./paymentVerifier');
const audioService = require('./audioService');
const accesos = require('./accesos');
const productCatalog = require('./productCatalog');
const ventas = require('./ventas');
const planes = require('./planes');
const metaCapi = require('./metaCapi');
const kits = require('./kits');
const internacional = require('./internacional');
const paypal = require('./paypal');
const oxxoPagina = require('./oxxoPagina');
const yapePagina = require('./yapePagina');
const dlocal = require('./dlocal');
const qrPeru = require('./qrPeru');
const yapeNequi = require('./yapeNequi');
const temas = require('./guias/temas');
const unidadGratis = require('./guias/unidad');
const audiosDueno = require('./audiosDueno');
const entregas = require('./entregas');
const aporte = require('./aporte');
const cambio = require('./cambioProducto');
const saldoGuia = require('./saldoGuia');
const combo = require('./combo');

// Limpia la respuesta de la IA: sin enlaces inventados, sin [placeholders] y sin frases cortadas
function limpiarRespuestaIA(texto, finishReason) {
  const host = ventas.host().replace(/^https?:\/\//, '');
  let t = String(texto || '')
    .replace(/https?:\/\/\S+/g, (u) => (u.includes(host) || u.includes('wa.me/') ? u : ''))
    .replace(/\[[^\]]{0,60}\]/g, '')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (finishReason === 'MAX_TOKENS' || !/[.!?…)\p{Extended_Pictographic}]$/u.test(t)) {
    const corte = Math.max(t.lastIndexOf('. '), t.lastIndexOf('! '), t.lastIndexOf('? '), t.lastIndexOf('\n'));
    if (corte > 40) t = t.slice(0, corte + 1).trim();
  }
  return t;
}

// Minutos entre la entrega del pack de moldes y la oferta del pack Emprende Dulce
const UPSELL_MS = () => Number(process.env.UPSELL_MINUTOS || 3) * 60 * 1000;

// Palabra que la IA escribe cuando el cliente quiere pagar; el sistema la cambia por las cuentas reales
const MARCA_PAGO = '[ENVIAR_DATOS_PAGO]';
// Pregunta "¿cuál quieres?" cuando el cliente pide otro producto (con ella se reconoce su respuesta escrita)
const MARCA_CAMBIO = '¿Cuál te muestro';

let _claude = null;
function claudeCliente() {
  if (!_claude) {
    const Anthropic = require('@anthropic-ai/sdk');
    const Cls = Anthropic.default || Anthropic;
    _claude = new Cls({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25000 });
  }
  return _claude;
}

// Título de guía en pocas palabras (las filas de una lista de WhatsApp admiten 24 caracteres)
function tituloCorto(t, max) {
  let x = String(t).replace(/^Gu[ií]a( Visual)?:?\s*/i, '').split(':')[0]
    .replace(/^(Producción|Fabricación|Cría|Reparación|Curso|Manual)( (Rentable|Artesanal|Comercial))? (de|del) /i, '')
    .replace(/ (para|en|de) (Vender|Negocio|Colombia|Casa)\b.*$/i, '').trim();
  if (x.length > max) x = x.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,]+(al|y|de|del|en|para|con|la|el|los|las)?[\s,]*$/i, '').replace(/,$/, '');
  return x.charAt(0).toUpperCase() + x.slice(1);
}

class ConversationFlow {
  constructor() {
    this.defaultPrice = 10000;
  }

  getSettings() {
    return store.getSettings();
  }

  // Comprador del producto que está mirando ahora (o del indicado): venta aprobada o acceso completo desbloqueado
  // a mano desde el panel. Quien compró moldes y ahora pregunta por muebles NO es comprador de muebles: se le vende.
  esComprador(phone, producto = null) {
    const lead = store.getLead(phone) || {};
    const prod = producto || lead.producto || null;
    // Guías: cada guía es una compra aparte (quien compró la de gallinas no tiene la de cerdos)
    if (prod === 'guias') return !!accesos.completoDe(phone, 'guias', lead.guia);
    return store.compradorDe(phone, prod) || !!accesos.completoDe(phone, prod === 'upsell_helados' ? 'helados' : prod || undefined);
  }

  // El cliente pide otro producto: se cambia y se le presenta el nuevo (con su precio, muestra y seguimientos)
  cambiarProducto(phone, lead, nuevo, extra = {}) {
    // 20-dic: con guías se mira la guía NUEVA (antes miraba la anterior: a quien ya tenía una guía la siguiente le salía como comprada)
    const yaLoTiene = nuevo === 'guias' && extra.guia ? !!accesos.completoDe(phone, 'guias', extra.guia) : this.esComprador(phone, nuevo);
    console.log(`[FLOW] +${phone} pasa de ${lead.producto} a ${nuevo}${yaLoTiene ? ' (ya lo tiene)' : ''}`);
    store.saveLead(phone, {
      ...extra, producto: nuevo, productoAnterior: lead.producto, cambioProductoAt: Date.now(), productoFijado: false,
      ...(extra.esperaProducto === undefined ? { esperaProducto: false } : {}), productoSinAclarar: false, listasReenviadas: 0,
      status: yaLoTiene ? 'PAGADO' : 'INTERESADO', step: yaLoTiene ? 'ENTREGADO' : 'INICIO', pitchPendiente: !yaLoTiene,
      seguimientosEnviados: 0, ultimoSeguimiento: 0, muestraEnviada: false, muestraReenviada: false, muestraImagenes: false, muestraOfrecidaAt: null,
      noLeSirve: null, rescate: null, pagoPospuesto: null, precioOfrecido: null, plan: null, descuentoPlanes: false, enfoqueMaster: false, capturaSanidad: null, precioProducto: null, esperaUpsell: false, esperaRespuestaUpsell: false, esperaUpgrade: null,
    });
    return nuevo;
  }

  // Los mensajes de un mismo número se atienden en orden, uno a la vez (texto + audio que llegan juntos
  // ya no corren en paralelo). Si uno tarda más de 20 s (p. ej. esperando la verificación de un pago), el siguiente sigue.
  handleIncomingMessage(phone, message) {
    this._colas = this._colas || new Map();
    const previo = this._colas.get(phone) || Promise.resolve();
    const espera = previo.then(() => {}, () => {});
    const tope = new Promise((r) => { const t = setTimeout(r, 20000); if (t.unref) t.unref(); });
    const actual = Promise.race([espera, tope]).then(() => this._handleIncomingMessage(phone, message))
      .catch((e) => this._respaldoError(phone, message, e));
    const marca = actual.catch(() => {});
    this._colas.set(phone, marca);
    marca.then(() => { if (this._colas.get(phone) === marca) this._colas.delete(phone); });
    return actual;
  }

  // 18-dic: si atender un mensaje falla (error del código o envío que no salió ni con reintentos), queda anotado
  // en /api/diagnostico-errores y, si el bot no alcanzó a contestar nada, el cliente recibe un aviso para que no
  // se quede sin respuesta (antes el mensaje quedaba en el chat y el bot callado).
  async _respaldoError(phone, message, error) {
    console.error(`[FLOW ERROR] Atendiendo a ${phone}:`, error && error.stack || error);
    try { waService.anotarError('flujo', phone, (error && (error.stack || error.message)) || error); } catch (e) { /* nada */ }
    try {
      const msgs = (store.obtenerConversacion(phone) || {}).messages || [];
      const ultimo = msgs.length ? msgs[msgs.length - 1] : null;
      if (ultimo && ultimo.from === 'bot') return;
      await this.decir(phone, '¡Perdona! 🙏 Se me enredó tu mensaje. ¿Me lo repites, por favor?');
    } catch (e) {
      console.error(`[FLOW ERROR] Tampoco salió el aviso a ${phone}:`, e.message);
      this._alVolverLaRed(phone, () => this.decir(phone, '¡Perdona! 🙏 Se me enredó tu mensaje. ¿Me lo repites, por favor?'));
    }
  }

  // 26-dic: si la red está caída, ni la respuesta ni el aviso de falla salen y el cliente quedaba en silencio.
  // Se vuelve a intentar a los 1, 3 y 10 minutos (en memoria), salvo que ya se le haya respondido o el chat esté en pausa.
  _alVolverLaRed(phone, accion, pausas = this.pausasRed || [60e3, 180e3, 600e3]) {
    const desde = Date.now();
    const intentar = (i) => {
      if (i >= pausas.length) { store.marcarAtendido(phone, false); return; }
      const t = setTimeout(async () => {
        const msgs = (store.obtenerConversacion(phone) || {}).messages || [];
        if (store.isPaused(phone) || msgs.some((m) => m.from !== 'cliente' && (m.timestamp || 0) >= desde)) return;
        try { await accion(); } catch (e) { console.error(`[FLOW ERROR] Reintento ${i + 1} con ${phone}:`, e.message); intentar(i + 1); }
      }, pausas[i]);
      if (t.unref) t.unref();
    };
    intentar(0);
  }

  // La pausa la puso el bot (no una persona) y el texto nombra un producto
  yaAclaro(phone, texto) {
    const lead = store.getLead(phone) || {};
    if (!lead.productoSinAclarar || lead.productoFijado || lead.optOut || lead.status === 'PAGADO' || store.comprobantePendiente(phone) || !String(texto).trim()) return false;
    const ult = [...((store.obtenerConversacion(phone) || {}).messages || [])].reverse().find((m) => m.from !== 'cliente');
    if (!ult || ult.from !== 'bot' || !/En un momento una persona del equipo te escribe/.test(ult.text || '')) return false;
    const pais = internacional.paisConGuias(phone);
    if (!pais && internacional.activo() && internacional.pais(phone)) return false;
    return productCatalog.identificarProducto(phone, String(texto).toLowerCase(), null, { ...lead, producto: null }).metodo !== 'DEFAULT' || !!require('./guias/catalogo').porNombre(texto, pais);
  }

  async _handleIncomingMessage(phone, message) {
    // 29-dic: el bot se puso en pausa solo porque no sabía qué anuncio vio, y ahora el cliente dice qué busca ("Quiero vender empanada"): sigue atendiendo
    if (message.type === 'text' && store.isPaused(phone) && this.yaAclaro(phone, (message.text && message.text.body) || '')) {
      store.setPaused(phone, false);
      store.saveLead(phone, { esperaProducto: true, productoSinAclarar: false, productoFijado: false, metodoDeteccion: 'DEFAULT', pitchPendiente: true, step: 'INICIO' });
    }
    // Si el bot está pausado por el operador humano, no responde automáticamente
    if (store.isPaused(phone)) {
      console.log(`[FLOW] Chat ${phone} está pausado por operador humano. Bot en silencio.`);
      // Solo registramos el mensaje en el store
      if (message.type === 'text') {
        store.agregarMensaje(phone, { from: 'cliente', text: message.text?.body || '', type: 'text' });
      } else if (message.type === 'image') {
        const img = await this.descargarYGuardarImagen(phone, message.image);
        store.agregarMensaje(phone, { from: 'cliente', text: '📷 [Comprobante/Imagen]' + (message.image?.caption ? ` ${message.image.caption}` : ''), type: 'image', mediaUrl: img.url });
      } else if (message.type === 'audio' || message.type === 'voice') {
        store.agregarMensaje(phone, { from: 'cliente', text: '🎙️ [Nota de voz recibida]', type: 'audio', mediaId: (message.audio || message.voice || {}).id || null });
      }
      return;
    }

    const msgType = message.type;

    // 1. Mensaje de TEXTO
    if (msgType === 'text') {
      const text = (message.text?.body || '').trim();
      // 1-ene, Perú: nombre, DNI y correo para su QR. En el chat quedan tapados y la IA no los ve
      const daDatos = qrPeru.pidiendo(store.getLead(phone));
      store.agregarMensaje(phone, { from: 'cliente', text: daDatos ? qrPeru.tapar(text) : text, type: 'text' });
      if (daDatos && await qrPeru.recibir(phone, text, this)) return;
      // Respuesta automática de WhatsApp Business del cliente ("en este momento no podemos responder"): no se contesta
      if (ventas.esRespuestaAutomatica(text)) { console.log(`[FLOW] Respuesta automática de ${phone}: no se contesta.`); return; }
      return await this.handleTextMessage(phone, text, message);
    }

    // 2. Mensaje de AUDIO / NOTA DE VOZ (Transcripción inteligente con IA)
    if (msgType === 'audio' || msgType === 'voice') {
      return await this.handleAudioMessage(phone, message.audio || message.voice);
    }

    // 3. Mensaje de IMAGEN (Comprobante de pago)
    if (msgType === 'image') {
      const primera = this.fotoDeEntrada(phone, message, message.image?.caption);
      const img = await this.descargarYGuardarImagen(phone, message.image);
      store.agregarMensaje(phone, { from: 'cliente', text: '📷 [Comprobante enviado]' + (message.image?.caption ? ` ${message.image.caption}` : ''), type: 'image', mediaUrl: img.url });
      return await this.handleImageMessage(phone, message.image, img, primera);
    }

    // 4. Botones / Respuestas interactivas
    if (msgType === 'interactive') {
      const btnId = message.interactive?.button_reply?.id || message.interactive?.list_reply?.id || '';
      const btnTitle = message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || '';
      store.agregarMensaje(phone, { from: 'cliente', text: `🔘 ${btnTitle}`, type: 'button' });
      return await this.handleButtonReply(phone, btnId, btnTitle);
    }

    // Comprobante enviado como documento (PDF o imagen adjunta): se revisa igual que una foto
    const docu = msgType === 'document' ? message.document : null;
    if (docu && /^(application\/pdf|image\/)/.test(docu.mime_type || '')) {
      const primera = this.fotoDeEntrada(phone, message, docu.caption);
      const img = await this.descargarYGuardarImagen(phone, docu);
      store.agregarMensaje(phone, { from: 'cliente', text: '📷 [Comprobante enviado] (documento' + (docu.filename ? ` ${docu.filename}` : '') + ')', type: 'image', mediaUrl: img.url });
      return await this.handleImageMessage(phone, docu, img, primera);
    }

    // Otros tipos (documentos, sticker, etc.)
    store.agregarMensaje(phone, { from: 'cliente', text: `📎 [Archivo tipo ${msgType}]`, type: msgType });
    // 22-dic: un video no se puede ver: se le pide por escrito una vez (a un cliente le quedaron 6 videos sin respuesta)
    if (msgType === 'video') {
      const lv = store.getLead(phone) || {};
      if (lv.optOut || Date.now() - (lv.videoAvisoAt || 0) < 12 * 3600e3) return;
      store.saveLead(phone, { videoAvisoAt: Date.now() });
      return await this.decir(phone, 'Vi que me mandaste un video 🙌 pero por aquí no lo puedo abrir. ¿Me cuentas por escrito qué me quieres mostrar o preguntar?');
    }
    // Un archivo que no se puede revisar mientras espera pago: lo ve un asesor y no se le promete nada
    if (msgType === 'document' && (store.getLead(phone) || {}).status === 'ESPERA_PAGO') {
      store.marcarAtendido(phone, false);
      return await this.decir(phone, 'Recibí tu archivo 🙌 Si es el comprobante, envíamelo mejor como *captura de pantalla (foto)* para validarlo al instante. Si no puedes, un asesor lo revisa en unos minutos.');
    }
  }

  // ── Modo aporte voluntario (src/aporte.js) ──
  async entregarAporte(phone) {
    const settings = this.getSettings();
    const lg = store.getLead(phone) || {};
    if (lg.producto === 'guias') return await this.entregarAporteGuia(phone, lg, settings);
    const link = settings.driveLinkMoldes || process.env.GOOGLE_DRIVE_LINK_MOLDES || '';
    const img = ventas.imagenes('moldes');
    await this.decir(phone, aporte.textoBienvenida());
    if (img.portada) await this.enviarImagen(phone, img.portada);
    await this.decir(phone, aporte.textoEntrega(link));
    if (img.mapa) await this.enviarImagen(phone, img.mapa, 'Así se arma el molde: se imprime en hojas Carta o A4 y se unen por las marcas');
    await this.decir(phone, aporte.textoPedido(ventas.cuentas(settings)));
    store.saveLead(phone, { aporteEntregadoAt: Date.now(), aporteCuentasAt: Date.now(), status: 'ESPERA_PAGO', step: 'APORTE_ENTREGADO', pitchPendiente: false, muestraEnviada: true, precioOfrecido: 0 });
    console.log(`[APORTE] Pack de moldes entregado por Drive a +${phone}`);
  }

  // 17-dic: guía con aporte voluntario: enlace personal + PDF de una, y después el pedido de aporte
  async entregarAporteGuia(phone, lead, settings) {
    const cat = require('./guias/catalogo');
    const g = cat.get(lead.guia);
    if (!g) { store.saveLead(phone, { aporte: false }); return await this.enviarPitchGuia(phone); }
    const acceso = accesos.crear(phone, 'guias', 'completo', { guia: g.slug, aporte: true });
    const enlace = `${ventas.host()}/acceso/${acceso.token}`;
    await this.decir(phone, aporte.textoBienvenidaGuia(g));
    if (cat.existe(g.slug, 'portada.jpg')) await this.enviarImagen(phone, `${ventas.host()}/guias/${g.slug}/portada.jpg`, `${g.icono || '📘'} ${g.titulo}`);
    await this.decir(phone, aporte.textoEntregaGuia(g, enlace));
    await this.enviarDocumento(phone, { url: `${enlace.replace('/acceso/', '/d/')}/guia`, nombre: `${g.titulo.replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, '').slice(0, 90)}.pdf`, caption: '📘 Tu guía completa' });
    const lf = store.getLead(phone) || lead;
    await this.decir(phone, aporte.textoPedido(ventas.cuentas(settings), lf));
    store.saveLead(phone, { aporteEntregadoAt: Date.now(), aporteCuentasAt: Date.now(), accesoToken: acceso.token, status: 'ESPERA_PAGO', step: 'APORTE_ENTREGADO', pitchPendiente: false, muestraEnviada: true, precioOfrecido: 0 });
    console.log(`[APORTE] Guía ${g.slug} entregada a +${phone}`);
  }

  async aceptarMasterAporte(phone) {
    const lead = store.getLead(phone) || {};
    if (!lead.aporteAt) return await this.decir(phone, aporte.textoPedido(ventas.cuentas(this.getSettings())));
    store.saveLead(phone, { esperaUpgrade: 'master', montoUpgrade: aporte.MIN_APORTE, ofertaMasterRespuesta: 'si' });
    return await this.decir(phone, aporte.textoCuentasMaster(ventas.cuentas(this.getSettings())));
  }

  async atenderAporte(phone, text) {
    const lead = store.getLead(phone) || {};
    if (!lead.aporteEntregadoAt) return await this.entregarAporte(phone);
    const n = ventas.normalizar(text);
    const esG = lead.producto === 'guias';
    // Respuesta escrita a la oferta del Master (o la pide más tarde)
    if (!esG && lead.aporteAt && lead.ofertaMasterAt && !lead.esperaUpgrade && ((lead.ofertaMasterRespuesta !== 'no' && Date.now() - lead.ofertaMasterAt < 48 * 3600e3 && (ventas.esAfirmacion(text) || /\bsi\b.*\b(quiero|dale|claro)\b/.test(n))) || /\bmaster\b/.test(n))) {
      return await this.aceptarMasterAporte(phone);
    }
    if (ventas.esContraEntrega(text) || ventas.pideEnvioFisico(text)) return await this.decir(phone, this.textoContraEntrega(true));
    if (ventas.esPedidoTarjeta(text)) {
      const lk = ventas.linkPago(lead.producto);
      return await this.decir(phone, lk ? `¡Claro! 💳 Aquí puedes aportar con tarjeta o PSE, el valor que quieras:\n${lk}\n\nCuando termines, mándame la captura y te confirmo 🙏` : aporte.textoPedido(ventas.cuentas(this.getSettings()), lead));
    }
    if (ventas.esPedidoPago(text) || /\b(cuentas?|nequi|daviplata|llave|aport[eoa]r?|donar|donacion)\b/.test(n)) {
      store.saveLead(phone, { aporteCuentasAt: Date.now() });
      return await this.decir(phone, aporte.textoPedido(ventas.cuentas(this.getSettings()), lead));
    }
    if (/\b(no (me )?(abre|carga|descarga|funciona|sirve)|enlace|link|drive|pdf)\b/.test(n) && !/[?¿].*precio/.test(n)) {
      if (esG) {
        const g = require('./guias/catalogo').get(lead.guia);
        const ac = accesos.completoDe(phone, 'guias', lead.guia);
        if (g && ac) return await this.decir(phone, aporte.textoEntregaGuia(g, `${ventas.host()}/acceso/${ac.token}`).replace(/\n\nTe la mando también[^\n]*/, '\n\nÁbrelo en Chrome o Safari 🙌'));
      } else return await this.decir(phone, aporte.textoEntrega(this.getSettings().driveLinkMoldes || ''));
    }
    return await this._responderConGemini(phone, text, this.getSettings(), lead.producto || 'moldes', { aporte: true });
  }

  // 16-dic: productos con anuncios gastando hoy (los que más gastan primero), para la lista de "¿qué anuncio viste?"
  async opcionesProducto(phone = '') {
    const cat = require('./guias/catalogo');
    const pg = internacional.paisConGuias(phone);
    if (pg) return [...cat.lista(pg).slice(0, 9).map((g) => ({ id: `elige_guia_${g.slug}`, title: `${g.icono || '📘'} ${tituloCorto(g.titulo || g.slug, 21)}`, description: `Guía PDF: ${g.titulo || g.slug}`.slice(0, 72) })),
      { id: 'elige_otro', title: '✍️ Otro tema', description: 'Escríbeme qué estás buscando' }];
    const puntaje = new Map();
    try {
      const pm = require('./pautaMeta');
      if (pm.conectada()) {
        const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
        const d = await Promise.race([pm.obtener(hoy, hoy), new Promise((r) => setTimeout(() => r(null), 4000))]);
        for (const f of (d && d.filas) || []) {
          if (!(f.spend > 0)) continue;
          const g = cat.porAnuncio(f.ad_id) || cat.porAnuncio(f.adset_id) || cat.porAnuncio(f.campaign_id);
          if (g && g.pais) continue; // edición de otro país: no sale en la lista de Colombia
          let k = g ? `guia_${g.slug}` : null;
          if (!k) for (const id of ['sanidad', 'bomberos', 'asambleas']) {
            const ids = (productCatalog.PRODUCTOS[id]?.metaIds || []).map(String);
            if ([f.ad_id, f.adset_id, f.campaign_id].some((x) => ids.includes(String(x)))) { k = `prod_${id}`; break; }
          }
          if (k) puntaje.set(k, (puntaje.get(k) || 0) + f.spend);
        }
      }
    } catch (e) { console.warn('[FLOW] opcionesProducto:', e.message); }
    const titulo = { prod_sanidad: ['🧼 Plan de saneamiento', 'Planillas de sanidad para tu negocio'], prod_bomberos: ['🧯 Visita de Bomberos', 'Plan de emergencias y documentos'], prod_asambleas: ['🏢 Asamblea de copropiedad', 'Kit para propiedad horizontal'] };
    let claves = [...puntaje.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    if (!claves.length) claves = ['prod_sanidad', 'prod_bomberos', ...cat.lista().slice(-7).reverse().map((g) => `guia_${g.slug}`)];
    const filas = [];
    for (const k of claves) {
      if (titulo[k]) filas.push({ id: `elige_${k}`, title: titulo[k][0], description: titulo[k][1] });
      else { const g = cat.get(k.slice(5)); if (g) filas.push({ id: `elige_${k}`, title: `${g.emoji || '📘'} ${tituloCorto(g.titulo || g.slug, 21)}`, description: `Guía PDF: ${g.titulo || g.slug}` }); }
      if (filas.length >= 9) break;
    }
    filas.push({ id: 'elige_otro', title: '✍️ Otro tema', description: 'Escríbeme qué estás buscando' });
    return filas;
  }

  async preguntarProductoLista(phone, otraVez = false) {
    const texto = otraVez
      ? '¡Con gusto! 🙌 Solo me falta saber qué te interesó. Toca *Ver opciones* y elige el tema, o escríbeme en una palabra de qué era el anuncio.'
      : '¡Hola! 👋 Gracias por escribirnos. Toca *Ver opciones* y elige lo que viste en el anuncio, así te mando la información correcta 🙌';
    const filas = await this.opcionesProducto(phone);
    await waService.sendList(phone, texto, 'Ver opciones', filas);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Lista: ${filas.map((f) => f.title).join(' | ')}]`, type: 'interactive' });
  }

  async enviarCatalogo(phone) {
    store.saveLead(phone, { catalogoEnviado: Date.now(), esperaProducto: true, productoSinAclarar: false, productoFijado: false, metodoDeteccion: 'DEFAULT', preguntasProducto: 1, listasReenviadas: 0, pitchPendiente: true, step: 'INICIO', status: 'INTERESADO' });
    return await this.decir(phone, temas.textoCatalogo(internacional.paisConGuias(phone)));
  }

  // Respuesta a la lista de "¿qué anuncio viste?"
  async elegirDeLista(phone, btnId) {
    const lead = store.getLead(phone) || {};
    const k = btnId.slice(6);
    if (k === 'otro') {
      store.saveLead(phone, { esperaProducto: true });
      return await this.decir(phone, '¡Listo! Escríbeme en pocas palabras qué estás buscando o de qué era el anuncio 🙌');
    }
    let producto = null, extra = {};
    if (k.startsWith('guia_')) {
      const g = require('./guias/catalogo').get(k.slice(5));
      if (g) { producto = 'guias'; extra = { guia: g.slug }; }
    } else if (k.startsWith('prod_') && productCatalog.PRODUCTOS[k.slice(5)]) producto = k.slice(5);
    if (!producto) return await this.preguntarProductoLista(phone);
    this.cambiarProducto(phone, lead, producto, { ...extra, esperaProducto: false, productoSinAclarar: false });
    store.saveLead(phone, { metodoDeteccion: 'LISTA_ANUNCIO', pitchPendiente: false });
    return await this.sendMainPitch(phone, this.getSettings(), null, producto);
  }

  detectarProducto(phone, text, message = null) {
    let lead = store.getLead(phone);
    // 16-dic: anuncio de la campaña de Moldes con aporte voluntario (src/aporte.js). Solo esos IDs activan el modo.
    const refAp = message && message.referral;
    if (refAp && aporte.esAnuncio(refAp.source_id) && !(lead && lead.aporte && lead.producto === 'moldes') && !(lead && lead.status === 'PAGADO' && lead.producto === 'moldes')) {
      this.cambiarProducto(phone, lead || {}, 'moldes', { referral: refAp, adId: String(refAp.source_id), ctwaClid: refAp.ctwa_clid || (lead && lead.ctwaClid), metodoDeteccion: 'META_APORTE', aporte: true, esperaProducto: false });
      store.saveLead(phone, { productoFijado: true });
      return 'moldes';
    }
    // 17-dic: anuncio de una guía relanzada con aporte voluntario (src/aporte.js GUIAS)
    const gAp = refAp && aporte.guiaDeAnuncio(refAp.source_id);
    if (gAp && !(lead && lead.aporte && lead.producto === 'guias' && lead.aporteGuia === gAp) && !accesos.completoDe(phone, 'guias', gAp)) {
      if (lead) store.saveLead(phone, { guia: gAp });
      this.cambiarProducto(phone, store.getLead(phone) || {}, 'guias', { referral: refAp, adId: String(refAp.source_id), ctwaClid: refAp.ctwa_clid || (lead && lead.ctwaClid), metodoDeteccion: 'META_APORTE', aporte: true, aporteGuia: gAp, guia: gAp, esperaProducto: false, aporteEntregadoAt: null, aporteCuentasAt: null, aporteAt: null });
      store.saveLead(phone, { productoFijado: true });
      return 'guias';
    }
    // 15-dic: el bot preguntó qué anuncio vio (llegó sin dato del anuncio): su respuesta elige el producto como si fuera nuevo
    if (lead && lead.esperaProducto && !lead.productoFijado && lead.status !== 'PAGADO') {
      const d = productCatalog.identificarProducto(phone, text, message, { ...lead, producto: null });
      if (d.metodo === 'DEFAULT') {
        // 16-dic: "Arepas", "Wok", "cerdos": nombre corto de una guía (sus keywords son más específicas)
        const g = require('./guias/catalogo').porNombre(text, internacional.paisConGuias(phone));
        if (g) {
          store.saveLead(phone, { esperaProducto: false, pitchPendiente: true, step: 'INICIO', producto: 'guias', guia: g.slug, sector: null, metodoDeteccion: 'TEXT_NOMBRE_GUIA' });
          return 'guias';
        }
        store.saveLead(phone, { metodoDeteccion: 'DEFAULT' }); return lead.producto;
      }
      store.saveLead(phone, { esperaProducto: false, pitchPendiente: true, step: 'INICIO', producto: null, guia: null, sector: null });
      lead = store.getLead(phone);
    }
    const detection = productCatalog.identificarProducto(phone, text, message, lead);
    // Afuera de Colombia solo se vende Moldes: un número extranjero sin producto claro entra por Moldes
    const paisGuias = internacional.paisConGuias(phone); // 26-dic: México tiene guías propias
    if (detection.metodo === 'DEFAULT' && internacional.activo() && internacional.pais(phone)) detection.producto = 'moldes';
    // 18-dic: reels orgánicos de la página ("escríbenos WOK al WhatsApp"). Sin anuncio, un mensaje que nombra una guía por su
    // nombre corto ("wok", "arepas", "jugos", "aire") va directo a esa guía en vez de la lista "Ver opciones". Solo si el chat
    // todavía no tenía producto (o lo tenía por defecto) y no ha comprado. metodoDeteccion ORGANICO_PALABRA mide estos chats.
    if (detection.metodo === 'DEFAULT' && !(message && message.referral) && (!lead || !lead.producto || lead.metodoDeteccion === 'DEFAULT')
      && !(lead && (lead.productoFijado || lead.status === 'PAGADO')) && (paisGuias || !(internacional.activo() && internacional.pais(phone)))) {
      const g = require('./guias/catalogo').porNombre(text, paisGuias);
      if (g) {
        detection.producto = 'guias'; detection.guia = g.slug; detection.metodo = 'ORGANICO_PALABRA';
        // Marca fija (metodoDeteccion cambia a LEAD_HISTORY desde el segundo mensaje)
        if (!(lead && lead.organico)) store.saveLead(phone, { organico: true, organicoAt: Date.now(), organicoGuia: g.slug, organicoTexto: text.slice(0, 40) });
      }
    }
    if (lead && lead.producto) {
      // Pide otro producto por su nombre ("muebles", "melamina", "moldes", "postres") o llega por un anuncio de otro producto
      // No cambia por texto si: responde al upsell, niega, está escribiendo los datos de su negocio para la muestra (ESPERA_DATOS_MUESTRA), o el operador fijó el producto
      const negando = ventas.esRechazo(text) || /\bno\b.{0,20}\b(quiero|interesa|necesito|busco)\b/.test(ventas.normalizar(text));
      const dandoDatosMuestra = kits.esKit(lead.producto) && lead.step === 'ESPERA_DATOS_MUESTRA';
      // 17-dic: con una guía asignada, el texto nunca la cambia a otro producto: un cliente de Bloques habló de "moldes" para bloques
      // y recibió el pack de Moldes de costura. Si pide dos cosas, la IA ofrece el combo.
      const enGuia = lead.producto === 'guias' && !!lead.guia;
      const bloqueaTexto = lead.esperaRespuestaUpsell || lead.esperaUpsell || negando || dandoDatosMuestra || lead.productoFijado || enGuia;
      let pide = bloqueaTexto ? null : productCatalog.productoPedido(text);
      // 25-dic: una droguería (26-dic: también peluquería, barbería, estética u odontología) que llegó por Sanidad y lo cuenta cuando se le
      // pide el nombre del negocio: pasa a su kit
      if (dandoDatosMuestra && lead.producto === 'sanidad' && !lead.productoFijado && !lead.esperaRespuestaUpsell && !lead.esperaUpsell && !negando && lead.status !== 'PAGADO') pide = cambio.otroNegocio(text);
      // 20-dic: con la presentación ya enviada, nombrar otro producto no cambia el chat ("estoy pagando los arriendos"): si lo pide
      // de verdad lo resuelve atenderCambio (src/cambioProducto.js), que cambia si es otro día y pregunta si es la misma charla.
      const empezado = !lead.pitchPendiente && !!lead.step && lead.step !== 'INICIO';
      if (pide && empezado && pide !== lead.producto && !cambio.permiteMencion(pide, text) && !this.esComprador(phone, pide)) pide = null;
      // En Sanidad, hablar de "postres" o "helados" es hablar del negocio de alimentos, salvo que pida explícitamente recetas/recetario
      if (pide === 'helados' && lead.producto === 'sanidad' && !/\b(recetas?|recetario|emprende dulce)\b/.test(ventas.normalizar(text))) {
        pide = null;
      }
      const porAnuncio = detection.metodo && detection.metodo.startsWith('META') && detection.producto !== lead.producto && productCatalog.PRODUCTOS[detection.producto] && productCatalog.PRODUCTOS[detection.producto].keywords;
      // Nombra una guía ("la guía de administración del conjunto") estando en otro producto: pasa a esa guía
      const porTextoGuia = !bloqueaTexto && !empezado && !pide && detection.metodo === 'TEXT_KEYWORD_GUIAS' && lead.producto !== 'guias' && lead.status !== 'PAGADO';
      const nuevo = pide && pide !== lead.producto ? pide : porAnuncio ? detection.producto : porTextoGuia ? 'guias' : null;
      if (nuevo) {
        const ref = (message && message.referral) || null;
        return this.cambiarProducto(phone, lead, nuevo, { ...(ref ? { referral: ref, adId: ref.source_id ? String(ref.source_id) : lead.adId, ctwaClid: ref.ctwa_clid || lead.ctwaClid, metodoDeteccion: detection.metodo } : {}), ...(detection.guia ? { guia: detection.guia } : {}) });
      }
    }
    // Guías: un anuncio de otra guía cambia la guía (no el producto) mientras no haya comprado esa conversación
    if (lead && lead.producto === 'guias' && detection.guia && lead.guia !== detection.guia && detection.metodo.startsWith('META')) {
      const yaLaTiene = !!accesos.completoDe(phone, 'guias', detection.guia);
      store.saveLead(phone, yaLaTiene ? { guia: detection.guia } : {
        guia: detection.guia, pitchPendiente: true, precioOfrecido: null, precioProducto: null, status: 'INTERESADO', step: 'INICIO',
        seguimientosEnviados: 0, ultimoSeguimiento: 0, muestraEnviada: false, muestraReenviada: false, muestraImagenes: false, productoFijado: false, noLeSirve: null,
      });
    }
    // 17-dic: con una guía ya asignada, las palabras del cliente nunca la cambian por otra (solo un anuncio nuevo
    // o la lista/pregunta de "¿qué anuncio viste?"). Pasó con Wok → Raciones por "preparaciones" y Aire → Raciones.
    if (lead && lead.producto === 'guias' && lead.guia && detection.guia && detection.guia !== lead.guia && !String(detection.metodo || '').startsWith('META')) {
      return lead.producto;
    }
    // Si el cliente ya compró o el producto se corrigió a mano en el panel, el producto queda fijo.
    if (lead && lead.producto && (lead.productoFijado || lead.status === 'PAGADO')) return lead.producto;
    // Las palabras clave solo eligen producto si el cliente todavía no tenía uno.
    // Un anuncio nuevo (referral) sí puede cambiarlo.
    if (lead && lead.producto && detection.metodo && detection.metodo.startsWith('TEXT_KEYWORD') && detection.producto !== lead.producto) {
      return lead.producto;
    }
    
    // Guardar el producto y la atribución del anuncio en el lead
    const updates = { producto: detection.producto };
    if (detection.guia) updates.guia = detection.guia;
    // Cambió de producto (otro anuncio): una oferta vieja sin producto marcado no se arrastra al nuevo
    if (lead && lead.producto && lead.producto !== detection.producto && lead.precioOfrecido && !lead.precioProducto) updates.precioOfrecido = null;
    if (detection.adId) updates.adId = detection.adId;
    if (detection.metodo) updates.metodoDeteccion = detection.metodo;
    // Atribución del anuncio aunque el producto se haya detectado por texto (anuncio nuevo sin ID registrado)
    const ref = detection.referral || (message && message.referral) || null;
    if (ref) { updates.referral = ref; if (!updates.adId && ref.source_id) updates.adId = String(ref.source_id); }
    // Identificador del clic en el anuncio (para enviar la compra a Meta con la API de conversiones)
    if (ref && ref.ctwa_clid) updates.ctwaClid = ref.ctwa_clid;
    // Sanidad por sector (panadería, comidas rápidas, carnes): por el anuncio o por lo que cuenta el cliente
    if (detection.producto === 'sanidad') {
      // 16-dic: los anuncios generales de Sanidad nombran "panaderías" en una lista; su texto no dice el negocio del cliente.
      // Con un anuncio general conocido, el sector sale solo de lo que escribe el cliente.
      const adSan = String(updates.adId || (lead && lead.adId) || '');
      const generalSan = !!adSan && (productCatalog.PRODUCTOS.sanidad.metaIds || []).map(String).includes(adSan)
        && !Object.values(kits.ANUNCIOS_SECTOR).some((ids) => ids.includes(adSan));
      const textoAnuncio = generalSan ? '' : `${(ref && ref.headline) || ''} ${(ref && ref.body) || ''}`;
      const delCliente = kits.sectorDe(null, text || '');
      const sector = kits.sectorDe(updates.adId, `${textoAnuncio} ${text || ''}`);
      if (delCliente) { updates.sector = delCliente; updates.sectorCliente = true; }
      else if (sector && !(lead && lead.sector && !updates.adId)) updates.sector = sector;
      // Leads de anuncios generales a los que antes se les puso "panadería" por el texto del anuncio
      else if (generalSan && lead && lead.sector && !lead.sectorCliente && !sector) updates.sector = null;
    }

    store.saveLead(phone, updates);
    return detection.producto;
  }

  // Envía un texto y lo guarda en el historial del chat
  async decir(phone, texto) {
    await waService.sendTextMessage(phone, texto);
    store.agregarMensaje(phone, { from: 'bot', text: texto, type: 'text' });
    // 19-dic: si se le prometió que una persona le escribe, queda el aviso en el panel (un comprobante por revisar ya tiene el suyo)
    if (ventas.prometePersona(texto) && !store.comprobantePendiente(phone)) {
      const l = store.getLead(phone) || {};
      if (!ventas.esperaPersona(l)) store.saveLead(phone, { pidePersona: Date.now() });
      store.marcarAtendido(phone, false);
    }
  }

  async enviarImagen(phone, url, caption = '') {
    try {
      await waService.sendImage(phone, url, caption);
      store.agregarMensaje(phone, { from: 'bot', text: `🖼️ [Imagen] ${caption || url.split('/').pop()}`, type: 'image', mediaUrl: url });
      return true;
    } catch (e) {
      console.error(`[FLOW] No se pudo enviar la imagen ${url} a +${phone}:`, e.message);
      return false;
    }
  }

  // 16-dic: si Meta rechaza el PDF se reintenta a los 3 s y, si vuelve a fallar, se manda el enlace en un texto
  async enviarDocumento(phone, doc, opciones = {}) {
    for (let intento = 1; intento <= 2; intento++) {
      try {
        await waService.sendDocument(phone, doc.url, doc.nombre, doc.caption);
        store.agregarMensaje(phone, { from: 'bot', text: `📄 [Documento] ${doc.nombre}`, type: 'document', mediaUrl: doc.url });
        return true;
      } catch (e) {
        console.error(`[FLOW] No se pudo enviar el documento ${doc.nombre} a +${phone} (intento ${intento}):`, e.message);
        if (intento === 1) await new Promise((r) => setTimeout(r, opciones.esperaMs ?? 3000));
      }
    }
    if (opciones.sinEnlace || !doc.url) return false;
    try {
      await this.decir(phone, `${doc.caption ? `${doc.caption}\n` : ''}📄 *${doc.nombre}*\nÁbrelo aquí: ${doc.url}`);
      return 'enlace';
    } catch (e) {
      console.error(`[FLOW] Tampoco salió el enlace de ${doc.nombre} a +${phone}:`, e.message);
      return false;
    }
  }

  // 20-dic: cliente que no lee bien o cuyos audios no se escuchan: no se le pide escribir.
  // Queda el aviso "espera que le escribas" en el panel (para mandarle un audio) y recibe botones simples.
  async atenderSinLeer(phone) {
    const lead = store.getLead(phone) || {};
    store.saveLead(phone, { prefiereAudio: true, ...(ventas.esperaPersona(lead) ? {} : { pidePersona: Date.now() }) });
    store.marcarAtendido(phone, false);
    const ult = this.ultimoDelBot(phone);
    if (ult && /^Listo 🙌 Ya le avisé/.test(ult.text || '')) return;
    const h = ventas.horaColombia();
    const cuando = h >= 7 && h < 20 ? 'en un rato' : 'mañana temprano';
    if (this.esComprador(phone)) return await this.decir(phone, `Listo 🙌 Ya le avisé a una persona del equipo para que te mande un audio ${cuando}.`);
    const texto = `Listo 🙌 Ya le avisé a una persona del equipo para que te mande un audio explicándote, ${cuando}.\n\nSi quieres, mientras tanto toca un botón 👇`;
    const botones = [{ id: 'muestra', title: '🎁 Ver muestra gratis' }, { id: 'comprar', title: '💳 Quiero comprar' }];
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
  }

  ultimoDelBot(phone) {
    const msgs = (store.obtenerConversacion(phone).messages || []).filter((m) => m.from !== 'cliente');
    return msgs[msgs.length - 1] || null;
  }

  // ── 20-dic: el mismo cliente pide otro producto (reglas en src/cambioProducto.js) ──
  // Devuelve algo si ya respondió; null si el mensaje sigue su curso normal.
  async atenderCambio(phone, text, message = null) {
    const lead = store.getLead(phone);
    if (!lead || !lead.producto) return null;
    const prop = lead.propuestaCambio;
    if (message && message.referral) { if (prop && !prop.respuesta) store.saveLead(phone, { propuestaCambio: { ...prop, respuesta: 'anuncio' } }); return null; }
    if (lead.intl || (internacional.activo() && internacional.pais(phone))) return null;
    if (lead.esperaProducto || lead.productoSinAclarar || lead.pitchPendiente || store.comprobantePendiente(phone)) return null;

    // a) Le acabamos de preguntar cuál quiere
    const ult = this.ultimoDelBot(phone);
    if (prop && !prop.respuesta && Date.now() - (prop.at || 0) < 48 * 3600e3 && ult && (ult.text || '').includes(MARCA_CAMBIO)) {
      const n = ventas.normalizar(text);
      const nombra = cambio.nombrados(text);
      const clave = prop.guia ? `guias:${prop.guia}` : prop.producto;
      const niega = /^(2|no\b|nop\b|sig[oa]\b|seguir|seguimos|la primera|el primero|con la primera|la misma|la de antes|esta|con esta)/.test(n) || nombra.has(cambio.claveDe(lead));
      if (niega) return await this.responderCambio(phone, false);
      if (ventas.esAfirmacion(text) || /^(1|esa|ese|es[ae] (misma|mismo)|la otra|el otro|la nueva|la segunda|si\b.{0,30})$/.test(n) || (nombra.has(clave) && n.split(' ').length <= 8)) return await this.responderCambio(phone, true);
      // "¿Cómo pago?" sin decir cuál: no se adivina la cuenta, se pregunta otra vez (una sola vez)
      if (ventas.esPedidoPago(text) && !prop.repetida) return await this.preguntarCambio(phone, prop, true);
      store.saveLead(phone, { propuestaCambio: { ...prop, respuesta: 'otra cosa' } });
    }

    // b) Pide otro producto
    // Pide ayuda con otra guía que ya compró ("la de apicultura no me abre"): se le atiende esa
    const nom = [...cambio.nombrados(text)];
    const otraGuia = nom.length === 1 && nom[0].startsWith('guias:') ? nom[0].slice(6) : null;
    if (nom.length === 1 && nom[0] !== cambio.claveDe(lead) && (otraGuia ? accesos.completoDe(phone, 'guias', otraGuia) : this.esComprador(phone, nom[0]))
      && (ventas.esNoAbre(text) || ventas.esSoporteDescarga(text) || /\b(no (me |se )?abren?|enlace|link|no me llego|descargar|perdi)\b/.test(ventas.normalizar(text)))) {
      return await this.pasarAProducto(phone, otraGuia ? { producto: 'guias', guia: otraGuia } : { producto: nom[0], guia: null }, text);
    }
    const delCliente = (store.obtenerConversacion(phone).messages || []).filter((m) => m.from === 'cliente');
    const previo = delCliente.length >= 2 ? delCliente[delCliente.length - 2] : null;
    if (!previo) return null;
    const huecoMs = Date.now() - (previo.timestamp || 0);
    // Está dando los datos de su negocio o respondiendo a una oferta de hoy: no se interrumpe
    if (lead.capturaSanidad || ((lead.esperaRespuestaUpsell || lead.esperaUpsell || lead.esperaUpgrade) && huecoMs < cambio.OTRO_DIA_MS)) return null;
    // Con aporte voluntario ya tiene la guía, pero mientras no aporte sigue en esa conversación
    const comprador = this.esComprador(phone) && !(aporte.esAporte(lead, phone) && !lead.aporteAt);
    const d = cambio.decidir({ lead, texto: text, huecoMs, comprador, esperaDatos: lead.step === 'ESPERA_DATOS_MUESTRA' });
    if (!d) return null;
    // La 2.ª guía que se le acaba de ofrecer con descuento: se respeta ese precio
    if (d.guia && lead.oferta2 && lead.oferta2.slug === d.guia && !lead.oferta2.respuesta && Date.now() - (lead.oferta2.at || 0) < 24 * 3600e3) return await this.aceptarOfertaGuia(phone);
    if (d.accion === 'directo') return await this.pasarAProducto(phone, d);
    // Ya le preguntamos por ese mismo hace poco y dijo que no: no se insiste
    if (prop && prop.respuesta === 'no' && prop.producto === d.producto && (prop.guia || null) === (d.guia || null) && Date.now() - (prop.at || 0) < 24 * 3600e3) return null;
    return await this.preguntarCambio(phone, d);
  }

  async preguntarCambio(phone, d, repetida = false) {
    const lead = store.getLead(phone) || {};
    store.saveLead(phone, { propuestaCambio: { producto: d.producto, guia: d.guia || null, at: Date.now(), respuesta: null, repetida } });
    const g = d.guia && require('./guias/catalogo').get(d.guia);
    const nuevo = cambio.nombre(d.producto, d.guia), actual = cambio.nombre(lead.producto, lead.guia);
    const oferta = g && require('./guias/nichos').precioOferta(lead, g.slug); // la 2.ª guía que ya se le ofreció con descuento
    const precio = !g ? '' : oferta ? ` (tu precio especial: ${ventas.cop(oferta)})` : ` (${ventas.cop(g.precio || 31900)})`;
    const texto = repetida ? `Para pasarte bien los datos 🙌 ${MARCA_CAMBIO}: *${nuevo}*${precio} o *${actual}*?`
      : `¡Sí, también lo tenemos! 🙌 *${nuevo.charAt(0).toUpperCase()}${nuevo.slice(1)}*${precio}.\n\n${MARCA_CAMBIO}: esa, o seguimos con *${actual}*?`;
    await waService.sendButtons(phone, texto, [{ id: 'cambio_si', title: '👉 Sí, esa' }, { id: 'cambio_no', title: 'Sigo con la primera' }]);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: 👉 Sí, esa | Sigo con la primera]`, type: 'interactive' });
    return true;
  }

  async responderCambio(phone, acepta) {
    const lead = store.getLead(phone) || {};
    const prop = lead.propuestaCambio;
    if (!prop) return null;
    if (prop.respuesta === (acepta ? 'si' : 'no')) return true; // dos toques al mismo botón
    store.saveLead(phone, { propuestaCambio: { ...prop, respuesta: acepta ? 'si' : 'no', respondioAt: Date.now() } });
    if (acepta) return await this.pasarAProducto(phone, prop);
    const sigue = `¡Perfecto! 🙌 Seguimos con *${cambio.nombre(lead.producto, lead.guia)}*.`;
    if (this.esComprador(phone)) { await this.decir(phone, `${sigue} Cualquier duda, me escribes por aquí.`); return true; }
    if (lead.step === 'ESPERA_DATOS_MUESTRA') { await this.decir(phone, `${sigue}\n\n${kits.textoPedirDatos(lead.producto, false, lead)}`); return true; }
    if (lead.status === 'ESPERA_PAGO') { await this.decir(phone, `${sigue} Cuando hagas la transferencia de *${ventas.cop(ventas.precioDe(lead))}*, mándame la captura por aquí.`); return true; }
    if (!lead.muestraEnviada) {
      store.saveLead(phone, { step: 'MUESTRA_OFRECIDA', muestraOfrecidaAt: Date.now() });
      await this.decir(phone, `${sigue} ¿Te mando la muestra gratis?`); return true;
    }
    store.saveLead(phone, { step: 'DATOS_OFRECIDOS' });
    await this.decir(phone, `${sigue} Te queda en *${ventas.cop(ventas.precioDe(lead))}*, pago único. ¿Te paso los datos de pago?`);
    return true;
  }

  // Deja el chat en el producto nuevo y lo presenta (o le recuerda su enlace si ya lo compró)
  async pasarAProducto(phone, d, text = 'enlace') {
    const lead = store.getLead(phone) || {};
    this.cambiarProducto(phone, lead, d.producto, { ...(d.guia ? { guia: d.guia, guiaAnterior: lead.guia || null } : {}), metodoDeteccion: 'CAMBIO_TEXTO', ...(d.producto === 'sanidad' ? { sector: null } : {}), optOut: false });
    if (this.esComprador(phone)) { await this.atenderComprador(phone, text, { producto: d.producto }); return true; }
    if (kits.esKit(d.producto)) await this.enviarGanchoKit(phone, d.producto, false);
    else await this.sendMainPitch(phone, this.getSettings(), null, d.producto);
    return true;
  }

  async handleTextMessage(phone, rawText, message = null) {
    const text = String(rawText || '').trim();
    const settings = this.getSettings();
    // 28-dic: "yo no pedí esa, compré la de abejas": recibe otra vez la guía que sí compró
    const corregida = await this.corregirGuia(phone, text, message);
    if (corregida) return corregida;
    const cambiado = await this.atenderCambio(phone, text, message);
    if (cambiado) return cambiado;
    const producto = this.detectarProducto(phone, text.toLowerCase(), message);
    const lead = store.getLead(phone) || {};
    const conv = store.obtenerConversacion(phone);
    const botMessages = (conv?.messages || []).filter(m => m.from === 'bot');
    const pitchYaEnviado = !lead.pitchPendiente && ((lead.step && lead.step !== 'INICIO') || botMessages.length > 0);

    // 15-dic: sin dato del anuncio y con un texto genérico ("¡Hola! Quiero más información") el bot no sabe qué producto
    // vio el cliente. Antes caía en el producto por defecto (moldes, sin pauta): ahora pregunta 2 veces y luego lo deja en pausa.
    // 16-dic: también si vuelve días después con el mismo texto genérico y sin anuncio (antes del 15-dic esos chats quedaron en Moldes)
    const msgsCliente = (conv?.messages || []).filter(m => m.from === 'cliente');
    const previo = msgsCliente.length >= 2 ? msgsCliente[msgsCliente.length - 2] : null;
    const vuelveGenerico = (!lead.esperaProducto || (lead.preguntasProducto || 0) >= 2) && botMessages.length > 0 && !(message && message.referral)
      && /^(hola\W*)?(buen[oa]s\W*\w*\W*)?(quiero|quisiera|deseo|me gustaria|necesito)\s+((conseguir|obtener|recibir|tener)\s+)?(mas\s+)?informacion(\s+sobre\s+(esto|eso))?\W*$/.test(ventas.normalizar(text))
      && previo && (Date.now() - (previo.timestamp || 0)) > 12 * 3600e3;
    // (después del primer mensaje el método pasa a LEAD_HISTORY: se reconoce por Moldes sin ningún anuncio registrado)
    const moldesSinAnuncio = lead.producto === 'moldes' && !lead.adId && !lead.referral;
    if ((lead.metodoDeteccion === 'DEFAULT' || (vuelveGenerico && moldesSinAnuncio)) && !lead.productoFijado && lead.status !== 'PAGADO' && !this.esComprador(phone)
      && (lead.esperaProducto || botMessages.length === 0 || vuelveGenerico) && (internacional.paisConGuias(phone) || !(internacional.activo() && internacional.pais(phone)))) {
      if (vuelveGenerico) { lead.preguntasProducto = 0; lead.listasReenviadas = 0; store.saveLead(phone, { preguntasProducto: 0, listasReenviadas: 0, productoSinAclarar: false }); }
      const veces = lead.preguntasProducto || 0;
      // 19-dic: "Buenas tardes", "Me interesa" o "." no son un intento fallido de aclarar: se repite la lista (máx. 2 veces)
      const reenvios = lead.listasReenviadas || 0;
      // 27-dic: "mándame todos los cursos" o "no recuerdo el anuncio": recibe la lista completa (una vez) y se espera cuál elige
      if (!lead.catalogoEnviado && temas.pideCatalogo(text)) return await this.enviarCatalogo(phone);
      if (veces > 0 && reenvios < 2 && ventas.esTextoSinTema(text)) {
        store.saveLead(phone, { esperaProducto: true, listasReenviadas: reenvios + 1, pitchPendiente: true, step: 'INICIO', status: 'INTERESADO' });
        return await this.preguntarProductoLista(phone, true);
      }
      if (veces < 2) {
        store.saveLead(phone, { esperaProducto: true, preguntasProducto: veces + 1, pitchPendiente: true, step: 'INICIO', status: 'INTERESADO' });
        if (veces === 0) return await this.preguntarProductoLista(phone);
        return await this.decir(phone, 'Para no mandarte algo que no es 🙏, escríbeme en pocas palabras *de qué era el anuncio* (por ejemplo: ' + (internacional.paisConGuias(phone) ? require('./guias/catalogo').lista(internacional.paisConGuias(phone)).map((g) => String(g.corto || g.titulo).toLowerCase()).slice(0, 5).join(', ') : 'saneamiento, bomberos, wok, arepas, aire acondicionado, cerdos, bloques…') + ').');
      }
      // Tercera vez sin aclarar: no se adivina el producto; el chat queda en pausa para que lo atienda una persona desde el panel
      store.saveLead(phone, { esperaProducto: false, productoSinAclarar: true });
      store.setPaused(phone, true);
      return await this.decir(phone, '¡Gracias! 🙌 En un momento una persona del equipo te escribe por aquí para ayudarte.');
    }

    // 20-dic: pide que le expliquen por audio o dice que no sabe leer → aviso a una persona y botones (no se le pide escribir)
    if (pitchYaEnviado && ventas.pideAudio(text) && !store.comprobantePendiente(phone)) return await this.atenderSinLeer(phone);

    // 26-dic: la IA ya le dijo que este producto no es para él: no se le vuelve a vender (ni muestra, ni planes, ni cuentas)
    if (lead.noLeSirve && pitchYaEnviado && !this.esComprador(phone)) {
      const vuelve = (message && message.referral) || (previo && Date.now() - (previo.timestamp || 0) > 12 * 3600e3);
      const pideDeVerdad = ventas.esPedidoPago(text) || (ventas.esPedidoMuestra(text) && !/\bno\b/.test(ventas.normalizar(text)));
      if (vuelve || pideDeVerdad) { store.saveLead(phone, { noLeSirve: null }); lead.noLeSirve = null; }
      else {
        const ult = this.ultimoDelBot(phone);
        const cierre = '¡Con mucho gusto! 🙌 Si más adelante necesitas algo de lo nuestro, me escribes por aquí. ¡Que te vaya muy bien!';
        const cortesia = ventas.esAcuse(text) || ventas.esCierreCortes(text) || ventas.esRechazo(text) || (ventas.esAfirmacion(text) && !(ult && /\?/.test(ult.text || '')));
        if (cortesia) { if (ult && ult.text === cierre) { store.marcarAtendido(phone, true); return; } return await this.decir(phone, cierre); }
        return await this._responderConGemini(phone, text, settings, producto, { nota: 'ya le dijiste que este producto no es para su negocio o necesidad. No le ofrezcas planes, muestra ni pago; solo si ahora aclara que es para algo a lo que sí le sirve, dile "sí te sirve" y por qué' });
      }
    }
    // 26-dic: en Sanidad, cuando se le pide el nombre del negocio, cuenta que es un consultorio médico, una IPS, un lavadero…: lo aclara la IA
    if (producto === 'sanidad' && lead.step === 'ESPERA_DATOS_MUESTRA' && !this.esComprador(phone) && ventas.negocioSinAlimentos(text)) {
      return await this._responderConGemini(phone, text, settings, producto, { nota: 'el cliente cuenta qué negocio tiene. Este plan es solo para negocios que manejan alimentos: si el suyo no los maneja, dile con honestidad que este plan no le sirve y que no lo compre' });
    }

    // 20-dic: quien dijo que paga después y responde "Ok", "Gracias" o "Listo, feliz tarde" sigue sin seguimientos
    // (antes cualquier mensaje suyo borraba la pausa y a los 26 min le llegaba "¿pudiste hacer la transferencia?")
    // 24-dic: si ya pagó, un "muchas gracias" lo atiende como comprador (antes le decía "aquí quedo pendiente de tu comprobante")
    const yaPago = this.esComprador(phone) && !(aporte.esAporte(lead, phone) && !lead.aporteAt);
    if (!yaPago && lead.pagoPospuesto && Date.now() - (lead.pagoPospuesto.at || 0) < 48 * 3600e3 && pitchYaEnviado && !store.comprobantePendiente(phone)
      && (ventas.esAcuse(text) || (lead.pagoPospuesto.dia && ventas.avisaDespues(text)) || (ventas.pagoPospuestoActivo(lead) && ventas.soloConfirmaInteres(text) && !/\?|muestra|escr[ií]be(me)?|SEGUIMIENTO/i.test((this.ultimoDelBot(phone) || {}).text || '')))) {
      store.saveLead(phone, { pagoPospuesto: { ...lead.pagoPospuesto, at: Date.now() } });
      const ultBot = botMessages[botMessages.length - 1];
      if (ultBot && /^¡Con gusto! 🙌/.test(ultBot.text || '')) { store.marcarAtendido(phone, true); return; }
      return await this.decir(phone, lead.pagoPospuesto.dia ? '¡Con gusto! 🙌 Aquí quedo pendiente, sin afán.' : '¡Con gusto! 🙌 Aquí quedo pendiente de tu comprobante.');
    }

    // A0. Moldes con aporte voluntario (solo la campaña de prueba): entrega primero, aporte después (también tras aportar)
    if ((producto === 'moldes' || producto === 'guias') && aporte.esAporte(store.getLead(phone), phone)) return await this.atenderAporte(phone, text);

    // A. Quien ya compró recibe soporte, nunca datos de pago ni ofertas (salvo que responda al Upsell)
    if (this.esComprador(phone)) {
      // 16-dic: respuesta escrita a la oferta de la 2.ª guía (24 h)
      if (lead.oferta2 && !lead.oferta2.respuesta && Date.now() - (lead.oferta2.at || 0) < 24 * 3600 * 1000) {
        const no2 = /^(2|no|nop|no gracias|ahora no|no por ahora|no me interesa|no gracias por ahora)$/.test(ventas.normalizar(text));
        if (no2) return await this.rechazarOfertaGuia(phone);
        // 28-dic: un "Ok" a otra cosa ("una persona revisa el comprobante") no compra la 2.ª guía
        const enPantalla = saldoGuia.ofertaEnPantalla(lead, this.ultimoDelBot(phone));
        if ((enPantalla && ventas.esAfirmacion(text)) || /^(si+ la agrego|la agrego|agregala|agregar)$/.test(ventas.normalizar(text)) || (enPantalla && /^si+ la quiero$/.test(ventas.normalizar(text)))) return await this.aceptarOfertaGuia(phone);
      }
      if (lead.esperaRespuestaUpsell) {
        // Solo respuestas completas: "no me abre el archivo" o "sí, pero no descarga" son soporte, no una respuesta a la oferta
        const nu = ventas.normalizar(text);
        if (/^(1|si+|si quiero|si por favor|si porfa|si señor|si senora|claro|claro que si|dale|quiero|lo quiero|si lo quiero|agregar|agregalo|si agregar|de una|me interesa|si me interesa)$/.test(nu)) {
          return await this.enviarDatosPagoUpsell(phone);
        }
        if (/^(2|no|nop|no gracias|ahora no|no por ahora|no me interesa|no gracias por ahora)$/.test(nu)) {
          store.saveLead(phone, { esperaRespuestaUpsell: false, esperaUpsell: false });
          return await this.decir(phone, '¡Entendido! 🙌 Disfruta mucho tu Mega Pack de Moldes 🧵 Si necesitas cualquier cosa con la impresión o el armado, aquí estamos a la orden.');
        }
      }
      // Comprador de sanidad: datos del negocio por WhatsApp y paso al Llave en Mano
      if (producto === 'sanidad') {
        const r = await this.atenderCompradorSanidad(phone, text);
        if (r) return r;
      }
      // Comprador de moldes que quiere subir de plan ("quiero el master", "mejorar mi plan")
      if (producto === 'moldes' && planes.hayPlanes() && !lead.intl) {
        const sube = await this.ofrecerUpgrade(phone, text);
        if (sube) return sube;
      }
      return await this.atenderComprador(phone, text);
    }

    // B. No quiere más mensajes: se responde una vez y se apagan los seguimientos
    if (ventas.esRechazo(text)) {
      store.saveLead(phone, { optOut: true, optOutAt: Date.now() });
      return await this.decir(phone, `Listo, no te escribo más 🙏 Si algún día lo quieres, me escribes por aquí y con gusto te ayudo.`);
    }
    // 14-dic: "Ok" o "Gracias" justo después de pedir que no le escriban no reactiva los seguimientos
    if (lead.optOut && /^((ok\w*|vale|listo|gracias|muchas|mil|bueno|dale|bendiciones|amen|igualmente|feliz|buen|dia|tarde|noche|que|este|bien)\s*)*$/.test(ventas.normalizar(text) || '')) return null;
    if (lead.optOut) store.saveLead(phone, { optOut: false });

    // 27-dic (dueño): no quiere pagar por adelantado → una unidad completa gratis (guías) o las pruebas de entrega; nunca las cuentas
    if (pitchYaEnviado && !store.comprobantePendiente(phone) && ventas.pideRecibirPrimero(text)) {
      if (producto === 'guias' && unidadGratis.de(lead)) return await this.enviarUnidadGratis(phone);
      if (!ventas.esContraEntrega(text)) return await this.responderDesconfianza(phone, producto);
    }
    // B0. Contra entrega o envío físico: todo es digital (19-dic; antes la IA contestaba otra cosa)
    if (pitchYaEnviado && (ventas.esContraEntrega(text) || ventas.pideEnvioFisico(text))) return await this.decir(phone, this.textoContraEntrega(false));

    // 27-dic (dueño): pide PayPal, o dice que ya pagó con el link de PayPal (se confirma solo, no hace falta la captura)
    if (pitchYaEnviado && paypal.listo() && !this.esComprador(phone, producto) && !aporte.esAporte(lead, phone) && !lead.esperaUpgrade && !store.comprobantePendiente(phone)) {
      if (ventas.esAvisoPago(text) && lead.paypalAt && (paypal.pide(text) || (Date.now() - lead.paypalAt < 24 * 3600e3 && /\bya pague\b/.test(ventas.normalizar(text))))) {
        return await this.decir(phone, '¡Gracias! 🙌 Si pagaste con *PayPal*, se confirma solo y tu compra te llega por este chat en 1 o 2 minutos. Si pagaste por otro medio, mándame aquí la captura del comprobante.');
      }
      if (paypal.pide(text)) return await this.enviarPaypal(phone);
    }

    // 27-dic (dueño): "¿qué trae?", "el temario": le llega el índice completo de la guía como imagen
    if (producto === 'guias' && pitchYaEnviado && !this.esComprador(phone, 'guias') && !aporte.esAporte(lead, phone) && !store.comprobantePendiente(phone) && ventas.pideIndice(text)) {
      if (await this.enviarIndice(phone, { pedido: true })) return await this.decir(phone, this.textoTrasIndice(phone));
    }

    // B1. Moldes desde un número fuera de Colombia: embudo en dólares con link de pago de Whop (src/internacional.js)
    if (internacional.esInternacional(phone, producto)) {
      return producto === 'guias' ? await this.atenderGuiaIntl(phone, text, pitchYaEnviado) : await this.atenderInternacional(phone, text, pitchYaEnviado);
    }

    // B2. Kits normativos: embudo con la muestra dentro del chat (ver src/kits.js)
    if (kits.esKit(producto) && pitchYaEnviado) {
      const nk = ventas.normalizar(text);
      // Respondió al primer mensaje (gancho) escribiendo en vez de tocar el botón
      if (lead.step === 'GANCHO_ENVIADO') {
        // 16-dic: "si por favor gracias", "Sí claro" también aceptan la muestra (antes caían en J y recibían las cuentas)
        if (/^(1|uno|si+|si la quiero|la quiero|si quiero|quiero|dale|de una|claro|ok|okay|listo|bueno|si por favor|si porfa|me interesa)$/.test(nk) || (!lead.muestraEnviada && ventas.esAfirmacion(text))) return await this.enviarMuestra(phone, producto);
        if (/^(2|dos|precio|precios|ver precios|planes|ver planes|cuanto vale|cuanto cuesta|valor)$/.test(nk)) return await this.enviarPlanesKit(phone, producto);
      }
      // Estamos esperando nombre y NIT (o cédula/placa/dirección) para generar la muestra
      if (lead.step === 'ESPERA_DATOS_MUESTRA') {
        // Los datos pueden llegar en dos mensajes ("Delipollos jep" y luego el NIT): se juntan con el anterior
        const previo = lead.muestraParcial && Date.now() - (lead.muestraParcialAt || 0) < 60 * 60 * 1000 ? lead.muestraParcial : '';
        const datos = kits.leerDatos(producto, text) || (previo ? kits.leerDatos(producto, `${previo} ${text}`) || kits.leerDatos(producto, `${text} ${previo}`) : null);
        if (datos) {
          if (previo) store.saveLead(phone, { muestraParcial: null });
          return await this.enviarMuestraChat(phone, producto, datos);
        }
        // Ya dio el nombre y no tiene el NIT a mano ("sin nit", "no tengo nit"): se arma la muestra solo con el nombre
        if (previo && /\b(sin (el )?(nit|numero|cedula)|no (lo )?tengo( el)? (nit|numero|cedula)|no tengo|no se cual es|no lo se|no me lo se|(aun |todavia )?no (lo |la )?(he|e|hemos|emos|ha|a) (registrado|sacado|tramitado)|no (estoy|esta|estamos) registrad\w*|no (tiene|tenemos|tengo) (nit|rut|registro)|sin (rut|registro))\b/.test(nk)) {
          const nombrePrevio = previo.replace(/\s+/g, ' ').trim().slice(0, 80);
          store.saveLead(phone, { muestraParcial: null });
          return await this.enviarMuestraChat(phone, producto, { nombre: nombrePrevio, nit: '__________' });
        }
        const esAfirmacion = /^(si+|me gustaria|me interesa|se ve bien|muy bien|bien|ok|okay|listo|dale|claro|bueno|perfecto|genial|excelente|de una|quiero|lo quiero|la quiero|gracias)( (mucho|por favor|porfa|gracias))?$/.test(nk);
        // 25-dic: "Ok muchas gracias por su honestidad, muchos éxitos" es una despedida, no el nombre mal escrito
        if (!previo && !esAfirmacion && ventas.esCierreCortes(text)) return await this.decir(phone, '¡Con mucho gusto! 🙌 Si más adelante quieres tu muestra gratis, me escribes el *nombre de tu negocio* y te la mando. ¡Muchos éxitos!');
        // Solo el nombre del negocio, sin NIT ("Kao coffe gastrobar", "Mazuren 15"): se le pide únicamente el NIT, sin decirle que no se leyó.
        // Se admiten números cortos en el nombre (torre, etapa, número del conjunto), no uno largo que parezca NIT o cédula.
        const diceSinNit = /\b(sin (el )?(nit|numero|cedula)|no (lo )?tengo( el)? (nit|numero|cedula)|(aun |todavia )?no (lo |la )?(he|e|hemos|emos|ha|a) (registrado|sacado|tramitado)|no (estoy|esta|estamos) registrad\w*|no (tiene|tenemos|tengo) (nit|rut|registro)|sin (rut|registro))\b/.test(nk);
        const sinNitAplica = producto !== 'fotomultas' && producto !== 'arriendos';
        // 19-dic: "Restaurante Campestre los Guayacanes 🍀" no salía por el emoji: se quitan antes de revisar el nombre
        const nombreLimpio = ventas.sinEmojis(text);
        const pareceNombre = !esAfirmacion && !diceSinNit && nombreLimpio.length <= 80 && !/[?¿]/.test(nombreLimpio) && !/\d{5,}/.test(nombreLimpio) &&
          /^[A-Za-z0-9ÁÉÍÓÚÑÜáéíóúñü&.,'´#\- ]+$/.test(nombreLimpio) && /[A-Za-zÁÉÍÓÚÑÜáéíóúñü]{3,}/.test(nombreLimpio) &&
          nombreLimpio.split(/\s+/).length <= 8 && nombreLimpio.length >= 3;
        // 14-dic: "Buenas", "Yo tengo es una droguería" o "Prueba" no son el nombre del negocio
        const noEsNombre = /^((aun|todavia) no\b|no (le |lo )?tengo\b|no se\b|espere?\b|un momento)|^(hola|holi|buenas|buenos|buen dia|saludos|que tal|gracias|bendicion\w*|amen|ok\w*|prueba\w*|precio\w*|info\w*|yo\b|tengo\b|tenemos\b|soy\b|es (un|una|el|la)\b|mi negocio es|el plan|plan de|quiero|necesito|me interesa|(la|el) (primera?|segunda?|uno|dos|1|2)\b|(la )?opcion\b|perfecto\b|de acuerdo\b|esta bien\b)|\bme parece (bien|perfect\w*|buen\w*)\b|\b(una pregunta|pregunta|yo tengo|tengo (un|una)|quisiera|me (puede|puedes|podria|podrias)|cuanto (vale|cuesta|sale))\b/.test(nk);
        // 27-dic: "¿ahí explican cómo llenar eso?": va el ejemplo ya lleno (antes salía como nombre del negocio) y se sigue esperando el nombre
        if (producto === 'sanidad' && !previo && ventas.pideEjemploLleno(text) && !ventas.esPedidoPago(text)) {
          const e = await this.enviarEjemploLleno(phone, { faltaNombre: true });
          if (e) return e;
        }
        // 21-dic: "muestre para ver" salía como nombre del negocio en la planilla. Se le pide el nombre una vez; si insiste, va un ejemplo con "Tu Negocio"
        if (sinNitAplica && !previo && ventas.pideVerMuestra(text)) {
          if (lead.muestraPideVer && kits.info(producto, lead).soloNombre) return await this.enviarMuestraChat(phone, producto, { nombre: 'Tu Negocio', nit: '__________' });
          store.saveLead(phone, { muestraPideVer: true });
          return await this.decir(phone, kits.info(producto, lead).soloNombre ? '¡Claro que sí! 🙌 Para armártela solo me falta el *nombre de tu negocio*. Escríbemelo y te la mando en PDF aquí mismo.' : kits.textoPedirDatos(producto, false, store.getLead(phone)));
        }
        // 21-dic: el nombre con ciudad y años de servicio, o "Mi negocio se llama…": se saca solo el nombre en vez de volver a pedirlo
        const nombreLargo = sinNitAplica && !diceSinNit && kits.info(producto, lead).soloNombre ? ventas.nombreNegocioLargo(text) : null;
        if (nombreLargo) {
          store.saveLead(phone, { muestraParcial: null, muestraSinNit: false });
          return await this.enviarMuestraChat(phone, producto, { nombre: nombreLargo, nit: '__________' });
        }
        const fraseNoNombre = ventas.esFraseNoNombre(text); // 22-dic: "Como es el pago", "El precio"
        const soloNombre = sinNitAplica && pareceNombre && !noEsNombre && !fraseNoNombre;
        // Sanidad (13-dic): con solo el nombre sale la muestra; el NIT se pide después del pago
        if (soloNombre && kits.info(producto, lead).soloNombre) {
          store.saveLead(phone, { muestraParcial: null, muestraSinNit: false });
          return await this.enviarMuestraChat(phone, producto, { nombre: nombreLimpio.replace(/[.,]+$/, '').slice(0, 80), nit: '__________' });
        }
        // Avisó antes que no tiene el NIT ("No tengo el NIT") y ahora manda solo el nombre: se arma la muestra sin NIT
        if (sinNitAplica && lead.muestraSinNit && pareceNombre && !fraseNoNombre) {
          store.saveLead(phone, { muestraParcial: null, muestraSinNit: false });
          return await this.enviarMuestraChat(phone, producto, { nombre: nombreLimpio.replace(/[.,]+$/, '').slice(0, 80), nit: '__________' });
        }
        // Dice que no tiene el NIT antes de dar el nombre: se le pide solo el nombre y se recuerda para el siguiente mensaje
        if (sinNitAplica && diceSinNit && !previo) {
          store.saveLead(phone, { muestraSinNit: true });
          const i = kits.info(producto, store.getLead(phone));
          const queNombre = producto === 'asambleas' ? 'el *nombre del conjunto o edificio*' : 'el *nombre de tu negocio*';
          return await this.decir(phone, `¡Tranquilo, no hay problema! 🙌 Escríbeme solo ${queNombre} y te armo tu *${i.regalo}* sin el NIT.`);
        }
        if (text.length <= 120 && !/[?¿@]/.test(text) && !esAfirmacion && !diceSinNit && !fraseNoNombre) store.saveLead(phone, { muestraParcial: text, muestraParcialAt: Date.now() });
        if (soloNombre && !lead.muestraPidioNit) {
          store.saveLead(phone, { muestraPidioNit: true });
          const i = kits.info(producto, store.getLead(phone));
          return await this.decir(phone, `¡Perfecto, *${text.trim()}*! 🙌 Ahora solo me falta el *NIT* (o tu cédula si eres persona natural).\n\nSi no lo tienes a mano, escribe *sin NIT* y te armo tu *${i.regalo}* solo con el nombre.`);
        }
        if (esAfirmacion && !lead.muestraReintento) {
          store.saveLead(phone, { muestraReintento: true });
          return await this.decir(phone, kits.textoPedirDatos(producto, false, store.getLead(phone)));
        }
        // Pregunta o comentario ("cuánto todo", "es para una fundación") en vez de los datos: lo responde la IA
        const esPregunta = /[?¿]/.test(text) || fraseNoNombre || ventas.esPedidoPago(text) || /^(1|2)$/.test(nk) ||
          /\b(cuanto|cuantos|precio|precios|valor|vale|cuesta|costo|incluye|trae|sirve|funciona|es para|para una?|fundacion|no me llego|no tengo|como|porque|por que|donde|cuando|que es|tambien)\b/.test(nk) ||
          // Cuenta su caso ("tengo una multa de hace 4 años", "indebida notificación", "el inquilino no paga"): lo responde la IA
          /\b(tengo|tenia|multas?|fotomultas?|comparendos?|notific\w*|prescri\w*|vendi\w*|embarg\w*|inquilin\w*|arrendatari\w*|no paga|me deben|deuda|demanda\w*|abogad\w*|hace \d+)\b/.test(nk) ||
          nk.split(' ').length > 8;
        if (!esPregunta && text.length <= 120 && !lead.muestraReintento) {
          store.saveLead(phone, { muestraReintento: true });
          return await this.decir(phone, kits.textoPedirDatos(producto, true, store.getLead(phone)));
        }
      }
    }

    // C. HONESTIDAD: acceso de prueba primero
    // 25-dic: "gracias por su honestidad" es una despedida, no pide el acceso de prueba
    if (!ventas.esCierreCortes(text) && /\b(honestidad|honesto|acceso\s+primero|env[ií]alo\s+primero|verificar\s+primero|p[aá]salo\s+primero|mu[eé]stramelo\s+primero)\b/i.test(text)) {
      // Sanidad / Bioseguridad / Turismo / Droguería / Odontología / Fotomultas / Arriendos: la prueba primero es la vista previa interactiva (con el precio de descuento guardado)
      if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
        if (ventas.precioDe(lead) >= ventas.precioNormal(producto, lead.plan)) store.setLeadPrecio(phone, ventas.precioDescuento(producto, lead.plan));
        return await this.enviarMuestra(phone, producto, { reenvio: !!lead.muestraEnviada });
      }
      return await this.enviarHonestidad(phone, settings, producto);
    }

    // C2. Tiene la prueba HONESTIDAD y dice que no le abre: se le reenvía su enlace de prueba con instrucciones
    const pruebaActiva = lead.prueba && lead.prueba.token && accesos.estado(lead.prueba.token).ok;
    if (pruebaActiva && (ventas.esNoAbre(text) || /\b(link|enlace)\b/i.test(text)) && !ventas.esPedidoPago(text)) {
      store.marcarAtendido(phone, false);
      return await this.decir(phone,
        `Te lo reenvío 🙌 Este es tu acceso de prueba:\n${ventas.host()}/prueba/${lead.prueba.token}\n\n` +
        `📱 Tócalo y, si se abre dentro de WhatsApp, usa los 3 puntos ⋮ → *Abrir en Chrome* (o Safari en iPhone). Ahí toca el patrón gratis y se abre el PDF directo.\n\n` +
        `Si te sale algún error, mándame un pantallazo y te ayudo.`);
    }

    // C2b. 24-dic: "No me abre neki": no puede pagar por ahí. Se le dan las otras formas de pago (antes se le reenviaba la muestra)
    const fallaMedio = pitchYaEnviado && ventas.esFallaMedioPago(text);
    if (fallaMedio && !store.comprobantePendiente(phone) && !internacional.esInternacional(phone, producto, lead) && (conv?.messages || []).some((m) => m.from === 'bot' && /Nequi/.test(m.text || ''))) {
      const link = ventas.linkPago(producto, lead.plan);
      const monto = ventas.cop(ventas.precioDe(lead));
      store.saveLead(phone, { status: 'ESPERA_PAGO', ...(link ? { linkTarjetaAt: Date.now() } : {}) });
      return await this.decir(phone, `Tranquilo, a veces pasa 🙌 Los *${monto}* también los puedes pagar así:\n\n🔑 *Llave (Bre-B)* desde cualquier banco, *Nequi* o *Daviplata*: al mismo número que te dejé arriba.` +
        `${link ? `\n💳 *Tarjeta o PSE*: ${link}\nAhí escribes el valor *${monto}* (sale como *Carbonata*).` : ''}\n\nO intentas más tarde, sin afán. Cuando pagues, me mandas la captura por aquí.`);
    }

    // C3. Espera la muestra y no la ve ("nada que llega", "no me llegó")
    const contextoMuestra = lead.muestraEnviada || lead.muestraOfrecidaAt || ['MUESTRA_OFRECIDA', 'MUESTRA_ENVIADA', 'BOTONES_ENVIADOS'].includes(lead.step);
    // 19-dic: en guías, "no sale ninguna página" o "no me abre" también reenvía la muestra (antes la IA pedía escribir "no me llegó")
    const noVeMuestra = !fallaMedio && (ventas.esNoLlego(text) || (producto === 'guias' && lead.muestraEnviada && !/\b(pago|pagar(te|le|la|lo)?|datos|cuentas?|transferi\w*|transferencia|nequi|daviplata|llave|qr|comprobante)\b/.test(ventas.normalizar(text))
      && (ventas.esNoVeMuestra(text) || ventas.esNoAbre(text) || ventas.esPideImagenes(text) || ventas.esperaVerMuestra(text))));
    if (pitchYaEnviado && contextoMuestra && noVeMuestra && !store.comprobantePendiente(phone)) {
      if (!lead.muestraEnviada) return await this.enviarMuestra(phone, producto);
      // 19-dic: si el PDF no le abre (o ya se le reenvió), la muestra va en imágenes
      if (producto === 'guias' && !lead.muestraImagenes && (lead.muestraReenviada || ventas.esNoAbre(text) || ventas.esNoVeMuestra(text) || ventas.esPideImagenes(text) || (ventas.esperaVerMuestra(text) && !ventas.esNoLlego(text)))) {
        if (await this.enviarMuestraImagenes(phone)) return;
      }
      if (!lead.muestraReenviada) {
        store.saveLead(phone, { muestraEnviada: false, muestraReenviada: true });
        return await this.enviarMuestra(phone, producto, { reenvio: true });
      }
      store.marcarAtendido(phone, false);
      return await this.decir(phone, `Ya te la reenvié 🙏 Es ${ventas.descripcionMuestra(producto).replace(/^\d+ PDF: /, 'el PDF con ')}, más arriba en este chat. Un asesor revisa tu caso y te escribe en un momento.`);
    }

    // C3b. Pide pagar con tarjeta / PSE: se le manda el link de Bold con el valor exacto
    // 26-dic: "mañana, hoy no puedo, no tengo Nequi" es pagar después (C4), no pedir el link de la tarjeta
    const aplazaSinNequi = ventas.sinNequi(text) && ventas.esPagoPospuesto(text) && !/\b(tarjeta|credito|debito|pse|link|enlace)\b/.test(ventas.normalizar(text));
    if (pitchYaEnviado && ventas.esPedidoTarjeta(text) && !aplazaSinNequi && !store.comprobantePendiente(phone) && !internacional.esInternacional(phone, producto, lead)) {
      const link = ventas.linkPago(producto, lead.plan);
      if (link) {
        const monto = ventas.precioDe(lead);
        store.saveLead(phone, { status: 'ESPERA_PAGO', linkTarjetaAt: Date.now(), rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
        return await this.decir(phone, `¡Claro! 💳 Paga con tarjeta o PSE aquí: ${link}\n\nEscribe el valor *${ventas.cop(monto)}* (en el pago aparece como *Carbonata*, nuestra pasarela) y cuando quede aprobado me envías la captura por este chat 🙌\n\n_Los pagos con tarjeta o PSE los confirmamos a mano, así que tu acceso puede tardar unos minutos en llegar._`);
      }
    }

    // C4. Promete pagar después ("pago mañana al mediodía", "estoy sin señal"): se le guarda el precio y se pausan los seguimientos
    if (pitchYaEnviado && ventas.esPagoPospuesto(text)) {
      const ahora = Date.now();
      const recordarAt = ventas.momentoRecordatorio(text, ahora);
      const yaTieneCuentas = (conv?.messages || []).some((m) => m.from === 'bot' && /Nequi/.test(m.text || ''));
      store.saveLead(phone, { pagoPospuesto: { at: ahora, recordarAt, enviado: false, texto: text.slice(0, 120) } });
      return await this.decir(phone, ventas.textoPagoPospuesto(ventas.precioDe(lead), recordarAt, yaTieneCuentas ? null : ventas.cuentas(settings), ahora, aplazaSinNequi && !internacional.esInternacional(phone, producto, lead)));
    }

    // 30-dic: pide que lo esperen: igual, sin seguimientos y con un solo recordatorio suave
    if (pitchYaEnviado && ventas.pideEspera(text) && !ventas.esPedidoPago(text) && !store.comprobantePendiente(phone) && lead.step !== 'ESPERA_DATOS_MUESTRA' && !internacional.esInternacional(phone, producto, lead)) {
      const conDatos = (conv?.messages || []).some((m) => m.from === 'bot' && /Nequi \/ Llave/.test(m.text || ''));
      store.saveLead(phone, { pagoPospuesto: { at: Date.now(), dia: true, espera: true, recordarAt: ventas.momentoEspera(text), enviado: false, texto: text.slice(0, 120) } });
      if (/Sin afán, tómate tu tiempo/.test((this.ultimoDelBot(phone) || {}).text || '')) return store.marcarAtendido(phone, true);
      return await this.decir(phone, ventas.textoEspera(ventas.cop(ventas.precioDe(lead)), conDatos));
    }

    // 25-dic: paga en efectivo o consignando (sin Nequi): se le explica cómo, con el número y su precio
    if (pitchYaEnviado && ventas.pagaEnEfectivo(text) && !(ventas.conPlanes(producto) && !lead.plan) && !store.comprobantePendiente(phone) && !internacional.esInternacional(phone, producto, lead)) {
      const monto = ventas.precioDe(lead);
      await this.decir(phone, ventas.textoPagoEfectivo(settings, monto, producto === 'guias' ? 'la guía completa' : 'todo tu material'));
      return store.saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', precioOfrecido: monto, precioProducto: lead.producto || null });
    }

    // 25-dic: pide la muestra y las cuentas a la vez: salen las dos (antes solo le llegaban las cuentas)
    if (producto === 'guias' && pitchYaEnviado && !lead.muestraEnviada && !store.comprobantePendiente(phone) && ventas.pideMuestraYCuentas(text, (this.ultimoDelBot(phone) || {}).text || '')) {
      await this.enviarMuestraGuia(phone, { sinTexto: true });
      return await this.sendPaymentDetails(phone, settings, ventas.precioDe(store.getLead(phone)));
    }

    // D. Desconfianza: se le muestra el material gratis en vez de pedirle que confíe
    if (ventas.esDesconfianza(text) && !store.comprobantePendiente(phone)) return await this.responderDesconfianza(phone, producto);

    // E0. Moldes con planes: el anuncio o el primer mensaje menciona $20.000 → se presenta primero el Taller Master
    const conPlanes = ventas.conPlanes(producto);
    const pl = ventas.planesDe(producto);
    if (producto === 'moldes' && conPlanes && !pitchYaEnviado && !lead.plan && planes.activo('master')) {
      const ref = (message && message.referral) || lead.referral || {};
      if (planes.enfoqueMaster(`${text} ${ref.headline || ''} ${ref.body || ''}`, ref.source_id)) store.saveLead(phone, { plan: 'master', enfoqueMaster: true });
    }
    // E1. Elige un plan por su nombre o su valor ("el de 15", "quiero el master") o con 1/2/3 después de verlos
    // Sanidad / Bioseguridad / Turismo / Droguería / Odontología: el primer mensaje que ya nombra un plan lo deja elegido
    if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto) && !pitchYaEnviado && text.length <= 160 && !/[?¿]/.test(text) && !ventas.preguntaPorPlanes(text) && !ventas.llaveDePago(text)) {
      const ya = pl.elegido(text);
      if (ya) {
        store.saveLead(phone, { plan: ya });
        // "Ya probé la planilla gratis y quiero el Plan Llave en Mano" (botón de la vista previa): directo a las cuentas
        if (/\b(quiero|comprar|compro|pagar)\b/.test(ventas.normalizar(text))) return await this.elegirPlan(phone, ya, producto);
      }
    }
    if (conPlanes && pitchYaEnviado) {
      const lista = pl.disponibles();
      const num = (ventas.normalizar(text).match(/^(?:el |plan |opcion )?([1-3])$/) || [])[1];
      const verPlanes = lead.step === 'PLANES_ENVIADOS' || lead.descuentoPlanes || (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto) && lead.step !== 'MUESTRA_OFRECIDA');
      const plan = (text.length <= 160 && !/[?¿]/.test(text) && !ventas.preguntaPorPlanes(text) && !ventas.llaveDePago(text) && pl.elegido(text)) || (num && verPlanes && lista[Number(num) - 1]) || null;
      if (plan && pl.activo(plan)) return await this.elegirPlan(phone, plan, producto);
      if (producto === 'moldes' && num === '3' && lead.step === 'BOTONES_ENVIADOS') return await this.mostrarPlanes(phone);
    }
    // Sanidad / Bioseguridad / Turismo / Droguería / Odontología / Fotomultas / Arriendos: "PRUEBA", "probar", "demo", "quiero la prueba gratis..." → vista previa gratis al instante
    if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto) && pitchYaEnviado && (/^(la |una |quiero (la |una )?|ver (la )?)?(prueba|probar|demo|vista previa)( gratis)?$/.test(ventas.normalizar(text)) || /\b(prueba gratis|vista previa|probar gratis|quiero la prueba|muestra gratis|diagnostico gratis)\b/.test(ventas.normalizar(text)))) {
      return await this.enviarMuestra(phone, producto);
    }
    // Si ya vio el pitch/seguimiento y vuelve a escribir "quiero mi plan / manual / kit" sin hacer pregunta → enviar datos de pago directo
    // 14-dic: si aún está en el gancho del kit (repite el saludo del anuncio), primero va la muestra, no las cuentas
    if (kits.esKit(producto) && pitchYaEnviado && lead.step === 'GANCHO_ENVIADO' && !lead.muestraEnviada && !/[?¿]/.test(text) && /\bquiero (mi |el |la )?(plan|manual|kit|paquete|pack)\b/.test(ventas.normalizar(text))) {
      return await this.enviarMuestra(phone, producto);
    }
    if (pitchYaEnviado && !/[?¿]/.test(text) && /\bquiero (mi |el |la )?(plan|manual|kit|paquete|pack)\b/.test(ventas.normalizar(text)) && !/\b(info|informacion|saber|pregun|duda)\b/.test(ventas.normalizar(text))) {
      return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));
    }
    // 21-dic: "¿cómo se llenan?" / "un ejemplo ya lleno" → PDF de ejemplo (antes salían las cuentas o la misma planilla en blanco)
    if (producto === 'sanidad' && pitchYaEnviado && lead.step !== 'ESPERA_DATOS_MUESTRA' && ventas.pideEjemploLleno(text) && !ventas.esPedidoPago(text)) {
      const e = await this.enviarEjemploLleno(phone);
      if (e) return e;
    }
    // Odontología: preguntas directas sobre Excel / Word / PDF / formato
    if (producto === 'odontologia' && pitchYaEnviado && /\b(excel|execel|exel|xlsx|word|docx|formato|archivos?)\b/.test(ventas.normalizar(text))) {
      return await this.decir(phone, `El *Manual de Bioseguridad, Esterilización y PGIRASA Res. 3100* viene en *Word (.docx) editable* y en *PDF*, y los *6 carteles clínicos + 6 planillas ODO-01 a ODO-06* vienen en *PDF listos para imprimir* con el nombre, NIT y código REPS de tu consultorio odontológico (y en el *Plan Llave en Mano* ya te entregamos 4 meses diligenciados de Autoclave, Esporas, Unidad Dental y RH1).\n\n¿Te envío el enlace para probar gratis tu planilla ODO-01 de Control de Autoclave, o prefieres elegir *1* (Personalizado) o *2* (Llave en Mano)? 🦷`);
    }
    // Droguería: preguntas directas sobre Excel / Word / PDF / formato
    if (producto === 'drogueria' && pitchYaEnviado && /\b(excel|execel|exel|xlsx|word|docx|formato|archivos?)\b/.test(ventas.normalizar(text))) {
      return await this.decir(phone, `El *Manual de Procesos Res. 1403* viene en *Word (.docx) editable* y en *PDF*, y los *6 carteles + 6 planillas FAR-01 a FAR-06* vienen en *PDF listos para imprimir* con el nombre, NIT y Director Técnico de tu droguería (y en el *Plan Llave en Mano* ya te entregamos 4 meses diligenciados AM y PM).\n\n¿Te envío el enlace para probar gratis tu planilla FAR-01 de Temperatura y Humedad, o prefieres elegir *1* (Personalizado) o *2* (Llave en Mano)? 💊`);
    }
    // Turismo: preguntas directas sobre Excel / Word / PDF / formato
    if (producto === 'turismo' && pitchYaEnviado && /\b(excel|execel|exel|xlsx|word|docx|formato|archivos?)\b/.test(ventas.normalizar(text))) {
      return await this.decir(phone, `El *Manual de Sostenibilidad NTS-TS 002* viene en *Word (.docx) editable* y en *PDF*, y los *6 carteles para enmarcar + 6 planillas TUR-01 a TUR-06* vienen en *PDF listos para imprimir* con el nombre, NIT y RNT de tu alojamiento (y en el *Plan Llave en Mano* ya te entregamos 4 meses diligenciados).\n\n¿Te envío el enlace para probar gratis tu planilla TUR-01, o prefieres elegir *1* (Personalizado) o *2* (Llave en Mano)? 🏡`);
    }
    // Bioseguridad: preguntas directas sobre Excel / Word / PDF / formato
    if (producto === 'bioseguridad' && pitchYaEnviado && /\b(excel|execel|exel|xlsx|word|docx|formato|archivos?)\b/.test(ventas.normalizar(text))) {
      return await this.decir(phone, `El *Manual de Bioseguridad y PGIRH* viene en *Word (.docx) editable* y en *PDF*, y los *6 carteles + 6 planillas BIO-01 a BIO-06* vienen en *PDF listos para imprimir* con el nombre, NIT y datos de tu salón o barbería (y en el *Plan Llave en Mano* ya te entregamos 4 meses diligenciados para que solo imprimas y firmes).\n\n¿Te envío el enlace para probar gratis tu planilla de esterilización, o prefieres elegir *1* (Personalizado) o *2* (Llave en Mano)? 💈`);
    }
    // Sanidad: preguntas directas sobre Excel / Word / PDF / formato (evita caer en fallback si la IA falla)
    if (producto === 'sanidad' && pitchYaEnviado && /\b(excel|execel|exel|xlsx|word|docx|formato|archivos?)\b/.test(ventas.normalizar(text))) {
      return await this.decir(phone, `El *Plan de Saneamiento* viene en *Word (.docx) editable* y en *PDF*, y las *10 planillas + 6 carteles* vienen en *PDF listos para imprimir* con el nombre, NIT y datos de tu negocio (no en Excel, porque ya van armadas para imprimir directo; y en el *Plan Llave en Mano* ya te las entregamos llenas por 4 meses para que solo imprimas y firmes).\n\n¿Te envío el enlace para probar gratis una planilla con los datos de tu local, o prefieres elegir *1* (Personalizado) o *2* (Llave en Mano)? 📋`);
    }

    // E. Pide cómo pagar ("saque número le envío", "a ese número", "dónde pago", "quiero el pack")
    if (ventas.esPedidoPago(text)) return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));

    // E2. Responde a "¿te paso los datos?" con cualquier intención de seguir ("quiero el diseño", "o cómo", "dale"):
    //     se mandan las cuentas de una vez, sin volver a preguntar
    const ultBot = this.ultimoDelBot(phone);
    // 20-dic: "sí" a "¿quieres que te cuente qué trae?" pide esa información: la responde la IA (antes salían las cuentas)
    const preg = pitchYaEnviado && ventas.esAfirmacion(text) && !store.comprobantePendiente(phone) ? ventas.preguntaDeContenido((ultBot && ultBot.text) || '') : '';
    if (preg) return await this._responderConGemini(phone, text, settings, producto, { pregunta: preg });
    // 24-dic: "Vale" u "Ok" después de que el bot se despidió ("aquí lo espero", "no pague todavía"): no es un sí, no salen las cuentas
    if (pitchYaEnviado && !store.comprobantePendiente(phone) && ventas.esOkDeCierre(text, (ultBot && ultBot.text) || '')) {
      store.marcarAtendido(phone, true);
      return;
    }
    // 26-dic: "Si por fa" a "¿Quieres ver antes unas páginas?" es para la muestra (antes la IA mandaba las cuentas)
    // 29-dic: también si ya tenía las cuentas: manda lo último que se le ofreció
    if (pitchYaEnviado && !lead.muestraEnviada && !store.comprobantePendiente(phone)
      && ultBot && ventas.ofrecioMuestraGratis(ultBot.text) && ventas.aceptaMuestra(text)) return await this.enviarMuestra(phone, producto);
    const ofrecioDatos = lead.step === 'DATOS_OFRECIDOS' || (ultBot && ventas.ofreceDatosPago(ultBot.text || ''));
    if (pitchYaEnviado && ofrecioDatos && ventas.aceptaDatosPago(text)) return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));

    // F. Pide el descuento que se le ofreció en el seguimiento (ahora el descuento entra en el paso 2)
    const ofrecioDescuento = (lead.precioOfrecido && lead.precioOfrecido < ventas.precioNormal(producto, lead.plan)) || (lead.seguimientosEnviados || 0) >= 2;
    if (ofrecioDescuento && ventas.esPedidoDescuento(text)) {
      if (conPlanes && !lead.plan) store.saveLead(phone, { descuentoPlanes: true });
      if (!lead.precioOfrecido || ventas.precioDe(lead) >= ventas.precioNormal(producto, lead.plan)) store.setLeadPrecio(phone, ventas.precioDescuento(producto, lead.plan));
      return await this.sendPaymentDetails(phone, settings, ventas.precioDe(store.getLead(phone)));
    }

    // G. Avisa que ya pagó
    if (ventas.esAvisoPago(text)) {
      return await this.decir(phone, `¡Gracias! 🙌 Envíame por aquí la *captura del comprobante* y te llega tu enlace personal con ${ventas.infoPack(producto).queIncluye}.`);
    }

    // H. Primer mensaje: presentación del producto con imagen real
    //    Kits: mensaje corto con el regalo primero; los precios solo si los pide sin pedir la muestra
    if (!pitchYaEnviado) {
      const n0 = ventas.normalizar(text);
      const pidePrecio = /\b(precio|precios|cuanto|valor|costo|vale|planes)\b/.test(n0) && !/\b(gratis|muestra|prueba|diagnostico)\b/.test(n0);
      if (kits.esKit(producto) && !pidePrecio) {
        // "Quiero mi diagnóstico gratis y precios": el regalo primero, pero ya con el precio desde
        const pideAmbos = /\b(precio|precios|cuanto|valor|costo|vale|planes)\b/.test(n0);
        return await this.enviarGanchoKit(phone, producto, pideAmbos);
      }
      const pitch = await this.sendMainPitch(phone, settings, null, producto);
      // 23-dic: "Quiero más información, ¿tiene esquemático incluido?": la presentación no lo contesta, lo responde la IA
      const primera = producto === 'guias' && (store.getLead(phone) || {}).guia ? ventas.preguntaPrimerMensaje(text) : '';
      if (primera) return await this._responderConGemini(phone, primera, settings, producto);
      return pitch;
    }

    // I. Pide fotos, catálogo, ejemplo o la muestra
    // Guías: la muestra va una vez (y un reenvío si dice que no le llegó, punto C3); después, "un ejemplo de sociales" lo responde la IA
    if (ventas.esPedidoMuestra(text) && !(producto === 'guias' && lead.muestraEnviada)) return await this.enviarMuestra(phone, producto);
    // 15-dic, kits: "Generame una planilla gratis para ver" también es pedir la muestra (antes lo atendía la IA y prometía sin generarla)
    {
      const nm = ventas.normalizar(text);
      if (kits.esKit(producto) && !lead.muestraEnviada && lead.step !== 'ESPERA_DATOS_MUESTRA' && !/\b(precio|precios|cuanto|valor|costo|vale)\b/.test(nm)
        && (/\b(generame|generamela|generarme|armame|armamela|armarme|hazme|hagame|enviame|mandame|regalame|quiero|quisiera|me (das|da|regalas|regala))\b.{0,30}\b(planilla|muestra|documento|formato|ejemplo|lista|prueba)\b/.test(nm)
          || /\b(planilla|documento|formato|lista|prueba) (gratis|de prueba|de muestra)\b/.test(nm))) return await this.enviarMuestra(phone, producto);
    }

    // I2. Respuesta a los botones escrita a mano (si el celular no mostró los botones)
    const nt = ventas.normalizar(text);
    if (lead.step === 'BOTONES_ENVIADOS' && /^(1|uno|comprar|comprar ahora|comprar \d+|quiero comprar)$/.test(nt)) return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));
    if (lead.step === 'BOTONES_ENVIADOS' && /^(2|dos)$/.test(nt)) return await this.enviarMuestra(phone, producto);
    const graciasConCuentas = lead.status === 'ESPERA_PAGO' && /\bgracias\b/.test(nt) && ventas.esDespedida(text) && !ventas.esRechazo(text);
    if (graciasConCuentas || /^(buen(os|as) (dias|tardes|noches)|hola|bien gracias|muchas gracias|gracias)( por la info(rmacion)?)?$/.test(nt)) {
      // 26-dic: ya tiene las cuentas: antes le ofrecía otra vez los datos de pago o los planes (22 veces en un mes)
      if (lead.status === 'ESPERA_PAGO' && !lead.noLeSirve) {
        const saluda = /^(buen(os|as) (dias|tardes|noches)|hola)/.test(nt);
        const exterior = internacional.esInternacional(phone, producto, lead);
        const texto = saluda ? (exterior ? '¡Hola! 🙌 Tu link de pago está más arriba en este chat 👆 Cuéntame, ¿te quedó alguna duda?' : '¡Hola! 🙌 Las cuentas están más arriba en este chat 👆 Cuéntame, ¿te quedó alguna duda o pudiste hacer la transferencia?')
          : (exterior ? '¡Con mucho gusto! 🙌 Apenas se confirme tu pago te llega todo por aquí. Si tienes alguna duda, me escribes.' : '¡Con mucho gusto! 🙌 Quedo pendiente de tu comprobante: apenas me lo mandes te llega todo por aquí. Si tienes alguna duda, me escribes.');
        const ultimo = this.ultimoDelBot(phone);
        if (ultimo && ultimo.text === texto) return;
        return await this.decir(phone, texto);
      }
      const cta = ['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)
        ? `¿Quieres generar gratis tu muestra en el enlace o elegir el plan *1* (Personalizado) o *2* (Blindaje/Llave)? ${producto === 'fotomultas' ? '🚗' : producto === 'arriendos' ? '🏠' : producto === 'asambleas' ? '🏢' : producto === 'bomberos' ? '🧯' : producto === 'odontologia' ? '🦷' : producto === 'drogueria' ? '💊' : producto === 'turismo' ? '🏡' : producto === 'bioseguridad' ? '💈' : '📋'}`
        : `Si quieres ver una muestra gratis escribe *MUESTRA*, o dime si te paso los datos de pago 😊`;
      return await this.decir(phone, `¡Hola! Con mucho gusto 🙌 ${cta}`);
    }

    // J. Respuesta afirmativa corta: depende de lo último que se le preguntó
    if (ventas.esAfirmacion(text)) {
      const step = lead.step || '';
      if (step === 'MUESTRA_OFRECIDA' && !lead.muestraEnviada) return await this.enviarMuestra(phone, producto);
      // 16-dic: si lo último que le ofrecimos fue la muestra gratis (seguimiento "¿Te envío gratis unas páginas…?"), el "sí" es para la muestra, no para pagar
      if (!lead.muestraEnviada && step !== 'DATOS_PAGO_ENVIADOS') {
        const ultM = this.ultimoDelBot(phone);
        const tx = (ultM && ultM.text) || '';
        // 21-dic: también "¿Quieres ver primero una muestra gratis?" de la presentación de la guía
        if (ventas.ofrecioMuestraGratis(tx)) return await this.enviarMuestra(phone, producto);
      }
      if (step === 'DATOS_PAGO_ENVIADOS') {
        const ult = this.ultimoDelBot(phone);
        // Responde "sí" al mensaje de disculpa de la caída, que prometía la información (y la muestra en los kits)
        if (ult && /falla t[eé]cnica/.test(ult.text || '')) {
          if (kits.esKit(producto) && !lead.muestraEnviada) return await this.enviarMuestra(phone, producto);
          return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));
        }
        const yaRecordado = ult && /captura del comprobante/.test(ult.text || '') && !/Nequi/.test(ult.text || '');
        if (yaRecordado) return; // no repetir lo mismo
        // 19-dic: ya mandó el comprobante y está en revisión: no se le vuelve a pedir
        if (store.comprobantePendiente(phone)) {
          if (ult && /Ya tengo tu comprobante/.test(ult.text || '')) return;
          return await this.decir(phone, `Ya tengo tu comprobante 🙌 Lo estamos revisando y apenas quede confirmado te llega tu enlace por aquí. No tienes que enviar nada más.`);
        }
        return await this.decir(phone, `¡Perfecto! 🙌 Quedo pendiente de la *captura del comprobante* para enviarte tu enlace.`);
      }
      return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));
    }

    // K. Cualquier otra pregunta: IA con el contenido real del pack
    return await this._responderConGemini(phone, text, settings, producto);
  }

  // Soporte para compradores: reenvía su enlace y explica cómo abrir los archivos
  async atenderComprador(phone, text, opciones = {}) {
    const ventasCliente = store.pedidosDeTelefono(phone).filter((p) => p.status === 'VERIFICADO' || p.status === 'ENTREGADO');
    const manual = accesos.completoDe(phone);
    // Productos que tiene (el upsell de Emprende Dulce se entrega como 'helados')
    const comprados = new Set(ventasCliente.map((p) => (p.producto === 'upsell_helados' ? 'helados' : p.producto || 'helados')));
    for (const a of ['moldes', 'helados', 'muebles', 'sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos']) if (accesos.completoDe(phone, a)) comprados.add(a);
    let producto = (ventasCliente[ventasCliente.length - 1] || {}).producto || (manual && manual.producto) || (store.getLead(phone) || {}).producto || 'helados';
    if (producto === 'upsell_helados') producto = 'helados';
    // Quien tiene varios packs recibe soporte del que menciona; si no menciona ninguno, del principal (muebles o moldes)
    if (comprados.size > 1) {
      if (/receta|helado|postre|dulce/i.test(text) && comprados.has('helados')) producto = 'helados';
      else if (/mueble|melamina|plano|cl[oó]set|cocina|escritorio/i.test(text) && comprados.has('muebles')) producto = 'muebles';
      else if (/molde|patr[oó]n|costura|ropa/i.test(text) && comprados.has('moldes')) producto = 'moldes';
      else if (/fotomulta|comparendo|simit|c-?038|769/i.test(text) && comprados.has('fotomultas')) producto = 'fotomultas';
      else if (/arriendo|arrendamiento|inquilino|820|pagar[eé]/i.test(text) && comprados.has('arriendos')) producto = 'arriendos';
      else if (/asamblea|propiedad horizontal|copropiedad|675|convocatoria|qu[oó]rum|acta/i.test(text) && comprados.has('asambleas')) producto = 'asambleas';
      else if (/bomber|emergencia|extintor|brigada|evacuaci|botiqu|simulacro|se[nñ]al/i.test(text) && comprados.has('bomberos')) producto = 'bomberos';
      else if (/odontol|dental|dentist|ortodon|autoclave|3100|reps/i.test(text) && comprados.has('odontologia')) producto = 'odontologia';
      else if (/droguer|farmac|1403|regente|termohigr/i.test(text) && comprados.has('drogueria')) producto = 'drogueria';
      else if (/rnt|airbnb|glamping|hotel|hostal|sostenibilidad|escnna|002/i.test(text) && comprados.has('turismo')) producto = 'turismo';
      else if (/bioseguridad|peluquer|barber|u[nñ]as|pgirh|2827/i.test(text) && comprados.has('bioseguridad')) producto = 'bioseguridad';
      else if (/saneamiento|sanidad|planilla|restaurante|negocio/i.test(text) && comprados.has('sanidad')) producto = 'sanidad';
      else if (!comprados.has(producto) || producto === 'helados') producto = comprados.has('muebles') ? 'muebles' : comprados.has('moldes') ? 'moldes' : producto;
    }
    if (producto === 'sanidad' && !opciones.producto && ventas.pideEjemploLleno(text)) {
      store.marcarAtendido(phone, false);
      const e = await this.enviarEjemploLleno(phone, { comprador: true });
      if (e) return e;
    }
    if (opciones.producto) producto = opciones.producto; // 20-dic: pidió ese por su nombre (atenderCambio)
    // 16-dic: en guías se reenvía una guía que sí compró (el chat puede estar en otra, p. ej. la 2.ª guía ofrecida sin pagar)
    let extraGuia = {};
    if (producto === 'guias') {
      const lg = (store.getLead(phone) || {}).guia;
      if (!accesos.completoDe(phone, 'guias', lg)) {
        const mias = accesos.deTelefono(phone).filter((a) => a.producto === 'guias' && a.tipo === 'completo' && a.activo).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
        if (mias[0]) extraGuia = { guia: mias[0].guia };
      }
    }
    const acceso = accesos.crear(phone, producto, 'completo', extraGuia);
    let enlace = `${ventas.host()}/acceso/${acceso.token}`;
    const NOMBRE_PACK = { helados: '🍰 Tu pack Emprende Dulce (recetas)', moldes: '🧵 Tu Mega Pack de Moldes', muebles: '🪚 Tu Mega Pack de Muebles en Melamina', sanidad: '📋 Tu Plan de Saneamiento', bioseguridad: '💈 Tu Manual de Bioseguridad y PGIRH', turismo: '🏡 Tu Kit RNT + Sostenibilidad NTS-TS 002', drogueria: '💊 Tu Manual Res. 1403 · Droguería', odontologia: '🦷 Tu Manual Res. 3100 · Odontología', fotomultas: '🚗 Tu Kit Fotomultas y Comparendos', arriendos: '🏠 Tu Kit Arrendador Ley 820', asambleas: '🏢 Tu Kit Asamblea PH · Ley 675', bomberos: '🧯 Tu Kit Visita de Bomberos' };
    for (const otro of ['bomberos', 'asambleas', 'fotomultas', 'arriendos', 'odontologia', 'drogueria', 'turismo', 'bioseguridad', 'sanidad', 'moldes', 'muebles', 'helados']) {
      if (otro === producto || !comprados.has(otro)) continue;
      const a2 = accesos.crear(phone, otro, 'completo');
      enlace += `\n\n${NOMBRE_PACK[otro]}:\n${ventas.host()}/acceso/${a2.token}`;
    }
    store.marcarAtendido(phone, false); // que el operador lo vea en el panel
    const drive = store.driveDe(producto);
    const ult = this.ultimoDelBot(phone);
    // Ya recibió la guía y sigue sin poder abrir: Google Drive primero
    if (drive && ventas.esNoAbre(text) && ult && /Ya tienes tu compra activa/.test(ult.text || '')) {
      return await this.decir(phone,
        `Probemos por Google Drive 🙌 Aquí está todo tu pack:\n${drive}\n\n` +
        `📱 Ábrelo con la app de *Google Drive* o en Chrome. Busca la colección y toca el archivo para verlo o descargarlo.\n\n` +
        `Si tampoco te abre, mándame un pantallazo de lo que te sale y un asesor te ayuda ya mismo.`);
    }
    const respaldoDrive = drive ? `\n\n📁 *Si el enlace no te abre*, aquí está todo en Google Drive (ábrelo con la app de Google Drive o en Chrome):\n${drive}` : '';
    if (ventas.esSoporteDescarga(text) || ventas.esAvisoPago(text) || /\b(moldes|recetas|libros|pack|planos|planillas|plan)\b/i.test(text)) {
      if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
        return await this.decir(phone, `Ya tienes tu compra activa ✅ Este es tu enlace personal:\n${enlace}\n\n` +
          (acceso.negocio
            ? `📱 Ábrelo en Chrome o Safari. Ahí están tus documentos con los datos de *${acceso.negocio.nombre}*: cada uno abre en PDF y el manual también viene en Word. Con «Descargar todo» bajas todo en un ZIP.`
            : `📋 Todavía me faltan los datos de tu establecimiento para generar los documentos. Llénalos en el formulario del enlace${producto === 'sanidad' ? ' o escribe *DATOS* y te los pregunto por aquí' : ''}.`) +
          `\n\nSi algo no te abre, cuéntame qué te sale y te ayudo 🙌`);
      }
      if (producto === 'muebles') {
        return await this.decir(phone, `Ya tienes tu compra activa ✅ Este es tu enlace personal:\n${enlace}\n\n` +
          `📱 *En el celular:* toca el enlace y ábrelo en Chrome o Safari. Toca «Abrir el catálogo interactivo de planos»: ahí buscas cada mueble y ves su despiece, herrajes y cortes sin descargar nada.\n` +
          `📄 Los PDF de cada categoría y las guías se descargan desde la misma página y abren directo en el celular.` + respaldoDrive + `\n\nSi algo no te abre, cuéntame qué te sale y te ayudo 🙌`);
      }
      const ayuda = producto === 'moldes'
        ? `Ya tienes tu compra activa ✅ Este es tu enlace personal:\n${enlace}\n\n` +
          `📱 *Para abrir en el celular:* toca el enlace, ábrelo en Chrome o Safari y busca el patrón que quieres. Cada patrón tiene sus PDF sueltos (ficha técnica y cada talla) que abren directo en el celular.\n` +
          `📦 Los ZIP de cada colección traen todo junto: en Android ábrelos con la app *Files de Google*; en iPhone, con la app *Archivos*.\n` +
          `🖨️ Para imprimir: tamaño real o escala 100 %, sin "ajustar a la página".` + respaldoDrive + `\n\nSi algo no te abre, cuéntame qué te sale y te ayudo 🙌`
        : `Ya tienes tu compra activa ✅ Este es tu enlace personal:\n${enlace}\n\n` +
          `📱 Toca el enlace, ábrelo en Chrome o Safari y descarga cada libro en PDF; abren directo en el celular.` + respaldoDrive + `\n\nSi algo no te abre, cuéntame qué te sale y te ayudo 🙌`;
      return await this.decir(phone, ayuda);
    }
    return await this._responderConGemini(phone, text, this.getSettings(), producto, { comprador: true, enlace });
  }

  // 21-dic: audio del dueño justo después de la muestra, a todos (una vez por cliente).
  // A quien desconfía se le manda el de desconfianza en su lugar.
  async audioMuestra(phone) {
    if (this._sinAudioMuestra && this._sinAudioMuestra.has(phone)) return false;
    return await audiosDueno.enviar(waService, phone, 'muestra_envio');
  }

  // 21-dic: tarjetas de entrega real (imagen). Si no hay o fallan, la lista en texto.
  async enviarTarjetasEntrega(phone, n = 2) {
    let urls = [];
    try { urls = require('./tarjetas').urls(store, ventas.host(), n); } catch (e) { console.error('[TARJETAS]', e.message); }
    let salieron = 0;
    for (const u of urls) { if (await this.enviarImagen(phone, u)) salieron++; }
    return salieron;
  }

  async responderDesconfianza(phone, producto) {
    const lead = store.getLead(phone) || {};
    const gFuera = producto === 'guias' && internacional.esInternacional(phone, 'guias', lead) ? internacional.guiaDe(phone, lead) : null;
    const confianzaFuera = (extra) => internacional.textoConfianzaGuia(phone, gFuera, { lineaCompras: ventas.lineaCompras(store.contarCompras()), ...extra });
    if (!lead.muestraEnviada) {
      const conTarjetas = process.env.TARJETAS_ACTIVAS !== '0';
      await this.decir(phone, gFuera ? confianzaFuera() : ventas.textoConfianza(producto, store.contarCompras()));
      const salieron = conTarjetas ? await this.enviarTarjetasEntrega(phone, 2) : 0;
      if (!salieron) { const t = entregas.texto(3); if (t) await this.decir(phone, t); }
      this._sinAudioMuestra = this._sinAudioMuestra || new Set();
      this._sinAudioMuestra.add(phone);
      let r;
      try { r = await this.enviarMuestra(phone, producto, { sinIntro: true }); } finally { this._sinAudioMuestra.delete(phone); }
      await audiosDueno.enviar(waService, phone, 'desconfianza');
      return r;
    }
    // 21-dic: ya vio la muestra → cómo funciona el pago, compras reales, tarjeta/PSE y las últimas entregas reales
    const intl = internacional.esInternacional(phone, producto, lead);
    const salieron = process.env.TARJETAS_ACTIVAS !== '0' ? await this.enviarTarjetasEntrega(phone, 2) : 0;
    const txEntregas = salieron ? `📦 Arriba te dejé ${salieron === 1 ? 'una entrega real' : `${salieron} entregas reales`} de estos días, tomada${salieron === 1 ? '' : 's'} de nuestro chat (sin datos de los clientes) 👆` : entregas.texto();
    const r = await this.decir(phone, gFuera ? confianzaFuera({ vioMuestra: true, entregas: txEntregas }) : ventas.textoConfianzaPago({
      titular: this.getSettings().nequiTitular || 'Manuel Tavera',
      compras: store.contarCompras(),
      link: intl ? '' : ventas.linkPago(producto, lead.plan),
      monto: ventas.precioDe(lead),
      entregas: txEntregas
    }));
    await audiosDueno.enviar(waService, phone, 'desconfianza');
    return r;
  }

  // Envía la muestra gratis en PDF (abre directo en el celular) y después pregunta por la compra
  async enviarMuestra(phone, producto, opciones = {}) {
    if (producto === 'guias') return await this.enviarMuestraGuia(phone);
    const lead = store.getLead(phone) || {};
    const precio = ventas.precioDe(lead);
    if (kits.esKit(producto) && !opciones.web) {
      // Muestra dentro del chat: ya tiene sus datos → se le reenvía el PDF; si no, se le piden
      if (lead.muestraDatos && (lead.muestraEnviada || opciones.reenvio)) return await this.enviarMuestraChat(phone, producto, lead.muestraDatos, { reenvio: true });
      store.saveLead(phone, { step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false, muestraPidioNit: false, muestraSinNit: false, muestraOfrecidaAt: Date.now(), status: lead.status === 'ESPERA_PAGO' ? lead.status : 'INTERESADO',
        rescate: { tipo: 'pide_datos', at: Date.now(), enviado: false } });
      if (!opciones.sinIntro) {
        const imgP = ventas.imagenes(producto).planilla;
        if (imgP && !lead.muestraImagenVista) {
          await this.enviarImagen(phone, imgP, ['fotomultas', 'arriendos', 'asambleas'].includes(producto) ? 'Así quedan los documentos con tus datos' : 'Así quedan los documentos con los datos de tu negocio');
          store.saveLead(phone, { muestraImagenVista: true });
        }
      }
      return await this.decir(phone, kits.textoPedirDatos(producto, false, store.getLead(phone)));
    }
    if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
      // Vista previa interactiva: el cliente escribe sus datos y genera gratis su muestra real
      const url = ventas.enlaceVistaPrevia(producto);
      const nomPlanilla = producto === 'fotomultas' ? 'Diagnóstico Preliminar de Fotomulta y Prescripción (PDF)' : producto === 'arriendos' ? 'Acta de Entrega e Inventario Detallado (Ley 820)' : producto === 'asambleas' ? 'Convocatoria a Asamblea General Ordinaria (Ley 675)' : producto === 'bomberos' ? 'Lista de Chequeo para la Visita de Bomberos' : producto === 'odontologia' ? 'Planilla ODO-01 de Control de Ciclos de Autoclave (Res. 3100)' : producto === 'drogueria' ? 'Planilla FAR-01 de Temperatura Ambiente y Humedad (Res. 1403)' : producto === 'turismo' ? 'Planilla TUR-01 de Control de Agua y Energía (NTS-TS 002)' : producto === 'bioseguridad' ? 'Planilla BIO-01 de Esterilización de Herramientas' : 'Planilla de Recepción de Materias Primas';
      if (lead.muestraEnviada || opciones.reenvio) {
        store.saveLead(phone, { muestraEnviada: true, step: 'MUESTRA_ENVIADA' });
        return await this.decir(phone, `Aquí tienes otra vez la vista previa gratis 🙌\n${url}\n\nÁbrela en Chrome o Safari, escribe el nombre y el NIT de tu negocio y descarga tu planilla. Si te gusta, responde *1* (${ventas.cop(ventas.precioDe({ ...lead, plan: 'personalizado' }))}) o *2* (${ventas.cop(ventas.precioDe({ ...lead, plan: 'llave' }))}).`);
      }
      if (!opciones.sinIntro) {
        await this.decir(phone, `¡Claro! 🎁 Pruébalo gratis antes de pagar 👇`);
        const imgP = ventas.imagenes(producto).planilla;
        if (imgP) await this.enviarImagen(phone, imgP, 'Así quedan las planillas con los datos de tu negocio');
      }
      await this.decir(phone, `👉 ${url}\n\nEscribe el nombre y el NIT de tu negocio y se genera al instante tu *${nomPlanilla}*, lista para imprimir. Ahí mismo ves la lista de todo lo que trae el paquete.`);
      store.saveLead(phone, { muestraEnviada: true, step: 'MUESTRA_ENVIADA', status: lead.status === 'ESPERA_PAGO' ? lead.status : 'INTERESADO', rescate: { tipo: 'muestra', at: Date.now(), enviado: false } });
      const rV = await this.decir(phone, ventas.textoDespuesMuestra(producto, precio));
      await this.audioMuestra(phone);
      return rV;
    }
    if (lead.muestraEnviada) {
      const img = ventas.imagenes(producto);
      await this.enviarImagen(phone, img.catalogo);
      if (img.mapa || img.plano) await this.enviarImagen(phone, img.mapa || img.plano);
      if (lead.intl) return await this.decir(phone, internacional.textoDespuesMuestra(phone));
      return await this.decir(phone, `Así viene el pack por dentro 👆 La muestra gratis te la envié arriba en PDF.\n\nEl pack completo con ${ventas.infoPack(producto).queIncluye} vale *${ventas.cop(precio)}*. ¿Te paso los datos de pago?`);
    }
    if (opciones.reenvio) {
      await this.decir(phone, `Te la reenvío 🙌 Es ${ventas.descripcionMuestra(producto)}. Tócalo para abrirlo.`);
    } else if (!opciones.sinIntro) {
      await this.decir(phone, producto === 'moldes'
        ? `¡Claro! 🎁 Te envío gratis el patrón completo de la *Falda Media Campana*: la ficha técnica y el molde de la talla M a escala real.`
        : producto === 'muebles'
          ? `¡Claro! 🎁 Te envío gratis el plano completo de la *${ventas.infoPack('muebles').muestra.nombre || 'Mesa de noche de 2 cajones'}*: vista con medidas, despiece en mm, herrajes, láminas, plano de cortes y armado.`
          : `¡Claro! 🎁 Te envío gratis 5 recetas de muestra.`);
    }
    if (producto === 'moldes' && !opciones.reenvio) await this.enviarImagen(phone, ventas.imagenes(producto).mapa, 'Así se arma el molde: se imprime en hojas Carta o A4 y se unen por las marcas');
    if (producto === 'muebles' && !opciones.reenvio) await this.enviarImagen(phone, ventas.imagenes(producto).plano, 'Así viene cada plano: despiece pieza por pieza en milímetros');
    let enviados = 0;
    for (const doc of ventas.documentosMuestra(producto)) if (await this.enviarDocumento(phone, doc)) enviados++;
    store.saveLead(phone, { muestraEnviada: enviados > 0, step: 'MUESTRA_ENVIADA', status: lead.status === 'ESPERA_PAGO' ? lead.status : 'INTERESADO',
      ...(enviados > 0 ? { rescate: { tipo: 'muestra', at: Date.now(), enviado: false } } : {}) });
    if (!enviados) {
      return await this.decir(phone, `No pude adjuntarte el archivo 🙈 Escribe *HONESTIDAD* y te mando un enlace para descargar la muestra gratis.`);
    }
    if (lead.intl) return await this.decir(phone, internacional.textoDespuesMuestra(phone));
    return await this.decir(phone, ventas.textoDespuesMuestra(producto, precio));
  }

  async enviarHonestidad(phone, settings, producto) {
    const leadPrevio = store.getLead(phone) || {};
    const precioPrevio = ventas.precioDe(leadPrevio);
    const precio = precioPrevio < ventas.precioNormal(producto, leadPrevio.plan) ? precioPrevio : ventas.precioDescuento(producto, leadPrevio.plan);
    store.setLeadPrecio(phone, precio);
    const prueba = accesos.crear(phone, producto, 'prueba');
    const portalUrl = `${ventas.host()}/prueba/${prueba.token}`;
    const minutos = accesos.MINUTOS_PRUEBA;
    const duracion = minutos >= 60 ? `${Math.round(minutos / 60)} horas` : `${minutos} minutos`;
    const detalle = producto === 'moldes'
      ? `_(Tienes ${duracion} para ver el pack por dentro y descargar gratis un patrón completo en todas sus tallas, la tabla de medidas y la calculadora. El resto se desbloquea con el pago)_`
      : producto === 'muebles'
        ? `_(Tienes ${duracion} para ver el catálogo de los ${ventas.infoPack('muebles').totales.planos.toLocaleString('es-CO')} planos, abrir gratis un plano completo y usar la calculadora de cotización. El resto se desbloquea con el pago)_`
        : `_(Tienes ${duracion} para ver el pack por dentro y descargar gratis 5 recetas de Postres en Vaso y la calculadora de costos. El resto se desbloquea con el pago)_`;
    const reply =
      `¡Trato hecho! 🤝 Aquí tienes tu acceso de prueba:\n\n👉 ${portalUrl}\n\n${detalle}\n\n` +
      `Si te convence, transfieres *${ventas.cop(precio)}* a:\n\n${ventas.cuentas(settings)}\n\n` +
      `y me envías la captura del comprobante por aquí para dejarte el acceso completo de por vida 🙌`;
    await this.decir(phone, reply);
    store.saveLead(phone, {
      status: 'ACCESO_HONESTIDAD_ENTREGADO', producto,
      prueba: { token: prueba.token, inicio: prueba.createdAt, vence: prueba.expiresAt, pasos: 0 },
      seguimientosEnviados: Math.max(leadPrevio.seguimientosEnviados || 0, 3),
    });
  }

  // 16-dic: la IA solo conocía el producto del chat y llegó a decir "no tenemos guía de scooters" (sí la hay).
  // Le damos la lista corta de lo demás que vendemos para que nunca niegue un producto que existe.
  _otrosProductos(producto, lead = {}) {
    try {
      const guias = require('./guias/catalogo').lista()
        .filter((g) => !(producto === 'guias' && g.slug === lead.guia))
        .map((g) => {
          const oferta = require('./guias/nichos').precioOferta(lead, g.slug);
          return `${g.titulo} (${oferta ? `a este cliente ya se le ofreció en ${ventas.cop(oferta)}: respeta ese precio` : ventas.cop(g.precio || 31900)}) [${g.slug}]`;
        });
      const kits = [['sanidad', 'Plan de Saneamiento Básico para restaurantes y negocios de comida ($49.900 / $79.900) [sanidad]'],
        ['bomberos', 'Kit Visita de Bomberos / Plan de Emergencias ($49.900 / $79.900) [bomberos]'],
        ['asambleas', 'Kit Asamblea de Propiedad Horizontal ($49.900 / $79.900) [asambleas]'],
        // 25-dic: faltaban en la lista y la IA le dijo a una droguería que no teníamos nada para ella
        ...[['drogueria', 'Manual de Procesos Res. 1403 y planillas para droguerías y farmacias'], ['bioseguridad', 'Kit de bioseguridad para peluquerías, barberías y spa'],
          ['odontologia', 'Manual de bioseguridad (Res. 3100) para consultorios odontológicos'], ['turismo', 'Kit RNT y sostenibilidad para hoteles y alojamientos']]
          .map(([id, t]) => [id, `${t} (desde ${ventas.cop(ventas.precioNormal(id))}) [${id}]`])]
        .filter(([id]) => id !== producto).map(([, t]) => t);
      if (!guias.length && !kits.length) return '';
      return `OTROS PRODUCTOS QUE TAMBIÉN VENDEMOS (solo para responder si el cliente pregunta por ellos; no los ofrezcas por tu cuenta):
- Kits: ${kits.join('; ')}.
- Guías visuales en PDF (60 páginas): ${guias.join('; ')}.
- Si el cliente PIDE uno de estos en vez del que está viendo (quiere información, comprarlo o dice que su anuncio era de ese), responde SOLO con [OTRO:id], usando el id que va entre corchetes en la lista, y nada más: el sistema le pregunta cuál quiere. Nunca digas que no lo tenemos.
- NO uses [OTRO:id] si solo lo menciona, cuenta qué negocio tiene, pregunta si el producto que está viendo trae ese tema, o dice que quiere uno de los productos físicos o animales: ahí responde sobre el producto que está viendo.
- EXCEPCIÓN: si cuenta que su negocio es una droguería, peluquería, barbería, spa, consultorio odontológico o alojamiento y lo que está viendo no es para ese tipo de negocio, responde SOLO con [OTRO:id] del kit que sí es para su negocio. No le digas que no tenemos nada para él.
- Si pide los dos, dile que una persona del equipo le arma un combo con descuento por este chat. Habla de combo SOLO si él pide dos productos: si solo pide rebaja, contesta el precio de lo que está viendo.
- Si pregunta por un tema que no está en esta lista ni en tu producto, dilo con honestidad.
`;
    } catch (e) { return ''; }
  }

  async _responderConGemini(phone, userText, settings, producto = 'helados', opciones = {}) {
    const respaldo = opciones.comprador
      ? `Gracias por escribirnos 🙌 Un asesor te responde en un momento. Tu enlace personal sigue activo: ${opciones.enlace}`
      : `Déjame confirmarte eso y te respondo en un momento 🙌`;
    const proveedores = [];
    // Chat con Claude cuando AI_PROVIDER=claude; Gemini queda detrás como
    // respaldo (y sigue siendo el único para audios y comprobantes).
    if ((process.env.AI_PROVIDER || '').toLowerCase() === 'claude' && process.env.ANTHROPIC_API_KEY && ventas.atiendeClaude(phone)) {
      proveedores.push({ tipo: 'claude', model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-6' });
    }
    if (process.env.GEMINI_API_KEY) {
      proveedores.push({
        key: process.env.GEMINI_API_KEY,
        baseUrl: (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, ''),
        model: process.env.GEMINI_MODEL || 'gemini-3.1-flash'
      });
    }
    if (process.env.GEMINI_AUDIO_API_KEY && process.env.GEMINI_AUDIO_API_KEY !== process.env.GEMINI_API_KEY) {
      proveedores.push({
        key: process.env.GEMINI_AUDIO_API_KEY.trim(),
        baseUrl: 'https://generativelanguage.googleapis.com',
        model: (process.env.GEMINI_AUDIO_MODEL || 'gemini-3.8-flash').trim()
      });
    }
    if (!proveedores.length) {
      store.marcarAtendido(phone, false);
      return await this.decir(phone, respaldo);
    }
    try {
      // 27-dic: pregunta si la guía trae un tema y todavía no tiene el índice: le llega junto con la respuesta
      if (producto === 'guias' && !opciones.comprador && !opciones.aporte && ventas.preguntaTema(userText)) await this.enviarIndice(phone);
      const lead = store.getLead(phone) || {};
      const conv = store.obtenerConversacion(phone);
      const historial = (conv?.messages || []).slice(-8).map(m => `${m.from === 'cliente' ? 'Cliente' : 'Asesora'}: ${String(m.text || '').slice(0, 400)}`).join('\n');
      const precio = ventas.precioDe(lead);
      const intl = !!lead.intl && internacional.esInternacional(phone, producto);
      const reglasVenta = opciones.aporte ? aporte.reglasIA(!!lead.aporteCuentasAt, lead).replace('[ENVIAR_CUENTAS]', MARCA_PAGO) : opciones.comprador
        ? `- ESTE CLIENTE YA COMPRÓ. Nunca le pidas pago ni le des datos de cuenta. Ayúdalo con la descarga, la impresión o dudas del contenido. Su enlace personal es: ${opciones.enlace}`
        : `- Precio que se le ofreció a este cliente: ${ventas.cop(precio)} pago único.
- NO escribas números de cuenta. Si el cliente quiere comprar o pagar, dice "lo quiero", "quiero mi plan/manual/pack", pide el número, la cuenta o cómo pagar, o ya aceptó que le pases los datos, responde SOLO con la palabra ${MARCA_PAGO} y nada más: el sistema le envía las cuentas reales. NUNCA respondas "¡De una! Te lo dejo en..." sin enviar ${MARCA_PAGO}. No le preguntes otra vez si se los envías. Única excepción: si en el mismo mensaje pide comprar Y hace una pregunta ("lo quiero, ¿qué herramientas necesito?"), respóndela en una o dos frases y pon ${MARCA_PAGO} al final. Los "datos" que se escriben en las planillas o fichas NO son datos de pago: esa pregunta se responde, sin ${MARCA_PAGO}.
${lead.muestraEnviada
    ? `- La muestra gratis (${ventas.descripcionMuestra(producto)}) ya se le envió más arriba en el chat. No la vuelvas a ofrecer; si no la ve, dile que escriba "no me llegó".`
    : `- Si pide fotos, ejemplos o desconfía, ofrécele la muestra gratis ("¿Te envío gratis ${['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto) ? 'una planilla de muestra con el nombre de tu negocio' : producto === 'muebles' ? 'un plano completo' : producto === 'moldes' ? 'un patrón completo' : '5 recetas de muestra'} para que lo revises?").`}
- Tú NO puedes enviar archivos, PDF ni imágenes. Nunca digas que enviaste, adjuntaste o reenviaste algo: el sistema los envía cuando el cliente acepta.`;
      const prompt = `${intl ? 'Eres Sofía, asesora por WhatsApp de una tienda de productos digitales para toda Latinoamérica. Tono cálido, neutro, sencillo y honesto.' : 'Eres Sofía, asesora por WhatsApp de una tienda de productos digitales en Colombia. Tono cálido, colombiano, sencillo y honesto.'}
${opciones.aporte ? (producto === 'guias' ? ventas.conocimiento(producto, lead).replace(/^PRECIO: .*$/m, 'PRECIO: no tiene; ya se le entregó completa (aporte voluntario).').replace(/^MUESTRA GRATIS: .*$/m, '') : ventas.conocimiento(producto, lead).replace(/se entrega por este chat con un enlace personal\. Precio \$[\d.]+ pago único\.?/, 'ya se le entregó completo por Google Drive. No tiene precio: es aporte voluntario.')) : intl ? ventas.conocimiento(producto, lead).replace(/Precio \$[\d.]+ pago único\.?/, 'Precio: el de las reglas de abajo, en dólares.').replace(/PRECIO: .*$/m, 'PRECIO: el de las reglas de abajo (pago único).') : ventas.conocimiento(producto, store.getLead(phone) || {})}

${intl || opciones.aporte ? '' : this._otrosProductos(producto, lead)}
REGLAS:
- Responde en máximo 3 líneas, como un WhatsApp real, sin saludar de nuevo si ya hay conversación.
- Solo afirma lo que está en el CONTENIDO EXACTO. Si preguntan por algo que no está (una prenda, fotos reales, videos), dilo con honestidad y menciona lo más parecido que sí trae.
${opciones.comprador ? '- El único enlace que puedes escribir es su enlace personal. Nunca escribas corchetes como "[Link]". Nunca pidas correos.' : '- Nunca escribas enlaces ni corchetes como "[Link]". Nunca pidas correos.'}
- No inventes datos de la empresa (ciudad, años, número de clientes) ni digas que hay un "sistema bancario".
- Si preguntan por devolución de la plata: es un producto digital y no manejamos devoluciones; por eso puede revisar la muestra gratis antes de pagar. Si el archivo no le llega o no le abre, una persona del equipo se lo resuelve por aquí.
- Si preguntan si eres un bot o piden hablar con una persona o un asesor, di con honestidad que eres la asistente virtual y que una persona del equipo revisa este chat y le responde por aquí. Nunca digas que eres una persona ni que respondes "en persona".
${paypal.listo() && !opciones.comprador && !opciones.aporte ? '- También recibimos PayPal: si pregunta por los medios de pago, menciónalo y dile que escriba *PayPal* para pasarle el link.\n' : ''}- Nunca prometas escribir o llamar a una hora o día concretos ("a las 2 te escribo"): di que quedas pendiente y que te escriba cuando pueda.
${intl && !opciones.comprador ? (producto === 'guias' ? internacional.reglasIAGuia(phone, internacional.guiaDe(phone, lead), lead) : internacional.reglasIA(phone, lead)) : reglasVenta}

Conversación reciente:
${historial}

Cliente: ${userText}${opciones.pregunta ? ` (responde a tu pregunta "${opciones.pregunta}": contéstasela ahora, sin datos de pago)` : ''}${opciones.nota ? ` (${opciones.nota})` : ''}
Sofía:`;
      let cand = {}, aiText = '', ultimoErr = null;
      for (const prov of proveedores) {
        try {
          if (prov.tipo === 'claude') {
            // Lo estable (personaje, conocimiento, reglas) va en el sistema con
            // caché; la conversación va como mensaje del cliente.
            const corte = prompt.indexOf('\nConversación reciente:');
            const sistema = corte > 0 ? prompt.slice(0, corte) : prompt;
            const usuario = corte > 0 ? prompt.slice(corte + 1) : `Cliente: ${userText}\nSofía:`;
            const r = await claudeCliente().messages.create({
              model: prov.model,
              max_tokens: 2048,
              system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
              output_config: { effort: process.env.ANTHROPIC_EFFORT || 'low' },
              messages: [{ role: 'user', content: usuario + '\n\nEscribe el mensaje de WhatsApp que recibirá el cliente dentro de <mensaje></mensaje>. Todo lo que va ahí lo lee el cliente tal cual.' }],
            });
            if (r.stop_reason === 'refusal') { ultimoErr = new Error('Claude refusal'); continue; }
            aiText = ventas.soloMensaje(r.content.filter(b => b.type === 'text').map(b => b.text).join('')).replace(/^Sof[ií]a:\s*/i, '');
            const u = r.usage || {};
            console.log(`[FLOW IA] ${prov.model}: ${u.input_tokens || 0} entrada, ${u.cache_read_input_tokens || 0} de caché, ${u.cache_creation_input_tokens || 0} a caché, ${u.output_tokens || 0} salida`);
            cand = { finishReason: r.stop_reason === 'max_tokens' ? 'MAX_TOKENS' : 'STOP' };
            if (aiText) break;
            ultimoErr = new Error('Claude: respuesta vacía');
            continue;
          }
          const pedir = (conThinking) => require('./reintento').fetchReintento(`${prov.baseUrl}/v1beta/models/${prov.model}:generateContent?key=${prov.key}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { maxOutputTokens: 600, temperature: 0.3, ...(conThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}) }
            })
          });
          let res = await pedir(true);
          if (!res.ok) res = await pedir(false); // modelos que no aceptan thinkingBudget
          if (!res.ok) { ultimoErr = new Error(`Gemini HTTP ${res.status}`); continue; }
          const data = await res.json();
          cand = data?.candidates?.[0] || {};
          aiText = ventas.soloMensaje((cand.content?.parts || []).map(p => p.text || '').join('')).replace(/^Sof[ií]a:\s*/i, '');
          if (aiText) break;
          ultimoErr = new Error('Respuesta vacía');
        } catch (e) {
          ultimoErr = e; console.error(`[FLOW IA] ${prov.tipo === "claude" ? "Claude" : "Gemini"} falló: ${e.message}`);
          try { waService.anotarError('ia', phone, `${prov.tipo === 'claude' ? 'Claude' : 'Gemini'} falló: ${e.message}`); } catch (e2) { /* nada */ }
        }
      }
      if (!aiText) throw ultimoErr || new Error('Sin respuesta de IA');
      cand = { ...cand, crudo: aiText };
      // La IA detectó que quiere pagar: se envían las cuentas reales (antes de limpiar, que borra los corchetes)
      if (opciones.aporte && aiText.includes(MARCA_PAGO)) {
        store.saveLead(phone, { aporteCuentasAt: Date.now() });
        return await this.decir(phone, aporte.textoPedido(ventas.cuentas(settings), lead));
      }
      // 21-dic: si el cliente pregunta, reclama o cuenta su caso, no se le mandan las cuentas aunque la IA lo pida
      // 29-dic: ya dijo qué día paga (México): la IA no le manda los datos antes, salvo que los pida
      const espera = intl && ((store.getLead(phone) || {}).pagoPospuesto || {}).dia && !ventas.esPedidoPago(userText);
      const sinCuentas = !!lead.noLeSirve || !!espera || ventas.noEsMomentoDeCuentas(userText);
      const respuestaSinCuentas = () => espera ? '¡Con gusto! 🙌 Aquí quedo pendiente, sin afán.' : `Te explico 🙌 Lo que vendemos es material digital en PDF (*${cambio.nombre(lead.producto, lead.guia)}*) que te llega por este chat; no es una asesoría personalizada.\n\n¿Qué duda tienes? Con gusto te la resuelvo antes de que decidas.`;
      if (!opciones.comprador && aiText.includes(MARCA_PAGO)) {
        if (sinCuentas) {
          console.warn(`[FLOW IA] La IA pidió las cuentas, pero +${phone} está preguntando o contando su caso: no se envían.`);
          aiText = aiText.split(MARCA_PAGO).join('').trim();
          if (!limpiarRespuestaIA(aiText, cand.finishReason)) return await this.decir(phone, respuestaSinCuentas());
        } else {
          console.log(`[FLOW IA] La IA pidió enviar los datos de pago a +${phone}`);
          // 27-dic: pidió comprar y además preguntó algo ("lo quiero y cuáles son las herramientas"): primero se le responde
          const respuesta = userText.trim().split(/\s+/).length > 5 ? ventas.quitarOfertaDatos(limpiarRespuestaIA(aiText.split(MARCA_PAGO).join(' ').trim(), cand.finishReason) || '') : '';
          if (respuesta.length >= 40 && !ventas.iaDiceQueEnvio(respuesta)) await this.decir(phone, respuesta);
          return await this.sendPaymentDetails(phone, settings, ventas.precioDe(store.getLead(phone)));
        }
      }
      // 20-dic: la IA entendió que pide otro producto: se le pregunta cuál quiere (nunca se cambia solo por lo que diga la IA)
      const otro = !opciones.aporte && !intl ? cambio.leerMarca(aiText) : null;
      if (otro && (otro.guia ? `guias:${otro.guia}` : otro.producto) !== cambio.claveDe(lead)) {
        const pr = lead.propuestaCambio;
        const yaDijoNo = pr && pr.respuesta === 'no' && pr.producto === otro.producto && (pr.guia || null) === (otro.guia || null) && Date.now() - (pr.at || 0) < 24 * 3600e3;
        if (!yaDijoNo) return await this.preguntarCambio(phone, otro);
      }
      aiText = limpiarRespuestaIA(aiText, cand.finishReason);
      if (!aiText && /\[OTRO:/i.test(cand.crudo || '')) aiText = `Claro, dime qué te gustaría saber de ${cambio.nombre(lead.producto, lead.guia)} 🙌`;
      if (!aiText) throw new Error('Respuesta vacía');
      if (!opciones.comprador && ventas.ofreceDatosPago(aiText)) {
        // No preguntar dos veces seguidas "¿te paso los datos?": si ya se le preguntó, se le mandan
        const previos = (conv?.messages || []).filter((m) => m.from !== 'cliente').slice(-3);
        if (previos.some((m) => ventas.ofreceDatosPago(m.text || ''))) {
          // Si el cliente hizo una pregunta, se responde sin volver a ofrecer los datos (no se le mandan cuentas a una duda)
          const sinOferta = ventas.quitarOfertaDatos(aiText);
          if (!sinOferta && ventas.noEsMomentoDeCuentas(userText, true)) aiText = respuestaSinCuentas();
          else if ((!opciones.pregunta && ventas.aceptaDatosPago(userText)) || !sinOferta) {
            console.warn(`[FLOW IA] Iba a preguntar otra vez por los datos a +${phone}; se envían.`);
            return await this.sendPaymentDetails(phone, settings, ventas.precioDe(store.getLead(phone)));
          }
          else {
            console.warn(`[FLOW IA] Pregunta de +${phone} respondida sin repetir la oferta de datos.`);
            aiText = sinOferta;
          }
        } else store.saveLead(phone, { step: 'DATOS_OFRECIDOS' });
      }
      if (!opciones.comprador) {
        // 25-dic: la IA le pedía escribir "no me llegó" a quien no podía ver la muestra: se la mandamos en imágenes de una vez
        if (producto === 'guias' && !opciones.aporte && lead.muestraEnviada && !lead.muestraImagenes && ventas.iaPideFraseNoLlego(aiText) && await this.enviarMuestraImagenes(phone)) return;
        // 26-dic: ya tiene el PDF y las imágenes y la pide otra vez: se le manda de nuevo una vez; si insiste, lo atiende una persona
        if (producto === 'guias' && !opciones.aporte && lead.muestraEnviada && lead.muestraImagenes && ventas.iaPideFraseNoLlego(aiText)) {
          if (!lead.muestraOtraVez) {
            store.saveLead(phone, { muestraOtraVez: true });
            if (await this.enviarMuestraGuia(phone, { sinTexto: true }) === true) return await this.decir(phone, 'Te la mando otra vez 👆 Toca el archivo *PDF* para abrirlo. Las páginas en imágenes también están más arriba en este chat.\n\n¿La pudiste ver?');
          }
          return await this.decir(phone, 'Ya te la mandé en PDF y en imágenes, más arriba en este chat 👆 Le aviso a una persona del equipo para que te escriba y te ayude a verla 🙏');
        }
        // La IA no envía archivos: si dice que mandó la muestra, se manda de verdad (o se recuerda dónde está)
        if (!opciones.aporte && (ventas.iaDiceQueEnvio(aiText) || (producto === 'guias' && !lead.muestraEnviada && ventas.iaCreeMuestraEnviada(aiText)))) {
          console.warn(`[FLOW IA] La IA dijo que envió un archivo a +${phone}; se envía la muestra real.`);
          if (!lead.muestraEnviada) return await this.enviarMuestra(phone, producto);
          // 25-dic: pide otra vez la muestra de la guía o no la ve: van las páginas en imágenes
          if (producto === 'guias' && !lead.muestraImagenes && (ventas.esPedidoMuestra(userText) || ventas.esNoAbre(userText) || ventas.esNoVeMuestra(userText)) && await this.enviarMuestraImagenes(phone)) return;
          // 22-dic: si además le respondió algo útil, se deja esa respuesta y solo se le recuerda dónde está la muestra
          const util = ventas.esPedidoMuestra(userText) ? '' : ventas.sinPromesaDeEnvio(aiText);
          if (util.length >= 40) return await this.decir(phone, `${util}\n\n_La muestra gratis está más arriba en este chat 👆 Si no la ves, escríbeme *no me llegó*._`);
          return await this.decir(phone, `La muestra gratis te la envié más arriba en este chat 👆 (${ventas.descripcionMuestra(producto)}). Si no la ves, escríbeme *no me llegó* y te la reenvío.`);
        }
        // 15-dic, kits: la IA no genera la muestra. Si dice que la está armando ("Ya te estoy generando la planilla"), la arma el flujo de verdad
        // (con el nombre si el cliente lo acaba de escribir; si no, se lo pide). Si la IA pide el nombre, el chat queda esperando los datos.
        const lk = store.getLead(phone) || {};
        if (kits.esKit(producto) && !lk.muestraEnviada) {
          const na = ventas.normalizar(aiText);
          if (ventas.iaGeneraMuestraKit(aiText)) {
            console.warn(`[FLOW IA] La IA dijo que generaba la muestra del kit a +${phone}; la genera el flujo.`);
            if (lk.step !== 'ESPERA_DATOS_MUESTRA') store.saveLead(phone, { step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false, muestraOfrecidaAt: Date.now() });
            const datos = kits.leerDatos(producto, userText);
            if (datos) return await this.enviarMuestraChat(phone, producto, datos);
            const nombreLargo = kits.info(producto, lk).soloNombre ? ventas.nombreNegocioLargo(userText) : null;
            if (nombreLargo) return await this.enviarMuestraChat(phone, producto, { nombre: nombreLargo, nit: '__________' });
            if (kits.info(producto, lk).soloNombre && ventas.pareceNombreNegocio(userText)) {
              return await this.enviarMuestraChat(phone, producto, { nombre: ventas.sinEmojis(userText).replace(/[.,]+$/, '').slice(0, 80), nit: '__________' });
            }
            return await this.enviarMuestra(phone, producto, { sinIntro: true });
          }
          if (lk.step !== 'ESPERA_DATOS_MUESTRA' && /\b(nombre (de|del) (tu|su) (negocio|panaderia|restaurante|establecimiento|local|empresa|salon|barberia|drogueria|consultorio|carniceria|conjunto|edificio)|(comparteme|compartame|regalame|regaleme|pasame|paseme|dime|digame|escribeme|escribame|enviame|mandame) (el|tu|su) nombre)\b/.test(na)) {
            store.saveLead(phone, { step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false, muestraPidioNit: false, muestraSinNit: false, muestraOfrecidaAt: Date.now() });
          }
        }
        // Si ofreció la muestra, un "sí", "dale" o "me parece bien" la envía (punto J)
        if (!lead.muestraEnviada && store.getLead(phone)?.step !== 'ESPERA_DATOS_MUESTRA' && ventas.iaOfreceMuestra(aiText)) store.saveLead(phone, { step: 'MUESTRA_OFRECIDA', muestraOfrecidaAt: Date.now() });
      }
      await this.decir(phone, aiText);
      // 26-dic: si le dijo que el producto no le sirve, el bot lo recuerda; si luego aclara y sí le sirve, se quita
      if (!opciones.comprador && !opciones.aporte) {
        if (ventas.iaDiceNoSirve(aiText)) store.saveLead(phone, { noLeSirve: { at: Date.now(), producto: cambio.claveDe(lead) }, rescate: null });
        else if (lead.noLeSirve && ventas.iaDiceSiSirve(aiText)) store.saveLead(phone, { noLeSirve: null });
      }
      // 19-dic: si se despidió con "no te escribo más", se cumple: sin seguimientos
      if (!opciones.comprador && ventas.prometeNoEscribir(aiText)) store.saveLead(phone, { optOut: true, optOutAt: Date.now() });
      // 16-dic: si la IA prometió que una persona arma un combo, queda a la vista en el panel.
      // 20-dic: el chat ya no se pausa (la clienta del 20-dic esperó 2 h y media en silencio): se le dice cuándo le escriben
      // y mientras tanto sigue la muestra gratis de lo que pidió primero.
      if (!opciones.comprador && /\bcombo\b/i.test(aiText) && /(persona|equipo)/i.test(aiText)) {
        const lc = store.getLead(phone) || {};
        store.saveLead(phone, { pideCombo: Date.now(), ...(ventas.esperaPersona(lc) ? {} : { pidePersona: Date.now() }) });
        store.marcarAtendido(phone, false);
        const h = ventas.horaColombia();
        const cuando = h >= 7 && h < 20 ? 'en un rato (hoy mismo)' : 'mañana temprano';
        const ik = kits.esKit(lc.producto) && kits.info(lc.producto, lc);
        let extra = '';
        if (!lc.muestraEnviada && ik && ik.soloNombre) {
          extra = `\n\nMientras tanto, te armo gratis tu *${ik.regalo}* 🎁 Escríbeme solo el *nombre de tu negocio*.`;
          store.saveLead(phone, { step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false, muestraPidioNit: false, muestraSinNit: false, muestraOfrecidaAt: Date.now() });
        } else if (!lc.muestraEnviada && lc.producto === 'guias') extra = '\n\nMientras tanto, si quieres ver unas páginas gratis, escríbeme *MUESTRA* 🎁';
        await this.decir(phone, `📝 Ya le pasé tu pedido del combo al equipo: te escriben por aquí ${cuando} con el precio.${extra}`);
        console.log(`[FLOW] ${phone} pide combo: aviso en el panel (sin pausa).`);
      }
    } catch (err) {
      console.error('[FLOW GEMINI ERROR]:', err.message);
      store.marcarAtendido(phone, false);
      await this.decir(phone, respaldo);
    }
  }

  // ------------------------------------------------------------------ Moldes internacional (dólares + Whop)
  async atenderInternacional(phone, text, pitchYaEnviado) {
    const lead = store.getLead(phone) || {};
    if (!lead.intl) {
      const p = internacional.pais(phone);
      store.saveLead(phone, { intl: true, pais: p && p.codigo, producto: 'moldes' });
    }
    if (!pitchYaEnviado) {
      // Anuncio "muestra gratis": si el primer mensaje ya pide la muestra, se envía de una (luego van los precios)
      if (ventas.esPedidoMuestra(text)) {
        store.saveLead(phone, { status: 'INTERESADO', producto: 'moldes', pitchPendiente: false, intl: true });
        return await this.enviarMuestra(phone, 'moldes');
      }
      return await this.enviarPitchIntl(phone);
    }
    const n = ventas.normalizar(text);
    // Mensajes largos ("sí quiero el plan completo, pago mañana") también eligen plan si piden comprar
    const plan = (text.length <= 80 || ventas.esPedidoPago(text) || /\bquiero\b/i.test(text)) && !/[?¿]/.test(text) ? internacional.elegido(text, phone, lead) : null;
    if (plan) return await this.enviarLinkIntl(phone, plan);
    if (ventas.esPedidoMuestra(text) || /^(muestra|la muestra|muestra gratis)$/.test(n)) return await this.enviarMuestra(phone, 'moldes');
    if (ventas.esAvisoPago(text) || /\bya pague\b/.test(n)) return await this.decir(phone, internacional.textoAvisoPago());
    if (ventas.esPedidoPago(text) || (/^(si+|dale|ok|okay|listo|claro|quiero|lo quiero|me interesa|de una)$/.test(n) && lead.step !== 'MUESTRA_OFRECIDA')) {
      return await this.enviarLinkIntl(phone, lead.intlPlan || null);
    }
    if (lead.step === 'MUESTRA_OFRECIDA' && ventas.esAfirmacion(text) && !lead.muestraEnviada) return await this.enviarMuestra(phone, 'moldes');
    return await this._responderConGemini(phone, text, this.getSettings(), 'moldes');
  }

  async enviarPitchIntl(phone) {
    const img = ventas.imagenes('moldes');
    if (img.catalogo) await this.enviarImagen(phone, img.catalogo);
    const texto = internacional.textoPitch(phone);
    const botones = internacional.botonesPitch();
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    store.saveLead(phone, { status: 'INTERESADO', step: 'PLANES_ENVIADOS', producto: 'moldes', pitchPendiente: false, intl: true });
  }

  // Envía el link de pago de Whop del plan elegido; sin plan, pregunta cuál con botones
  async enviarLinkIntl(phone, plan) {
    if (this.esComprador(phone, 'moldes')) return await this.atenderComprador(phone, 'enlace');
    const lead = store.getLead(phone) || {};
    if (!plan) {
      const botones = internacional.botonesPitch().slice(0, 2);
      const texto = `¡Con gusto! 🙌 ¿Qué plan prefieres?\n\n👑 *1. Completo* ${internacional.precioTexto(internacional.precioPara('completo', lead), internacional.pais(phone))} (el más elegido)\n🧵 *2. Básico* ${internacional.precioTexto(internacional.planes().basico.usd, internacional.pais(phone))}`;
      await waService.sendButtons(phone, texto, botones);
      store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
      return store.saveLead(phone, { step: 'PLANES_ENVIADOS' });
    }
    let link;
    try {
      link = await internacional.linkPago(phone, plan, lead);
    } catch (e) {
      console.error(`[INTL] Sin link de pago para +${phone}:`, e.message);
      store.marcarAtendido(phone, false);
      return await this.decir(phone, `¡Perfecto! 🙌 En un momento te envío tu link de pago seguro por aquí.`);
    }
    const planInfo = internacional.planes()[plan];
    store.saveLead(phone, { intlPlan: plan, plan: planInfo.planAcceso, status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', intlLinkAt: Date.now(),
      rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
    const pp = this.cobroPaypal(phone);
    if (pp) store.saveLead(phone, { paypalAt: Date.now(), quierePaypal: false });
    await this.decir(phone, internacional.textoLink(phone, plan, link.precio, link.url) + (pp ? `\n\n🅿️ ¿Prefieres *PayPal*? 👉 ${pp.url}` : ''));
    if (lead.capiIcProducto !== 'moldes') {
      store.saveLead(phone, { capiIcProducto: 'moldes' });
      metaCapi.sendInitiateCheckout({ phone, value: link.precio, currency: 'USD', lead, producto: 'moldes' }).catch(() => {});
    }
  }

  // Guía con precio en dólares para un número fuera de Colombia: pitch en USD → link de Whop → entrega automática por webhook
  async atenderGuiaIntl(phone, text, pitchYaEnviado) {
    const lead = store.getLead(phone) || {};
    // 27-dic: número de otro país, pero está en México: precio en pesos mexicanos, transferencia y OXXO (antes repetía el link en dólares)
    const g0 = internacional.guiaDe(phone, lead);
    if (g0 && Number(g0.mxn) > 0 && !internacional.enMxn(g0, phone) && internacional.diceQueEstaEnMexico(text)) {
      store.saveLead(phone, { paisDicho: 'MX', intl: true, pais: 'MX' });
      if (lead.status === 'ESPERA_PAGO' && !store.comprobantePendiente(phone)) return await this.enviarLinkGuiaIntl(phone);
    }
    if (!lead.intl) { const p = internacional.pais(phone); store.saveLead(phone, { intl: true, pais: p && p.codigo }); }
    if (!pitchYaEnviado) {
      if (ventas.esPedidoMuestra(text)) { store.saveLead(phone, { status: 'INTERESADO', pitchPendiente: false }); return await this.enviarMuestraGuia(phone); }
      return await this.enviarPitchGuia(phone);
    }
    const n = ventas.normalizar(text);
    // 27-dic: "Ok" a una despedida ("cuando quieras el resto me escribes") no pide el link, igual que en Colombia
    if (ventas.esOkDeCierre(text, (this.ultimoDelBot(phone) || {}).text || '')) { store.marcarAtendido(phone, true); return; }
    if (ventas.esPedidoMuestra(text) || /^(muestra|la muestra|muestra gratis)$/.test(n)) return await this.enviarMuestraGuia(phone);
    // 27-dic: "Las dos cosas" a "¿la quieres ya o prefieres ver la muestra?": salen la muestra y el link (antes solo el link)
    if (!lead.muestraEnviada && ventas.pideMuestraYCuentas(text, (this.ultimoDelBot(phone) || {}).text || '')) {
      await this.enviarMuestraGuia(phone, { sinTexto: true });
      return await this.enviarLinkGuiaIntl(phone);
    }
    // 27-dic: México. Se enredó con el link, o pide por segunda vez una cuenta: lo ayuda una persona (aviso 🙋 en el panel).
    // Si solo pregunta por OXXO, SPEI o "la cuenta", recibe su link con los pasos de ese medio.
    const gi = internacional.guiaDe(phone, lead);
    // 28-dic: "No he recibido nada", "se me borró", "compárteme la portada": va la muestra de una (antes la IA pedía escribir "muestra")
    if ((lead.status !== 'ESPERA_PAGO' || /\b(muestra|portada|pdf)\b/.test(n)) && !store.comprobantePendiente(phone) && !ventas.esAvisoPago(text) && ventas.esperaVerMuestra(text)) {
      if (!lead.muestraEnviada) return await this.enviarMuestraGuia(phone);
      if (!lead.muestraImagenes && await this.enviarMuestraImagenes(phone)) return;
      if (!lead.muestraOtraVez) {
        store.saveLead(phone, { muestraOtraVez: true });
        if (await this.enviarMuestraGuia(phone, { sinTexto: true }) === true) return await this.decir(phone, 'Te la mando otra vez 👆 Toca el archivo *PDF* para abrirlo.\n\n¿La pudiste ver?');
      }
    }
    const cuentaMx = internacional.enMxn(gi, phone) && internacional.cuentaMx();
    // 29-dic: "Sí" a "¿Quieres ver antes unas páginas?" (seguimiento 1) es para la muestra, también si ya tenía los datos de pago
    const ultBot = (this.ultimoDelBot(phone) || {}).text || '';
    if (!lead.muestraEnviada && !store.comprobantePendiente(phone) && /¿Quieres ver antes unas páginas/.test(ultBot) &&
      (ventas.aceptaMuestra(text) || (/^(si+|claro|ok|okay|dale|sale|va|por favor|porfa)\b/.test(n) && n.split(' ').length <= 6 && !/[?¿]/.test(text) && !ventas.esPedidoPago(text) && !/\b(quiero|compr\w*|pag\w*|oxxo|transfer\w*|gracias|no|pero|manana)\b/.test(n)))) return await this.enviarMuestraGuia(phone);
    // 29-dic: dijo qué día paga ("me pagan hasta el 1ro de enero"): se le respeta el precio y no se le vuelve a cobrar antes.
    // Si de una vez pide OXXO o la cuenta, se le manda y también queda anotado.
    // 30-dic: también si paga más tarde el mismo día ("saliendo de la oficina hago el movimiento", "en la tarde te yapeo"): antes el bot le insistía a los 15 y 25 min
    // 31-dic: quedó en pagar otro día o no tiene OXXO cerca, y ahora dice que no tiene cuenta: se le explica y se mantiene la espera (antes salía otra vez la CLABE)
    if (internacional.enMxn(gi, phone) && oxxoPagina.listo() && internacional.sinCuenta(text) && !store.comprobantePendiente(phone) && !ventas.diaDePago(text)
      && (lead.sinOxxoAt || (lead.pagoPospuesto && lead.pagoPospuesto.dia && ventas.pagoPospuestoActivo(lead)))) {
      if (lead.pagoPospuesto) store.saveLead(phone, { pagoPospuesto: { ...lead.pagoPospuesto, at: Date.now() } });
      return await this.decir(phone, internacional.textoSinCuenta(gi, lead, phone, oxxoPagina.codigoDe(phone, gi.slug, internacional.precioGuia(gi, lead, phone))));
    }
    const luegoHoy = !ventas.diaDePago(text) && ventas.pagaMasTarde(text);
    if (gi && !store.comprobantePendiente(phone) && (luegoHoy || ventas.diaDePago(text))) {
      const conDatos = !!lead.intlLinkAt && lead.status === 'ESPERA_PAGO';
      const recordarAt = luegoHoy || /\bmanana\b/.test(n) ? ventas.momentoRecordatorio(text) : null;
      store.saveLead(phone, { pagoPospuesto: { at: Date.now(), dia: true, recordarAt, enviado: false, texto: text.slice(0, 120) } });
      const m = internacional.enMxn(gi, phone) ? internacional.pideMedioMx(text, false) : internacional.enPen(gi, phone) && !/\brecarg/.test(n) ? internacional.pideMedioPe(text) : null; // "cuando recargue mi Yape" no lo está pidiendo
      const sacarOxxo = m === 'oxxo' && internacional.metodosMx().includes('oxxo') && !(oxxoPagina.listo() && oxxoPagina.codigoDe(phone, gi.slug, internacional.precioGuia(gi, lead, phone)));
      if (sacarOxxo || (!conDatos && (m || ventas.esPedidoPago(text)))) return await this.enviarLinkGuiaIntl(phone, m === 'oxxo' && !sacarOxxo ? null : m);
      const otras = (internacional.enMxn(gi, phone) && internacional.sinOxxo(text) ? `\n\n${internacional.textoOtrasFormasMx()}` : '') + (internacional.pideWord(text) ? `\n\n${internacional.textoNoWord()}` : '');
      return await this.decir(phone, internacional.textoDiaDePago(gi, lead, phone, conDatos, recordarAt ? (luegoHoy ? 'hoy' : true) : false) + otras);
    } else if (gi && !store.comprobantePendiente(phone) && ventas.pideEspera(text) && !ventas.esPagoPospuesto(text) && !ventas.esPedidoPago(text)
      && (lead.intlLinkAt || !internacional.pideMedioMx(text, false))) {
      // 30-dic: "aguanta un par de horas", "calma, no he tenido chanza de ir al Oxxo": ni código ni seguimientos, solo un recordatorio suave
      store.saveLead(phone, { pagoPospuesto: { at: Date.now(), dia: true, espera: true, recordarAt: ventas.momentoEspera(text), enviado: false, texto: text.slice(0, 120) } });
      if (/Sin afán, tómate tu tiempo/.test(ultBot)) return store.marcarAtendido(phone, true);
      return await this.decir(phone, ventas.textoEspera(internacional.montoTexto(gi, phone, internacional.precioGuia(gi, lead, phone)).replace(/\*/g, ''), !!lead.intlLinkAt && lead.status === 'ESPERA_PAGO'));
    } else if (lead.pagoPospuesto && lead.pagoPospuesto.dia && ventas.pagoPospuestoActivo(lead)) {
      // Sigue conversando antes de ese día: no se le insiste. Si pide pagar ya, se olvida la espera
      const yaQuiere = ventas.esPedidoPago(text) || /^(si+|comprar|la quiero|lo quiero|dale)$/.test(n) || !!internacional.pideMedioMx(text, true);
      store.saveLead(phone, { pagoPospuesto: yaQuiere ? null : { ...lead.pagoPospuesto, at: Date.now() } });
    }
    // 31-dic: "aquí no hay OXXO" recibía el link de OXXO: van la transferencia y la tarjeta (una vez; después sigue la IA)
    if (cuentaMx && !lead.sinOxxoAt && !store.comprobantePendiente(phone) && internacional.sinOxxo(text)) {
      store.saveLead(phone, { sinOxxoAt: Date.now() });
      await this.decir(phone, internacional.textoSinOxxo());
      return await this.enviarLinkGuiaIntl(phone); // transferencia, tarjeta y PayPal
    }
    // 29-dic: "en cuanto lo tenga lo envío": queda pendiente, no se le repiten los datos
    if (lead.intlLinkAt && lead.status === 'ESPERA_PAGO' && !store.comprobantePendiente(phone) && ventas.enviaLuego(text)) {
      return await this.decir(phone, '¡Perfecto! 🙌 Sin afán. Cuando lo tengas, mándame aquí la captura o la foto del ticket y te envío tu guía.');
    }
    // Ya mandó el comprobante de la transferencia y falta confirmarlo: no se le repite la cuenta
    if (store.comprobantePendiente(phone) && (ventas.esAcuse(text) || ventas.esAvisoPago(text) || ventas.esPedidoPago(text) || /^(si+|ya|dale|hola|buenas|y mi guia|y la guia|cuanto (tarda|demora)|ya entro)$/.test(n))) {
      if (/tengo tu comprobante|Recibí tu comprobante/.test((this.ultimoDelBot(phone) || {}).text || '') && ventas.esAcuse(text)) return store.marcarAtendido(phone, false);
      return await this.decir(phone, 'Ya tengo tu comprobante 🙌 Estamos confirmando que el pago haya entrado y apenas quede te llega tu guía por aquí. No tienes que enviar nada más.');
    }
    // 29-dic (dueño): el nombre del titular solo se le dice a quien ya tiene la cuenta y lo pregunta para poder transferir
    if (cuentaMx && lead.intlLinkAt && lead.status === 'ESPERA_PAGO' && !store.comprobantePendiente(phone) && internacional.pideTitular(text)) {
      return await this.decir(phone, internacional.textoTitular(gi, internacional.precioGuia(gi, lead, phone), phone));
    }
    if ((cuentaMx || (lead.intlPasos === 'oxxo' && oxxoPagina.listo())) && lead.intlLinkAt && Date.now() - lead.intlLinkAt < 3 * 3600e3 && lead.status === 'ESPERA_PAGO' && /^(ok|okay|ok[iy]|okeo|listo|dale|perfecto|va|sale|vale|enterad[oa]|entendido)$/.test(n)) {
      return await this.decir(phone, lead.intlPasos === 'oxxo' ? '¡Perfecto! 🙌 Quedo pendiente: cuando pagues en OXXO, mándame aquí la foto del ticket.' : '¡Perfecto! 🙌 Quedo pendiente: cuando pagues, mándame aquí la captura o la foto del ticket.');
    }
    // 29-dic, Perú: "¿cuál es tu Yape?", "pásame tu número de cuenta", "¿aceptan Plin?": va el link con los pasos. Si se enreda, lo ayuda una persona
    if (internacional.enPen(gi, phone) && !ventas.esPagoPospuesto(text) && !ventas.esDespedida(text)) {
      if ((internacional.yaYapeo(text) || ventas.esAvisoPago(text)) && (dlocal.pendiente(phone) || yapeNequi.vigente(lead))) { // se mira en dLocal de una
        if (await dlocal.revisar(phone, this)) return;
        if (yapeNequi.vigente(lead)) return await this.decir(phone, '¡Gracias! 🙌 Mándame aquí la *captura* de tu envío y te llega tu guía en PDF. Si pagaste por el link, se confirma solo.');
        store.marcarAtendido(phone, false);
        return await this.decir(phone, '¡Gracias! 🙌 Estoy confirmando tu pago. Apenas entre te llega tu guía en PDF a este chat. Si tienes la captura, mándamela por aquí.');
      }
      if (internacional.yaYapeo(text)) return await this.decir(phone, internacional.textoAvisoPago(phone, gi));
      // 1-ene (dueño): "dame el Yape": imagen de 3 pasos para enviar de su Yape a nuestro Nequi; si no le sale, las demás formas
      if (gi && yapeNequi.activo() && !qrPeru.pideQr(text)) {
        const datos = { guia: gi.slug, pen: internacional.precioGuia(gi, lead, phone) }, visto = yapeNequi.vigente(lead) && lead.yapeNequiPen === datos.pen;
        const pide = internacional.pideMedioPe(text) === 'yape' || qrPeru.insiste(lead, text);
        if (visto && !qrPeru.pidiendo(lead) && yapeNequi.noLeSale(text)) return await qrPeru.pedir(phone, this, { ...datos, medio: null });
        if (visto && /^(ok|okay|ok[iy]|okeo|listo|ya|dale|perfecto|va|vale|entendido|gracias|ok gracias|muchas gracias)$/.test(n)) return await this.decir(phone, '¡Perfecto! 🙌 Quedo pendiente: cuando envíes desde tu Yape, mándame aquí la captura.');
        if (pide && !visto) return await yapeNequi.enviar(phone, this, datos);
        if (pide && visto && !qrPeru.pidiendo(lead) && !ventas.esperaPersona(lead)) {
          if (lead.yapeNequiVeces) return await this.decir(phone, internacional.textoAyudaPago()); // ya lo vio dos veces: lo ayuda una persona
          store.saveLead(phone, { yapeNequiVeces: 1 });
          return await this.decir(phone, yapeNequi.textoDatos(yapeNequi.cuenta(), datos.pen));
        }
      }
      // 1-ene: pide el QR, un código, Plin o una cuenta: se le piden los datos y le llega a este chat
      if (gi && qrPeru.activo()) {
        const m = internacional.pideMedioPe(text);
        const sinBoton = !require('./yapePagina').listo(); // si vuelve el botón de Yape, "Yape" lo recibe a él
        const numero = sinBoton && (m === 'yape' || qrPeru.insiste(lead, text)); // "Comprar, enviar Yape y nombre": las dos formas de una
        if (numero && !qrPeru.pideQr(text) && qrPeru.pidiendo(lead) && !ventas.esperaPersona(lead)) return await this.decir(phone, internacional.textoAyudaPago()); // ya las vio y lo pide otra vez: lo ayuda una persona
        if (qrPeru.pideQr(text) || ['plin', 'cuenta', 'efectivo'].includes(m) || numero) return await qrPeru.pedir(phone, this, { guia: gi.slug, pen: internacional.precioGuia(gi, lead, phone), pasos: numero && !qrPeru.pideQr(text), medio: qrPeru.pideQr(text) || m === 'yape' ? null : m });
      }
      const conLink = !!lead.intlLinkAt && lead.status === 'ESPERA_PAGO', medio = internacional.pideMedioPe(text);
      if (conLink && !ventas.esperaPersona(lead) && (internacional.seEnredaPagando(text) || (medio && lead.intlPasos === medio))) return await this.decir(phone, internacional.textoAyudaPago());
      if (medio) return await this.enviarLinkGuiaIntl(phone, medio);
    }
    if (internacional.enMxn(gi, phone) && !ventas.esPagoPospuesto(text) && !ventas.esDespedida(text)) {
      const conLink = !!lead.intlLinkAt && lead.status === 'ESPERA_PAGO';
      // 29-dic: "pon el número de 16 dígitos": se le explica que el código lo reemplaza y va su código o el link para sacarlo.
      // Si insiste sin haberlo sacado, se lo saca una persona (aviso 🙋).
      if (gi && oxxoPagina.listo() && internacional.metodosMx().includes('oxxo') && !store.comprobantePendiente(phone) && internacional.pideTarjeta16(text)) {
        const ya = oxxoPagina.codigoDe(phone, gi.slug, internacional.precioGuia(gi, lead, phone));
        if (ya) { await this.decir(phone, internacional.textoSin16()); return await oxxoPagina.enviarCodigo(phone, ya, this); }
        if (lead.sin16At && Date.now() - lead.sin16At < 48 * 3600e3) return await this.decir(phone, internacional.textoSacamosCodigo());
        store.saveLead(phone, { sin16At: Date.now() });
        await this.decir(phone, internacional.textoSin16());
        return await this.enviarLinkGuiaIntl(phone, 'oxxo');
      }
      // 1-ene: "No me sale el código de barras": si ya sacó su código, va la imagen (antes prometía la ayuda de una persona)
      const suyo = gi && conLink && oxxoPagina.listo() && !store.comprobantePendiente(phone) && oxxoPagina.noVeCodigo(text) && oxxoPagina.codigoDe(phone, gi.slug, internacional.precioGuia(gi, lead, phone));
      if (suyo) return await oxxoPagina.enviarCodigo(phone, suyo, this);
      const medio = internacional.pideMedioMx(text, conLink);
      const directa = medio === 'spei' && !!cuentaMx; // con cuenta propia, pedirla otra vez no es enredo: se le repite
      // Ya sacó su código de OXXO y lo pide otra vez: se le repite
      const codigo = medio === 'oxxo' && oxxoPagina.codigoDe(phone, gi.slug, internacional.precioGuia(gi, lead, phone));
      if (codigo && internacional.avisaQueVaOxxo(text)) return await this.decir(phone, `¡Perfecto! 🙌 ${oxxoPagina.textoLlevar(codigo)}`);
      if (codigo) return await oxxoPagina.enviarCodigo(phone, codigo, this);
      // 28-dic: "en 2 horas voy al oxxo" o pedir otra vez "la cuenta para oxxo" no es enredo: va el link de su código (si insiste más lo ayuda una persona)
      if (medio === 'oxxo' && conLink && oxxoPagina.listo() && !internacional.seEnredaPagando(text) && (lead.oxVeces || 0) < 2) {
        store.saveLead(phone, { oxVeces: (lead.oxVeces || 0) + 1 });
        return await this.enviarLinkGuiaIntl(phone, 'oxxo');
      }
      if (conLink && !ventas.esperaPersona(lead) && internacional.avisaQueVaOxxo(text)) return await this.decir(phone, '¡Perfecto! 🙌 Quedo pendiente: cuando pagues en OXXO, mándame aquí la foto del ticket.');
      if (conLink && !ventas.esperaPersona(lead) && (internacional.seEnredaPagando(text) || (medio && !directa && lead.intlPasos === medio))) return await this.decir(phone, internacional.textoAyudaPago());
      if (directa && !ventas.esAvisoPago(text)) return await this.enviarLinkGuiaIntl(phone, 'spei');
      if (medio && lead.intlPasos !== medio && internacional.metodosMx().includes(medio)) return await this.enviarLinkGuiaIntl(phone, medio);
      if (!conLink && internacional.pideCuentaMx(text)) return await this.enviarLinkGuiaIntl(phone);
    }
    // 27-dic: "Sí" a "¿Quieres ver primero una muestra gratis?" es para la muestra (antes salía el link de pago)
    if (!lead.muestraEnviada && ventas.ofrecioMuestraGratis((this.ultimoDelBot(phone) || {}).text || '') && ventas.aceptaMuestra(text)) return await this.enviarMuestraGuia(phone);
    if (ventas.esAvisoPago(text) || /\bya pague\b/.test(n)) return await this.decir(phone, internacional.textoAvisoPago(phone, internacional.guiaDe(phone)));
    // 30-dic, Perú: "Ya" a "¿Te paso los datos de pago?" es un sí (a "¿pudiste pagar?" no: ahí puede ser que ya pagó)
    if (ventas.esYaSi(text) && internacional.enPen(gi, phone) && !store.comprobantePendiente(phone) && !/¿Pudiste (hacer|abrir|pagar)/i.test(ultBot) && (ventas.ofreceDatosPago(ultBot) || /responde \*s[ií]\* y te env[ií]o|¿Te paso (los datos|tu link)/i.test(ultBot))) return await this.enviarLinkGuiaIntl(phone);
    if (ventas.esPedidoPago(text) || /^(si+|si quiero|si la quiero|dale|ok|okay|ok[iy]|okeo|listo|claro|quiero|la quiero|lo quiero|me interesa|de una|comprar)$/.test(n)) return await this.enviarLinkGuiaIntl(phone);
    return await this._responderConGemini(phone, text, this.getSettings(), 'guias');
  }

  async enviarLinkGuiaIntl(phone, medio = null) {
    if (this.esComprador(phone, 'guias')) return await this.atenderComprador(phone, 'enlace');
    const lead = store.getLead(phone) || {};
    const g = internacional.guiaDe(phone, lead);
    if (medio === 'yape' && g && internacional.enPen(g, phone) && yapeNequi.activo()) return await yapeNequi.enviar(phone, this, { guia: g.slug, pen: internacional.precioGuia(g, lead, phone) });
    // México con cuenta propia: sale la CLABE primero; el link queda para OXXO y tarjeta. Si Whop falla, queda la transferencia.
    const cuenta = internacional.enMxn(g, phone) && medio !== 'oxxo' ? internacional.cuentaMx(phone) : null;
    if (cuenta && store.comprobantePendiente(phone)) return await this.decir(phone, 'Ya tengo tu comprobante 🙌 Estamos confirmando que el pago haya entrado y apenas quede te llega tu guía por aquí. No tienes que enviar nada más.');
    const soloCuenta = (url) => ({ url, precio: internacional.precioGuia(g, lead, phone), moneda: 'MXN' });
    const conOxxo = internacional.enMxn(g, phone) && medio !== 'spei' && oxxoPagina.listo();
    const conYape = internacional.enPen(g, phone) && yapePagina.listo(); // Perú: Yape con un botón
    // 31-dic, Perú: el botón de Yape va primero (no pide DNI) y el link de dLocal Go queda de segunda opción (QR, código o banco). Si falla, sigue Whop como antes
    // y, si hay QR listos, el QR de Yape o Plin va directo en el chat (el link queda para tarjeta o banco)
    let dl = null, qr = null;
    if (internacional.enPen(g, phone) && dlocal.listo()) {
      try { qr = dlocal.tomarQr(phone, { guia: g.slug, pen: internacional.precioGuia(g, lead, phone), titulo: g.titulo }); } catch (e) { console.error('[DLOCAL] Sin QR:', e.message); }
      try { dl = await dlocal.crear(phone, { guia: g.slug, pen: internacional.precioGuia(g, lead, phone), titulo: g.titulo, nombre: ((store.obtenerConversacion(phone) || {}).perfil || {}).nombre || '' }); }
      catch (e) { console.error('[DLOCAL] Sin link, sigue Whop:', e.message); }
    }
    let link;
    try {
      link = dl && !conYape ? { ...soloCuenta(dl.url), moneda: 'PEN' } : cuenta && medio === 'spei' ? soloCuenta('') : await internacional.linkPagoGuia(phone, lead);
    } catch (e) {
      console.error(`[INTL] Sin link de pago de guía para +${phone}:`, e.message);
      if (cuenta || conOxxo) link = soloCuenta(null);
      else if (conYape || qr || dl) link = { ...soloCuenta(null), moneda: 'PEN' };
    }
    if (!link) {
      store.marcarAtendido(phone, false);
      return await this.decir(phone, `¡Perfecto! 🙌 En un momento te envío tu link de pago seguro por aquí.`);
    }
    store.saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', intlLinkAt: Date.now(), rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
    if (medio) store.saveLead(phone, { intlPasos: medio });
    const ox = conOxxo ? oxxoPagina.crear(phone, { guia: g.slug, mxn: link.precio, titulo: g.titulo, nombre: ((store.obtenerConversacion(phone) || {}).perfil || {}).nombre || '', whop: link.url || '' }) : null;
    if (qr && !(await this.enviarImagen(phone, dlocal.urlQr(qr), `Tu QR para pagar con *Yape* o *Plin* · S/ ${Number(link.precio).toFixed(2)}`))) qr = null;
    const yp = conYape && !qr ? yapePagina.crear(phone, { guia: g.slug, pen: link.precio, titulo: g.titulo, nombre: ((store.obtenerConversacion(phone) || {}).perfil || {}).nombre || '', whop: link.url || '' }) : null;
    const enPe = internacional.enPen(g, phone);
    const pp = (enPe ? ['yape', 'efectivo'].includes(medio) : medio) ? null : this.cobroPaypal(phone); // Perú: también si pide cuenta o Plin
    if (pp) store.saveLead(phone, { paypalAt: Date.now() });
    const corto = enPe && !qr && dl && qrPeru.activo(); // 1-ene (dueño): mensaje corto; el QR se pide escribiendo QR
    if (corto && !yp) await require('./tutorialYape').enviar(phone, this, link.precio); // 1-ene (dueño): imagen de 3 pasos para pagar con Yape en el link
    await this.decir(phone, corto ? qrPeru.textoPago(g, link.precio, yp ? yp.url : '', dl.url, medio, pp) : (qr ? internacional.textoQrPe(g, link.precio, qr, dl ? dl.url : link.url, medio, pp, !!dl) : dl && !yp ? internacional.textoDlocal(g, link.precio, dl.url, medio, pp) : internacional.textoLinkGuia(phone, g, link.precio, link.url, medio, pp ? pp.url : '', ox ? ox.url : '', yp ? yp.url : '', pp, dl ? dl.url : '')) + (pp && !cuenta && !enPe ? `\n\n🅿️ *Con PayPal:*\n👉 ${pp.url}\nTambién llega sola.` : '') +
      (cuenta ? '\n\n👇 *El número que sigue es la CLABE para tu transferencia.* Mantenlo oprimido, cópialo y pégalo en la app de tu banco:' : ''));
    if (cuenta) await this.decir(phone, cuenta.clabe); // sola, para copiarla con un toque
    // 30-dic, Perú: a quien pide "el número de Yape" le van 2 entregas reales, una sola vez (allá desconfían de un link)
    if ((yp || dl || qr) && medio === 'yape' && !lead.pruebasYapeAt) {
      store.saveLead(phone, { pruebasYapeAt: Date.now() });
      const salieron = process.env.TARJETAS_ACTIVAS !== '0' ? await this.enviarTarjetasEntrega(phone, 2) : 0;
      const tx = salieron ? '📦 Son entregas reales de estos días, de nuestro chat (sin datos de los clientes) 👆' : entregas.texto(3);
      if (tx) await this.decir(phone, tx);
    }
    if (lead.capiIcProducto !== 'guias') {
      store.saveLead(phone, { capiIcProducto: 'guias' });
      metaCapi.sendInitiateCheckout({ phone, value: link.precio, currency: link.moneda || 'USD', lead, producto: 'guias' }).catch(() => {});
    }
  }

  // Cobro de PayPal con el valor de este cliente: pesos mexicanos en México, dólares en los demás (PayPal no cobra en pesos colombianos)
  cobroPaypal(phone, lead = store.getLead(phone) || {}) {
    const producto = lead.producto;
    if (!paypal.listo() || !producto) return null;
    if (producto === 'guias') {
      const g = require('./guias/catalogo').get(lead.guia);
      if (!g) return null;
      const intl = internacional.esInternacional(phone, 'guias', lead);
      const cop = intl ? null : ventas.precioDe(lead);
      return paypal.crear(phone, { producto, guia: g.slug, titulo: `Guía ${g.titulo} (PDF)`, cop,
        ...(intl && internacional.enPen(g, phone) ? { monto: +(internacional.precioGuia(g, lead, phone) / internacional.pais(phone).porUsd).toFixed(2), moneda: 'USD' } : intl ? { monto: Number(internacional.precioGuia(g, lead, phone)), moneda: internacional.enMxn(g, phone) ? 'MXN' : 'USD' } : { monto: paypal.usdDe(cop), moneda: 'USD' }) });
    }
    if (lead.intl && internacional.esInternacional(phone, producto)) {
      const pl = lead.intlPlan && internacional.planes()[lead.intlPlan];
      return pl ? paypal.crear(phone, { producto, plan: pl.planAcceso, titulo: `Patrones PDF ${pl.nombre}`, monto: Number(internacional.precioPara(lead.intlPlan, lead)), moneda: 'USD' }) : null;
    }
    if (ventas.conPlanes(producto) && !lead.plan) return null;
    const cop = ventas.precioDe(lead);
    return paypal.crear(phone, { producto, plan: lead.plan || null, titulo: `${require('./productCatalog').infoProducto(producto).etiqueta || 'Material'} (PDF)`, cop, monto: paypal.usdDe(cop), moneda: 'USD' });
  }

  async enviarPaypal(phone) {
    const lead = store.getLead(phone) || {}, producto = lead.producto;
    const intl = internacional.esInternacional(phone, producto, lead);
    const c = this.cobroPaypal(phone, lead);
    if (!c) {
      store.saveLead(phone, { quierePaypal: true });
      if (intl && producto !== 'guias') return await this.enviarLinkIntl(phone, lead.intlPlan || null);
      const planes = ventas.conPlanes(producto) ? ventas.preciosPlanes(!!lead.descuentoPlanes, producto).map((p) => `• *${p.nombre || p.id}*: ${ventas.cop(p.valor)}`).join('\n') : '';
      return await this.decir(phone, `¡Claro que sí! 🙌 Puedes pagar con PayPal.${planes ? ` ¿Cuál plan quieres?\n\n${planes}` : ' ¿Te paso los datos?'}`);
    }
    store.saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', paypalAt: Date.now(), quierePaypal: false, rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
    if (lead.capiIcProducto !== producto) {
      store.saveLead(phone, { capiIcProducto: producto });
      metaCapi.sendInitiateCheckout({ phone, value: c.monto, currency: c.moneda, lead, producto }).catch(() => {});
    }
    return await this.decir(phone, `¡Claro que sí! 🙌 Con PayPal son *${c.texto}*${intl ? '' : ` (${ventas.cop(ventas.precioDe(lead))} pesos; PayPal cobra en dólares)`}, pago único.\n\n👉 ${c.url}\n\n` +
      `Apenas PayPal lo apruebe te llega tu compra por este chat, sin mandar captura.${intl ? '' : '\n\nSi PayPal no te deja pagar desde Colombia, escríbeme *cuentas* y te paso Nequi, Daviplata o Llave.'}`);
  }

  // ---------------------------------------------------------------- Guías PDF (src/guias/catalogo.js)
  // Primer mensaje: portada de la guía, qué trae, precio y botones (comprar / muestra gratis)
  async enviarPitchGuia(phone) {
    const cat = require('./guias/catalogo');
    const lead = store.getLead(phone) || {};
    const g = lead.guia && cat.get(lead.guia);
    if (!g) {
      store.saveLead(phone, { pitchPendiente: false, step: 'INICIO', status: 'INTERESADO', paused: false });
      return await this.decir(phone, '¡Hola! 🙌 ¿Qué guía te interesa? Escríbeme el tema y te cuento qué trae y el precio.');
    }
    const oferta = require('./guias/nichos').precioOferta(lead, g.slug);
    const precio = oferta || cat.precio(g);
    const tachado = oferta ? cat.precio(g) : Number(g.precioAntes) || 49900; // precio tachado de la tarjeta
    const nota = oferta ? ' 🎁 Es tu precio especial por ya ser cliente.' : '';
    store.setLeadPrecio(phone, precio);
    store.saveLead(phone, { precioProducto: 'guias' });
    if (cat.existe(g.slug, 'portada.jpg')) await this.enviarImagen(phone, `${ventas.host()}/guias/${g.slug}/portada.jpg`, `${g.icono || '📘'} ${g.titulo}`);
    // Como la competencia: 3 páginas de muestra de una, en imagen, sin esperar a que las pidan
    const paginas = [1, 2, 3].filter((i) => cat.existe(g.slug, `pagina${i}.jpg`));
    for (const i of paginas) await this.enviarImagen(phone, `${ventas.host()}/guias/${g.slug}/pagina${i}.jpg`, i === paginas[0] ? '📖 Páginas de muestra 👇' : '');
    if (paginas.length) store.saveLead(phone, { paginasMuestra: true });
    if (internacional.esInternacional(phone, 'guias', lead)) {
      const pa = internacional.pais(phone);
      const lf = store.getLead(phone) || lead;
      const ti = internacional.textoPitchGuia(phone, g, lf), bi = internacional.botonesGuia(g, lf, phone);
      await waService.sendButtons(phone, ti, bi);
      store.agregarMensaje(phone, { from: 'bot', text: `${ti}\n[Botones: ${bi.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
      return store.saveLead(phone, { status: 'INTERESADO', step: 'BOTONES_ENVIADOS', producto: 'guias', pitchPendiente: false, intl: true, pais: pa && pa.codigo });
    }
    // 16-dic, prueba mitad y mitad: al grupo "prueba" le llega la muestra en PDF de una, sin pedirla
    if (!paginas.length && ventas.grupoPrueba(phone) === 'prueba' && !lead.muestraEnviada && cat.existe(g.slug, 'muestra.pdf')) {
      store.saveLead(phone, { abMuestra: 'prueba' });
      const ok = await this.enviarDocumento(phone, { url: `${ventas.host()}/guias/${g.slug}/muestra.pdf`, nombre: `Muestra - ${g.titulo}.pdf`.replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, ''), caption: '🎁 Muestra gratis: portada y primeras fichas' });
      if (ok) {
        store.saveLead(phone, { muestraEnviada: true, muestraEnviadaAt: Date.now(), muestraAuto: true });
        await this.enviarIndice(phone);
        const un = (g.unidades || []).slice(0, 8).map((u) => `✓ ${u}`).join('\n');
        const tx = `¡Hola! 🙌 Arriba te dejé *gratis* una muestra de la guía *${g.titulo}*${cat.tamano(g) ? ` (${cat.tamano(g)})` : ''} 👆 ábrela y mira cómo viene.\n\n` +
          (un ? `📚 *La guía completa trae:*\n${un}\n\n` : '') +
          `💰 ${tachado > precio ? `~${ventas.cop(tachado)}~ ` : ''}*${ventas.cop(precio)}* pago único.${nota} Te llega al instante en PDF por este chat.\n\n¿La quieres completa? ${g.icono || '📘'}`;
        const bt = [{ id: 'comprar', title: '✅ Sí, la quiero' }];
        await waService.sendButtons(phone, tx, bt);
        store.agregarMensaje(phone, { from: 'bot', text: `${tx}\n[Botones: ${bt.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
        store.saveLead(phone, { status: 'INTERESADO', step: 'MUESTRA_ENVIADA', producto: 'guias', pitchPendiente: false, rescate: { tipo: 'muestra', at: Date.now(), enviado: false } });
        return await this.audioMuestra(phone);
      }
    } else if (!paginas.length && !lead.abMuestra) store.saveLead(phone, { abMuestra: 'control' });
    const unidades = (g.unidades || []).slice(0, 8).map((u) => `✓ ${u}`).join('\n');
    const texto = `¡Hola! 🙌 Esta es la guía *${g.titulo}*${cat.tamano(g) ? ` (${cat.tamano(g)})` : ''}.\n\n` +
      `Cada tema en una ficha ilustrada: paso a paso, dato clave, error común y aplicación práctica.\n\n` +
      (unidades ? `📚 *Qué trae:*\n${unidades}\n\n` : '') +
      `💰 ${tachado > precio ? `~${ventas.cop(tachado)}~ ` : ''}*${ventas.cop(precio)}* pago único.${nota} Te llega al instante en PDF por este chat.\n\n` +
      (paginas.length ? `👆 Así vienen ${g.fichas ? `las ${g.fichas} fichas` : 'todas las fichas'}. ¿La quieres?` : '¿Quieres ver primero una muestra gratis? 🎁');
    const botones = paginas.length
      ? [{ id: 'comprar', title: '✅ Sí, la quiero' }, { id: 'muestra', title: '📄 Ver más páginas' }]
      : [{ id: 'comprar', title: `💳 Comprar ${ventas.cop(precio)}` }, { id: 'muestra', title: '🎁 Muestra gratis' }];
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    store.saveLead(phone, { status: 'INTERESADO', step: 'BOTONES_ENVIADOS', producto: 'guias', pitchPendiente: false });
  }

  // Muestra gratis: PDF con la portada y las primeras fichas
  async enviarMuestraGuia(phone, opciones = {}) {
    const cat = require('./guias/catalogo');
    const lead = store.getLead(phone) || {};
    const g = lead.guia && cat.get(lead.guia);
    if (!g || !cat.existe(g.slug, 'muestra.pdf')) return await this.enviarPitchGuia(phone);
    const ok = await this.enviarDocumento(phone, { url: `${ventas.host()}/guias/${g.slug}/muestra.pdf`, nombre: `Muestra - ${g.titulo}.pdf`.replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, ''), caption: '🎁 Muestra gratis' });
    // Solo queda como enviada si de verdad salió (PDF o enlace); si no, el cliente puede volver a pedirla
    if (!ok) return await this.decir(phone, 'No pude enviarte la muestra en este momento 🙏 Escríbeme *Muestra* en un minuto y te la mando.');
    store.saveLead(phone, { muestraEnviada: true, muestraEnviadaAt: Date.now(), step: 'MUESTRA_ENVIADA' });
    await this.enviarIndice(phone);
    if (opciones.sinTexto) return ok;
    if (internacional.esInternacional(phone, 'guias')) return await this.decir(phone, internacional.textoDespuesMuestraGuia(phone, g, store.getLead(phone) || {}));
    const rM = await this.decir(phone, `Ahí tienes la muestra 👆 con la portada y las primeras fichas.\n\nLa guía completa trae ${cat.tamano(g) || 'todas las fichas'} así, por *${ventas.cop(ventas.precioDe(store.getLead(phone)))}*. ¿Te paso los datos de pago? ${g.icono || '📘'}`);
    await this.audioMuestra(phone);
    return rM;
  }

  // 27-dic (dueño, idea tomada de AprendIA): el índice completo de la guía como imagen. Sale una vez con la muestra, y otra vez si lo pide
  async enviarIndice(phone, { pedido = false } = {}) {
    const cat = require('./guias/catalogo');
    const lead = store.getLead(phone) || {};
    const g = lead.guia && cat.get(lead.guia);
    if (!g || (!pedido && lead.indiceEnviado === g.slug) || !cat.existe(g.slug, 'indice.jpg')) return false;
    const temas = g.fichas ? `los ${g.fichas} temas` : 'todos los temas';
    const ok = await this.enviarImagen(phone, `${ventas.host()}/guias/${g.slug}/indice.jpg`, `📑 Este es el *índice completo*: ${temas} que trae la guía.${pedido ? '' : ' ¿Cuál te interesa más?'}`);
    if (ok) store.saveLead(phone, { indiceEnviado: g.slug, indiceAt: Date.now() });
    return ok;
  }

  // Después del índice que pidió: precio y el siguiente paso (muestra, datos de pago o el comprobante)
  textoTrasIndice(phone) {
    const cat = require('./guias/catalogo');
    const lead = store.getLead(phone) || {}, g = cat.get(lead.guia);
    const intl = internacional.esInternacional(phone, 'guias', lead);
    const monto = intl ? internacional.montoTexto(g, phone, internacional.precioGuia(g, lead, phone)) : `*${ventas.cop(ventas.precioDe(lead))}*`;
    const medio = intl && !(internacional.enMxn(g, phone) && internacional.cuentaMx()) ? 'el link de pago' : 'los datos de pago';
    const cierre = lead.status === 'ESPERA_PAGO' ? 'Cuando hagas el pago, te llega completa por este chat.'
      : lead.muestraEnviada ? `¿Te paso ${medio}?` : '¿Quieres ver primero una muestra gratis? 🎁';
    return `Ahí ves todo lo que trae 👆 ${cat.tamano(g) ? `Son ${cat.tamano(g)}: cada` : 'Cada'} tema viene en una ficha ilustrada con el paso a paso.\n\nVale ${monto}, pago único, y te llega en PDF por este chat. ${cierre} ${g.icono || '📘'}`;
  }

  // 27-dic: una sola vez por cliente; después se le recuerda que ya la tiene
  async enviarUnidadGratis(phone) {
    const lead = store.getLead(phone) || {};
    const u = unidadGratis.de(lead);
    const intl = internacional.esInternacional(phone, 'guias', lead);
    const monto = intl ? internacional.montoTexto(u.g, phone, internacional.precioGuia(u.g, lead, phone)) : `*${ventas.cop(ventas.precioDe(lead))}*`;
    if (lead.unidadEnviada) {
      if (lead.unidadGuia !== lead.guia) return await this.responderDesconfianza(phone, 'guias');
      return await this.decir(phone, unidadGratis.textoYaEnviada(u, monto, !intl && !!ventas.linkPago('guias')));
    }
    await this.decir(phone, unidadGratis.textoIntro());
    const ok = await this.enviarDocumento(phone, { url: `${ventas.host()}/guias/${u.g.slug}/${u.archivo}`, nombre: `Unidad gratis - ${u.titulo || u.g.titulo}.pdf`.replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, ''), caption: '🎁 Unidad completa, gratis' });
    if (!ok) return await this.decir(phone, 'No pude enviarte el archivo en este momento 🙏 Escríbeme *mándame primero* en un minuto y te lo mando.');
    // Si ya recibió casi todos los seguimientos, la pregunta "¿te sirvió?" sale a los ~45 min; si no, la hace el siguiente seguimiento
    const pregunta = (lead.seguimientosEnviados || 0) >= 2 ? { rescate: { tipo: 'unidad', at: Date.now() + 30 * 60e3, enviado: false }, rescateEnviadoAt: null } : { rescate: null };
    store.saveLead(phone, { unidadEnviada: Date.now(), unidadGuia: lead.guia, muestraEnviada: true, muestraEnviadaAt: Date.now(), step: 'MUESTRA_ENVIADA', status: 'INTERESADO', ...pregunta });
    if (process.env.TARJETAS_ACTIVAS !== '0') await this.enviarTarjetasEntrega(phone, 2);
    return await this.decir(phone, unidadGratis.textoFinal(u, monto));
  }

  textoContraEntrega(yaLaTiene) {
    return yaLaTiene
      ? `Es un material digital en PDF, así que no hay envío físico ni contra entrega 🙌 Ya lo tienes completo aquí arriba en el chat 👆 Si algo no te abre, me escribes y te ayudo.`
      : `Es un material digital en PDF, no un libro impreso, así que no hay envío físico ni contra entrega 🙌 Te llega al instante por este chat apenas confirmamos tu pago, y lo puedes leer en el celular o imprimirlo. ¿Te paso los datos de pago?`;
  }

  // 19-dic: las páginas de la muestra como imágenes (para celulares que no abren PDF). Devuelve false si la guía no las tiene o no salieron
  async enviarMuestraImagenes(phone) {
    const cat = require('./guias/catalogo');
    const lead = store.getLead(phone) || {};
    const g = lead.guia && cat.get(lead.guia);
    const vistas = g ? [1, 2, 3].filter((i) => cat.existe(g.slug, `vista${i}.jpg`)) : [];
    let ok = 0;
    for (const i of vistas) if (await this.enviarImagen(phone, `${ventas.host()}/guias/${g.slug}/vista${i}.jpg`, i === vistas[0] ? '📖 Páginas de la muestra' : '')) ok++;
    if (!ok) return false;
    store.saveLead(phone, { muestraEnviada: true, muestraReenviada: true, muestraImagenes: true, muestraEnviadaAt: Date.now(), step: 'MUESTRA_ENVIADA' });
    await this.enviarIndice(phone);
    if (internacional.esInternacional(phone, 'guias')) await this.decir(phone, internacional.textoDespuesMuestraGuia(phone, g, store.getLead(phone) || {}));
    else await this.decir(phone, `Ahí te van las páginas en imágenes 👆 así no tienes que abrir ningún archivo.\n\nLa guía completa trae ${cat.tamano(g) || 'todas las fichas'} así, en PDF, por *${ventas.cop(ventas.precioDe(store.getLead(phone)))}*. ¿Te paso los datos de pago? ${g.icono || '📘'}`);
    return true;
  }

  async sendMainPitch(phone, settings, _precio, producto = 'helados') {
    if (producto === 'guias') return await this.enviarPitchGuia(phone);
    const img = ventas.imagenes(producto);
    if (img.catalogo) await this.enviarImagen(phone, img.catalogo);
    const lead = store.getLead(phone) || {};
    const texto = ventas.textoPitch(producto, lead);
    const botones = ventas.botonesPitch(producto, lead);
    // Botones: comprar ya o ver la muestra (o los planes de moldes). Si Meta no los acepta, sendButtons manda el texto con las opciones
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    const planesVisibles = ['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto);
    store.saveLead(phone, { status: 'INTERESADO', step: planesVisibles ? 'PLANES_ENVIADOS' : 'BOTONES_ENVIADOS', producto, pitchPendiente: false });
  }

  // Kits: primer mensaje corto (gancho + regalo), sin precios
  async enviarGanchoKit(phone, producto, conPrecio = false) {
    const img = ventas.imagenes(producto);
    if (img.catalogo) await this.enviarImagen(phone, img.catalogo);
    const desde = conPrecio ? Math.min(...ventas.preciosPlanes(false, producto).map((x) => Number(x.valor) || Infinity)) : 0;
    const texto = kits.textoGancho(producto, Number.isFinite(desde) ? desde : 0, store.getLead(phone));
    const botones = kits.botonesGancho();
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    store.saveLead(phone, { status: 'INTERESADO', step: 'GANCHO_ENVIADO', producto, pitchPendiente: false, ganchoAt: Date.now() });
  }

  // Kits: los planes con precios (el pitch completo de siempre), cuando los pide
  async enviarPlanesKit(phone, producto) {
    const lead = store.getLead(phone) || {};
    const texto = ventas.textoPitch(producto, lead);
    const botones = ventas.botonesPitch(producto, lead);
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    store.saveLead(phone, { step: 'PLANES_ENVIADOS' });
    // 16-dic, prueba mitad y mitad: quien pide precios sin haber visto la muestra recibe la oferta con una sola pregunta
    const i = kits.info(producto, lead);
    if (i.soloNombre && !lead.muestraEnviada && !lead.muestraDatos) {
      if (ventas.grupoPrueba(phone) !== 'prueba') return store.saveLead(phone, { abPrecios: 'control' });
      await this.decir(phone, `Antes de decidir, te armo *gratis* tu ${i.regalo} con el nombre de tu negocio ${i.emoji}\n\n¿Cómo se llama tu negocio?`);
      store.saveLead(phone, { abPrecios: 'prueba', step: 'ESPERA_DATOS_MUESTRA', muestraReintento: false, muestraPidioNit: false, muestraSinNit: false, muestraOfrecidaAt: Date.now(),
        rescate: { tipo: 'pide_datos', at: Date.now(), enviado: false } });
    }
  }

  // Kits: genera la muestra con los datos que escribió en el chat y se la envía en PDF por WhatsApp
  async enviarMuestraChat(phone, producto, datos, opciones = {}) {
    const lead = store.getLead(phone) || {};
    const { url, nombre } = kits.crearEnlace(ventas.host(), producto, datos);
    const ok = await this.enviarDocumento(phone, { url, nombre, caption: `${kits.info(producto, lead).regalo} · ${datos.nombre}` });
    if (!ok) {
      // Si WhatsApp no aceptó el documento, la vista previa web de siempre
      return await this.enviarMuestra(phone, producto, { web: true, reenvio: true });
    }
    store.saveLead(phone, { ...(opciones.reenvio ? {} : { noLeSirve: null }), muestraDatos: datos, muestraChat: true, muestraChatAt: Date.now(), muestraEnviada: true, step: 'MUESTRA_ENVIADA',
      status: lead.status === 'ESPERA_PAGO' ? lead.status : 'INTERESADO', rescate: { tipo: 'muestra', at: Date.now(), enviado: false } });
    if (opciones.reenvio) return await this.decir(phone, `Te la reenvío 👆 Si te gusta, responde *1* o *2* y te armo el paquete completo con estos mismos datos.`);
    const conDescuento = ventas.precioDe(lead) < ventas.precioNormal(producto, lead.plan);
    const rK = await this.decir(phone, kits.textoDespuesMuestraChat(producto, datos, ventas.preciosPlanes(conDescuento, producto)));
    await this.audioMuestra(phone);
    return rK;
  }

  // Planillas de Sanidad ya llenas, de ejemplo, con el nombre del negocio si ya lo dio. comprador = sin precios.
  async enviarEjemploLleno(phone, { comprador = false, faltaNombre = false } = {}) {
    const lead = store.getLead(phone) || {};
    const m = lead.muestraDatos || {};
    const { url, nombre } = kits.crearEnlace(ventas.host(), 'sanidad', { nombre: m.nombre || 'Tu Negocio', nit: m.nit, ejemplo: true });
    const ok = await this.enviarDocumento(phone, { url, nombre, caption: 'Ejemplo de planillas ya llenas' });
    if (!ok) return null;
    const como = 'Mira 👆 Así se llenan: cada día escribes la fecha, lo que mediste o recibiste y tu firma. En la hoja de temperaturas, por ejemplo, anotas lo que marca el termómetro en la mañana y en la tarde, y si algo sale mal escribes qué hiciste. Los datos de ese PDF son inventados, es solo para que veas cómo queda.';
    if (comprador) return await this.decir(phone, `${como}\n\nSi te queda duda con alguna planilla, dime cuál y te explico 🙌`);
    if (faltaNombre) return await this.decir(phone, `${como}\n\nSi quieres la tuya gratis, con los datos de tu negocio, escríbeme solo el *nombre de tu negocio* 🙌`);
    const pp = ventas.preciosPlanes(ventas.precioDe(lead) < ventas.precioNormal('sanidad', lead.plan), 'sanidad');
    const vale = (id) => ventas.cop((pp.find((x) => x.id === id) || {}).valor || ventas.precioNormal('sanidad', id));
    return await this.decir(phone, `${como}\n\n📋 *Plan Personalizado* (*${vale('personalizado')}*): las 10 planillas con los datos de tu negocio, para que tú las llenes día a día.\n🔑 *Plan Llave en Mano* (*${vale('llave')}*): además te las dejamos armadas por 4 meses.\n\n¿Te quedó alguna duda?`);
  }

  // Muestra los planes de moldes (por ejemplo, desde el enfoque Taller Master o el botón "Ver los 3 planes")
  async mostrarPlanes(phone) {
    store.saveLead(phone, { enfoqueMaster: false, plan: null, mostrarTresPlanes: true });
    const lead = store.getLead(phone) || {};
    const texto = ventas.textoPlanes(lead), botones = ventas.botonesPitch('moldes', lead);
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ${botones.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
    store.saveLead(phone, { step: 'PLANES_ENVIADOS' });
  }

  // Eligió un plan de moldes: se le pasan las cuentas por el valor del plan (con descuento si ya se lo ofrecimos)
  async elegirPlan(phone, plan, producto = 'moldes') {
    const lead = store.getLead(phone) || {};
    const ofrecioMenos = lead.precioOfrecido && (!lead.precioProducto || lead.precioProducto === producto) && lead.precioOfrecido < ventas.precioNormal(producto, lead.plan);
    const precio = lead.descuentoPlanes || ofrecioMenos ? ventas.precioDescuento(producto, plan) : ventas.precioNormal(producto, plan);
    store.saveLead(phone, { plan, precioOfrecido: precio, precioProducto: producto });
    return await this.sendPaymentDetails(phone, this.getSettings(), precio, { planElegido: true });
  }

  // Comprador de moldes que pide un plan mayor: se le cobra la diferencia y se sube su acceso
  async ofrecerUpgrade(phone, text) {
    const actual = (accesos.completoDe(phone, 'moldes') || {}).plan || 'basico';
    const n = ventas.normalizar(text);
    const pideSubir = /\b(mejorar|mejora|subir|pasar|cambiar|upgrade|ampliar|actualizar)\b/.test(n) || /quiero mejorar mi plan/.test(n);
    let destino = planes.elegido(text);
    if (!destino && pideSubir) destino = [...planes.disponibles()].reverse()[0];
    if (!destino || !planes.activo(destino) || planes.rango(destino) <= planes.rango(actual)) return null;
    const dif = ventas.precioNormal('moldes', destino) - ventas.precioNormal('moldes', actual);
    const info = planes.info(destino);
    store.saveLead(phone, { esperaUpgrade: destino, montoUpgrade: dif });
    await this.decir(phone, `¡Claro! 🙌 Para pasar al *${info.nombre}* (${info.moldes.toLocaleString('es-CO')} moldes en total) solo pagas la diferencia: *${ventas.cop(dif)}*.\n\n` +
      `${ventas.cuentas(this.getSettings())}\n\n_Toca el número para copiarlo._\n\nEnvíame la captura del comprobante y se desbloquea en tu mismo enlace 🧵`);
    return true;
  }

  async sendPaymentDetails(phone, settings, precio, { planElegido = false } = {}) {
    if (this.esComprador(phone)) return await this.atenderComprador(phone, 'enlace');
    let lead = store.getLead(phone) || {};
    // 27-dic: si en el chat ya quedaron en un plan, las cuentas salen de ese plan y con el precio que se le dijo
    const acordado = !planElegido && kits.esKit(lead.producto) ? ventas.planAcordado(store.obtenerConversacion(phone).messages, lead.producto) : null;
    if (acordado && acordado.plan !== lead.plan) {
      store.saveLead(phone, { plan: acordado.plan, precioOfrecido: acordado.valor, precioProducto: lead.producto });
      lead = store.getLead(phone); precio = acordado.valor;
    }
    if (lead.producto === 'guias' && internacional.esInternacional(phone, 'guias', lead)) return await this.enviarLinkGuiaIntl(phone);
    if (lead.intl && internacional.esInternacional(phone, lead.producto)) return await this.enviarLinkIntl(phone, lead.intlPlan || null);
    const co = combo.activo(lead);
    const monto = co ? co.precio : Number(String(precio).replace(/\D/g, '')) || ventas.precioDe(lead);
    const sinPlan = ventas.conPlanes(lead.producto) && !lead.plan;
    let textoPago = ventas.textoPago(lead.producto || 'helados', settings, monto, { ofrecerMuestra: !lead.muestraEnviada, plan: lead.plan, guia: lead.guia,
      planes: sinPlan ? ventas.preciosPlanes(!!lead.descuentoPlanes || monto < ventas.precioNormal(lead.producto, lead.plan), lead.producto) : null });
    if (co) textoPago = combo.textoOferta(co, ventas.cuentas(settings));
    // Link de pago con tarjeta/PSE (Wompi, Bold, Mercado Pago...) si está configurado en Render
    const linkPago = ventas.linkPago(lead.producto, lead.plan);
    // 16-dic (dueño): solo se avisa que hay tarjeta/PSE; el link se manda si el cliente lo pide
    // 27-dic (dueño): también PayPal
    const conPaypal = paypal.listo() && !lead.esperaUpgrade && !lead.esperaUpsell;
    if (linkPago) textoPago += conPaypal
      ? `\n\n💳 También recibimos *tarjeta de crédito, débito, PSE o PayPal*: si lo prefieres, escríbeme *tarjeta* o *PayPal* y te paso el link.`
      : `\n\n💳 También recibimos *tarjeta de crédito, débito o PSE*: si lo prefieres, escríbeme *tarjeta* y te paso el link.`;
    if (conPaypal && lead.quierePaypal && !sinPlan) return await this.enviarPaypal(phone);
    await this.decir(phone, textoPago);
    // QR de Nequi / Bre-B: se manda una sola vez por cliente, justo después de las cuentas
    const qr = ventas.qrPagoUrl();
    if (qr && !lead.qrPagoEnviado) {
      try {
        const pie = '📲 ¿Más fácil con QR? Guarda esta imagen y en Nequi toca *$ → Código QR → Escanear → Imagen*, elige el QR, pon el valor y paga.';
        await waService.sendImage(phone, qr, pie);
        store.agregarMensaje(phone, { from: 'bot', text: `🖼️ [Imagen] QR de pago\n${pie}` });
        store.saveLead(phone, { qrPagoEnviado: true });
      } catch (e) { console.error(`[FLOW] No se pudo enviar el QR a +${phone}:`, e.message); }
    }
    store.saveLead(phone, { status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', precioOfrecido: ventas.precioDe(lead) === monto ? monto : (lead.precioOfrecido || monto), precioProducto: lead.producto || null,
      rescate: { tipo: 'datos', at: Date.now(), enviado: false } });
    // Disparar InitiateCheckout a Meta CAPI (máx. 1 vez por producto) para alimentar campañas de Ventas CAPI
    if (lead.capiIcProducto !== (lead.producto || 'helados')) {
      store.saveLead(phone, { capiIcProducto: lead.producto || 'helados' });
      metaCapi.sendInitiateCheckout({ phone, value: monto, lead, producto: lead.producto || 'helados' }).catch(() => {});
    }
    // El pedido solo se crea cuando el cliente envía el comprobante (handleImageMessage).
  }

  // Descarga la imagen de Meta y la guarda en el disco del bot para verla en el panel.
  async descargarYGuardarImagen(phone, imageObj) {
    try {
      if (!imageObj || !imageObj.id) return { url: null, buffer: null };
      const media = await waService.downloadMedia(imageObj.id);
      const url = store.guardarMedia(phone, media.buffer, media.mimeType);
      return { url, buffer: media.buffer, mimeType: media.mimeType };
    } catch (e) {
      console.error(`[FLOW] No se pudo guardar la imagen de +${phone}:`, e.message);
      return { url: null, buffer: null, error: e.message };
    }
  }

  // 29-dic: el primer mensaje del cliente es una foto (su logo, un pantallazo). Se guarda el anuncio por el que llegó y se dice si
  // ya se sabe qué producto quiere ('conocido') o hay que preguntárselo ('sin_definir'). null = no es el primer mensaje.
  // Antes el bot lo tomaba por el producto por defecto y le hablaba de un comprobante y del Mega Pack de moldes.
  fotoDeEntrada(phone, message, pie = '') {
    const previos = (store.obtenerConversacion(phone) || {}).messages || [];
    const antes = store.getLead(phone) || {};
    const anuncio = !!(message && message.referral);
    if (previos.length ? !anuncio || previos.some((m) => m.from !== 'cliente') : !anuncio && antes.producto) return null;
    if (store.pedidosDeTelefono(phone).length) return null;
    const otroPais = internacional.activo() && internacional.pais(phone) && !internacional.paisConGuias(phone);
    if (otroPais && !anuncio) return null; // sin guías en su país: sigue como antes (moldes)
    this.detectarProducto(phone, String(pie || '').trim(), message);
    const l = store.getLead(phone) || {};
    return l.producto && l.metodoDeteccion && l.metodoDeteccion !== 'DEFAULT' ? 'conocido' : otroPais ? null : 'sin_definir';
  }

  async handleImageMessage(phone, imageObj, img = null, primera = null) {
    const settings = this.getSettings();
    if (primera === 'conocido') store.saveLead(phone, { pitchPendiente: true });
    const leadImg = store.getLead(phone) || {};

    // Quien ya compró no genera una compra nueva por mandar otra imagen (salvo que esté pagando el Upsell): se le recuerda su enlace
    // y el operador la revisa en el panel (puede ser un problema de descarga o un pago de otra cosa).
    // Aporte voluntario: cada comprobante cuenta como un aporte (puede aportar más de una vez)
    const enAporte = aporte.esAporte(leadImg, phone) && leadImg.aporteEntregadoAt;
    // 28-dic: pagó su guía incompleta y manda el comprobante de lo que faltaba
    if (saldoGuia.abierto(leadImg)) {
      const r = await this.recibirSaldoGuia(phone, imageObj, img);
      if (r) return r;
    }
    if (this.esComprador(phone) && !leadImg.esperaUpsell && !leadImg.esperaUpgrade && !enAporte) {
      store.marcarAtendido(phone, false);
      return await this.atenderComprador(phone, 'enlace');
    }

    if (internacional.esInternacional(phone, leadImg.producto || 'moldes') && (leadImg.intl || !leadImg.producto || leadImg.producto === 'moldes') && !leadImg.esperaUpsell && !leadImg.esperaProducto && primera !== 'sin_definir') {
      if (primera === 'conocido') return await this.handleTextMessage(phone, String((imageObj && imageObj.caption) || '').trim() || 'Hola, quiero más información');
      store.marcarAtendido(phone, false);
      // 27-dic: México, transferencia a la cuenta propia: si cuadra se entrega solo; si no, queda en "Pagos por verificar"
      if (internacional.enMxn(internacional.guiaDe(phone, leadImg), phone) && internacional.cuentaMx()) {
        let buf = img && img.buffer ? img.buffer : null;
        try { if (!buf && imageObj && imageObj.id) buf = (await waService.downloadMedia(imageObj.id)).buffer; } catch (e) { console.error('[SPEI] No se pudo bajar el comprobante:', e.message); }
        const r = await internacional.recibirComprobanteMx(phone, buf, { mimeType: (img && img.mimeType) || 'image/jpeg', url: img && img.url });
        if (r && r.oxxo) return await require('./oxxo').entregarYa(r.oxxo, this);
        if (r && r.pedidoId) {
          store.aprobarPedido(r.pedidoId, { reference: r.ref, aprobadoPor: 'ia_spei_auto' });
          return await this.enviarEntregaProducto(phone, settings, { pedidoId: r.pedidoId, producto: 'guias' });
        }
        if (r) return await this.decir(phone, r);
      }
      if (dlocal.pendiente(phone) && await dlocal.revisar(phone, this)) return;
      // 1-ene, Perú: captura del envío de Yape a nuestro Nequi
      if (yapeNequi.vigente(leadImg)) {
        let buf = img && img.buffer ? img.buffer : null;
        try { if (!buf && imageObj && imageObj.id) buf = (await waService.downloadMedia(imageObj.id)).buffer; } catch (e) { console.error('[YAPE→NEQUI] No se pudo bajar el comprobante:', e.message); }
        const r = await yapeNequi.recibir(phone, buf, { mimeType: (img && img.mimeType) || 'image/jpeg', url: img && img.url });
        if (r && r.pedidoId) {
          store.aprobarPedido(r.pedidoId, { reference: r.ref, aprobadoPor: 'ia_yape_nequi' });
          return await this.enviarEntregaProducto(phone, settings, { pedidoId: r.pedidoId, producto: 'guias' });
        }
        if (r) return await this.decir(phone, r);
      }
      if (dlocal.pendiente(phone)) {
        return await this.decir(phone, '¡Recibido! 🙌 Si es la captura de tu pago, ya lo estoy confirmando. Apenas entre te llega tu guía en PDF a este chat, no tienes que enviar nada más.');
      }
      return await this.decir(phone, internacional.textoImagen(phone, internacional.guiaDe(phone, leadImg)));
    }

    await this.decir(phone, `🔍 Recibí tu imagen, dame unos segundos para revisarla...`);

    try {
      // 1. Descargar imagen desde Meta WhatsApp Cloud API
      let buffer = img && img.buffer ? img.buffer : null;
      const comprobanteUrl = img && img.url ? img.url : null;
      if (!buffer && imageObj.id) {
        const media = await waService.downloadMedia(imageObj.id);
        buffer = media.buffer;
      }

      // 2. Ejecutar análisis OCR con IA
      let ocrResult = { isValid: false };
      const lead = store.getLead(phone) || {};
      // Mínimo aceptado: $5.000 si está pagando el Upsell, o el menor precio que se le ofreció
      const minEsperado = aporte.esAporte(lead, phone) && !lead.esperaUpgrade ? 1000 : lead.esperaUpsell ? 5000 : lead.esperaUpgrade ? (lead.montoUpgrade || 5000) : combo.activo(lead) ? ventas.precioDe(lead) : Math.min(ventas.precioDe(lead), ventas.precioNormal(lead.producto));
      if (buffer) {
        ocrResult = await ocrValidator.validateReceipt(buffer, {
          mimeType: img && img.mimeType ? img.mimeType : 'image/jpeg',
          minAmount: minEsperado,
          recipientKeyword: settings.nequiTitular
        });
      }

      // 3. Evaluar resultado del OCR y cruzar contra el Libro Mayor Bancario (Antifraude)
      const cleanRef = ocrResult.reference || null;
      const cleanAmount = ocrResult.amount || ventas.precioDe(lead);
      const bankName = ocrResult.bank || 'NEQUI';

      // Reenvía el comprobante de una compra que ya tiene (por ejemplo, la de moldes para pagar muebles): no se entrega
      const compraVieja = cleanRef && store.pedidosDeTelefono(phone).find((p) => (p.status === 'VERIFICADO' || p.status === 'ENTREGADO') && p.reference && String(p.reference).toUpperCase() === String(cleanRef).toUpperCase());
      if (compraVieja && lead.esperaUpsell) {
        return await this.decir(phone, `Ese comprobante es el de tu compra del Mega Pack de Moldes ✅ Para el pack Emprende Dulce envíame la captura de la nueva transferencia de *$5.000*.`);
      }
      if (compraVieja) {
        return await this.decir(phone, `Ese comprobante es el de una compra que ya tienes ✅ Para el ${ventas.infoPack(lead.producto).nombre} envíame la captura de la nueva transferencia de *${ventas.cop(ventas.precioDe(lead))}*.`);
      }

      console.log(`[FLOW VERIFY] Evaluando comprobante de +${phone}: Ref=${cleanRef}, Monto=${cleanAmount}, Banco=${bankName}`);
      const verification = paymentVerifier.verifyPayment({
        reference: cleanRef,
        amount: cleanAmount,
        bank: bankName
      }, phone);

      // CASO A: DETECCIÓN DE FRAUDE (Comprobante ya utilizado en otra compra)
      if (verification.fraud) {
        console.warn(`[FLOW ALERT] 🚨 Fraude detectado para +${phone}: ${verification.message}`);
        const pedido = store.crearPedido(phone, {
          amount: cleanAmount,
          reference: cleanRef,
          status: 'RECHAZADO',
          ocrData: ocrResult,
          comprobanteUrl,
          motivoRechazo: verification.message
        });

        const fraudMsg =
          `⚠️ *Aviso de Seguridad Bancaria*\n\n` +
          `Hemos detectado que el número de comprobante *${cleanRef}* ya fue registrado anteriormente en nuestro sistema.\n\n` +
          `Para proteger a nuestra comunidad, no se permite el reuso de comprobantes. Si consideras que se trata de un error de tu banco, por favor escribe un mensaje para que un asesor humano lo valide manualmente 🙌`;

        await waService.sendTextMessage(phone, fraudMsg);
        store.agregarMensaje(phone, { from: 'bot', text: fraudMsg, type: 'text' });
        return;
      }

      // CASO B: ACREDITADO Y VERIFICADO EN EL LIBRO MAYOR BANCARIO
      if (verification.verified) {
        console.log(`[FLOW SUCCESS] ✅ Pago verificado contra banco (${verification.method}) para +${phone}`);
        const prodEntrega = leadImg.esperaUpsell ? 'upsell_helados' : (leadImg.producto || 'moldes');
        const pedido = store.crearPedido(phone, {
          amount: verification.amount || cleanAmount,
          reference: verification.reference || cleanRef || 'BANCO-OK',
          status: 'VERIFICADO',
          ocrData: ocrResult,
          comprobanteUrl,
          bankTxId: verification.transaction?.id,
          aprobadoPor: `banco_${verification.bank.toLowerCase()}`,
          producto: prodEntrega
        });
        store.aprobarPedido(pedido.id, {
          reference: verification.reference || cleanRef,
          aprobadoPor: `banco_${verification.bank.toLowerCase()}`
        });

        if (leadImg.esperaUpsell) {
          store.saveLead(phone, { esperaUpsell: false, esperaRespuestaUpsell: false });
          await this.enviarEntregaProducto(phone, settings, { producto: 'helados', pedidoId: pedido.id });
        } else {
          await this.enviarEntregaProducto(phone, settings);
        }
        return;
      }

      // CASO C: MODELO A (AUTO-ENTREGA POR IA ESTILO LEONA)
      // Si el modo Leona está activado y el comprobante fue validado con éxito por la IA:
      if (settings.modoAutoEntregaLeona !== false && ocrResult.isValid) {
        console.log(`[FLOW LEONA-AUTO] 🦁 Modo Leona activo: Comprobante validado por IA para +${phone} ($${cleanAmount}). Auto-aprobando y entregando...`);

        // Doble filtro antifraude de referencia contra pedidos existentes
        if (cleanRef) {
          const todos = store.todosLosPedidos();
          const yaUsado = todos.find(
            p => p.status === 'VERIFICADO' && p.reference && p.reference.toUpperCase() === cleanRef.toUpperCase() && p.phone !== phone
          );
          if (yaUsado) {
            console.warn(`[FLOW ALERT] 🚨 Fraude detectado (referencia repetida en pedidos): ${cleanRef}`);
            store.crearPedido(phone, {
              amount: cleanAmount,
              reference: cleanRef,
              status: 'RECHAZADO',
              ocrData: ocrResult,
              comprobanteUrl,
              motivoRechazo: `Referencia ${cleanRef} ya reclamada por otro comprador`
            });
            const fraudMsg =
              `⚠️ *Aviso de Seguridad Bancaria*\n\n` +
              `El comprobante con referencia *${cleanRef}* ya fue registrado previamente en otra compra.\n\n` +
              `Si realizaste un pago independiente, por favor escribe un mensaje para que un asesor humano lo valide de inmediato 🙌`;
            await waService.sendTextMessage(phone, fraudMsg);
            store.agregarMensaje(phone, { from: 'bot', text: fraudMsg, type: 'text' });
            return;
          }
        }

        const autoRef = cleanRef || `LEONA-${Date.now().toString().slice(-6)}`;
        const prodEntrega = leadImg.esperaUpsell ? 'upsell_helados' : (leadImg.producto || 'moldes');
        const pedido = store.crearPedido(phone, {
          amount: cleanAmount,
          reference: autoRef,
          status: 'VERIFICADO',
          ocrData: ocrResult,
          comprobanteUrl,
          aprobadoPor: 'ia_leona_auto',
          notas: `Auto-aprobado por IA (Modelo A Leona). Banco: ${bankName}. Ref: ${autoRef}`,
          producto: prodEntrega
        });

        store.aprobarPedido(pedido.id, {
          reference: autoRef,
          aprobadoPor: 'ia_leona_auto'
        });

        if (leadImg.esperaUpsell) {
          store.saveLead(phone, { esperaUpsell: false, esperaRespuestaUpsell: false });
          await this.enviarEntregaProducto(phone, settings, { producto: 'helados', pedidoId: pedido.id });
        } else {
          await this.enviarEntregaProducto(phone, settings);
        }
        return;
      }

      // CASO C1: LA IMAGEN NO ES UN COMPROBANTE (foto de un modelo, captura de un anuncio, etc.)
      if (ocrResult.esComprobante === false) {
        // 29-dic: llegó con una foto y ya se sabe qué producto vio (por el anuncio o por lo que escribió): recibe la presentación
        if (primera === 'conocido') return await this.handleTextMessage(phone, String((imageObj && imageObj.caption) || '').trim() || 'Hola, quiero más información');
        // 22-dic: el chat llegó sin dato del anuncio y el cliente responde con el pantallazo de lo que vio. Se lee el título y se le
        // manda ese producto; si no se reconoce, se repite la lista (antes se le hablaba de moldes, el producto por defecto).
        if ((leadImg.esperaProducto || leadImg.productoSinAclarar || primera === 'sin_definir') && !leadImg.productoFijado) {
          if (primera === 'sin_definir') store.saveLead(phone, { esperaProducto: true, preguntasProducto: 1, pitchPendiente: true, step: 'INICIO', status: 'INTERESADO' });
          const titulo = ocrResult.tituloAnuncio || '';
          const d = titulo ? productCatalog.identificarProducto(phone, titulo, null, { ...leadImg, producto: null, guia: null }) : null;
          const guia = titulo ? ((d && d.producto === 'guias' && d.guia && require('./guias/catalogo').get(d.guia)) || require('./guias/catalogo').porNombre(titulo.replace(/gu[ií]a visual/i, ''), internacional.paisConGuias(phone))) : null;
          const producto = d && d.metodo !== 'DEFAULT' && d.producto !== 'guias' ? d.producto : guia ? 'guias' : null;
          if (producto) {
            this.cambiarProducto(phone, leadImg, producto, { ...(producto === 'guias' ? { guia: guia.slug } : {}), esperaProducto: false, productoSinAclarar: false });
            store.saveLead(phone, { metodoDeteccion: 'IMAGEN_ANUNCIO', pitchPendiente: false });
            return await this.sendMainPitch(phone, settings, null, producto);
          }
          store.marcarAtendido(phone, false);
          if ((leadImg.listasReenviadas || 0) >= 2) return await this.decir(phone, '¡Recibí tu imagen! 😊 Escríbeme en pocas palabras *de qué era el anuncio* y te mando la información.');
          store.saveLead(phone, { listasReenviadas: (leadImg.listasReenviadas || 0) + 1 });
          return await this.preguntarProductoLista(phone, true);
        }
        // 26-dic: en los kits, la foto puede ser la tarjeta, el aviso o el RUT del negocio (el bot le dijo "me los pasas por aquí"):
        // se le confirma que llegó en vez de decirle que no parece un pago
        const dn = ocrResult.datosNegocio;
        if (dn && (dn.nombre || dn.nit) && kits.esKit(leadImg.producto)) {
          const de = dn.nombre ? `los datos de *${dn.nombre}*` : `los datos de tu negocio (NIT ${dn.nit})`;
          store.saveLead(phone, { datosNegocioFoto: { ...dn, at: Date.now() } });
          if (dn.nombre && !leadImg.muestraEnviada && kits.info(leadImg.producto, leadImg).soloNombre) {
            await this.decir(phone, `¡Recibido! 🙌 Ya vi ${de}. Te armo tu muestra gratis con esos datos 👇`);
            return await this.enviarMuestraChat(phone, leadImg.producto, { nombre: dn.nombre, nit: dn.nit || '__________' });
          }
          const conDesc = ventas.precioDe(leadImg) < ventas.precioNormal(leadImg.producto, leadImg.plan);
          const pago = leadImg.plan ? `Para empezar solo falta la transferencia de *${ventas.cop(ventas.precioDe(leadImg))}*: mándame la captura por aquí`
            : `Para empezar solo falta el pago del plan que prefieras:\n${ventas.preciosPlanes(conDesc, leadImg.producto).map((x) => `${x.emoji} ${x.nombre}: *${ventas.cop(x.valor)}*`).join('\n')}\n\nResponde *1* o *2* y te paso las cuentas, o si ya pagaste mándame la captura`;
          return await this.decir(phone, `¡Recibido! 🙌 Ya vi ${de}: nos sirven para armar tus documentos.\n\n${pago}. Después completamos lo que falte.`);
        }
        // 25-dic: mandó una foto con una pregunta o contando su caso: se le responde eso (antes "cuéntame en qué te puedo ayudar")
        const pie = String((imageObj && imageObj.caption) || '').trim();
        const np = ventas.normalizar(pie);
        if (np.split(' ').filter(Boolean).length >= 3 && !/\b(pago|pague|pagado|comprobante|transferi\w*|transferencia|consign\w*|recibo|soporte|nequi|daviplata)\b/.test(np)) {
          store.marcarAtendido(phone, false);
          return await this._responderConGemini(phone, pie.slice(0, 400), settings, leadImg.producto || 'moldes', { nota: 'el cliente mandó una foto que tú no puedes ver; escribió esto junto con ella. Respóndele a lo que cuenta o pregunta' });
        }
        const yaTieneDatos = leadImg.step === 'DATOS_PAGO_ENVIADOS' || leadImg.status === 'ESPERA_PAGO';
        const msg = yaTieneDatos
          ? `Esa imagen no parece un comprobante de transferencia 🤔 Cuando hagas el pago, envíame la captura donde se vea el valor, la fecha y la referencia, y te llega tu enlace.`
          : (leadImg.producto === 'moldes'
            ? `¡Recibí tu imagen! 😊 ¿Es un modelo que estás buscando? Cuéntame qué prenda es y te digo si está en el pack.`
            : leadImg.producto === 'muebles'
            ? `¡Recibí tu imagen! 😊 ¿Es un mueble que quieres hacer? Cuéntame cuál es y sus medidas, y te digo qué plano del pack se parece.`
            : ['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(leadImg.producto)
            ? `¡Recibí tu imagen! 😊 Cuéntame en qué te puedo ayudar o si es tu comprobante de pago.`
            : `¡Recibí tu imagen! 😊 Cuéntame en qué te puedo ayudar.`);
        store.marcarAtendido(phone, false);
        return await this.decir(phone, msg);
      }

      // CASO C2: IMAGEN NO CONCLUYENTE BAJO MODO LEONA (La foto no es clara o no es comprobante)
      if (settings.modoAutoEntregaLeona !== false && !ocrResult.isValid) {
        console.log(`[FLOW LEONA-PENDING] Comprobante no concluyente para +${phone}. Dejando en cola de revisión.`);
        // 19-dic: pago en dos partes (24.500 + 400): el segundo comprobante completa el pendiente en vez de reemplazar su monto
        const previoPend = store.pedidosDeTelefono(phone).find((p) => p.status === 'PENDIENTE');
        const montoPrevio = Number(previoPend && previoPend.amount) || 0;
        const completa = previoPend && ocrResult.amount && montoPrevio > 0 && montoPrevio < minEsperado &&
          montoPrevio + ocrResult.amount >= minEsperado - 500 && montoPrevio + ocrResult.amount <= minEsperado + 1000;
        store.crearPedido(phone, {
          ...(completa ? { pagoEnPartes: [montoPrevio, ocrResult.amount], referenciaAnterior: previoPend.reference || null } : {}),
          amount: completa ? montoPrevio + ocrResult.amount : cleanAmount,
          reference: cleanRef,
          status: 'PENDIENTE',
          ocrData: ocrResult,
          comprobanteUrl,
          notas: `Comprobante no concluyente por IA: ${ocrResult.reason || 'Ilegible'}`
        });

        let avisoRevisar =
          `🔍 Recibí tu comprobante, pero la imagen no se ve completamente clara o los datos están borrosos.\n\n` +
          `No te preocupes: ya quedó en *revisión prioritaria* en nuestro panel y en contados minutos un asesor lo validará manualmente 🙌\n\n` +
          `_Si tienes una captura más nítida donde se lea bien el valor y la referencia, puedes enviarla por aquí._`;

        if (ocrResult.titularValido === false && lead.linkTarjetaAt && Date.now() - lead.linkTarjetaAt < 3 * 24 * 3600e3) {
          // 19-dic: pagó por el link de tarjeta/PSE (sale "Carbonata", no el titular): no se le dice que se equivocó de cuenta
          avisoRevisar = `Recibí tu comprobante 🙌 Los pagos con tarjeta o PSE los confirmamos a mano, así que puede tardar unos minutos. Apenas quede, te llega tu acceso por aquí. No tienes que enviar nada más.`;
        } else if (ocrResult.titularValido === false) {
          avisoRevisar =
            `Recibí tu comprobante 🙌 No alcanzo a confirmar en la imagen que el destino sea la cuenta de *${settings.nequiTitular || 'Manuel Tavera'}*, así que un asesor lo revisa a mano en unos minutos y te confirma por aquí.\n\n` +
            `_Si te equivocaste de número, la cuenta correcta es Nequi o Daviplata ${settings.nequiNumero || '3058742138'}._`;
        } else if (completa) {
          avisoRevisar =
            `Recibí tu comprobante 🙌 Con los dos pagos (${ventas.cop(montoPrevio)} + ${ventas.cop(ocrResult.amount)}) ya quedó completo el valor de *${ventas.cop(montoPrevio + ocrResult.amount)}*. Un asesor lo valida en unos minutos y te envía tu acceso por aquí.`;
        } else if (ocrResult.amount && ocrResult.amount < minEsperado) {
          avisoRevisar =
            `Recibí tu comprobante 🙌 Veo un valor de *${ventas.cop(ocrResult.amount)}* y el precio que te ofrecí es *${ventas.cop(minEsperado)}*. Un asesor lo revisa en unos minutos y te confirma por aquí.`;
        }
        store.marcarAtendido(phone, false);

        await waService.sendTextMessage(phone, avisoRevisar);
        store.agregarMensaje(phone, { from: 'bot', text: avisoRevisar, type: 'text' });
        return;
      }

      // CASO D: MODO BANCO ESTRICTO (ESPERANDO NOTIFICACIÓN BANCARIA REAL EN LIBRO MAYOR)
      console.log(`[FLOW STRICT BANK] Modo Banco estricto activo, esperando acreditación en libro mayor para +${phone}...`);
      const pedido = store.crearPedido(phone, {
        amount: cleanAmount,
        reference: cleanRef,
        status: 'PENDIENTE',
        ocrData: ocrResult,
        notas: `Comprobante recibido (Modo Banco estricto). Ref=${cleanRef || 'S/R'}. Esperando confirmación de Nequi/Daviplata.`
      });

      const waitMsg =
        `🔍 ¡Recibí tu comprobante! Nuestro sistema está esperando la acreditación automática en nuestra cuenta bancaria.\n\n` +
        `Si realizaste la transferencia hace un momento, en unos segundos tu acceso se activará automáticamente ✨`;

      await waService.sendTextMessage(phone, waitMsg);
      store.agregarMensaje(phone, { from: 'bot', text: waitMsg, type: 'text' });

      // Iniciar escuchador activo de 90 segundos: si la alerta bancaria llega en este lapso, auto-aprueba
      paymentVerifier.waitForIncomingPayment(phone, {
        reference: cleanRef,
        amount: cleanAmount,
        orderId: pedido.id
      }, async (matchedTx) => {
        if (matchedTx) {
          console.log(`[FLOW AUTO-RESOLVE] 🚀 Alerta bancaria recibida a tiempo para +${phone}! Entregando...`);
          store.aprobarPedido(pedido.id, {
            reference: matchedTx.reference,
            aprobadoPor: `banco_${matchedTx.bank.toLowerCase()}`
          });

          if (leadImg.esperaUpsell) {
            store.saveLead(phone, { esperaUpsell: false, esperaRespuestaUpsell: false });
            await this.enviarEntregaProducto(phone, settings, { producto: 'helados', pedidoId: pedido.id });
          } else {
            await this.enviarEntregaProducto(phone, settings);
          }
        } else {
          console.log(`[FLOW TIMEOUT] No llegó notificación automática en 90s para +${phone}. Queda en cola de panel.`);
        }
      }, 90000);
    } catch (err) {
      console.error('[FLOW ERROR] Procesando comprobante:', err.message);
      const fallbackMsg =
        `Recibí tu comprobante 📄 En este momento un asesor está confirmando la cuenta bancaria para enviarte el enlace en seguida 🙌`;
      await waService.sendTextMessage(phone, fallbackMsg);
      store.agregarMensaje(phone, { from: 'bot', text: fallbackMsg, type: 'text' });

      store.marcarAtendido(phone, false);
      store.crearPedido(phone, {
        amount: ventas.precioDe(store.getLead(phone)),
        status: 'PENDIENTE',
        comprobanteUrl: img && img.url ? img.url : null,
        notas: `Error en lectura automática: ${err.message}`
      });
    }
  }

  async enviarEntregaProducto(phone, settings, opciones = {}) {
    const lead = store.getLead(phone);
    // Aporte por el Master: si hay carpeta de Drive del Master, se entrega por ahí (nada sale de Render)
    const driveMaster = settings.driveLinkMoldesMaster || process.env.GOOGLE_DRIVE_LINK_MOLDES_MASTER || '';
    if (aporte.esAporte(lead, phone) && lead.esperaUpgrade === 'master' && driveMaster) {
      const vs = store.pedidosDeTelefono(phone).filter((p) => p.status === 'VERIFICADO' || p.status === 'ENTREGADO');
      const ped = (opciones.pedidoId && store.obtenerPedido(opciones.pedidoId)) || vs[vs.length - 1];
      if (ped) store.actualizarPedido(ped.id, { producto: 'moldes', plan: 'master', upgrade: true, aporte: true, notas: 'Aporte voluntario (Plan Taller Master, por Drive)' });
      if (ped && !ped.capiSent) { store.actualizarPedido(ped.id, { capiSent: true }); metaCapi.sendPurchase({ phone, pedido: ped, lead, producto: 'moldes' }).catch(() => {}); }
      store.saveLead(phone, { esperaUpgrade: null, montoUpgrade: null, plan: 'master', masterDriveAt: Date.now(), aporteTotal: (Number(lead.aporteTotal) || 0) + (ped ? Number(ped.amount) || 0 : 0) });
      return await this.decir(phone, aporte.textoEntregaMaster(driveMaster, ped && ped.amount));
    }
    if (aporte.esAporte(lead, phone) && lead.aporteEntregadoAt && !lead.esperaUpgrade && !opciones.desdeAporte && (!opciones.producto || opciones.producto === lead.producto)) {
      const vs = store.pedidosDeTelefono(phone).filter((p) => p.status === 'VERIFICADO' || p.status === 'ENTREGADO');
      const ped = (opciones.pedidoId && store.obtenerPedido(opciones.pedidoId)) || vs[vs.length - 1];
      const monto = ped ? Number(ped.amount) || 0 : 0;
      const total = (Number(lead.aporteTotal) || 0) + monto;
      if (ped) store.actualizarPedido(ped.id, { producto: lead.producto, ...(lead.producto === 'guias' ? { guia: lead.guia } : {}), aporte: true, notas: `${ped.notas ? ped.notas + ' · ' : ''}Aporte voluntario${lead.producto === 'guias' ? ` (guía ${lead.guia})` : ''}` });
      if (ped && !ped.capiSent) { store.actualizarPedido(ped.id, { capiSent: true }); metaCapi.sendPurchase({ phone, pedido: ped, lead, producto: lead.producto }).catch(() => {}); }
      store.saveLead(phone, { status: 'PAGADO', step: 'APORTE_RECIBIDO', aporteMonto: monto, aporteTotal: total, aporteAt: Date.now() });
      await this.decir(phone, aporte.textoGracias(monto, lead));
      if (lead.producto !== 'moldes') return;
      const yaMaster = ((accesos.completoDe(phone, 'moldes') || {}).plan) === 'master';
      // A quien ya aportó se le ofrece el Master (colecciones premium) por otro aporte libre, una sola vez
      if (!yaMaster && !lead.ofertaMasterAt && planes.activo('master')) {
        store.saveLead(phone, { ofertaMasterAt: Date.now() });
        const t = aporte.textoOfertaMaster();
        const bt = [{ id: 'aporte_master_si', title: '✅ Sí, lo quiero' }, { id: 'aporte_master_no', title: 'No, gracias' }];
        await waService.sendButtons(phone, t, bt);
        store.agregarMensaje(phone, { from: 'bot', text: `${t}\n[Botones: ${bt.map((b) => b.title).join(' | ')}]`, type: 'interactive' });
      }
      return;
    }
    // Pedido que se está entregando: el indicado, o el último VERIFICADO de este cliente
    const verificados = store.pedidosDeTelefono(phone).filter((p) => p.status === 'VERIFICADO' || p.status === 'ENTREGADO');
    const pedido = (opciones.pedidoId && store.obtenerPedido(opciones.pedidoId)) || verificados[verificados.length - 1] || store.obtenerPedidoPorTelefono(phone);
    let producto = opciones.producto || (pedido && pedido.producto) || (lead && lead.producto) || 'helados';
    // El upsell (venta 'upsell_helados', p. ej. aprobada a mano en el panel) se entrega como el pack Emprende Dulce
    if (producto === 'upsell_helados') { producto = 'helados'; store.saveLead(phone, { esperaUpsell: false, esperaRespuestaUpsell: false }); }
    const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
    // Moldes: el plan sale del valor pagado ($8k–$12.999 Básico, $13k–$16.999 Emprendedor, $17k+ Master) o del upgrade pagado
    let plan = null, esUpgrade = false;
    if (['moldes', 'sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
      const pl = ventas.planesDe(producto);
      esUpgrade = !!(lead && lead.esperaUpgrade);
      plan = opciones.plan || (esUpgrade ? lead.esperaUpgrade : pl.deMonto(pedido && pedido.amount));
      if (esUpgrade) { store.saveLead(phone, { esperaUpgrade: null, montoUpgrade: null, plan }); opciones.sinUpsell = true; }
      if (pedido) store.actualizarPedido(pedido.id, { plan, ...(esUpgrade ? { upgrade: true } : {}), ...(esUpgrade && lead && lead.aporte ? { aporte: true, notas: 'Aporte voluntario (Plan Taller Master)' } : {}) });
    }
    const acceso = accesos.crear(phone, producto, 'completo', { pedidoId: pedido && pedido.id, ...(plan ? { plan } : {}), ...(producto === 'sanidad' && lead && lead.sector ? { sector: lead.sector } : {}) });
    const enlace = `${host}/acceso/${acceso.token}`;
    if (pedido) store.actualizarPedido(pedido.id, { accesoToken: acceso.token });
    if (pedido && !pedido.capiSent) {
      store.actualizarPedido(pedido.id, { capiSent: true });
      metaCapi.sendPurchase({ phone, pedido, lead, producto }).catch(() => {});
    }
    let confirmMsg = '';

    if (producto === 'fotomultas') {
      const FM = require('./fotomultas/planes');
      const info = FM.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🚗\n\n` +
        `Bienvenido(a) al *${info.nombre}* del Kit de Derechos de Petición para Fotomultas y Comparendos.\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('fotomultas').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, ingresa tu nombre, cédula, placa y número de comparendo y descarga tus documentos en PDF, Word editable y ZIP al instante.`;
    } else if (producto === 'arriendos') {
      const AR = require('./arriendos/planes');
      const info = AR.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🏠\n\n` +
        `Bienvenido(a) al *${info.nombre}* del Kit Blindaje para Propietarios (Ley 820 de 2003).\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('arriendos').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, ingresa los datos de tu inmueble y descarga tus contratos, pagaré, acta de inventario y cartas en PDF, Word editable y ZIP al instante.`;
    } else if (producto === 'bomberos') {
      const BO = require('./bomberos/planes');
      const info = BO.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🧯\n\n` +
        `Bienvenido(a) al *${info.nombre}*: el plan de emergencias y la documentación para la visita de Bomberos.\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('bomberos').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, ingresa los datos de tu negocio (nombre, NIT, dirección, responsable y número de extintores) y descarga todo en PDF, Word editable y ZIP al instante.`;
    } else if (producto === 'asambleas') {
      const AS = require('./asambleas/planes');
      const info = AS.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🏢\n\n` +
        `Bienvenido(a) al *${info.nombre}* para la asamblea de propiedad horizontal (Ley 675 de 2001).\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('asambleas').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, ingresa los datos de la copropiedad (nombre, NIT, administrador, fecha y hora de la asamblea) y descarga todo en PDF, Word editable y ZIP al instante.`;
    } else if (producto === 'odontologia') {
      const O = require('./odontologia/planes');
      const info = O.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🦷\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Manual de Bioseguridad, Esterilización y PGIRASA Res. 3100 para Odontología.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('odontologia').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, llena los datos de tu consultorio (nombre, NIT, REPS y odontólogo responsable) y descarga todo tu paquete en PDF, Word y ZIP al instante.` +
        (info.id === 'personalizado' ? `\n\n_Si más adelante quieres las planillas de 4 meses ya diligenciadas, escríbeme «Llave en Mano» y solo pagas la diferencia (${ventas.cop(O.PLANES.llave.precio - O.PLANES.personalizado.precio)})._` : '');
      if (esUpgrade && acceso.negocio) confirmMsg += `\n\n✅ Tus planillas de 4 meses ya están listas en tu enlace, con los datos de *${acceso.negocio.nombre}*.`;
    } else if (producto === 'drogueria') {
      const F = require('./drogueria/planes');
      const info = F.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉💊\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Manual de Procesos Res. 1403 para Droguerías.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('drogueria').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, llena los datos de tu droguería (nombre, NIT y Director Técnico) y descarga todo tu paquete en PDF, Word y ZIP al instante.` +
        (info.id === 'personalizado' ? `\n\n_Si más adelante quieres las planillas de 4 meses ya diligenciadas, escríbeme «Llave en Mano» y solo pagas la diferencia (${ventas.cop(F.PLANES.llave.precio - F.PLANES.personalizado.precio)})._` : '');
      if (esUpgrade && acceso.negocio) confirmMsg += `\n\n✅ Tus planillas de 4 meses ya están listas en tu enlace, con los datos de *${acceso.negocio.nombre}*.`;
    } else if (producto === 'turismo') {
      const T = require('./turismo/planes');
      const info = T.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🏡\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Kit RNT + Sostenibilidad NTS-TS 002.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('turismo').incluye[info.id]}.\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, llena los datos de tu alojamiento (nombre, NIT y RNT) y descarga todo tu paquete en PDF, Word y ZIP al instante.` +
        (info.id === 'personalizado' ? `\n\n_Si más adelante quieres las planillas de 4 meses ya diligenciadas, escríbeme «Llave en Mano» y solo pagas la diferencia (${ventas.cop(T.PLANES.llave.precio - T.PLANES.personalizado.precio)})._` : '');
      if (esUpgrade && acceso.negocio) confirmMsg += `\n\n✅ Tus planillas de 4 meses ya están listas en tu enlace, con los datos de *${acceso.negocio.nombre}*.`;
    } else if (producto === 'bioseguridad') {
      const B = require('./bioseguridad/planes');
      const info = B.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉💈\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Manual de Bioseguridad y PGIRH 2026-2027.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('bioseguridad').incluye[info.id]}, más el checklist de visita IVC y la guía de certificados externos (gestor de bolsa roja/guardián, fumigación y curso de bioseguridad).\n\n` +
        `📝 *Siguiente paso:* abre tu enlace personal, llena los datos de tu salón o barbería y descarga todo tu paquete en PDF, Word y ZIP al instante.` +
        (info.id === 'personalizado' ? `\n\n_Si más adelante quieres las planillas de 4 meses ya diligenciadas, escríbeme «Llave en Mano» y solo pagas la diferencia (${ventas.cop(B.PLANES.llave.precio - B.PLANES.personalizado.precio)})._` : '');
      if (esUpgrade && acceso.negocio) confirmMsg += `\n\n✅ Tus planillas de 4 meses ya están listas en tu enlace, con los datos de *${acceso.negocio.nombre}*.`;
    } else if (producto === 'sanidad') {
      const S = require('./sanidad/planes');
      const info = S.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉📋\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Plan de Saneamiento Básico 2026-2027.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:* ${ventas.infoPack('sanidad').incluye[info.id]}, más la guía de los certificados externos que debes anexar (fumigación, lavado de tanque, certificado médico y curso de manipulación).` +
        (info.id === 'personalizado' ? `\n\n_Si más adelante quieres las planillas de 4 meses ya armadas, escríbeme «Llave en Mano» y solo pagas la diferencia (${ventas.cop(S.PLANES.llave.precio - S.PLANES.personalizado.precio)})._` : '');
      if (esUpgrade && acceso.negocio) confirmMsg += `\n\n✅ Tus planillas de 4 meses ya están listas en tu enlace, con los datos de *${acceso.negocio.nombre}*.`;
    } else if (producto === 'guias') {
      const g = acceso.guia && require('./guias/catalogo').get(acceso.guia);
      confirmMsg =
        `¡Pago verificado con éxito! 🎉${(g && g.icono) || '📘'}\n\n` +
        `Aquí tienes tu guía *${g ? g.titulo : 'Guía Visual PDF'}*.\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `Te la envío también en PDF por este chat 👇 Se lee en el celular o la puedes imprimir. Cualquier duda, aquí estamos 🙌`;
      opciones.sinUpsell = true;
      const saldo = saldoGuia.alEntregar(lead, pedido, acceso.guia);
      if (saldo) store.saveLead(phone, { saldoGuia: saldo });
      opciones.documentoGuia = { url: `${enlace.replace('/acceso/', '/d/')}/guia`, nombre: `${(g ? g.titulo : 'Guia').replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, '').slice(0, 90)}.pdf` };
    } else if (producto === 'muebles') {
      const info = ventas.infoPack('muebles');
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🪚\n\n` +
        `Bienvenido(a) al *Mega Pack de Carpintería y Muebles en Melamina 2026*. Aquí tienes tu acceso personal a todo el material:\n\n` +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n` +
        `${enlace}\n\n` +
        `📁 *Tu pack contiene:*\n` +
        `✓ ${info.totales.planos.toLocaleString('es-CO')} planos con medidas exactas en mm (${info.totales.disenos} diseños base en todas sus medidas estándar), en 5 PDF por categoría\n` +
        `✓ Catálogo interactivo: buscas el mueble y la medida, ves su despiece, herrajes y plano de cortes en el celular, descargas la lista de corte para el depósito y puedes ajustar las medidas a tu espacio\n` +
        `✓ 4 guías: materiales y herrajes; cortar, cantear y armar; optimización de cortes; diseño 3D en SketchUp\n` +
        `✓ 2 bonos: calculadora de costos, láminas y cotización en pesos, y guía para cobrar trabajos de carpintería\n\n` +
        `📱 *En el celular:* abre el enlace en Chrome o Safari y toca «Abrir el catálogo interactivo de planos».\n\n` +
        `Antes de pedir el corte, revisa las medidas de tu espacio. Si tienes cualquier duda con un plano, aquí estamos para ayudarte 🙌`;
    } else if (producto === 'moldes' && plan && (plan !== 'basico' || planes.hayPlanes())) {
      const info = planes.info(plan);
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉${info.emoji}\n\n` +
        (esUpgrade ? `Listo, tu acceso ya está en el *${info.nombre}* 🙌\n\n` : `Bienvenido(a) al *${info.nombre}* del Mega Pack de Moldes de Costura 2026.\n\n`) +
        `📥 *Tu enlace personal (guárdalo, es solo tuyo):*\n${enlace}\n\n` +
        `📁 *Tu plan incluye:*\n✓ ${info.moldes.toLocaleString('es-CO')} moldes listos para imprimir en hoja Carta y A4\n` +
        `✓ Las 10 colecciones del pack${info.extra ? ` + ${info.extra.toLocaleString('es-CO')} moldes premium: ${planes.lista(planes.incluye(plan, true, 'colecciones')) || 'colecciones premium'}` : ''}\n` +
        `✓ Los 4 bonos técnicos, con la Calculadora de Costos${planes.incluye(plan, true, 'bonos').length ? ` + ${planes.lista(planes.incluye(plan, true, 'bonos'))}` : ''}\n\n` +
        `📱 *En el celular:* abre el enlace en Chrome o Safari y toca «Abrir los PDF sueltos» en cada colección.\n\n` +
        `Imprime al 100 % (tamaño real) y mide el cuadro de 5 × 5 cm antes de unir las hojas 🙌✂` +
        (planes.rango(plan) < planes.disponibles().length && !(lead && lead.intl) ? `\n\n_Si más adelante quieres más moldes, escríbeme «mejorar mi plan» y solo pagas la diferencia._` : '');
    } else if (producto === 'moldes') {
      confirmMsg =
        `¡Pago verificado con éxito en nuestro sistema! 🎉🧵\n\n` +
        `Bienvenido(a) al *Mega Pack de +2.000 Moldes y Patrones de Costura 2026*. Aquí tienes tu acceso oficial e inmediato a todo el material:\n\n` +
        `📥 *Tu enlace personal de descarga (guárdalo, es solo tuyo):*\n` +
        `${enlace}\n\n` +
        `📁 *Tu paquete contiene:*\n` +
        `✓ 2.420 moldes listos para imprimir: 34 patrones profesionales con 1.210 moldes de pieza (cada pieza en cada talla), en hoja Carta y en A4\n` +
        `✓ 10 colecciones en ZIP: vestidos, blusas, pantalones, faldas, deportiva, lencería, infantil y bebé, mascotas, bolsos y uniformes\n` +
        `✓ Cada patrón con ficha técnica de 6 páginas y un PDF por talla a escala real\n` +
        `✓ 4 bonos: Manual Técnico de Costura, Guía de Telas y Agujas, Tabla de Medidas y Calculadora de Costos\n\n` +
        `📱 *En el celular:* abre el enlace en Chrome o Safari y toca «Abrir los PDF sueltos» en cada colección; cada patrón abre directo, sin descomprimir.\n\n` +
        `Imprime al 100 % (tamaño real) y mide el cuadro de 5 × 5 cm antes de unir las hojas. Si tienes cualquier consulta con la impresión o el armado, aquí estamos para ayudarte 🙌✂`;
    } else {
      confirmMsg =
        `¡Comprobante verificado con éxito! 🎉🍰\n\n` +
        `Bienvenido(a) a la familia de *Emprende Dulce*. Aquí tienes tu acceso oficial e inmediato a todo el material:\n\n` +
        `📥 *Tu enlace personal de descarga (guárdalo, es solo tuyo):*\n` +
        `${enlace}\n\n` +
        `📁 *Tu pack incluye:*\n` +
        `✓ Guía Maestra de Helados Artesanales (47 págs PDF)\n` +
        `✓ Postres en Vaso para Emprender (41 págs PDF)\n` +
        `✓ Recetario Navideño y Cajas de Regalo (35 págs PDF)\n` +
        `✓ Bono 1: Plantilla de Costeo en Excel y Web\n` +
        `✓ Bono 2: Directorio de Proveedores en Colombia\n` +
        `✓ Bono 3: Guía de Ventas por WhatsApp\n\n` +
        `¡Muchos éxitos en tu emprendimiento dulce! Si tienes cualquier pregunta con alguna receta, aquí estamos para ayudarte 🙌`;
    }

    await waService.sendTextMessage(phone, confirmMsg);
    store.agregarMensaje(phone, { from: 'bot', text: confirmMsg, type: 'text' });
    store.saveLead(phone, { status: 'PAGADO', step: 'ENTREGADO', accesoToken: acceso.token });
    // Sanidad: si faltan los datos del negocio, se empiezan a preguntar de una vez
    if (producto === 'sanidad' && !acceso.negocio) await this.iniciarCapturaSanidad(phone);
    // Guías: además del enlace, el PDF directo en el chat
    if (opciones.documentoGuia) await this.enviarDocumento(phone, { ...opciones.documentoGuia, caption: '📘 Tu guía completa' });
    // 29-dic: combo pagado completo: también la otra guía
    if (producto === 'guias' && combo.activo(lead) && !saldoGuia.abierto(store.getLead(phone))) await this.entregarRestoCombo(phone, acceso.guia, pedido);

    // 16-dic: guías → a los minutos se ofrece una 2.ª guía del mismo nicho con descuento (src/guias/nichos.js)
    if (producto === 'guias' && !opciones.sinOferta2) {
      const entregadoAt = Date.now();
      const guiaComprada = acceso.guia || (store.getLead(phone) || {}).guia;
      setTimeout(() => { this.enviarOfertaGuia(phone, { entregadoAt, guiaComprada }).catch((e) => console.error('[GUIA2] Error:', e.message)); }, UPSELL_MS());
    }

    if (producto === 'moldes' && !opciones.sinUpsell) {
      const entregadoAt = Date.now();
      store.saveLead(phone, { entregadoAt });
      // A los 3 minutos (UPSELL_MINUTOS). Si el servidor se reinicia antes, la oferta no sale (no se cobra nada).
      setTimeout(async () => {
        try {
          await this.enviarOfertaUpsell(phone, { entregadoAt });
        } catch (e) {
          console.error('[UPSELL] Error enviando oferta upsell:', e.message);
        }
      }, UPSELL_MS());
    }

    return acceso;
  }

  // ------------------------------------------------------------------ guías: 2.ª guía con descuento
  async enviarOfertaGuia(phone, { entregadoAt = 0, guiaComprada = null } = {}) {
    const nichos = require('./guias/nichos');
    const lead = store.getLead(phone) || {};
    let motivo = null;
    if (lead.oferta2 && Date.now() - (lead.oferta2.at || 0) < 7 * 24 * 3600 * 1000) motivo = 'ya se le ofreció esta semana';
    else if (lead.intl || internacional.esInternacional(phone, 'guias', lead)) motivo = 'cliente internacional';
    else if (lead.optOut || store.isPaused(phone)) motivo = 'no quiere mensajes o chat pausado';
    else if (lead.guia !== guiaComprada) motivo = 'el chat ya cambió de guía';
    else if (lead.saldoGuia && lead.saldoGuia.guia === guiaComprada) motivo = 'pagó incompleto';
    else if (lead.combo && (lead.combo.guias || []).includes(guiaComprada)) motivo = 'compró el combo';
    else {
      const msgs = (store.obtenerConversacion(phone).messages || []).filter((m) => m.from !== 'bot' && (m.timestamp || m.at || 0) >= entregadoAt);
      if (msgs.some((m) => ventas.esSoporteDescarga(m.text || ''))) motivo = 'reportó un problema con la descarga';
    }
    const g2 = !motivo && nichos.segundaGuia(guiaComprada, (s) => !!accesos.completoDe(phone, 'guias', s));
    if (!motivo && !g2) motivo = 'sin guía del mismo nicho';
    if (motivo) { console.log(`[GUIA2] No se ofrece a +${phone}: ${motivo}`); return false; }
    const cat = require('./guias/catalogo');
    const precio = nichos.PRECIO_SEGUNDA();
    store.saveLead(phone, { oferta2: { slug: g2.slug, de: guiaComprada, at: Date.now(), precio, respuesta: null } });
    await this.enviarImagen(phone, `${ventas.host()}/guias/${g2.slug}/portada.jpg`, `${g2.icono || '📘'} ${g2.titulo}`);
    const texto = `🎁 *Oferta solo para compradores*\n\nComo ya tienes tu guía, te dejo también *${g2.titulo}* en *${ventas.cop(precio)}* (precio normal ${ventas.cop(cat.precio(g2))}), pago único. Te llega al instante en PDF por este chat.\n\n¿La agregas?`;
    await waService.sendButtons(phone, texto, [{ id: 'btn_guia2_si', title: `✅ Sí, por ${ventas.cop(precio)}` }, { id: 'btn_guia2_no', title: 'No, gracias' }]);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: ✅ Sí, por ${ventas.cop(precio)} | No, gracias]`, type: 'interactive' });
    return true;
  }

  // 29-dic: el combo se arma en el panel (src/combo.js): un mensaje con las dos guías, el total y las cuentas
  async ofrecerCombo(phone, guias, precio) {
    const lead = store.getLead(phone);
    if (!lead) return { error: 'Chat no encontrado' };
    if (lead.intl || !/^57/.test(String(phone)) || internacional.esInternacional(phone, 'guias', lead)) return { error: 'El combo es solo para clientes de Colombia' };
    const r = combo.crear(guias, precio, (s) => !!accesos.completoDe(phone, 'guias', s));
    if (r.error) return r;
    const primera = r.combo.guias.includes(lead.guia) && lead.producto === 'guias' ? lead.guia : r.combo.guias[0];
    if (lead.producto !== 'guias' || lead.guia !== primera) this.cambiarProducto(phone, lead, 'guias', { guia: primera });
    const of = lead.oferta2;
    store.saveLead(phone, { combo: r.combo, productoFijado: true, pitchPendiente: false, muestraEnviada: true, plan: null, precioOfrecido: r.combo.precio, precioProducto: 'guias', saldoGuia: null,
      pideCombo: null, pidePersona: null, pagoPospuesto: null, noLeSirve: null, ...(of && !of.respuesta ? { oferta2: { ...of, respuesta: 'combo', respondioAt: Date.now() } } : {}) });
    store.setPaused(phone, false);
    await this.sendPaymentDetails(phone, this.getSettings(), r.combo.precio);
    store.marcarAtendido(phone, true);
    return { ok: true, combo: r.combo };
  }

  async entregarRestoCombo(phone, entregada, pedido = null) {
    const c = (store.getLead(phone) || {}).combo;
    if (!c || c.entregadoAt) return;
    store.saveLead(phone, { combo: { ...c, entregadoAt: Date.now() } });
    if (pedido) store.actualizarPedido(pedido.id, { combo: c.guias, notas: `Combo: ${combo.titulos(c).join(' + ')}` });
    for (const slug of c.guias.filter((s) => s !== entregada)) {
      const a = accesos.crear(phone, 'guias', 'completo', { guia: slug, pedidoId: pedido && pedido.id }), g = require('./guias/catalogo').get(slug);
      const enlace = `${ventas.host()}/acceso/${a.token}`;
      await this.decir(phone, `Y la segunda de tu combo: *${g ? g.titulo : slug}* ${(g && g.icono) || '📘'}\n\n📥 *Su enlace personal:*\n${enlace}\n\nTe la mando también en PDF 👇`);
      await this.enviarDocumento(phone, { url: `${enlace.replace('/acceso/', '/d/')}/guia`, nombre: `${(g ? g.titulo : 'Guia').replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, '').slice(0, 90)}.pdf`, caption: '📘 La segunda guía de tu combo' });
    }
  }

  // 28-dic: el chat vuelve a la guía que el cliente sí compró (estaba en la 2.ª guía ofrecida, o le llegó otra)
  volverAGuia(phone, slug) {
    const lead = store.getLead(phone) || {};
    const of = lead.oferta2;
    if (lead.guia !== slug) this.cambiarProducto(phone, lead, 'guias', { guia: slug, guiaAnterior: null });
    if (of && of.slug !== slug && of.respuesta !== 'no') store.saveLead(phone, { oferta2: { ...of, respuesta: 'no', respondioAt: Date.now() } });
    return accesos.completoDe(phone, 'guias', slug);
  }

  async corregirGuia(phone, text, message = null) {
    const lead = store.getLead(phone);
    if (!lead || lead.producto !== 'guias' || (message && message.referral)) return null;
    const suyas = accesos.deTelefono(phone).filter((a) => a.producto === 'guias' && a.tipo === 'completo' && a.activo && a.guia).map((a) => a.guia);
    const slug = saldoGuia.reclamaOtra(text, lead, [...new Set(suyas)]);
    if (!slug) return null;
    const a = this.volverAGuia(phone, slug), g = require('./guias/catalogo').get(slug);
    const enlace = `${ventas.host()}/acceso/${a.token}`;
    store.marcarAtendido(phone, false); // que una persona lo vea en el panel
    const ult = this.ultimoDelBot(phone);
    if (ult && /Qué pena la confusión/.test(ult.text || '')) return null;
    const saldo = saldoGuia.abierto(store.getLead(phone));
    await this.decir(phone, `¡Qué pena la confusión! 🙏 La que compraste es *${g ? g.titulo : 'tu guía'}* ${(g && g.icono) || '📘'} y ya es tuya.\n\n📥 *Tu enlace personal:*\n${enlace}\n\nTe la mando otra vez en PDF aquí abajo 👇${saldo ? '' : ' No tienes que pagar nada más.'}`);
    await this.enviarDocumento(phone, { url: `${enlace.replace('/acceso/', '/d/')}/guia`, nombre: `${(g ? g.titulo : 'Guia').replace(/[^\wáéíóúñÁÉÍÓÚÑ ,.-]/g, '').slice(0, 90)}.pdf`, caption: '📘 Tu guía completa' });
    return true;
  }

  // Comprobante de lo que faltaba de una guía ya entregada: completa ESA compra (nunca abre otra ni entrega otra guía)
  async recibirSaldoGuia(phone, imageObj, img = null) {
    const s = saldoGuia.abierto(store.getLead(phone));
    const ped = s && store.obtenerPedido(s.pedidoId);
    if (!ped) return null;
    let buffer = img && img.buffer;
    try { if (!buffer && imageObj && imageObj.id) buffer = (await waService.downloadMedia(imageObj.id)).buffer; } catch (e) { return null; }
    if (!buffer) return null;
    const o = await ocrValidator.validateReceipt(buffer, { mimeType: (img && img.mimeType) || 'image/jpeg', minAmount: Math.max(500, s.falta - 500), recipientKeyword: this.getSettings().nequiTitular });
    if (!o || o.esComprobante === false || !o.amount) return null;
    const ref = String(o.reference || '').toUpperCase(), g = require('./guias/catalogo').get(s.guia), titulo = g ? g.titulo : 'tu guía';
    if (ref && String(ped.reference || '').toUpperCase() === ref) {
      return await this.decir(phone, `Ese es tu primer pago de *${ventas.cop(s.pagado)}* ✅ ya está registrado. Para completar tu guía faltan *${ventas.cop(s.falta)}*: cuando los envíes, mándame esa captura.`).then(() => true);
    }
    if (!saldoGuia.esElResto(s, o.amount)) return null;
    const usado = ref && store.todosLosPedidos().some((p) => [p.reference, p.referenciaSaldo].some((r) => r && String(r).toUpperCase() === ref) && !['DESCARTADO', 'RECHAZADO'].includes(p.status));
    const a = this.volverAGuia(phone, s.guia);
    store.marcarAtendido(phone, false);
    if (!o.isValid || usado) {
      await this.decir(phone, `Recibí el comprobante de lo que faltaba de *${titulo}* 🙌 Una persona del equipo lo revisa y te confirma por aquí. Tu guía ya la tienes en este chat.`);
      store.saveLead(phone, { pidePersona: Date.now() });
      return true;
    }
    store.actualizarPedido(ped.id, { amount: s.pagado + o.amount, pagoEnPartes: [s.pagado, o.amount], referenciaSaldo: ref || null, comprobanteSaldoUrl: (img && img.url) || null });
    store.saveLead(phone, { saldoGuia: { ...s, completadoAt: Date.now() } });
    await this.decir(phone, `¡Listo! ✅ Con estos *${ventas.cop(o.amount)}* quedó completo el pago de *${titulo}* ${(g && g.icono) || '📘'} No tienes que pagar nada más.\n\n📥 *Tu enlace personal:*\n${ventas.host()}/acceso/${a.token}\n\nEl PDF también está arriba en este chat. ¡Gracias por tu compra! 🙌`);
    if (combo.activo(store.getLead(phone))) await this.entregarRestoCombo(phone, s.guia, ped);
    return true;
  }

  // Aceptó la 2.ª guía: el chat pasa a esa guía con el precio de la oferta y recibe las cuentas
  async aceptarOfertaGuia(phone) {
    const lead = store.getLead(phone) || {};
    const of = lead.oferta2;
    if (!of || !of.slug) return null;
    store.saveLead(phone, {
      oferta2: { ...of, respuesta: 'si', respondioAt: Date.now() }, guiaAnterior: lead.guia, guia: of.slug, producto: 'guias',
      status: 'INTERESADO', step: 'OFERTA2', pitchPendiente: false, plan: null, rescate: null, muestraEnviada: true,
      precioOfrecido: of.precio, precioProducto: 'guias',
    });
    await this.sendPaymentDetails(phone, this.getSettings(), of.precio);
    return true;
  }

  async rechazarOfertaGuia(phone) {
    const lead = store.getLead(phone) || {};
    if (lead.oferta2) store.saveLead(phone, { oferta2: { ...lead.oferta2, respuesta: 'no', respondioAt: Date.now() } });
    return await this.decir(phone, '¡Listo! 🙌 Que disfrutes tu guía. Cualquier duda con el contenido o la descarga, me escribes por aquí.');
  }

  // Motivo por el que no se ofrece el upsell, o null si se puede ofrecer
  motivoSinUpsell(phone, entregadoAt = 0) {
    const lead = store.getLead(phone) || {};
    if (lead.upsellOfrecidoAt) return 'ya se ofreció';
    if (lead.intl) return 'cliente internacional (sin oferta en pesos)';
    if (lead.optOut || lead.paused || store.isPaused(phone)) return 'no quiere mensajes o chat pausado';
    if (ventas.enHorarioSilencio()) return 'horario de silencio';
    if (store.yaCompro(phone, 'helados') || store.yaCompro(phone, 'upsell_helados') || accesos.completoDe(phone, 'helados')) return 'ya tiene Emprende Dulce';
    // Si escribió por un problema con la descarga después de la entrega, primero se le ayuda
    const msgs = (store.obtenerConversacion(phone).messages || []).filter((m) => m.from !== 'bot' && (m.timestamp || m.at || 0) >= entregadoAt);
    if (entregadoAt && msgs.some((m) => ventas.esSoporteDescarga(m.text || ''))) return 'reportó un problema con la descarga';
    return null;
  }

  async enviarOfertaUpsell(phone, opciones = {}) {
    const motivo = this.motivoSinUpsell(phone, opciones.entregadoAt || 0);
    if (motivo) { console.log(`[UPSELL] No se ofrece a +${phone}: ${motivo}`); return false; }
    store.saveLead(phone, { upsellOfrecidoAt: Date.now() });
    const texto =
      `🎁 *Oferta para compradores*\n\n` +
      `Como ya tienes tu Mega Pack de Moldes, puedes agregar nuestro otro pack:\n\n` +
      `🍨 *Pack Completo Emprende Dulce 2026*\n` +
      `✓ Guía Maestra de Helados Artesanales Gourmet\n` +
      `✓ Postres en Vaso Domo para Vender\n` +
      `✓ Recetario Navideño y Cajas de Regalo\n` +
      `✓ Plantilla de Costeo Automatizada en Excel\n\n` +
      `Su precio normal es *$10.000 COP*; para ti queda en *$5.000 COP* (pago único) 🎉\n\n` +
      `¿Deseas agregarlo a tu pedido?`;

    const botones = [
      { id: 'btn_upsell_si', title: '🍰 Sí, por $5.000' },
      { id: 'btn_upsell_no', title: 'No, gracias' }
    ];

    store.saveLead(phone, { esperaRespuestaUpsell: true });
    await waService.sendButtons(phone, texto, botones);
    store.agregarMensaje(phone, { from: 'bot', text: `${texto}\n[Botones: 🍰 Sí, por $5.000 | No, gracias]`, type: 'interactive' });
    return true;
  }

  async enviarDatosPagoUpsell(phone) {
    const settings = this.getSettings();
    const texto =
      `¡Excelente decisión! 🍰🎉 Aquí tienes los datos para tu pago de *$5.000 COP*:\n\n` +
      `${ventas.cuentas(settings)}\n\n` +
      `_Toca el número para copiarlo._\n\n` +
      `📲 Cuando realices la transferencia de *$5.000*, envíame por aquí la captura del comprobante y nuestro sistema te enviará tu acceso de inmediato 🙌`;

    store.saveLead(phone, {
      esperaUpsell: true,
      esperaRespuestaUpsell: false,
      precioOfrecido: 5000,
      step: 'DATOS_PAGO_UPSELL'
    });

    await this.decir(phone, texto);
  }

  // ------------------------------------------------------------------ sanidad: comprador
  // Datos del negocio por WhatsApp, paso al Llave en Mano y aviso de documentos listos.
  // Devuelve true si respondió; null para que siga el soporte normal de comprador.
  async atenderCompradorSanidad(phone, text) {
    const lead = store.getLead(phone) || {};
    const acceso = accesos.completoDe(phone, 'sanidad');
    if (!acceso) return null;
    const n = ventas.normalizar(text);
    // Primero: respuestas a las preguntas de los datos (si no los llenó ya en la web)
    if (lead.capturaSanidad && !acceso.negocio && !/\b(llave en mano|mejorar (mi )?plan)\b/.test(n)) {
      if (ventas.esSoporteDescarga(text) && lead.capturaSanidad.paso === 0) return null;
      const C = require('./sanidad/captura');
      const r = C.responder(lead.capturaSanidad, text, phone);
      if (!r.listo) {
        store.saveLead(phone, { capturaSanidad: r.estado });
        await this.decir(phone, r.mensaje);
        return true;
      }
      accesos.actualizar(acceso.token, { negocio: r.datos, negocioAt: Date.now(), negocioPor: 'whatsapp', ediciones: 0, autorizaDatosAt: Date.now() });
      store.saveLead(phone, { capturaSanidad: null });
      await this.avisarDocumentosSanidad(accesos.completoDe(phone, 'sanidad'), true);
      return true;
    }
    // Pasar al Llave en Mano: "llave en mano", "quiero el de 4 meses", "mejorar mi plan"
    const S = require('./sanidad/planes');
    const pideSubir = S.elegido(text) === 'llave' || /\b(mejorar|subir|pasar|upgrade|actualizar)\b.{0,30}\b(plan|llave)\b/.test(n);
    if (pideSubir && (acceso.plan || 'personalizado') === 'personalizado') {
      const dif = S.PLANES.llave.precio - S.PLANES.personalizado.precio;
      store.saveLead(phone, { esperaUpgrade: 'llave', montoUpgrade: dif });
      await this.decir(phone, `¡Claro! 🙌 Para pasar al *${S.PLANES.llave.nombre}* (planillas de los 4 meses ya armadas con tus fechas, neveras y personal) solo pagas la diferencia: *${ventas.cop(dif)}*.\n\n` +
        `${ventas.cuentas(this.getSettings())}\n\n_Toca el número para copiarlo._\n\nEnvíame la captura del comprobante y se desbloquea en tu mismo enlace 📋`);
      return true;
    }
    if (pideSubir) {
      await this.decir(phone, `Ya tienes el *${S.PLANES.llave.nombre}* ✅ Tus planillas de 4 meses están en tu enlace:\n${ventas.host()}/acceso/${acceso.token}`);
      return true;
    }
    // Pide hacer los datos por WhatsApp
    if (/^(datos|llenar datos|mis datos|cambiar datos|corregir datos)$/.test(n)) {
      if (acceso.negocio) {
        await this.decir(phone, `Tus datos ya están guardados ✅ Para corregirlos, abre tu enlace y toca «Corregir los datos del negocio»:\n${ventas.host()}/acceso/${acceso.token}`);
        return true;
      }
      return await this.iniciarCapturaSanidad(phone, { forzar: true });
    }
    if (lead.capturaSanidad && acceso.negocio) store.saveLead(phone, { capturaSanidad: null });
    return null;
  }

  async iniciarCapturaSanidad(phone, opciones = {}) {
    const lead = store.getLead(phone) || {};
    if (lead.capturaSanidad && !opciones.forzar) return true;
    const p = require('./sanidad/captura').primera();
    store.saveLead(phone, { capturaSanidad: p.estado });
    await this.decir(phone, p.mensaje);
    return true;
  }

  // Los datos del negocio quedaron guardados (por WhatsApp o en la web): se avisa con el enlace
  async avisarDocumentosSanidad(acceso, primeraVez = true) {
    if (!acceso || !acceso.negocio) return;
    const lead = store.getLead(acceso.phone) || {};
    if (lead.capturaSanidad) store.saveLead(acceso.phone, { capturaSanidad: null });
    const llave = acceso.plan === 'llave';
    if (acceso.producto === 'bomberos') {
      return await this.decir(acceso.phone, (primeraVez ? `¡Listo! ✅ Ya generé tus documentos con los datos de *${acceso.negocio.nombre}*.` : `Listo ✅ Actualicé tus documentos con los datos nuevos de *${acceso.negocio.nombre}*.`) +
        `\n\n📥 Descárgalos aquí:\n${ventas.host()}/acceso/${acceso.token}\n\n` +
        `🖨️ Imprime el plan de emergencias, el acta de la brigada y las planillas, y guárdalos en una carpeta para la visita.\n` +
        `✅ Recorre la lista de chequeo con tu equipo y corrige lo que salga en NO antes de que llegue el inspector.\n` +
        `🧯 Revisa que los extintores tengan la recarga al día y que las salidas estén libres.`);
    }
    if (acceso.producto === 'asambleas') {
      return await this.decir(acceso.phone, (primeraVez ? `¡Listo! ✅ Ya generé los documentos de *${acceso.negocio.nombre}*.` : `Listo ✅ Actualicé los documentos con los datos nuevos de *${acceso.negocio.nombre}*.`) +
        `\n\n📥 Descárgalos aquí:\n${ventas.host()}/acceso/${acceso.token}\n\n` +
        `📨 Envía la convocatoria a cada propietario con al menos *15 días calendario* de anticipación, junto con el formato de poder.\n` +
        `🖨️ Imprime la planilla de asistencia con los coeficientes de cada unidad para verificar el quórum el día de la reunión.\n` +
        `✍️ El acta la firman el presidente y el secretario de la asamblea, y se entrega a los propietarios dentro de los 20 días hábiles siguientes.`);
    }
    const texto = (primeraVez ? `¡Listo! ✅ Ya generé tus documentos con los datos de *${acceso.negocio.nombre}*.` : `Listo ✅ Actualicé tus documentos con los datos nuevos de *${acceso.negocio.nombre}*.`) +
      `\n\n📥 Descárgalos aquí:\n${ventas.host()}/acceso/${acceso.token}\n\n` +
      `🖨️ Imprime el plan, los cronogramas y los carteles, y ${llave ? 'las planillas de los 4 meses' : 'las planillas (fotocópialas cada mes)'}. Guárdalo todo en una carpeta para la visita.\n` +
      `✍️ Las planillas se llenan a mano el día en que se hace cada actividad, con la lectura real y la firma.\n` +
      `📎 Consigue y anexa los certificados externos de la guía: fumigación, lavado de tanque (si tienes), certificado médico y curso de manipulación de cada persona.`;
    await this.decir(acceso.phone, texto);
  }

  async handleButtonReply(phone, btnId, btnTitle) {
    const settings = this.getSettings();
    const lead = store.getLead(phone) || {};
    if (lead.noLeSirve) { store.saveLead(phone, { noLeSirve: null }); lead.noLeSirve = null; } // tocó un botón: vuelve a estar interesado

    // Botones del flujo Upsell
    if (btnId.startsWith('elige_')) return await this.elegirDeLista(phone, btnId);
    if (btnId === 'cambio_si' || btnId === 'cambio_no') return await this.responderCambio(phone, btnId === 'cambio_si');
    if (btnId === 'aporte_master_si') return await this.aceptarMasterAporte(phone);
    if (btnId === 'aporte_master_no') { store.saveLead(phone, { ofertaMasterRespuesta: 'no' }); return await this.decir(phone, '¡Listo! 🙌 Disfruta tus moldes. Si más adelante quieres el Master, me escribes «master».'); }
    if (btnId === 'btn_upsell_si') {
      return await this.enviarDatosPagoUpsell(phone);
    }
    if (btnId === 'btn_upsell_no') {
      store.saveLead(phone, { esperaRespuestaUpsell: false, esperaUpsell: false });
      return await this.decir(phone, '¡Entendido! 🙌 Disfruta mucho tu Mega Pack de Moldes 🧵 Si necesitas cualquier consulta con la impresión o el armado, aquí estamos a la orden.');
    }

    if (btnId === 'btn_guia2_si') {
      if (lead.oferta2 && lead.oferta2.slug && lead.oferta2.respuesta !== 'no') return await this.aceptarOfertaGuia(phone);
      return await this.atenderComprador(phone, 'enlace');
    }
    if (btnId === 'btn_guia2_no') return await this.rechazarOfertaGuia(phone);

    if (this.esComprador(phone)) return await this.atenderComprador(phone, 'enlace');

    const precio = settings.precioOferta || this.defaultPrice;
    const precioCOP = '$' + Number(precio).toLocaleString('es-CO');

    const plBtn = ventas.planesDe(lead.producto);
    if (btnId === 'intl_completo' || btnId === 'intl_basico') return await this.enviarLinkIntl(phone, btnId.slice(5));
    if (btnId === 'intl_guia') return await this.enviarLinkGuiaIntl(phone);
    if (btnId.startsWith('plan_') && plBtn && plBtn.activo(btnId.slice(5))) return await this.elegirPlan(phone, btnId.slice(5), lead.producto);
    if (btnId === 'ver_planes' && kits.esKit(lead.producto)) return await this.enviarPlanesKit(phone, lead.producto);
    if (btnId === 'ver_planes') return await this.mostrarPlanes(phone);

    if (btnId.includes('pago') || btnId.includes('comprar')) {
      return await this.sendPaymentDetails(phone, settings, ventas.precioDe(lead));
    }
    if (btnId.includes('muestra')) {
      return await this.enviarMuestra(phone, lead.producto || 'helados');
    }
    if (btnId.includes('info')) {
      return await this.sendMainPitch(phone, settings, precioCOP, (store.getLead(phone) || {}).producto || 'helados');
    }
  }

  /**
   * Procesa notas de voz y audios de WhatsApp:
   * 1. Descarga el audio desde Meta Cloud API
   * 2. Lo transcribe con Gemini 2.5 Flash
   * 3. Lo almacena en el historial como '🎙️ "texto"'
   * 4. Lo pasa por handleTextMessage para responder con la lógica comercial exacta
   */
  async handleAudioMessage(phone, audioMeta) {
    const mediaId = audioMeta?.id;
    console.log(`[FLOW] 🎙️ Recibida nota de voz de +${phone} (mediaId: ${mediaId || 'no-id'})`);

    if (!mediaId) {
      const msgError = '¡Hola! 🙌 Nos llegó una nota de voz pero no pudimos abrirla. ¿Podrías escribirnos tu pregunta por aquí para responderte de inmediato?';
      await waService.sendTextMessage(phone, msgError);
      store.agregarMensaje(phone, { from: 'bot', text: msgError, type: 'text' });
      return;
    }

    try {
      // 1. Descargar el archivo de audio de WhatsApp
      const media = await waService.downloadMedia(mediaId);
      if (!media || !media.buffer) {
        throw new Error('No se pudo descargar el buffer de audio de WhatsApp');
      }

      // 2. Transcribir el audio usando Gemini 2.5 Flash
      const resTrans = await audioService.transcribe(media.buffer, media.mimeType);

      // Segunda barrera: nunca se guarda ni se procesa una respuesta del modelo que no sea lo que dijo el cliente
      if (resTrans.ok && resTrans.text && audioService.esRespuestaSinAudio && audioService.esRespuestaSinAudio(resTrans.text)) {
        console.error(`[FLOW] La transcripción de +${phone} no es del cliente: "${resTrans.text.slice(0, 100)}"`);
        resTrans.ok = false; resTrans.sinAudio = true; resTrans.error = 'El modelo no recibió el audio';
      }
      if (resTrans.ok && resTrans.text) {
        const text = resTrans.text.trim();
        console.log(`[FLOW] 🎙️ Audio de +${phone} transcrito con éxito: "${text}"`);
        // Registrar en el chat lo que dijo el cliente con ícono de audio para que se vea claro en el panel
        store.agregarMensaje(phone, { from: 'cliente', text: `🎙️ "${text}"`, type: 'audio', mediaId });

        // Procesar como texto normal para que responda con toda la lógica del guión de ventas.
        // Si algo falla después de transcribir, no es culpa del audio: no se le dice al cliente que no se escuchó.
        try {
          return await this.handleTextMessage(phone, text);
        } catch (e) {
          console.error(`[FLOW ERROR] Audio de +${phone} transcrito, pero falló al responder "${text.slice(0, 60)}":`, e && e.stack || e);
          store.marcarAtendido(phone, false);
          return await this._respaldoError(phone, null, e); // 26-dic: antes el cliente quedaba sin ninguna respuesta
        }
      }

      // Audio sin voz clara o falla de la transcripción: se pide por escrito UNA vez y el operador lo ve en el panel
      console.warn(`[FLOW] Audio de +${phone} sin transcribir:`, resTrans.error || 'inaudible');
      store.agregarMensaje(phone, { from: 'cliente', text: resTrans.inaudible ? '🎙️ [Nota de voz sin voz clara]' : `🎙️ [Nota de voz sin transcribir: ${String(resTrans.error || '').slice(0, 80)}]`, type: 'audio', mediaId });
      store.marcarAtendido(phone, false);
      const msgInaudible = 'No pude escuchar bien tu nota de voz 🙈 ¿Me la escribes por aquí? Así te respondo enseguida.';
      const ult = this.ultimoDelBot(phone);
      // 20-dic: si ya se le pidió escribir (o dijo que no lee bien), no se le vuelve a pedir: aviso a una persona y botones
      const yaPedido = ((store.obtenerConversacion(phone) || {}).messages || []).some((m) => m.from === 'bot' && m.text === msgInaudible && Date.now() - (m.timestamp || 0) < 24 * 3600e3);
      if ((store.getLead(phone) || {}).prefiereAudio || yaPedido) return await this.atenderSinLeer(phone);
      if (ult && ult.text === msgInaudible) return; // no repetir el mismo pedido en cada audio
      await this.decir(phone, msgInaudible);
    } catch (err) {
      console.error(`[FLOW ERROR] Error al procesar audio de +${phone}:`, err.message);
      store.agregarMensaje(phone, { from: 'cliente', text: '🎙️ [Error al descargar/procesar audio]', type: 'audio', mediaId });

      const msgFallo = '¡Hola! No alcancé a reproducir tu audio 🙈 ¿Me podrías escribir por aquí qué duda tienes para ayudarte de inmediato?';
      try {
        await waService.sendTextMessage(phone, msgFallo);
        store.agregarMensaje(phone, { from: 'bot', text: msgFallo, type: 'text' });
      } catch (sendErr) {
        console.error('[FLOW ERROR] No se pudo enviar mensaje de fallback:', sendErr.message);
        // 26-dic: era un corte de red. Cuando vuelva se intenta oír el mismo audio; si no se puede, sale el aviso
        this._alVolverLaRed(phone, async () => {
          let texto = '';
          try {
            const m = await waService.downloadMedia(mediaId);
            const r = await audioService.transcribe(m.buffer, m.mimeType);
            if (r.ok && r.text && !(audioService.esRespuestaSinAudio && audioService.esRespuestaSinAudio(r.text))) texto = r.text.trim();
          } catch (e) { /* sigue sin poderse oír */ }
          if (!texto) return await this.decir(phone, msgFallo);
          store.agregarMensaje(phone, { from: 'cliente', text: `🎙️ "${texto}"`, type: 'audio', mediaId });
          return await this.handleTextMessage(phone, texto);
        });
      }
    }
  }
}

module.exports = new ConversationFlow();
