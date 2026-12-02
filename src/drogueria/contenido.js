// ============================================================================
// Contenido del Manual de Procesos y Procedimientos para Droguerías
// Resolución 1403 de 2007 y Decreto 780 de 2016 (Servicio Farmacéutico Colombia)
// ============================================================================
const { TIPOS, AREAS } = require('./datos');
const F = require('../sanidad/fechas');

const VERSION = 'Versión 2026-2027';

const REGISTROS = [
  { id: 'ambiente', codigo: 'FAR-01', titulo: 'Control diario de Temperatura Ambiente y Humedad Relativa', frecuencia: 'Diaria (mañana y tarde)' },
  { id: 'nevera', codigo: 'FAR-02', titulo: 'Control diario de Nevera / Cadena de Frío (2 °C a 8 °C)', frecuencia: 'Diaria (mañana y tarde)' },
  { id: 'recepcion', codigo: 'FAR-03', titulo: 'Acta de Recepción Técnica y Administrativa de Medicamentos', frecuencia: 'En cada pedido' },
  { id: 'vencimientos', codigo: 'FAR-04', titulo: 'Control de Fechas de Vencimiento (Semaforización FEFO) y Devoluciones', frecuencia: 'Mensual' },
  { id: 'limpieza', codigo: 'FAR-05', titulo: 'Limpieza y Desinfección de Áreas, Estanterías y Nevera', frecuencia: 'Diaria y semanal' },
  { id: 'residuos', codigo: 'FAR-06', titulo: 'Registro RH1 de Residuos Peligrosos (PGIRASA) y Autoevaluación IVC', frecuencia: 'Mensual' },
];

const CHEQUEO = [
  'Manual de Procesos y Procedimientos (Res. 1403/2007) impreso, actualizado y firmado por el Director Técnico',
  'Áreas físicas debidamente delimitadas y señalizadas (recepción, almacenamiento, cuarentena, averiados/vencidos y dispensación)',
  'Termohigrómetro calibrado en área de almacenamiento y termómetro en nevera de cadena de frío',
  'Planillas FAR-01 (ambiente 15–25 °C / HR 40–70 %) y FAR-02 (nevera 2–8 °C) diligenciadas mañana y tarde al día',
  'Actas de Recepción Técnica (FAR-03) archivadas con facturas de proveedores legales y registros INVIMA verificados',
  'Control de fechas de vencimiento bajo sistema FEFO y semaforización (rojo <3 meses, amarillo 3-6 meses, verde >6 meses)',
  'Medicamentos de control especial o cadena de frío separados y bajo custodia del Director Técnico',
  'Protocolo de dispensación segura (verificación de fórmula médica para antibióticos y medicamentos bajo prescripción)',
  'Canecas rotuladas (bolsa roja biosanitarios, guardián cortopunzantes si aplica inyectología, blanca y negra) + contrato gestor',
  'Certificado de calibración de termohigrómetros, fumigación vigente y credencial del Director Técnico visibles en el local',
];

const nombreTipo = (d) => (TIPOS[d.tipo] || TIPOS.otro).nombre;

function campos(d) {
  return [
    ['Nombre del establecimiento', d.nombre], ...(d.razonSocial ? [['Razón social', d.razonSocial]] : []),
    ['NIT o cédula', d.nit], ['Dirección', d.direccion],
    ['Ciudad o municipio', `${d.ciudad}${d.departamento ? `, ${d.departamento}` : ''}`], ['Teléfono', d.telefono],
    ...(d.correo ? [['Correo', d.correo]] : []), ['Tipo de establecimiento', nombreTipo(d)],
    ['Propietario / Representante', d.propietario],
    ['Director Técnico', `${d.encargado} (${d.cargoDirector}${d.registroDirector ? ` · Reg. ${d.registroDirector}` : ''})`],
    ...(d.horario ? [['Horario de atención', d.horario]] : []),
  ];
}

