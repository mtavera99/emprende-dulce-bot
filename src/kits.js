// ============================================================================
// Kits normativos (sanidad, bioseguridad, turismo, droguería, odontología, fotomultas, arriendos, asambleas, bomberos)
// ----------------------------------------------------------------------------
// Embudo corto y con valor primero (diciembre 2026):
//   1. Primer mensaje de 3 líneas, sin precios: gancho + regalo + 2 botones (muestra gratis / ver planes).
//   2. La muestra se genera DENTRO del chat: el cliente escribe nombre y NIT (o cédula/placa/dirección)
//      y recibe el PDF por WhatsApp. Queda registrado quién la pidió y con qué datos, y el seguimiento
//      habla de SU negocio.
//   3. Precios recién después de la muestra (o si los pide).
//   4. Seguimientos: sin descuento hasta el último (18 h). Rescate a los 15 min propio de cada kit.
// ============================================================================
const crypto = require('crypto');

const KITS = ['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'];
const esKit = (producto) => KITS.includes(producto);

// Datos de cada kit para los mensajes nuevos
const INFO = {
  sanidad: {
    emoji: '📋',
    gancho: 'Te armo tu *Plan de Saneamiento Básico 2026-2027* (Res. 2674) con el nombre y NIT de tu negocio, listo para la visita de la Secretaría de Salud',
    regalo: 'Planilla de Recepción de Materias Primas',
    // 13-dic: solo el nombre (12 de 20 se quedaban en el paso del NIT); el NIT se pide después del pago
    pide: 'el *nombre de tu negocio*',
    ejemplo: 'Restaurante El Buen Sabor',
    soloNombre: true,
  },
  bioseguridad: {
    emoji: '💈',
    gancho: 'Te armo tu *Manual de Bioseguridad y PGIRH 2026-2027* (Res. 2827) con el nombre y NIT de tu salón, barbería o spa, listo para la visita de la Secretaría de Salud',
    regalo: 'Planilla BIO-01 de Esterilización',
    pide: 'el *nombre de tu salón o barbería* y el *NIT* (o tu cédula)',
    ejemplo: 'Barbería Estilo 1032456789',
  },
  turismo: {
    emoji: '🏡',
    gancho: 'Te armo tu *Kit RNT + Manual de Sostenibilidad NTS-TS 002* con el nombre y NIT de tu alojamiento, listo para la renovación del RNT (1 de enero al 31 de marzo)',
    regalo: 'Planilla TUR-01 de Control de Agua y Energía',
    pide: 'el *nombre de tu alojamiento* y el *NIT* (o tu cédula); si tienes el número de RNT, agrégalo',
    ejemplo: 'Glamping Las Nubes 1020304050 RNT 123456',
  },
  drogueria: {
    emoji: '💊',
    gancho: 'Te armo tu *Manual de Procesos Res. 1403* y las planillas FAR con el nombre y NIT de tu droguería, listos para la visita IVC',
    regalo: 'Planilla FAR-01 de Temperatura y Humedad',
    pide: 'el *nombre de tu droguería* y el *NIT*',
    ejemplo: 'Droguería San Jorge 900123456',
  },
  odontologia: {
    emoji: '🦷',
    gancho: 'Te armo tu *Manual de Bioseguridad, Esterilización y PGIRASA* (Res. 3100) con el nombre y NIT de tu consultorio, listo para Habilitación',
    regalo: 'Planilla ODO-01 de Control de Autoclave',
    pide: 'el *nombre de tu consultorio* y el *NIT* (o tu cédula)',
    ejemplo: 'Consultorio Sonrisa 52123456',
  },
  fotomultas: {
    emoji: '🚗',
    gancho: 'Te armo tus *Derechos de Petición para fotomultas y comparendos* (Ley 769 y Sentencia C-038) con tus datos, para radicarlos tú mismo gratis por internet',
    regalo: 'Diagnóstico Preliminar de tu fotomulta',
    pide: 'tu *nombre*, tu *cédula* y la *placa* del vehículo',
    ejemplo: 'Carlos Pérez 1020304050 ABC123',
    deQuien: 'cada conductor',
  },
  arriendos: {
    emoji: '🏠',
    gancho: 'Te armo tu *Contrato de Arriendo Ley 820 blindado* + Pagaré y Acta de Inventario con los datos de tu inmueble, sin pagar abogado ni inmobiliaria',
    regalo: 'Acta de Entrega e Inventario',
    pide: 'tu *nombre*, tu *cédula* y la *dirección del inmueble*',
    ejemplo: 'Ana Gómez 43123456 Calle 10 # 20-30 Medellín',
    deQuien: 'cada propietario',
  },
  asambleas: {
    emoji: '🏢',
    gancho: 'Te armo la *convocatoria, el orden del día, los poderes, la planilla de quórum y el acta* de la asamblea de tu conjunto (Ley 675) con su nombre y NIT, listos para imprimir',
    regalo: 'Convocatoria a Asamblea 2027',
    pide: 'el *nombre del conjunto o edificio* y el *NIT*',
    ejemplo: 'Conjunto Residencial Los Pinos 900123456-1',
    deQuien: 'cada conjunto',
  },
  bomberos: {
    emoji: '🧯',
    gancho: 'Te armo tu *Plan de Emergencias y Contingencias 2026-2027* con el nombre de tu negocio: plan de evacuación, brigada, planillas de extintores y botiquín, listo para la visita de Bomberos',
    regalo: 'Lista de Chequeo para la Visita de Bomberos',
    pide: 'el *nombre de tu negocio*',
    ejemplo: 'Restaurante El Buen Sabor',
    soloNombre: true,
  },
};

