// ============================================================================
// Contenido del Manual de Bioseguridad y PGIRH (Resolución 2827 de 2006 y 2117 de 2010)
// Peluquerías, Barberías, Spa de Uñas y Estéticas en Colombia
// ============================================================================
const { TIPOS, AREAS } = require('./datos');
const F = require('../sanidad/fechas');

const VERSION = 'Versión 2026-2027';

const SOLUCIONES = [
  { id: 'herramientas', ppm: 500, uso: 'Superficies no metálicas, peines, cepillos y contenedores (o amonio cuaternario según etiqueta)', tiempo: '10 a 15 minutos, enjuagar y secar' },
  { id: 'superficies', ppm: 500, uso: 'Mesas de manicure, sillones, lavacabezas, camillas y mostradores', tiempo: '10 minutos con paño limpio' },
  { id: 'pisos', ppm: 1000, uso: 'Pisos, paredes lavables, puertas y zona de espera', tiempo: '10 minutos' },
  { id: 'banos', ppm: 5000, uso: 'Derrames de fluidos biológicos, baños, canecas rojas y sifones', tiempo: '20 minutos antes de retirar' },
];

const mlPorLitro = (ppm, c) => Math.round((ppm / (c * 10)) * 10) / 10;
const fmt = (n) => String(n).replace('.', ',');

const REGISTROS = [
  { id: 'esterilizacion', codigo: 'BIO-01', titulo: 'Control diario de esterilización y desinfección de herramientas', frecuencia: 'Diaria (por ciclo / jornada)' },
  { id: 'limpieza', codigo: 'BIO-02', titulo: 'Limpieza y desinfección de puestos, áreas y baños', frecuencia: 'Diaria y semanal' },
  { id: 'residuos', codigo: 'BIO-03', titulo: 'Registro RH1 de residuos peligrosos (Bolsa Roja y Guardián)', frecuencia: 'Diaria / por recolección' },
  { id: 'lenceria', codigo: 'BIO-04', titulo: 'Control de lavado y cambio de toallas, capas y lencería', frecuencia: 'Diaria' },
  { id: 'soluciones', codigo: 'BIO-05', titulo: 'Preparación de soluciones desinfectantes y control de insumos', frecuencia: 'Diaria / semanal' },
  { id: 'chequeo', codigo: 'BIO-06', titulo: 'Lista de chequeo de autoevaluación de bioseguridad', frecuencia: 'Mensual' },
];

const CHEQUEO = [
  'Manual de Bioseguridad y PGIRH disponible, actualizado y conocido por todo el personal',
  'Herramientas metálicas (tijeras, alicates, cuchillas) lavadas, desinfectadas y esterilizadas entre clientes',
  'Cuchillas de afeitar de un solo uso desechadas de inmediato en el guardián rígido',
  'Guardián cortopunzante rotulado, ubicado en soporte seguro y sin superar las 3/4 partes de su capacidad',
  'Caneca roja con tapa y pedal para residuos biosanitarios (guantes, algodones, tapabocas, gasas)',
  'Contrato vigente y certificados de recolección con gestor autorizado de residuos peligrosos',
  'Todo el personal usa EPP (uniforme/bata antifluidos, tapabocas, guantes, calzado cerrado)',
  'Lavamanos dotado con jabón líquido antibacterial, toallas desechables y cartel de lavado de manos',
  'Toallas y capas limpias almacenadas en lugar cerrado y separadas de la ropa sucia',
  'Desinfectantes e insumos cosméticos con registro/notificación INVIMA y fechas de vencimiento vigentes',
  'Planillas BIO-01 a BIO-06 diligenciadas al día y firmadas por el responsable',
  'Carteles normativos visibles: lavado de manos, código de colores PGIRH, esterilización y EPP',
];

