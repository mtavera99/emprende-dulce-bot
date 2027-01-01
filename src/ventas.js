// ============================================================================
// Reglas y textos de venta por producto
// ----------------------------------------------------------------------------
// Un solo lugar para: precios (normal y descuento), contenido REAL de cada pack
// (lo usa también la IA para no inventar), textos de seguimiento, horario de
// silencio y detección de intención (pagar, pedir muestra, rechazar, etc.).
// ============================================================================
const fs = require('fs');
const path = require('path');
const store = require('./store');

const PUBLIC = path.join(__dirname, '../public/descargas');
const TZ = 'America/Bogota';

// ---------------------------------------------------------------------------- precios
// Productos con precio propio en productCatalog (muebles: $15.000 / $12.000). Los demás usan el precio del panel.
function preciosPropios(producto) {
  const p = producto && require('./productCatalog').PRODUCTOS[producto];
  return p && p.precioPropio ? p : null;
}

// Módulo de planes de cada producto: moldes, sanidad, bioseguridad, turismo, drogueria y odontologia
function planesDe(producto) {
  if (producto === 'moldes') return require('./planes');
  if (producto === 'sanidad') return require('./sanidad/planes');
  if (producto === 'bioseguridad') return require('./bioseguridad/planes');
  if (producto === 'turismo') return require('./turismo/planes');
  if (producto === 'drogueria') return require('./drogueria/planes');
  if (producto === 'odontologia') return require('./odontologia/planes');
  if (producto === 'fotomultas') return require('./fotomultas/planes');
  if (producto === 'arriendos') return require('./arriendos/planes');
  if (producto === 'asambleas') return require('./asambleas/planes');
  if (producto === 'bomberos') return require('./bomberos/planes');
  return null;
}
// Hay planes para elegir en este producto (moldes solo cuando existe el contenido premium)
function conPlanes(producto) {
  const pl = planesDe(producto);
  return !!pl && pl.hayPlanes();
}

// Moldes con planes (src/planes.js): Emprendedor y Taller Master tienen precio propio; el Básico usa el del panel.
// Sanidad, Bioseguridad, Turismo y Droguería: siempre por plan; sin plan elegido vale lo del Plan Personalizado.
function planMoldes(producto, plan) {
  if (producto === 'sanidad') {
    const S = require('./sanidad/planes');
    return S.PLANES[plan] || S.PLANES.personalizado;
  }
  if (producto === 'bioseguridad') {
    const B = require('./bioseguridad/planes');
    return B.PLANES[plan] || B.PLANES.personalizado;
  }
  if (producto === 'turismo') {
    const T = require('./turismo/planes');
    return T.PLANES[plan] || T.PLANES.personalizado;
  }
  if (producto === 'drogueria') {
    const F = require('./drogueria/planes');
    return F.PLANES[plan] || F.PLANES.personalizado;
  }
  if (producto === 'odontologia') {
    const O = require('./odontologia/planes');
    return O.PLANES[plan] || O.PLANES.personalizado;
  }
  if (producto === 'fotomultas') {
    const FM = require('./fotomultas/planes');
    return FM.PLANES[plan] || FM.PLANES.personalizado;
  }
  if (producto === 'arriendos') {
    const AR = require('./arriendos/planes');
    return AR.PLANES[plan] || AR.PLANES.personalizado;
  }
  if (producto === 'asambleas') {
    const AS = require('./asambleas/planes');
    return AS.PLANES[plan] || AS.PLANES.personalizado;
  }
  if (producto === 'bomberos') {
    const BO = require('./bomberos/planes');
    return BO.PLANES[plan] || BO.PLANES.personalizado;
  }
  if (producto !== 'moldes' || !plan || plan === 'basico') return null;
  const planes = require('./planes');
  return planes.activo(plan) ? planes.PLANES[plan] : null;
}

function precioNormal(producto, plan) {
  const pl = planMoldes(producto, plan);
  if (pl) return pl.precio;
  const p = preciosPropios(producto);
  return p ? p.precio : Number(store.getSettings().precioOferta) || 10000;
}

function precioDescuento(producto, plan) {
  const pl = planMoldes(producto, plan);
  if (pl) return pl.descuento;
  const p = preciosPropios(producto);
  return p ? p.precioDescuento : Number(store.getSettings().precioDescuento) || Number(process.env.PRECIO_DESCUENTO) || 8000;
}

// Precios de los planes que se pueden vender hoy (con o sin el descuento de seguimiento)
function preciosPlanes(conDescuento = false, producto = 'moldes') {
  const planes = planesDe(producto);
  return planes.disponibles().map((id) => ({ ...planes.info(id), valor: conDescuento ? precioDescuento(producto, id) : precioNormal(producto, id) }));
}

// Precio que se le ofreció a este cliente (quien ya recibió $7.000 lo conserva).
// Una oferta hecha para otro producto no cuenta (precioProducto marca de qué producto era).
function precioDe(lead) {
  const co = lead && lead.combo && require('./combo').activo(lead); // 29-dic: el combo vale lo que se acordó, por las dos guías
  if (co) return co.precio;
  const prod = lead && lead.producto;
  const ofrecido = lead && Number(lead.precioOfrecido);
  if (ofrecido && (!lead.precioProducto || lead.precioProducto === prod)) return ofrecido;
  return precioNormal(prod, lead && lead.plan);
}

function cop(v) {
  return '$' + Math.round(Number(v) || 0).toLocaleString('es-CO');
}

// ---------------------------------------------------------------------------- horario
// No se escriben seguimientos entre las 9 p. m. y las 7 a. m. (hora de Colombia)
function horaColombia(ms = Date.now()) {
  return Number(new Date(ms).toLocaleString('en-US', { timeZone: TZ, hour: 'numeric', hour12: false })) % 24;
}

function enHorarioSilencio(ms = Date.now()) {
  const h = horaColombia(ms);
  const desde = Number(process.env.SILENCIO_DESDE || 21);
  const hasta = Number(process.env.SILENCIO_HASTA || 7);
  return desde > hasta ? (h >= desde || h < hasta) : (h >= desde && h < hasta);
}

// ---------------------------------------------------------------------------- contenido real
function manifestMoldes() {
  try { return JSON.parse(fs.readFileSync(path.join(PUBLIC, 'moldes/manifest.json'), 'utf8')); } catch (_) { return { colecciones: [], totales: {} }; }
}

function manifestMuebles() {
  const m = require('./muebles/portal').manifest();
  return m && m.categorias ? { guias: [], bonos: [], ...m } : { categorias: [], guias: [], bonos: [], totales: {}, muestra: {} };
}

// Qué recibe cada plan de sanidad y bioseguridad (para el mensaje de pago y la IA)
const INCLUYE_SANIDAD = {
  personalizado: 'el Plan de Saneamiento con los 4 programas, POES, cronogramas, carteles y las 10 planillas con los datos de tu negocio',
  llave: 'el Plan de Saneamiento completo y las planillas de los 4 meses ya armadas con tus fechas, equipos y personal, listas para imprimir',
};
const INCLUYE_BIOSEGURIDAD = {
  personalizado: 'el Manual de Bioseguridad y PGIRH (Res. 2827/2006 y 2117/2010), cronogramas, 6 carteles normativos y las 6 planillas BIO-01 a BIO-06 con los datos de tu salón o barbería',
  llave: 'el Manual de Bioseguridad y PGIRH completo, 6 carteles y las planillas BIO-01 a BIO-06 de 4 meses ya diligenciadas con tus fechas, esterilización, pesos RH1 y personal, listas para imprimir y firmar',
};

const INCLUYE_TURISMO = {
  personalizado: 'el Manual de Sostenibilidad Turística (NTS-TS 002) en PDF y Word editable, Política ESCNNA, Matriz Legal, guía de renovación RNT, 6 carteles para enmarcar y las 6 planillas TUR-01 a TUR-06 con los datos de tu alojamiento',
  llave: 'el Kit RNT + Manual NTS-TS 002 completo, 6 carteles para enmarcar y las planillas TUR-01 a TUR-06 de 4 meses ya diligenciadas (consumos, residuos, mantenimiento, satisfacción y chequeo RNT), listas para imprimir y archivar',
};

const INCLUYE_DROGUERIA = {
  personalizado: 'el Manual de Procesos y Procedimientos (Res. 1403/2007) en PDF y Word editable, cronograma anual, 6 carteles normativos, checklist IVC y las 6 planillas FAR-01 a FAR-06 personalizadas con el nombre, NIT y Director Técnico de tu droguería',
  llave: 'el Manual Res. 1403 completo, 6 carteles y las planillas FAR-01 a FAR-06 de 4 meses ya diligenciadas (Temp/Humedad AM y PM, Nevera 2-8 °C, Actas de Recepción Técnica, FEFO y limpieza), listas para imprimir y firmar',
};

const INCLUYE_ODONTOLOGIA = {
  personalizado: 'el Manual de Bioseguridad, Esterilización y PGIRASA (Res. 3100/2019 y Dec. 351/2014) en PDF y Word editable, cronograma anual, 6 carteles clínicos, checklist de Habilitación y las 6 planillas ODO-01 a ODO-06 personalizadas con el nombre, NIT y REPS de tu consultorio odontológico',
  llave: 'el Manual Res. 3100 completo, 6 carteles clínicos y las planillas ODO-01 a ODO-06 de 4 meses ya diligenciadas (Ciclos Autoclave, Test Biológico de Esporas, Limpieza de Unidad Dental, Residuos RH1, Guardián y Temp/Humedad), listas para imprimir y firmar',
};

const INCLUYE_FOTOMULTAS = {
  personalizado: 'el Derecho de Petición de Prescripción (>3 años, Art. 159 Ley 769), la Solicitud de Revocatoria Directa por Indebida Notificación y Sentencia C-038/2020 (PDF y Word editable) y la Guía de radicación gratuita PQRSD/SIMIT personalizados con tu cédula, placa y comparendo',
  llave: 'todo el Plan Personalizado + la Acción de Tutela por silencio administrativo (15 días hábiles) + la Solicitud de Audiencia Virtual / Recurso de Reposición en PDF y Word editable, todo personalizado con tus datos',
};

const INCLUYE_ARRIENDOS = {
  personalizado: 'el Contrato de Arrendamiento Vivienda Urbana blindado (Ley 820/2003), el Contrato de Local Comercial y el Acta de Entrega e Inventario Detallado (PDF y Word editable) personalizados con los datos de tu inmueble',
  llave: 'todo el Plan Personalizado + Pagaré con Espacios en Blanco + Carta de Instrucciones (Art. 622 C.Co.) + Pack de 4 Cartas Legales (Mora, Preaviso 3 meses, Incremento IPC y Paz y Salvo) + Checklist Anti-Morosos, todo en PDF y Word editable',
};

const INCLUYE_BOMBEROS = {
  personalizado: 'el Plan de Emergencias y Contingencias del establecimiento, la Lista de Chequeo para la Visita de Bomberos, el Plan de Evacuación con croquis, el Acta de la Brigada de Emergencias, las planillas de inspección de extintores y botiquín y el cartel de números de emergencia, todo en PDF y Word editable con el nombre y NIT de tu negocio',
  llave: 'todo el Kit Visita de Bomberos + planillas con las fechas de los 12 meses ya puestas + Señalización para imprimir (8 señales) + Guion, evaluación y acta de Simulacro + Programa de Capacitación con registro de asistencia + Cronograma Anual + Inspección de Seguridad Locativa + Procedimiento de Gas y Cocina, en PDF y Word editable',
};

const INCLUYE_ASAMBLEAS = {
  personalizado: 'la Convocatoria a Asamblea Ordinaria, el Orden del Día con guía de desarrollo, el Formato de Poder, la Planilla de Asistencia y Quórum, el Modelo de Acta (PDF y Word editable) y la Guía Rápida de la Ley 675, todo con el nombre y NIT de la copropiedad',
  llave: 'todo el Kit Asamblea + Convocatoria Extraordinaria y Segunda Convocatoria + Presupuesto y Cuotas por Coeficiente + 3 Cartas de Cobro y Certificado de Deuda (Art. 48) + Paz y Salvo + Informe de Gestión del Administrador + Formatos de Convivencia, en PDF y Word editable',
};

function infoPack(producto, guia = null) {
  if (producto === 'guias') {
    const g = guia && require('./guias/catalogo').get(guia);
    return {
      producto, nombre: g ? g.titulo : 'Guía Visual PDF', emoji: (g && g.icono) || '📘',
      queIncluye: g ? `la guía completa *${g.titulo}*${require('./guias/catalogo').tamano(g) ? ` (${require('./guias/catalogo').tamano(g)}, en PDF)` : ' en PDF'}` : 'la guía completa en PDF',
    };
  }
  if (producto === 'fotomultas') {
    return {
      producto,
      nombre: 'Kit de Derechos de Petición para Fotomultas y Prescripción de Comparendos Colombia (Ley 769 / C-038)',
      emoji: '🚗',
      queIncluye: INCLUYE_FOTOMULTAS.personalizado,
      incluye: INCLUYE_FOTOMULTAS,
    };
  }
  if (producto === 'arriendos') {
    return {
      producto,
      nombre: 'Kit Blindaje Jurídico para Propietarios / Arrendadores Colombia (Ley 820 de 2003)',
      emoji: '🏠',
      queIncluye: INCLUYE_ARRIENDOS.personalizado,
      incluye: INCLUYE_ARRIENDOS,
    };
  }
  if (producto === 'bomberos') {
    return {
      producto,
      nombre: 'Kit Visita de Bomberos · Plan de Emergencias y Contingencias 2026-2027',
      emoji: '🧯',
      queIncluye: INCLUYE_BOMBEROS.personalizado,
      incluye: INCLUYE_BOMBEROS,
    };
  }
  if (producto === 'asambleas') {
    return {
      producto,
      nombre: 'Kit Asamblea de Propiedad Horizontal 2027 (Ley 675 de 2001)',
      emoji: '🏢',
      queIncluye: INCLUYE_ASAMBLEAS.personalizado,
      incluye: INCLUYE_ASAMBLEAS,
    };
  }
  if (producto === 'odontologia') {
    return {
      producto,
      nombre: 'Manual de Bioseguridad, Esterilización y PGIRASA Res. 3100 para Odontología 2026-2027',
      emoji: '🦷',
      queIncluye: INCLUYE_ODONTOLOGIA.personalizado,
      incluye: INCLUYE_ODONTOLOGIA,
      registros: require('./odontologia/contenido').REGISTROS,
    };
  }
  if (producto === 'drogueria') {
    return {
      producto,
      nombre: 'Manual de Procesos Res. 1403 y Planillas para Droguerías 2026-2027',
      emoji: '💊',
      queIncluye: INCLUYE_DROGUERIA.personalizado,
      incluye: INCLUYE_DROGUERIA,
      registros: require('./drogueria/contenido').REGISTROS,
    };
  }
  if (producto === 'turismo') {
    return {
      producto,
      nombre: 'Kit RNT + Manual de Sostenibilidad Turística 2026-2027 (Airbnb y Hoteles)',
      emoji: '🏡',
      queIncluye: INCLUYE_TURISMO.personalizado,
      incluye: INCLUYE_TURISMO,
      registros: require('./turismo/contenido').REGISTROS,
    };
  }
  if (producto === 'bioseguridad') {
    return {
      producto,
      nombre: 'Manual de Bioseguridad y PGIRH 2026-2027 (Peluquerías, Barberías y Spa de Uñas)',
      emoji: '💈',
      queIncluye: INCLUYE_BIOSEGURIDAD.personalizado,
      incluye: INCLUYE_BIOSEGURIDAD,
      registros: require('./bioseguridad/contenido').REGISTROS,
    };
  }
  if (producto === 'sanidad') {
    return {
      producto,
      nombre: 'Plan de Saneamiento Básico y Planillas de Sanidad 2026-2027',
      emoji: '📋',
      queIncluye: INCLUYE_SANIDAD.personalizado,
      incluye: INCLUYE_SANIDAD,
      registros: require('./sanidad/contenido').REGISTROS,
    };
  }
  if (producto === 'muebles') {
    const m = manifestMuebles();
    const T = m.totales || {};
    return {
      producto,
      nombre: 'Mega Pack de Carpintería y Muebles en Melamina 2026',
      emoji: '🪚',
      queIncluye: `los ${(T.planos || 0).toLocaleString('es-CO')} planos, las ${T.guias || 4} guías y los ${T.bonos || 2} bonos`,
      categorias: m.categorias,
      muestra: m.muestra || {},
      totales: { planos: T.planos || 0, disenos: T.disenos || 0, categorias: T.categorias || 0, piezas: T.piezas || 0 },
    };
  }
  if (producto === 'moldes') {
    const m = manifestMoldes();
    const T = m.totales || {};
    return {
      producto,
      nombre: 'Mega Pack de Moldes de Costura 2026',
      emoji: '🧵',
      queIncluye: 'las 10 colecciones de moldes y los 4 bonos',
      colecciones: m.colecciones.map((c) => ({ id: c.id, titulo: c.titulo, prendas: c.prendas.map((p) => `${p.nombre} (${p.n_tallas} tallas)`) })),
      totales: { patrones: T.patrones || 34, moldes: T.moldes || 1210, imprimibles: T.moldes_imprimibles || 2420, hojas: T.hojas_carta || 3764 },
    };
  }
  return {
    producto: 'helados',
    nombre: 'Colección Emprende Dulce 2026',
    emoji: '🍰',
    queIncluye: 'los 3 libros y los 3 bonos',
  };
}