// Sanidad por sector (12-dic): mismo kit y mismos precios; cambia cómo se le habla al cliente según el anuncio.
// El tipo coincide con TIPOS de src/sanidad/datos.js (los documentos completos ya se arman por tipo de negocio).
const SECTORES_SANIDAD = {
  panaderia: {
    gancho: 'Te armo el *Plan de Saneamiento Básico 2026-2027 para tu panadería* (Res. 2674): limpieza de hornos, latas y amasadora, control de plagas en la bodega de harinas y agua, con el nombre y NIT de tu negocio, listo para la visita de la Secretaría de Salud',
    ejemplo: 'Panadería La Espiga',
  },
  comidas_rapidas: {
    gancho: 'Te armo el *Plan de Saneamiento Básico 2026-2027 para tu negocio de comidas rápidas* (Res. 2674): freidoras y aceite usado, cadena de frío, limpieza y plagas, con el nombre y NIT de tu negocio, listo para la visita de la Secretaría de Salud',
    ejemplo: 'Hamburguesas El Parche',
  },
  charcuteria: {
    gancho: 'Te armo el *Plan de Saneamiento Básico 2026-2027 para tu expendio de carnes* (Res. 2674 y Res. 240 de 2013): cadena de frío, limpieza de tajadora, molino y sierra, control de plagas y residuos, con el nombre y NIT de tu negocio, listo para la visita de la Secretaría de Salud',
    ejemplo: 'Carnes La Mejor',
  },
};
// IDs de anuncios, conjuntos y campañas de cada sector (además van en metaIds de sanidad en productCatalog.js)
const ANUNCIOS_SECTOR = {
  panaderia: ['120250879091530743', '120250879092090743', '120250879094130743', '120250879095270743', '120250879431840743', '120250879433780743', '120250879488790743', '120250879490480743', '120250879491490743', '120250879491780743'], // [CO] Sanidad Panaderías - WA (12-dic)
  comidas_rapidas: ['120250879104750743', '120250879104800743', '120250879106220743', '120250879107480743', '120250879492220743', '120250879493130743', '120250879493830743', '120250879494880743', '120250879496480743', '120250879497580743'], // [CO] Sanidad Comidas Rápidas - WA (12-dic)
  charcuteria: ['120250879095420743', '120250879095470743', '120250879096760743', '120250879098180743', '120250879434690743', '120250879435790743', '120250879505570743', '120250879507360743', '120250879509060743', '120250879510520743'], // [CO] Sanidad Carnicerías - WA (12-dic)
};
const PALABRAS_SECTOR = [
  ['panaderia', /\b(panader\w*|pasteler\w*|reposter\w*|bizcocher\w*|pan)\b/],
  ['charcuteria', /\b(carnicer\w*|expendio(s)? de carnes?|famas?|charcuter\w*|carnes? (de res|de cerdo)|cerdo|pollo crudo|avicola|res 240|resolucion 240)\b/],
  ['comidas_rapidas', /\b(comidas? rapidas?|hamburgues\w*|perros? calientes?|salchipap\w*|pizzer\w*|pizzas?|asaderos?|picadas?|arepas?|empanadas?|food ?truck)\b/],
];
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Sector de Sanidad: primero por el ID del anuncio, después por palabras del anuncio o del mensaje
function sectorDe(adId, texto) {
  const id = String(adId || '');
  if (id) for (const [s, ids] of Object.entries(ANUNCIOS_SECTOR)) if (ids.includes(id)) return s;
  const t = normalizar(texto);
  for (const [s, re] of PALABRAS_SECTOR) if (re.test(t)) return s;
  return null;
}