const ITEMS = [
  { id: 'tijeras', nombre: 'Tijeras, navajas porta-cuchilla y peines', frec: 'Después de cada cliente', diaria: true,
    pasos: 'Retira el cabello con cepillo. Lava con agua y jabón enzimático o detergente neutro. Enjuaga y seca bien. Desinfecta por inmersión en solución desinfectante (glutaraldehído/amonio cuaternario según etiqueta) o esteriliza en calor seco/autoclave/UV y guarda en recipiente cerrado limpio.' },
  { id: 'maquinas', nombre: 'Máquinas de corte, patilleras y guías', frec: 'Después de cada cliente', diaria: true,
    pasos: 'Apaga y retira el cabello con brocha limpia. Aplica spray desinfectante bactericida/virucida específico para cuchillas dejando actuar el tiempo del fabricante. Las guías plásticas se lavan con detergente y se sumergen en desinfectante.' },
  { id: 'alicates', nombre: 'Alicates, cortacutículas, empujadores y limas', frec: 'Después de cada cliente', diaria: true, si: (d) => ['unas', 'peluqueria', 'integral'].includes(d.tipo) || (d.areas || []).includes('unas'),
    pasos: 'Lava con jabón enzimático y cepillo bajo chorro de agua. Enjuaga y seca. Esteriliza las piezas metálicas en calor seco o autoclave (o desinfección de alto nivel en glutaraldehído al 2%). Las limas de cartón y palitos de naranjo son de un solo uso.' },
  { id: 'puestos', nombre: 'Sillones, mesas de manicure, espejos y carros auxiliares', frec: 'Después de cada cliente y al cierre', diaria: true,
    pasos: 'Retira restos de cabello o polvo de uñas. Limpia con paño y detergente neutro, luego desinfecta con solución de 500 ppm o amonio cuaternario y deja secar.' },
  { id: 'lavacabezas', nombre: 'Lavacabezas y pocetas de esterilización', frec: 'Al final de cada jornada', diaria: true, si: (d) => (d.areas || []).includes('lavado') || (d.areas || []).includes('esterilizacion'),
    pasos: 'Retira cabellos de la rejilla. Lava con detergente, enjuaga y aplica solución desinfectante de 500 ppm.' },
  { id: 'pisos', nombre: 'Pisos y zonas de circulación', frec: 'Barrido entre clientes; lavado al cierre', diaria: true,
    pasos: 'Barre el cabello de inmediato después de cada servicio (en húmedo o con escoba exclusiva). Al cierre trapea con detergente y desinfecta con solución de 1000 ppm.' },
  { id: 'banos', nombre: 'Baños y lavamanos', frec: 'Diaria y según necesidad', diaria: true,
    pasos: 'Con guantes exclusivos para baño, lava sanitario, lavamanos y piso con detergente, aplica solución desinfectante y repone jabón líquido y toallas de papel.' },
  { id: 'canecas', nombre: 'Canecas de residuos (roja, blanca y negra)', frec: 'Exterior a diario; lavado interior semanal', diaria: false, cada: 'semanal',
    pasos: 'Con guantes gruesos y tapabocas, lava con detergente y desinfecta con solución de 1000 ppm (5000 ppm si hubo derrame biológico). Deja secar boca abajo antes de colocar bolsa nueva.' },
  { id: 'paredes', nombre: 'Paredes, vitrinas, puertas y estanterías', frec: 'Semanal', diaria: false, cada: 'semanal',
    pasos: 'Retira polvo y residuos cosméticos de arriba hacia abajo, limpia con detergente y aplica solución desinfectante.' },
  { id: 'techos', nombre: 'Techos, lámparas y ventilación', frec: 'Mensual', diaria: false, cada: 'mensual',
    pasos: 'Cubre los puestos y equipos. Limpia polvo de lámparas apagadas, rejillas y ventiladores.' },
];

const items = (d) => ITEMS.filter((it) => !it.si || it.si(d));
const nombreTipo = (d) => (TIPOS[d.tipo] || TIPOS.otro).nombre;

