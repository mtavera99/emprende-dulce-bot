/**
 * 📦 Catálogo Maestro de Productos y Mapeo de Anuncios Meta Ads
 * =============================================================
 * Permite al bot identificar con 100% de precisión matemática el producto
 * correspondiente para cada conversación entrante:
 * 
 * 1. PRIORIDAD 1: Meta Ad Referral (message.referral.source_id)
 *    Cuando un usuario hace clic en un anuncio de Facebook o Instagram,
 *    Meta envía el ID exacto del anuncio (source_id), titular y cuerpo.
 *    Esto garantiza que si el usuario borra el texto predefinido o escribe
 *    "Hola" o "Precio", el bot SABE con exactitud qué producto vio.
 * 
 * 2. PRIORIDAD 2: Palabras clave en el texto del mensaje entrante.
 * 
 * 3. PRIORIDAD 3: Historial previo del lead (si ya tenía producto asignado).
 * 
 * 4. FALLBACK: el producto por defecto de la configuración del panel.
 */

const guias = require('./guias/catalogo');

const PRODUCTOS = {
  // 🧵 MEGA PACK +2.000 MOLDES Y PATRONES DE COSTURA EN PDF ($10.000 COP)
  moldes: {
    id: 'moldes',
    nombre: 'Mega Pack +2.000 Moldes y Patrones de Costura en PDF',
    emoji: '🧵',
    etiqueta: 'Moldes',
    color: '#8b5cf6',   // color del producto en el panel (chats, pagos y ventas)
    precio: 10000,
    // IDs de Meta Ads vinculados a Moldes (Anuncios, Conjuntos y Campañas)
    metaIds: [
      '120250542536910743', // Campaña: [COL] - Venta WA - Mega Pack Moldes Costura 2000 - CBO
      '120250542591840743', // Conjunto 1: [C1-INT] - Confección, Singer y Patronaje
      '120250544614580743', // Conjunto 2: [C2-INT] - Diseño de Modas y Ropa
      '120250544654680743', // Conjunto 3: [C3-BROAD] - Todo Colombia (Segmentación por Creativo)
      '120250607013610743', // Conjunto 4: [C4-INT] - Mujeres 25-55 - Costura y Modistería - Colombia
      '120250607013620743', // Conjunto 5: [C5-INT] - Mujeres 25-55 - Manualidades y DIY - Colombia
      '120250542591850743', // Anuncio 1: [A1-VIDEO] - Master Moldes 2000 Subtitulado 35s
      '120250544614590743', // Anuncio 2: [A2-IMAGEN] - Banner Azul Moldes 10.000
      '120250544654690743', // Anuncio 3: [A3-IMAGEN] - Poster Taller Modistería 10.000
      '120250669096430743', // Anuncio Master $20.000 directo (1)
      '120250669096410743', // Anuncio Master $20.000 directo (2)
      // Internacional en dólares (Whop) — src/internacional.js
      '120250769614990743', // Campaña: [MX] Moldes USD - WA
      '120250769615070743', // Conjunto: [MX] Mujeres - Costura - México
      '120250769615460743', // Anuncio: [MX] Estático +2.400 patrones US$9.99
      '120250769615750743', // Campaña: [EC] Moldes USD - WA
      '120250769615950743', // Conjunto: [EC] Mujeres - Costura - Ecuador
      '120250769616460743', // Anuncio: [EC] Estático +2.400 moldes US$9.99
      '120250769713890743', // Anuncio: [MX] Video 31s patrones US$9.99
      '120250769714210743', // Anuncio: [MX] Estático muestra gratis
      '120250769714510743', // Anuncio: [EC] Video 31s moldes US$9.99
      '120250769714610743'  // Anuncio: [EC] Estático muestra gratis
    ],
    // Detección por palabras clave en titular del anuncio o mensaje del cliente
    keywords: /(molde|patr[oó]n|costur|confecci|ropa|vestid|blusa|pantal|panties|lencer|coser|modist|talla|imprimir.*casa|hoja carta)/i
  },

  // 🪚 MEGA PACK DE CARPINTERÍA Y MUEBLES EN MELAMINA 2026 ($15.000 COP; seguimiento con descuento a $12.000)
  muebles: {
    id: 'muebles',
    nombre: 'Mega Pack de Carpintería y Muebles en Melamina 2026',
    emoji: '🪚',
    etiqueta: 'Muebles',
    color: '#b45309',
    // Precio propio: no usa el precio general del panel (que es el de moldes y postres)
    precioPropio: true,
    precio: Number(process.env.PRECIO_MUEBLES) || 15000,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_MUEBLES) || 12000,
    // Agregar aquí los IDs de la campaña, los conjuntos y los anuncios de muebles cuando se creen en Meta.
    // Mientras tanto, el producto se detecta por el titular del anuncio o por las palabras clave.
    metaIds: [],
    keywords: /(mueble|melamina|carpinter|ebanist|cl[oó]set|vestier|vestidor|alacena|cocinas? integral|escritorio|despiece|tablero|aglomerado|madecentro|zapater[oa]|tocador|repisa|cajonera|organizador de cubos|planos? (de|para) (mueble|cocina|cl[oó]set|cama|escritorio))/i
  },

  // 🚗 KIT DE DERECHOS DE PETICIÓN PARA FOTOMULTAS Y PRESCRIPCIÓN DE COMPARENDOS (Ley 769 / Sentencia C-038)
  fotomultas: {
    id: 'fotomultas',
    nombre: 'Kit Fotomultas y Prescripción de Comparendos Colombia (Ley 769 / C-038)',
    emoji: '🚗',
    etiqueta: 'Fotomultas',
    color: '#0284c7',
    precioPropio: true,
    precio: Number(process.env.PRECIO_FOTOMULTAS) || 39900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_FOTOMULTAS) || 29900,
    metaIds: [
      '120250764464220743', // Campaña: [COL] - Venta WA - Kit Fotomultas y Comparendos $39.900 - CBO
      '120250764464660743', // Conjunto 1: [FM1-INT] Motocicletas y Automoviles COL 21-62
      '120250764465000743', // Conjunto 2: [FM2-ADV] Advantage+ Conductores COL 21-65
      '120250764465780743', // Anuncio FM1-AD1-Carpeta
      '120250764466070743', // Anuncio FM2-AD1-Carpeta
      '120250764466310743', // Anuncio FM1-AD2-Neon
      '120250764466500743', // Anuncio FM2-AD2-Neon
      '120250764466830743', // Anuncio FM1-AD3-Pack
      '120250764466970743', // Anuncio FM2-AD3-Pack
    ],
    keywords: /(fotomulta|foto\s*multa|comparendo|simit|prescripci[oó]n.*(multa|comparendo|tr[aá]nsito)|c[\s-]*038|ley\s*769|multa.*tr[aá]nsito|secretar[ií]a de movilidad|fotodetecci[oó]n)/i
  },

  // 🏠 KIT BLINDAJE JURÍDICO PARA PROPIETARIOS / ARRENDADORES (Ley 820 de 2003)
  arriendos: {
    id: 'arriendos',
    nombre: 'Kit Blindaje Jurídico para Propietarios / Arrendadores (Ley 820 de 2003)',
    emoji: '🏠',
    etiqueta: 'Arriendos',
    color: '#0f766e',
    precioPropio: true,
    precio: Number(process.env.PRECIO_ARRIENDOS) || 49900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_ARRIENDOS) || 34900,
    metaIds: [
      '120250764467420743', // Campaña: [COL] - Venta WA - Kit Arrendadores Ley 820 $49.900 - CBO
      '120250764467480743', // Conjunto 1: [AR1-INT] Propietarios Bienes Raices COL 26-65
      '120250764483770743', // Conjunto 2: [AR2-ADV] Advantage+ Arrendadores COL 25-65
      '120250764484320743', // Anuncio AR1-AD1-Carpeta
      '120250764484450743', // Anuncio AR2-AD1-Carpeta
      '120250764485940743', // Anuncio AR1-AD2-Neon
      '120250764486360743', // Anuncio AR2-AD2-Neon
      '120250764487310743', // Anuncio AR1-AD3-Pack
      '120250764487680743', // Anuncio AR2-AD3-Pack
    ],
    keywords: /(arriendo|arrendamiento|arrendador|inquilino|ley\s*820|contrato de arriendo|pagar[eé].*arriendo|acta de entrega.*inmueble|codeudor|arrendar (mi|un) (apartamento|casa|local))/i
  },

  // 🧯 KIT VISITA DE BOMBEROS (Plan de Emergencias y Contingencias del establecimiento)
  // Dos planes (src/bomberos/planes.js): Kit Visita $49.900 ($34.900) y Llave en Mano $79.900 ($59.900)
  bomberos: {
    id: 'bomberos',
    nombre: 'Kit Visita de Bomberos · Plan de Emergencias y Contingencias 2026-2027',
    emoji: '🧯',
    etiqueta: 'Bomberos',
    color: '#b91c1c',
    precioPropio: true,
    precio: Number(process.env.PRECIO_BOMBEROS) || 49900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_BOMBEROS) || 34900,
    metaIds: [
      // [CO] Kit Visita de Bomberos - WA: campaña, conjunto y 8 anuncios (Visita, Carpeta, Nombre, Asesor × 9x16/1x1)
      '120250901162320743', '120250901162850743', '120250901163360743', '120250901164700743', '120250901165610743', '120250901166680743', '120250901167170743', '120250901167790743', '120250901168180743', '120250901168270743'
    ],
    keywords: /(bomberos|plan de emergencias?|plan de contingencias?|emergencias y contingencias|extintor(es)?|brigada de emergencias?|concepto (t[eé]cnico )?de bomberos|certificado de bomberos|seguridad humana|ruta de evacuaci[oó]n|simulacro)/i
  },

  // 🏢 KIT ASAMBLEA DE PROPIEDAD HORIZONTAL (Ley 675 de 2001)
  asambleas: {
    id: 'asambleas',
    nombre: 'Kit Asamblea de Propiedad Horizontal 2027 (Ley 675 de 2001)',
    emoji: '🏢',
    etiqueta: 'Asambleas PH',
    color: '#1d4ed8',
    precioPropio: true,
    precio: Number(process.env.PRECIO_ASAMBLEAS) || 49900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_ASAMBLEAS) || 34900,
    metaIds: ["120250802964860743", "120250802964920743", "120250802964890743", "120250851702230743", "120250851796630743", "120250852802070743", "120250852802080743"], // [CO] Kit Asamblea PH - WA + 4 reels (Plazo, Nombre, Quorum, Cartera; 10-dic)
    keywords: /(asambleas? (general|ordinaria|extraordinaria|de (co)?propietarios)|propiedad horizontal|copropiedad|ley\s*675|administrador(a)? de (conjuntos?|edificios?|copropiedad)|consejo de administraci[oó]n|convocatoria (a|de) (la )?asamblea|qu[oó]rum)/i
  },

  // 🦷 KIT DE BIOSEGURIDAD, ESTERILIZACIÓN Y PGIRASA PARA ODONTOLOGÍA (Res. 3100/2019)
  // Dos planes (src/odontologia/planes.js): Personalizado $69.900 ($54.900) y Llave en Mano $99.900 ($79.900)
  odontologia: {
    id: 'odontologia',
    nombre: 'Bioseguridad, Esterilización y PGIRASA para Odontología 2026-2027 (Res. 3100)',
    emoji: '🦷',
    etiqueta: 'Odontología',
    color: '#0891b2',
    precioPropio: true,
    precio: Number(process.env.PRECIO_ODONTOLOGIA) || 69900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_ODONTOLOGIA) || 54900,
    metaIds: [
      '120250732647530743', // Campaña: [COL] - Venta WA - Bioseguridad Odontologia Res 3100 $69.900 - CBO
      '120250732647620743', // Conjunto 1: [O1-INT] Odontologos + Clinicas Dentales COL 24-62
      '120250732648150743', // Conjunto 2: [O2-ADV] Advantage+ Consultorios Odontologicos COL 24-65
      '120250732648810743', // Anuncio O1-AD1-Carpeta
      '120250732650380743', // Anuncio O2-AD1-Carpeta
      '120250732650750743', // Anuncio O1-AD2-Neon
      '120250732650860743', // Anuncio O2-AD2-Neon
      '120250732651610743', // Anuncio O1-AD3-Pack
      '120250732651680743', // Anuncio O2-AD3-Pack
    ],
    keywords: /(odontolog|odont[oó]log|cl[ií]nica dental|consultorio dental|salud oral|ortodoncia|endodoncia|autoclave|esporas|indicador biol[oó]gico|spaulding|\b3100\b|\breps\b|habilitaci[oó]n.*salud|unidad odontol[oó]gica)/i
  },

  // 💊 MANUAL DE PROCESOS Y PLANILLAS PARA DROGUERÍAS Y FARMACIAS (Res. 1403/2007)
  // Dos planes (src/drogueria/planes.js): Personalizado $59.900 ($44.900) y Llave en Mano $89.900 ($69.900)
  drogueria: {
    id: 'drogueria',
    nombre: 'Manual de Procesos Res. 1403 y Planillas para Droguerías 2026-2027',
    emoji: '💊',
    etiqueta: 'Droguerías',
    color: '#2563eb',
    precioPropio: true,
    precio: Number(process.env.PRECIO_DROGUERIA) || 59900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_DROGUERIA) || 44900,
    metaIds: [
      '120250732261680743', // Campaña: [COL] - Venta WA - Manual Procesos Droguerias Res 1403 $59.900 - CBO
      '120250732262520743', // Conjunto 1: [D1-INT] - Droguerias y Sector Salud Colombia 24-62
      '120250732280360743', // Conjunto 2: [D2-ADV] - Droguerias y Regentes Advantage+ Colombia 24-65
      '120250732281420743', // Anuncio [D1-A1-Carpeta1403]
      '120250732283120743', // Anuncio [D1-A2-NeonIVC]
      '120250732284090743', // Anuncio [D1-A3-Pack1403]
      '120250732284980743', // Anuncio [D2-A1-Carpeta1403]
      '120250732286070743', // Anuncio [D2-A2-NeonIVC]
      '120250732287360743'  // Anuncio [D2-A3-Pack1403]
    ],
    keywords: /(droguer[ií]a|farmacia|farmac[eé]utic|regente|expendedor de drogas|\b1403\b|termohigr[oó]metro|humedad relativa|cadena de fr[ií]o|recepci[oó]n t[eé]cnica|dispensaci[oó]n|inyectolog[ií]a|\bfefo\b|semaforizaci[oó]n|medicamentos vencidos)/i
  },

  // 🏡 KIT RNT + MANUAL DE SOSTENIBILIDAD TURÍSTICA (NTS-TS 002) PARA AIRBNB, GLAMPINGS Y HOTELES
  // Dos planes (src/turismo/planes.js): Personalizado $59.900 ($44.900) y Llave en Mano $89.900 ($69.900)
  turismo: {
    id: 'turismo',
    nombre: 'Kit RNT + Manual de Sostenibilidad Turística 2026-2027 (Airbnb y Hoteles)',
    emoji: '🏡',
    etiqueta: 'Turismo RNT',
    color: '#059669',
    precioPropio: true,
    precio: Number(process.env.PRECIO_TURISMO) || 59900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_TURISMO) || 44900,
    metaIds: [
      '120250717565900743', // Campaña: [COL] - Venta WA - Kit RNT Sostenibilidad Airbnb Hoteles $59.900 - CBO
      '120250717565970743', // Conjunto 1: [T1-INT] - Anfitriones Airbnb y Booking Colombia 25-62
      '120250717566310743', // Conjunto 2: [T2-INT] - Hoteles, Glampings y Alojamiento Colombia 25-65
      '120250717567190743', // Anuncio [T1-A1-CarpetaRNT]
      '120250717567230743', // Anuncio [T1-A2-NeonRNT]
      '120250717567290743', // Anuncio [T1-A3-PackRNT]
      '120250717567390743', // Anuncio [T2-A1-CarpetaRNT]
      '120250717567470743', // Anuncio [T2-A2-NeonRNT]
      '120250717567500743', // Anuncio [T2-A3-PackRNT]
      '120250750012900743', // Campaña VENTAS CAPI: [COL] - VENTAS CAPI - Kit RNT Sostenibilidad Airbnb Hoteles $59.900 - CBO
      '120250750013280743', // Conjunto 1: [T1-SALES-INT] Airbnb, Booking y Hoteles COL 25-65
      '120250750014000743', // Conjunto 2: [T2-SALES-ADV] Advantage+ Alojamientos Turisticos COL 25-65
      '120250750016040743', // Anuncio [T1-SALES-A1-CarpetaRNT]
      '120250750016640743', // Anuncio [T1-SALES-A3-PackRNT]
      '120250750017500743', // Anuncio [T2-SALES-A1-CarpetaRNT]
      '120250750018880743'  // Anuncio [T2-SALES-A3-PackRNT]
    ],
    keywords: /(\brnt\b|airbnb|vivienda tur[ií]stica|glamping|hostal|apartahotel|hotel|alojamiento tur[ií]stico|hospedaje|sostenibilidad tur[ií]stica|nts[\s-]*ts[\s-]*002|escnna|mincit|fontur|\btra\b|renta corta)/i
  },

  // 💈 MANUAL DE BIOSEGURIDAD Y PGIRH PARA PELUQUERÍAS, BARBERÍAS Y SPA DE UÑAS 2026-2027 (Res. 2827/2006)
  // Dos planes (src/bioseguridad/planes.js): Personalizado $49.900 ($34.900) y Llave en Mano $79.900 ($59.900)
  bioseguridad: {
    id: 'bioseguridad',
    nombre: 'Manual de Bioseguridad y PGIRH 2026-2027 (Peluquerías, Barberías y Uñas)',
    emoji: '💈',
    etiqueta: 'Bioseguridad',
    color: '#9333ea',
    precioPropio: true,
    precio: Number(process.env.PRECIO_BIOSEGURIDAD) || 49900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_BIOSEGURIDAD) || 34900,
    metaIds: [
      '120250716995040743', // Campaña: [COL] - Venta WA - Bioseguridad Peluquerias Barberias $49.900 - CBO
      '120250716996030743', // Conjunto 1: [B1-INT] - Salones de Belleza, Peluquerias y Cosmetologia 22-60
      '120250716997060743', // Conjunto 2: [B2-INT] - Barberias y Estilistas Colombia 22-55
      '120250717275560743', // Anuncio [B1-A1-Carpeta]
      '120250717276950743', // Anuncio [B1-A2-NeonAlerta]
      '120250717278760743', // Anuncio [B1-A3-PackZIP]
      '120250717280840743', // Anuncio [B2-A1-Carpeta]
      '120250717282620743', // Anuncio [B2-A2-NeonAlerta]
      '120250717283430743', // Anuncio [B2-A3-PackZIP]
      '120250734505910743', // Conjunto 3: [B3-ADV] Advantage+ Salones, Peluquerias y Estetica COL 22-65
      '120250734506890743', // Anuncio [B3-ADV-A1-Carpeta]
      '120250734506550743', // Anuncio [B3-ADV-A2-NeonAlerta]
      '120250734506220743'  // Anuncio [B3-ADV-A3-PackZIP]
    ],
    keywords: /(bioseguridad|peluquer[ií]a|barber[ií]a|sal[oó]n de belleza|spa de u[nñ]as|manicur|pedicur|est[eé]tica|cosmetolog|cejas|pesta[nñ]as|\b2827\b|\b2117\b|pgirh|pgirasa|guardi[aá]n|bolsa roja|cortopunzante|esterilizaci[oó]n)/i
  },

  // 📋 PLAN DE SANEAMIENTO BÁSICO Y PLANILLAS DE SANIDAD 2026-2027 (Res. 2674 de 2013)
  // Dos planes (src/sanidad/planes.js): Personalizado $49.900 (seguimiento $34.900) y Llave en Mano $79.900 ($59.900)
  sanidad: {
    id: 'sanidad',
    nombre: 'Plan de Saneamiento Básico y Planillas de Sanidad 2026-2027',
    emoji: '📋',
    etiqueta: 'Sanidad',
    color: '#0f766e',
    precioPropio: true,
    precio: Number(process.env.PRECIO_SANIDAD) || 49900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_SANIDAD) || 34900,
    // IDs de la campaña, conjuntos y anuncios de Sanidad en Meta Ads Manager.
    metaIds: [
      '120250671073870743',
      '120250671574380743',
      '120250672533610743',
      '120250672612970743',
      '120250671659870743',
      '120250671821320743',
      '120250672052240743',
      '120250672533620743',
      '120250672533630743',
      '120250672533640743',
      '120250672612980743',
      '120250672612990743',
      '120250672613000743',
      // [CO] Sanidad CBO 1-1-5 - WA (6-dic): campaña, conjunto y 5 anuncios (Anuncio 1, Visita, Nombre, Asesor, Carpeta)
      '120250787656660743',
      '120250787656670743',
      '120250787656680743',
      '120250787663380743',
      '120250854440410743', // Sanidad - Ruleta (10-dic)
      '120250926930690743', '120250926931060743', '120250926937340743', '120250926937790743', '120250926938230743', // Sanidad VENTAS compras (16-dic)
      '120251011263700743', '120251011263830743', '120251011264140743', '120251011264630743', '120251011264960743', '120251011265480743', // Sanidad casos de cocina: nevera, carne, cloro, fumigación (22-dic)
      '120250927309860743', '120250927314400743', '120250927315650743', '120250927316410743', // Sanidad compras por mensajería (16-dic)
      '120250879091530743', '120250879092090743', '120250879094130743', '120250879095270743', // [CO] Sanidad Panaderías - WA (12-dic)
      '120250879431840743', '120250879433780743', '120250879488790743', '120250879490480743', '120250879491490743', '120250879491780743', // Panaderías: Carpeta, Nombre, Asesor
      '120250879095420743', '120250879095470743', '120250879096760743', '120250879098180743', // [CO] Sanidad Carnicerías - WA (12-dic)
      '120250879434690743', '120250879435790743', '120250879505570743', '120250879507360743', '120250879509060743', '120250879510520743', // Carnicerías: Carpeta, Nombre, Asesor
      '120250879104750743', '120250879104800743', '120250879106220743', '120250879107480743', // [CO] Sanidad Comidas Rápidas - WA (12-dic)
      '120250879492220743', '120250879493130743', '120250879493830743', '120250879494880743', '120250879496480743', '120250879497580743', // Comidas Rápidas: Carpeta, Nombre, Asesor
      '120250787696660743',
      '120250787720390743',
      '120250787752860743'
    ],
    keywords: /(saneamiento|sanidad|secretar[ií]a de salud|planillas?|\bbpm\b|buenas pr[aá]cticas de manufactura|manipulaci[oó]n de alimentos|manipuladore?s? de alimentos|inspecci[oó]n sanitaria|inspector de salud|concepto sanitario|acta de (visita|inspecci)|\b2674\b|limpieza y desinfecci[oó]n|control de plagas|fumigaci[oó]n)/i
  },

  // 📘 GUÍAS VISUALES PDF (una guía por anuncio). Cada guía vive en el disco (src/guias/catalogo.js)
  // con su precio, IDs de anuncios y palabras clave; el lead guarda cuál pidió en lead.guia.
  guias: {
    id: 'guias',
    nombre: 'Guías Visuales PDF',
    emoji: '📘',
    etiqueta: 'Guías',
    color: '#13355c',
    precioPropio: true,
    precio: Number(process.env.PRECIO_GUIAS) || 31900,
    precioDescuento: Number(process.env.PRECIO_DESCUENTO_GUIAS) || 24900,
    metaIds: [],
    // Las palabras clave son de cada guía (info.json); esta no coincide con nada
    keywords: /(?!)/
  },

  // 🍰 UPSELL POST-COMPRA: EMPRENDE DULCE 2026 ($5.000 COP)
  upsell_helados: {
    id: 'upsell_helados',
    nombre: 'Pack Emprende Dulce 2026 (Helados + Postres + Bonos)',
    emoji: '🍰',
    etiqueta: 'Upsell Dulce',
    color: '#f59e0b',
    precio: 5000,
    metaIds: []
  },

  // 🍨 EMPRENDE DULCE: HELADOS ARTESANALES & POSTRES EN VASO DOMO ($10.000 COP)
  helados: {
    id: 'helados',
    nombre: 'Guía Maestra de Helados Artesanales & Postres en Vaso Domo',
    emoji: '🍨',
    etiqueta: 'Postres',
    color: '#ec4899',
    precio: 10000,
    metaIds: [
      '120257885854810091', // Campaña histórica Emprende Dulce
      '120250521905500743'  // Anuncio "Chatea con nosotros" (postres)
    ],
    keywords: /(helad|postre|reposter|palet|vaso|torta|buñuel|natilla|dulce)/i
  }
};