function manual(d) {
  const ini = F.fecha(d.inicio);
  const tieneIny = (d.areas || []).includes('inyectologia');
  return [
    {
      t: 'portada', kicker: `MANUAL DE PROCESOS Y PROCEDIMIENTOS · RES. 1403 DE 2007 · ${VERSION}`, titulo: d.nombre,
      subtitulo: 'Sistema de Gestión de Calidad del Servicio Farmacéutico Minorista conforme a la Resolución 1403 de 2007 y el Decreto 780 de 2016 (Colombia)',
      campos: campos(d),
      pie: `Vigencia desde ${F.larga(ini)}. Este manual y sus registros FAR-01 a FAR-06 deben permanecer disponibles en el establecimiento para las visitas de Inspección, Vigilancia y Control (IVC) de la Secretaría de Salud.`
    },
    { t: 'h1', texto: '1. Objetivo, alcance y marco normativo', salto: true },
    { t: 'p', texto: `El presente Manual establece los procesos generales y especiales obligatorios para la correcta selección, adquisición, recepción técnica, almacenamiento, dispensación, control de factores ambientales y gestión de residuos en ${d.nombre} (${nombreTipo(d)}), ubicado en ${d.direccion}, ${d.ciudad}, garantizando la calidad y seguridad de los medicamentos y dispositivos médicos entregados a la comunidad.` },
    { t: 'ul', items: [
      'Resolución 1403 de 2007 (MinProtección): adopta el Manual de Condiciones Esenciales y Procedimientos del Servicio Farmacéutico.',
      'Decreto 780 de 2016 (Capítulo 10, antes Decreto 2200 de 2005): reglamenta el servicio farmacéutico en Colombia.',
      'Decreto 351 de 2014 y Resolución 1164 de 2002 (PGIRASA): gestión integral de residuos peligrosos, medicamentos vencidos y cortopunzantes.',
      'Resolución 2184 de 2019: código de colores unificado para separación de residuos sólidos.'
    ] },
    { t: 'p', texto: `Áreas delimitadas activas en ${d.nombre}: ${(d.areas || []).map((a) => AREAS[a] || a).join(', ')}.` },
    { t: 'p', texto: `Talento humano y auxiliares: ${(d.personal || [d.encargado]).join(', ')}. Neveras de cadena de frío registradas: ${(d.neveras || []).join(', ')}.` },

    { t: 'h1', texto: '2. Procesos generales del servicio farmacéutico', salto: true },
    { t: 'h2', texto: '2.1 Selección y adquisición de proveedores' },
    { t: 'p', texto: `Los medicamentos y dispositivos médicos se adquieren únicamente a laboratorios, depósitos o cooperativas legalmente constituidas con concepto sanitario favorable${d.proveedores && d.proveedores.length ? ` (proveedores habituales: ${d.proveedores.join(', ')})` : ''}. Toda compra debe respaldarse con factura legal discriminando lote y fecha de vencimiento.` },
    { t: 'h2', texto: '2.2 Recepción técnica y administrativa (Formato FAR-03)' },
    { t: 'ul', items: [
      'Recepción administrativa: cotejar factura contra pedido (nombre genérico/comercial, concentración, forma farmacéutica, cantidad y precio).',
      'Recepción técnica: inspeccionar físicamente empaque primario/secundario, integridad de sellos, registro sanitario INVIMA vigente, número de lote y fecha de vencimiento (mínimo 6–12 meses de vida útil).',
      'Productos termolábiles (cadena de frío): verificar temperatura de llegada entre 2 °C y 8 °C e ingresarlos de inmediato a la nevera.',
      'Cualquier inconsistencia o avería se traslada al área de Cuarentena y se deja constancia en el Acta FAR-03 para devolución al proveedor.'
    ] },
    { t: 'h2', texto: '2.3 Almacenamiento, control ambiental y sistema FEFO' },
    { t: 'ul', items: [
      'Ordenar los productos por grupo farmacológico u orden alfabético en estanterías limpias, separadas del piso (mínimo 15 cm) y protegidas de luz solar directa.',
      'Aplicar estrictamente el sistema FEFO (primero en vencer, primero en salir) con semaforización mensual (FAR-04): Rojo (<3 meses para vencer), Amarillo (3 a 6 meses), Verde (>6 meses).',
      'Control ambiental (FAR-01): registrar dos veces al día (mañana y tarde) la Temperatura Ambiente (rango permitido 15 °C a 25 °C; máximo 30 °C en clima cálido según etiqueta) y Humedad Relativa (40 % a 70 %).',
      'Cadena de frío (FAR-02): registrar dos veces al día la temperatura de la nevera (2 °C a 8 °C). Nunca almacenar alimentos ni bebidas en la nevera de medicamentos.'
    ] },
    { t: 'h2', texto: '2.4 Dispensación segura y devoluciones' },
    { t: 'p', texto: 'Al dispensar, el Director Técnico o auxiliar verifica la prescripción médica (cuando aplique, especialmente antibióticos y medicamentos bajo fórmula), confirma concentración, vía de administración y fecha de vencimiento, e informa al paciente sobre uso adecuado y almacenamiento en casa. No se aceptan devoluciones de medicamentos refrigerados ni con sellos violados; los vencidos se retiran de inmediato al área roja (FAR-04).' },

    ...(tieneIny ? [
      { t: 'h1', texto: '3. Proceso especial: Procedimiento de Inyectología y Glucometría', salto: true },
      { t: 'ul', items: [
        'Se presta exclusivamente bajo fórmula médica vigente (vía intramuscular) en cabina independiente, privada, con camilla, lavamanos, toallas desechables, caneca roja y guardián rígido.',
        'Jeringas y agujas son estrictamente de un solo uso; la aguja jamás se reenfundará y se descarta de inmediato en el guardián cortopunzante.',
        'Se aplica lavado higiénico de manos, uso de guantes desechables y asepsia del sitio de punción antes de cada procedimiento.'
      ] }
    ] : []),

    { t: 'h1', texto: `${tieneIny ? '4' : '3'}. Gestión de residuos (PGIRASA) y limpieza`, salto: true },
    { t: 'p', texto: `Los medicamentos vencidos, parcialmente consumidos y residuos peligrosos nunca se desechan en la basura ordinaria. Se segregan en bolsa roja (biosanitarios), guardián rígido (cortopunzantes) y contenedor de fármacos vencidos para entrega al gestor autorizado (${d.gestorResiduos || 'gestor ambiental autorizado / punto azul'}), registrando cada entrega en FAR-06.` },
    { t: 'tabla', cols: [{ titulo: 'Código', ancho: 0.12, align: 'center' }, { titulo: 'Planilla / Formato de control', ancho: 0.58 }, { titulo: 'Frecuencia', ancho: 0.3 }],
      filas: REGISTROS.map((r) => [{ texto: r.codigo, bold: true }, r.titulo, r.frecuencia]) },
    { t: 'firmas', items: [`${d.propietario}\nPropietario / Representante Legal`, `${d.encargado}\nDirector Técnico (${d.cargoDirector})`] },
  ];
}

