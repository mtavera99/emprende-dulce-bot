const fs = require('fs');
const path = require('path');

// ============================================================================
// 💾 PERSISTENCIA EN DISCO - ESTÁNDAR BIKERPRO / RENDER
//
// 1. Detecta /var/data (Render Persistent Disk) o DATA_DIR configurado.
//    Si no existe o estamos en desarrollo local, cae a ./data
// 2. Escritura atómica (guarda en .tmp y renombra) para evitar corrupción de
//    archivos si el proceso se reinicia o se despliega en medio de una escritura.
// ============================================================================

const DISCO_RENDER = '/var/data';
const DIR =
  process.env.DATA_DIR ||
  (fs.existsSync(DISCO_RENDER) ? DISCO_RENDER : path.join(__dirname, '..', 'data'));

if (!fs.existsSync(DIR)) {
  fs.mkdirSync(DIR, { recursive: true });
}

const LEADS_FILE = path.join(DIR, 'leads.json');
const ORDERS_FILE = path.join(DIR, 'pedidos.json');
const CONVS_FILE = path.join(DIR, 'conversations.json');
const SETTINGS_FILE = path.join(DIR, 'settings.json');
const DELIVERY_FILE = path.join(DIR, 'delivery-statuses.json');
const MEDIA_DIR = path.join(DIR, 'media');
if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });
const EXT_MIME = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

// Origen de una venta, a partir de la atribución guardada en el lead
function origenDeLead(lead) {
  if (!lead) return { canal: 'Directo / sin dato', detalle: '' };
  const ref = lead.referral || {};
  const metodo = lead.metodoDeteccion || '';
  if (ref.source_id || ref.source_url || ref.headline || metodo.startsWith('META')) {
    return {
      canal: 'Anuncio de Meta',
      detalle: [ref.headline, ref.source_id ? `ID ${ref.source_id}` : (lead.adId ? `ID ${lead.adId}` : '')].filter(Boolean).join(' · '),
      adId: ref.source_id || lead.adId || null,
      ctwaClid: ref.ctwa_clid || lead.ctwaClid || null,
      metodo
    };
  }
  if (lead.organico) return { canal: 'Orgánico (reel)', detalle: lead.organicoGuia || '', metodo: 'ORGANICO_PALABRA' };
  if (metodo.startsWith('TEXT_KEYWORD')) return { canal: 'Mensaje con palabra clave', detalle: metodo.replace('TEXT_KEYWORD_', '').toLowerCase(), metodo };
  if (metodo) return { canal: 'Directo / sin dato', detalle: metodo, metodo };
  return { canal: 'Directo / sin dato', detalle: '' };
}

function loadJSON(filePath, defaultVal = {}) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error(`[STORE] Error leyendo ${filePath}:`, err.message);
  }
  return defaultVal;
}

function saveJSON(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.error(`[STORE] Error guardando ${filePath}:`, err.message);
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  }
}

// Estados en memoria
let leads = loadJSON(LEADS_FILE, {});
let orders = loadJSON(ORDERS_FILE, {});
let conversations = loadJSON(CONVS_FILE, {});
// 27-dic: chats y clientes se guardan uno por uno en un diario (src/disco.js), no el archivo completo en cada mensaje
const discoLeads = require('./disco').abrir(LEADS_FILE, leads);
const discoConvs = require('./disco').abrir(CONVS_FILE, conversations);
let deliveryStatuses = loadJSON(DELIVERY_FILE, []);
let settings = loadJSON(SETTINGS_FILE, {
  precioOferta: 10000,
  nequiNumero: process.env.NEQUI_NUMERO || '3058742138',
  nequiTitular: process.env.NEQUI_TITULAR || 'Manuel Tavera',
  daviplataNumero: process.env.DAVIPLATA_NUMERO || '3058742138',
  llaveNumero: process.env.LLAVE_NUMERO || '3058742138',
  driveLink: process.env.GOOGLE_DRIVE_LINK || 'https://drive.google.com/drive/folders/1k5L4D-td0Qsyurc8bWxBkKLTBGIrv3fX?usp=sharing',
  driveLinkMoldes: process.env.GOOGLE_DRIVE_LINK_MOLDES || 'https://drive.google.com/drive/folders/15Mnij3UurwpXKG4Da_sdt77mfUGQPGx5?usp=sharing',
  driveLinkMuebles: process.env.GOOGLE_DRIVE_LINK_MUEBLES || '',
  botWhatsApp: process.env.BOT_WHATSAPP || '+573105652478',
  modoAutoEntregaLeona: true
});

