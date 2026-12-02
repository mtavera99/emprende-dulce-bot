// ============================================================================
// Contenido del Kit de Bioseguridad, Esterilización y PGIRASA para Odontología
// Resolución 3100 de 2019 (Habilitación REPS) y Decreto 351 de 2014 (PGIRASA)
// ============================================================================
const { TIPOS, AREAS } = require('./datos');
const F = require('../sanidad/fechas');

const VERSION = 'Versión 2026-2027';

const REGISTROS = [
  { id: 'autoclave', codigo: 'ODO-01', titulo: 'Control diario de ciclos de Autoclave y Testigo Químico', frecuencia: 'Diaria (por ciclo)' },
  { id: 'biologico', codigo: 'ODO-02', titulo: 'Control semanal de Indicadores Biológicos (Esporas) y Mantenimiento', frecuencia: 'Semanal' },
  { id: 'limpieza', codigo: 'ODO-03', titulo: 'Limpieza y Desinfección de Unidad Odontológica y Áreas Clínicas', frecuencia: 'Entre pacientes y diaria' },
  { id: 'residuos', codigo: 'ODO-04', titulo: 'Registro RH1 de Residuos Peligrosos (PGIRASA: Roja, Guardián, Plomo)', frecuencia: 'Diaria / por recolección' },
  { id: 'ambiente', codigo: 'ODO-05', titulo: 'Control de Temperatura, Humedad e Insumos Odontológicos (INVIMA)', frecuencia: 'Diaria / mensual' },
  { id: 'chequeo', codigo: 'ODO-06', titulo: 'Lista de Chequeo de Autoevaluación Res. 3100 de 2019', frecuencia: 'Mensual' },
];

const CHEQUEO = [
  'Manual de Bioseguridad, Esterilización y PGIRASA (Res. 3100/2019) impreso, actualizado y firmado',
  'Flujo unidireccional en esterilización: zona sucia (lavado enzimático) → limpia (empaque) → estéril (almacenamiento cerrado)',
  'Planilla ODO-01 de ciclos de autoclave (temperatura, presión, tiempo y testigo químico) diligenciada al día',
  'Pruebas semanales de indicador biológico (esporas) registradas en ODO-02 con resultado negativo y soporte de laboratorio/incubadora',
  'Instrumental crítico y semicrítico empacado en bolsa grado médico rotulada con fecha de esterilización y vencimiento',
  'Unidad odontológica, piezas de mano, escupidera y lámparas limpiadas y desinfectadas entre cada paciente (ODO-03)',
  'Personal clínico con EPP completo (bata antifluidos, gorro, careta/gafas, tapabocas, guantes) y lavado clínico de manos',
  'Guardián rígido rotulado (agujas, carpules, bisturíes, limas endodoncia) sin superar 3/4 de capacidad y caneca roja con pedal',
  'Contrato vigente y manifiestos de recolección con gestor ambiental autorizado (PGIRASA) + RH1 al día (ODO-04)',
  'Insumos odontológicos y anestésicos con registro sanitario INVIMA vigente y control de temperatura/humedad (ODO-05)',
];

const nombreTipo = (d) => (TIPOS[d.tipo] || TIPOS.otro).nombre;

function campos(d) {
  return [
    ['Nombre del consultorio / clínica', d.nombre], ...(d.razonSocial ? [['Razón social', d.razonSocial]] : []),
    ['NIT o cédula', d.nit], ['Código Habilitación REPS', d.reps || 'En trámite'],
    ['Dirección', d.direccion], ['Ciudad o municipio', `${d.ciudad}${d.departamento ? `, ${d.departamento}` : ''}`],
    ['Teléfono', d.telefono], ...(d.correo ? [['Correo', d.correo]] : []),
    ['Tipo de prestador', nombreTipo(d)], ['Unidades odontológicas', String(d.unidades || 1)],
    ['Odontólogo(a) responsable', `${d.encargado}${d.tarjetaProfesional ? ` · T.P. ${d.tarjetaProfesional}` : ''}`],
    ...(d.horario ? [['Horario de atención', d.horario]] : []),
  ];
}