// lead (opcional): si es Sanidad con sector, el texto se adapta a ese negocio
function info(producto, lead) {
  const base = INFO[producto] || INFO.sanidad;
  const sector = producto === 'sanidad' && lead && SECTORES_SANIDAD[lead.sector];
  return sector ? { ...base, ...sector } : base;
}

// ---------------------------------------------------------------------------
// Mensajes
// ---------------------------------------------------------------------------
// desde: precio más bajo, cuando el primer mensaje ya pedía los precios ("diagnóstico gratis y precios")
function textoGancho(producto, desde = 0, lead) {
  const i = info(producto, lead);
  const precio = desde ? `💰 Planes desde *$${Math.round(desde).toLocaleString('es-CO')}*, pago único.\n\n` : '';
  return `¡Hola! 👋 ${i.gancho}.\n\n` + precio +
    `🎁 Antes de pagar nada, te regalo tu *${i.regalo}* hecha con tus datos, para que veas cómo queda.\n\n` +
    `¿Te la armo? 👇`;
}

function botonesGancho() {
  return [{ id: 'muestra', title: '🎁 Sí, la quiero' }, { id: 'ver_planes', title: '💰 Ver precios' }];
}

function textoPedirDatos(producto, reintento = false, lead) {
  const i = info(producto, lead);
  if (reintento) {
    return `No alcancé a leer bien los datos 🙈 Escríbeme en un solo mensaje ${i.pide}.\n\nEjemplo: _${i.ejemplo}_`;
  }
  return `¡De una! ${i.emoji} Escríbeme en un solo mensaje ${i.pide} y te lo mando en PDF aquí mismo.\n\nEjemplo: _${i.ejemplo}_`;
}

// Después de enviar la muestra: ahora sí, los precios
function textoDespuesMuestraChat(producto, datos, planes) {
  const i = info(producto);
  const [a, b] = planes;
  const quien = datos && datos.nombre ? `*${datos.nombre}*` : 'tu negocio';
  const cop = (v) => '$' + Math.round(Number(v) || 0).toLocaleString('es-CO');
  const extraB = producto === 'fotomultas' ? 'incluye Tutela + Recurso de Reposición'
    : producto === 'arriendos' ? 'incluye Pagaré + 4 Cartas Legales'
      : producto === 'asambleas' ? 'incluye cobro de cartera, presupuesto y paz y salvo'
      : producto === 'bomberos' ? 'incluye señalización, simulacro, cronograma y planillas con fechas de 12 meses'
      : 'te entregamos 4 meses de planillas ya diligenciadas';
  return `Listo 👆 Así queda con los datos de ${quien}. Todos los documentos del paquete salen igual, personalizados.\n\n` +
    `${a.emoji} *${a.nombre}*: *${cop(a.valor)}*\n${b.emoji} *${b.nombre}* (${extraB}): *${cop(b.valor)}*\n\n` +
    `Responde *1* o *2* y te paso los datos de pago ${i.emoji}`;
}