// Palabras que nombran el producto sin ambigüedad. Con ellas el cliente puede pasar de un producto a otro
// aunque ya tuviera uno (por ejemplo, quien preguntó por moldes y ahora pide muebles).
const PIDE = {
  fotomultas: /\b(fotomultas?|foto multas?|comparendos?|simit|c-?038|ley 769|fotodeteccion|multas? de transito)\b/,
  arriendos: /\b(arriendos?|arrendamientos?|arrendadores?|inquilinos?|ley 820|contrato de arriendo)\b/,
  asambleas: /\b(asambleas?|propiedad horizontal|copropiedad(es)?|ley 675|quorum|consejo de administracion)\b/,
  bomberos: /\b(bomberos?|plan de emergencias?|plan de contingencias?|extintor(es)?|brigada de emergencias?|seguridad humana|evacuacion|simulacro)\b/,
  odontologia: /\b(odontolog\w*|clinicas? dentales?|consultorios? (dentales?|odontolog\w*)|autoclaves?|3100|reps|ortodoncia|endodoncia|salud oral)\b/,
  drogueria: /\b(droguerias?|farmacias?|1403|regentes?|termohigrometros?|cadena de frio|inyectologia|recepcion tecnica)\b/,
  turismo: /\b(rnt|airbnb|glampings?|hoteles?|hostales?|viviendas? turisticas?|sostenibilidad|escnna|nts-ts|002|alojamientos?)\b/,
  bioseguridad: /\b(bioseguridad|peluquerias?|barberias?|salones? de belleza|spa de unas|manicure|pedicure|pgirh|2827)\b/,
  // "planillas" no: todos los kits traen planillas ("¿de qué planillas hablas?" en odontología no es pedir Sanidad)
  sanidad: /\b(saneamiento|sanidad|bpm|secretaria de salud)\b/,
  muebles: /\b(muebles?|melamina|carpinter\w*|ebanister\w*)\b/,
  moldes: /\b(moldes?|costura|patron(es)? de costura|modister\w*)\b/,
  // "heladería" y "repostería" NO: son nombres de negocios de alimentos en Sanidad ("Frutería y heladería ALOHA", "Panadería y repostería...")
  helados: /\b(helados?( artesanales)?|postres?( en vaso)?|recetas? de (helados?|postres?|reposteria)|recetario|emprende dulce)\b/,
};
const sinTildes = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Producto que el mensaje nombra de forma explícita, o null si no nombra ninguno o nombra varios
function productoPedido(texto) {
  const t = sinTildes(texto);
  const hits = Object.keys(PIDE).filter((k) => PIDE[k].test(t));
  return hits.length === 1 ? hits[0] : null;
}