function manual(d) {
  const ini = F.fecha(d.inicio);
  return [
    {
      t: 'portada', kicker: `MANUAL DE BIOSEGURIDAD, ESTERILIZACIÓN Y PGIRASA · RES. 3100 · ${VERSION}`, titulo: d.nombre,
      subtitulo: 'Documentación de Bioseguridad, Central de Esterilización y Gestión Integral de Residuos (PGIRASA) para Consultorios Odontológicos conforme a la Resolución 3100 de 2019 y Decreto 351 de 2014 (Colombia)',
      campos: campos(d),
      pie: `Vigencia desde ${F.larga(ini)}. Este manual y sus registros ODO-01 a ODO-06 deben permanecer disponibles para las visitas de verificación de condiciones de habilitación de la Secretaría de Salud.`
    },
    { t: 'h1', texto: '1. Objetivo, alcance y marco normativo clínico', salto: true },
    { t: 'p', texto: `El presente Manual establece los protocolos obligatorios de bioseguridad, limpieza, desinfección, esterilización de instrumental y gestión de residuos generados en la atención en salud oral (PGIRASA) aplicables a ${d.nombre} (${nombreTipo(d)}), ubicado en ${d.direccion}, ${d.ciudad}, con el propósito de prevenir infecciones asociadas a la atención en salud (IAAS) y garantizar el cumplimiento de los estándares de habilitación.` },
    { t: 'ul', items: [
      'Resolución 3100 de 2019 (MinSalud): define los procedimientos y condiciones de inscripción de prestadores y habilitación de servicios de salud (estándares de infraestructura, dotación, procesos prioritarios e historia clínica).',
      'Decreto 351 de 2014 (compilado en Decreto 780 de 2016) y Resolución 1164 de 2002 / Res. 591 de 2024: Gestión Integral de Residuos Generados en la Atención en Salud y Otras Actividades (PGIRASA).',
      'Manual de Buenas Prácticas de Esterilización para Prestadores de Servicios de Salud (MinSalud) y Clasificación de Spaulding.'
    ] },
    { t: 'p', texto: `Áreas activas: ${(d.areas || []).map((a) => AREAS[a] || a).join(', ')}. Equipo clínico: ${(d.personal || [d.encargado]).join(', ')}. Autoclaves registrados: ${(d.autoclaves || []).join(', ')}.` },

    { t: 'h1', texto: '2. Clasificación de Spaulding y Central de Esterilización', salto: true },
    { t: 'tabla', size: 7.8, cols: [{ titulo: 'Categoría', ancho: 0.16 }, { titulo: 'Instrumental odontológico', ancho: 0.34 }, { titulo: 'Proceso obligatorio', ancho: 0.5 }],
      filas: [
        [{ texto: 'CRÍTICO', bold: true }, 'Fórceps, elevadores, fresas quirúrgicas, curetas, limas de endodoncia, bisturíes, sondas periodontales.', 'Lavado enzimático + secado + empaque grado médico con testigo químico + ESTERILIZACIÓN EN AUTOCLAVE (121 °C / 134 °C).'],
        [{ texto: 'SEMICRÍTICO', bold: true }, 'Espejos bucales, piezas de mano de alta/baja, cubetas metálicas, pinzas algodoneras, condensadores.', 'Lavado enzimático + ESTERILIZACIÓN EN AUTOCLAVE entre cada paciente (piezas de mano lubricadas y esterilizadas).'],
        [{ texto: 'NO CRÍTICO', bold: true }, 'Lámpara de fotocurado, unidad odontológica, brazo de RX, mangueras, mesones.', 'Limpieza y desinfección de nivel intermedio (amonio cuaternario de 5ª generación o alcohol al 70 % / barreras desechables) entre pacientes.'],
      ] },
    { t: 'h2', texto: '2.1 Flujo unidireccional de esterilización y controles (ODO-01 y ODO-02)' },
    { t: 'ul', items: [
      '1. Zona sucia: inmersión inmediata en detergente enzimático, cepillado bajo nivel del agua usando guantes de nitrilo gruesos, enjuague y secado completo.',
      '2. Zona limpia: inspección visual con lupa, empaque individual o por kit en bolsa papel-plástico grado médico, sellado y rotulado (fecha de esterilización, fecha de vencimiento, n.° de lote/ciclo).',
      '3. Ciclo de Autoclave (ODO-01): verificar temperatura (121 °C a 15-20 PSI por 20-30 min, o 134 °C a 30 PSI por 4-10 min según fabricante) y viraje del indicador químico en cada paquete.',
      '4. Control Biológico (ODO-02): realizar prueba semanal con indicador biológico de esporas (Geobacillus stearothermophilus) y registrar resultado negativo en ODO-02.'
    ] },

    { t: 'h1', texto: '3. Limpieza de unidad odontológica, EPP y accidente biológico', salto: true },
    { t: 'ul', items: [
      'Entre pacientes (ODO-03): purgar líneas de agua de piezas de mano 20–30 segundos, retirar barreras desechables, limpiar y desinfectar sillón, brazos, lámpara, escupidera y bandeja auxiliar.',
      'EPP obligatorio: bata antifluidos manga larga, tapabocas quirúrgico o N95 en procedimientos con aerosoles, gafas o careta facial, gorro desechable, guantes de examen o estériles por paciente y calzado cerrado.',
      'Accidente con riesgo biológico (pinchazo o salpicadura): 1) Retirar guantes y lavar con agua y jabón 3–5 min (mucosas solo con agua/solución salina); 2) Reportar de inmediato a la ARL y acudir a urgencias en menos de 2 horas para valoración y profilaxis post-exposición.'
    ] },

    { t: 'h1', texto: '4. Plan de Gestión Integral de Residuos — PGIRASA (ODO-04)', salto: true },
    { t: 'tabla', size: 7.8, cols: [{ titulo: 'Recipiente / Color', ancho: 0.22 }, { titulo: 'Clasificación', ancho: 0.22 }, { titulo: 'Residuos odontológicos', ancho: 0.56 }],
      filas: [
        [{ texto: 'BOLSA Y CANECA ROJA', bold: true }, 'Biosanitarios', 'Guantes, tapabocas, gasas, algodones, eyectores, baberos, barreras plásticas y elementos contaminados con saliva o sangre.'],
        [{ texto: 'GUARDIÁN RÍGIDO ROJO', bold: true }, 'Cortopunzantes', 'Agujas de anestesia, carpules de vidrio, hojas de bisturí, limas de endodoncia, fresas rotas, alambres de ortodoncia. Sellar al 3/4.'],
        [{ texto: 'CONTENEDOR QUÍMICOS', bold: true }, 'Químicos / Metales pesados', 'Láminas de plomo de radiografías periapicales, restos de amalgama, revelador/fijador (si aplica) y anestésicos vencidos.'],
        [{ texto: 'BOLSA BLANCA / NEGRA', bold: true }, 'Aprovechables / Ordinarios', 'Blanca: cartón, papel y envases limpios secos. Negra: toallas de secado de manos, servilletas y barrido de recepción.'],
      ] },
    { t: 'p', texto: `Gestor ambiental autorizado: ${d.gestorResiduos || 'Por registrar (anexar contrato vigente y manifiestos de recolección)'}. Todo pesaje y entrega queda consignado en el Formato RH1 (ODO-04).` },

    { t: 'h1', texto: '5. Control de registros y aprobación', salto: false },
    { t: 'tabla', cols: [{ titulo: 'Código', ancho: 0.12, align: 'center' }, { titulo: 'Formato de control clínico', ancho: 0.58 }, { titulo: 'Frecuencia', ancho: 0.3 }],
      filas: REGISTROS.map((r) => [{ texto: r.codigo, bold: true }, r.titulo, r.frecuencia]) },
    { t: 'firmas', items: [`${d.propietario}\nPropietario / Representante Legal`, `${d.encargado}\nOdontólogo(a) Responsable${d.tarjetaProfesional ? ` · T.P. ${d.tarjetaProfesional}` : ''}`] },
  ];
}