function campos(d) {
  return [
    ['Nombre del establecimiento', d.nombre], ...(d.razonSocial ? [['Razón social', d.razonSocial]] : []), ['NIT o cédula', d.nit],
    ['Dirección', d.direccion], ['Ciudad o municipio', `${d.ciudad}${d.departamento ? `, ${d.departamento}` : ''}`], ['Teléfono', d.telefono],
    ...(d.correo ? [['Correo', d.correo]] : []), ['Tipo de establecimiento', nombreTipo(d)], ['Número de puestos', String(d.puestos || 3)],
    ['Propietario o representante', d.propietario], ['Responsable de bioseguridad', d.encargado],
    ...(d.horario ? [['Horario de atención', d.horario]] : []),
  ];
}

function manual(d) {
  const ini = F.fecha(d.inicio);
  const its = items(d);
  const c = d.hipoclorito || 5;
  return [
    {
      t: 'portada', kicker: `MANUAL DE BIOSEGURIDAD Y PGIRH · ${VERSION}`, titulo: d.nombre,
      subtitulo: 'Elaborado conforme a la Resolución 2827 de 2006, Resolución 2117 de 2010 y Decreto 351 de 2014 (Estética Ornamental y Residuos Peligrosos en Colombia)',
      campos: campos(d),
      pie: `Vigencia desde ${F.larga(ini)}. Este documento y sus planillas BIO-01 a BIO-06 deben permanecer disponibles en el establecimiento para las visitas de Inspección, Vigilancia y Control (IVC) de la Secretaría de Salud.`
    },
    { t: 'h1', texto: '1. Objetivo, alcance y marco legal', salto: true },
    { t: 'p', texto: `El presente Manual de Bioseguridad y Plan de Gestión Integral de Residuos (PGIRH) establece las medidas preventivas, protocolos de limpieza, desinfección, esterilización y manejo seguro de residuos aplicables a ${d.nombre} (${nombreTipo(d)}), ubicado en ${d.direccion}, ${d.ciudad}, con el fin de proteger la salud de los usuarios, el personal y el medio ambiente frente a riesgos biológicos, físicos y químicos.` },
    { t: 'ul', items: [
      'Resolución 2827 de 2006 (Ministerio de la Protección Social): adopta el Manual de Bioseguridad para establecimientos que desarrollen actividades cosméticas o con fines de embellecimiento facial, capilar, corporal y ornamental.',
      'Resolución 2117 de 2010: establece los requisitos para la apertura y funcionamiento de los establecimientos que ofrecen servicio de estética ornamental (peluquerías, barberías, salas de belleza y centros de uñas).',
      'Decreto 351 de 2014 (compilado en Decreto 780 de 2016) y Resolución 1164 de 2002 / actualización PGIRASA: gestión integral de residuos generados en la atención en salud y otras actividades (estética ornamental).',
      'Resolución 2184 de 2019: código de colores unificado para separación de residuos aprovechables y no aprovechables.'
    ] },
    { t: 'h2', texto: '1.1 Áreas del establecimiento y talento humano' },
    { t: 'p', texto: `Áreas activas en ${d.nombre}: ${(d.areas || []).map((a) => AREAS[a] || a).join(', ')}.` },
    { t: 'p', texto: `Personal responsable y equipo de trabajo: ${(d.personal || [d.encargado]).join(', ')}.` },
    { t: 'p', texto: `Equipos y métodos de esterilización/desinfección disponibles: ${(d.equiposEsterilizacion || []).join(', ')}. Desinfectante principal: ${d.desinfectante}.` },

    { t: 'h1', texto: '2. Elementos de Protección Personal (EPP) y lavado de manos', salto: true },
    { t: 'p', texto: 'Todo el personal debe cumplir estrictamente con las normas de precaución universal, considerando cualquier fluido corporal o elemento cortopunzante como potencialmente infeccioso:' },
    { t: 'ul', items: [
      'Uniforme o bata antifluidos limpia de uso exclusivo dentro del local y calzado cerrado antideslizante.',
      'Tapabocas desechable (cambio mínimo cada jornada o cuando se humedezca) y gafas de protección cuando exista riesgo de salpicaduras químicas o partículas de uñas.',
      'Guantes desechables de nitrilo o látex para procedimientos con químicos (tintes, keratinas, decolorantes), manicure/pedicure, depilación y contacto con fluidos; guantes industriales gruesos para lavado de herramientas, baños y manejo de residuos.',
      'Lavado higiénico de manos con agua y jabón líquido antibacterial (mínimo 20 segundos) antes y después de cada cliente, al retirar guantes y después de ir al baño.'
    ] },

    { t: 'h1', texto: '3. Protocolos de limpieza, desinfección y esterilización', salto: true },
    { t: 'p', texto: 'Ninguna herramienta puede esterilizarse ni desinfectarse si antes no ha sido lavada para retirar cabello, grasa o materia orgánica. El flujo obligatorio es: 1) Prelavado y lavado con detergente/jabón enzimático → 2) Enjuague y secado → 3) Desinfección de alto nivel o esterilización → 4) Almacenamiento en contenedor limpio y cerrado.' },
    { t: 'tabla', cols: [{ titulo: 'Elemento / Superficie', ancho: 0.25 }, { titulo: 'Frecuencia', ancho: 0.19 }, { titulo: 'Procedimiento estándar (POES)', ancho: 0.56 }],
      filas: its.map((it) => [{ texto: it.nombre, bold: true }, it.frec, it.pasos]) },

    { t: 'h2', texto: `3.1 Preparación de soluciones de hipoclorito (concentración ${fmt(c)} %)` },
    { t: 'tabla', cols: [{ titulo: 'Uso / Área', ancho: 0.42 }, { titulo: 'Concentración', ancho: 0.14, align: 'center' }, { titulo: 'mL por 1 L agua', ancho: 0.16, align: 'center' }, { titulo: 'Tiempo de acción', ancho: 0.28 }],
      filas: SOLUCIONES.map((s) => [s.uso, `${s.ppm} ppm`, `${fmt(mlPorLitro(s.ppm, c))} mL`, s.tiempo]) },
    { t: 'nota', texto: 'Para herramientas metálicas (tijeras, alicates, cuchillas) no se recomienda inmersión prolongada en hipoclorito porque oxida el metal: utilice desinfectante de alto nivel (glutaraldehído al 2% o amonio cuaternario de 5ª generación) o esterilización en calor seco/autoclave.' },

    { t: 'h1', texto: '4. Plan de Gestión Integral de Residuos (PGIRH)', salto: true },
    { t: 'p', texto: `En ${d.nombre} los residuos se segregan en la fuente usando recipientes rígidos con tapa, pedal y rotulados según su peligrosidad:` },
    { t: 'tabla', cols: [{ titulo: 'Recipiente / Color', ancho: 0.22 }, { titulo: 'Tipo de residuo', ancho: 0.24 }, { titulo: 'Ejemplos en el salón / barbería', ancho: 0.54 }],
      filas: [
        [{ texto: 'BOLSA Y CANECA ROJA', bold: true }, 'Peligrosos biosanitarios', 'Guantes, tapabocas, algodones, gasas, palitos de madera, cera usada, toallas desechables con fluidos o sangre.'],
        [{ texto: 'GUARDIÁN RÍGIDO ROJO', bold: true }, 'Peligrosos cortopunzantes', 'Cuchillas de afeitar (un solo uso), navajas, agujas y elementos filosos. Se sella al llegar a 3/4 de capacidad o máximo 30 días.'],
        [{ texto: 'BOLSA BLANCA', bold: true }, 'Aprovechables limpios', 'Botellas plásticas vacías limpias, cartón, papel y cajas sin residuos químicos ni biológicos.'],
        [{ texto: 'BOLSA NEGRA', bold: true }, 'Ordinarios no aprovechables', 'Cabello limpio sin fluidos, servilletas sucias, papel higiénico, barrido general.'],
      ] },
    { t: 'p', texto: `Gestor autorizado de residuos peligrosos: ${d.gestorResiduos || 'Por registrar (anexar contrato y manifiestos de recolección a la carpeta)'}. Frecuencia de recolección prevista: ${d.frecuenciaRecoleccion || 'Mensual'}. Toda entrega se pesa y registra en el formato RH1 (planilla BIO-03).` },

    { t: 'h1', texto: '5. Protocolo ante accidente con elemento cortopunzante', salto: true },
    { t: 'ul', items: [
      '1. Suspenda inmediatamente el procedimiento y retire los guantes con precaución.',
      '2. Lave la herida con abundante agua y jabón líquido durante al menos 3 minutos (no exprima ni restriegue de forma agresiva).',
      '3. Desinfecte la zona con antiséptico (clorhexidina o alcohol antiséptico) y cubra con gasa estéril.',
      '4. Informe de inmediato al responsable de bioseguridad y reporte el accidente laboral a la ARL y EPS dentro de las primeras 2 horas (evaluación médica prioritaria).'
    ] },

    { t: 'h1', texto: '6. Control de registros y aprobación', salto: false },
    { t: 'tabla', cols: [{ titulo: 'Código', ancho: 0.12, align: 'center' }, { titulo: 'Nombre del registro', ancho: 0.58 }, { titulo: 'Frecuencia', ancho: 0.3 }],
      filas: REGISTROS.map((r) => [{ texto: r.codigo, bold: true }, r.titulo, r.frecuencia]) },
    { t: 'firmas', items: [`${d.propietario}\nPropietario / Representante Legal`, `${d.encargado}\nResponsable de Bioseguridad`] },
  ];
}