// Rescate a los 15 minutos, propio de los kits
function textoRescateKit(tipo, producto, lead = {}) {
  const i = info(producto, lead);
  const nombre = lead.muestraDatos && lead.muestraDatos.nombre;
  if (tipo === 'datos') {
    return `¿Pudiste hacer la transferencia? 🙌 Si tienes algún problema con Nequi o Daviplata, dime y te ayudo.\n\n` +
      `Apenas me envíes la captura del comprobante te llega tu enlace para descargar todo ${i.emoji}`;
  }
  if (tipo === 'pide_datos') {
    return `Sigo atento 🙌 Cuando puedas, escríbeme ${i.pide} y te mando gratis tu *${i.regalo}* ${i.emoji}`;
  }
  if (producto === 'bomberos' && nombre) return `¿Pudiste abrir la lista de chequeo de *${nombre}*? 🙌 Si te sirvió, te armo el plan de emergencias completo con esos mismos datos: responde *1* o *2*.`;
  if (producto === 'asambleas' && nombre) return `¿Pudiste abrir la convocatoria de *${nombre}*? 🙌 Si te sirvió, te armo el kit completo con esos mismos datos: responde *1* o *2*.`;
  return nombre
    ? `¿Pudiste abrir la planilla de *${nombre}*? 🙌 Si te sirvió, te armo el paquete completo con esos mismos datos: responde *1* o *2*.`
    : `¿Pudiste abrir tu *${i.regalo}*? 🙌 Si te sirvió, te armo el paquete completo: responde *1* o *2*.`;
}

// Seguimientos de los kits: sin descuento hasta el último mensaje.
//   1 (25 min): muestra/valor   2 (2 h): por qué lo piden en la visita   3 (6 h): cierre suave a precio normal
//   4 (18 h): único descuento, último mensaje
function textoSeguimientoKit(paso, producto, lead, ventas) {
  const i = info(producto, lead);
  const cop = ventas.cop;
  const nombre = lead.muestraDatos && lead.muestraDatos.nombre;
  const normales = ventas.preciosPlanes(false, producto);
  const elegido = lead.plan ? normales.find((x) => x.id === lead.plan) : null;
  const listaNormal = normales.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}*`).join('\n');
  if (paso === 1) {
    if (lead.muestraChat) {
      return `${nombre ? `*${nombre}*, ¿` : '¿'}ya revisaste tu ${i.regalo}? 👆 Así quedan *todos* los documentos del paquete con tus datos.\n\n` +
        (elegido ? `¿Te paso los datos para el *${elegido.nombre}* (${cop(ventas.precioDe(lead))})?` : `${listaNormal}\n\nResponde *1* o *2* y te los armo hoy.`);
    }
    return `Así quedan los documentos con los datos de ${i.deQuien || 'cada negocio'} 👆\n\n¿Te armo gratis tu *${i.regalo}*? Escríbeme ${i.pide}.`;
  }
  if (paso === 2) {
    const dato = ventas.textoSeguimiento(3, producto, ventas.precioDe(lead), lead).split('\n\n')[0];
    return `${dato}\n\n` + (elegido ? `¿Te paso los datos para el *${elegido.nombre}*?` : `${listaNormal}\n\nResponde *1* o *2*.`);
  }
  if (paso === 3) {
    return `¿Lo dejamos listo hoy? ${i.emoji} Apenas pagas te llega tu enlace y en pocos minutos tienes todo con tus datos, listo para imprimir.\n\n` +
      (elegido ? `*${elegido.nombre}*: *${cop(ventas.precioDe(lead))}*. Escríbeme "sí" y te paso los datos.` : `${listaNormal}\n\nResponde *1* o *2*.`);
  }
  // Paso 4: único descuento
  const desc = ventas.preciosPlanes(true, producto);
  const elegidoD = lead.plan ? desc.find((x) => x.id === lead.plan) : null;
  const lista = desc.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(ventas.precioNormal(producto, x.id))}`).join('\n');
  return elegidoD
    ? `Último mensaje, para no molestarte 🙏 Solo por hoy te dejo el *${elegidoD.nombre}* en *${cop(elegidoD.valor)}* en lugar de ${cop(ventas.precioNormal(producto, elegidoD.id))}. Si lo quieres, escríbeme "sí". Si no, no te vuelvo a escribir ${i.emoji}`
    : `Último mensaje, para no molestarte 🙏 Solo por hoy te dejo los dos planes con descuento:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir ${i.emoji}`;
}

