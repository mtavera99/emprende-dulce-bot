// Contenido del Kit Visita de Bomberos (Plan de Emergencias y Contingencias del establecimiento)
// Documentación de referencia para preparar la inspección de seguridad humana y protección contra incendios.
// Los requisitos exactos dependen del Cuerpo de Bomberos de cada municipio.
const F = require('../sanidad/fechas');
const { TIPOS, CON_COCINA } = require('./datos');

const VERSION = 'Edición 2026-2027 · Ley 1575 de 2012 · Decreto 1072 de 2015';
const AVISO = 'Documento de referencia para la preparación del establecimiento frente a emergencias. Revísalo y ajústalo a las condiciones reales de tu local. Los requisitos de la inspección pueden variar según el Cuerpo de Bomberos de cada municipio.';
const NORMAS = [
  ['Ley 1575 de 2012', 'Ley General de Bomberos de Colombia: inspecciones de seguridad humana y prevención de incendios en establecimientos abiertos al público.'],
  ['Resolución 0661 de 2014 (Mininterior)', 'Reglamento administrativo, operativo y técnico de los cuerpos de bomberos, incluidas las inspecciones técnicas.'],
  ['Ley 1523 de 2012', 'Política Nacional de Gestión del Riesgo de Desastres.'],
  ['Decreto 1072 de 2015 (Art. 2.2.4.6.25)', 'Obliga al empleador a tener un plan de prevención, preparación y respuesta ante emergencias.'],
  ['NSR-10, Títulos J y K', 'Requisitos de protección contra incendios y de seguridad humana (medios de evacuación) en edificaciones.'],
  ['NTC 2885', 'Extintores portátiles: selección, inspección, mantenimiento y recarga.'],
  ['NTC 1461 / NTC 1700', 'Colores y señales de seguridad; medios de evacuación.'],
];

const LINEAS = [
  ['Línea única de emergencias', '123'],
  ['Bomberos', '119'],
  ['Cruz Roja', '132'],
  ['Defensa Civil', '144'],
  ['Policía (cuadrante)', '112'],
  ['Gaula (extorsión y secuestro)', '165'],
  ['Emergencias de gas (empresa de gas de la ciudad)', 'Ver factura del gas'],
  ['Empresa de energía (daños eléctricos)', 'Ver factura de la luz'],
];

function base(d) {
  const ini = F.fecha(d.fechaInicio || new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10));
  const meses = Array.from({ length: 12 }, (_, i) => F.masMeses(ini, i));
  return {
    ini,
    hoy: F.larga(ini),
    meses,
    tipoTxt: TIPOS[d.tipo] || TIPOS.restaurante,
    cocina: d.gas === 'si' || CON_COCINA.includes(d.tipo),
    resp: d.responsable || '[Nombre del responsable]',
    cc: d.cedulaResp || '__________',
    area: d.area ? `${d.area} m²` : '____ m²',
    aforo: d.aforo ? `${d.aforo} personas` : '____ personas',
    punto: d.puntoEncuentro || '[Punto de encuentro: zona abierta y segura frente al local]',
    hospital: d.hospital || '[Centro de salud más cercano]',
    ext: Number(d.extintores) || 2,
  };
}

// Celda de mes: con fecha si el plan es Llave en Mano, en blanco si no
const mesCelda = (b, i, fechado) => (fechado ? F.mesAnio(b.meses[i]).replace(/^./, (c) => c.toUpperCase()) : 'Mes: ________');