function cronogramas(d) {
  const ini = F.fecha(d.inicio);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + i, 1)));
  const marca = (ms) => meses.map((_, i) => (ms.includes(i) ? 'X' : ''));
  const cada = (n) => Array.from({ length: 12 }, (_, i) => i).filter((i) => i % n === 0);
  const actividades = [
    ['Registro diario AM/PM de temperatura ambiente, humedad y nevera (FAR-01/02)', cada(1)],
    ['Actas de recepción técnica de pedidos (FAR-03)', cada(1)],
    ['Revisión mensual de fechas de vencimiento / semaforización FEFO (FAR-04)', cada(1)],
    ['Limpieza profunda de estanterías, áreas y nevera (FAR-05)', cada(1)],
    ['Registro RH1 y entrega de residuos peligrosos / vencidos (FAR-06)', cada(1)],
    ['Control de plagas y fumigación preventiva con empresa autorizada', cada(6)],
    ['Calibración anual de termohigrómetros y termómetro de nevera', [0]],
    ['Revisión y actualización anual del Manual de Procesos Res. 1403', [11]],
  ];
  return [
    { t: 'portada', kicker: `CRONOGRAMA FARMACÉUTICO · ${VERSION}`, titulo: d.nombre, subtitulo: 'Cronograma anual de actividades de calidad, control ambiental y saneamiento', campos: [['NIT / C.C.', d.nit], ['Director Técnico', d.encargado], ['Desde', F.larga(ini)]] },
    { t: 'h1', texto: 'Cronograma anual de actividades (12 meses)', salto: true },
    { t: 'tabla', size: 6.8, cols: [{ titulo: 'Actividad', ancho: 0.34 }, ...meses.map((m) => ({ titulo: `${F.MESES[m.getUTCMonth()].slice(0, 3)}\n${m.getUTCFullYear()}`, ancho: 0.055, align: 'center' }))],
      filas: actividades.map(([a, ms]) => [a, ...marca(ms)]) },
    { t: 'firmas', items: [`${d.encargado}\nDirector Técnico`] },
  ];
}

