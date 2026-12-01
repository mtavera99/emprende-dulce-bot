// ============================================================================
// Contenido del Kit RNT + Manual de Sostenibilidad Turística (NTS-TS 002)
// Airbnb, Viviendas Turísticas, Glampings, Hostales y Hoteles en Colombia
// ============================================================================
const { TIPOS, AREAS } = require('./datos');
const F = require('../sanidad/fechas');

const VERSION = 'Versión 2026-2027';

const REGISTROS = [
  { id: 'consumos', codigo: 'TUR-01', titulo: 'Control mensual de consumo de agua y energía', frecuencia: 'Mensual' },
  { id: 'residuos', codigo: 'TUR-02', titulo: 'Control de separación y pesaje de residuos sólidos', frecuencia: 'Semanal / mensual' },
  { id: 'mantenimiento', codigo: 'TUR-03', titulo: 'Mantenimiento preventivo, aseo y desinfección de habitaciones', frecuencia: 'Por estadía / semanal' },
  { id: 'satisfaccion', codigo: 'TUR-04', titulo: 'Encuesta de satisfacción del huésped y sostenibilidad', frecuencia: 'Por estadía / mensual' },
  { id: 'pqrs', codigo: 'TUR-05', titulo: 'Registro y seguimiento de PQRS y reporte TRA', frecuencia: 'Permanente' },
  { id: 'chequeo', codigo: 'TUR-06', titulo: 'Lista de chequeo de autoevaluación NTS-TS 002 y RNT', frecuencia: 'Trimestral / anual' },
];

const CHEQUEO = [
  'Registro Nacional de Turismo (RNT) vigente, visible en recepción y publicado en anuncios digitales (Airbnb/Booking)',
  'Política de Sostenibilidad firmada, publicada y comunicada a huéspedes y colaboradores',
  'Aviso visible de prevención ESCNNA (Ley 679 de 2001 y Ley 1336 de 2009) en zona de check-in / ingreso',
  'Registro de huéspedes al día en la Tarjeta de Registro de Alojamiento (TRA - MinCIT) y SIRE (extranjeros)',
  'Seguimiento mensual a facturas y consumos de agua (m3) y energía (kWh) en formato TUR-01',
  'Canecas rotuladas bajo código de colores nacional (blanca, verde y negra - Res. 2184 de 2019)',
  'Campañas visibles para huéspedes de ahorro de agua, energía y reúso voluntario de toallas',
  'Verificación de grifos, sanitarios, duchas e iluminación LED sin fugas ni desperdicios',
  'Canal habilitado para PQRS y encuestas de satisfacción del huésped (formatos TUR-04 y TUR-05)',
  'Promoción de comercio local, artesanías y patrimonio cultural de la ciudad/región',
  'Botiquín básico, extintor vigente y números de emergencia visibles en el alojamiento',
  'Carpeta de sostenibilidad actualizada y disponible para visitas de MinCIT, Alcaldía o Policía de Turismo',
];

const nombreTipo = (d) => (TIPOS[d.tipo] || TIPOS.otro).nombre;

function campos(d) {
  return [
    ['Nombre del alojamiento', d.nombre], ...(d.razonSocial ? [['Razón social', d.razonSocial]] : []),
    ['NIT o cédula', d.nit], ['Número de RNT', d.rnt || 'En trámite'],
    ['Dirección', d.direccion], ['Ciudad o municipio', `${d.ciudad}${d.departamento ? `, ${d.departamento}` : ''}`],
    ['Teléfono', d.telefono], ...(d.correo ? [['Correo', d.correo]] : []),
    ['Tipo de alojamiento', nombreTipo(d)], ['Capacidad', `${d.habitaciones || 2} unidad(es)/hab. · Máx. ${d.capacidad || 4} huéspedes`],
    ['Propietario / Anfitrión', d.propietario], ['Responsable de sostenibilidad', d.encargado],
    ['Canales de reserva', d.plataformas || 'Airbnb, Booking y reservas directas'],
  ];
}