// Texto que se le da a la IA para que solo hable de lo que el pack trae de verdad
function conocimiento(producto, lead = {}) {
  if (producto === 'guias') {
    const cat = require('./guias/catalogo');
    const g = lead.guia && cat.get(lead.guia);
    if (!g) return 'PRODUCTO: guía visual en PDF. Pregunta qué guía le interesa y no inventes contenidos.';
    const co = require('./combo').activo(lead);
    return `${co ? require('./combo').paraIA(co) + '\n' : ''}PRODUCTO: ${g.titulo}. Guía visual en PDF de ${g.paginas || ''} páginas con ${g.fichas || ''} fichas ilustradas (una por tema: ilustración, paso a paso, dato clave, error común y aplicación práctica). Si preguntan cuánto trae, di siempre "${cat.tamano(g)}": son la misma guía, no dos cosas. Se entrega al instante por este chat con un enlace personal, se lee en el celular o se imprime.
PARA QUIÉN: ${g.publico || 'quien quiere aprender el tema desde cero'}.
CONTENIDO (unidades): ${(g.unidades || []).join(' · ')}.
${((t) => (t.length ? `TEMAS (índice completo, una ficha por tema): ${t.map((u, i) => `Unidad ${i + 1}, ${u.unidad}: ${u.temas.join('; ')}`).join('. ')}.
Si pregunta si trae un tema, contesta con esta lista y di en qué unidad está; si no está, dilo con honestidad y nombra lo más cercano. ${lead.indiceEnviado === g.slug ? 'El índice ya se le mandó como imagen más arriba.' : 'Si quiere ver el índice completo, dile que escriba *índice* y le llega.'}\n` : ''))(cat.temas(g.slug))}${g.resumen ? `RESUMEN: ${g.resumen}\n` : ''}PRECIO: ${cop(Math.min(precioDe(lead), cat.precio(g)))} pago único (no es suscripción)${precioDe(lead) < cat.precio(g) ? `. Es el precio especial que ya se le ofreció a este cliente (el normal es ${cop(cat.precio(g))}): respétalo y nunca le digas que cuesta ${cop(cat.precio(g))}` : ''}. Pago por Nequi, Daviplata o Bre-B.
MUESTRA GRATIS: hay una muestra en PDF con la portada y las primeras fichas; ofrécela si duda.
NO INCLUYE (dilo con honestidad): asesoría personalizada, curso en video ni soporte técnico de un profesional; es material educativo.`;
  }
  const p = infoPack(producto);
  if (producto === 'fotomultas') {
    const FM = require('./fotomultas/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para conductores y motociclistas en Colombia con fotomultas o comparendos en SIMIT. Es digital: se entrega por este chat con un enlace personal donde ingresas tu nombre, cédula, placa, número y fecha de comparendo y Secretaría de Movilidad, y descargas al instante tus documentos listos para radicar gratis por internet.
PLANES (pago único):
- ${FM.personalizado.nombre}: ${cop(FM.personalizado.precio)}. Incluye ${INCLUYE_FOTOMULTAS.personalizado}.
- ${FM.llave.nombre}: ${cop(FM.llave.precio)}. Incluye ${INCLUYE_FOTOMULTAS.llave}.
VISTA PREVIA GRATIS: antes de pagar, el cliente entra al enlace, escribe su placa y fecha del comparendo y descarga gratis su Diagnóstico Preliminar en PDF.
NO INCLUYE (dilo con honestidad): representación presencial de abogado ni garantía absoluta de eliminación (son formatos jurídicos personalizados bajo Ley 769/2002 y Sentencia C-038/2020; la decisión final la toma la Secretaría de Movilidad o el juez según las pruebas del expediente).`;
  }
  if (producto === 'arriendos') {
    const AR = require('./arriendos/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para propietarios de apartamentos, casas, apartaestudios o locales en Colombia que arriendan directo sin inmobiliaria. Es digital: se entrega por este chat con un enlace personal donde ingresas los datos de tu inmueble y descargas al instante tus contratos y formatos en PDF y Word editable.
PLANES (pago único):
- ${AR.personalizado.nombre}: ${cop(AR.personalizado.precio)}. Incluye ${INCLUYE_ARRIENDOS.personalizado}.
- ${AR.llave.nombre}: ${cop(AR.llave.precio)}. Incluye ${INCLUYE_ARRIENDOS.llave}.
VISTA PREVIA GRATIS: antes de pagar, el cliente entra al enlace, escribe su nombre y dirección del inmueble y descarga gratis su Acta de Entrega e Inventario en PDF.
NO INCLUYE (dilo con honestidad): gastos de notaría (autenticación de firmas) ni representación judicial en demandas.`;
  }
  if (producto === 'bomberos') {
    const BO = require('./bomberos/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para dueños de restaurantes, panaderías, tiendas, peluquerías y demás establecimientos abiertos al público en Colombia que se preparan para la visita de inspección del Cuerpo de Bomberos (seguridad humana y protección contra incendios). Es digital: se entrega por este chat con un enlace personal donde se ingresan los datos del negocio y se descargan al instante los documentos en PDF y Word editable.
PLANES (pago único):
- ${BO.personalizado.nombre}: ${cop(BO.personalizado.precio)}. Incluye ${INCLUYE_BOMBEROS.personalizado}.
- ${BO.llave.nombre}: ${cop(BO.llave.precio)}. Incluye ${INCLUYE_BOMBEROS.llave}.
QUÉ REVISA BOMBEROS EN LA VISITA (puedes explicarlo): extintores cargados con la recarga vigente y señalizados, salidas y pasillos libres, señalización de evacuación, instalaciones eléctricas y de gas en buen estado, botiquín, y la documentación: plan de emergencias, brigada o responsable, planillas de inspección y registro de capacitación y simulacro. Normas: Ley 1575 de 2012, Resolución 0661 de 2014, Decreto 1072 de 2015, NSR-10 Títulos J y K, NTC 2885.
MUESTRA GRATIS: el cliente escribe el nombre de su negocio y recibe gratis la Lista de Chequeo para la Visita de Bomberos en PDF.
CÓMO HABLAR DEL TRÁMITE: el kit le deja lista la documentación y le muestra qué corregir para la visita. La inspección y el concepto los hace el Cuerpo de Bomberos de su ciudad (en algunas ciudades el trámite tiene un costo que se paga directamente a Bomberos). No digas que nosotros expedimos certificados ni que garantizamos que aprueben la visita; si lo pregunta, explícalo con naturalidad y sin restarle valor al kit.
NO INCLUYE (dilo con honestidad si lo preguntan): la recarga de extintores, el botiquín ni las señales físicas (las señales del plan Llave en Mano son para imprimir), ni la visita del inspector.`;
  }
  if (producto === 'asambleas') {
    const AS = require('./asambleas/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para administradores de conjuntos residenciales, edificios y copropiedades en Colombia (y para miembros del consejo de administración). Es digital: se entrega por este chat con un enlace personal donde se ingresan los datos de la copropiedad (nombre, NIT, dirección, administrador, fecha y hora de la asamblea) y se descargan al instante los documentos en PDF y Word editable.
PLANES (pago único):
- ${AS.personalizado.nombre}: ${cop(AS.personalizado.precio)}. Incluye ${INCLUYE_ASAMBLEAS.personalizado}.
- ${AS.llave.nombre}: ${cop(AS.llave.precio)}. Incluye ${INCLUYE_ASAMBLEAS.llave}.
REGLAS DE LA LEY 675 QUE PUEDES EXPLICAR: la asamblea ordinaria se hace dentro de los 3 meses siguientes al cierre del período presupuestal (normalmente enero a marzo); la convocatoria se envía con al menos 15 días calendario de anticipación (Art. 39); si no hay quórum, la segunda convocatoria es el tercer día hábil siguiente a las 8:00 p. m. (Art. 41); el quórum es más de la mitad de los coeficientes (Art. 45); ciertas decisiones necesitan el 70 % (Art. 46); el acta se firma por presidente y secretario y se entrega en 20 días hábiles (Art. 47).
MUESTRA GRATIS: el cliente escribe el nombre del conjunto y el NIT y recibe gratis la Convocatoria a Asamblea en PDF.
NO INCLUYE (dilo con honestidad): asesoría jurídica personalizada, revisión del reglamento propio de la copropiedad, plataforma de votación virtual ni los estados financieros (los prepara el contador). Son formatos de referencia que cada copropiedad ajusta a su reglamento.`;
  }
  if (producto === 'odontologia') {
    const O = require('./odontologia/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para consultorios odontológicos independientes, clínicas dentales, consultorios de ortodoncia, endodoncia y rehabilitación oral en Colombia. Es digital: se entrega por este chat con un enlace personal; los documentos se generan al instante con los datos del consultorio (nombre, NIT o cédula, código REPS, dirección, ciudad, odontólogo responsable, número de unidades dentales, autoclave y gestor de residuos).
PLANES (pago único):
- ${O.personalizado.nombre}: ${cop(O.personalizado.precio)}. Incluye ${INCLUYE_ODONTOLOGIA.personalizado}.
- ${O.llave.nombre}: ${cop(O.llave.precio)}. Incluye todo lo anterior + las planillas ODO-01 a ODO-06 de 4 meses ya diligenciadas automáticamente (Ciclos de Autoclave 134°C/121°C, Test Biológico de Esporas semanal, Limpieza de Unidad Dental entre pacientes, Residuos Biosanitarios RH1, Guardián Cortopunzantes y Temp/Humedad), listas solo para imprimir y firmar. Quien compre el Personalizado puede subir al Llave en Mano pagando la diferencia (${cop(O.llave.precio - O.personalizado.precio)}).
CONTENIDO EXACTO: Manual de Bioseguridad, Central de Esterilización (Spaulding) y PGIRASA conforme a la Resolución 3100 de 2019 y Decreto 351 de 2014 (PDF y Word .docx editable), protocolos de limpieza/desinfección de unidad dental, precauciones estándar y EPP, protocolo de accidente con riesgo biológico, ruta de esterilización, manejo de cortopunzantes y residuos biosanitarios, cronograma anual, 6 carteles clínicos normativos, checklist de Habilitación Secretaría de Salud y planillas ${p.registros.map((r) => `${r.codigo} ${r.titulo}`).join('; ')}.
VISTA PREVIA GRATIS: antes de pagar, el cliente abre un enlace, escribe el nombre y NIT/REPS de su consultorio odontológico y descarga gratis su planilla ODO-01 de Control de Ciclos de Autoclave personalizada.
NO INCLUYE (dilo con honestidad si preguntan): certificados externos (calibración/mantenimiento del autoclave, pruebas físicas de esporas, manifiestos del gestor PGIRASA, carnés de vacunación Hepatitis B ni licencia de rayos X — el documento trae el checklist para anexar esos soportes a la carpeta).`;
  }
  if (producto === 'drogueria') {
    const F = require('./drogueria/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para droguerías independientes, farmacias-droguerías, tiendas naturistas y depósitos en Colombia. Es digital: se entrega por este chat con un enlace personal; los documentos se generan al instante con los datos de la droguería (nombre, NIT o cédula, dirección, ciudad, Director Técnico — Regente o Expendedor —, áreas delimitadas y neveras de cadena de frío).
PLANES (pago único):
- ${F.personalizado.nombre}: ${cop(F.personalizado.precio)}. Incluye ${INCLUYE_DROGUERIA.personalizado}.
- ${F.llave.nombre}: ${cop(F.llave.precio)}. Incluye todo lo anterior + las planillas FAR-01 a FAR-06 de 4 meses ya diligenciadas automáticamente (Temperatura Ambiente 15-25 °C y Humedad 45-65 % AM y PM, Nevera Cadena de Frío 2-8 °C, Actas de Recepción Técnica, FEFO y limpieza), listas solo para imprimir y firmar. Quien compre el Personalizado puede subir al Llave en Mano pagando la diferencia (${cop(F.llave.precio - F.personalizado.precio)}).
CONTENIDO EXACTO: Manual de Procesos y Procedimientos conforme a la Resolución 1403 de 2007 y Decreto 780 de 2016 (PDF y Word .docx editable), selección, adquisición, recepción técnica INVIMA, almacenamiento FIFO/FEFO, control ambiental, dispensación, devoluciones, PGIRASA, módulo opcional de inyectología, cronograma anual, 6 carteles normativos, checklist IVC Secretaría de Salud y planillas ${p.registros.map((r) => `${r.codigo} ${r.titulo}`).join('; ')}.
VISTA PREVIA GRATIS: antes de pagar, el cliente abre un enlace, escribe el nombre y NIT de su droguería y descarga gratis su planilla FAR-01 de Temperatura Ambiente y Humedad personalizada.
NO INCLUYE (dilo con honestidad si preguntan): certificados externos (calibración ONAC de termohigrómetros, fumigación, manifiestos del gestor PGIRASA ni la credencial del Director Técnico — el documento sale con el espacio listo para la firma del Regente o Expendedor de la droguería).`;
  }
  if (producto === 'turismo') {
    const T = require('./turismo/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para viviendas turísticas (Airbnb, apartaestudios, fincas), glampings, hostales y hoteles en Colombia. Es digital: se entrega por este chat con un enlace personal; los documentos se generan al instante con los datos del alojamiento (nombre, NIT o cédula, número RNT, dirección, ciudad, habitaciones y anfitrión).
PLANES (pago único):
- ${T.personalizado.nombre}: ${cop(T.personalizado.precio)}. Incluye ${INCLUYE_TURISMO.personalizado}.
- ${T.llave.nombre}: ${cop(T.llave.precio)}. Incluye todo lo anterior + las planillas TUR-01 a TUR-06 de 4 meses ya diligenciadas (consumos de agua/energía, residuos, mantenimientos, encuestas y autoevaluación NTS-TS 002), listas solo para imprimir y archivar. Quien compre el Personalizado puede subir al Llave en Mano pagando la diferencia (${cop(T.llave.precio - T.personalizado.precio)}).
CONTENIDO EXACTO: Manual de Sostenibilidad Turística bajo Norma Técnica Sectorial NTS-TS 002 (PDF y Word .docx editable), Política de Sostenibilidad, Cláusula y Aviso Obligatorio ESCNNA (Ley 679/2001), Matriz de Requisitos Legales, Matriz de Aspectos e Impactos, protocolo check-in/TRA/SIRE, cronograma anual, 6 carteles normativos listos para enmarcar, guía de renovación RNT (antes del 31 de marzo) y planillas ${p.registros.map((r) => `${r.codigo} ${r.titulo}`).join('; ')}.
VISTA PREVIA GRATIS: antes de pagar, el cliente abre un enlace, escribe el nombre y NIT/RNT de su alojamiento y descarga gratis su planilla TUR-01 personalizada.
NO INCLUYE (dilo con honestidad si preguntan): nosotros no hacemos el trámite directo en Cámara de Comercio (RNT), TRA MinCIT ni Migración Colombia (SIRE); el paquete trae la documentación completa y la guía paso a paso para tener todo al día.`;
  }
  if (producto === 'bioseguridad') {
    const B = require('./bioseguridad/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para peluquerías, barberías, spa de uñas (manicure y pedicure), estudios de cejas/pestañas y centros de estética en Colombia. Es digital: se entrega por este chat con un enlace personal; los documentos se generan al instante con los datos del establecimiento (nombre, NIT o cédula, dirección, ciudad, puestos, equipos de esterilización y personal).
PLANES (pago único):
- ${B.personalizado.nombre}: ${cop(B.personalizado.precio)}. Incluye ${INCLUYE_BIOSEGURIDAD.personalizado}.
- ${B.llave.nombre}: ${cop(B.llave.precio)}. Incluye todo lo anterior + las planillas BIO-01 a BIO-06 de 4 meses ya diligenciadas automáticamente con fechas, ciclos de esterilización, limpieza diaria, registro RH1 de bolsa roja y guardián, toallas y chequeo mensual, listas solo para imprimir y firmar. Quien compre el Personalizado puede subir al Llave en Mano pagando la diferencia (${cop(B.llave.precio - B.personalizado.precio)}).
CONTENIDO EXACTO: Manual de Bioseguridad y PGIRH según Resolución 2827 de 2006, Resolución 2117 de 2010 y Decreto 351 de 2014 (en PDF y en Word .docx editable), protocolos de limpieza/desinfección/esterilización de tijeras, máquinas, cuchillas y alicates, uso obligatorio de EPP, separación de residuos (bolsa roja biosanitarios, guardián rígido cortopunzantes, bolsa blanca y negra), protocolo ante accidente cortopunzante, cronograma anual, 6 carteles normativos imprimibles, checklist de visita IVC de Secretaría de Salud y planillas ${p.registros.map((r) => `${r.codigo} ${r.titulo}`).join('; ')}.
VISTA PREVIA GRATIS: antes de pagar, el cliente abre un enlace, escribe el nombre y NIT de su salón o barbería y descarga gratis su planilla BIO-01 de Esterilización de Herramientas personalizada.
NO INCLUYE (dilo con honestidad si preguntan): el contrato o manifiestos de recolección de bolsa roja/guardián (lo expide el gestor ambiental autorizado), certificados de fumigación, cursos de bioseguridad ni vacunas; el paquete trae la guía exacta de qué certificados externos anexar. Tampoco incluye visitas presenciales.`;
  }
  if (producto === 'sanidad') {
    const S = require('./sanidad/planes').PLANES;
    return `PRODUCTO: ${p.nombre}, para restaurantes, panaderías, cafeterías, comidas rápidas, cocinas ocultas, charcuterías y otros negocios de alimentos en Colombia. Es digital: se entrega por este chat con un enlace personal; los documentos se generan con los datos del negocio (nombre, NIT o cédula, dirección, ciudad, encargado, manipuladores, neveras y congeladores) que el cliente llena en su enlace o responde por WhatsApp después de pagar.
PLANES (pago único):
- ${S.personalizado.nombre}: ${cop(S.personalizado.precio)}. Incluye ${INCLUYE_SANIDAD.personalizado}.
- ${S.llave.nombre}: ${cop(S.llave.precio)}. Incluye todo lo anterior + las planillas de 4 meses (el tiempo entre visitas de la Secretaría de Salud) ya diligenciadas automáticamente con las fechas de cada día o semana, neveras, temperaturas dentro de norma, limpieza, agua potable, plagas, higiene y personal, listas solo para imprimir y firmar. Si preguntan por ayuda o asesoría para llenar las planillas, recomiéndales el Plan Llave en Mano porque ya se las entregamos llenas. Quien compró el Personalizado puede pasar al Llave en Mano pagando la diferencia (${cop(S.llave.precio - S.personalizado.precio)}).
CONTENIDO EXACTO: Plan de Saneamiento Básico según el artículo 26 de la Resolución 2674 de 2013 (en PDF y en Word para ajustarlo), con los 4 programas obligatorios: Limpieza y Desinfección (con POES por superficie y equipo y tabla para preparar las soluciones de hipoclorito), Manejo de Residuos Sólidos (bolsas blanca, verde y negra de la Resolución 2184 de 2019 y aceite usado), Control Integral de Plagas y Abastecimiento de Agua Potable. También trae salud y capacitación del personal (programa de 10 horas al año), cronograma de limpieza, cronograma de actividades de 12 meses, 6 carteles, la carpeta de la visita con la lista de certificados externos y estas planillas: ${p.registros.map((r) => `${r.codigo} ${r.titulo}`).join('; ')}.
VISTA PREVIA GRATIS: antes de pagar, el cliente abre un enlace, escribe el nombre de su negocio y su NIT y descarga gratis la planilla de Recepción de Materias Primas con sus datos. El resto se ve con candado.
CASOS ESPECIALES: Para hogares geriátricos, colegios o guarderías, aclara que sí sirve al 100 % para el área de cocina y alimentación (Res. 2674 de 2013), pero no incluye la parte clínica/enfermería ni residuos hospitalarios (PGIRASA). Para cocinas ocultas o negocios en casa de almuerzos/refrigerios sí sirve perfecto.
FORMATOS: El Plan de Saneamiento viene en Word (.docx) editable y en PDF; las 10 planillas y los 6 carteles vienen en PDF listos para imprimir (NO vienen en Excel porque ya van personalizadas y calculadas automáticamente para imprimir directo).
NO INCLUYE (dilo con claridad si preguntan): el certificado de fumigación (lo da una empresa de control de plagas con concepto sanitario), el certificado de lavado del tanque, el certificado médico de los manipuladores ni el curso de manipulación de alimentos: el paquete trae la guía de qué certificados conseguir. Tampoco incluye visitas presenciales ni trámites ante la Secretaría. Cada secretaría puede pedir formatos adicionales; por eso el plan viene también en Word.`;
  }
  if (producto === 'muebles') {
    // Por diseño: cuántas medidas tiene y sus rangos (la lista completa de medidas no cabe en el mensaje a la IA)
    const r = (xs) => { const u = [...new Set(xs)].sort((a, b) => a - b); return u.length > 1 ? `${u[0]} a ${u[u.length - 1]}` : `${u[0]}`; };
    const lista = p.categorias.map((c) => `- ${c.id} ${c.nombre} (${c.planos} planos): ` +
      c.disenos.map((d) => `${d.nombre} (${d.medidas.length} planos; ancho ${r(d.medidas.map((m) => m.A))} mm, alto ${r(d.medidas.map((m) => m.H))} mm, fondo ${r(d.medidas.map((m) => m.P))} mm)`).join('; ')).join('\n');
    return `PRODUCTO: ${p.nombre}. Es digital (PDF y un catálogo web), se entrega por este chat con un enlace personal. Precio ${cop(precioNormal('muebles'))} pago único.
CONTENIDO EXACTO (no hay nada más): ${p.totales.planos.toLocaleString('es-CO')} planos: ${p.totales.disenos} diseños base, cada uno en sus medidas estándar (anchos, altos y fondos comerciales) y configuraciones, en 5 categorías:
${lista}
- Cada plano trae: vista frontal con medidas, despiece pieza por pieza en milímetros (cantidad, largo, ancho y tapacanto), lista de herrajes y tornillería, cuántos tableros de 2,15 × 2,44 m y láminas de HDF comprar, metros de tapacanto, plano de cortes por tablero y paso a paso de armado.
- Si preguntan cómo así tantos planos: son ${p.totales.disenos} diseños de mueble, cada uno calculado en sus medidas estándar; cada medida es un plano propio con su despiece, herrajes y cortes. No digas que son ${p.totales.planos.toLocaleString('es-CO')} muebles o modelos distintos.
- Melamina de 15 mm (las camas en 18 mm). En el catálogo web el comprador puede cambiar ancho, alto, fondo y espesor de los muebles de cuerpo, escritorios y tocadores, y se recalcula el despiece.
- Sirve sin taller: se lleva el despiece a un depósito (Madecentro, Homecenter u otro) que corta y enchapa, y se arma en casa con taladro.
- 4 guías en PDF: Materiales, tableros y herrajes; Cortar, cantear, perforar y unir (incluye el camino sin taller); Optimización de cortes y láminas; Diseño 3D con SketchUp y render.
- 2 bonos: Calculadora de costos, láminas y cotización en pesos colombianos (se abre en el navegador) y Guía para cobrar un trabajo de carpintería en Colombia (márgenes, anticipo del 50 %, cotización).
NO INCLUYE: archivos de SketchUp (.skp) ni renders hechos, videos, mesones (granito o postformado), módulos esquineros de cocina, camarotes ni camas altas, camas con cajones, puertas de vidrio, instalaciones eléctricas ni de plomería. Los planos no están probados en un taller físico: se calculan con reglas de construcción estándar y se recomienda revisar las medidas antes de cortar.`;
  }
  if (producto === 'moldes') {
    const lista = p.colecciones.map((c) => `- ${c.id} ${c.titulo}: ${c.prendas.join('; ')}`).join('\n');
    return `PRODUCTO: ${p.nombre}. Es digital (PDF), se entrega por este chat con un enlace personal. Precio ${cop(precioNormal(producto))} pago único.
CONTENIDO EXACTO (no hay nada más): ${p.totales.patrones} patrones profesionales en 10 colecciones:
${lista}
- Tallas: adulto XS a XXL (6 tallas); bebé 0-3 a 18-24 meses; niña y niño 2 a 10; mascotas S a XL; bolsos en 3 tamaños.
- Cada patrón trae: ficha técnica de 6 páginas (dibujo plano de la prenda adelante y atrás, tabla de medidas, consumo de tela, despiece pieza por pieza, secuencia de armado y guía de impresión) y un PDF por talla a escala real en hoja Carta y en A4. Las hojas vienen numeradas (A1, A2, B1…) con marcas para unirlas con cinta. Incluye márgenes de costura.
- En total ${p.totales.moldes.toLocaleString('es-CO')} moldes de pieza (cada pieza en cada talla), que en Carta y A4 son ${p.totales.imprimibles.toLocaleString('es-CO')} moldes imprimibles.
- 4 bonos: Manual Técnico de Costura, Guía de Telas, Agujas y Prensatelas, Tabla de Medidas y Cómo Medir, Calculadora de Costos y Precios.
- Si dicen que 34 son pocos o preguntan cómo así 34 si son +2.000 moldes: explica con honestidad que son 34 prendas distintas; cada prenda trae todas sus piezas (delantero, espalda, mangas, cuello…) en cada talla, y eso da ${p.totales.moldes.toLocaleString('es-CO')} moldes de pieza, que se pueden imprimir en Carta o en A4 (${p.totales.imprimibles.toLocaleString('es-CO')}). No digas que son 2.000 prendas o modelos distintos.
NO INCLUYE: fotos de prendas reales (las fichas traen dibujos técnicos), videos, ni prendas que no estén en la lista. Para hombre solo hay la Bermuda Clásica Formal (Hombre), el Hoodie unisex, el Jogger y el Scrub médico; NO hay camisas polo, pantalones de dril de hombre ni bóxers. Los archivos vienen en carpetas ZIP por colección y también se pueden abrir los PDF sueltos desde el enlace.`;
  }
  return `PRODUCTO: ${p.nombre}. Es digital (PDF), se entrega por este chat con un enlace personal. Precio ${cop(precioNormal(producto))} pago único.
CONTENIDO EXACTO: 3 libros en PDF: Guía Maestra de Helados Artesanales (47 páginas), Postres en Vaso para Emprender (41 páginas, 12 recetas: tres leches, pie de limón, cheesecake, tiramisú, marquesa, entre otras) y Recetario Navideño y Cajas de Regalo (35 páginas). Bonos: calculadora de costos y precios (Excel y web), directorio de proveedores en Colombia y guía de ventas por WhatsApp.
NO INCLUYE videos, cursos en vivo ni asesoría personalizada.`;
}

// ---------------------------------------------------------------------------- muestras
function host() {
  return process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
}

function imagenes(producto) {
  const h = host();
  if (producto === 'fotomultas') {
    return { catalogo: `${h}/descargas/muestras/img/fotomultas_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/fotomultas_2_pack.jpg` };
  }
  if (producto === 'arriendos') {
    return { catalogo: `${h}/descargas/muestras/img/arriendos_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/arriendos_2_pack.jpg` };
  }
  if (producto === 'bomberos') {
    return { catalogo: `${h}/descargas/muestras/img/bomberos_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/bomberos_2_pack.jpg` };
  }
  if (producto === 'asambleas') {
    return { catalogo: `${h}/descargas/muestras/img/asambleas_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/asambleas_2_pack.jpg` };
  }
  if (producto === 'odontologia') {
    return { catalogo: `${h}/descargas/muestras/img/odontologia_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/odontologia_2_planillas.jpg` };
  }
  if (producto === 'drogueria') {
    return { catalogo: `${h}/descargas/muestras/img/drogueria_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/drogueria_2_planillas.jpg` };
  }
  if (producto === 'turismo') {
    return { catalogo: `${h}/descargas/muestras/img/turismo_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/turismo_2_planillas.jpg` };
  }
  if (producto === 'bioseguridad') {
    return { catalogo: `${h}/descargas/muestras/img/bioseguridad_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/bioseguridad_2_planillas.jpg` };
  }
  if (producto === 'sanidad') {
    return { catalogo: `${h}/descargas/muestras/img/sanidad_1_catalogo.jpg`, planilla: `${h}/descargas/muestras/img/sanidad_2_planillas.jpg` };
  }
  if (producto === 'muebles') {
    return {
      catalogo: `${h}/descargas/muestras/img/muebles_1_catalogo.jpg`,
      plano: `${h}/descargas/muestras/img/muebles_2_plano.jpg`,
      cortes: `${h}/descargas/muestras/img/muebles_3_cortes.jpg`,
    };
  }
  if (producto === 'moldes') {
    return {
      catalogo: `${h}/descargas/muestras/img/moldes_1_catalogo.jpg`,
      portada: `${h}/descargas/muestras/img/moldes_2_ficha_portada.jpg`,
      mapa: `${h}/descargas/muestras/img/moldes_3_mapa_impresion.jpg`,
      hoja: `${h}/descargas/muestras/img/moldes_4_hoja_escala_real.jpg`,
    };
  }
  return { catalogo: `${h}/descargas/muestra_receta_oficial.jpg` };
}

// PDF de muestra que se envían por WhatsApp (abren directo en el celular)
function documentosMuestra(producto) {
  const h = host();
  if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) return []; // vista previa interactiva
  if (producto === 'muebles') {
    const m = infoPack('muebles').muestra;
    return [{ url: `${h}/muestra/Muestra_Muebles_Plano_Mesa_de_Noche.pdf`, nombre: 'Muestra_Muebles_Plano_Mesa_de_Noche.pdf', caption: `Plano completo: ${m.nombre || 'Mesa de noche de 2 cajones'} (${m.cod || 'DOR-MN1-450'}), despiece en mm` }];
  }
  if (producto === 'moldes') {
    return [
      { url: `${h}/muestra/Muestra_Falda_Ficha_Tecnica.pdf`, nombre: 'Muestra_Falda_Ficha_Tecnica.pdf', caption: 'Ficha técnica completa de la Falda Media Campana (6 páginas)' },
      { url: `${h}/muestra/Muestra_Falda_Talla_M_Carta.pdf`, nombre: 'Muestra_Falda_Talla_M_Carta.pdf', caption: 'Molde de la talla M en hoja Carta, a escala real' },
    ];
  }
  return [{ url: `${h}/muestra/Muestra_Postres_en_Vaso_5_Recetas.pdf`, nombre: 'Muestra_Postres_en_Vaso_5_Recetas.pdf', caption: '5 recetas de Postres en Vaso con costeo' }];
}

// ---------------------------------------------------------------------------- textos
// QR de Nequi / Bre-B para pagar escaneando: QR_PAGO_URL en Render o la imagen en public/descargas/pago/
function qrPagoUrl() {
  const env = (process.env.QR_PAGO_URL || '').trim();
  if (env) return env;
  const fs = require('fs'), path = require('path');
  for (const f of ['qr_nequi.png', 'qr_nequi.jpg']) {
    if (fs.existsSync(path.join(__dirname, '../public/descargas/pago', f))) return `${host()}/descargas/pago/${f}`;
  }
  return null;
}

function cuentas(settings) {
  const num = settings.nequiNumero || '3058742138';
  return `💚 *Nequi / Llave / Bre-B:* \`${num}\`\n` +
    `💛 *Daviplata:* \`${settings.daviplataNumero || num}\`\n` +
    `👤 *Titular:* ${settings.nequiTitular || 'Manuel Tavera'} _(en Nequi o Daviplata te puede salir como MAN*** TAV***)_`;
}

// Qué es la muestra gratis, en pocas palabras (para reenvíos y para la IA)
// Vista previa gratis de sanidad, bioseguridad, turismo, drogueria u odontologia
function enlaceVistaPrevia(producto = 'sanidad') {
  if (producto === 'fotomultas') return `${host()}/prueba-fotomultas`;
  if (producto === 'arriendos') return `${host()}/prueba-arriendos`;
  if (producto === 'asambleas') return `${host()}/prueba-asambleas`;
  if (producto === 'bomberos') return `${host()}/prueba-bomberos`;
  if (producto === 'odontologia') return `${host()}/prueba-odontologia`;
  if (producto === 'drogueria') return `${host()}/prueba-drogueria`;
  if (producto === 'turismo') return `${host()}/prueba-turismo`;
  return producto === 'bioseguridad' ? `${host()}/prueba-bioseguridad` : `${host()}/prueba-sanidad`;
}

function descripcionMuestra(producto) {
  if (producto === 'fotomultas') return `el enlace de la prueba gratis (${enlaceVistaPrevia('fotomultas')}), donde escribes tu placa y fecha del comparendo y descargas gratis tu Diagnóstico Preliminar en PDF`;
  if (producto === 'arriendos') return `el enlace de la prueba gratis (${enlaceVistaPrevia('arriendos')}), donde escribes los datos de tu inmueble y descargas gratis tu Acta de Entrega e Inventario en PDF`;
  if (producto === 'bomberos') return `la Lista de Chequeo para la Visita de Bomberos en PDF con el nombre de su negocio (también puede generarla en ${enlaceVistaPrevia('bomberos')})`;
  if (producto === 'asambleas') return `el enlace de la prueba gratis (${enlaceVistaPrevia('asambleas')}), donde escribes el nombre y NIT del conjunto y descargas gratis la Convocatoria a Asamblea en PDF`;
  if (producto === 'odontologia') return `el enlace de la vista previa gratis (${enlaceVistaPrevia('odontologia')}), donde escribes el nombre y NIT/REPS de tu consultorio odontológico y descargas gratis tu planilla ODO-01 de Control de Ciclos de Autoclave`;
  if (producto === 'drogueria') return `el enlace de la vista previa gratis (${enlaceVistaPrevia('drogueria')}), donde escribes el nombre y NIT de tu droguería y descargas gratis tu planilla FAR-01 de Temperatura y Humedad`;
  if (producto === 'turismo') return `el enlace de la vista previa gratis (${enlaceVistaPrevia('turismo')}), donde escribes el nombre y NIT/RNT de tu alojamiento y descargas gratis tu planilla TUR-01 de sostenibilidad`;
  if (producto === 'bioseguridad') return `el enlace de la vista previa gratis (${enlaceVistaPrevia('bioseguridad')}), donde escribes el nombre y NIT de tu salón o barbería y descargas gratis tu planilla BIO-01 de esterilización`;
  if (producto === 'sanidad') return `el enlace de la vista previa gratis (${enlaceVistaPrevia('sanidad')}), donde escribes el nombre y el NIT de tu negocio y descargas tu planilla de recepción de materias primas`;
  if (producto === 'guias') return '1 PDF: la portada y las primeras fichas de la guía';
  if (producto === 'moldes') return '2 PDF: la ficha técnica y el molde de la talla M de la Falda Media Campana';
  if (producto === 'muebles') return `1 PDF: el plano completo de la ${(infoPack('muebles').muestra.nombre || 'mesa de noche de 2 cajones').toLowerCase()}`;
  return '1 PDF con 5 recetas de Postres en Vaso';
}

// Primer mensaje de moldes cuando hay planes: 3 opciones cortas (el de $15.000 «recomendado»: no se dice «el más vendido» sin tener ventas que lo respalden)
function textoPlanes(lead = {}) {
  const ps = preciosPlanes(!!lead.descuentoPlanes);
  const planes = require('./planes');
  const n = (x) => x.toLocaleString('es-CO');
  const linea = (p, i) => {
    if (p.id === 'basico') return `${p.emoji} *${p.nombre}* · ${cop(p.valor)}: ${n(p.moldes)} moldes (34 prendas en todas sus tallas) + 4 bonos`;
    const cab = `${p.emoji} *${p.nombre}* · ${cop(p.valor)}${p.id === 'emprendedor' ? ' (recomendado)' : ' (el más completo)'}`;
    const col = planes.lista(planes.incluye(p.id, false, 'colecciones'));
    const bon = planes.lista(planes.incluye(p.id, false, 'bonos'));
    if (!col) return `${cab}: +${n(p.extra)} moldes extra, ${n(p.moldes)} en total${bon ? ` + ${bon}` : ''}`;
    const ant = ps[i - 1];
    const suma = ant && ant.id !== 'basico'
      ? `todo lo anterior + ${n(p.moldes - ant.moldes)} moldes de ${col}`
      : `suma ${n(p.extra)} moldes en ${col}`;
    return `${cab}: ${n(p.moldes)} moldes, ${suma}${bon ? ` y ${bon}` : ''}`;
  };
  return `¡Hola! 🧵 Tenemos ${ps.length} planes del *Mega Pack de Moldes de Costura 2026*, todos con pago único y entrega por este chat:\n\n` +
    ps.map(linea).join('\n') + `\n\nElige con un botón o responde *${ps.map((_, i) => i + 1).join('*, *')}*. Si quieres ver antes cómo vienen, escribe *MUESTRA* 🎁`;
}

// Primer mensaje cuando el anuncio menciona $20.000: el Plan Taller Master primero
function textoPlanMaster() {
  const pl = require('./planes');
  const m = pl.info('master');
  return `¡Hola! 👑 El *Plan Taller Master* del Mega Pack de Moldes de Costura 2026 trae *${m.moldes.toLocaleString('es-CO')} moldes a escala real* (${m.extra.toLocaleString('es-CO')} más que el Plan Básico): las 10 colecciones del pack + ${pl.lista(pl.incluye('master', true, 'colecciones')) || 'todas las colecciones premium'}, con los 4 bonos${pl.incluye('master', true, 'bonos').length ? ` + ${pl.lista(pl.incluye('master', true, 'bonos'))}` : ''}.\n\n` +
    `Todo por *${cop(precioNormal('moldes', 'master'))}* pago único. Te llega por este chat.\n\n` +
    `Toca un botón 👇 o responde *1* para comprar, *2* para recibir *gratis* un patrón de muestra o *3* para ver los planes desde ${cop(precioNormal('moldes', 'basico'))}.`;
}

function textoPitchSanidad(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'sanidad');
  return `📋 *Plan de Saneamiento Básico 2026-2027* para tu negocio de alimentos (Res. 2674 de 2013), con el nombre, NIT y dirección de tu local: los 4 programas, POES, cronogramas, carteles y las 10 planillas que revisa la Secretaría de Salud\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: todo personalizado; tu equipo llena las planillas día a día\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: *¿Tienes poco tiempo?* Adquiere nuestro *Servicio Plus*: ¡llenamos las planillas de *4 meses* por ti con tus fechas, neveras y personal, listas solo para imprimir!\n` +
    `🎁 Antes de pagar, genera *gratis* una planilla con el nombre de tu negocio. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchBioseguridad(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'bioseguridad');
  return `💈 *Manual de Bioseguridad y PGIRH 2026-2027* para peluquerías, barberías, spa de uñas y estéticas (Res. 2827 de 2006 y 2117 de 2010), personalizado con el nombre, NIT y dirección de tu local: protocolos de esterilización, bolsa roja y guardián, 6 carteles normativos y las 6 planillas que revisa la Secretaría de Salud\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: todo personalizado (PDF + Word editable); tu equipo llena las planillas día a día\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: *¿Tienes poco tiempo?* Servicio Plus: ¡llenamos las planillas de *4 meses* por ti con tus fechas, esterilización, residuos RH1 y personal, listas solo para imprimir!\n` +
    `🎁 Antes de pagar, genera *gratis* una planilla con el nombre de tu salón o barbería. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchTurismo(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'turismo');
  return `🏡 *Kit RNT + Manual de Sostenibilidad Turística 2026-2027* (Norma NTS-TS 002) para Airbnb, viviendas turísticas, glampings y hoteles en Colombia, personalizado con el nombre, NIT y RNT de tu alojamiento: Manual en PDF + Word editable, Política ESCNNA obligatoria, Matriz Legal, 6 carteles para enmarcar y planillas TUR-01 a TUR-06\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: todo personalizado con tus datos; llevas tus planillas mes a mes\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: *¿Tienes poco tiempo?* Servicio Plus: ¡entregamos tus planillas de *4 meses* ya diligenciadas (consumos, residuos, mantenimiento, satisfacción y chequeo RNT), listas para imprimir y archivar!\n` +
    `🎁 Antes de pagar, genera *gratis* tu planilla con el nombre y RNT de tu alojamiento. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchDrogueria(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'drogueria');
  return `💊 *Manual de Procesos y Planillas 2026-2027 para Droguerías y Farmacias* (Res. 1403 de 2007 y Dec. 780 de 2016), personalizado con el nombre, NIT y Director Técnico de tu local: Manual en PDF + Word editable, 6 carteles normativos, checklist IVC y planillas FAR-01 a FAR-06 (Temperatura Ambiente, Humedad, Nevera 2-8 °C, Recepción Técnica y FEFO)\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: todo personalizado con tus datos; tu equipo llena las planillas día a día\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: *¿Tienes poco tiempo?* Servicio Plus: ¡entregamos tus planillas de *4 meses* ya diligenciadas (Temp/Humedad AM y PM, Nevera 2-8 °C, Actas y limpieza), listas para imprimir y firmar!\n` +
    `🎁 Antes de pagar, genera *gratis* tu planilla FAR-01 con el nombre y NIT de tu droguería. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchOdontologia(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'odontologia');
  return `🦷 *Manual de Bioseguridad, Esterilización y PGIRASA 2026-2027 para Consultorios Odontológicos* (Res. 3100 de 2019 y Dec. 351 de 2014), personalizado con el nombre, NIT y código REPS de tu consultorio: Manual en PDF + Word editable, protocolos de autoclave/Spaulding/unidad dental, 6 carteles clínicos, checklist de Habilitación y planillas ODO-01 a ODO-06 (Autoclave, Test de Esporas, Unidad Dental, Residuos RH1, Guardián y Temp/Humedad)\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: todo personalizado con tus datos; tu equipo llena las planillas día a día\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: *¿Tienes poco tiempo?* Servicio Plus: ¡entregamos tus planillas de *4 meses* ya diligenciadas (Autoclave, Esporas, Unidad Dental, RH1 y Guardián), listas para imprimir y firmar!\n` +
    `🎁 Antes de pagar, genera *gratis* tu planilla ODO-01 con el nombre y NIT de tu consultorio. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchFotomultas(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'fotomultas');
  return `🚗 *Kit de Derechos de Petición para Fotomultas y Prescripción de Comparendos* (Ley 769/2002 y Sentencia C-038/2020), personalizado al instante con tu Nombre, Cédula, Placa y Comparendo — sin pagar $300.000 a tramitadores:\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: Derecho de Petición de Prescripción (>3 años) + Revocatoria Directa Sentencia C-038 (PDF y Word editable) + Guía para radicar gratis por internet\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: Todo lo anterior + *Acción de Tutela* (si no responden en 15 días hábiles) + *Recurso de Reposición / Solicitud de Audiencia Virtual* (PDF y Word)\n` +
    `🎁 Antes de pagar, genera *gratis* tu Diagnóstico Preliminar con tu placa y fecha del comparendo. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchArriendos(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'arriendos');
  return `🏠 *Kit Blindaje Jurídico para Propietarios que Arriendan Directo* (Ley 820 de 2003), personalizado al instante con los datos de tu apartamento, casa o local — sin pagar $450.000 en abogado ni inmobiliaria:\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: Contrato Vivienda Ley 820 blindado + Contrato Local Comercial + Acta de Entrega e Inventario (PDF y Word editable)\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: Todo lo anterior + *Pagaré en Blanco + Carta de Instrucciones* + *4 Cartas Legales* (Mora, Preaviso 3 meses, Incremento IPC y Paz y Salvo) + *Checklist Anti-Morosos*\n` +
    `🎁 Antes de pagar, genera *gratis* tu Acta de Entrega e Inventario con la dirección de tu inmueble. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchAsambleas(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'asambleas');
  return `🏢 *Kit Asamblea de Propiedad Horizontal 2027* (Ley 675 de 2001), personalizado al instante con el nombre, NIT y datos de tu conjunto o edificio:\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: Convocatoria + Orden del Día + Poderes + Planilla de Asistencia y Quórum + Modelo de Acta (PDF y Word editable) + Guía rápida Ley 675\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: Todo lo anterior + *Asamblea extraordinaria y segunda convocatoria* + *Presupuesto y cuotas* + *Cartas de cobro y certificado de deuda* + Paz y salvo + Informe de gestión + Formatos de convivencia\n` +
    `🎁 Antes de pagar, te regalo la *Convocatoria* con el nombre y NIT de tu conjunto. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitchBomberos(lead = {}) {
  const [a, b] = preciosPlanes(!!lead.descuentoPlanes, 'bomberos');
  return `🧯 *Kit Visita de Bomberos 2026-2027*: tu Plan de Emergencias y toda la documentación que te piden en la visita, con el nombre y NIT de tu negocio:\n` +
    `${a.emoji} *${a.nombre}* · *${cop(a.valor)}*: Plan de Emergencias y Contingencias + Lista de Chequeo de la visita + Plan de Evacuación con croquis + Acta de Brigada + Planillas de extintores y botiquín + Cartel de emergencias (PDF y Word)\n` +
    `${b.emoji} *${b.nombre}* · *${cop(b.valor)}*: Todo lo anterior + *planillas con los 12 meses ya fechados* + *señalización para imprimir* + Simulacro + Capacitación + Cronograma anual + Procedimiento de gas\n` +
    `🎁 Antes de pagar, te regalo la *Lista de Chequeo para la Visita de Bomberos* con el nombre de tu negocio. Responde *1*, *2* o *PRUEBA* 👇`;
}

function textoPitch(producto, lead = {}) {
  if (producto === 'fotomultas') return textoPitchFotomultas(lead);
  if (producto === 'arriendos') return textoPitchArriendos(lead);
  if (producto === 'asambleas') return textoPitchAsambleas(lead);
  if (producto === 'bomberos') return textoPitchBomberos(lead);
  if (producto === 'odontologia') return textoPitchOdontologia(lead);
  if (producto === 'drogueria') return textoPitchDrogueria(lead);
  if (producto === 'turismo') return textoPitchTurismo(lead);
  if (producto === 'bioseguridad') return textoPitchBioseguridad(lead);
  if (producto === 'sanidad') return textoPitchSanidad(lead);
  if (producto === 'moldes' && require('./planes').hayPlanes()) {
    if (lead.plan === 'master' && lead.enfoqueMaster) return textoPlanMaster();
    if (lead.mostrarTresPlanes || lead.descuentoPlanes) return textoPlanes(lead);
    return `¡Hola! 🧵 Te cuento qué trae el *Mega Pack de Moldes de Costura 2026*:\n\n` +
      `✅ *2.420 moldes a escala real* listos para imprimir en tu casa: son *34 prendas completas*, cada una con todas sus piezas en *todas sus tallas* (XS a XXL en adulto; también niños, bebé y mascotas), en hoja Carta y en A4\n` +
      `✅ 10 colecciones + 4 bonos (manual de costura, telas y agujas, tabla de medidas y calculadora de costos)\n\n` +
      `Todo por *${cop(precioNormal('moldes', 'basico'))}* pago único. _(También tenemos planes ampliados con talla 3XL–5XL, deportiva y corsetería desde ${cop(precioNormal('moldes', 'emprendedor'))})_.\n\n` +
      `Toca un botón 👇 o responde *1* para comprar, *2* para recibir *gratis* un patrón de muestra o *3* para ver los 3 planes 🎁`;
  }
  if (producto === 'muebles') {
    const p = infoPack('muebles');
    // Primer mensaje corto (3 líneas): con el bloque largo respondía el 31 % de los clientes frente al 67 % de moldes
    return `🪚 *${p.totales.planos.toLocaleString('es-CO')} planos reales* de cocinas, clósets, escritorios, camas y más, con medidas en mm y despiece listo para llevar al depósito\n` +
      `📘 4 guías + calculadora de láminas y costos + guía de diseño 3D\n` +
      `💳 *${cop(precioNormal(producto))}* pago único, te llega por este chat. Toca *Comprar* o pide la *muestra gratis* 👇`;
  }
  if (producto === 'moldes') {
    return `¡Hola! 🧵 Te cuento qué trae el *Mega Pack de Moldes de Costura 2026*:\n\n` +
      `✅ *2.420 moldes a escala real* listos para imprimir en tu casa: son *34 prendas completas*, cada una con todas sus piezas en *todas sus tallas* (XS a XXL en adulto; también niños, bebé y mascotas), en hoja Carta y en A4\n` +
      `✅ 10 colecciones: vestidos, blusas y camisas, pantalones y shorts, faldas, ropa deportiva, lencería y pijamas, infantil y bebé, mascotas, bolsos y uniformes\n` +
      `✅ Ficha técnica de cada prenda: medidas, consumo de tela, despiece y paso a paso de armado\n` +
      `✅ 4 bonos: manual de costura, guía de telas y agujas, tabla de medidas y calculadora de costos\n\n` +
      `Todo por *${cop(precioNormal(producto))}* pago único. Te llega por este chat.\n\n` +
      `Toca un botón 👇 o responde *1* para comprar ahora o *2* para recibir *gratis* un patrón completo de muestra 🎁`;
  }
  return `¡Hola! 🍰 Te cuento qué trae la colección *Emprende Dulce 2026*:\n\n` +
    `📖 *Helados Artesanales* (47 págs): fórmulas cremosas, paletas rellenas y helados de paila\n` +
    `🧁 *Postres en Vaso* (41 págs): 12 recetas para vender, con costeo\n` +
    `🎄 *Recetario Navideño y Cajas de Regalo* (35 págs)\n` +
    `🎁 Bonos: calculadora de costos, directorio de proveedores y guía de ventas por WhatsApp\n\n` +
    `Todo por *${cop(precioNormal(producto))}* pago único. Te llega por este chat.\n\n` +
    `Toca un botón 👇 o responde *1* para comprar ahora o *2* para recibir *gratis* 5 recetas de muestra 🎁`;
}

// Botones del primer mensaje (título máximo 20 caracteres en WhatsApp)
function botonesPitch(producto, lead = {}) {
  if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
    const ps = preciosPlanes(!!lead.descuentoPlanes, producto);
    const corto = (p) => (p.id === 'llave' ? (/blindaje/i.test(p.nombre || '') ? 'Blindaje' : /total/i.test(p.nombre || '') ? 'Total' : 'Llave') : 'Plan');
    return [...ps.map((p) => ({ id: `plan_${p.id}`, title: `${p.emoji} ${corto(p)} ${cop(p.valor)}` })), { id: 'muestra', title: '🎁 Prueba gratis' }];
  }
  if (producto === 'moldes' && require('./planes').hayPlanes()) {
    if (lead.plan === 'master' && lead.enfoqueMaster) {
      return [{ id: 'plan_master', title: `💳 Comprar ${cop(precioNormal('moldes', 'master'))}` }, { id: 'muestra', title: '🎁 Muestra gratis' }, { id: 'ver_planes', title: 'Ver los planes' }];
    }
    if (lead.mostrarTresPlanes || lead.descuentoPlanes) {
      return preciosPlanes(!!lead.descuentoPlanes).map((p) => ({ id: `plan_${p.id}`, title: p.boton.replace(/\$[\d.]+/, cop(p.valor)) }));
    }
    return [{ id: 'plan_basico', title: `💳 Comprar ${cop(precioNormal('moldes', 'basico'))}` }, { id: 'muestra', title: '🎁 Muestra gratis' }, { id: 'ver_planes', title: 'Ver los 3 planes' }];
  }
  return [
    { id: 'comprar', title: `💳 Comprar ${cop(precioNormal(producto))}` },
    { id: 'muestra', title: '🎁 Muestra gratis' },
  ];
}

// Link de pago con tarjeta/PSE (opcional): LINK_PAGO_<PRODUCTO>_<PLAN>, LINK_PAGO_<PRODUCTO> o LINK_PAGO
// 16-dic: link de Bold (monto abierto, tarjeta / PSE) por defecto si Render no tiene otro
const LINK_PAGO_DEFECTO = 'https://checkout.bold.co/payment/LNK_ZDOOE0H48C';
function linkPago(producto, plan) {
  const P = String(producto || '').toUpperCase(), L = String(plan || '').toUpperCase();
  const v = (plan && process.env[`LINK_PAGO_${P}_${L}`]) || process.env[`LINK_PAGO_${P}`] || process.env.LINK_PAGO || LINK_PAGO_DEFECTO;
  return /^https:\/\//.test(v.trim()) ? v.trim() : '';
}

// Primer seguimiento a los 15 minutos de enviar los datos de pago o la muestra
function textoRescate(tipo, producto, lead = {}) {
  const kits = require('./kits');
  if (kits.esKit(producto)) return kits.textoRescateKit(tipo, producto, lead);
  if (lead && lead.intl && producto === 'moldes') return require('./internacional').textoRescate(tipo, lead);
  if (producto === 'guias') {
    const usd = lead && lead.intl;
    const intl = usd && lead.phone ? require('./internacional') : null;
    const gi = intl && intl.guiaDe(lead.phone, lead);
    if (gi) return intl.textoRescateGuia(tipo, gi, lead.phone);
    if (tipo === 'muestra') return `¿Pudiste ver las páginas de muestra? 👀 Si te gustó, responde *sí* y ${usd ? 'te envío tu link de pago' : 'te paso los datos de pago'} para que te llegue la guía completa en PDF.`;
    return usd
      ? `¿Pudiste abrir tu link de pago? 🙌 Se paga con tarjeta de débito o crédito, Apple Pay o Google Pay, y la guía te llega al instante. Si tuviste algún problema, cuéntame y te ayudo por aquí.`
      : `¿Tuviste algún problema con la transferencia? 🙌 Cuéntame y te ayudo por aquí.\n\nSi ya pagaste, envíame la captura del comprobante y te llega tu guía enseguida.`;
  }
  return tipo === 'muestra'
    ? `¿Tuviste algún problema con Nequi o con abrir el archivo? 🙌 Cuéntame y te ayudo por aquí.\n\nSi la muestra te gustó y quieres el pack completo, responde *sí* y te paso los datos de pago.`
    : `¿Tuviste algún problema con Nequi o con abrir el archivo? 🙌 Cuéntame y te ayudo por aquí.\n\nSi ya transferiste, envíame la captura del comprobante y te llega tu enlace enseguida.`;
}

function enlaceCalculadora(producto) {
  return `${host()}/regalo/calculadora?p=${['moldes', 'muebles'].includes(producto) ? producto : 'helados'}`;
}

function textoPago(producto, settings, precio, opciones = {}) {
  const p = infoPack(producto, opciones.guia);
  if (opciones.planes) {
    // Todavía no eligió plan: se le dan las cuentas con los 3 valores; el plan se entrega según lo que transfiera
    return `¡Listo! 🙌 Estas son las cuentas:\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Transfiere el valor del plan que quieras:\n${opciones.planes.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}*`).join('\n')}\n\n` +
      `Envíame la captura del comprobante por este chat y te llega tu enlace personal con el plan que corresponde al valor ${p.emoji}` +
      (opciones.ofrecerMuestra ? `\n\n_¿Prefieres ver antes una muestra gratis? Escribe *MUESTRA*._` : '');
  }
  if (producto === 'fotomultas') {
    const pl = require('./fotomultas/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar tu cédula, placa y comparendo y descargar ${INCLUYE_FOTOMULTAS[pl.id]} 🚗` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes tu diagnóstico gratis? Escribe *PRUEBA* y lo generas con tu placa._` : '');
  }
  if (producto === 'arriendos') {
    const pl = require('./arriendos/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu inmueble y descargar ${INCLUYE_ARRIENDOS[pl.id]} 🏠` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis tu Acta de Inventario._` : '');
  }
  if (producto === 'bomberos') {
    const pl = require('./bomberos/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu negocio y descargar ${INCLUYE_BOMBEROS[pl.id]} 🧯` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y te genero gratis la lista de chequeo._` : '');
  }
  if (producto === 'asambleas') {
    const pl = require('./asambleas/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de la copropiedad y descargar ${INCLUYE_ASAMBLEAS[pl.id]} 🏢` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y te genero gratis la convocatoria._` : '');
  }
  if (producto === 'odontologia') {
    const pl = require('./odontologia/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu consultorio odontológico y descargar ${INCLUYE_ODONTOLOGIA[pl.id]} 🦷` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis tu planilla ODO-01 de Control de Autoclave con el nombre y NIT de tu consultorio._` : '');
  }
  if (producto === 'drogueria') {
    const pl = require('./drogueria/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu droguería y descargar ${INCLUYE_DROGUERIA[pl.id]} 💊` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis tu planilla FAR-01 con el nombre y NIT de tu droguería._` : '');
  }
  if (producto === 'turismo') {
    const pl = require('./turismo/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu alojamiento y descargar ${INCLUYE_TURISMO[pl.id]} 🏡` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis una planilla con el nombre y RNT de tu alojamiento._` : '');
  }
  if (producto === 'bioseguridad') {
    const pl = require('./bioseguridad/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal al instante para ingresar los datos de tu salón o barbería y descargar ${INCLUYE_BIOSEGURIDAD[pl.id]} 💈` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis una planilla con el nombre de tu local._` : '');
  }
  if (producto === 'sanidad') {
    const pl = require('./sanidad/planes').info(opciones.plan || 'personalizado');
    return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}* (${pl.nombre}):\n\n${cuentas(settings)}\n\n_Toca el número para copiarlo._\n\n` +
      `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat*. Te llega tu enlace personal y te pido los datos del negocio para armar ${INCLUYE_SANIDAD[pl.id]} 📋` +
      (opciones.ofrecerMuestra ? `\n\n_¿Quieres ver antes cómo queda? Escribe *PRUEBA* y generas gratis una planilla con el nombre de tu negocio._` : '');
  }
  const plan = opciones.plan && producto === 'moldes' ? require('./planes').info(opciones.plan) : null;
  return `¡Listo! 🙌 Estas son las cuentas para tu transferencia de *${cop(precio)}*${plan && plan.id !== 'basico' ? ` (${plan.nombre})` : ''}:\n\n` +
    `${cuentas(settings)}\n\n` +
    `_Toca el número para copiarlo._\n\n` +
    `Cuando hagas la transferencia, *envíame la captura del comprobante por este chat* y te llega tu enlace personal con ${plan && plan.id !== 'basico' ? `los ${plan.moldes.toLocaleString('es-CO')} moldes del ${plan.nombre} y los bonos` : p.queIncluye} ${p.emoji}` +
    (opciones.ofrecerMuestra ? `\n\n_¿Prefieres ver antes una muestra gratis? Escribe *MUESTRA*._` : '');
}