// ---------------------------------------------------------------------------- Lista de chequeo (muestra gratis)
function checklist(d) {
  const b = base(d);
  const filas = [
    ['EXTINTORES', 'Extintores cargados, con etiqueta de recarga vigente (máx. 1 año), manómetro en verde y sello de seguridad'],
    ['EXTINTORES', 'Ubicados a la vista, señalizados, sin obstáculos y colgados a máximo 1,50 m del piso'],
    ['EXTINTORES', b.cocina ? 'Extintor tipo K (o el que indique Bomberos) cerca de la cocina y freidoras' : 'Tipo de extintor adecuado al riesgo (ABC multipropósito o el que indique Bomberos)'],
    ['SALIDAS', 'Puertas y pasillos de salida libres, sin mercancía, sillas ni candados durante el horario de atención'],
    ['SALIDAS', 'Ruta de evacuación y punto de encuentro definidos y conocidos por el personal'],
    ['SEÑALIZACIÓN', 'Señales de salida, ruta de evacuación, extintor y botiquín visibles (fotoluminiscentes si es posible)'],
    ['SEÑALIZACIÓN', 'Cartel con números de emergencia en un lugar visible'],
    ['ELÉCTRICO', 'Tomas y tableros con tapa, sin cables pelados, sin extensiones "pulpo" ni conexiones improvisadas'],
    ['ELÉCTRICO', 'Tablero de breakers identificado y sin objetos al frente'],
    ['GAS', b.cocina ? 'Mangueras y reguladores en buen estado, revisión periódica del gas al día y buena ventilación' : 'Si hay gas o cilindros: en buen estado, ventilados y lejos de fuentes de calor'],
    ['PRIMEROS AUXILIOS', 'Botiquín completo, con elementos vigentes y planilla de revisión'],
    ['ALMACENAMIENTO', 'Productos inflamables (alcohol, thinner, aerosoles) guardados lejos del calor y bien rotulados'],
    ['DOCUMENTOS', 'Plan de emergencias y contingencias del establecimiento, impreso y firmado'],
    ['DOCUMENTOS', 'Acta de la brigada de emergencias (o del responsable de emergencias)'],
    ['DOCUMENTOS', 'Planillas de inspección mensual de extintores y botiquín diligenciadas'],
    ['DOCUMENTOS', 'Registro de capacitación del personal y del último simulacro de evacuación'],
  ];
  return [
    { t: 'portada', kicker: `LISTA DE CHEQUEO · VISITA DE BOMBEROS · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit || '__________'}${d.direccion ? ` · ${d.direccion}` : ''}${d.ciudad ? `, ${d.ciudad}` : ''}`,
      campos: [['Establecimiento', d.nombre], ['Actividad', b.tipoTxt], ['Responsable', b.resp], ['Fecha de revisión', b.hoy]],
      pie: 'Revisa cada punto antes de la inspección de seguridad humana y protección contra incendios. Lo que marques con NO es lo que debes corregir primero.' },
    { t: 'h1', texto: 'Lista de chequeo antes de la visita de Bomberos', salto: true },
    { t: 'p', texto: `Esta lista resume lo que normalmente revisa el inspector del Cuerpo de Bomberos en un establecimiento como ${d.nombre}. Recórrela con tu equipo, marca cada punto y deja anotado qué vas a corregir y cuándo.` },
    { t: 'tabla', cols: ['Área', 'Qué revisan', 'Sí', 'No', 'Acción y fecha'], filas: filas.map(([a, q]) => [a, q, '', '', '']), size: 7.6 },
    { t: 'caja', titulo: 'Consejo para el día de la visita', texto: 'Ten a la mano una carpeta con el plan de emergencias, el acta de la brigada, las planillas de extintores y botiquín, la factura o etiqueta de la última recarga de extintores y el registro del último simulacro. Un inspector que encuentra todo ordenado revisa más rápido.' },
    { t: 'firmas', items: [`${b.resp}\nRESPONSABLE DEL ESTABLECIMIENTO`, 'Revisado por\nBRIGADA / ENCARGADO DE EMERGENCIAS'] },
    { t: 'nota', texto: AVISO },
  ];
}