function cronogramas(d) {
  const ini = F.fecha(d.inicio);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + i, 1)));
  const marca = (ms) => meses.map((_, i) => (ms.includes(i) ? 'X' : ''));
  const cada = (n) => Array.from({ length: 12 }, (_, i) => i).filter((i) => i % n === 0);
  const actividades = [
    ['Control diario de ciclos de autoclave y testigos químicos (ODO-01)', cada(1)],
    ['Prueba semanal de indicador biológico de esporas (ODO-02)', cada(1)],
    ['Limpieza y desinfección de unidad odontológica y áreas (ODO-03)', cada(1)],
    ['Registro RH1 y entrega de bolsa roja, guardián y químicos al gestor (ODO-04)', cada(1)],
    ['Control de temperatura, humedad y vencimientos INVIMA (ODO-05)', cada(1)],
    ['Autoevaluación mensual de estándares Res. 3100 (ODO-06)', cada(1)],
    ['Mantenimiento preventivo y calibración de autoclave y unidades', [0, 6]],
    ['Fumigación y control preventivo de plagas', [0, 6]],
    ['Revisión anual del Manual de Bioseguridad, Esterilización y PGIRASA', [11]],
  ];
  return [
    { t: 'portada', kicker: `CRONOGRAMA CLÍNICO ODONTOLÓGICO · ${VERSION}`, titulo: d.nombre, subtitulo: 'Plan anual de bioseguridad, esterilización, calibración y PGIRASA', campos: [['NIT / C.C.', d.nit], ['REPS', d.reps], ['Responsable', d.encargado], ['Desde', F.larga(ini)]] },
    { t: 'h1', texto: 'Cronograma anual de actividades (12 meses)', salto: true },
    { t: 'tabla', size: 6.8, cols: [{ titulo: 'Actividad', ancho: 0.34 }, ...meses.map((m) => ({ titulo: `${F.MESES[m.getUTCMonth()].slice(0, 3)}\n${m.getUTCFullYear()}`, ancho: 0.055, align: 'center' }))],
      filas: actividades.map(([a, ms]) => [a, ...marca(ms)]) },
    { t: 'firmas', items: [`${d.encargado}\nOdontólogo(a) Responsable`] },
  ];
}