function manual(d) {
  const ini = F.fecha(d.inicio);
  return [
    {
      t: 'portada', kicker: `MANUAL DE SOSTENIBILIDAD TURÍSTICA · NTS-TS 002 · ${VERSION}`, titulo: d.nombre,
      subtitulo: 'Sistema de Gestión de Sostenibilidad, Política ESCNNA, Matriz Legal y Documentación para Renovación del Registro Nacional de Turismo (RNT) en Colombia',
      campos: campos(d),
      pie: `Vigencia desde ${F.larga(ini)}. Elaborado conforme a la Norma Técnica Sectorial NTS-TS 002, Ley 2068 de 2020 (Ley General de Turismo), Ley 679 de 2001 (ESCNNA) y Resolución 2184 de 2019.`
    },
    { t: 'h1', texto: '1. Política de Sostenibilidad y compromiso ESCNNA', salto: true },
    { t: 'p', texto: `${d.nombre} (${nombreTipo(d)}), identificado con NIT/C.C. ${d.nit} y RNT ${d.rnt}, ubicado en ${d.direccion}, ${d.ciudad}, asume el compromiso de prestar servicios de alojamiento turístico bajo principios de sostenibilidad ambiental, sociocultural y económica, cumpliendo la legislación colombiana vigente y la Norma Técnica Sectorial NTS-TS 002.` },
    { t: 'ul', items: [
      'Eje Ambiental: promover el uso eficiente de agua y energía, la separación adecuada de residuos sólidos (código de colores Res. 2184/2019) y la prevención de contaminación.',
      'Eje Sociocultural: proteger el patrimonio cultural y natural local, rechazar cualquier forma de discriminación y prevenir estrictamente la Explotación Sexual Comercial de Niños, Niñas y Adolescentes (ESCNNA — Ley 679 de 2001 y Ley 1336 de 2009).',
      'Eje Económico: fomentar el empleo digno, priorizar compras a proveedores locales y garantizar información clara y veraz a los huéspedes sobre tarifas, normas y RNT.'
    ] },
    { t: 'nota', texto: 'CLÁUSULA OBLIGATORIA ESCNNA: En desarrollo de lo dispuesto en el artículo 17 de la Ley 679 de 2001, advertimos a nuestros huéspedes y usuarios que la explotación y el abuso sexual de menores de edad en el país son sancionados penal y administrativamente conforme a las leyes vigentes.' },

    { t: 'h1', texto: '2. Matriz de requisitos legales aplicables', salto: true },
    { t: 'tabla', size: 7.8, cols: [{ titulo: 'Norma', ancho: 0.2 }, { titulo: 'Tema', ancho: 0.22 }, { titulo: 'Obligación para el alojamiento', ancho: 0.58 }],
      filas: [
        [{ texto: 'Ley 2068 de 2020 / Dec. 1836 de 2021', bold: true }, 'Registro Nacional de Turismo (RNT)', 'Inscripción previa obligatoria, renovación anual antes del 31 de marzo y publicación del número RNT en todas las plataformas (Airbnb, Booking, redes).'],
        [{ texto: 'NTS-TS 002 (MinCIT)', bold: true }, 'Turismo Sostenible', 'Adopción de política de sostenibilidad, matriz de impactos, programas de ahorro de agua/energía, manejo de residuos y autoevaluación anual.'],
        [{ texto: 'Ley 679 de 2001 / Ley 1336 de 2009', bold: true }, 'Prevención ESCNNA', 'Adoptar código de conducta ESCNNA, exhibir aviso legal visible y verificar identidad/parentesco cuando ingresen menores de edad.'],
        [{ texto: 'Res. 409 de 2022 (MinCIT)', bold: true }, 'Tarjeta de Registro de Alojamiento (TRA)', 'Registrar el ingreso de cada huésped en la plataforma TRA del MinCIT y reportar extranjeros en SIRE (Migración Colombia).'],
        [{ texto: 'Res. 2184 de 2019', bold: true }, 'Residuos Sólidos', 'Segregación en fuente en bolsas blanca (aprovechables), verde (orgánicos) y negra (no aprovechables).'],
        [{ texto: 'Ley 1581 de 2012', bold: true }, 'Protección de Datos', 'Resguardar los datos personales recolectados en reservas y check-in únicamente para fines legales y del servicio.'],
      ] },

    { t: 'h1', texto: '3. Matriz de aspectos, impactos y programas de gestión', salto: true },
    { t: 'p', texto: `Áreas activas en ${d.nombre}: ${(d.areas || []).map((a) => AREAS[a] || a).join(', ')}. Equipo / anfitriones: ${(d.personal || [d.encargado]).join(', ')}.` },
    { t: 'tabla', size: 7.8, cols: [{ titulo: 'Aspecto', ancho: 0.18 }, { titulo: 'Impacto', ancho: 0.22 }, { titulo: 'Programa y acciones de control', ancho: 0.44 }, { titulo: 'Registro', ancho: 0.16, align: 'center' }],
      filas: [
        [{ texto: 'Consumo de agua', bold: true }, 'Agotamiento del recurso hídrico', 'Revisión periódica de fugas en sanitarios y duchas, aireadores, señalización de ahorro para huéspedes y seguimiento mensual a la factura.', 'TUR-01'],
        [{ texto: 'Consumo de energía', bold: true }, 'Huella de carbono y altos costos', 'Iluminación LED, apagar aires/luces al salir, mantenimiento de electrodomésticos y control mensual de kWh.', 'TUR-01'],
        [{ texto: 'Residuos sólidos', bold: true }, 'Contaminación ambiental', 'Punto ecológico rotulado (blanca, verde, negra), reducción de plásticos de un solo uso y entrega al servicio municipal/reciclador.', 'TUR-02'],
        [{ texto: 'Aseo y mantenimiento', bold: true }, 'Riesgo sanitario y deterioro', 'Protocolo de limpieza y desinfección entre cada check-out y check-in, control de plagas preventivo y mantenimiento de equipos.', 'TUR-03'],
        [{ texto: 'Relación con huéspedes', bold: true }, 'Quejas, ESCNNA o mala reputación', 'Verificación de identidad, aviso ESCNNA visible, encuesta de satisfacción y atención oportuna de PQRS.', 'TUR-04 / TUR-05'],
      ] },

    { t: 'h1', texto: '4. Protocolo de check-in, prevención ESCNNA y registro TRA', salto: true },
    { t: 'ul', items: [
      '1. Solicitar documento de identidad original (cédula, pasaporte o PPT) a todos los huéspedes adultos antes de entregar llaves o código de acceso.',
      '2. Si ingresa un menor de 18 años, verificar parentesco con registro civil o autorización autenticada de los padres. Ante cualquier sospecha de ESCNNA, negar el ingreso y reportar de inmediato a la línea 123 / Policía de Turismo / ICBF (141).',
      '3. Registrar la estadía en la Tarjeta de Registro de Alojamiento (TRA) del MinCIT y, si el huésped es extranjero, reportarlo en el sistema SIRE de Migración Colombia dentro de los plazos legales.',
      '4. Compartir las normas de convivencia, reciclaje, ahorro de agua/energía y números de emergencia al momento de la llegada.'
    ] },

    { t: 'h1', texto: '5. Control de registros y aprobación', salto: false },
    { t: 'tabla', cols: [{ titulo: 'Código', ancho: 0.12, align: 'center' }, { titulo: 'Formato de seguimiento', ancho: 0.58 }, { titulo: 'Frecuencia', ancho: 0.3 }],
      filas: REGISTROS.map((r) => [{ texto: r.codigo, bold: true }, r.titulo, r.frecuencia]) },
    { t: 'firmas', items: [`${d.propietario}\nPropietario / Anfitrión`, `${d.encargado}\nResponsable de Sostenibilidad`] },
  ];
}