// ---------------------------------------------------------------------------- Plan de emergencias
function plan(d) {
  const b = base(d);
  const amenazas = [
    ['Incendio', b.cocina ? 'Cocina, freidoras, gas, instalaciones eléctricas' : 'Instalaciones eléctricas, almacenamiento de papel o cartón', b.cocina ? 'Probable' : 'Posible', 'Alta'],
    ['Sismo', 'Colombia tiene zonas de amenaza sísmica alta e intermedia', 'Posible', 'Alta'],
    ['Fuga de gas', b.cocina ? 'Mangueras, reguladores y cilindros de la cocina' : 'Solo si hay gas en el local', b.cocina ? 'Posible' : 'Remota', 'Alta'],
    ['Corto circuito', 'Sobrecarga de tomas, equipos de alto consumo', 'Posible', 'Media'],
    ['Lesión o enfermedad súbita', 'Clientes y trabajadores (caídas, cortes, quemaduras, desmayos)', 'Probable', 'Media'],
    ['Inundación o daño de tubería', 'Lluvias fuertes, tuberías internas', 'Posible', 'Baja'],
    ['Hurto o alteración del orden público', 'Atención al público, manejo de efectivo', 'Posible', 'Media'],
  ];
  return [
    { t: 'portada', kicker: `PLAN DE EMERGENCIAS Y CONTINGENCIAS · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`,
      campos: [['Actividad', b.tipoTxt], ['Área aproximada', b.area], ['Pisos', String(d.pisos || 1)], ['Trabajadores', String(d.trabajadores || 1)], ['Aforo máximo', b.aforo], ['Horario', d.horario || 'Lunes a domingo'], ['Responsable', b.resp], ['Fecha de elaboración', b.hoy]],
      pie: 'Plan de prevención, preparación y respuesta ante emergencias del establecimiento. Debe revisarse una vez al año o cuando cambien las condiciones del local.' },
    { t: 'h1', texto: '1. Información general', salto: true },
    { t: 'tabla', cols: ['Dato', 'Detalle'], filas: [['Razón social / nombre', d.nombre], ['NIT', d.nit], ['Dirección', `${d.direccion}, ${d.ciudad}`], ['Actividad económica', b.tipoTxt], ['Área construida', b.area], ['Número de pisos', String(d.pisos || 1)], ['Trabajadores', String(d.trabajadores || 1)], ['Aforo máximo de clientes', b.aforo], ['Horario de atención', d.horario || 'Lunes a domingo'], ['Responsable del plan', `${b.resp} · C.C. ${b.cc}`], ['Teléfono', d.telefono || '__________'], ['Punto de encuentro', b.punto], ['Centro de salud más cercano', b.hospital]] },
    { t: 'h2', texto: 'Marco normativo' },
    { t: 'tabla', cols: ['Norma', 'Qué establece'], filas: NORMAS },
    { t: 'h1', texto: '2. Objetivos y alcance' },
    { t: 'p', texto: `Objetivo general: proteger la vida y la integridad de los trabajadores, clientes y visitantes de ${d.nombre}, y reducir los daños materiales, mediante acciones de prevención, preparación y respuesta ante emergencias.` },
    { t: 'lista', items: [
      'Identificar las amenazas del establecimiento y evaluar su vulnerabilidad.',
      'Definir quién hace qué antes, durante y después de una emergencia.',
      'Establecer los procedimientos de evacuación y de respuesta para cada tipo de emergencia.',
      'Mantener en buen estado los extintores, el botiquín, la señalización y las salidas.',
      'Capacitar al personal y realizar al menos un simulacro de evacuación al año.',
    ] },
    { t: 'p', texto: `Alcance: aplica a todas las áreas de ${d.nombre} (atención al público, ${b.cocina ? 'cocina, ' : ''}bodega, baños y oficina), a todos los trabajadores y a los clientes y visitantes presentes en el momento de una emergencia.` },
    { t: 'h1', texto: '3. Análisis de amenazas y vulnerabilidad', salto: true },
    { t: 'p', texto: 'Se identifican las amenazas que pueden afectar al establecimiento, su posibilidad de ocurrencia y la gravedad de sus consecuencias. Las de prioridad alta deben tener procedimiento y recursos definidos.' },
    { t: 'tabla', cols: ['Amenaza', 'Origen en el local', 'Posibilidad', 'Prioridad'], filas: amenazas },
    { t: 'h2', texto: 'Vulnerabilidad del establecimiento' },
    { t: 'tabla', cols: ['Aspecto', 'Condición esperada', 'Cumple (Sí/No)'], filas: [
      ['Personas', 'El personal sabe usar el extintor, conoce la ruta de evacuación y los números de emergencia', ''],
      ['Recursos', `Hay ${b.ext} extintor(es) cargado(s), botiquín completo y señalización visible`, ''],
      ['Sistemas y procesos', 'Instalaciones eléctricas y de gas en buen estado y revisadas', ''],
      ['Organización', 'Hay brigada o responsable de emergencias designado y capacitado', ''],
      ['Salidas', 'Las salidas y pasillos están libres y la puerta abre con facilidad', ''],
    ] },
    { t: 'h1', texto: '4. Recursos para emergencias' },
    { t: 'tabla', cols: ['Recurso', 'Cantidad', 'Ubicación'], filas: [
      ['Extintores portátiles', String(b.ext), b.cocina ? 'Entrada y cocina' : 'Entrada y área de trabajo'],
      ['Botiquín de primeros auxilios', '1', 'Lugar visible y de fácil acceso'],
      ['Señalización de evacuación', 'Según croquis', 'Rutas y salidas'],
      ['Linterna con pilas', '1', 'Junto al botiquín'],
      ['Lista de números de emergencia', '1', 'Junto a la caja o la entrada'],
      ['Lista del personal por turno', '1', 'Con el responsable de emergencias'],
    ] },
    { t: 'h1', texto: '5. Organización para emergencias', salto: true },
    { t: 'p', texto: `En ${d.nombre} el responsable general de las emergencias es ${b.resp}. Con ${d.trabajadores || 1} trabajador(es), la brigada se organiza con los roles básicos; una misma persona puede cumplir varios roles en un negocio pequeño.` },
    { t: 'tabla', cols: ['Rol', 'Antes', 'Durante', 'Después'], filas: [
      ['Coordinador de emergencias', 'Mantiene el plan al día, programa capacitaciones y simulacros', 'Da la orden de evacuar, llama al 123 y coordina', 'Verifica que todos estén bien y evalúa daños'],
      ['Brigadista contra incendios', 'Revisa extintores cada mes', 'Usa el extintor solo si el fuego es pequeño y es seguro', 'Reporta los extintores usados para recarga'],
      ['Brigadista de evacuación', 'Mantiene rutas y salidas libres', 'Guía a clientes y trabajadores al punto de encuentro', 'Cuenta a las personas y reporta faltantes'],
      ['Brigadista de primeros auxilios', 'Revisa el botiquín cada mes', 'Atiende lesiones leves mientras llega la ayuda', 'Repone lo usado del botiquín'],
    ] },
    { t: 'h1', texto: '6. Procedimientos de respuesta' },
    { t: 'h2', texto: 'En caso de incendio' },
    { t: 'lista', items: ['1. Dé la alarma en voz alta ("¡Fuego, evacuar!").', '2. Si el fuego es pequeño y tiene una salida a la espalda, use el extintor: hale el pasador, apunte a la base del fuego, apriete la manija y barra de lado a lado.', '3. Si el fuego crece o hay mucho humo, no lo combata: evacúe.', `4. Corte la energía en el tablero${b.cocina ? ' y cierre la llave del gas' : ''} si puede hacerlo sin riesgo.`, '5. Llame al 123 o al 119 e indique dirección, qué se quema y si hay personas atrapadas.', '6. Salga agachado si hay humo y cierre las puertas detrás de usted.', '7. No regrese al local hasta que Bomberos lo autorice.'] },
    { t: 'h2', texto: 'En caso de sismo' },
    { t: 'lista', items: ['1. Durante el movimiento: agáchese, cúbrase y sujétese, lejos de vidrios, estanterías y objetos que puedan caer.', '2. No use escaleras ni ascensores mientras tiembla.', '3. Al terminar el movimiento, evacúe con calma por la ruta definida.', '4. En el punto de encuentro, verifique que estén todos.', '5. No reingrese hasta revisar que la estructura, el gas y la electricidad estén seguros.'] },
    { t: 'h2', texto: 'En caso de fuga de gas' },
    { t: 'lista', items: ['1. No encienda ni apague interruptores, ni use celulares dentro del local.', '2. Cierre la llave principal del gas.', '3. Abra puertas y ventanas para ventilar.', '4. Evacúe a las personas.', '5. Desde afuera, llame a la empresa de gas o al 123.'] },
    { t: 'h2', texto: 'En caso de lesión o enfermedad súbita' },
    { t: 'lista', items: ['1. Asegure el área y no mueva a la persona si sospecha un golpe en la cabeza o la columna.', '2. Llame al 123 y describa lo que pasó.', '3. Brinde primeros auxilios básicos con el botiquín (heridas, quemaduras leves).', '4. Acompañe a la persona hasta que llegue la ayuda y registre lo sucedido.'] },
    { t: 'h1', texto: '7. Plan de evacuación', salto: true },
    { t: 'lista', items: [
      `Señal de alarma: voz fuerte "¡Evacuar, evacuar!"${d.pisos > 1 ? ', pito o timbre' : ' o pito'}.`,
      'Ruta: la indicada en el croquis del local, siguiendo las señales de salida.',
      `Punto de encuentro: ${b.punto}.`,
      'Orden de salida: primero clientes y visitantes, luego trabajadores; el coordinador sale de último.',
      'Tiempo objetivo: todo el local evacuado en menos de 3 minutos.',
      'En el punto de encuentro se cuenta a las personas con la lista del turno.',
    ] },
    { t: 'h1', texto: '8. Capacitación, simulacros y mantenimiento' },
    { t: 'tabla', cols: ['Actividad', 'Frecuencia', 'Responsable'], filas: [
      ['Inspección de extintores', 'Mensual', 'Brigadista contra incendios'],
      ['Recarga y mantenimiento de extintores', 'Anual (o después de usarlos)', 'Empresa recargadora'],
      ['Revisión del botiquín', 'Mensual', 'Brigadista de primeros auxilios'],
      ['Inspección de instalaciones eléctricas y de gas', 'Mensual', 'Coordinador'],
      ['Capacitación del personal (uso de extintor, evacuación, primeros auxilios)', 'Al ingresar y una vez al año', 'Coordinador'],
      ['Simulacro de evacuación', 'Mínimo una vez al año', 'Coordinador'],
      ['Actualización de este plan', 'Anual o cuando cambie el local', b.resp],
    ] },
    { t: 'h1', texto: '9. Números de emergencia' },
    { t: 'tabla', cols: ['Entidad', 'Número'], filas: LINEAS },
    { t: 'firmas', items: [`${b.resp}\nRESPONSABLE DEL ESTABLECIMIENTO · C.C. ${b.cc}`, 'Elaboró\nCOORDINADOR DE EMERGENCIAS'] },
    { t: 'nota', texto: AVISO },
  ];
}