function checklist(d, plan) {
  const docs = [
    'Manual de Bioseguridad, Esterilización y PGIRASA Res. 3100 firmado (PDF + Word editable)',
    'Cronograma anual de esterilización, mantenimiento y PGIRASA',
    'Planillas ODO-01 a ODO-06 diligenciadas al día (Autoclave, Esporas, Unidad Dental, RH1, Temp/HR y Chequeo)',
    '6 Carteles clínicos normativos visibles en consultorio y central de esterilización',
  ];
  const ext = [
    ['Inscripción / Distintivo de Habilitación REPS', 'Secretaría de Salud Departamental / Distrital', 'Vigente (autoevaluación anual)', `Código REPS: ${d.reps}.`],
    ['Título y Tarjeta Profesional + Esquema Hepatitis B', 'Universidad / MinSalud / IPS', 'Permanente', `${d.encargado} y auxiliares de salud oral.`],
    ['Calibración y mantenimiento de autoclave y equipos biomédicos', 'Ingeniero biomédico con registro INVIMA', 'Semestral / Anual', 'Hojas de vida de equipos y certificados de calibración.'],
    ['Contrato y manifiestos de gestor PGIRASA', 'Gestor ambiental autorizado', 'Mensual / Quincenal', 'Recolección de bolsa roja, guardián, amalgamas y plomo RX.'],
    ['Licencia de práctica médica / radioprotección (si hay RX)', 'Secretaría de Salud', 'Según vigencia', 'Aplica únicamente si el consultorio cuenta con equipo de Rayos X.'],
  ];
  return [
    { t: 'portada', kicker: 'CARPETA DE VERIFICACIÓN · RESOLUCIÓN 3100 DE 2019', titulo: d.nombre, subtitulo: 'Lista de documentos del paquete y soportes externos para habilitación de consultorios odontológicos', campos: [['NIT / C.C.', d.nit], ['REPS', d.reps], ['Ciudad', d.ciudad], ['Responsable', d.encargado]],
      pie: 'Importante: este paquete entrega la documentación base personalizable de bioseguridad, esterilización y PGIRASA (PDF y Word), carteles y planillas. Los trámites en el REPS, calibraciones biomédicas y contratos de gestor ambiental se gestionan con las entidades autorizadas.' },
    { t: 'h1', texto: '1. Documentos incluidos en este paquete', salto: true },
    { t: 'tabla', cols: [{ titulo: '¿Listo?', ancho: 0.12, align: 'center' }, { titulo: 'Documento', ancho: 0.88 }], filas: docs.map((x) => ['[   ]', x]) },
    { t: 'h1', texto: '2. Soportes externos que debes anexar a tu carpeta', salto: false },
    { t: 'tabla', size: 7.6, cols: [{ titulo: '¿Listo?', ancho: 0.09, align: 'center' }, { titulo: 'Soporte / Certificado', ancho: 0.22 }, { titulo: 'Quién lo expide', ancho: 0.22 }, { titulo: 'Frecuencia', ancho: 0.17 }, { titulo: 'Detalle', ancho: 0.3 }],
      filas: ext.map((r) => ['[   ]', { texto: r[0], bold: true }, r[1], r[2], r[3]]) },
    { t: 'nota', texto: plan === 'llave'
      ? 'Tu Plan Llave en Mano incluye las planillas ODO-01 a ODO-06 de 4 meses ya diligenciadas (ciclos de autoclave 121/134 °C, controles biológicos semanales, limpieza de unidad, RH1 y chequeo), listas para imprimir y firmar.'
      : 'Las planillas en blanco vienen personalizadas con el nombre, NIT y REPS de tu consultorio para fotocopiar cada mes.' },
  ];
}