function cronogramas(d) {
  const ini = F.fecha(d.inicio);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + i, 1)));
  const marca = (ms) => meses.map((_, i) => (ms.includes(i) ? 'X' : ''));
  const cada = (n) => Array.from({ length: 12 }, (_, i) => i).filter((i) => i % n === 0);
  const actividades = [
    ['Esterilización y desinfección diaria de herramientas (BIO-01)', cada(1)],
    ['Limpieza y desinfección diaria y semanal de áreas (BIO-02)', cada(1)],
    ['Registro RH1 y entrega de bolsa roja y guardián al gestor (BIO-03)', cada(1)],
    ['Revisión de fechas de vencimiento de cosméticos y desinfectantes (BIO-05)', cada(1)],
    ['Autoevaluación mensual de bioseguridad (BIO-06)', cada(1)],
    ['Mantenimiento preventivo de esterilizador / equipos eléctricos', cada(6)],
    ['Fumigación y control preventivo de plagas', cada(6)],
    ['Capacitación de refuerzo en bioseguridad y PGIRH al personal', [0, 6]],
    ['Revisión y actualización anual del Manual de Bioseguridad', [11]],
  ];
  return [
    { t: 'portada', kicker: `CRONOGRAMAS DE BIOSEGURIDAD · ${VERSION}`, titulo: d.nombre, subtitulo: 'Cronograma de limpieza, esterilización y actividades de 12 meses', campos: [['NIT o cédula', d.nit], ['Responsable', d.encargado], ['Desde', F.larga(ini)]] },
    { t: 'h1', texto: 'Cronograma de limpieza y esterilización', salto: true },
    { t: 'tabla', cols: [{ titulo: 'Herramienta / Área', ancho: 0.34 }, { titulo: 'Frecuencia', ancho: 0.38 }, { titulo: 'Registro', ancho: 0.12, align: 'center' }, { titulo: 'Responsable', ancho: 0.16 }],
      filas: items(d).map((it) => [it.nombre, it.frec, it.id === 'tijeras' || it.id === 'maquinas' || it.id === 'alicates' ? 'BIO-01' : 'BIO-02', 'Estilista / Encargado']) },
    { t: 'h1', texto: 'Cronograma anual de actividades', salto: true },
    { t: 'tabla', size: 6.8, cols: [{ titulo: 'Actividad', ancho: 0.34 }, ...meses.map((m) => ({ titulo: `${F.MESES[m.getUTCMonth()].slice(0, 3)}\n${m.getUTCFullYear()}`, ancho: 0.055, align: 'center' }))],
      filas: actividades.map(([a, ms]) => [a, ...marca(ms)]) },
    { t: 'firmas', items: [`${d.encargado}\nResponsable de Bioseguridad`] },
  ];
}