// ---------------------------------------------------------------------------- Plan de evacuación y croquis
function evacuacion(d) {
  const b = base(d);
  const cuadricula = Array.from({ length: 16 }, () => Array(8).fill(''));
  return [
    { t: 'portada', kicker: `PLAN DE EVACUACIÓN Y CROQUIS · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`, campos: [['Punto de encuentro', b.punto], ['Aforo máximo', b.aforo], ['Responsable', b.resp]] },
    { t: 'h1', texto: 'Cómo dibujar el croquis del local', salto: true },
    { t: 'lista', items: ['1. Dibuje el contorno del local en la cuadrícula de la página siguiente (cada cuadro puede ser 1 metro).', '2. Marque las puertas de salida con una flecha verde.', '3. Marque con una E roja cada extintor y con una cruz verde el botiquín.', `4. Marque ${b.cocina ? 'la cocina, la llave del gas y ' : ''}el tablero eléctrico.`, '5. Dibuje con flechas la ruta de evacuación desde cada zona hasta la salida.', '6. Escriba el punto de encuentro fuera del local.', '7. Pegue una copia del croquis cerca de la entrada y otra en la carpeta de Bomberos.'] },
    { t: 'tabla', cols: ['Símbolo', 'Significado'], filas: [['→ (verde)', 'Ruta de evacuación'], ['SALIDA', 'Puerta de salida'], ['E (rojo)', 'Extintor'], ['+ (verde)', 'Botiquín'], ['T', 'Tablero eléctrico'], ['G', 'Llave del gas'], ['PE', 'Punto de encuentro']] },
    { t: 'h1', texto: `Croquis de evacuación · ${d.nombre}`, salto: true },
    { t: 'tabla', cols: ['1', '2', '3', '4', '5', '6', '7', '8'], filas: cuadricula, size: 12 },
    { t: 'p', texto: `Punto de encuentro: ${b.punto}` },
    { t: 'h1', texto: 'Responsabilidades durante la evacuación', salto: true },
    { t: 'tabla', cols: ['Quién', 'Qué hace'], filas: [['Coordinador', 'Da la orden de evacuar, llama al 123 y sale de último revisando que no quede nadie.'], ['Brigadista de evacuación', 'Abre la puerta, guía a los clientes y los lleva al punto de encuentro.'], ['Todos los trabajadores', 'Suspenden lo que hacen, apagan equipos si es seguro y salen sin correr.'], ['En el punto de encuentro', 'Se cuenta al personal con la lista del turno y se informa a Bomberos si falta alguien.']] },
    { t: 'nota', texto: AVISO },
  ];
}