function checklist(d, plan) {
  const docs = [
    'Manual de Procesos y Procedimientos Res. 1403 firmado por el Director Técnico (PDF + Word editable)',
    'Cronograma anual de calidad, calibración y saneamiento',
    'Planillas FAR-01 a FAR-06 diligenciadas al día (ambiente, nevera 2–8 °C, recepción técnica, FEFO, limpieza y RH1)',
    '6 Carteles normativos pegados en las áreas delimitadas de la droguería',
  ];
  const ext = [
    ['Credencial / Resolución del Director Técnico', 'Secretaría de Salud / Colegio Nacional de Químicos / Regente', 'Permanente y visible', `${d.encargado} (${d.cargoDirector}).`],
    ['Certificado de calibración de termohigrómetros', 'Laboratorio metrológico acreditado ONAC', 'Anual', 'Vigente para el termohigrómetro de ambiente y el de nevera.'],
    ['Contrato y manifiestos de gestor de residuos peligrosos', 'Gestor ambiental autorizado (PGIRASA)', 'Mensual / según generación', 'Para bolsa roja, medicamentos vencidos y guardián (si hay inyectología).'],
    ['Certificado de fumigación y control de plagas', 'Empresa con concepto sanitario vigente', 'Cada 6 meses', 'Fecha, áreas tratadas y producto usado.'],
    ['Facturas de proveedores con registro INVIMA', 'Depósitos / Cooperativas autorizadas', 'Cada pedido', 'Archivadas junto al Acta de Recepción Técnica FAR-03.'],
  ];
  return [
    { t: 'portada', kicker: 'CARPETA PARA VISITA IVC · SECRETARÍA DE SALUD', titulo: d.nombre, subtitulo: 'Lista de verificación para establecimientos farmacéuticos minoristas (Res. 1403 de 2007)', campos: [['NIT / C.C.', d.nit], ['Ciudad', d.ciudad], ['Director Técnico', d.encargado]],
      pie: 'Importante: este paquete entrega el Manual de Procesos, carteles y planillas. Los certificados externos (calibración metrológica, gestor de residuos, fumigación y credencial del Director Técnico) los expiden las entidades correspondientes.' },
    { t: 'h1', texto: '1. Documentos incluidos en este paquete', salto: true },
    { t: 'tabla', cols: [{ titulo: '¿Listo?', ancho: 0.12, align: 'center' }, { titulo: 'Documento', ancho: 0.88 }], filas: docs.map((x) => ['[   ]', x]) },
    { t: 'h1', texto: '2. Soportes externos que revisa la Secretaría de Salud', salto: false },
    { t: 'tabla', size: 7.6, cols: [{ titulo: '¿Listo?', ancho: 0.09, align: 'center' }, { titulo: 'Soporte / Certificado', ancho: 0.22 }, { titulo: 'Quién lo expide', ancho: 0.22 }, { titulo: 'Frecuencia', ancho: 0.17 }, { titulo: 'Detalle', ancho: 0.3 }],
      filas: ext.map((r) => ['[   ]', { texto: r[0], bold: true }, r[1], r[2], r[3]]) },
    { t: 'nota', texto: plan === 'llave'
      ? 'Tu Plan Llave en Mano incluye las planillas FAR-01 a FAR-06 de 4 meses ya diligenciadas (temperaturas ambiente 15-25 °C, humedad 45-65 %, cadena de frío 2-8 °C, limpieza y chequeo), listas para imprimir y firmar.'
      : 'Las planillas en blanco vienen personalizadas con el nombre y NIT de tu droguería para fotocopiar cada mes.' },
  ];
}