function checklist(d, plan) {
  const docs = [
    'Manual de Bioseguridad y PGIRH firmado (impreso) y copia editable en Word',
    'Cronogramas de limpieza, esterilización y actividades anuales',
    'Planillas BIO-01 a BIO-06 diligenciadas al día (esterilización, limpieza, residuos RH1, toallas, soluciones y chequeo)',
    '6 Carteles normativos pegados en zonas visibles (lavado de manos, PGIRH bolsa roja/guardián, esterilización, EPP, soluciones y accidente cortopunzante)',
  ];
  const ext = [
    ['Contrato y manifiestos de recolección de residuos peligrosos', 'Gestor ambiental autorizado (bolsa roja y guardián)', d.frecuenciaRecoleccion || 'Mensual', 'Debe acreditar la entrega y disposición final de biosanitarios y cortopunzantes.'],
    ['Certificado de curso de bioseguridad en estética ornamental', 'Entidad capacitadora / SENA / Secretaría de Salud', 'Al ingresar y actualización periódica', `Personal: ${(d.personal || [d.encargado]).join(', ')}.`],
    ['Certificado de control de plagas / fumigación', 'Empresa con concepto sanitario vigente', 'Cada 6 meses', 'Fecha, áreas tratadas, producto usado y próxima fecha.'],
    ['Esquema de vacunación (Hepatitis B y Tétanos) / examen médico', 'IPS / EPS / Médico ocupacional', 'Anual / según esquema', 'Recomendado y verificado por Secretaría de Salud para personal con riesgo cortopunzante.'],
    ['Fichas técnicas de desinfectantes y registro INVIMA de cosméticos', 'Proveedores de insumos y cosméticos', 'Al cambiar de producto', 'Verificar fechas de vencimiento y notificación sanitaria INVIMA en envases.'],
  ];
  return [
    { t: 'portada', kicker: 'CARPETA PARA LA VISITA IVC · SECRETARÍA DE SALUD', titulo: d.nombre, subtitulo: 'Lista de documentos del paquete y certificados externos que debes anexar', campos: [['NIT o cédula', d.nit], ['Ciudad', d.ciudad], ['Responsable', d.encargado]],
      pie: 'Importante: este paquete entrega toda la documentación, manuales, carteles y planillas. Los certificados externos (contrato de gestor de bolsa roja, fumigación, curso y vacunas) los expiden las entidades autorizadas.' },
    { t: 'h1', texto: '1. Documentos incluidos en este paquete', salto: true },
    { t: 'tabla', cols: [{ titulo: '¿Listo?', ancho: 0.12, align: 'center' }, { titulo: 'Documento', ancho: 0.88 }], filas: docs.map((x) => ['[   ]', x]) },
    { t: 'h1', texto: '2. Certificados externos que debes anexar a tu carpeta', salto: false },
    { t: 'tabla', size: 7.6, cols: [{ titulo: '¿Listo?', ancho: 0.09, align: 'center' }, { titulo: 'Certificado', ancho: 0.22 }, { titulo: 'Quién lo expide', ancho: 0.23 }, { titulo: 'Frecuencia', ancho: 0.16 }, { titulo: 'Qué revisa el inspector', ancho: 0.3 }],
      filas: ext.map((r) => ['[   ]', { texto: r[0], bold: true }, r[1], r[2], r[3]]) },
    { t: 'h1', texto: '3. Consejos clave el día de la inspección', salto: false },
    { t: 'ul', items: [
      'Ten la carpeta impresa a la mano en recepción y asegúrate de que todo el equipo sepa dónde está.',
      'Revisa que el guardián rígido tenga rótulo con fecha de apertura y NO supere las 3/4 partes.',
      'Mantén las toallas limpias guardadas en mueble cerrado y las sucias en caneca con tapa.',
      'No tengas productos cosméticos vencidos ni sin etiqueta/registro INVIMA en los puestos.'
    ] },
    { t: 'nota', texto: plan === 'llave'
      ? 'Tu Plan Llave en Mano ya incluye las planillas de 4 meses diligenciadas con tus fechas, equipos de esterilización, puestos y personal. Solo imprime, revisa y firma.'
      : 'Las planillas en blanco vienen personalizadas con el nombre y NIT de tu establecimiento para fotocopiar cada mes.' },
  ];
}