// ---------------------------------------------------------------------------- Brigada
function brigada(d) {
  const b = base(d);
  const filas = Array.from({ length: Math.max(4, Math.min(10, Number(d.trabajadores) || 4)) }, () => ['', '', '', '', '']);
  return [
    { t: 'portada', kicker: `ACTA DE CONFORMACIÓN DE LA BRIGADA DE EMERGENCIAS · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.ciudad}`, campos: [['Fecha', b.hoy], ['Responsable', b.resp], ['Trabajadores', String(d.trabajadores || 1)]] },
    { t: 'h1', texto: 'Acta de conformación de la brigada', salto: true },
    { t: 'p', texto: `En ${d.ciudad}, el ${b.hoy}, en las instalaciones de ${d.nombre} (NIT ${d.nit}), ubicadas en ${d.direccion}, se reunieron el propietario o representante y los trabajadores para conformar la brigada de emergencias del establecimiento, de acuerdo con el plan de prevención, preparación y respuesta ante emergencias.` },
    { t: 'p', texto: `Se designa como Coordinador(a) de Emergencias a ${b.resp}, identificado(a) con C.C. ${b.cc}. Los brigadistas aceptan voluntariamente las funciones descritas en el plan de emergencias y se comprometen a asistir a las capacitaciones y simulacros.` },
    { t: 'tabla', cols: ['Nombre', 'Cédula', 'Rol en la brigada', 'Turno', 'Firma'], filas },
    { t: 'h2', texto: 'Funciones de la brigada' },
    { t: 'lista', items: ['Conocer y aplicar el plan de emergencias del establecimiento.', 'Revisar cada mes extintores, botiquín, salidas y señalización.', 'Dar la alarma y guiar la evacuación de clientes y trabajadores.', 'Usar el extintor en conatos de incendio solo cuando sea seguro.', 'Brindar primeros auxilios básicos mientras llega la ayuda.', 'Participar en capacitaciones y en el simulacro anual.'] },
    { t: 'firmas', items: [`${b.resp}\nCOORDINADOR(A) DE EMERGENCIAS`, 'Representante legal\nPROPIETARIO(A)'] },
    { t: 'nota', texto: AVISO },
  ];
}