function cronogramas(d) {
  const ini = F.fecha(d.inicio);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + i, 1)));
  const marca = (ms) => meses.map((_, i) => (ms.includes(i) ? 'X' : ''));
  const cada = (n) => Array.from({ length: 12 }, (_, i) => i).filter((i) => i % n === 0);
  const actividades = [
    ['Registro y revisión mensual de facturas de agua y energía (TUR-01)', cada(1)],
    ['Control de separación de residuos sólidos (TUR-02)', cada(1)],
    ['Inspección de fugas, grifos, iluminación LED y aseo profundo (TUR-03)', cada(1)],
    ['Tabulación de encuestas de satisfacción y PQRS (TUR-04 / TUR-05)', cada(1)],
    ['Autoevaluación de cumplimiento NTS-TS 002 (TUR-06)', cada(3)],
    ['Control preventivo de plagas y fumigación del inmueble', cada(6)],
    ['Verificación de vigencia de extintor y botiquín', cada(6)],
    ['Renovación anual del Registro Nacional de Turismo (RNT — antes 31 mar)', [0, 1, 2]],
    ['Revisión y actualización anual del Manual de Sostenibilidad', [11]],
  ];
  return [
    { t: 'portada', kicker: `CRONOGRAMA DE SOSTENIBILIDAD · ${VERSION}`, titulo: d.nombre, subtitulo: 'Plan anual de actividades ambientales, legales y de renovación RNT', campos: [['NIT / C.C.', d.nit], ['RNT', d.rnt], ['Responsable', d.encargado], ['Desde', F.larga(ini)]] },
    { t: 'h1', texto: 'Cronograma anual de actividades (12 meses)', salto: true },
    { t: 'tabla', size: 6.8, cols: [{ titulo: 'Actividad', ancho: 0.34 }, ...meses.map((m) => ({ titulo: `${F.MESES[m.getUTCMonth()].slice(0, 3)}\n${m.getUTCFullYear()}`, ancho: 0.055, align: 'center' }))],
      filas: actividades.map(([a, ms]) => [a, ...marca(ms)]) },
    { t: 'firmas', items: [`${d.encargado}\nResponsable de Sostenibilidad`] },
  ];
}