function carteles(d) {
  return [
    { titulo: 'LAVADO CLÍNICO DE MANOS', color: '#0e7490', sub: '5 Momentos OMS · Antes y después de cada paciente',
      lineas: ['1. Antes de tocar al paciente', '2. Antes de realizar una tarea limpia o aséptica', '3. Después del riesgo de exposición a fluidos', '4. Después de tocar al paciente', '5. Después del contacto con el entorno del paciente', 'Duración mínima: 40–60 s con agua y jabón antiséptico'],
      pie: `${d.nombre} · Resolución 3100 de 2019` },
    { titulo: 'RUTA DE ESTERILIZACIÓN', color: '#1e3a8a', sub: 'Flujo Unidireccional Obligatorio · Central de Esterilización',
      lineas: ['1. ZONA SUCIA: prelavado en jabón enzimático, cepillado y secado', '2. ZONA LIMPIA: inspección, empaque grado médico y rotulado', '3. AUTOCLAVE: 121 °C o 134 °C · verificar testigo químico (ODO-01)', '4. CONTROL BIOLÓGICO: prueba semanal de esporas (ODO-02)', '5. ZONA ESTÉRIL: almacenamiento en vitrina cerrada y limpia'],
      pie: `${d.nombre} · REPS: ${d.reps}` },
    { titulo: 'SEPARACIÓN DE RESIDUOS (PGIRASA)', color: '#991b1b', sub: 'Consultorio Odontológico · Decreto 351 de 2014', residuosBio: true },
    { titulo: 'USO OBLIGATORIO DE EPP CLÍNICO', color: '#0f766e', sub: 'Precauciones Universales en Salud Oral',
      lineas: ['Bata antifluidos manga larga exclusiva de consultorio', 'Tapabocas quirúrgico o N95 en procedimientos con aerosoles', 'Gafas de protección o careta facial completa', 'Gorro desechable y guantes nuevos por cada paciente', 'Calzado cerrado lavable y uñas cortas sin esmalte'],
      pie: d.nombre },
    { titulo: 'LIMPIEZA ENTRE PACIENTES', color: '#0369a1', sub: 'Unidad Odontológica y Superficies Clínicas · ODO-03',
      lineas: ['1. Purga las líneas de agua y succión 20–30 segundos', '2. Retira y desecha barreras plásticas en bolsa roja', '3. Limpia y desinfecta sillón, lámpara, bandeja y escupidera', '4. Esteriliza piezas de mano e instrumental crítico/semicrítico', '5. Coloca barreras limpias antes del siguiente paciente'],
      pie: `${d.nombre} · NIT/C.C. ${d.nit}` },
    { titulo: 'ACCIDENTE BIOLÓGICO', color: '#b91c1c', sub: 'Protocolo Inmediato ante Pinchazo o Salpicadura',
      lineas: ['1. Suspende el procedimiento y retira los guantes', '2. Lava la herida 3–5 min con agua y jabón (no exprimas)', '3. Si fue en ojos o mucosas, irriga con solución salina 10 min', '4. Reporta de inmediato a la ARL y al odontólogo responsable', '5. Acude a urgencias en menos de 2 horas (profilaxis PEP)'],
      pie: `${d.nombre} · Responsable: ${d.encargado}` },
  ];
}

module.exports = { VERSION, REGISTROS, CHEQUEO, campos, nombreTipo, manual, cronogramas, checklist, carteles };