function carteles(d) {
  return [
    { titulo: 'CADENA DE FRÍO · 2 °C A 8 °C', color: '#1d4ed8', sub: 'Control Obligatorio Mañana y Tarde · Planilla FAR-02',
      lineas: [
        'Rango permitido de refrigeración: entre 2 °C y 8 °C',
        'Registra la temperatura 2 veces al día (mañana y tarde)',
        'PROHIBIDO guardar alimentos o bebidas en esta nevera',
        'Mantén la puerta cerrada y verifica el termómetro digital',
        'Si sale de rango: activa plan de contingencia con pilas refrigerantes'
      ],
      pie: `${d.nombre} · Resolución 1403 de 2007` },
    { titulo: 'CONDICIONES AMBIENTALES', color: '#0e7490', sub: 'Control Diario Mañana y Tarde · Planilla FAR-01',
      lineas: [
        'Temperatura ambiente controlada: 15 °C a 25 °C (máx. 30 °C según zona)',
        'Humedad relativa permitida: 40 % a 70 %',
        'Registra la lectura del termohigrómetro calibrado AM y PM',
        'Protege los medicamentos de la luz solar directa y la humedad',
        'Aplica rotación estricta FEFO (primero en vencer, primero en salir)'
      ],
      pie: `${d.nombre} · NIT/C.C. ${d.nit}` },
    { titulo: 'ÁREAS DELIMITADAS · RES. 1403', color: '#0f766e', sub: 'Señalización Obligatoria del Servicio Farmacéutico',
      lineas: [
        'RECEPCIÓN TÉCNICA: inspección física de pedidos y facturas',
        'CUARENTENA (Naranja): productos en revisión o sin acta aprobada',
        'ALMACENAMIENTO: estanterías limpias a 15 cm del piso (FEFO)',
        'AVERIADOS Y VENCIDOS (Rojo): retiro inmediato, prohibida su venta',
        'DISPENSACIÓN: atención segura y verificación de fórmula médica'
      ],
      pie: `${d.nombre} · Director Técnico: ${d.encargado}` },
    { titulo: 'SEPARACIÓN DE RESIDUOS (PGIRASA)', color: '#991b1b', sub: 'Servicio Farmacéutico · Decreto 351 de 2014 y Res. 2184 de 2019', residuosBio: true },
    { titulo: 'LÁVATE LAS MANOS', color: '#0369a1', sub: 'Antes de dispensar y antes/después de cualquier procedimiento',
      lineas: ['1. Moja tus manos con agua potable', '2. Aplica jabón líquido antibacterial', '3. Frota palmas, dorso, uñas y entre dedos (20 segundos)', '4. Enjuaga con abundante agua', '5. Seca con toalla de papel desechable', '6. Cierra la llave con la toalla'],
      pie: d.nombre },
    { titulo: 'DIRECCIÓN TÉCNICA · RES. 1403', color: '#1e3a8a', sub: 'Establecimiento Farmacéutico Minorista',
      lineas: [
        `Establecimiento: ${d.nombre}`,
        `NIT / C.C.: ${d.nit}`,
        `Director Técnico: ${d.encargado}`,
        `Cargo: ${d.cargoDirector}${d.registroDirector ? ` · Reg. ${d.registroDirector}` : ''}`,
        'Venta de antibióticos y medicamentos bajo prescripción únicamente con fórmula médica'
      ],
      pie: `${d.direccion}, ${d.ciudad}` },
  ];
}

module.exports = { VERSION, REGISTROS, CHEQUEO, campos, nombreTipo, manual, cronogramas, checklist, carteles };