// ---------------------------------------------------------------------------- Planillas
function extintores(d, plan) {
  const b = base(d);
  const fechado = plan === 'llave';
  const filas = [];
  for (let i = 0; i < 12; i++) for (let e = 1; e <= Math.min(b.ext, 4); e++) filas.push([mesCelda(b, i, fechado), `E-${e}`, '', '', '', '', '', '']);
  return [
    { t: 'h1', texto: `Planilla de inspección mensual de extintores · ${d.nombre}` },
    { t: 'p', texto: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}. Revise cada extintor una vez al mes y marque S si cumple o N si no cumple. Un extintor que no cumple debe enviarse a recarga o mantenimiento.` },
    { t: 'tabla', cols: ['Mes', 'Extintor', 'Presión (verde)', 'Sello y pasador', 'Manguera', 'Etiqueta vigente', 'Acceso libre', 'Revisó'], filas, size: 7.2 },
    { t: 'tabla', cols: ['Extintor', 'Tipo y capacidad', 'Ubicación', 'Fecha última recarga', 'Próxima recarga'], filas: Array.from({ length: Math.min(b.ext, 6) }, (_, i) => [`E-${i + 1}`, '', '', '', '']) },
    { t: 'nota', texto: 'Recarga: al menos una vez al año y siempre después de usar el extintor, con una empresa recargadora que deje la etiqueta con fecha. Guarde la factura o el soporte de la recarga en esta carpeta.' },
  ];
}

const ELEMENTOS_BOTIQUIN = ['Gasas estériles', 'Vendas elásticas (2" y 3")', 'Esparadrapo / microporo', 'Curitas', 'Solución salina', 'Guantes de látex o nitrilo', 'Tapabocas', 'Tijeras de punta roma', 'Termómetro', 'Alcohol o antiséptico', 'Bajalenguas', 'Manta térmica', 'Linterna'];
function botiquin(d, plan) {
  const b = base(d);
  const fechado = plan === 'llave';
  const meses = Array.from({ length: 6 }, (_, i) => (fechado ? F.mesCorto(b.meses[i]) : `M${i + 1}`));
  const meses2 = Array.from({ length: 6 }, (_, i) => (fechado ? F.mesCorto(b.meses[i + 6]) : `M${i + 7}`));
  return [
    { t: 'h1', texto: `Planilla de revisión del botiquín · ${d.nombre}` },
    { t: 'p', texto: `NIT ${d.nit}. Revise el botiquín una vez al mes: escriba la cantidad disponible de cada elemento y reponga lo que falte o esté vencido.` },
    { t: 'tabla', cols: ['Elemento', ...meses], filas: ELEMENTOS_BOTIQUIN.map((x) => [x, '', '', '', '', '', '']), size: 7.6 },
    { t: 'tabla', cols: ['Elemento', ...meses2], filas: ELEMENTOS_BOTIQUIN.map((x) => [x, '', '', '', '', '', '']), size: 7.6 },
    { t: 'tabla', cols: ['Mes', 'Revisó (nombre)', 'Faltantes o vencidos', 'Fecha de reposición'], filas: Array.from({ length: 12 }, (_, i) => [fechado ? F.mesAnio(b.meses[i]) : '', '', '', '']) },
    { t: 'nota', texto: 'El botiquín no debe contener medicamentos de uso oral. Manténgalo en un lugar visible, señalizado y de fácil acceso.' },
  ];
}

function locativa(d, plan) {
  const b = base(d);
  const fechado = plan === 'llave';
  const items = ['Salidas y pasillos libres', 'Puertas de salida abren con facilidad', 'Señalización visible y completa', 'Tomas y tableros con tapa', 'Sin cables pelados ni extensiones improvisadas', 'Iluminación (y luz de emergencia si hay)', b.cocina ? 'Mangueras y reguladores de gas en buen estado' : 'Equipos eléctricos apagados al cerrar', 'Inflamables almacenados lejos del calor', 'Orden y aseo (sin acumulación de cajas)', 'Cartel de números de emergencia visible'];
  const cols = ['Punto a revisar', ...Array.from({ length: 6 }, (_, i) => (fechado ? F.mesCorto(b.meses[i]) : `M${i + 1}`))];
  const cols2 = ['Punto a revisar', ...Array.from({ length: 6 }, (_, i) => (fechado ? F.mesCorto(b.meses[i + 6]) : `M${i + 7}`))];
  return [
    { t: 'h1', texto: `Inspección mensual de seguridad locativa · ${d.nombre}` },
    { t: 'p', texto: `NIT ${d.nit} · ${d.direccion}. Marque S si cumple o N si no cumple, y anote abajo la corrección.` },
    { t: 'tabla', cols, filas: items.map((x) => [x, '', '', '', '', '', '']), size: 7.6 },
    { t: 'tabla', cols: cols2, filas: items.map((x) => [x, '', '', '', '', '', '']), size: 7.6 },
    { t: 'tabla', cols: ['Fecha', 'Hallazgo', 'Corrección', 'Responsable', 'Fecha de cierre'], filas: Array.from({ length: 6 }, () => ['', '', '', '', '']) },
    { t: 'nota', texto: AVISO },
  ];
}

// ---------------------------------------------------------------------------- Llave en Mano
function simulacro(d) {
  const b = base(d);
  return [
    { t: 'portada', kicker: `SIMULACRO DE EVACUACIÓN · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.ciudad}`, campos: [['Coordinador', b.resp], ['Punto de encuentro', b.punto], ['Frecuencia', 'Mínimo una vez al año']] },
    { t: 'h1', texto: '1. Planeación del simulacro', salto: true },
    { t: 'tabla', cols: ['Dato', 'Detalle'], filas: [['Fecha y hora', ''], ['Escenario (incendio, sismo, fuga de gas)', ''], ['Coordinador', b.resp], ['Observador (toma el tiempo)', ''], ['Personas que participan', ''], ['Aviso previo a clientes y vecinos', 'Sí / No']] },
    { t: 'h2', texto: 'Guion paso a paso' },
    { t: 'lista', items: ['1. El coordinador da la alarma con la señal definida en el plan.', '2. Cada trabajador suspende su labor y apaga equipos si es seguro.', `3. ${b.cocina ? 'Se simula el cierre de la llave del gas y' : 'Se simula'} el corte de energía en el tablero.`, '4. El brigadista de evacuación abre la salida y guía a las personas.', '5. Todos salen por la ruta señalizada hasta el punto de encuentro.', '6. Se cuenta al personal con la lista del turno.', '7. El observador anota el tiempo total y lo que falló.', '8. Se hace una reunión corta para revisar lo aprendido.'] },
    { t: 'h1', texto: '2. Evaluación del simulacro', salto: true },
    { t: 'tabla', cols: ['Aspecto', 'Bien', 'Regular', 'Mal', 'Observación'], filas: [['La alarma se escuchó en todo el local', '', '', '', ''], ['Las salidas estaban libres', '', '', '', ''], ['El personal conocía la ruta', '', '', '', ''], ['Se usó la señalización', '', '', '', ''], ['Se contó al personal en el punto de encuentro', '', '', '', ''], ['Tiempo total (meta: menos de 3 minutos)', '', '', '', '']] },
    { t: 'h2', texto: 'Acta del simulacro' },
    { t: 'p', texto: `En ${d.ciudad}, el día ____ de __________ de ______, a las ______, se realizó el simulacro de evacuación de ${d.nombre}, con la participación de ____ personas. Tiempo total de evacuación: ____ minutos ____ segundos. Mejoras acordadas:` },
    { t: 'tabla', cols: ['Mejora', 'Responsable', 'Fecha'], filas: Array.from({ length: 4 }, () => ['', '', '']) },
    { t: 'firmas', items: [`${b.resp}\nCOORDINADOR(A) DE EMERGENCIAS`, 'Observador\nNOMBRE Y FIRMA'] },
    { t: 'nota', texto: AVISO },
  ];
}

function capacitacion(d) {
  const b = base(d);
  const temas = [
    ['Uso y manejo de extintores (técnica P.A.S.S.)', '1 hora', 'Al ingresar y anual'],
    ['Plan de evacuación, rutas y punto de encuentro', '30 min', 'Al ingresar y anual'],
    ['Primeros auxilios básicos (heridas, quemaduras, atragantamiento)', '1 hora', 'Anual'],
    ['Qué hacer en caso de sismo', '30 min', 'Anual'],
    [b.cocina ? 'Prevención de incendios en cocina y manejo seguro del gas' : 'Prevención de incendios y riesgo eléctrico', '30 min', 'Anual'],
    ['Números de emergencia y cómo reportar', '15 min', 'Al ingresar'],
  ];
  return [
    { t: 'h1', texto: `Programa de capacitación en emergencias · ${d.nombre}` },
    { t: 'p', texto: `NIT ${d.nit}. Temas mínimos para que el personal sepa responder ante una emergencia. Pueden dictarse internamente por el coordinador, por la ARL o por el Cuerpo de Bomberos de ${d.ciudad} cuando ofrezca capacitaciones.` },
    { t: 'tabla', cols: ['Tema', 'Duración', 'Frecuencia'], filas: temas },
    { t: 'h2', texto: 'Registro de asistencia' },
    { t: 'tabla', cols: ['Fecha', 'Tema', 'Nombre del asistente', 'Cédula', 'Firma'], filas: Array.from({ length: 14 }, () => ['', '', '', '', '']) },
    { t: 'firmas', items: [`${b.resp}\nCOORDINADOR(A) DE EMERGENCIAS`] },
  ];
}

function cronograma(d) {
  const b = base(d);
  const filas = b.meses.map((m, i) => [
    F.mesAnio(m).replace(/^./, (c) => c.toUpperCase()),
    'Inspección de extintores, botiquín y locativa',
    i === 0 ? 'Capacitación inicial del personal y conformación de la brigada' : i === 5 ? 'Simulacro de evacuación' : i === 11 ? 'Recarga anual de extintores y actualización del plan' : i === 3 || i === 8 ? 'Refuerzo de capacitación (extintores y primeros auxilios)' : '—',
    '',
  ]);
  return [
    { t: 'h1', texto: `Cronograma anual de emergencias · ${d.nombre}` },
    { t: 'p', texto: `NIT ${d.nit} · Desde ${F.mesAnio(b.meses[0])} hasta ${F.mesAnio(b.meses[11])}. Marque la fecha en que se cumplió cada actividad.` },
    { t: 'tabla', cols: ['Mes', 'Actividad mensual', 'Actividad especial', 'Fecha en que se cumplió'], filas, size: 7.8 },
    { t: 'nota', texto: 'Tenga este cronograma en la carpeta del plan de emergencias: muestra que el establecimiento mantiene sus medidas de prevención durante todo el año.' },
  ];
}

function gas(d) {
  const b = base(d);
  return [
    { t: 'h1', texto: `Procedimiento seguro de gas y cocina · ${d.nombre}` },
    { t: 'p', texto: b.cocina ? 'La cocina es la principal fuente de riesgo de incendio en un negocio de alimentos. Este procedimiento reduce ese riesgo.' : 'Aplique este procedimiento si el local tiene gas natural, cilindros de gas o equipos de calor.' },
    { t: 'h2', texto: 'Todos los días' },
    { t: 'lista', items: ['Al abrir: verificar que no huela a gas antes de encender equipos.', 'Encender primero el fósforo o chispero y luego abrir la perilla.', 'No dejar freidoras, estufas ni hornos encendidos sin vigilancia.', 'Limpiar la grasa de campanas, extractores y alrededor de las freidoras.', 'Al cerrar: apagar todos los quemadores y cerrar la llave de paso del gas.'] },
    { t: 'h2', texto: 'Nunca' },
    { t: 'lista', items: ['Apagar aceite en llamas con agua: tape el recipiente o use el extintor adecuado.', 'Buscar fugas con fósforo o encendedor: use agua con jabón.', 'Guardar cilindros de gas en sótanos o lugares cerrados sin ventilación.', 'Colgar trapos o papeles cerca de las llamas.'] },
    { t: 'h2', texto: 'Registro de revisión de gas' },
    { t: 'tabla', cols: ['Fecha', 'Qué se revisó (mangueras, reguladores, llaves)', 'Estado', 'Revisó', 'Firma'], filas: Array.from({ length: 12 }, () => ['', '', '', '', '']) },
    { t: 'nota', texto: 'La revisión técnica periódica de la instalación de gas la hace la empresa de gas o un organismo autorizado; guarde el soporte en esta carpeta.' },
  ];
}

function numeros(d) {
  const b = base(d);
  return [
    { t: 'h1', texto: `NÚMEROS DE EMERGENCIA · ${d.nombre}` },
    { t: 'tabla', cols: ['Entidad', 'Número'], filas: [...LINEAS, ['Responsable de emergencias del local', `${b.resp} · ${d.telefono || '__________'}`], ['Centro de salud más cercano', b.hospital]], size: 11 },
    { t: 'h2', texto: 'Si hay fuego' },
    { t: 'lista', items: ['1. Dé la alarma.', '2. Si es pequeño, use el extintor apuntando a la base.', '3. Si crece, salga y cierre la puerta.', '4. Llame al 123.'] },
    { t: 'h2', texto: 'Punto de encuentro' },
    { t: 'p', texto: b.punto, bold: true },
  ];
}

// Las columnas se escriben como texto; el renderizador las necesita como { titulo, ancho }
function normalizar(fn) {
  return (d, plan) => fn(d, plan).map((b) => {
    if (b.t !== 'tabla' || typeof b.cols[0] !== 'string') return b;
    const peso = (c) => (c === 'Mes' ? 1.3 : c.length <= 3 ? 0.45 : c.length <= 8 ? 0.8 : c === 'Qué revisan' || c === 'Origen en el local' || c === 'Qué establece' || c === 'Qué hace' || c === 'Detalle' ? 2.6 : 1.4);
    const total = b.cols.reduce((n, c) => n + peso(c), 0);
    return { ...b, cols: b.cols.map((c) => ({ titulo: c, ancho: peso(c) / total })) };
  });
}
const DOCS = { checklist, plan, evacuacion, brigada, extintores, botiquin, locativa, simulacro, capacitacion, cronograma, gas, numeros };
for (const k of Object.keys(DOCS)) DOCS[k] = normalizar(DOCS[k]);

module.exports = { VERSION, AVISO, NORMAS, ...DOCS };