function carteles(d) {
  const c = d.hipoclorito || 5;
  return [
    { titulo: 'LÁVATE LAS MANOS', color: '#0e7490', sub: 'Antes y después de atender a cada cliente',
      lineas: ['1. Moja tus manos con agua limpia', '2. Aplica jabón líquido antibacterial', '3. Frota palmas, dorso y entre los dedos (20 segundos)', '4. Limpia uñas y muñecas', '5. Enjuaga con abundante agua', '6. Seca con toalla de papel desechable', '7. Cierra la llave con la misma toalla'],
      pie: `${d.nombre} · Resolución 2827 de 2006` },
    { titulo: 'SEPARACIÓN DE RESIDUOS (PGIRH)', color: '#991b1b', sub: 'Estética Ornamental · Decreto 351 de 2014 y Res. 2184 de 2019', residuosBio: true },
    { titulo: 'ESTERILIZACIÓN DE HERRAMIENTAS', color: '#581c87', sub: 'Obligatorio después de cada cliente',
      lineas: ['1. Retira cabellos y residuos visibles', '2. Lava con agua y jabón enzimático / detergente', '3. Enjuaga y seca completamente', '4. Desinfecta (inmersión) o esteriliza en equipo', '5. Guarda en recipiente limpio y cerrado', '6. Registra el ciclo en la planilla BIO-01'],
      pie: 'Cuchillas de afeitar, limas de cartón y palitos de naranjo son de UN SOLO USO' },
    { titulo: 'USO OBLIGATORIO DE EPP', color: '#1e3a8a', sub: 'Elementos de Protección Personal · Res. 2827 de 2006',
      lineas: ['Uniforme o bata antifluidos limpia', 'Tapabocas durante la atención al cliente', 'Guantes desechables para tintes, uñas y depilación', 'Guantes gruesos para lavado de herramientas y residuos', 'Calzado cerrado y antideslizante', 'Cabello recogido y uñas limpias'],
      pie: d.nombre },
    { titulo: 'SOLUCIONES DESINFECTANTES', color: '#7c2d12', sub: `Hipoclorito de sodio al ${fmt(c)} % · preparar diario · medir con jeringa`,
      tabla: SOLUCIONES.map((s) => [s.uso, `${s.ppm} ppm`, `${fmt(mlPorLitro(s.ppm, c))} mL / L`, `${fmt(Math.round(mlPorLitro(s.ppm, c) * 10))} mL / 10 L`]),
      pie: 'No mezcles hipoclorito con detergentes ni amoníaco · mantén los envases rotulados' },
    { titulo: 'ACCIDENTE CORTOPUNZANTE', color: '#b91c1c', sub: 'Qué hacer en caso de cortadura o pinchazo',
      lineas: ['1. Suspende el servicio de inmediato', '2. Lava la herida 3 minutos con agua y jabón', '3. Aplica antiséptico y cubre con gasa estéril', '4. Avisa al responsable de bioseguridad', '5. Reporta a la ARL / EPS en menos de 2 horas'],
      pie: `${d.nombre} · Responsable: ${d.encargado}` },
  ];
}

module.exports = { VERSION, SOLUCIONES, ITEMS, items, campos, nombreTipo, mlPorLitro, fmt, manual, cronogramas, checklist, carteles, REGISTROS, CHEQUEO };