function textoDespuesMuestra(producto, precio) {
  const p = infoPack(producto);
  if (producto === 'fotomultas') {
    const [a, b] = preciosPlanes(precio < precioNormal('fotomultas', 'personalizado'), 'fotomultas');
    return `Ahí puedes generar *gratis* tu Diagnóstico Preliminar con tu placa y fecha del comparendo 🚗\n\n` +
      `Si te sirve, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (incluye Tutela + Recurso): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'arriendos') {
    const [a, b] = preciosPlanes(precio < precioNormal('arriendos', 'personalizado'), 'arriendos');
    return `Ahí puedes generar *gratis* tu Acta de Entrega e Inventario con la dirección de tu inmueble 🏠\n\n` +
      `Si te sirve, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (incluye Pagaré + 4 Cartas Legales): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'bomberos') {
    const [a, b] = preciosPlanes(precio < precioNormal('bomberos', 'personalizado'), 'bomberos');
    return `Ahí puedes generar *gratis* la Lista de Chequeo para la Visita de Bomberos con el nombre de tu negocio 🧯\n\n` +
      `Si te sirve, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (incluye señalización, simulacro y planillas con fechas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'asambleas') {
    const [a, b] = preciosPlanes(precio < precioNormal('asambleas', 'personalizado'), 'asambleas');
    return `Ahí puedes generar *gratis* la Convocatoria a Asamblea con el nombre y NIT de tu conjunto 🏢\n\n` +
      `Si te sirve, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (incluye cobro de cartera, presupuesto y paz y salvo): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'odontologia') {
    const [a, b] = preciosPlanes(precio < precioNormal('odontologia', 'personalizado'), 'odontologia');
    return `Ahí puedes ver toda la carpeta Res. 3100 y generar gratis tu planilla *ODO-01 de Control de Ciclos de Autoclave* con el nombre y NIT/REPS de tu consultorio odontológico 🖨️\n\n` +
      `Si te gusta, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (4 meses de planillas ya diligenciadas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'drogueria') {
    const [a, b] = preciosPlanes(precio < precioNormal('drogueria', 'personalizado'), 'drogueria');
    return `Ahí puedes ver toda la carpeta Res. 1403 y generar gratis tu planilla *FAR-01 de Temperatura Ambiente y Humedad* con el nombre y NIT de tu droguería 🖨️\n\n` +
      `Si te gusta, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (4 meses de planillas ya diligenciadas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'turismo') {
    const [a, b] = preciosPlanes(precio < precioNormal('turismo', 'personalizado'), 'turismo');
    return `Ahí puedes ver todos los documentos del Kit RNT y generar gratis tu planilla *TUR-01 de Control de Agua y Energía* con el nombre y RNT de tu alojamiento 🖨️\n\n` +
      `Si te gusta, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (4 meses de planillas ya diligenciadas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'bioseguridad') {
    const [a, b] = preciosPlanes(precio < precioNormal('bioseguridad', 'personalizado'), 'bioseguridad');
    return `Ahí puedes ver todos los documentos del paquete y generar gratis tu planilla *BIO-01 de Esterilización de Herramientas* con el nombre y NIT de tu local, lista para imprimir 🖨️\n\n` +
      `Si te gusta, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (4 meses de planillas ya diligenciadas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'sanidad') {
    const [a, b] = preciosPlanes(precio < precioNormal('sanidad', 'personalizado'), 'sanidad');
    return `Ahí puedes ver todos los documentos del paquete y generar gratis tu planilla de *Recepción de Materias Primas* con el nombre y NIT de tu negocio, lista para imprimir 🖨️\n\n` +
      `Si te gusta, eliges:\n${a.emoji} ${a.nombre}: *${cop(a.valor)}*\n${b.emoji} ${b.nombre} (4 meses de planillas ya armadas): *${cop(b.valor)}*\n\nResponde *1* o *2* y te paso los datos de pago.`;
  }
  if (producto === 'muebles') {
    return `Ahí te va 👆 el plano completo de la *${p.muestra.nombre || 'Mesa de noche de 2 cajones'}*: vista con medidas, despiece en mm con tapacanto, herrajes, láminas, plano de cortes y armado.\n\n` +
      `Así vienen los *${p.totales.planos.toLocaleString('es-CO')} planos* del pack. Si te gusta, el pack completo con ${p.queIncluye} vale *${cop(precio)}*. ¿Te paso los datos de pago?`;
  }
  return producto === 'moldes'
    ? `Ahí te van 👆 la ficha técnica completa y el molde de la talla M. Ábrelo en el celular o imprímelo al 100 % (tamaño real) y mide el cuadro de 5 × 5 cm.\n\n` +
      `Así vienen los *34 patrones* del pack, cada uno en todas sus tallas. Si te gusta, el pack completo con ${p.queIncluye} vale *${cop(precio)}*. ¿Te paso los datos de pago?`
    : `Ahí te va 👆 la muestra con 5 recetas y su costeo.\n\nSi te gusta, la colección completa con ${p.queIncluye} vale *${cop(precio)}*. ¿Te paso los datos de pago?`;
}

// 21-dic: cifra real de compras, redondeada hacia abajo ("más de 170"); vacía si aún son pocas
function lineaCompras(compras) {
  const n = Math.floor((Number(compras) || 0) / 10) * 10;
  return n >= 50 ? `Ya van *más de ${n} compras* entregadas por este mismo chat. ` : '';
}

function textoConfianza(producto, compras = 0) {
  return _textoConfianza(producto).replace(/ (Negocios de todo el país ya armaron su plan con nosotros|Personas de toda Colombia ya aprenden con nuestras guías), pero no te pido/, (m, x) => ` ${lineaCompras(compras) || x + '. '}Pero no te pido`).replace(/🙏 Por eso no te pido/, (m) => (lineaCompras(compras) ? `🙏 ${lineaCompras(compras)}Pero no te pido` : m));
}

// 21-dic: ya vio la muestra y desconfía del pago: cómo funciona, a nombre de quién va, tarjeta/PSE y las últimas entregas reales
function textoConfianzaPago({ titular = 'Manuel Tavera', compras = 0, link = '', monto = 0, entregas = '' } = {}) {
  const partes = [
    'Te entiendo 🙏 Por internet roban mucho y está bien que preguntes. Así funciona con nosotros:',
    [
      lineaCompras(compras) ? `✅ ${lineaCompras(compras).trim()}` : '',
      `✅ Cuando transfieras, la cuenta te sale a nombre de *${titular}* (en Nequi o Daviplata puede salir como MAN*** TAV***).`,
      '✅ Apenas me mandas la captura del comprobante, el material te llega aquí mismo en un minuto.',
      link ? `💳 Si prefieres, paga con *tarjeta o PSE* aquí: ${link}\nEscribes el valor *${cop(monto)}* y el pago queda registrado en la pasarela (Bold, sale como *Carbonata*) y en tu banco. Ese lo confirmamos a mano en unos minutos.` : ''
    ].filter(Boolean).join('\n'),
    entregas,
    '¿Tienes alguna otra duda antes de decidir?'
  ];
  return partes.filter(Boolean).join('\n\n');
}

function _textoConfianza(producto) {
  if (['sanidad', 'bioseguridad', 'turismo', 'drogueria', 'odontologia', 'fotomultas', 'arriendos', 'asambleas', 'bomberos'].includes(producto)) {
    return `Te entiendo, hay mucho engaño en internet 🙏 Negocios de todo el país ya armaron su plan con nosotros, pero no te pido que confíes: *pruébalo primero*.\n\n` +
      `En este enlace escribes el nombre y el NIT de tu negocio y descargas gratis una planilla real, hecha para tu local. Ves la lista de todo lo que trae el paquete antes de pagar. Si te convence, compras; si no, no pierdes nada.`;
  }
  if (producto === 'guias') {
    return `Te entiendo, hay mucho engaño en internet 🙏 Personas de toda Colombia ya aprenden con nuestras guías, pero no te pido que confíes: *mira primero el material*.\n\n` +
      `Te mando gratis unas páginas de la guía para que las revises antes de pagar. Si te convence, la compras; si no, no pierdes nada.`;
  }
  if (producto === 'muebles') {
    return `Te entiendo, hay mucho engaño en internet 🙏 Por eso no te pido que confíes: *mira primero el material*.\n\n` +
      `Te mando gratis un plano completo con su despiece en mm para que lo abras y lo revises antes de pagar. Si te convence, compras el pack; si no, no pierdes nada.`;
  }
  return producto === 'moldes'
    ? `Te entiendo, hay mucho engaño en internet 🙏 Por eso no te pido que confíes: *mira primero el material*.\n\n` +
      `Te mando gratis un patrón completo (ficha técnica + molde a escala real) para que lo abras y lo revises antes de pagar. Si te convence, compras el pack; si no, no pierdes nada.`
    : `Te entiendo, hay mucho engaño en internet 🙏 Por eso no te pido que confíes: *mira primero el material*.\n\n` +
      `Te mando gratis 5 recetas de muestra para que las revises antes de pagar. Si te convencen, compras la colección; si no, no pierdes nada.`;
}

// Seguimientos: solo se envían dentro de las 24 h desde el último mensaje del cliente
function textoSeguimientoSanidad(paso, precio, lead) {
  const ps = preciosPlanes(true, 'sanidad');
  const normal = (id) => precioNormal('sanidad', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 📋`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo los dos planes con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 📋`;
  }
  if (paso === 2) {
    return `Así quedan las planillas con los datos de tu negocio 👆\n\n¿Quieres generar gratis la tuya? Escribe el nombre y el NIT de tu negocio aquí:\n${enlaceVistaPrevia()}`;
  }
  if (paso === 3) {
    return `Un dato importante 📌 La Secretaría de Salud revisa el plan escrito *y* las planillas diligenciadas del día a día. El paquete trae los dos, más la guía de los certificados externos que debes anexar (fumigación, lavado de tanque, certificado médico y curso de manipulación).\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 📋`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 📋`;
}

function textoSeguimientoBioseguridad(paso, precio, lead) {
  const ps = preciosPlanes(true, 'bioseguridad');
  const normal = (id) => precioNormal('bioseguridad', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 💈`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo los dos planes de Bioseguridad con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 💈`;
  }
  if (paso === 2) {
    return `Así quedan tus documentos de Bioseguridad con los datos de tu local 👆\n\n¿Quieres generar gratis tu planilla de esterilización? Escribe el nombre y NIT aquí:\n${enlaceVistaPrevia('bioseguridad')}`;
  }
  if (paso === 3) {
    return `Un dato importante 📌 En las visitas de Secretaría de Salud a peluquerías, barberías y spa de uñas revisan el Manual de Bioseguridad (Res. 2827), el PGIRH (bolsa roja y guardián) y las planillas al día.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 💈`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 💈`;
}

function textoSeguimientoTurismo(paso, precio, lead) {
  const ps = preciosPlanes(true, 'turismo');
  const normal = (id) => precioNormal('turismo', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🏡`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo los dos planes del Kit RNT + Sostenibilidad con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🏡`;
  }
  if (paso === 2) {
    return `Así quedan tus documentos de Sostenibilidad NTS-TS 002 con el nombre y RNT de tu alojamiento 👆\n\n¿Quieres probar gratis tu planilla? Escribe el nombre y NIT aquí:\n${enlaceVistaPrevia('turismo')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 Para la renovación anual del RNT (plazo 31 de marzo) y visitas de control de MinCIT/Policía de Turismo te exigen el Manual NTS-TS 002, el aviso ESCNNA visible y el registro de sostenibilidad.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🏡`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🏡`;
}

function textoSeguimientoDrogueria(paso, precio, lead) {
  const ps = preciosPlanes(true, 'drogueria');
  const normal = (id) => precioNormal('drogueria', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 💊`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo los dos planes de Droguería Res. 1403 con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 💊`;
  }
  if (paso === 2) {
    return `Así quedan tus planillas Res. 1403 con el nombre y NIT de tu droguería 👆\n\n¿Quieres generar gratis tu planilla FAR-01 de Temperatura y Humedad? Entra aquí:\n${enlaceVistaPrevia('drogueria')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 En visitas IVC de Secretaría de Salud a droguerías siempre revisan el Manual Res. 1403, las planillas AM/PM de Temperatura, Humedad y Nevera (2-8 °C), y las Actas de Recepción Técnica.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 💊`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 💊`;
}

function textoSeguimientoOdontologia(paso, precio, lead) {
  const ps = preciosPlanes(true, 'odontologia');
  const normal = (id) => precioNormal('odontologia', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🦷`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo los dos planes de Bioseguridad Odontología Res. 3100 con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🦷`;
  }
  if (paso === 2) {
    return `Así quedan tus planillas Res. 3100 con el nombre y REPS de tu consultorio odontológico 👆\n\n¿Quieres generar gratis tu planilla ODO-01 de Control de Autoclave? Entra aquí:\n${enlaceVistaPrevia('odontologia')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 En visitas de Habilitación (Res. 3100/2019) a consultorios odontológicos siempre revisan el Manual de Bioseguridad, la trazabilidad del autoclave y esporas (ODO-01/ODO-02), desinfección de unidad dental y PGIRASA (RH1).\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🦷`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🦷`;
}

function textoSeguimientoFotomultas(paso, precio, lead) {
  const ps = preciosPlanes(true, 'fotomultas');
  const normal = (id) => precioNormal('fotomultas', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🚗`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el Kit Fotomultas con descuento de hoy:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🚗`;
  }
  if (paso === 2) {
    return `Así quedan tus Derechos de Petición y Revocatoria C-038 listos para radicar gratis 👆\n\n¿Quieres generar *gratis* tu Diagnóstico Preliminar con tu placa? Entra aquí:\n${enlaceVistaPrevia('fotomultas')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 En Colombia los comparendos prescriben a los 3 años (Art. 159 Ley 769) y las fotomultas sin identificación plena del conductor o mal notificadas vulneran la Sentencia C-038/2020. No tienes que pagar $300.000 a un tramitador para radicar tus peticiones.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🚗`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🚗`;
}

function textoSeguimientoArriendos(paso, precio, lead) {
  const ps = preciosPlanes(true, 'arriendos');
  const normal = (id) => precioNormal('arriendos', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🏠`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el Kit Blindaje para Propietarios (Ley 820) con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🏠`;
  }
  if (paso === 2) {
    return `Así quedan tu Contrato Ley 820, Pagaré y Acta de Inventario personalizados con tu inmueble 👆\n\n¿Quieres descargar *gratis* tu Acta de Entrega e Inventario? Entra aquí:\n${enlaceVistaPrevia('arriendos')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 Un contrato de papelería sin codeudor solidario, cláusula penal ejecutiva ni Pagaré con Carta de Instrucciones te puede costar meses de arriendo perdido si el inquilino incumple.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🏠`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🏠`;
}

function textoSeguimientoAsambleas(paso, precio, lead) {
  const ps = preciosPlanes(true, 'asambleas');
  const normal = (id) => precioNormal('asambleas', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🏢`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el Kit Asamblea con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🏢`;
  }
  if (paso === 2) {
    return `Así quedan la convocatoria, los poderes, la planilla de quórum y el acta con los datos de tu conjunto 👆\n\n¿Quieres generar *gratis* la convocatoria? Entra aquí:\n${enlaceVistaPrevia('asambleas')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 La convocatoria a la asamblea ordinaria debe llegar a los propietarios con al menos *15 días calendario* de anticipación (Art. 39 de la Ley 675). Si la asamblea es en marzo, conviene tener todo listo desde febrero.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🏢`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🏢`;
}

function textoSeguimientoBomberos(paso, precio, lead) {
  const ps = preciosPlanes(true, 'bomberos');
  const normal = (id) => precioNormal('bomberos', id);
  const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(normal(x.id))}`).join('\n');
  const elegido = lead.plan ? ps.find((x) => x.id === lead.plan) : null;
  if (paso === 1) {
    return elegido
      ? `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el *${elegido.nombre}* en *${cop(precio)}* en lugar de ${cop(normal(elegido.id))}.\n\nSolo dime "sí" y te paso los datos 🧯`
      : `¿Pudiste revisar? 🙌 Si hoy te animas, te dejo el kit con descuento:\n${lista}\n\nResponde *1* o *2* y te paso los datos 🧯`;
  }
  if (paso === 2) {
    return `Así quedan el plan de emergencias, el acta de la brigada y las planillas con los datos de tu negocio 👆\n\n¿Quieres generar *gratis* tu lista de chequeo? Entra aquí:\n${enlaceVistaPrevia('bomberos')}`;
  }
  if (paso === 3) {
    return `Un dato clave 📌 En la visita, Bomberos no solo mira los extintores: también pide el *plan de emergencias*, la *brigada* y las *planillas de inspección* al día. Tener la carpeta lista hace la visita mucho más rápida.\n\n` +
      (elegido ? `Tu precio con descuento sigue en *${cop(precio)}*. ¿Te paso los datos?` : `Tus precios con descuento siguen hoy:\n${lista}\n\nResponde *1* o *2*.`);
  }
  return elegido
    ? `Último mensaje, para no molestarte 🙏 El *${elegido.nombre}* en *${cop(precio)}* sigue disponible hoy. Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir 🧯`
    : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir 🧯`;
}

// Guías: 4 seguimientos cortos (beneficio → muestra → descuento → cierre)
function textoSeguimientoGuias(paso, precio, lead) {
  const g = lead.guia && require('./guias/catalogo').get(lead.guia);
  const titulo = g ? g.titulo : 'la guía';
  const e = (g && g.icono) || '📘';
  // 27-dic: recibió la unidad gratis: se le pregunta si le sirvió, no por la muestra ni por la transferencia
  const un = lead.unidadEnviada && lead.unidadGuia === lead.guia && lead.status !== 'ESPERA_PAGO' ? require('./guias/unidad') : null;
  if (un && un.de(lead) && paso <= 2) return paso === 1 ? un.textoPregunta(un.de(lead), 'los datos de pago') : `¿Te quedó alguna duda de *${titulo}*? ${e} Pregúntame con confianza.\n\nSi quieres la guía completa, responde *sí* y te paso los datos de pago.`;
  // 17-dic: ya recibió las cuentas: no volver a ofrecer "te paso los datos"; se le recuerda pagar y mandar el comprobante
  if (lead.status === 'ESPERA_PAGO' && paso <= 3) {
    if (paso === 1) return `${e} ¿Pudiste hacer la transferencia para *${titulo}*? Si te quedó alguna duda antes de pagar, pregúntame por aquí 🙌\n\nCuando pagues, envíame la captura del comprobante y te llega al instante.`;
    if (paso === 2) return `¿Te quedó alguna duda de *${titulo}*? 🤔 ${(lead.muestraEnviada || lead.paginasMuestra) ? 'Puedes revisar otra vez la muestra que te envié arriba.' : 'Si quieres verla antes de pagar, escribe *MUESTRA* y te envío unas páginas gratis 🎁'}\n\nTambién recibimos tarjeta o PSE: escribe *tarjeta* y te paso el link.`;
    return `Si la pagas hoy, te la dejo en *${cop(precio)}* (antes ${cop(require('./guias/catalogo').precio(g))}) ${e}\n\nLas cuentas están arriba en el chat: transfiere *${cop(precio)}* y envíame la captura del comprobante.`;
  }
  if (paso === 1) return `${e} ${(lead.muestraEnviada || lead.paginasMuestra) ? `¿Pudiste ver la muestra de *${titulo}*?` : `¿Quieres ver antes unas páginas de *${titulo}*? Escribe *MUESTRA* y te las envío gratis 🎁`}\n\nSon ${(g && require('./guias/catalogo').tamano(g)) || 'fichas'} ilustradas, una por tema, con paso a paso, errores comunes y datos clave. Si la quieres, dime "sí" y te paso los datos.`;
  if (paso === 2) return (lead.muestraEnviada || lead.paginasMuestra)
    ? `¿Pudiste revisar con calma la muestra de *${titulo}*? 🎁 Si te quedó alguna duda, pregúntame. Si la quieres, dime "sí" y te paso los datos.`
    : `¿Te envío gratis unas páginas de *${titulo}* para que la revises con calma? Escribe *MUESTRA* y te llegan aquí 🎁`;
  if (paso === 3) return `Te la dejo hoy en *${cop(precio)}* (antes ${cop(require('./guias/catalogo').precio(g))}), pago único y te llega al instante por aquí ${e}\n\n¿Te paso los datos?`;
  return `Último mensaje para no molestarte 🙏 *${titulo}* sigue a *${cop(precio)}* hoy. Si la quieres, escríbeme "sí". Si no, no te vuelvo a escribir ${e}`;
}

function textoSeguimiento(paso, producto, precio, lead = {}) {
  if (producto === 'guias') return textoSeguimientoGuias(paso, precio, lead);
  if (producto === 'fotomultas') return textoSeguimientoFotomultas(paso, precio, lead);
  if (producto === 'arriendos') return textoSeguimientoArriendos(paso, precio, lead);
  if (producto === 'asambleas') return textoSeguimientoAsambleas(paso, precio, lead);
  if (producto === 'bomberos') return textoSeguimientoBomberos(paso, precio, lead);
  if (producto === 'odontologia') return textoSeguimientoOdontologia(paso, precio, lead);
  if (producto === 'drogueria') return textoSeguimientoDrogueria(paso, precio, lead);
  if (producto === 'turismo') return textoSeguimientoTurismo(paso, precio, lead);
  if (producto === 'bioseguridad') return textoSeguimientoBioseguridad(paso, precio, lead);
  if (producto === 'sanidad') return textoSeguimientoSanidad(paso, precio, lead);
  const p = infoPack(producto);
  const e = p.emoji;
  const conPlanes = producto === 'moldes' && require('./planes').hayPlanes() && !lead.plan;
  const ps = conPlanes ? preciosPlanes(true) : null;
  if (conPlanes && (paso === 1 || paso === 4)) {
    // Sin plan elegido: el descuento proporcional de cada plan ($10.000 → $8.000, $15.000 → $13.000, $20.000 → $17.000)
    const lista = ps.map((x) => `${x.emoji} ${x.nombre}: *${cop(x.valor)}* en lugar de ${cop(precioNormal('moldes', x.id))}`).join('\n');
    return paso === 1
      ? `Te dejo un regalo 🎁 la *Calculadora de Costos y Precios* que viene en el pack, para que veas cuánto puedes cobrar por cada prenda:\n${enlaceCalculadora(producto)}\n\nY si hoy te animas, te dejo los planes con descuento:\n${lista}\n\nResponde *${ps.map((_, i) => i + 1).join('*, *')}* y te paso los datos ${e}`
      : `Último mensaje, para no molestarte 🙏 Los precios con descuento siguen hoy:\n${lista}\n\nResponde con el número del plan. Si no te interesa, no te vuelvo a escribir ${e}`;
  }
  if (paso === 1) {
    return `Te dejo un regalo 🎁 la *Calculadora de Costos y Precios* que viene en el pack, para que veas cuánto puedes cobrar ${{ moldes: 'por cada prenda', muebles: 'por cada mueble (calcula láminas, herrajes y anticipo)' }[producto] || 'por cada postre'}:\n${enlaceCalculadora(producto)}\n\n` +
      `Y si hoy te animas, te dejo el ${producto === 'helados' ? 'paquete completo' : 'pack completo'} en *${cop(precio)}* en lugar de ${cop(precioNormal(producto, lead.plan))}. ` +
      `Solo dime "sí" y te paso los datos ${e}`;
  }
  if (paso === 2 && producto === 'muebles') {
    return `Te muestro cómo viene cada plano por dentro 👆 Despiece en mm con tapacanto, herrajes, cuántas láminas comprar y el plano de cortes.\n\n¿Quieres que te envíe gratis un plano completo para que lo revises? 🎁`;
  }
  if (paso === 2) {
    return producto === 'moldes'
      ? `Te muestro cómo viene cada patrón por dentro 👆 La ficha trae medidas, consumo de tela, despiece y el mapa para unir las hojas.\n\n¿Quieres que te envíe gratis un patrón completo para que lo revises? 🎁`
      : `Así viene cada receta por dentro 👆 con ingredientes, costeo y paso a paso.\n\n¿Quieres que te envíe gratis 5 recetas de muestra? 🎁`;
  }
  if (paso === 3) {
    return `Una propuesta: te doy acceso primero a todo el pack en modo vista previa para que veas que es lo que prometemos 🤝\n\n` +
      `Si te convence, pagas *${cop(precio)}* y se desbloquea todo.\n\nEscribe *HONESTIDAD* y te mando el acceso.`;
  }
  return `Último mensaje, para no molestarte 🙏 El precio de *${cop(precio)}* por ${p.queIncluye} sigue disponible hoy.\n\n` +
    `Si lo quieres, escríbeme "sí". Si no te interesa, no te vuelvo a escribir ${e}`;
}

// ---------------------------------------------------------------------------- intención
function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\s?¿]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const PALABRAS_SI = new Set(('si sii siii claro dale de una bueno listo ok oka okey okay okis oki okii oky okeo vale hagale perfecto excelente super va yes ' +
  'por favor porfa porfavor gracias muchas quiero lo la los me interesa deseo nequi daviplata pasame pasa mandame enviame envia manda ' +
  'el los dato datos cuenta numero senora senor amor reina linda corazon bendiciones amen y a mi una ya hagamosle de una vez ' +
  'regalame regala dame muestra pues entonces obvio seguro yo').split(' '));

// "sí", "si por favor", "dale de una", "ok mándame los datos"
// 17-dic: "Ok gracias", "listo, muchas gracias" cierran la conversación; no son un "sí" (mandaban las cuentas)
function esDespedida(texto) {
  return /^(ok\w*|okey|listo|bueno|vale|perfecto|entendido)?\s*(muchas |mil |muchisimas )?gracias( (a ti|a usted|por (la|tu|su) (informacion|info|atencion|ayuda)|igual(mente)?|muy amable))?$/.test(normalizar(texto));
}

// 27-dic: pregunta en qué formato viene ("¿eso viene solamente en PDF, viene en audios, videos o qué?"). Se tomaba como que pedía un audio.
function preguntaFormato(texto) {
  const n = normalizar(texto);
  if (/\b(manda|envia|explica|graba|habla|haga|haz)(me|melo|mela|nos)\b|\b(mandeme|envieme|expliqueme|grabeme|hableme|hagame|hazme)\b|\b(me|nos) (lo |la |le )?((puede|pueden|puedes|podria|podrian|podrias|pudiera|pudieras) )?(explic|mand|envi|grab|habl|hac|hag)\w*/.test(n)) return false;
  return /\b(vien\w*|tra(e|en|iga)|inclu\w+|contien\w+|es|son|seria|llega|llegan) ((eso|esto|solo|solamente|todo|con|en|un|una|unos|curso|por|o|si|tambien|la guia|el curso) ){0,4}(pdf|audios?|videos?|fisic[oa]s?|virtual|impres[oa]s?)\b/.test(n);
}

// 20-dic: el cliente pide que le expliquen por audio o dice que no sabe leer / no entiende la letra
function pideAudio(texto) {
  const n = normalizar(texto);
  if (!n) return false;
  if (/\b(no se (leer|escribir|de letras?|mucho de letras?)|no (puedo|alcanzo a) leer|no (veo|leo) bien|letras? (y )?(yo )?no (se|entiendo)|no (entiendo|le entiendo|comprendo) (bien )?(lo (que )?escrito|la letra|las letras|leyendo))\b/.test(n)) return true;
  if (preguntaFormato(texto)) return false;
  if (!/\b(un|una|con un|con una|en|por|por medio de un) (audio|audios|nota de voz|notas de voz|video hablado|videito hablado)\b/.test(n)) return false;
  if (/\b(te|le|les) (mando|envio|envie|mande|grabo|dejo|deje|paso) (un |una |el |este )?(audio|nota)|\bmi (audio|nota)|\bel audio que|\bescuch/.test(n)) return false;
  return /\b(mand|envi|hag|hac|explic|expliqu|necesit|regal|dig|habl|grab|quier|prefier|mejor|pued|podri|contest|respond)\w*/.test(n);
}

// 25-dic: "Ok muchas gracias por su honestidad, muchos éxitos": se despide. Con el bot esperando el nombre del negocio salía "No alcancé a leer
// bien los datos". Todas las palabras tienen que ser de cortesía, para no confundir el nombre de un negocio con una despedida.
// 26-dic: "Bueno grasias me estare comunicando con ustedes" salió como nombre del negocio en la planilla
function avisaDespues(texto) {
  const n = normalizar(texto);
  if (!n || n.includes('?') || n.length > 140) return false;
  return /\b(me|nos) (estare|estaremos|voy a estar) comunicando\b/.test(n) ||
    /\b(me|nos) (comunico|comunicare|comunicaremos|contacto|contactare) (con (ustedes|usted|vos|uds)|luego|despues|mas tarde|mas adelante|pronto)\b/.test(n) ||
    /\bme (pongo|pondre) en contacto\b/.test(n) ||
    /\b(yo )?(te|le|les|los) (escribo|escribire|aviso|avisare|llamo|contacto|estare (escribiendo|avisando)) (luego|despues|mas tarde|mas adelante|pronto|cuando)\b/.test(n) ||
    /^((bueno|ok|listo|gracias|yo) )*aviso (luego|despues|mas tarde|mas adelante|cualquier cosa)\b/.test(n) ||
    /\b(luego|despues|mas tarde|mas adelante) (yo )?(te|le|les|los|me) (escribo|aviso|comunico|contacto|hablo)\b/.test(n) ||
    /\b(estamos|estaremos|quedamos) en contacto\b/.test(n);
}
const PALABRAS_CIERRE = new Set(('muchos mucho mucha por su tu la el honestidad sinceridad informacion info atencion ayuda aclaracion aclararme decirme explicarme tiempo respuesta exitos exito suerte ' +
  'que dios lo la los le les te bendiga pase pasen tenga tengan este esta linda lindo excelente chao adios hasta luego pronto en sus su ventas negocio todo mejor lo deseo y navidad ano nuevo prospero').split(' '));
function esCierreCortes(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9? ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\bgra(s|z|cc)ias\b/g, 'gracias');
  if (avisaDespues(texto)) return true;
  if (!n || n.includes('?') || n.length > 140 || !/\b(gracias|exitos?|bendiga|chao|adios|hasta luego)\b/.test(n) || n === 'gracias') return false;
  return n.split(' ').every((w) => PALABRAS_ACUSE.has(w) || PALABRAS_CIERRE.has(w));
}

// 20-dic: "Ok", "Gracias", "Listo don Manuel, feliz tarde", "Atento", "Así quedamos": cortesía sin pedir nada
const PALABRAS_ACUSE = new Set(('ok oka okey okay okis oki okii oky okeo listo gracias muchas mil muchisimas bueno vale perfecto atento atenta entendido de acuerdo ' +
  'feliz dia tarde noche buen buena buenas igualmente igual bendiciones bendicion amen asi aso quedamos quedo con gusto muy amable ' +
  'nuevamente agradezco agradecido agradecida don dona senor senora manuel sofia amigo amiga y a usted ti tambien que este bien le lo te pues').split(' '));
// 26-dic: ya dijo que paga después y solo confirma interés ("Sí estoy interesada", "Me interesa", "Si la quiero"): no está pidiendo las cuentas
function soloConfirmaInteres(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || /[?¿]/.test(String(texto)) || n.split(' ').length > 9) return false;
  if (/\b(datos?|cuentas?|numero|nequi|daviplata|llave|tarjeta|pse|link|enlace|muestra|pasa\w*|manda\w*|envia\w*|envie\w*|regala\w*|ya|ahora|ahorita|pag\w*|compr\w*|no|pero)\b/.test(n)) return false;
  return esAfirmacion(texto) || /^((si+|claro|ok|bueno|listo|vale|que|pues|yo|la verdad) )*((estoy|quedo|sigo) (muy )?interesad[oa]|(si )?(me|mi) interesa( mucho)?|la quiero|lo quiero)( (gracias|muchas|la guia|el plan|el kit|en la guia|en el plan|en el kit))*$/.test(n);
}
// Sigue vigente el "pago mañana": no han pasado 48 h y no salió el recordatorio
function pagoPospuestoActivo(lead, ahora = Date.now()) {
  const pp = lead && lead.pagoPospuesto;
  return !!(pp && !pp.enviado && ahora - (pp.at || 0) < 48 * 3600e3);
}
// "Mañana, no tengo Nequi": pide tarjeta solo si la nombra; si no, manda el "mañana"
function sinNequi(texto) { return /\b(no tengo|sin)\b.{0,20}\b(nequi|daviplata|nek[iy]|nequy|niqui)\b/.test(normalizar(texto)); }
function esAcuse(texto) {
  const n = normalizar(texto);
  if (n.includes('?') || n.length > 80) return false;
  if (!n.replace(/[^a-z0-9]/g, '')) return true; // solo emojis o signos
  return esDespedida(texto) || n.split(' ').filter(Boolean).every((w) => PALABRAS_ACUSE.has(w));
}

// 24-dic: el bot se despidió o le dijo que no pagara todavía ("aquí lo espero cuando retome su estudio", "no pague todavía"): un "Ok" o "Vale"
// solo cierra la conversación. Antes salían las cuentas (unas 25 veces en un mes). Si había oferta, pregunta o precio, el "Ok" sigue siendo un sí.
function esOkDeCierre(texto, ultimoBot) {
  const n = normalizar(texto), b = normalizar(ultimoBot);
  if (!n || !b || String(ultimoBot).trim().startsWith('[') || /[?¿]/.test(String(texto) + String(ultimoBot)) || ofreceDatosPago(ultimoBot)) return false;
  if (!n.split(' ').every((w) => w === 'dale' || PALABRAS_ACUSE.has(w)) || !/[a-z]/.test(n)) return false;
  const espera = /\bno (me )?pagues?\b|\bcuando (la |lo |te |se |le )?(pueda|puedas|quiera|quieras|guste|gustes|decida|decidas|desee|desees|retome|retomes|anime|animes|necesite|necesites|quede bien)\b/.test(b);
  if (/\b(comprobante|captura|transferencia|cuentas)\b/.test(b) && !/\bno (me )?pagues?\b/.test(b)) return false;
  if (/\$ ?\d/.test(String(ultimoBot)) && !espera) return false;
  return espera || /\b(quedo|quedamos|quedare) (super |muy |bien )?(pendiente|atent[oa])\b|\ba la orden\b|\b(aqui|aca) (te|lo|la) espero\b|\buna persona (de nuestro|del) equipo\b|\bmuchos exitos\b|\btomate tu tiempo\b|\b(feliz|excelente|lindo|buen) (dia|resto de dia|tarde|noche|navidad|fin de ano)\b/.test(b);
}

function esAfirmacion(texto) {
  const n = normalizar(texto);
  if (!n || n.includes('?') || n.includes('¿') || n.length > 60 || esDespedida(texto)) return false;
  if (/^((si |ok |bueno )?(me parece|me parece muy|me parece super|esta|muy|super|todo) (bien|perfecto|excelente|genial|bueno)|genial|chevere|de acuerdo|hagamosle|hagamoslo|me sirve)( (gracias|por favor|porfa))?$/.test(n)) return true;
  const pal = n.split(' ').filter(Boolean);
  if (!pal.some((w) => /^(si+|claro|dale|bueno|listo|ok\w*|vale|hagale|perfecto|quiero|una|porfa\w*|favor|obvio|seguro|y)$/.test(w))) return false;
  return pal.every((w) => PALABRAS_SI.has(w));
}

// 17-dic: preguntas que NO son pedir las cuentas: precio o compra del animal/producto físico ("¿a cómo salen las codornices?",
// "quiero comprar uno, ¿dónde están ubicados?"), "quiero más información", "quiero saber…". Antes mandaban las cuentas de la guía.
const ANIMALES = 'codorni\\w*|gallin\\w*|pollit\\w*|pollos?|cuy(es)?|cerd\\w*|lechon\\w*|marran\\w*|conej\\w*|peces|pescad\\w*|tilapi\\w*|cachama\\w*|alevin\\w*|abejas?|colmenas?|toret\\w*|novill\\w*|terner\\w*|terneros?|vacas?|ganado|lombri\\w*|huevos?|animal(es)?|aves?|pie de cria';
function preguntaNoEsPago(texto) {
  const n = normalizar(texto);
  if (/\b(quiero|quisiera|necesito|me gustaria|deseo) (mas |un poco mas de |algo mas de )?(informacion|info|saber|preguntar|conocer)\b/.test(n)) return true;
  if (/\b(a como|a cuanto|cuanto (vale|valen|cuesta|cuestan|sale|salen|me vale|me valen)|precio de (cada|la|las|los|el|un|una)|valor de (cada|la|las|los|el|un|una))\b/.test(n)
    && new RegExp(`\\b(${ANIMALES})\\b`).test(n)) return true;
  if (/\b(donde|en que parte|que direccion)\b.{0,25}\b(estan|quedan|queda|ubicad\w*|ubican|los encuentro|recojo|recoger)\b/.test(n)) return true;
  if (/\b(comprar|compro|venden|vende|tienen|tiene)\b.{0,12}\b(uno|una|unos|unas|\d+)\b(?! (guia|libro|pdf|kit))/.test(n) && !/\b(guia|libro|pdf|kit|plan)\b/.test(n)) return true;
  if (/\b(venden|vende|tienen en venta|tienen para la venta)\b/.test(n) && new RegExp(`\\b(${ANIMALES})\\b`).test(n)) return true;
  return false;
}

// 27-dic: "estoy donde no hay como enviar plata", "por acá no hay transferencia" (vereda): paga después, no pide las cuentas
const SIN_COMO_PAGAR = /\bno (hay|tengo|encuentro) (como|forma de|manera de|donde|por donde) (\w+ )?(envi\w*|embi\w*|mand\w*|pag\w*|transfer\w*|consign\w*|gir\w*)\b|\b(ando|estoy|vivo|aca|aqui)\b.{0,20}\bno hay (transferencia\w*|nequi|corresponsal\w*|banco\w*)\b/;
// 27-dic: "estaba esperando un dinero y no llegó": lo que no llegó es la plata, no la muestra
const PLATA_NO_LLEGO = /\b(dinero|plata|platica|pago|sueldo|quincena|prima|giro)\b.{0,15}\bno (me |nos )?(ha |han )?(llego|llegado|llega|entro|entrado|cayo|caido)\b|\bno (me |nos )?(ha |han )?(llego|llegado|llega|entro|entrado|cayo|caido)\b (el |la |mi |un |una |ese |esa )?(dinero|plata|platica|pago|sueldo|quincena|prima|giro)\b/;

// Pide expresamente cómo pagar
function esPedidoPago(texto) {
  if (/^(si |ok |listo |bueno |hola )*((me )?(pasa|manda|envia|da|regala)(me|s|rme)? )?(por favor |porfa )?(otra vez )?(las |los |tus |sus )?(numeros? de )?cuentas?( de (pago|nequi))?( por favor| porfa| otra vez| gracias)*$/.test(normalizar(texto))) return true; // 29-dic: "cuentas", "pásame las cuentas"
  const n = normalizar(texto);
  if (preguntaNoEsPago(texto) || SIN_COMO_PAGAR.test(n)) return false;
  // 21-dic: las palabras tienen que ir cerca ("él ya sabe los datos míos… apenas me trae los documentos le pago" no pide las cuentas)
  return pideDatosYSilencio(n) || /\b(datos|dato|numero|cuenta|llave)\b.{0,40}\b(pago|pagar|nequi|daviplata|consignar|transferir)\b/.test(n) ||
    /\b(pasame|mandame|enviame|dame|regalame|deme|envieme|mandeme)\b.{0,40}\b(datos|dato|numero|cuenta|nequi|daviplata|llave)\b/.test(n) ||
    /\b(como|donde|a donde|a que numero|a cual)\b.{0,40}\b(pago|pagar|pagarle|pagarla|pagarlo|comprarla|comprarlos|consigno|consignar|consignarle|transfiero|transferir|transferirle|compro|comprar|comprarlo|cancelo|cancelar|adquirir|adquirirlo|envio|enviar|enviarle|embiar|embiarle|mando|mandar|mandarle|deposito|depositar|giro|girar|paso|pasar)\b/.test(n) ||
    /\b(quiero|voy a)\s+(comprar|pagar|adquirir|consignar|transferir)/.test(n) ||
    /^(por )?(nequi|daviplata|bre b|llave)$/.test(n) ||
    // "saque número le envío", "páseme el número", "deme la cuenta", "cuál es el número"
    /\b(saque|saca|sacame|saqueme|pase|pasa|paseme|passe|mande|manda|envie|envia|digame|dime|regale|cual es|cual seria|me da|me das|me pasa|me pasas|me manda|me envia)\b.{0,15}\b(el |su |ese |la |los )?(numero|nequi|daviplata|cuenta|llave|datos)\b/.test(n) ||
    // "a ese número", "a qué número", "a cuál número", "al nequi"
    /^(y |o |entonces |ok |listo |bueno )?(a|al|en) (ese|este|que|cual|su|el|cual es el) ?(numero|nequi|daviplata|cuenta|llave)\b/.test(n) ||
    /^(y |o |entonces )?(a|al|por) (nequi|daviplata)$/.test(n) ||
    /\b(a|al) (que|cual) (numero|nequi|daviplata|cuenta)\b/.test(n) ||
    // "le envío ya", "le transfiero", "le consigno ahorita" (avisa que va a pagar, sin comprobante todavía)
    /^(ya |listo |bueno |ok |entonces )?(le|te) (consigno|transfiero|pago|giro|envio la plata|mando la plata|envio el dinero|mando el dinero)( ya| ahorita| de una| ahora)?$/.test(n) ||
    // "sí, pásamelos", "mándelos", "envíemelos"
    /\b(pasamelos|pasemelos|mandamelos|mandemelos|enviamelos|enviemelos|mandelos|envielos|pasalos|mandalos|envialos|regalamelos)\b/.test(n) ||
    // "quiero el pack", "lo quiero", "me lo llevo", "lo compro", "quiero comprarlo"
    /^(si |ok |listo |bueno |dale )?(quiero (el|ese|este) (pack|paquete|kit|combo|mega pack)|(lo|la|los) quiero|me (lo|la|los) llevo|(lo|la|los) compro|quiero (comprarlo|comprarla|adquirirlo|pagarlo))( ya| de una| por favor| porfa)?$/.test(n);
}

// La última pregunta del bot fue si le pasa los datos de pago ("¿Te los envío de una vez?", "¿Te paso los datos?")
// Lo último que se le preguntó fue si quiere la muestra gratis (presentación o seguimientos)
// ¿Lo último que se nombra es la muestra, y no los datos de pago? Con pronombre ("¿Te la envío?") basta que la nombre; sin pregunta tiene que ser "si gusta, le comparto la muestra"
function ofertaMuestra(texto, conPregunta) {
  const f = String(texto || '').split(/[.!?\n]+/).map(normalizar).filter((x) => /[a-z]/.test(x));
  const i = f.map((x) => /\bmuestra\b/.test(x)).lastIndexOf(true);
  if (i < 0 || i < f.length - 2 || f.slice(i).some((x) => /\b(datos|cuentas?|link|transf\w+|comprobante|captura)\b/.test(x))) return false;
  if (/\b(ya|arriba)\b.*\bmuestra\b|\bmuestra\b.*\b(arriba|que te (envie|mande)|que le (envie|mande))\b/.test(f[i])) return false;
  return conPregunta || /\bsi (gustas?|quieres?|desea[s]?|prefieres?|te sirve|le sirve|te parece|le parece)\b.{0,25}\b(te|le) (envio|mando|comparto|paso|dejo) (primero |antes )?(la|una) muestra\b/.test(f[i]);
}
function ofrecioMuestraGratis(texto) {
  const tx = String(texto || '');
  if (/te paso los datos|Responde \*1\* o \*2\*/i.test(tx)) return false;
  if (/Escribe \*MUESTRA\*|te armo gratis|Te la armo\?|te envio gratis|te envío gratis|muestra gratis\?|ver primero una muestra/i.test(tx)) return true;
  // 28-dic: la IA lo pregunta con otras palabras ("¿Quiere ver primero la muestra gratis en PDF, o le cuento más?"). Si la misma pregunta
  // también ofrece comprar o los datos de pago, el "sí" no es solo para la muestra
  const q = normalizar((tx.match(/¿[^¿?]*\?/g) || []).pop() || '');
  // 29-dic: "Te mando la muestra gratis… ¿Te la envío?" / "Con la muestra puede comparar. ¿Se la comparto?" / "Si gusta, le comparto la muestra gratis." sin pregunta después
  if (/^(quieres que |quiere que )?(te|se|le) (la|las) (envio|envie|mando|mande|comparto|comparta|paso|pase|dejo|deje)( ahora| por aqui| por este chat| gratis)?$/.test(q.replace(/[^a-z ]/g, '').trim())) return ofertaMuestra(tx.slice(0, tx.lastIndexOf('¿')), true);
  // 30-dic: "te puedo pasar la muestra gratis, ¿te gustaría verla?": la pregunta tampoco repite "muestra"
  if (/^(y )?((te|le|se) (gustaria|interesa|interesaria|animas|anima)|quieres?|desea[s]?|prefieres?|la quieres?)( a)? (ver(la)?|revisar(la)?|recibir(la)?|mirar(la)?|conocerla|echarle un (ojo|vistazo)|darle un vistazo)( (primero|antes|ahora|gratis|mejor|con calma|por aqui|por este chat))*$/.test(q.replace(/[^a-z ]/g, '').trim())) return ofertaMuestra(tx.slice(0, tx.lastIndexOf('¿')), true);
  if (!q && ofertaMuestra(tx, false)) return true;
  return /\bmuestra\b/.test(q) && /\b(ver|verla|revisar\w*|mirar\w*|echar\w*|envi\w+|mand\w+|compart\w+|pas[oe]\w*|prefier\w+|gustaria|quier\w+|arm\w+|gener\w+)\b/.test(q) &&
    !/\b(datos|pag\w+|compr\w+|llev\w+|aprovech\w+|adquir\w+|pesos|mxn|cuentas?|link|enlace|complet[ao]|pudiste|pudo|viste|vio|llego|abrio|pareci\w*)\b|\$/.test(q);
}
// 26-dic: "Si por fa", "Claro qe si", "Yo deseo", "Si me gustaría": es un sí a la muestra aunque no esté en la lista de esAfirmacion
// 30-dic: en Perú "Ya" es "sí" ("Ya", "ya pues", "ya porfa", "ya envíame"). "Ya listo" o "ya pagué" no: ahí es "ya lo hice".
function esYaSi(texto) {
  if (/[?¿]/.test(String(texto))) return false;
  const n = normalizar(texto).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^((si|ok|claro|bueno) )?ya+( (ya|pues|pe|ps|dale|claro|si|ok|gracias|por favor|porfa\w*|xfa|bueno|esta bien|amig[oa]|senor(a|ita)?|(envi|mand|pas)[ae](me|la|mela)))*$/.test(n);
}
function aceptaMuestra(texto) {
  if (esYaSi(texto)) return true;
  const n = normalizar(texto).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || /[?¿]/.test(String(texto)) || n.split(' ').length > 7 || esPedidoPago(texto) || esRechazo(texto) || esDespedida(texto) || /^no\b/.test(n)) return false;
  if (/\b(compr\w*|pag\w*|guia|libro|completa|completo|la (quiero|kiero)|ya|despues|luego|manana|precio|valor|cuanto|nequi|daviplata|tarjeta)\b/.test(n)) return false;
  if (esAfirmacion(texto)) return true;
  // Todas las palabras tienen que ser de un "sí" ("deseo hablar con alguien" no lo es)
  const EXTRA = /^(fa|fis|xfa|xfavor|plis|porfis|gustaria|gustaroa|deseo|quesi|que|qe|q|unas?|es[ae]s?|recibir|resibir|ver|verla|verlas|mirar|primero|gratis|paginas?|hojas?|planilla|buen[oa]?s?|dias?|tardes|noches|envi\w*|embi\w*|enbi\w*|mand\w*|interesa|intereza|ibtereza|muy)$/;
  const pal = n.split(' ');
  return pal.some((w) => /^(si+|claro|quesi|dale|deseo|quiero|gustaria|gustaroa|fa|fis|xfa|xfavor|porfa\w*|favor|envi\w*|embi\w*|enbi\w*|mand\w*)$/.test(w)) && pal.every((w) => PALABRAS_SI.has(w) || EXTRA.test(w));
}
function ofreceDatosPago(texto) {
  const n = normalizar(texto);
  if (/nequi|daviplata/.test(n) && /\d{3} ?\d{3} ?\d{4}/.test(n)) return false; // ya trae las cuentas
  if (/\b(muestra|gratis|patron|receta)/.test(n)) return false; // ofrece la muestra, no los datos de pago
  return /\b(te|le) (los |las )?(paso|envio|mando|comparto|doy) (ya |de una |de una vez |ahora |ahorita )?.{0,25}\b(datos|cuentas?|numero|nequi|daviplata|pago)\b/.test(n) ||
    /\b(te|le) (los|las) (paso|envio|mando)\s*\?\s*$/.test(n) ||
    /\b(te|le) (los |las )?(paso|envio|mando|comparto) (ya|de una|de una vez|ahora|ahorita)\b/.test(n) ||
    /\bquieres que te (pase|envie|mande|comparta) (los datos|las cuentas|el numero)\b/.test(n) ||
    /\b(datos|cuentas) (de pago|para (pagar|la transferencia))\b.{0,20}\?/.test(n);
}

// 20-dic: la última pregunta del bot ofrecía contar o aclarar algo ("¿Quieres que te cuente qué trae cada unidad?", "¿Te quedó alguna duda?"):
// un "sí" pide esa respuesta, no las cuentas. Devuelve la pregunta, o '' si era de compra, pago o muestra.
function preguntaDeContenido(texto) {
  const qs = String(texto || '').match(/¿[^¿?]*\?/g);
  if (!qs || ofreceDatosPago(texto)) return '';
  const q = qs[qs.length - 1], n = normalizar(q);
  if (/\b(datos|cuentas?|pag\w+|compr\w+|nequi|daviplata|precio|muestra|gratis|planes|completa?|llev\w+|adquirir|asegurar|apartar|aprovechar\w*)\b/.test(n)) return '';
  return /\bte (cuente|cuento|explique|explico|detalle|detallo|diga|digo|resuma|resumo|aclare|aclaro)\b|\b(saber|conocer|ver|revisar) (mas|que|como|si|cuales|los temas|el contenido|el temario)\b|\b(duda|dudas|pregunta|preguntas|inquietud)\b/.test(n) ? q : '';
}

// Quita de una respuesta de la IA la frase que vuelve a ofrecer los datos de pago ("¿Te paso los datos…?").
// Devuelve '' si no queda nada útil.
function quitarOfertaDatos(texto) {
  const partes = String(texto || '').split(/(?<=[.!?…])\s+|\n+/);
  const quedan = partes.filter((p) => p.trim() && !ofreceDatosPago(p));
  const r = quedan.join(' ').replace(/\s+/g, ' ').trim();
  return r.length >= 15 ? r : '';
}

// Respuesta a "¿te paso los datos?": cualquier intención de seguir ("quiero el diseño", "o cómo", "dale", "sí")
// que no sea un no, una duda de confianza ni otra pregunta larga
function aceptaDatosPago(texto) {
  const n = normalizar(texto);
  if (!n || esRechazo(texto) || esDesconfianza(texto) || esDespedida(texto) || /^no\b/.test(n)) return false;
  if (n.split(' ').length > 8 || /[?¿]/.test(String(texto)) || preguntaNoEsPago(texto)) return false;
  if (esAfirmacion(texto) || esPedidoPago(texto)) return true;
  // 27-dic: "Vale, voy a mirar si descarga" es ver la muestra, no aceptar los datos
  if (/\b(voy a|dejeme|dejame|deje|ya la?|apenas|ahora la?|ahorita la?) (mirar\w*|miro|ver\w*|veo|revis\w*|descarg\w*|abrir\w*|leer\w*|leo|analizar\w*|estudiar\w*)\b/.test(n)) return false;
  // 21-dic: una pregunta sin signo ("Y todo el plan como es", "que trae") no acepta los datos; "o cómo" sí
  if (/^(o |y )?como$/.test(n)) return true;
  if (/^(y |pero |entonces )?(como|que|cual|cuales|cuanto|cuantos|cuando|donde|por que|porque)\b/.test(n)) return false;
  return /\b(si+|quiero|dale|listo|ok\w*|bueno|hagale|de una|claro|porfa\w*|favor|envie\w*|mande\w*|pase\w*|numero|nequi|daviplata|cuenta|perfecto|va|vale|ya|ahora|ahorita|comprar|compro|pago|pagar)\b/.test(n);
}

// 21-dic: el cliente pregunta, reclama o cuenta su caso (audios largos): no es momento de mandarle las cuentas aunque la IA lo pida
// `soloFuerte`: solo reclamo, asesoría o relato largo (una pregunta suelta no cuenta)
function noEsMomentoDeCuentas(texto, soloFuerte = false) {
  const n = normalizar(texto);
  if (!n || esPedidoPago(texto) || esAvisoPago(texto)) return false;
  if (soloFuerte) return /\b(asesoria|asesor juridico|abogad\w*|demanda\w*|mi caso|no entiendo|como asi|me estan cobrando|me van a cobrar|(hay|toca) que (\w+ )?pag\w*)\b/.test(n) || n.split(' ').length > 30;
  if (/\b(asesoria|asesor juridico|abogad\w*|demanda\w*|mi caso|no entiendo|como asi|me estan cobrando|me van a cobrar|(hay|toca) que (\w+ )?pag\w*|que es eso|que es esto|para que sirve)\b/.test(n)) return true;
  // Pregunta corta con ganas de comprar ("lo quiero, ¿cómo hago?", "¿por Nequi?"): sí se mandan
  if (n.split(' ').length <= 15 && /\b(comprar\w*|compro|adquir\w*|pagar\w*|pago|nequi|daviplata|transfer\w*|consign\w*|lo quiero|la quiero|los quiero|me interesa|me la llevo|me lo llevo)\b/.test(n)) return false;
  if (n.split(' ').length <= 25 && /\bquiero (la|las|el|los|esa|ese|esta|este) (guia|guias|plan|kit|pack|paquete|libro|curso)\b/.test(n)) return false;
  // El saludo "¿cómo están?" no cuenta como pregunta
  const sinSaludo = String(texto).replace(/¿?\s*(c[oó]mo (est[aá]s|est[aá]n|est[aá]|vas|va|le va|te va)|qu[eé] tal)\s*\??/gi, ' ');
  if (/[?¿]/.test(sinSaludo)) return true;
  // 27-dic (Sanidad): "en las diez planillas me dan los datos que debo llenar": pregunta por el contenido, no por los datos de pago
  if (/\b(planillas?|formatos?|documentos?|plan|kit|guia)\b.{0,30}\b(me dan|dan|trae|traen|viene|vienen|incluye|incluyen)\b.{0,25}\b(datos|valores|temperaturas)\b.{0,30}\b(llen\w*|anotar|escribir|diligenci\w*|poner)\b/.test(n)) return true;
  // 22-dic: preguntas sin signo ("Eso como lo envian", "Que es la llave", "cuál es la diferencia…")
  if (preguntaPorPlanes(texto) || /\bcomo (me )?(lo |la |los |las )?(envian|mandan|entregan|llega|llegan|recibo)\b/.test(n)) return true;
  return n.split(' ').length > 30;
}

// 21-dic: pregunta cómo se llenan las planillas o pide una ya llena de ejemplo (Sanidad). "¿Vienen ya diligenciadas?" no cuenta: eso es qué plan las trae.
function pideEjemploLleno(texto) {
  const n = normalizar(texto);
  if (!n || n.split(' ').length > 60) return false;
  const LL = '(llen\\w*|dilig\\w*)';
  return new RegExp(`\\b(ejemplo|muestra|muestrario|modelo|guia)\\b.{0,40}\\b${LL}\\b|\\b${LL}\\b.{0,25}\\b(de |un |como )?(ejemplo|muestra|modelo)\\b`).test(n) ||
    new RegExp(`\\bcomo (es que |es q )?((yo|se|las?|los?|le|les|me|toca|hay que|debo|tengo que|tenemos que|puedo|podemos|voy a|vamos a) ){0,3}${LL}\\b`).test(n);
}

// Pide ver el producto: fotos, catálogo, ejemplo, muestra
// 27-dic: pide el índice de la guía o pregunta qué trae en general ("¿qué trae?", "el temario", "qué temas tiene")
function pideIndice(texto) {
  const n = normalizar(texto).replace(/[¿?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 14 || /\b(la|el|las|los) de\b|\b(muestra|nequi|daviplata|cuenta|cuentas|llave|combo|otra guia|otro libro)\b/.test(n)) return false;
  if (/\b(indice|temario|tabla de contenidos?|que temas|cuales (son los )?temas|lista de temas|(todos )?los temas|contenido (completo|de la guia|del libro|del material))\b/.test(n)) return true;
  return /^((y|pero|hola|buenas|buenos dias|buenas tardes|buenas noches|ok|bueno|quiero saber|quisiera saber|me gustaria saber|digame|dime) )*(que|q|k|de que) (es lo que |mas |todo |cosas )?(trae|traen|trata|se trata|incluye|incluyen|contiene|contienen|viene|vienen)\b/.test(n);
}
// Pregunta por un tema puntual ("¿trae el tema de los cortes?", "¿explica cómo inmunizar?"): si no tiene el índice, le llega con la respuesta
function preguntaTema(texto) {
  const n = normalizar(texto);
  if (preguntaFormato(texto)) return false;
  return n.split(' ').length <= 25 && /\b(trae|traen|incluye|incluyen|explica|explican|ensena|ensenan|contiene|habla de|hablan de|viene (el|la|lo|los|las|como)|aparece (el|la|lo|los|las|como))\b/.test(n)
    && !/\b(pag\w*|nequi|daviplata|cuenta|llave|transfer\w*|comprobante|precio|cuesta|vale|domicilio|envio)\b/.test(n);
}

function esPedidoMuestra(texto) {
  const n = normalizar(texto);
  // 24-dic: "Si quiero ver una pagina", "me puede regalar otra página para mirar", "una parte del contenido para leer"
  if (/\b(ver|mirar|leer) (una|unas|otra|otras|alguna|algunas|dos|tres) (paginas?|hojas?|fichas?)\b/.test(n) ||
    /\b(regal|envi|mand|muestr|pas)\w* (una|unas|otra|otras|alguna|algunas) (paginas?|hojas?|fichas?|parte del (contenido|libro))\b/.test(n)) return true;
  // 27-dic: "¿trae videos o es en PDF?" es una pregunta: se responde, no se manda la muestra
  if (preguntaFormato(texto) && !/\b(foto|fotos|imagen|imagenes|catalogo|ejemplo|muestra|muestrame|mostrar|muestras|ver|vista previa|pantallazo|captura)\b/.test(n)) return false;
  return /\b(foto|fotos|imagen|imagenes|catalogo|ejemplo|muestra|miestra|muetra|muesra|muesta|mustra|muestrame|mostrar|muestras|video|videos|ver el material|ver los moldes|ver como|como vienen|como viene|como son|como se ven|vista previa|pantallazo|captura)\b/.test(n);
}

// Duda de si es real / miedo a estafa
// 16-dic: prueba mitad y mitad de "muestra sin esperar". Grupo fijo por número: último dígito par = prueba.
// 22-dic: parte de los chats que atiende Claude (CLAUDE_PORCENTAJE, 0 a 100). Va por el antepenúltimo dígito:
// el último y el penúltimo ya reparten las pruebas de la muestra y de los audios.
function atiendeClaude(phone) {
  const v = process.env.CLAUDE_PORCENTAJE;
  const p = v === undefined || v === '' ? 100 : Number(v);
  if (!Number.isFinite(p) || p >= 100) return true;
  return Number(String(phone || '').replace(/\D/g, '').slice(-3, -2) || 0) * 10 < p;
}

// 22-dic: a 2 clientes les llegó la nota que la IA se escribe a sí misma ("El cliente ya vio las cuentas…, lo mejor es…").
// Si la respuesta viene entre <mensaje></mensaje> se usa solo eso; además se quitan los párrafos que son nota y no mensaje.
const NOTA_INTERNA = /^\W*(?:(?:el|la|este|esta) client[ea] (?:ya|no|solo|s[oó]lo|dij[oe]|dice|est[aá]|pregunta|pregunt[oó]|quiere|pide|pidi[oó]|acaba|repite|insiste|parece|respondi[oó]|responde|escribi[oó]|escribe|salud[aó]|envi[oó]|mand[oó]|menciona|confirma|muestra inter[eé]s|se (?:despide|queja|muestra)|tiene (?:dudas|una duda))\b|(?:debo|deber[ií]a|voy a) (?:responder|contestar|ofrecer|preguntarle|explicarle)\b|lo mejor es (?:responder|retomar|preguntarle|no insistir)\b|respuesta (?:breve|corta|c[aá]lida|final|sugerida)\b|respeto su decisi[oó]n\b|seg[uú]n (?:las|mis) (?:reglas|instrucciones)\b|(?:nota|razonamiento|an[aá]lisis|pensamiento)(?: interna?o?)?:|the (?:user|customer|client) |i (?:should|need to|will) )/i;
function soloMensaje(texto) {
  let t = String(texto || '').replace(/<(thinking|razonamiento|analisis|nota)>[\s\S]*?(<\/\1>|$)/gi, '');
  const m = t.match(/<mensaje>([\s\S]*?)(?:<\/mensaje>|$)/i);
  if (m) t = m[1];
  t = t.replace(/<\/?mensaje>/gi, '');
  return t.split(/\n+/).some((x) => NOTA_INTERNA.test(x)) ? t.split('\n').filter((x) => !NOTA_INTERNA.test(x)).join('\n').replace(/\n{3,}/g, '\n\n').trim() : t.trim();
}

function grupoPrueba(phone) {
  const d = Number(String(phone || '').replace(/\D/g, '').slice(-1));
  return Number.isFinite(d) && d % 2 === 0 ? 'prueba' : 'control';
}

// Quiere pagar con tarjeta, PSE u otro medio que no sea Nequi/Daviplata
const MEDIO_PAGO = '(nequi\\w{0,2}|nek[iy]|nequy|niqui|daviplata|bancolombia|bre ?b)';
// 24-dic: "No me abre neki", "está caído nequi": no puede pagar por ahí (antes se le reenviaba la muestra). "No tengo plata en nequi" no cuenta.
function esFallaMedioPago(texto) {
  const n = normalizar(texto);
  if (n.split(' ').length > 25 || !new RegExp(`\\b${MEDIO_PAGO}\\b`).test(n) || /\b(plata|dinero|saldo|platica|efectivo)\b/.test(n)) return false;
  return esNoAbre(texto) || /\b(caid[oa]|bloquead[oa]|no (me )?(sirve|entra|deja|quiere abrir)|(esta|anda) (fallando|mal|en mantenimiento)|en mantenimiento)\b/.test(n);
}

function esPedidoTarjeta(texto) {
  const n = normalizar(texto);
  return /\b(tarjeta|credito|debito|pse|link de pago|enlace de pago|no tengo (cuenta (de |en )?)?(nequi|daviplata|nek[iy]|nequy|niqui)|otro medio de pago|otra forma de pago|bancolombia)\b/.test(n);
}

function esDesconfianza(texto) {
  const n = normalizar(texto);
  return /\b(estafa\w*|estafar|robo|roban|robaron|robar|engano\w*|enganar|miedo|desconfi\w*|sospech\w*|garantia|confiable|confiar|confio|es real|algo real|tan cierto|es cierto|es seguro|sera seguro|seguro que|no me llegaron|nunca me llegaron|no me enviaron|nunca me enviaron|perdi mi dinero|perdi la plata|(se )?pierd\w* (mi|la|el|mis) (plata|dinero|pago|platica)|quien me (asegura|garantiza)|que me (asegura|garantiza)|que garantia|sin (tener )?(ningun )?soporte|me (van a )?tumba\w*|tumbad\w*|ladron\w*|fraude\w*|son reales|es verdad que|no confio|como confio|primero (me )?(mand|envi|pas)\w*|si (envian|mandan|llegan|llega)|como se que|como saber|(algun|unos?) ejemplos?|ejemplos? de (lo|los|trabajos)|(algunos|los) (que|q) (has|han) hecho)\b/.test(n);
}

// 28-dic: "Reenvía los datos para pagarte y así ya no me escribas más": quiere pagar, no despedirse
function pideDatosYSilencio(texto) {
  const n = normalizar(texto);
  return !/\bno (me )?(reenvi|envi|mand|pas)\w*\b.{0,25}\b(datos|cuentas?|numero|link|enlace|codigo|referencia)\b/.test(n)
    && /\b(reenvi|envi|mand|pas|dame|deme|regal)\w*\b.{0,25}\b(datos|cuentas?|numero|link|enlace|clabe|codigo|referencia)\b.{0,30}\b(pag|deposit|transf|compr|consign)\w*/.test(n);
}

// Ya no quiere / pide que no le escriban
function esRechazo(texto) {
  const n = normalizar(texto);
  if (pideDatosYSilencio(n)) return null;
  if (/\b(no me (escriban|escribas|escriba|molesten|molestes)|dejen? de (escribir|escribirme|molestar)|no (me )?(vuelvan|vuelvas) a escribir|no quiero (ya )?(nada|mas)|ya no (quiero|me interesa)|no me interesan?|no (jodan?|jodas|molesten?|molestes|fastidien?|fastidies)|dejen? de (joder|fastidiar)|no (lo |la |los )?(quiero|deseo|voy a) (adquirir|sdquirir|comprar|tomar)(lo|la|los)?|no gracias|stop|basta|borrame|eliminame|no estoy interesad\w*)\b/.test(n)) return 'fuerte';
  // 20-dic: "no me manden mensajes", "no me llamen más", "los voy a bloquear" (una clienta lo pidió por audio y le siguió llegando)
  if (pideNoContacto(n)) return 'fuerte';
  return null;
}

// Pide que no se le escriba o avisa que va a bloquear. Un reclamo ("¿por qué no me mandan la guía?") no cuenta.
function pideNoContacto(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9ñ? ]+/g, ' ').replace(/\s+/g, ' ');
  if (/\bya (lo |la |le |les |te )?(pague|transferi|consigne|cancele)\b/.test(n)) return false; // dice que pagó: se le atiende
  const verbo = '(manden?|mandes|envien?|envies|llamen?|llames|escriban?|escribas|contacten?|contactes)';
  return new RegExp(`\\bno (me |nos )?(vuelvan? a |vuelvas a )?${verbo} (mas|nunca mas|mensajes?|mensajitos|sms|whatsapps?|propaganda|publicidad|informacion|tantos?)\\b`).test(n) || new RegExp(`\\bno (me|nos) ${verbo} nada\\b`).test(n) ||
    /\bno (me |nos )?(vuelvan?|vuelvas) a (mandar|enviar|llamar|contactar)\b/.test(n) ||
    /\b(no mas|ni) (mensajes|llamadas)\b/.test(n) || /\bno quiero (mas )?(mensajes|llamadas|que me (escriban|llamen|manden))\b/.test(n) ||
    /\bdejen? de (mandar|enviar|llamar)(me|nos)?\b/.test(n) ||
    /\b(lo|los|la|las|te|le|les) (voy a (a )?|tendre que |toca |tengo que )(bloquear|reportar|denunciar)\b|\bvoy a (a )?(bloquear|reportar|denunciar)(lo|los|la|las|te)\b|\b(lo|los|te) (bloqueo|reporto)\b/.test(n);
}

// Pide el descuento que se le ofreció
function esPedidoDescuento(texto) {
  const n = normalizar(texto);
  if (n.includes('?') || /\b(sera|todavia|aun|hasta cuando|el lunes|manana|despues)\b/.test(n)) return false;
  return /\b(quiero|dame|pasame|aprovechar|tomo|acepto|si)\b.*\b(descuento|promo|promocion|oferta|datos actualizados)\b/.test(n) || /^(7|8|12)\s?000$|^(34|39|59|69)\s?900$/.test(n.replace(/\s/g, ''));
}

// Avisa que ya pagó o que manda el comprobante
function esAvisoPago(texto) {
  const n = normalizar(texto);
  return /\b(ya (pague|transferi|consigne|cancele|envie|mande|hice|realice|efectue)|ya (hice|realice|efectue|mande|envie) el (pago|pgo|giro|deposito)|listo el (pago|pgo)|ahi (le|te) (envie|mande)|te (envie|mande) el comprobante|comprobante)\b/.test(n);
}

// "No me llegó", "nada que llega": espera algo (la muestra) que no ve en el chat
function esNoLlego(texto) {
  const n = normalizar(texto);
  if (PLATA_NO_LLEGO.test(n)) return false;
  return /\b(no (me )?(ha |han )?(llega|llegado|llego|llegan|llegaron|aparece|aparecen)|nada que (llega|aparece|sale)|no (veo|recibo|recibi|me sale) (nada|el archivo|los archivos|la muestra|el pdf|el patron|el molde|ningun)|todavia nada|aun nada|y la muestra|donde (esta|quedo) la muestra|no ha llegado nada|no me ha llegado nada|sigo esperando)\b/.test(n);
}

// 28-dic: espera la muestra de la guía y no la ve, o la perdió ("No he recibido nada", "no me yego nada", "se me borró", "compárteme la portada").
// Antes el bot le pedía cuatro veces escribir "muestra". Si habla del pago o del correo, no es la muestra.
function esperaVerMuestra(texto) {
  const n = sinPegar(normalizar(texto));
  if (n.split(' ').length > 25 || /\b(pag(?!in)\w*|datos|numero|deposit\w*|transf\w*|comprobante|ticket|oxx?o|link|enlace|cuentas?|codigo|correo|gmail|email|clabe|spei|tarjeta|compra|compre)\b/.test(n)) return false;
  return esNoLlego(texto) || esNoVeMuestra(texto) || esNoAbre(texto) || esPideImagenes(texto)
    || /\b(no|nunca) (he|hemos|me ha|me han) (recibido|yegado|enviado|mandado) (nada|la muestra|el (pdf|archivo))\b|\b(no|nunca) (me )?(ha )?y(ega|ego|egado|egan)\b/.test(n)
    || /\bse (me )?(borro|borraron|borr[ao]+lo|elimino|eliminaron)\b|\b(borre|elimine) (el|la|los|las) (mensajes?|chat|archivo|pdf|muestra)\b/.test(n)
    || /\b(compart|mand|envi|muestr|ensen|pas)\w* (\w+ )?(la )?portada\b/.test(n);
}

// 28-dic: pide que se la manden por transportadora o a su dirección: cree que es un libro impreso (todo es PDF)
function pideEnvioFisico(texto) {
  const n = normalizar(texto);
  if (/\b(int[er]*a? ?rr?apidisimo|intra ?rr?apidisimo|servi ?entrega|coordinadora|transportadora|estafeta|dhl|fedex|paqueteria)\b/.test(n)) return true;
  return /\b(envi|mand)\w* .{0,25}\b(a mi (casa|direccion|domicilio|pueblo|ciudad|finca)|a domicilio|a esta direccion|a la direccion)\b/.test(n)
    // 29-dic: "en cuanto lo tenga lo envío" habla del comprobante, no de un envío
    || /\b(cuanto|costo|valor|precio) .{0,20}(?<!\b(?:lo|la|los|las|le|te|se|yo) )\benvios?\b(?! (el|la|los|las|al|a (ese|este|nequi)) ?(pago|plata|dinero|comprobante|numero|nequi)?)/.test(n)
    || /\b(mi direccion es|envios? (a|hasta) (todo|toda|mi|otra|otras))\b/.test(n);
}

// 25-dic: palabras pegadas y errores de dedo al decir que no puede ver ("Nopude ber nada", "Perono. Abre", "nose abre")
function sinPegar(n) {
  return n.replace(/\b(pero|si|nono)(no|si)\b/g, '$1 $2').replace(/\bno(me|se|pude|puedo|abre|abrio|carga|sale)\b/g, 'no $1')
    .replace(/\bnono\b/g, 'no').replace(/\bber\b/g, 'ver').replace(/\bh?abr(e|en|ir|io)\b/g, 'abr$1').replace(/\bpud[oe]\b/g, 'pude');
}

// 25-dic: la IA le pide al cliente escribir "no me llegó" y no le respondió nada más: es mejor mandarle la muestra en imágenes de una vez
function iaPideFraseNoLlego(texto) {
  if (!/\bno me llego\b/.test(normalizar(texto))) return false;
  const util = String(texto).split(/(?<=[.!?…👆🙏😊🐝📂])\s+|\n+/).filter((f) => !/\b(no me llego|arrib\w*|muestra|(no|si) (te|le|se|la|lo) |aparece|abre|abrirl[oa]|descarg\w*|tranquil\w*|preocup\w*|pendiente|atent[ao]|que pena|archiv\w*|documento|cuentas? que tal|sin afan)\b/.test(normalizar(f)));
  return normalizar(util.join(' ')).length < 25;
}

// 25-dic: quiere pagar en efectivo o consignando, sin Nequi en el celular ("yo retiro del banco y consigno, estamos en vereda")
function pagaEnEfectivo(texto) {
  const n = normalizar(texto);
  if (n.split(' ').length > 40 || /\b(ya|le|les|te) (lo |la )?(consigne|pague|transferi|deposite|hice)\b|\befectivo en (el )?(nequi|daviplata)\b/.test(n)) return false;
  if (/\b(efecty|corresponsal\w*|baloto|super ?giros|(en|el|tengo|por|con) efectivo)\b/.test(n)) return true;
  return /\bconsign\w*\b/.test(n) && /\b(retiro (del|en el) banco|vereda|todo cerrado|cerrados?|no (manejo|tengo|uso) (nequi|neki|neky|daviplata))\b/.test(n);
}
function textoPagoEfectivo(settings, monto, que) {
  return `¡Claro! También puedes pagar en efectivo, sin tener Nequi 🙌\n\n1️⃣ Ve a un *corresponsal Bancolombia* o a un punto de recarga Nequi.\n2️⃣ Pide una *recarga a Nequi* a este número: \`${settings.nequiNumero || '3058742138'}\` (a nombre de ${settings.nequiTitular || 'Manuel Tavera'}).\n3️⃣ El valor es *${cop(monto)}*.\n4️⃣ Mándame por aquí la foto del recibo y te llega ${que}.\n\nSin afán: te guardo ese precio 😊`;
}

// 25-dic: "Ambos me sirven" a "¿una muestra gratis o los datos de pago?", o "mándame la muestra y los datos"
function pideMuestraYCuentas(texto, ultimoBot = '') {
  const n = normalizar(texto), b = normalizar(ultimoBot);
  if (/\b(sin|no (quiero|necesito)|ya vi) (la )?muestra\b/.test(n)) return false;
  if (/^(si |ok |bueno |claro |dale |listo )*(quiero |me sirven |envi\w+ |mand\w+ |pas\w+ |las |los )*(ambos|ambas|los dos|las dos|las 2|los 2)( (me sirven|cosas+|por favor|porfa|gracias|estan bien|si))*$/.test(n)) return /\bmuestra\b/.test(b) && (/\b(datos|cuentas?|pago)\b/.test(b) ||
    // 27-dic: "¿la aprovechas de una vez por los $149 pesos o prefieres revisar primero la muestra gratis?"
    (/\bo (la |una |mejor )?(prefieres?|quieres?|ver|revisar|te mando|muestra)\b/.test(b) && /\b(pesos|mxn|link|compr\w+|adquir\w+|aprovech\w+|llev\w+|pagar\w*)\b/.test(b)));
  return n.split(' ').length <= 20 && /\bmuestra\b.{0,30}\by\b.{0,30}\b(datos|cuentas?|numero|nequi)\b|\b(datos|cuentas?|numero)\b.{0,30}\by\b.{0,20}\bmuestra\b/.test(n);
}

// 19-dic: no ve la muestra ("No sale ninguna página", "No vi nada")
function esNoVeMuestra(texto) {
  const n = sinPegar(normalizar(texto));
  return /\bno (me )?(sale|salen|salio|aparece|aparecen|vi|veo|pude ver|puedo ver|se ve|se ven|muestra|trae) (nada|ni ?guna?|ningun[ao]?|las? (paginas?|muestra|guia)|el (archivo|pdf|documento))\b/.test(n)
    // 19-dic: "¿podrías reenviarlo?", "qué pasó con la lección de muestra"
    || /(?<!\bno )\b(reenvi\w+|(envi|mand)\w+ (de nuevo|otra vez|nuevamente))\b/.test(n) || /\bque paso con (la|las|mi) (\w+ de )?(muestra|paginas)\b/.test(n);
}

// 19-dic: pide la muestra en imágenes ("¿me la pueden enviar en imágenes?")
function esPideImagenes(texto) {
  return /\b(en|por|como) (una |unas )?(imagen|imagenes|foto|fotos|jpg)\b/.test(normalizar(texto));
}

// 19-dic: pregunta por pago contra entrega o envío físico (todo lo que se vende es digital)
function esContraEntrega(texto) {
  const n = normalizar(texto);
  return /\b(contra ?entrega|contra-entrega|pago (al|cuando) (recibir|reciba|llegue)(?! (a |al )?(la |mi |el )?(casa|pueblo|ciudad|quincena|sueldo|plata))|pagar (al|cuando) (recibir|reciba|llegue)(?! (a |al )?(la |mi |el )?(casa|pueblo|ciudad|quincena|sueldo|plata))|envios? (fisicos?|a domicilio)|hacen envios?)\b/.test(n);
}

// 27-dic: no quiere pagar por adelantado, o pide recibir primero ("no envío dinero adelantado", "mándeme la guía y yo le pago", "pago cuando me llegue")
function pideRecibirPrimero(texto) {
  if (pideEnvioFisico(texto)) return false; // 28-dic: primero hay que aclararle que es un PDF
  if (esContraEntrega(texto)) return !/\b(envios? (fisicos?|a domicilio)|hacen envios?)\b/.test(normalizar(texto));
  const n = normalizar(texto).replace(/[¿?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 60) return false;
  const PAGO = '(pag\\w+|plata|platica|dinero|consign\\w+|transfer\\w+|transfier\\w+|cancel\\w+)';
  if (new RegExp(`\\b${PAGO}\\b.{0,40}\\b(adelantad[oa]s?|adelanto|anticipad[oa]s?)\\b`).test(n) || new RegExp(`\\b(por adelantado|por adelanto|anticipadamente)\\b.{0,30}\\b${PAGO}\\b`).test(n)) return true;
  if (/\b(pago|pagaria|pagare|cancelo|consigno|transfiero|le pago|te pago) (al|cuando|apenas|una vez|despues de|despues que) (ya )?(me |lo |la )?(recib\w+|llegu?e\w*|llega|tenga|tenerl[oa])\b(?! (a |al )?(la |mi |el )?(casa|pueblo|ciudad|quincena|sueldo|plata|pago))/.test(n)) return true;
  if (/\b(primero (tengo que|debo|hay que|toca|me toca|yo) (pag\w+|consign\w+|transf\w+)|(debo|tengo que|hay que|toca) (pag\w+|consign\w+|transf\w+) primero)\b/.test(n)) return true;
  if (/\bsi (me |usted |tu )?(la |lo |me la |me lo )?(envia|manda)s?( (la guia|el libro|primero|\w?rimero|usted))? (yo |ya |ahi )?(se la|se lo|te|le|la|lo) (pago|consigno|cancelo)\b/.test(n)) return true;
  // 27-dic: "sin ver no se puede, lo ponen a perder" (con errores de dedo) y "primero pago y no los vuelvo a ver"
  const SINVER = 'sin ?[vb]er(l[oa]s?)?', COMPRA = '(pag\\w+|compr\\w+|consign\\w+|transf\\w+|(se ?)?pued[eo]|(se ?)?pude)';
  if (new RegExp(`\\b${SINVER}\\b.{0,15}\\bno (se ?|le |les |lo |la )?${COMPRA}\\b`).test(n) || new RegExp(`\\bno (se ?|le |les |lo |la |voy a |puedo )*${COMPRA}\\b.{0,25}\\b${SINVER}\\b`).test(n)) return true;
  if (/\b(lo|la|me|nos|uno|a uno|los) (pon\w+|dejan) a perder\b/.test(n)) return true;
  if (new RegExp(`\\b${PAGO}\\b.{0,30}\\bno (te|le|les|los?|las?|se) (vuelv\\w+|volver\\w*) a ver\\b`).test(n)) return true;
  // Pide que le manden primero: no cuenta si lo que pide son las cuentas, la muestra o información
  if (/\b(cuentas?|datos|numeros?|nequi|daviplata|llave|qr|link|enlace|muestras?|prueba|info|informacion|fotos?|imagen|imagenes|video|audio|precio)\b/.test(n)) return false;
  const MANDA = '(mand[ae]\\w*|envi[ae]\\w*|pas[ae]m?e?l?[oa]?)', LUEGO = '(luego|despues|ahi si|ahi|entonces|ya|y yo|yo|le|te)';
  if (new RegExp(`\\bprimero (me |que me |usted |tu )?(la |lo |me )?${MANDA}\\b`).test(n) || new RegExp(`\\b${MANDA} (\\w+ ){0,3}primero\\b`).test(n)) return true;
  return new RegExp(`\\b${MANDA} (\\w+ ){0,6}(y|e|i|luego|despues)( ${LUEGO}){0,3} (me |le |la |lo )?(pago|pagaria|consigno|consignar|transfiero|cancelo)\\b`).test(n);
}

// 19-dic: el bot promete que una persona escribe, responde o revisa el chat (no cuenta si es condicional: "si algo no te abre, una persona te ayuda")
function prometePersona(texto) {
  return String(texto || '').split(/[.!?\n]+/).some((f) => {
    const n = normalizar(f);
    if (/\bcombo\b/.test(n) || /\bsi (llegas|llega|tienes|tiene|necesitas|algo|te|se|no|tampoco|quieres|hay|en algun)\b/.test(n)) return false;
    return /\b(una persona (de(l| nuestro) equipo|ya|te|le|revisa)|un asesor|una asesora|alguien (del equipo|te)|nuestro equipo)\b.{0,60}\b(revisa\w*|escrib\w*|respond\w*|atend\w*|atien\w*|ayud\w*|contact\w*|comuni\w*)\b/.test(n)
      || /\b(deje|dejo|pase|paso) (el caso|la alerta|el aviso|tu caso)\b.{0,60}\b(persona|asesor|asesora|equipo)\b/.test(n);
  });
}
// Sigue esperando a una persona: el aviso dura 48 h o hasta que el operador escriba o lo quite en el panel
function esperaPersona(lead) {
  return !!(lead && lead.pidePersona && Date.now() - lead.pidePersona < 48 * 3600e3);
}
// 19-dic: el bot (IA) se despide diciendo que no escribe más → se apagan los seguimientos
function prometeNoEscribir(texto) {
  return /\bno (te|le|les) (vuelvo a escribir|volver(e|emos) a (escribir|molestar)|escribo mas|molesto mas|escribir(e|emos) mas)\b|\b(dejamos|dejo|dejaremos|dejare) de (escribirte|escribirle|molestarte|molestarle)\b/.test(normalizar(texto));
}

// 19-dic: saludo o interés sin decir de qué tema ("Buenas tardes", "Me interesa", "Sí", ".")
function esTextoSinTema(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return true;
  return /^((hola+|holi|buen[oa]s?|dias?|tardes?|noches?|si|claro|ok|okay|vale|listo|dale|bien|gracias|muchas|por favor|porfa|porfavor|me|estoy|interesa|intereso|interesad[oa]|interesa(ria)?|gustaria|quiero|quisiera|deseo|necesito|mas|saber|conocer|recibir|conseguir|obtener|informacion|info|informes|del|el|la|sobre|de|eso|esto|anuncio|y|a|que tal|como (esta|estas|estan)|precio|cuanto|vale|cuesta)( |$))+$/.test(n);
}

// La IA ofrece la muestra ("¿Te envío gratis un patrón completo?") o dice que ya envió un archivo
function iaOfreceMuestra(texto) {
  const n = normalizar(texto);
  return /\b(te (envio|mando|comparto)|quieres que te (envie|mande|comparta)|te gustaria (que te envie|recibir|ver))\b.{0,80}\b(gratis|muestra|patron|molde|recetas?|plano)\b/.test(n) || /\bmuestra gratis\b.{0,40}\?/.test(n) || /\?.{0,5}$/.test(n) && /\bmuestra\b/.test(n);
}
// 20-dic: frases del mensaje, normalizadas y sin preguntas. Se separan ANTES de normalizar, porque normalizar borra los puntos
function frasesDe(texto) {
  return String(texto || '').replace(/¿[^?]*\?/g, ' . ').split(/[.!\n]+/).filter((f) => !f.includes('?')).map(normalizar).filter(Boolean);
}

// 24-dic: la IA describe la muestra como si ya estuviera en el chat ("Si no te aparece aquí, escribe MUESTRA"). Solo se usa si no se ha enviado
function iaCreeMuestraEnviada(texto) {
  const n = normalizar(texto);
  // 29-dic: "¡Va! La muestra gratis es un PDF con la portada…; revísala con calma" y el PDF nunca salió
  if (/\bmuestra\b[^?]{0,140}\b(revisala|revisela|mirala|mirela|leela|leala|echale un vistazo|echele un vistazo)\b/.test(n) && !/\bmuestra\b[^?]*\?/.test(n) && !/\b(escribe|escriba|escribeme|responde|responda|si (quieres?|gustas?|deseas?))\b[^.!]{0,40}\bmuestra\b/.test(n)) return true;
  return /\b(muestra|pdf|primeras fichas)\b/.test(n) && /\bsi no (te|le|la|lo) (aparece|aparecio|llega|llego|sale|salio|ves|ve)\b/.test(n);
}

function iaDiceQueEnvio(texto) {
  // Sin las preguntas ("¿Quieres que te envíe…?") ni el subjuntivo "que te envíe", que sin tildes se escribe igual que "te envié"
  const n = normalizar(texto).replace(/¿[^?]*\?/g, ' ').replace(/[^.!?]*\?/g, ' ').replace(/\b(que|si) te (lo |la |los |las )?(envie|mande|reenvie|adjunte|comparta|comparti)\b/g, ' ');
  return /\b(te (lo |la |los |las )?acabo de (enviar|mandar|reenviar|adjuntar|compartir)|te (lo |la |los |las )?(envie|mande|reenvie|adjunte|comparti)|ya (el sistema )?te (lo |la |los |las )?(envie|envio|mande|mando|reenvie|reenvio|adjunte|adjunto)|el sistema te (lo |la |los |las )?(envio|mando|adjunto)|te (lo |la |los |las )?(estoy enviando|reenvio|adjunto)|aqui (te )?(va|van|tienes) (el|la|los|las) (patron|molde|muestra|pdf|archivo|ficha|plano))\b/.test(n)
    // 15-dic: "Ya mismo el sistema te comparte la muestra en PDF" (promesa en presente/futuro, solo si habla de la muestra y no del pago)
    || frasesDe(texto).some((f) => /\b(ya mismo|enseguida|ahorita|ahora mismo|en un momento|de una|el sistema)\b.{0,30}\bte (lo |la |los |las )?(envio|envia|mando|manda|comparto|comparte|paso|pasa|llega|llegan|enviare|enviara|compartira|mandare|mandara)\b/.test(f)
      && /\b(muestra|paginas de muestra|pdf de muestra|vista previa)\b/.test(f) && !/\b(pag(o|as|ues|ar|ado)|comprobante|transferencia|acceso|enlace)\b/.test(f))
    // 20-dic: "Ya te dejo la muestra por este chat" (presente, sin "ya mismo"); no cuenta si es una condición ("si quieres te dejo…", "escribe MUESTRA y te la mando")
    || frasesDe(texto).some((f) => /(^|\b(ya|aqui|ahi|por aqui|listo|claro|con gusto)\b.{0,20}\b)te (la |las |lo )?(dejo|paso|envio|mando|comparto)\b.{0,30}\b(muestra|vista previa)\b/.test(f)
      && !/\b(si|cuando|apenas|quieres|quiera|prefieres|puedo|escribe|escribeme|dime|responde|pag(o|as|ues|ar|ado)|comprobante|transferencia|acceso|enlace)\b/.test(f));
}

// 22-dic: la muestra ya se envió y la IA lo menciona dentro de una respuesta útil: se quita solo esa frase, no toda la respuesta
// (a un cliente que preguntó si podía descargar la guía solo le llegó "la muestra te la envié más arriba")
function sinPromesaDeEnvio(texto) {
  return String(texto || '').split(/(?<=[.!?\n])\s+/).filter((f) => f.trim() && !iaDiceQueEnvio(f)).join(' ').trim();
}

// 15-dic, kits: la IA dice que está generando/armando la muestra ("Ya te estoy generando la planilla con los datos de X")
function iaGeneraMuestraKit(texto) {
  return frasesDe(texto).some((f) => /\b(te (la |lo )?estoy (generando|armando|preparando)|ya (mismo )?te (la |lo )?(genero|armo|preparo|estoy generando|estoy armando)|(generandote|armandote|preparandote) (la|tu|el)|ya (mismo )?(se )?(genera|arma) (la|tu))\b/.test(f)
    && /\b(planilla|muestra|lista de chequeo|convocatoria|documento|formato|acta|diagnostico)\b/.test(f) && !/\b(pag(o|as|ues|ar|ado)|comprobante|transferencia|apenas)\b/.test(f));
}
// Texto que parece solo el nombre de un negocio ("Carnes finas shadday"), no una frase
// 19-dic: quita emojis y símbolos decorativos ("Los Guayacanes 🍀" → "Los Guayacanes")
function sinEmojis(texto) {
  // 22-dic: también las comillas ("LE MIE DELIZIE" entre comillas no se reconocía como nombre del negocio)
  return String(texto || '').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}"“”«»]/gu, '').replace(/\s+/g, ' ').trim();
}

// 22-dic: preguntas y frases que salían como nombre del negocio en la planilla ("Como es el pago", "Cuanto vale", "El precio",
// "Y lo puede vender a mi cliente", "Listo gracias ya te envio la informacion"). "Que chimba burger", "Donde Dora" o "El precio de las carnes" sí son nombres.
function esFraseNoNombre(texto) {
  const n = normalizar(sinEmojis(texto)).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^((y|o|pero|entonces|ok|bueno|hola|buenas|buenos dias|buenas tardes) )+/, '');
  if (!n) return false;
  // 27-dic: "Hay esplican como llenar eso o como es" salió como nombre del negocio en la planilla
  if (/\be[xs]pli(c|q)\w*\b/.test(n) || /\bcomo (se |lo |la |los |las |hay que |toca |debo |puedo )?(llen|dilig)\w*\b/.test(n)) return true;
  return /^(cuant[oa]s?|cual(es)?|cuando|por que|porque|para que)\b/.test(n) ||
    /^(como|que) (es|son|seria|hago|haria|hacemos|puedo|podemos|pago|pagaria|funciona|precio|valor|costo|vale|cuesta|sale|trae|incluye|contiene|tengo|debo|necesito|hay|me|se)\b/.test(n) ||
    /^como (lo|la|los|las) (hago|pago|obtengo|octengo|consigo|adquiero|compro|recibo|descargo|pido|lleno|cancelo)\b/.test(n) ||
    /^donde (es|esta|estan|queda|quedan|pago|consigno|transfiero|envio|puedo)\b/.test(n) ||
    /^((el|los|la) )?(precios?|valor|costo|pago|pagos|forma de pago|formas de pago|medios? de pago)( por favor| porfa)?$/.test(n) ||
    /^(listo )?(muchas |mil )?gra(c|s|z|cc)ias\b/.test(n) || avisaDespues(texto) ||
    /\b(ya|ahora|luego|ahorita|despues) (te|le|les|lo|la) (envio|mando|paso|escribo|confirmo|aviso|digo)\b/.test(n) ||
    /^(lo|la|los|las|se|me|te|le) (puedo|puede|puedes|podria|quiero|van|va)\b/.test(n);
}

// 22-dic: "Pago a través de llave", "Lo intenté con llave" hablan de la llave Bre-B, no del Plan Llave en Mano
function llaveDePago(texto) {
  const n = normalizar(texto);
  if (!/\bllaves?\b/.test(n) || /\b(llave en mano|plan|planes)\b/.test(n)) return false;
  return /\b(con|por|sin|a|de|una|tu|su|mi|bre ?b|brek|a traves de) (la )?llaves?\b/.test(n) && !/\b(quedo con|voy con|el de) (la )?llave\b/.test(n) ||
    /\b(nequi|daviplata|bancolombia|banco|consign\w*|transf\w*|pag(o|ar|arte|arle|ue)|bre ?b|brek|tarjeta)\b/.test(n);
}

// 22-dic: pregunta por los planes ("cuál es la diferencia entre el personalizado y el llave en mano", "qué es la llave"):
// nombrar un plan ahí no es elegirlo (antes recibía las cuentas en vez de la explicación)
function preguntaPorPlanes(texto) {
  const n = normalizar(texto);
  if (!n || esPedidoPago(texto)) return false;
  if (/\bque (tanto )?(incluyen?|contienen?|traen?)\b/.test(n)) return true;
  if (/\b(quiero|me quedo con|escojo|elijo|deme|dame|hagamos|vamos con|me interesa) (el|la|ese|este|esa|esta)\b/.test(n) && !/\b(diferencias?|diferencian?|en que consiste\w*|que (es|trae|incluye))\b/.test(n)) return false;
  return /\b(diferencias?|diferencian?|explic\w*|en que consiste\w*|no entiend\w*|como asi)\b/.test(n) ||
    /^((y|o|pero|hola|buenas|buenos dias|buenas tardes) )*(que|cual|cuales|como) (es|son|seria|trae|traen|incluye|incluyen|contiene|significa|quiere decir)\b/.test(n);
}

// 21-dic: "muestre para ver", "a ver", "muéstreme", "mándela" piden ver la muestra: no son el nombre del negocio
function pideVerMuestra(texto) {
  const n = normalizar(sinEmojis(texto)).replace(/[.,;:!¡]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 7) return false;
  const verbo = '(muestr[ae]|muestren|muestr[ae](me|mel[ao]|l[ao])|muestrenme|ensen[ae](me|mel[ao])?|mand[ae](me|mel[ao]|l[ao])?|envi[ae](me|mel[ao]|l[ao])?|pas[ae](me|mel[ao]|l[ao])|dejeme|dejame)';
  const relleno = '(a ver|para ver(l[ao])?|haber|ver(l[ao])?|la|el|una|un|muestra|ejemplo|planilla|pdf|primero|pues|entonces|por favor|porfa|gracias|gratis|como (es|queda|sale)|ya|aqui|por aqui)';
  return new RegExp(`^((bueno|ok|si|listo|dale|claro) )?(a ver|haber|(la |una )?muestra|quiero ver(l[ao])?|para ver(l[ao])?|${verbo})( ${relleno})*$`).test(n);
}

function pareceNombreNegocio(texto) {
  const t = sinEmojis(texto);
  const nk = normalizar(t);
  if (pideVerMuestra(t) || esFraseNoNombre(t)) return false;
  if (t.length < 3 || t.length > 80 || /[?¿]/.test(t) || /\d{5,}/.test(t) || t.split(/\s+/).length > 8) return false;
  if (!/^[A-Za-z0-9ÁÉÍÓÚÑÜáéíóúñü&.,'´#\- ]+$/.test(t) || !/[A-Za-zÁÉÍÓÚÑÜáéíóúñü]{3,}/.test(t)) return false;
  if (/\b(me parece|opcion|de acuerdo|esta bien)\b|^(la|el) (primera?|segunda?|uno|dos|1|2)\b/.test(nk)) return false;
  if (/\b(una pregunta|pregunta|yo tengo|tengo (un|una)|quisiera|me (puede|puedes|podria|podrias)|cuanto (vale|cuesta|sale))\b/.test(nk)) return false; // 18-dic: "Una pregunta paro yo tengo academia de belleza"
  return !/^((aun|todavia) no\b|no\b|si\b|ok|okay|listo|dale|claro|bueno|gracias|hola|buenas|buenos|buen dia|perfecto|genial|de una|quiero|me interesa|me gustaria|yo\b|tengo\b|soy\b|es (un|una|el|la)\b|el plan|plan de|precio|info|prueba|espere?\b|un momento)/.test(nk);
}

// 21-dic: el nombre viene con más datos ("Centro El Ejemplo   Pitalito Huila 15 de servicio") o presentado ("Mi negocio se llama El Ejemplo").
// Devuelve solo el nombre, o null si el mensaje no es claramente eso (frases, preguntas, respuestas automáticas y mensajes con NIT siguen su camino).
const TIPO_NEGOCIO = /^(restaurante?s?|panaderia|pasteleria|reposteria|cafeteria|cafe|comidas?|carnes|carniceria|pescaderia|polleria|asadero|fruteria|heladeria|pizzeria|centro|casa|tienda|minimercado|supermercado|mercado|autoservicio|distribuidora|fundacion|hogar|jardin|colegio|hotel|hostal|hospedaje|bar|gastrobar|estadero|parador|piqueteadero|lechoneria|empanadas|arepas|delicias|productos|procesadora|quesera|lacteos|charcuteria|salsamentaria|taller|ferreteria|almacen|bodega|peluqueria|barberia|spa|veterinaria|drogueria|laboratorio|consultorio|gimnasio|discoteca|billares|estacion|empresa|inversiones|grupo|comercializadora)$/;
function nombreNegocioLargo(texto) {
  const crudo = String(texto || '').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}]/gu, '').trim();
  if (!crudo || crudo.length > 160 || /[?¿]/.test(crudo) || /\d{5,}/.test(crudo) || esRespuestaAutomatica(crudo)) return null;
  const limpiar = t => t.replace(/\s+/g, ' ').replace(/^[\s:.,\-"'*]+|[\s:.,\-"'*]+$/g, '').trim();
  // Primer pedazo con al menos 2 palabras ("RESTAURANTE  C & E" no se queda en "RESTAURANTE")
  const corte = t => {
    const partes = t.split(/\s{2,}|\n|[,;.](?=\s|$)|\s-\s/).map(limpiar).filter(Boolean);
    let n = partes.shift() || '';
    while (partes.length && n.split(' ').length < 2) n = `${n} ${partes.shift()}`;
    return n;
  };
  const valido = t => (t && pareceNombreNegocio(t) && !/^(lo|ese|esa|eso|este|esta|esto|asi|un|una|igual|de|del|que|mi|tu|su)\b/.test(normalizar(t)) && !/\b(tengo|quiero|necesito|hablar|gracias|usted|somos|soy|podemos|puedo|todavia|aun)\b/.test(normalizar(t))) ? t : null;
  // "Mi negocio se llama X", "El nombre del restaurante es X"
  const pres = crudo.match(/\b(?:(?:mi|el|la|nuestro|nuestra)\s+[\p{L}]+\s+se\s+llama|se\s+llama|(?:el\s+)?nombre\s+(?:de\s*l?\s*(?:mi\s+)?[\p{L}]+\s+)?es)\s*:?\s+([\s\S]+)$/iu);
  if (pres) return valido(corte(pres[1]));
  if (/\bme llamo\b/i.test(crudo)) return null;
  // 22-dic: el nombre viene entre comillas dentro de una frase ('Es un pequeño emprendimiento… "LE MIE DELIZIE"')
  const entre = crudo.match(/["“«]([^"“”«»]{3,60})["”»]/);
  if (entre && !/\b(plan|llave|personalizado|muestra|planilla|gratis|prueba|si|no)\b/.test(normalizar(entre[1]))) return valido(limpiar(entre[1]));
  // Más de 8 palabras (o con años de servicio) y empieza por el tipo de negocio: se deja el nombre y se quita la ciudad, los años de servicio, etc.
  const palabras = limpiar(crudo).split(' ');
  const conAnios = /\b\d+\s*(años?|de\s+servicio)\b/i.test(crudo);
  if ((palabras.length <= 8 && !conAnios) || palabras.length > 16 || !TIPO_NEGOCIO.test(normalizar(palabras[0]))) return null;
  if (/\b(es|tengo|que|quiero|necesito|me|le|les|usted|cuanto|como|gracias|porque|pero)\b/.test(normalizar(crudo))) return null;
  const sinAnios = crudo.replace(/[\s,.\-]+(con\s+)?\d+\s*(años?|de\s+servicio)\b[\s\S]*$/i, '');
  const parte = corte(sinAnios);
  if (parte.split(' ').length >= 2) { const n = valido(parte); if (n) return n; }
  return valido(limpiar(sinAnios).split(' ').slice(0, 8).join(' '));
}

// 27-dic: plan que ya quedó hablado en el chat ("lo que quedamos en 79", "¿te gustaría llevar el Plan Llave en Mano?") cuando el cliente
// después solo dice "ya le voy a consignar". Un cliente de Sanidad pidió el de 79.900 y recibió las cuentas del otro por 34.900.
// Se lee de lo más nuevo a lo más viejo (15 días). Devuelve { plan, valor } (valor: el último precio dicho para ese plan) o null.
function planAcordado(mensajes, producto) {
  const pl = producto === 'moldes' ? null : planesDe(producto);
  if (!pl || !pl.hayPlanes()) return null;
  const P = Object.fromEntries(pl.disponibles().map((id) => [id, pl.info(id)]));
  if (!P.llave || !P.personalizado) return null;
  const mil = (v) => Math.floor(v / 1000);
  const nombra = (n, id) => {
    const nombre = id === 'llave' ? /\b(llave en mano|plan (completo|total|blindaje)|administracion total)\b/ : /\b(plan |el )(personalizad[oa]|basico|sencillo)\b/;
    const v = [P[id].precio, P[id].descuento].map(mil).join('|');
    return nombre.test(n) || new RegExp(`\\b(el|los|son|en|por|de) (${v})(?! ?(anos?|metros|personas|empleados|dias))( ?(900|mil))?\\b`).test(n) || new RegExp(`\\b(${v}) ?(900|mil)\\b`).test(n);
  };
  const lista = (mensajes || []).slice(-60).reverse();
  for (const m of lista) {
    if (m.timestamp && Date.now() - m.timestamp > 15 * 864e5) return null;
    const crudo = String(m.text || ''), n = normalizar(crudo.replace(/(\d)\.(\d{3})/g, '$1$2').replace(/\b(\d{2})(900|000)\b/g, '$1 $2').replace(/[$*]/g, ''));
    if (!n) continue;
    const ll = nombra(n, 'llave'), pe = nombra(n, 'personalizado');
    if (m.from === 'cliente') {
      if (/^((el|plan|opcion) )?(1|2)$/.test(n) || esRechazo(crudo) || /\b(muy car[oa]|costos[oa]|el otro|mas (barat|economic)[oa])\b/.test(n)) return null;
      if (llaveDePago(crudo) && !/\bllave en mano\b/.test(n)) continue;
      if (ll === pe) continue;
      return con(ll ? 'llave' : 'personalizado');
    }
    // Ya recibió unas cuentas: manda el plan que quedó guardado
    if (/estas son las cuentas/.test(n)) return null;
    // Seguimientos y listas de planes no acuerdan nada; solo vale lo que se le habló de un único plan
    if (/^\s*\[/.test(crudo) || ll === pe || !/llave en mano|personalizad/.test(n)) continue;
    return con(ll ? 'llave' : 'personalizado');
  }
  return null;
  function con(plan) {
    // Precio dicho más reciente para ese plan, también en mensajes algo más viejos
    for (const m of lista) {
      if (m.from === 'cliente' || (m.timestamp && Date.now() - m.timestamp > 15 * 864e5)) continue;
      const t = String(m.text || '').replace(/\./g, '');
      const dichos = [P[plan].descuento, P[plan].precio].filter((v) => new RegExp(`\\b${v}\\b`).test(t));
      if (dichos.length) return { plan, valor: dichos[0] };
    }
    return { plan, valor: P[plan].precio };
  }
}

// Promete pagar después: "pago mañana al mediodía", "cuando baje al pueblo", "estoy sin señal"
// Respuesta automática de WhatsApp Business ("Gracias por tu mensaje. En este momento no podemos responder…")
function esRespuestaAutomatica(texto) {
  const n = normalizar(texto);
  return /\b(en este momento|por el momento|ahora) no (podemos|puedo|estamos|estoy) (responder|atender|disponibles?)\b/.test(n) ||
    /\bgracias por (tu|su) mensaje\b.*\b(lo antes posible|pronto|en breve|mas tarde)\b/.test(n) ||
    /\b(mensaje|respuesta) automatic[oa]\b/.test(n) || /\bfuera (del|de) horario\b/.test(n);
}

// 29-dic: "en cuanto lo tenga lo envío, estoy ocupada", "cuando lo haga te lo mando": habla del comprobante
function enviaLuego(texto) {
  const n = normalizar(texto);
  return !n.includes('?') && /\b(en cuanto|apenas|cuando) (ya )?(lo |la )?(tenga|haga|pueda)( \w+){0,2} (lo |la |se lo |te lo |se la |te la |le |te )(envio|mando|paso|deposito|pago|transfiero|consigno)\b/.test(n);
}
// 29-dic (México): dijo qué día paga ("me pagan hasta el 1ro de enero, ¿puedes esperarme?", "mañana te deposito", "regreso en enero para hacer la compra").
// Se le guarda el precio y no se le vuelve a cobrar antes. "Más tarde" o "al rato" no cuentan: no dicen un día.
function diaDePago(texto) {
  const n = normalizar(texto);
  if (!n || n.length > 260 || esAvisoPago(texto) || esRechazo(texto)) return false;
  const espera = /\b(esperar\w*|espera|esperas|esperan|aguantar\w*)\b/.test(n);
  if (/[?¿]/.test(String(texto)) && !espera) return false;
  const mes = '(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)';
  const num = '(1ro|1ero|1o|primero|([1-9]|[12]\\d|3[01])(?! ?(pesos|mxn|mil|%|min\\w*|horas?|digitos?|veces|dias?|:)))';
  const dia = new RegExp(`\\b(manana|${mes}|quincena|fin de mes|(la|para la) (otra|proxima) semana|la semana que (viene|entra)|(el|hasta el|este|para el) (dia )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)|(el|hasta el|para el) (dia )?${num}|dia ${num})\\b`).test(n) && !/\b(de|en|por) la manana\b/.test(n.replace(/\bmanana (en|por) la manana\b/, 'manana'));
  const paga = /\b(yape(o|ar|are|arte|arle)|me (pagan|depositan|cae|caen|llega|liquidan)|cobro|cobrare|pag(o|ar|are|aria|arte|artela|amos)|compr(o|ar|are|arla|arlo|aria|a)|deposit(o|ar|are|arte|aria)|transfier\w*|transferir\w*|(la|lo) (hago|tomo|adquiero)|tengo (el )?dinero|tendre (el )?dinero|recarg(o|ar|are|ue)|(te|le) (aviso|confirmo|escribo|contacto))\b/.test(n);
  return dia && (paga || espera);
}
// 30-dic: avisa que paga más tarde el mismo día o cuando se desocupe ("en el transcurso del día hago el movimiento", "saliendo de la oficina",
// "en un rato deposito", "en la tarde te yapeo", "ahorita llego a la casa y hago la transacción")
const LUEGO_HOY = /\b(mas tarde|en un rat(o|ito)|al rat(o|ito)|ratico|esta (tarde|noche)|en la (tarde|noche)|(por|a) la (tarde|noche)|en el transcurso (del dia|de la (tarde|manana|semana))|durante el dia|en el dia|en unas horas|(en|dentro de) (un par de|unas|\d+|una|dos|tres) horas?|(saliendo|al salir|cuando salga|apenas salga|salgo) (de|del) (la |el |mi )?\w+|(llego|llegue|llegando|al llegar) (a )?(la |mi )?(casa|oficina|trabajo|pueblo|ciudad))\b/;
const PAGO_LUEGO = /\b(pag(o|ar|are|arte|arle|arlo|arla)|consign(o|ar|are|arle)|transfier\w*|transferir\w*|transferire|deposit(o|ar|are|arte|arle)|yape(o|ar|are|arte|arle|arlo)|(hago|hacer|hare|realizo|realizar|realizare) (el|la|mi|un|una) (pago|deposito|transferencia|transaccion|movimiento|movimento|giro|compra|yape)|(lo|la) (hago|hare|realizo|compro|comprare))\b/;
function pagaMasTarde(texto) {
  const n = normalizar(texto);
  if (!n || n.length > 200 || /[?¿]/.test(String(texto)) || esAvisoPago(texto) || esRechazo(texto) || /\bno (puedo|voy|quiero|lo hago|pago)\b/.test(n)) return false;
  return LUEGO_HOY.test(n) && PAGO_LUEGO.test(n);
}
// 30-dic: pide que lo esperen ("aguanta un par de horas", "calma, no he tenido chanza de ir", "dame un tiempito", "la reviso con calma", "ustedes acosan
// mucho"): se le respeta el precio, no recibe seguimientos y solo le llega un recordatorio suave. Antes le seguía llegando "¿te quedó alguna duda?"
function pideEspera(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9ñ? ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 220 || /[?¿]/.test(String(texto)) || esAvisoPago(texto) || esRechazo(texto)) return false;
  if (/\bno (me )?(abre|abren|carga|cargan|descarga|deja|sirve|funciona)\b|\b(busco|buscando) (el|la|mi)\b|\b(en|sala de|la) espera de\b/.test(n)) return false;
  return /(^|\b(ok|si|pero|por favor|porfa|calma|hola|listo|bueno|amig[oa]|yo) )aguant(a|e|ame|eme|enme|en)\b/.test(n) ||
    /(^|[^a-z]|\b(me|que|no|si|pero|por favor|dias|tardes|noches|trabajo|ummm|ahorita) )(espera|espere|esperame|espereme|esperese|esperenme|esperen)\b/.test(n) && !/\bse espera\b/.test(n) ||
    /^(ya )?calma\b|\bya estas calma\b|\b(ten|tenga|tengan|tenme|tengame|tenganme|me tienen?|cuestion de) (un poco de |mas |mucha )?(calma|paciencia)\b/.test(n) ||
    /\b(reviso|revisare|revisarl[oa]s?|revisar|veo|ver|leo|leer|leerl[oa]|miro|mirar|mirarl[oa]|estudio|estudiar|observarl[oa]|analizarl[oa]|hago|hare|are|hacerl[oa])( \w+){0,3} con (mas |mucha )?calma\b|\bcon (mas |mucha )?calma (l[oa]s? )?(reviso|veo|leo|miro|hago)\b/.test(n) ||
    /\b(dame|deme|denme|dejame|regalame|regaleme|permitame|permiteme|necesito) (un |unos |una |unas )?(par de )?(momento|momentico|momentito|rat(o|ico|ito)|minuto|minutos|minutico|tiempo|tiempito|tiempico|dias|diitas|diicas|horas|horitas|semanas?|chance|chanza|espacio|espera|esperita|compas de espera)\b/.test(n) ||
    /^(un|1) (momento|momentico|momentito|ratico|ratito|minuto|segundo)( por favor| porfa)?$/.test(n) ||
    /\bno (he|e|eh) (tenido|tendido) (el |mucho |un )?(tiempo|chance|chanza|oportunidad|espacio)\b|\bno (he|e|eh) podido (ir|salir|pasar|revisar\w*|leer\w*|estudiar\w*|sacar (el )?tiempo)\b/.test(n) ||
    /\b(estoy|he estado|e estado|ando) (un poco |un poquito |muy |bien |bastante |super )?ocupad(o|a|ito|ita)\b|\bacosan?\b/.test(n) ||
    /\b(mas tarde|luego|despues|en la (tarde|noche)|esta (tarde|noche)|manana|mas tardecito) (yo )?(l[oa]s? )?(reviso|veo|miro|leo|chequeo)\b/.test(n) ||
    avisaDespues(texto);
}
// Un solo recordatorio suave: a las 3 h si pidió un rato, o mañana a las 10 a. m. Si pidió días, ninguno.
function momentoEspera(texto, ahora = Date.now()) {
  const n = normalizar(texto), H = 3600e3;
  if (/\b(dias|diitas|diicas|semanas?|mes|enero|febrero|marzo|abril|mayo|junio|lunes|acosan?|mas adelante|en contacto|contrato|cuando (lo |la |me )?(necesite|vaya|valla|vea|revise|alivie|aliviane))\b/.test(n)) return null;
  const pedido = momentoRecordatorio(texto, ahora) || (/\b(aguant\w+|rat(o|ico|ito)|moment\w+|minut\w+|horas|horitas)\b/.test(n) ? ahora + 3 * H : null);
  if (pedido && !enHorarioSilencio(pedido)) return pedido;
  const d = new Date(ahora - 5 * H); d.setUTCDate(d.getUTCDate() + (d.getUTCHours() < 5 ? 0 : 1)); d.setUTCHours(10, 0, 0, 0);
  const t = d.getTime() + 5 * H;
  return t - ahora > 22 * H ? ahora + 22 * H : t;
}
const textoEspera = (precio, conDatos) => `¡Claro que sí! 🙌 Sin afán, tómate tu tiempo. Te respeto el precio de *${precio}*.\n\n` +
  (conDatos ? 'Los datos de pago te quedan más arriba. Cuando pagues, mándame aquí la foto o captura y te llega de una 😊' : 'Cuando puedas, me escribes por aquí y seguimos 😊');
const textoRecordatorioEspera = (nombre, precio, conDatos) => `¡Hola! 🙌 ¿Ya tuviste un ratico? Te sigo guardando ${nombre} en *${precio}*.\n\n` +
  (conDatos ? 'Los datos de pago están más arriba. Si no es buen momento, tranquilo, me escribes cuando puedas 😊' : 'Si la quieres o tienes alguna duda, me escribes por aquí cuando puedas 😊');
function esPagoPospuesto(texto) {
  const n = normalizar(texto);
  if (!n || n.includes('?') || n.includes('¿') || /\bsera que\b/.test(n) || esAvisoPago(texto)) return false;
  // 20-dic: "Mañana", "Hoy no", "Más adelante" o "La otra semana" a secas también cuentan
  if (/^(ok\w* |bueno |listo )?(manana|pasado manana|hoy no|ahora no|ahorita no|mas adelante|mas tarde|la (otra|proxima) semana)( (le|te) (escribo|aviso|confirmo|consigno|pago))?( gracias)?$/.test(n)) return true;
  const cuando = /\b(manana|pasado manana|mas tarde|mas adelante|en un rato|al rato|ratico|esta tarde|esta noche|en la tarde|en la noche|el (lunes|martes|miercoles|jueves|viernes|sabado|domingo)|(este|el) fin de semana|la (otra|proxima) semana|quincena|fin de mes)\b/.test(n);
  // 20-dic: "te escribo mañana", "le confirmo el lunes", "deseo tomarlo la próxima semana"
  const pago = /\b(pag\w*|consign\w*|transfier\w*|transfer\w*|deposit\w*|compr\w*|nequi|daviplata|plata|dinero|saldo|(le|te) (mando|envio|hago|escribo|aviso|confirmo)|escribo|aviso|confirmo|tomarl[oa]|adquirirl[oa]|lo hago)\b/.test(n);
  const fuerte = /\b(cuando (me paguen|me pague|baje|bajo|llegue|salga|vaya|pueda|tenga)|(sin|no tengo|no hay|poca|mala) (senal|cobertura|datos|internet)|zona rural|en el campo|en la finca|en la vereda|no tengo (plata|dinero|saldo)|no me han pagado|ahorita no (tengo|puedo)|ahora no puedo|mientras me pagan|no tengo (el |los )?recursos?|(estoy|vivo) (en la montana|en el monte|lejos|retirad[oa]|en zona rural)|no he podido salir)\b/.test(n);
  // 23-dic: "Estoy esperando la quincena", "que caiga la platica", "estoy esperando el pago" (4 casos reales)
  const esperaPlata = /\b(esperando|en espera de)( a)?( que)?( me| nos)?( caiga| entre| llegue| paguen| pague| consignen)?( el| la| mi| un| una)? (pago|platica|plata|quincena|sueldo|prima|dinero|nomina)\b|\besperando( a)? que (me|nos) (paguen|pague|consignen)\b|\bque (me )?(caiga|entre) (el|la|mi) (pago|platica|plata|quincena|sueldo|prima|dinero)\b/.test(n);
  const luegoEnvia = enviaLuego(texto);
  if (pagaMasTarde(texto)) return true;
  return (cuando && pago) || fuerte || esperaPlata || luegoEnvia || SIN_COMO_PAGAR.test(n) || PLATA_NO_LLEGO.test(n);
}

// 23-dic: pregunta concreta dentro del primer mensaje ("¡Hola! Quiero más información, ¿tiene esquemático incluido?").
// Devuelve la pregunta, o '' si es el saludo del anuncio o algo que la presentación ya contesta (precio, qué trae, cómo se compra).
function preguntaPrimerMensaje(texto) {
  const crudo = String(texto || '').trim();
  if (crudo.length > 400) return '';
  const resto = crudo.replace(/^[¡!\s]*(hola|buen[oa]s? (d[ií]as|tardes|noches))[\s!¡,.]*/i, '')
    .replace(/(quiero|me gustar[ií]a (conseguir|tener|recibir)|deseo) m[aá]s informaci[oó]n( sobre (esto|la gu[ií]a))?/i, '').replace(/^[\s!¡,.;:]+/, '').trim();
  const n = normalizar(resto);
  if (n.replace(/[^a-z0-9ñ ]/g, '').split(/\s+/).filter(Boolean).length < 2) return '';
  if (/\b(can i|get more info|kann ich|informationen)\b/.test(n)) return '';
  const pregunta = /[?¿]/.test(resto) || /^(y |que |me interesa )?(tiene|trae|incluye|sirve|donde|cual|cuales|como|cuando|puedo|se puede|ustedes|hacen|dan|viene)\b/.test(n);
  if (!pregunta) return '';
  const yaContestada = /\b(precio|cuanto|valor|cost\w*|vale)\b|\bque (incluye|trae|contiene|viene)( exactamente| la guia| el manual)?[^a-z]*$|^(y )?como (es|seria|puedo (comprar|obtener|adquirir)\w*|l[oa] (compro|adquiero|obtengo|consigo))\b|\b(como|donde) (l[oa] )?(puedo )?(compr|adquir|adquier|obten|octen|consig|conseg)\w*/.test(n);
  return yaContestada ? '' : resto;
}

// Hora (ms) del recordatorio que se acordó, o null si no se puede saber o cae fuera de las 24 h de WhatsApp
function momentoRecordatorio(texto, ahora = Date.now()) {
  const n = normalizar(texto);
  const H = 3600e3;
  const enCol = (dias, hora) => { const d = new Date(ahora - 5 * H); d.setUTCDate(d.getUTCDate() + dias); d.setUTCHours(hora, 0, 0, 0); return d.getTime() + 5 * H; };
  let t = null;
  const hm = n.match(/\ba las (\d{1,2})\b/);
  let hora = hm ? Number(hm[1]) : null;
  if (hora !== null && hora >= 1 && hora <= 7) hora += 12; // "a las 3" = 3 p. m.
  if (/\bpasado manana\b/.test(n)) t = null;
  else if (/\bmanana\b/.test(n) && (!/\bhoy\b/.test(n) || /\bhoy (ya )?no\b/.test(n))) {
    if (hora === null) hora = /\b(mediodia|medio dia)\b/.test(n) ? 12 : /\b(tarde)\b/.test(n) ? 15 : /\bnoche\b/.test(n) ? 19 : /\b(temprano|en la manana|por la manana)\b/.test(n) ? 9 : 10;
    t = enCol(horaColombia(ahora) < 5 ? 0 : 1, hora); // a la madrugada, "mañana" es el mismo día
  } else if (/\b(transcurso (del dia|de la tarde)|durante el dia|en el dia|saliendo|al salir|salga|salgo)\b/.test(n)) { t = enCol(0, 18); if (t < ahora + 1.5 * H) t = ahora + 2 * H; } // 30-dic: al final de la jornada
  else if (/\b(mas tarde|en un rat(o|ito)|al rat(o|ito)|ratico|en unas horas|horas?|llego a|llegue a|llegando)\b/.test(n) && !/\bsemana\b/.test(n)) t = ahora + 3 * H;
  else if (/\b(esta tarde|(en|por|a) la tarde|hoy)\b/.test(n)) { t = enCol(0, hora === null ? 15 : hora); if (t <= ahora) t = ahora + 2 * H; }
  else if (/\b(esta noche|(en|por|a) la noche)\b/.test(n)) t = enCol(0, hora === null ? 19 : hora);
  if (t === null || t < ahora + 30 * 60e3 || t - ahora > 23 * H || enHorarioSilencio(t)) return null;
  return t;
}

function textoPagoPospuesto(precio, recordarAt, cuentasTexto, ahora = Date.now(), sinNequiTx = false) {
  const dia = (ms) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
  const cuando = recordarAt ? (dia(recordarAt) === dia(ahora) ? 'más tarde' : 'mañana') : null;
  return `¡Con gusto! 🙌 Te guardo el precio de *${cop(precio)}*${cuando ? ` para ${cuando}` : ' para cuando puedas'}.\n\n` +
    (cuentasTexto ? `Te dejo las cuentas para que las tengas a mano:\n\n${cuentasTexto}\n\n` : '') +
    (sinNequiTx ? `Si no tienes Nequi, puedes pagar en efectivo en un *corresponsal Bancolombia* (recarga a Nequi al mismo número), o con *tarjeta o PSE*: me dices y te paso el link.\n\n` : '') +
    `Cuando hagas ${sinNequiTx ? 'el pago' : 'la transferencia'}, mándame la captura del comprobante por aquí y te llega tu enlace al instante.` +
    (recordarAt ? ` Te escribo ${cuando} para recordarte 😊` : ' 😊');
}

function textoRecordatorioPago(precio, cuentasTexto) {
  return `¡Hola! 🙌 Como quedamos, te recuerdo que tu precio de *${cop(precio)}* sigue guardado.\n\n${cuentasTexto}\n\n` +
    `Cuando hagas la transferencia, mándame la captura del comprobante por aquí y te llega tu enlace al instante.`;
}

// 26-dic: la IA le dijo con honestidad que este producto no es para él ("este plan es para negocios de alimentos, no te sirve"). El bot lo
// recuerda (lead.noLeSirve): antes, a un "Gracias" o "Ok" le volvía a ofrecer los planes o le mandaba las cuentas (5 de 10 casos).
function iaDiceNoSirve(texto) {
  const n = normalizar(texto);
  if (/\bsi (te|le|les) (sirve|serviria|funciona|aplica)\b|\b(sin ver|hasta (que|ver)|antes de ver|todavia)\b|\bsi (ves|sientes|crees|consideras|al final|despues)\b/.test(n)) return false;
  // "No te serviría para el motor, pero te ayudaría con frenos": le sirve en parte, puede seguir interesado; "no pague si no le sirve" tampoco es un rechazo
  if (/\bsi (la guia |el plan |el kit )?no (te|le) sirve\b/.test(n) || /\b(te|le) (sirve|serviria|ayudaria|ayuda)\b/.test(n.replace(/\bno (te|le) (sirve|serviria|ayudaria|ayuda)\b/g, ' '))) return false;
  return /\b(plan|paquete|kit|guia|manual|pack|material)\b/.test(n) &&
    /\bno (te|le|les) (sirve|serviria|va a (servir|funcionar))\b|\bno (te|le) recomiendo (comprar|pagar)(lo|la)?\b|\bno aplica para\b/.test(n);
}
// Después aclaró su caso y la IA le confirma que sí le sirve
function iaDiceSiSirve(texto) { return /\b(si|perfecto|claro)\b.{0,25}\b(te|le) (sirve|funciona|aplica)\b/.test(normalizar(texto)) && !/\bno (te|le) (sirve|funciona|aplica)\b/.test(normalizar(texto)); }
// 26-dic, Sanidad: negocios que no manejan alimentos y para los que no hay kit ("soy un consultorio médico"): lo aclara la IA, no se arma la planilla
function negocioSinAlimentos(texto) {
  const n = normalizar(texto).replace(/[^a-z0-9 ]+/g, ' ');
  if (/\b(restaurante|panaderia|cafeteria|cocina|comidas?|alimentos?|carniceria|pizzeria|asadero|heladeria|casino|almuerzos?|refrigerios?|tienda|cerca|frente|al lado|no (es|soy|tengo))\b/.test(n)) return false;
  return /\b(consultorios? medicos?|ips|centro medico|puesto de salud|veterinari[ao]|laboratorio (dental|clinico)|lavadero de (carros|autos|motos|vehiculos)|autolavado|empresa de fumigacion(es)?)\b/.test(n);
}

// "No abre", "no me abre el enlace", "no puedo abrir"
function esNoAbre(texto) {
  const n = sinPegar(normalizar(texto));
  return /\b(no (me )?(abre|abren|carga|cargan|funciona|funcionan|sale|salen|descarga|descargan|deja|abrio|cargo)|no (puedo|pude|logro) ((abrir|ver|descargar|bajar)(l[oa]s?)?|entrar)|no (se )?(abre|abren|descarga|descargan))\b/.test(n);
}

// Problemas del comprador con la descarga
function esSoporteDescarga(texto) {
  const n = normalizar(texto);
  return /\b(link|enlace|no (me )?(abre|abren|sale|salen|llega|llegaron|funciona|carga|descarga)|descarg\w*|archivo\w*|zip|abrir|abro|correo|drive|no puedo|error)\b/.test(n);
}

module.exports = {
  soloConfirmaInteres, pagoPospuestoActivo, sinNequi,
  ofrecioMuestraGratis, aceptaMuestra,
  iaDiceNoSirve, iaDiceSiSirve, negocioSinAlimentos, esOkDeCierre, esFallaMedioPago, iaCreeMuestraEnviada,
  precioNormal, precioDescuento, precioDe, preciosPlanes, textoPlanes, cop, planesDe, conPlanes, enlaceVistaPrevia, enHorarioSilencio, horaColombia,
  infoPack, conocimiento, imagenes, documentosMuestra, descripcionMuestra, host,
  pideIndice, preguntaTema, grupoPrueba, atiendeClaude, soloMensaje, preguntaPrimerMensaje, esPedidoTarjeta, textoPitch, botonesPitch, textoRescate, linkPago, enlaceCalculadora, textoPago, textoDespuesMuestra, textoConfianza, textoSeguimiento, cuentas,
  normalizar, esAfirmacion, esDespedida, esPedidoPago, preguntaNoEsPago, ofreceDatosPago, quitarOfertaDatos, aceptaDatosPago, noEsMomentoDeCuentas, pideEjemploLleno, esPedidoMuestra, esDesconfianza, textoConfianzaPago, lineaCompras, esRechazo, esPedidoDescuento, esAvisoPago, esSoporteDescarga,
  pideEspera, momentoEspera, textoEspera, textoRecordatorioEspera, esperaVerMuestra, enviaLuego, pagaMasTarde, esYaSi, diaDePago, pideEnvioFisico, pideDatosYSilencio, qrPagoUrl, iaPideFraseNoLlego, pagaEnEfectivo, textoPagoEfectivo, pideMuestraYCuentas, planAcordado, pideRecibirPrimero, esNoLlego, esNoVeMuestra, pideVerMuestra, nombreNegocioLargo, esFraseNoNombre, preguntaPorPlanes, llaveDePago, sinPromesaDeEnvio, esPideImagenes, esContraEntrega, prometePersona, esperaPersona, prometeNoEscribir, pideNoContacto, esTextoSinTema, esNoAbre, iaOfreceMuestra, iaDiceQueEnvio, preguntaDeContenido, iaGeneraMuestraKit, pareceNombreNegocio, sinEmojis, esRespuestaAutomatica, esPagoPospuesto, esAcuse, esCierreCortes, avisaDespues, pideAudio, preguntaFormato, momentoRecordatorio, textoPagoPospuesto, textoRecordatorioPago,
};