// ---------------------------------------------------------------------------
// Lectura de los datos que el cliente escribe en el chat
// ---------------------------------------------------------------------------
const RUIDO = /(\b(mi negocio se llama|se llama|el nombre (de mi negocio )?es|nombre del negocio|nombre|nit|cedula|c[ée]dula|c\.?c|rnt|reps|placa|n[uú]mero|y el)\b[:.]?)|\bN\.?I\.?T\.?(?=\s|$)/gi;

function limpiarNombre(t) {
  return String(t || '')
    .replace(RUIDO, ' ')
    .replace(/[|,;:*_"“”]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/\s+(es|y|con)$/i, '')
    .slice(0, 80);
}

// "William Salinas", "ana maria gomez": 2 a 5 palabras, solo letras y sin palabras de frase
const NO_NOMBRE = new Set(['tengo', 'una', 'un', 'me', 'mi', 'mis', 'de', 'del', 'la', 'el', 'los', 'las', 'hace', 'no', 'si', 'quiero', 'multa', 'multas',
  'fotomulta', 'fotomultas', 'comparendo', 'comparendos', 'informacion', 'precio', 'precios', 'gracias', 'hola', 'por', 'favor', 'que', 'como', 'para',
  'con', 'es', 'son', 'esta', 'pero', 'ya', 'muestra', 'gratis', 'diagnostico', 'kit', 'carro', 'moto', 'casa', 'apartamento', 'inquilino', 'arriendo',
  'notificacion', 'indebida', 'buenas', 'buenos', 'dias', 'tardes', 'noches', 'ok', 'listo', 'vale', 'bueno', 'claro', 'perfecto', 'megusta', 'gusta']);
function pareceNombre(t) {
  const s = String(t || '').trim();
  if (!/^[A-Za-zÁÉÍÓÚÑÜáéíóúñü.' ]+$/.test(s)) return false;
  const pal = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean);
  return pal.length >= 2 && pal.length <= 5 && pal.every((w) => w.length >= 2 && !NO_NOMBRE.has(w));
}

function leerDatos(producto, texto) {
  let t = String(texto || '').replace(/\s+/g, ' ').trim();
  // Un correo no es nombre de negocio (13-dic: la muestra salió con el correo del cliente)
  t = t.replace(/\S+@\S+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length < 4 || t.length > 300 || /[?¿]/.test(t)) return null;
  const datos = {};
  if (producto === 'fotomultas') {
    const placa = t.match(/\b([A-Za-z]{3})\s?-?(\d{2}[A-Za-z0-9])\b/);
    if (placa) { datos.placa = (placa[1] + placa[2]).toUpperCase(); t = t.replace(placa[0], ' '); }
  }
  if (producto === 'arriendos') {
    const dir = t.match(/\b(calle|cl|cll|carrera|cra|kr|kra|cr|avenida|av|diagonal|dg|transversal|tv|tr|manzana|mz)\b\.?\s.*$/i);
    if (dir) { datos.direccion = dir[0].slice(0, 120).trim(); t = t.slice(0, dir.index); }
  }
  if (producto === 'turismo') {
    const rnt = t.match(/\brnt\b\D{0,4}(\d{4,8})/i);
    if (rnt) { datos.rnt = rnt[1]; t = t.replace(rnt[0], ' '); }
  }
  if (producto === 'odontologia') {
    const reps = t.match(/\breps\b\D{0,4}([\d-]{6,20})/i);
    if (reps) { datos.reps = reps[1]; t = t.replace(reps[0], ' '); }
  }
  // NIT o cédula: el número más largo con 5 a 15 dígitos (admite puntos, guion y dígito de verificación)
  const nums = [...t.matchAll(/\d[\d.\- ]{3,18}\d/g)].map((m) => ({ txt: m[0], dig: m[0].replace(/\D/g, '') }))
    .filter((n) => n.dig.length >= 5 && n.dig.length <= 15)
    .sort((a, b) => b.dig.length - a.dig.length);
  if (!nums.length) {
    // Fotomultas y Arriendos: con el nombre basta (cédula, placa o dirección quedan en blanco en la muestra)
    if ((producto === 'fotomultas' || producto === 'arriendos') && pareceNombre(t)) {
      datos.nombre = limpiarNombre(t);
      datos.cedula = '';
      return datos;
    }
    return null;
  }
  const doc = nums[0];
  t = t.replace(doc.txt, ' ');
  const nombre = limpiarNombre(t);
  if (nombre.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length < 2) return null;
  datos.nombre = nombre;
  if (producto === 'fotomultas' || producto === 'arriendos') datos.cedula = doc.txt.replace(/[^\d-]/g, '');
  else datos.nit = doc.txt.replace(/[^\d.\-]/g, '').replace(/^[.\-]+|[.\-]+$/g, '');
  return datos;
}

// ---------------------------------------------------------------------------
// Generación de la muestra y enlace temporal para que WhatsApp la descargue
// ---------------------------------------------------------------------------
const MUESTRAS = new Map(); // token -> { producto, datos, at }
const TTL = 6 * 60 * 60 * 1000;

function generarPdf(producto, datos) {
  const D = require(`./${producto}/documentos`);
  if (datos.ejemplo && D.ejemploLleno) return D.ejemploLleno({ nombre: datos.nombre, nit: datos.nit });
  if (producto === 'fotomultas') return D.muestra({ nombre: datos.nombre, cedula: datos.cedula, placa: datos.placa });
  if (producto === 'arriendos') return D.muestra({ nombre: datos.nombre, cedula: datos.cedula, direccion: datos.direccion || '' });
  return D.muestra({ nombre: datos.nombre, nit: datos.nit, rnt: datos.rnt || '', reps: datos.reps || '' });
}

function nombreArchivo(producto, datos) {
  const base = String(datos.placa || datos.nombre || 'Muestra').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  const pref = { sanidad: 'Planilla_Recepcion', bioseguridad: 'Planilla_BIO01', turismo: 'Planilla_TUR01', drogueria: 'Planilla_FAR01', odontologia: 'Planilla_ODO01', fotomultas: 'Diagnostico_Fotomulta', arriendos: 'Acta_Inventario', asambleas: 'Convocatoria_Asamblea', bomberos: 'Lista_Chequeo_Bomberos' }[producto] || 'Muestra';
  return `${datos.ejemplo ? 'Ejemplo_lleno' : pref}_${base}.pdf`;
}

// Guarda los datos y devuelve el enlace temporal (el PDF se genera al pedirlo, no se guarda en disco)
function crearEnlace(host, producto, datos) {
  const ahora = Date.now();
  for (const [k, v] of MUESTRAS) if (ahora - v.at > TTL) MUESTRAS.delete(k);
  const token = crypto.randomBytes(12).toString('hex');
  MUESTRAS.set(token, { producto, datos, at: ahora });
  return { url: `${host}/mc/${token}`, nombre: nombreArchivo(producto, datos) };
}

function montar(app) {
  app.get('/mc/:token', (req, res) => {
    const m = MUESTRAS.get(String(req.params.token || ''));
    res.set('Cache-Control', 'private, no-store');
    if (!m || Date.now() - m.at > TTL) return res.status(410).send('Este enlace de muestra ya venció. Pide uno nuevo por WhatsApp.');
    try {
      const pdf = generarPdf(m.producto, m.datos);
      res.set({ 'Content-Type': 'application/pdf', 'Content-Length': pdf.length, 'Content-Disposition': `inline; filename="${nombreArchivo(m.producto, m.datos)}"` });
      res.end(pdf);
    } catch (e) {
      console.error('[KITS] No se pudo generar la muestra:', e.message);
      res.status(500).send('No se pudo generar la muestra.');
    }
  });
}

module.exports = {
  KITS, esKit, info, sectorDe, SECTORES_SANIDAD, ANUNCIOS_SECTOR, textoGancho, botonesGancho, textoPedirDatos, textoDespuesMuestraChat,
  textoRescateKit, textoSeguimientoKit, leerDatos, pareceNombre, generarPdf, crearEnlace, montar, _MUESTRAS: MUESTRAS,
};