// Valores nuevos para instalaciones que ya tenían settings.json guardado
if (!settings.precioDescuento) settings.precioDescuento = Number(process.env.PRECIO_DESCUENTO) || 8000;
if (!settings.productoPorDefecto) settings.productoPorDefecto = process.env.PRODUCTO_POR_DEFECTO || 'moldes';

if (settings.driveLinkMuebles === undefined) settings.driveLinkMuebles = process.env.GOOGLE_DRIVE_LINK_MUEBLES || '';

if (!settings.driveLinkMoldes) {
  settings.driveLinkMoldes = process.env.GOOGLE_DRIVE_LINK_MOLDES || 'https://drive.google.com/drive/folders/15Mnij3UurwpXKG4Da_sdt77mfUGQPGx5?usp=sharing';
}

const store = {
  // Carpeta de Google Drive de respaldo de cada producto ('' si no hay)
  driveDe(producto) {
    const s = settings;
    // Sanidad no tiene carpeta: sus documentos se generan para cada negocio
    // Solo los packs viejos tienen carpeta. 21-dic: guías y demás caían en la carpeta de helados (recetas de postres).
    if (!['helados', 'upsell_helados', 'moldes', 'muebles'].includes(producto)) return '';
    const link = producto === 'moldes' ? s.driveLinkMoldes : producto === 'muebles' ? s.driveLinkMuebles : s.driveLink;
    return String(link || '').trim();
  },

  getDir() {
    return DIR;
  },

  esDiscoPersistente() {
    return DIR.startsWith(DISCO_RENDER) || !!process.env.DATA_DIR;
  },

  // --------------------------------------------------------------------------
  // Configuración
  // --------------------------------------------------------------------------
  getSettings() {
    return settings;
  },

  updateSettings(newSettings) {
    // Los campos vacíos no borran el valor guardado
    const limpios = Object.fromEntries(Object.entries(newSettings || {}).filter(([, v]) => v !== undefined));
    settings = { ...settings, ...limpios };
    saveJSON(SETTINGS_FILE, settings);
    return settings;
  },

  registrarEstadoEntrega(status = {}) {
    const event = {
      id: status.id || null,
      recipientId: status.recipient_id || null,
      status: status.status || 'unknown',
      timestamp: status.timestamp ? Number(status.timestamp) * 1000 : Date.now(),
      conversation: status.conversation || null,
      pricing: status.pricing || null,
      errors: status.errors || []
    };
    deliveryStatuses.unshift(event);
    deliveryStatuses = deliveryStatuses.slice(0, 200);
    saveJSON(DELIVERY_FILE, deliveryStatuses);
    return event;
  },

  estadosEntrega() {
    return deliveryStatuses.slice();
  },

  // --------------------------------------------------------------------------
  // Leads & Prospectos
  // --------------------------------------------------------------------------
  getLead(phone) {
    return leads[phone] || null;
  },

  saveLead(phone, data) {
    const existing = leads[phone] || {
      phone,
      createdAt: Date.now(),
      status: 'NUEVO', // NUEVO, INTERESADO, ESPERA_PAGO, PAGADO, PAUSADO
      paused: false,
      step: 'INICIO',
      seguimientosEnviados: 0,
      ultimoSeguimiento: 0,
      lastInteraction: Date.now()
    };
    leads[phone] = {
      ...existing,
      ...data,
      phone,
      lastInteraction: Date.now()
    };
    discoLeads.guardar(phone);
    // 27-dic: aviso al celular cuando un cliente queda esperando a una persona
    if (data && data.pidePersona && data.pidePersona !== existing.pidePersona) require('./avisos').persona(phone);
    return leads[phone];
  },

  getAllLeads() {
    return Object.values(leads).sort((a, b) => (b.lastInteraction || 0) - (a.lastInteraction || 0));
  },

  // --------------------------------------------------------------------------
  // Conversaciones e Historial de Mensajes
  // --------------------------------------------------------------------------
  todasLasConversaciones() {
    return conversations;
  },

  obtenerConversacion(phone) {
    if (!conversations[phone]) {
      conversations[phone] = {
        phone,
        messages: [],
        perfil: {},
        ultimoDelCliente: 0,
        ultimoDelBot: 0,
        pausado: false,
        atendido: false,
        esperaComprobante: false
      };
    }
    return conversations[phone];
  },

  agregarMensaje(phone, { from, text, type = 'text', mediaUrl = null, wamid = null, mediaId = null, timestamp = Date.now() }) {
    const conv = store.obtenerConversacion(phone);
    if (!conv.messages) conv.messages = [];

    // Solo cuenta lo que escribe el cliente: lo del operador no abre ni alarga las 24 h de WhatsApp (20-dic)
    const esCliente = from === 'cliente';
    if (esCliente) {
      conv.ultimoDelCliente = timestamp;
      conv.atendido = false; // Nuevo mensaje reactiva la necesidad de atención si el bot no está pausado
    } else {
      conv.ultimoDelBot = timestamp;
    }

    const msgObj = {
      from,
      text,
      type,
      mediaUrl,
      wamid,
      timestamp
    };
    if (mediaId) msgObj.mediaId = mediaId; // 21-dic: para recuperar notas de voz (audios del dueño)

    conv.messages.push(msgObj);

    // Bounded memory: últimos 60 mensajes para mantener el panel rápido y ligero
    if (conv.messages.length > 60) {
      conv.messages = conv.messages.slice(-60);
    }

    discoConvs.guardar(phone);
    store.saveLead(phone, { lastMessage: text, lastInteraction: timestamp });
    // Contestó en un chat que está atendiendo una persona (bot en pausa)
    if (esCliente && conv.pausado && Date.now() - timestamp < 60000 && conv.messages.some((m) => m.from === 'operador')) require('./avisos').persona(phone);
    return msgObj;
  },

  actualizarPerfil(phone, perfil) {
    const conv = store.obtenerConversacion(phone);
    conv.perfil = { ...conv.perfil, ...perfil };
    discoConvs.guardar(phone);
  },

  marcarAtendido(phone, atendido = true) {
    const conv = store.obtenerConversacion(phone);
    conv.atendido = !!atendido;
    discoConvs.guardar(phone);
  },

  // Pausa / Human takeover (silencia el bot para que hable el operador)
  setPaused(phone, isPaused) {
    const conv = store.obtenerConversacion(phone);
    conv.pausado = !!isPaused;
    discoConvs.guardar(phone);
    store.saveLead(phone, { paused: !!isPaused });
    return conv.pausado;
  },

  isPaused(phone) {
    const conv = conversations[phone];
    return !!(conv && conv.pausado);
  },

  // --------------------------------------------------------------------------
  // Pedidos y Ventas
  // --------------------------------------------------------------------------
  // 21-dic: compras reales (pedidos verificados o entregados) para decirle al cliente cuántas van
  contarCompras() {
    return Object.values(orders).filter((o) => o.status === 'VERIFICADO' || o.status === 'ENTREGADO').length;
  },

  todosLosPedidos() {
    return Object.values(orders).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  },

  obtenerPedido(id) {
    return orders[id] || null;
  },

  obtenerPedidoPorTelefono(phone) {
    return Object.values(orders).reverse().find(o => o.phone === phone);
  },

  pedidosDeTelefono(phone) {
    return Object.values(orders).filter(o => o.phone === phone).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  },

  crearPedido(phone, orderData = {}) {
    const lead = store.getLead(phone);
    // Comprador que está pagando el upsell: el pedido es del pack Emprende Dulce aunque quede en revisión manual
    const prodId = orderData.producto || (lead && lead.esperaUpsell ? 'upsell_helados' : null) || (lead && lead.producto) || 'helados';

    // 1. Si ya existe un pedido PENDIENTE para este mismo teléfono, NO crear un duplicado;
    // actualizar el existente con los nuevos datos recibidos.
    const pedidoExistente = Object.values(orders).find(
      o => o.phone === phone && o.status === 'PENDIENTE'
    );
    if (pedidoExistente) {
      const actualizacion = {
        ...orderData,
        producto: prodId,
        updatedAt: Date.now()
      };
      delete actualizacion.id;
      delete actualizacion.createdAt;
      return store.actualizarPedido(pedidoExistente.id, actualizacion);
    }

    const id = `DULCE-${Date.now().toString().slice(-6)}`;
    const nombreProd = { moldes: 'Mega Pack +2.000 Moldes y Patrones de Costura en PDF', muebles: 'Mega Pack de Carpintería y Muebles en Melamina 2026', sanidad: 'Plan de Saneamiento Básico y Planillas de Sanidad 2026-2027', bioseguridad: 'Manual de Bioseguridad y PGIRH 2026-2027 (Peluquerías y Barberías)', turismo: 'Kit RNT + Manual de Sostenibilidad Turística 2026-2027 (Airbnb y Hoteles)', drogueria: 'Manual de Procesos Res. 1403 y Planillas para Droguerías 2026-2027', odontologia: 'Bioseguridad, Esterilización y PGIRASA para Odontología 2026-2027 (Res. 3100)', fotomultas: 'Kit Fotomultas y Prescripción de Comparendos Colombia (Ley 769 / C-038)', arriendos: 'Kit Blindaje Jurídico para Propietarios / Arrendadores (Ley 820 de 2003)', asambleas: 'Kit Asamblea de Propiedad Horizontal 2027 (Ley 675 de 2001)', bomberos: 'Kit Visita de Bomberos · Plan de Emergencias y Contingencias 2026-2027', upsell_helados: 'Pack Emprende Dulce 2026 (upsell)' }[prodId]
      || 'Colección Completa Emprende Dulce 2026 (3 Libros + 3 Bonos)';
    const driveLink = store.driveDe(prodId);

    const order = {
      id,
      phone,
      origen: origenDeLead(lead),
      producto: prodId,
      product: nombreProd,
      amount: require('./ventas').precioDe({ ...(lead || {}), producto: prodId }),
      status: 'PENDIENTE', // PENDIENTE, VERIFICADO, RECHAZADO, ENTREGADO
      createdAt: Date.now(),
      paymentMethod: 'NEQUI',
      reference: null,
      comprobanteUrl: null,
      ocrData: null,
      aprobadoPor: null,
      driveLink,
      ...orderData
    };
    orders[id] = order;
    saveJSON(ORDERS_FILE, orders);
    require('./avisos').pedido(order);
    store.saveLead(phone, { status: 'CON_CUENTA', activeOrderId: id, producto: prodId });
    return order;
  },

  actualizarPedido(id, data) {
    if (!orders[id]) return null;
    orders[id] = { ...orders[id], ...data, updatedAt: Date.now() };
    saveJSON(ORDERS_FILE, orders);
    require('./avisos').pedido(orders[id]);
    return orders[id];
  },

  aprobarPedido(id, { reference = null, aprobadoPor = 'operador' } = {}) {
    const ord = store.actualizarPedido(id, {
      status: 'VERIFICADO',
      reference: reference || orders[id]?.reference || 'MANUAL-OK',
      aprobadoPor,
      verifiedAt: Date.now()
    });
    if (ord) {
      // Auto-descartar cualquier otro pedido PENDIENTE duplicado de este mismo teléfono
      Object.values(orders).forEach(o => {
        if (o.phone === ord.phone && o.id !== ord.id && o.status === 'PENDIENTE') {
          o.status = 'DESCARTADO';
          o.motivoDescarte = `Auto-resuelto tras aprobar pedido principal ${ord.id}`;
          o.discardedAt = Date.now();
        }
      });
      saveJSON(ORDERS_FILE, orders);

      store.saveLead(ord.phone, { status: 'PAGADO', paidAt: Date.now(), producto: ord.producto || 'helados', productoFijado: true });
      const conv = store.obtenerConversacion(ord.phone);
      if (conv) {
        conv.esperaComprobante = false;
        discoConvs.guardar(ord.phone);
      }
    }
    return ord;
  },

  rechazarPedido(id, motivo = 'Comprobante no válido o ilegible') {
    const ord = store.actualizarPedido(id, {
      status: 'RECHAZADO',
      motivoRechazo: motivo,
      rejectedAt: Date.now()
    });
    return ord;
  },

  descartarPedido(id, motivo = 'Descartado manualmente por operador (sin notificar)') {
    const ord = store.actualizarPedido(id, {
      status: 'DESCARTADO',
      motivoDescarte: motivo,
      discardedAt: Date.now()
    });
    if (ord) {
      // Liberar al lead de pedido pendiente activo si corresponde
      const lead = store.getLead(ord.phone);
      if (lead && lead.activeOrderId === id) {
        store.saveLead(ord.phone, { activeOrderId: null });
      }
    }
    return ord;
  },

  pedidosPendientes() {
    // Deduplica por teléfono para que nunca se muestren múltiples tarjetas del mismo cliente
    const seenPhones = new Set();
    return Object.values(orders)
      .filter(o => o.status === 'PENDIENTE')
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter(o => {
        if (seenPhones.has(o.phone)) return false;
        seenPhones.add(o.phone);
        return true;
      });
  },

  pedidosVerificados() {
    return Object.values(orders)
      .filter(o => o.status === 'VERIFICADO' || o.status === 'ENTREGADO')
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  },

  // --------------------------------------------------------------------------
  // Seguimientos / Remarketing
  // --------------------------------------------------------------------------
  // Escribió un solo mensaje (el saludo del anuncio) y no volvió a contestar
  soloSaludo(conv) {
    return ((conv && conv.messages) || []).filter((m) => m.from === 'cliente').length <= 1;
  },

  // Hora del último mensaje escrito por el cliente (hasta el 20-dic ultimoDelCliente también subía con los del operador)
  ultimoDelCliente(conv) {
    const m = [...((conv && conv.messages) || [])].reverse().find((x) => x.from === 'cliente' && x.timestamp);
    const g = (conv && conv.ultimoDelCliente) || 0;
    return m && g ? Math.min(m.timestamp, g) : g;
  },

  // Seguimientos pendientes. Reglas:
  // - nunca a quien ya compró, tiene un comprobante en revisión, pidió no recibir mensajes o está en manos del operador
  // - solo dentro de las 24 h desde el último mensaje del cliente (ventana de WhatsApp)
  // - el paso siguiente sale cuando pasó su tiempo mínimo y al menos 90 min desde el anterior;
  //   si ya pasaron 18 h se salta directo al último paso. El horario de silencio lo controla seguimiento.js
  obtenerCandidatosSeguimiento() {
    const ahora = Date.now();
    const M = 60 * 1000;
    const H = 60 * M;
    const ESPERA = { 1: 25 * M, 2: 2 * H, 3: 6 * H, 4: 18 * H };
    const candidatos = [];

    for (const [phone, lead] of Object.entries(leads)) {
      if (lead.status === 'PAGADO' || store.compradorDe(phone, lead.producto)) continue;
      if (lead.paused || lead.optOut || lead.noLeSirve) continue;
      if (store.comprobantePendiente(phone)) continue;
      const conv = conversations[phone];
      if (!conv || !conv.ultimoDelCliente || conv.pausado) continue;
      // Prometió pagar después y no ha vuelto a escribir: solo recibe el recordatorio acordado (seguimiento.js)
      const ultCliente = store.ultimoDelCliente(conv);
      if (lead.pagoPospuesto && ultCliente <= lead.pagoPospuesto.at) continue;
      // 26-dic: volvió a escribir, pero lo último que dijo fue otra vez "mañana": tampoco se le insiste
      if (lead.pagoPospuesto) {
        const v = require('./ventas'), ultC = [...(conv.messages || [])].reverse().find((m) => m.from !== 'bot' && m.from !== 'operador');
        if (v.pagoPospuestoActivo(lead, ahora) && ultC && (v.esPagoPospuesto(ultC.text || '') || v.pideEspera(ultC.text || ''))) continue;
      }

      const tiempoDesdeCliente = ahora - ultCliente;
      if (tiempoDesdeCliente >= 23.5 * H) continue;
      const enviados = lead.seguimientosEnviados || 0;
      if (enviados >= 4) continue;
      // Separación mínima entre seguimientos seguidos (si el cliente no ha respondido entre ellos)
      const ultimo = lead.ultimoSeguimiento || 0;
      if (ultimo > ultCliente && ahora - ultimo < 1.5 * H) continue;

      let paso = enviados + 1;
      if (tiempoDesdeCliente >= ESPERA[4]) paso = 4;
      // 20-dic: quien solo saludó recibe 3 seguimientos, no 4 (se salta el de las 6 h): hay clientes bloqueando el número
      if (paso === 3 && store.soloSaludo(conv)) paso = 4;
      if (tiempoDesdeCliente < ESPERA[paso]) continue;
      candidatos.push({ phone, paso, lead, conv });
    }
    return candidatos;
  },

  // Tiene una venta aprobada (de cualquier producto, o del indicado)
  yaCompro(phone, producto = null) {
    return Object.values(orders).some(o => o.phone === phone && (o.status === 'VERIFICADO' || o.status === 'ENTREGADO') && (!producto || (o.producto || 'helados') === producto));
  },

  // Compró este producto (el upsell de Emprende Dulce cuenta como el pack de postres). Sin producto: cualquier compra.
  compradorDe(phone, producto = null) {
    if (!producto) return store.yaCompro(phone);
    if (producto === 'helados' || producto === 'upsell_helados') return store.yaCompro(phone, 'helados') || store.yaCompro(phone, 'upsell_helados');
    return store.yaCompro(phone, producto);
  },

  // Mandó un comprobante que sigue en revisión del operador
  comprobantePendiente(phone) {
    return Object.values(orders).some(o => o.phone === phone && (o.status === 'PENDIENTE' || o.status === 'POR_ACREDITAR'));
  },

  leadsConPrueba() {
    return Object.entries(leads).filter(([, l]) => l.prueba && l.prueba.token).map(([phone, lead]) => ({ phone, lead }));
  },

  setLeadPrecio(phone, precio) {
    const lead = store.getLead(phone);
    if (!lead) return;
    lead.precioOfrecido = Number(precio) || 10000;
    lead.precioProducto = lead.producto || null;
    discoLeads.guardar(phone);
  },

  registrarSeguimientoEnviado(phone, paso) {
    const lead = store.getLead(phone);
    if (!lead) return;
    lead.seguimientosEnviados = paso;
    lead.ultimoSeguimiento = Date.now();
    discoLeads.guardar(phone);
  },

  // --------------------------------------------------------------------------
  // Comprobantes (imágenes recibidas por WhatsApp)
  // --------------------------------------------------------------------------
  dataDir() { return DIR; },

  guardarMedia(phone, buffer, mimeType = 'image/jpeg') {
    if (!buffer || !buffer.length) return null;
    const ext = EXT_MIME[String(mimeType).toLowerCase()] || 'jpg';
    const nombre = `${String(phone).replace(/\D/g, '')}_${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(MEDIA_DIR, nombre), buffer);
    return `/panel/media/${nombre}`;
  },

  rutaMedia(nombre) {
    const limpio = path.basename(String(nombre || ''));
    if (!/^[0-9]+_[0-9]+\.(jpg|png|webp|gif|ogg|m4a)$/.test(limpio)) return null;
    const f = path.join(MEDIA_DIR, limpio);
    return fs.existsSync(f) ? f : null;
  },

  origenDeLead,

  // Ventas confirmadas agrupadas por producto y por origen
  resumenVentas() {
    const ventas = Object.values(orders).filter(o => o.status === 'VERIFICADO' || o.status === 'ENTREGADO' || o.status === 'POR_ACREDITAR');
    const porProducto = {};
    const porOrigen = {};
    for (const o of ventas) {
      const prod = o.producto || 'helados';
      const origen = (o.origen && o.origen.canal) || origenDeLead(leads[o.phone]).canal;
      porProducto[prod] = porProducto[prod] || { ventas: 0, recaudo: 0, manuales: 0 };
      porProducto[prod].ventas += 1;
      porProducto[prod].recaudo += Number(o.amount) || 0;
      if (!o.aprobadoPor || o.aprobadoPor === 'operador' || o.aprobadoPor === 'panel') porProducto[prod].manuales += 1;
      const k = `${prod}|${origen}`;
      porOrigen[k] = porOrigen[k] || { producto: prod, origen, ventas: 0, recaudo: 0 };
      porOrigen[k].ventas += 1;
      porOrigen[k].recaudo += Number(o.amount) || 0;
    }
    const leadsPorProducto = {};
    Object.values(leads).forEach(l => { const p = l.producto || 'helados'; leadsPorProducto[p] = (leadsPorProducto[p] || 0) + 1; });
    return { porProducto, porOrigen: Object.values(porOrigen).sort((a, b) => b.ventas - a.ventas), leadsPorProducto, total: ventas.length };
  },

  // --------------------------------------------------------------------------
  // Métricas y KPIs
  // --------------------------------------------------------------------------
  metricas() {
    const allOrders = Object.values(orders);
    const verified = allOrders.filter(o => o.status === 'VERIFICADO' || o.status === 'ENTREGADO' || o.status === 'POR_ACREDITAR');
    const pending = allOrders.filter(o => o.status === 'PENDIENTE');
    const totalRecaudo = verified.reduce((sum, o) => sum + (Number(o.amount) || 10000), 0);

    const hoy0 = require('./resumenNegocio').periodos().hoy.desde;
    const pedidosHoy = verified.filter(o => (o.verifiedAt || o.createdAt || 0) >= hoy0);
    const recaudoHoy = pedidosHoy.reduce((sum, o) => sum + (Number(o.amount) || 10000), 0);

    const allLeads = Object.values(leads);
    const leadsHoy = allLeads.filter(l => (l.createdAt || 0) >= hoy0);

    const tasaCierre = allLeads.length > 0 ? ((verified.length / allLeads.length) * 100).toFixed(1) : 0;
    const esperandoHumano = Object.values(conversations).filter(c => c.pausado || (!c.atendido && c.ultimoDelCliente > c.ultimoDelBot)).length;

    return {
      pedidosHoy: pedidosHoy.length,
      recaudoHoy,
      totalVentas: verified.length,
      totalRecaudo,
      pedidosPendientes: pending.length,
      conComprobante: pending.filter(p => !!p.comprobanteUrl || !!p.ocrData).length,
      leadsTotales: allLeads.length,
      leadsHoy: leadsHoy.length,
      tasaCierre,
      esperandoHumano,
      discoPersistente: store.esDiscoPersistente(),
      rutaDisco: DIR
    };
  }
};

module.exports = store;