// Orden para las palabras clave: odontologia, drogueria, turismo y bioseguridad antes que sanidad.
const ORDEN_PALABRAS = ['fotomultas', 'arriendos', 'asambleas', 'bomberos', 'odontologia', 'drogueria', 'turismo', 'bioseguridad', 'sanidad', 'muebles', 'moldes', 'helados'];

/**
 * Identifica el producto de una conversación entrante.
 * @param {string} phone - Teléfono del cliente
 * @param {string} text - Texto del mensaje (si aplica)
 * @param {object|null} message - Objeto completo del mensaje de Meta WhatsApp Cloud API
 * @param {object|null} lead - Registro actual del lead en el store
 * @returns {{ producto: string, metodo: string, adId?: string, referral?: object }}
 */
// 26-dic: la guía sale en la edición del país del número (México tiene las suyas, en pesos mexicanos)
function identificarProducto(phone, text = '', message = null, lead = null) {
  const d = identificar(phone, text, message, lead);
  if (d && d.guia) {
    const p = require('./internacional').pais(phone);
    const g = guias.edicion(d.guia, p ? p.codigo : null);
    if (g && g.slug !== d.guia) d.guia = g.slug;
  }
  return d;
}
function identificar(phone, text = '', message = null, lead = null) {
  const t = (text || '').toLowerCase().trim();

  // 1. REGLA SUPREMA: REFERRAL DE META ADS. Primero el ID exacto en todos los productos;
  //    solo si ningún ID coincide (anuncio nuevo aún sin registrar) se usa el titular o el texto del anuncio.
  if (message && message.referral) {
    const ref = message.referral;
    const sourceId = String(ref.source_id || '').trim();
    const headline = (ref.headline || '').toLowerCase();
    const body = (ref.body || '').toLowerCase();
    const sourceUrl = (ref.source_url || '').toLowerCase();
    const todos = Object.values(PRODUCTOS);

    const porId = sourceId && todos.find((prod) => (prod.metaIds || []).includes(sourceId));
    if (porId) {
      console.log(`[CATALOG] ✅ Producto detectado por Meta Ad ID (${sourceId}): ${porId.id.toUpperCase()}`);
      return { producto: porId.id, metodo: 'META_AD_ID', adId: sourceId, referral: ref };
    }
    const porUrl = sourceUrl && todos.find((prod) => (prod.metaIds || []).some((id) => sourceUrl.includes(id)));
    if (porUrl) {
      console.log(`[CATALOG] ✅ Producto detectado por Meta source_url: ${porUrl.id.toUpperCase()}`);
      return { producto: porUrl.id, metodo: 'META_AD_URL', adId: sourceId, referral: ref };
    }
    // Guías PDF: cada guía tiene sus anuncios y palabras clave en el disco
    const guiaAd = guias.porAnuncio(sourceId) || (sourceUrl && guias.listaTodas().find((g) => (g.metaIds || []).some((id) => sourceUrl.includes(String(id)))));
    const guiaTit = !guiaAd && guias.porTexto(`${headline} ${body}`);
    if (guiaAd || guiaTit) {
      const g = guiaAd || guiaTit;
      console.log(`[CATALOG] ✅ Guía detectada por ${guiaAd ? 'ID' : 'titular'} del anuncio: ${g.slug}`);
      return { producto: 'guias', guia: g.slug, metodo: guiaAd ? 'META_AD_ID' : 'META_AD_HEADLINE', adId: sourceId, referral: ref };
    }
    const porTitular = ORDEN_PALABRAS.map((k) => PRODUCTOS[k]).find((prod) => prod.keywords && (prod.keywords.test(headline) || prod.keywords.test(body)));
    if (porTitular) {
      console.log(`[CATALOG] ✅ Producto detectado por titular del anuncio ("${ref.headline}"): ${porTitular.id.toUpperCase()}`);
      return { producto: porTitular.id, metodo: 'META_AD_HEADLINE', adId: sourceId, referral: ref };
    }
  }

  // 2. Coincidencia por palabras clave en el texto del mensaje
  // 22-dic: "paletas" es la guía de Paletas y Helados Artesanales, no el pack viejo de helados ni los moldes de costura ("moldes para
  // paletas"). Solo en chats sin producto; "paleta de colores" no cuenta.
  const paletas = t && !(lead && lead.producto) && /\bpalet(as?|erias?|erías?)\b(?! de color)/.test(t) ? guias.get('helados-paletas') : null;
  if (t) {
    for (const k of ORDEN_PALABRAS) {
      if (paletas && (k === 'helados' || k === 'moldes')) continue;
      if (PRODUCTOS[k].keywords.test(t)) {
        console.log(`[CATALOG] ✅ Producto detectado por palabras clave: ${k.toUpperCase()}`);
        return { producto: k, metodo: `TEXT_KEYWORD_${k.toUpperCase()}` };
      }
    }
  }

  if (paletas) return { producto: 'guias', guia: paletas.slug, metodo: 'TEXT_KEYWORD_GUIAS' };

  // 2b. Una guía nombrada en el texto ("guía de gallinas ponedoras")
  let guiaTexto = t && guias.porTexto(t);
  if (guiaTexto && guiaTexto.slug === 'comida-callejera') guiaTexto = guias.soloEmpanadas(t) || guiaTexto;
  if (guiaTexto) {
    console.log(`[CATALOG] ✅ Guía detectada por palabras clave: ${guiaTexto.slug}`);
    return { producto: 'guias', guia: guiaTexto.slug, metodo: 'TEXT_KEYWORD_GUIAS' };
  }

  // 3. Memoria del lead previo (si ya tenía producto asignado)
  if (lead && lead.producto) {
    return { producto: lead.producto, metodo: 'LEAD_HISTORY' };
  }

  // 4. Sin dato: el producto por defecto de la configuración (la campaña activa)
  let porDefecto = 'helados';
  try { porDefecto = require('./store').getSettings().productoPorDefecto || 'helados'; } catch (_) {}
  return { producto: PRODUCTOS[porDefecto] ? porDefecto : 'helados', metodo: 'DEFAULT' };
}

// Etiqueta y color de un producto para el panel. Para agregar un producto nuevo basta con
// sumarlo a PRODUCTOS con su emoji, etiqueta y color: el panel lo muestra solo.
const COLORES_EXTRA = ['#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#14b8a6', '#a855f7'];
function infoProducto(id) {
  if (!id) return { id: null, emoji: '❔', etiqueta: 'Sin identificar', color: '#64748b' };
  const p = PRODUCTOS[id];
  if (p) return { id, emoji: p.emoji || '📦', etiqueta: p.etiqueta || p.nombre, color: p.color || '#64748b', nombre: p.nombre };
  const i = [...String(id)].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORES_EXTRA.length;
  return { id, emoji: '📦', etiqueta: id, color: COLORES_EXTRA[i] };
}

module.exports = {
  PRODUCTOS,
  productoPedido,
  identificarProducto,
  infoProducto
};