function checklist(d, plan) {
  const docs = [
    'Manual de Sostenibilidad Turística NTS-TS 002 firmado (PDF impreso + Word editable)',
    'Política de Sostenibilidad y Cláusula ESCNNA impresa y visible',
    'Cronograma anual de sostenibilidad y mantenimiento',
    '6 Carteles normativos enmarcados o pegados en el alojamiento',
    'Planillas TUR-01 a TUR-06 al día (consumos, residuos, mantenimiento, satisfacción, PQRS y chequeo)',
  ];
  const ext = [
    ['Certificado de Registro Nacional de Turismo (RNT)', 'Cámara de Comercio (plataforma RUES / RNT)', 'Renovación anual (1 enero al 31 marzo)', 'Debe estar vigente y el número publicado en Airbnb, Booking y entrada del inmueble.'],
    ['Registro en Tarjeta de Registro de Alojamiento (TRA)', 'MinCIT (tra.mincit.gov.co)', 'Por cada reserva / huésped', 'Obligatorio para todos los prestadores de alojamiento en Colombia.'],
    ['Reporte SIRE (huéspedes extranjeros)', 'Migración Colombia', 'Dentro de las 24 h del check-in', 'Aplica cada vez que se hospede un ciudadano extranjero.'],
    ['Autorización de Propiedad Horizontal (si aplica)', 'Asamblea / Reglamento de Copropiedad', 'Vigente', 'Si es apartamento en edificio/conjunto, el reglamento debe permitir vivienda turística.'],
    ['Recibo de contribución parafiscal FONTUR (si aplica)', 'FONTUR', 'Trimestral (según ingresos)', 'Verificar si tu tipo de alojamiento está obligado a declarar trimestralmente.'],
  ];
  return [
    { t: 'portada', kicker: 'GUÍA DE RENOVACIÓN RNT Y VISITAS DE CONTROL', titulo: d.nombre, subtitulo: 'Qué documentos incluir en tu carpeta y qué trámites externos mantener al día ante MinCIT y Cámara de Comercio', campos: [['NIT / C.C.', d.nit], ['RNT', d.rnt], ['Ciudad', d.ciudad], ['Responsable', d.encargado]],
      pie: 'Importante: este paquete entrega toda la documentación, manuales, políticas, carteles y planillas de sostenibilidad. Los trámites ante Cámara de Comercio (RNT), MinCIT (TRA) y Migración (SIRE) los realiza el propietario directamente en las plataformas oficiales.' },
    { t: 'h1', texto: '1. Documentos incluidos en este paquete', salto: true },
    { t: 'tabla', cols: [{ titulo: '¿Listo?', ancho: 0.12, align: 'center' }, { titulo: 'Documento', ancho: 0.88 }], filas: docs.map((x) => ['[   ]', x]) },
    { t: 'h1', texto: '2. Trámites y soportes externos que debes anexar', salto: false },
    { t: 'tabla', size: 7.6, cols: [{ titulo: '¿Listo?', ancho: 0.09, align: 'center' }, { titulo: 'Trámite / Soporte', ancho: 0.22 }, { titulo: 'Entidad', ancho: 0.21 }, { titulo: 'Frecuencia', ancho: 0.18 }, { titulo: 'Qué verifican', ancho: 0.3 }],
      filas: ext.map((r) => ['[   ]', { texto: r[0], bold: true }, r[1], r[2], r[3]]) },
    { t: 'nota', texto: plan === 'llave'
      ? 'Tu Plan Llave en Mano incluye las planillas TUR-01 a TUR-06 de 4 meses ya estructuradas y diligenciadas con consumos, residuos, mantenimientos y autoevaluación, listas para imprimir y archivar.'
      : 'Las planillas en blanco vienen personalizadas con el nombre, NIT y RNT de tu alojamiento para diligenciar mes a mes.' },
  ];
}

function carteles(d) {
  return [
    { titulo: 'PREVENCIÓN ESCNNA · LEY 679', color: '#991b1b', sub: 'Aviso Obligatorio en Todos los Alojamientos Turísticos de Colombia',
      lineas: [
        'En desarrollo del artículo 17 de la Ley 679 de 2001 y Ley 1336 de 2009:',
        'La explotación y el abuso sexual de niños, niñas y adolescentes son delitos sancionados penal y administrativamente en Colombia.',
        'Todo menor de 18 años debe ingresar acompañado de sus padres o con autorización autenticada.',
        'Líneas de denuncia: Policía Nacional 123 · ICBF 141 · Fiscalía 122'
      ],
      pie: `${d.nombre} · RNT: ${d.rnt} · NIT/C.C. ${d.nit}` },
    { titulo: 'CUIDA EL AGUA Y LA ENERGÍA', color: '#0f766e', sub: 'Gracias por ayudarnos a proteger el medio ambiente',
      lineas: [
        'Apaga luces, televisores y aire acondicionado al salir del alojamiento',
        'Cierra la llave mientras te cepillas los dientes o te enjabonas',
        'Si deseas reutilizar tu toalla, déjala colgada; si necesitas cambio, déjala en el piso',
        'Repórtanos de inmediato cualquier fuga de agua o daño eléctrico'
      ],
      pie: `${d.nombre} · Comprometidos con el Turismo Sostenible (NTS-TS 002)` },
    { titulo: 'SEPARA TUS RESIDUOS', color: '#166534', sub: 'Código de colores nacional · Resolución 2184 de 2019', residuos: true },
    { titulo: 'POLÍTICA DE SOSTENIBILIDAD', color: '#1e3a8a', sub: `Norma Técnica Sectorial NTS-TS 002 · ${d.nombre}`,
      lineas: [
        'Promovemos el ahorro responsable de agua y energía en cada estadía',
        'Separamos los residuos sólidos para fomentar el reciclaje local',
        'Rechazamos tajantemente la explotación sexual de menores (ESCNNA)',
        'Respetamos y promovemos la cultura, el patrimonio y el comercio local',
        'Escuchamos tus sugerencias y PQRS para mejorar continuamente'
      ],
      pie: `RNT: ${d.rnt} · Responsable: ${d.encargado}` },
    { titulo: 'NORMAS DE CONVIVENCIA', color: '#0e7490', sub: 'Para una estadía segura y agradable',
      lineas: [
        'Respeta los horarios de silencio y a los vecinos de la comunidad',
        'Prohibido fumar en áreas cerradas o habitaciones',
        'No se permiten fiestas ni ingresos de personas no registradas',
        'Cuida el mobiliario y reporta cualquier novedad al anfitrión',
        'Emergencias: Policía 123 · Bomberos 119 · Ambulancia 125'
      ],
      pie: `${d.nombre} · Contacto anfitrión: ${d.telefono}` },
    { titulo: 'ALOJAMIENTO FORMAL · RNT', color: '#334155', sub: 'Prestador de Servicios Turísticos Registrado',
      lineas: [
        `Establecimiento: ${d.nombre}`,
        `Registro Nacional de Turismo (RNT): ${d.rnt}`,
        `NIT / C.C.: ${d.nit}`,
        `Ubicación: ${d.direccion}, ${d.ciudad}`,
        'Registro obligatorio de huéspedes en TRA (MinCIT) y SIRE (extranjeros)'
      ],
      pie: 'Ley 2068 de 2020 · Ministerio de Comercio, Industria y Turismo' },
  ];
}

module.exports = { VERSION, REGISTROS, CHEQUEO, campos, nombreTipo, manual, cronogramas, checklist, carteles };
