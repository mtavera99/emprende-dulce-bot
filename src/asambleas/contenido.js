// Contenido del Kit Asamblea de Propiedad Horizontal (Ley 675 de 2001)
// Formatos de referencia: cada copropiedad debe ajustarlos a su reglamento de propiedad horizontal.
const F = require('../sanidad/fechas');
const { TIPOS, MODALIDADES } = require('./datos');

const VERSION = 'Edición 2027 · Ley 675 de 2001 (Régimen de Propiedad Horizontal)';
const AVISO = 'Formato de referencia basado en la Ley 675 de 2001. Antes de usarlo, verifica que coincida con el reglamento de propiedad horizontal de tu copropiedad, que puede fijar plazos, mayorías o procedimientos propios.';

const cop = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const hora12 = (h) => {
  const [hh, mm] = String(h || '19:00').split(':').map(Number);
  const s = hh >= 12 ? 'p. m.' : 'a. m.';
  return `${((hh + 11) % 12) + 1}:${String(mm || 0).padStart(2, '0')} ${s}`;
};

// Datos derivados que usan varios documentos
function base(d) {
  const fA = F.fecha(d.fechaAsamblea);
  const fConv = F.masDias(fA, -15);
  return {
    fA,
    fechaTxt: F.larga(fA),
    convocarAntes: F.larga(fConv),
    hoy: F.larga(F.fecha(d.hoy || new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10))),
    horaTxt: hora12(d.hora),
    modalidadTxt: MODALIDADES[d.modalidad] || 'Presencial',
    tipoTxt: TIPOS[d.tipo] || TIPOS.residencial,
    admin: d.administrador || '[Nombre del administrador]',
    ccAdmin: d.cedulaAdmin || '__________',
    unidadesTxt: d.unidades ? `${d.unidades} unidades privadas` : '____ unidades privadas',
  };
}

const ORDEN_DIA = (d) => [
  '1. Verificación del quórum.',
  '2. Lectura y aprobación del orden del día.',
  '3. Elección del presidente y del secretario de la asamblea.',
  '4. Designación de la comisión verificadora del acta.',
  `5. Informe de gestión del administrador y del consejo de administración, ejercicio ${d.ejercicio}.`,
  '6. Informe del revisor fiscal (si la copropiedad lo tiene).',
  `7. Presentación y aprobación de los estados financieros a 31 de diciembre de ${d.ejercicio}.`,
  `8. Presentación y aprobación del presupuesto de ingresos y gastos para ${Number(d.ejercicio) + 1} y de las cuotas de administración.`,
  '9. Elección del consejo de administración.',
  '10. Elección del revisor fiscal (si aplica).',
  '11. Elección del comité de convivencia.',
  '12. Proposiciones y varios.',
];

function convocatoria(d) {
  const b = base(d);
  return [
    { t: 'portada', kicker: `CONVOCATORIA A ASAMBLEA GENERAL ORDINARIA · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`, campos: [['Fecha', b.fechaTxt], ['Hora', b.horaTxt], ['Lugar', d.modalidad === 'virtual' ? 'Reunión virtual (el enlace se enviará a cada propietario)' : d.lugar], ['Modalidad', b.modalidadTxt]] },
    { t: 'h1', texto: `CONVOCATORIA A LA ASAMBLEA GENERAL ORDINARIA DE PROPIETARIOS ${Number(d.ejercicio) + 1}`, salto: true },
    { t: 'p', texto: `${d.ciudad}, ${b.convocarAntes}\n\nSeñores\nPROPIETARIOS\n${d.nombre} – Propiedad Horizontal\nNIT ${d.nit}\n\nEn mi calidad de administrador(a) y representante legal de ${d.nombre}, y de acuerdo con el artículo 39 de la Ley 675 de 2001 y el reglamento de propiedad horizontal, me permito convocarlos a la ASAMBLEA GENERAL ORDINARIA DE PROPIETARIOS, que se realizará:` },
    { t: 'tabla', cols: ['Dato', 'Detalle'], filas: [['Fecha', b.fechaTxt], ['Hora', b.horaTxt], ['Lugar', d.modalidad === 'virtual' ? 'Reunión no presencial. El enlace y las instrucciones se enviarán al correo o WhatsApp registrado de cada propietario.' : d.lugar], ['Modalidad', b.modalidadTxt]] },
    { t: 'h2', texto: 'Orden del día' },
    { t: 'lista', items: ORDEN_DIA(d) },
    { t: 'h2', texto: 'Recomendaciones para los propietarios' },
    { t: 'lista', items: [
      'Si no puede asistir, puede hacerse representar mediante poder escrito. Se adjunta el formato de poder.',
      'Cada propietario vota en proporción a su coeficiente de copropiedad.',
      'Los documentos que se presentarán (informe de gestión, estados financieros y proyecto de presupuesto) están disponibles en la administración para su consulta.',
      `Si a la hora señalada no se logra el quórum, se convocará a una reunión de segunda convocatoria que se realizará el tercer día hábil siguiente a las 8:00 p. m., y en ella se podrá decidir válidamente con un número plural de propietarios, cualquiera que sea el porcentaje de coeficientes representados (artículo 41 de la Ley 675 de 2001).`,
    ] },
    { t: 'caja', titulo: 'Plazo de envío', texto: `Esta convocatoria debe enviarse a cada propietario con una antelación no inferior a 15 días calendario a la fecha de la reunión (artículo 39 de la Ley 675 de 2001). Para una asamblea el ${b.fechaTxt}, envíela a más tardar el ${b.convocarAntes}.` },
    { t: 'firmas', items: [`${b.admin}\nADMINISTRADOR(A) Y REPRESENTANTE LEGAL · NIT ${d.nit}`] },
    { t: 'nota', texto: AVISO },
  ];
}

function ordenDia(d) {
  const b = base(d);
  const guia = [
    ['1. Quórum', 'Se verifica con la planilla de asistencia. Hay quórum para deliberar con un número plural de propietarios que representen más de la mitad de los coeficientes.'],
    ['2. Orden del día', 'Se lee y se somete a aprobación. Solo se pueden tratar los temas aprobados.'],
    ['3. Presidente y secretario', 'La asamblea los elige. Firmarán el acta.'],
    ['4. Comisión verificadora', 'Dos o tres propietarios que revisarán el acta antes de firmarla.'],
    ['5. Informe de gestión', 'El administrador presenta lo realizado en el ejercicio: mantenimiento, contratos, cartera y proyectos.'],
    ['7. Estados financieros', 'Se presentan y se votan. Deben estar disponibles antes de la reunión.'],
    ['8. Presupuesto y cuotas', 'Se aprueba el presupuesto del año y el valor de las cuotas, que se reparten según los coeficientes.'],
    ['9 a 11. Elecciones', 'Consejo de administración, revisor fiscal (si aplica) y comité de convivencia.'],
    ['12. Proposiciones y varios', 'Temas informativos y propuestas. Las decisiones que requieren mayoría calificada deben estar en el orden del día.'],
  ];
  return [
    { t: 'portada', kicker: `ORDEN DEL DÍA Y GUÍA DE DESARROLLO · ${VERSION}`, titulo: `Asamblea ordinaria ${Number(d.ejercicio) + 1}`, subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Fecha', b.fechaTxt], ['Hora', b.horaTxt], ['Modalidad', b.modalidadTxt], ['Copropiedad', b.tipoTxt]] },
    { t: 'h1', texto: 'ORDEN DEL DÍA', salto: true },
    { t: 'lista', items: ORDEN_DIA(d) },
    { t: 'h1', texto: 'GUÍA PARA DESARROLLAR CADA PUNTO' },
    { t: 'tabla', cols: ['Punto', 'Qué se hace'], filas: guia },
    { t: 'caja', titulo: 'Recuerde', texto: 'Las decisiones que exigen mayoría calificada del 70 % de los coeficientes (por ejemplo, reformar el reglamento, imponer expensas extraordinarias que superen cuatro veces las ordinarias o cambiar la destinación de bienes comunes) deben quedar expresamente en el orden del día (artículo 46 de la Ley 675 de 2001).' },
    { t: 'nota', texto: AVISO },
  ];
}

function poderes(d) {
  const b = base(d);
  const poder = `${d.ciudad}, ____ de ______________ de ______\n\nSeñores\nASAMBLEA GENERAL DE PROPIETARIOS\n${d.nombre} – Propiedad Horizontal · NIT ${d.nit}\n\nYo, ________________________________________, identificado(a) con C.C. No. ______________, propietario(a) de la unidad privada No. ________ (coeficiente ______ %), otorgo poder amplio y suficiente a ________________________________________, identificado(a) con C.C. No. ______________, para que me represente con voz y voto en la Asamblea General Ordinaria de Propietarios que se realizará el ${b.fechaTxt} a las ${b.horaTxt}, y en su reunión de segunda convocatoria si llegara a realizarse.\n\nFirma del poderdante: ______________________  C.C. ______________\nFirma del apoderado: ______________________  C.C. ______________`;
  return [
    { t: 'portada', kicker: `FORMATO DE PODER DE REPRESENTACIÓN · ${VERSION}`, titulo: 'Poder para asistir y votar en la asamblea', subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Asamblea', `${b.fechaTxt}, ${b.horaTxt}`], ['Uso', 'Uno por cada unidad representada']] },
    { t: 'h1', texto: 'PODER DE REPRESENTACIÓN', salto: true },
    { t: 'p', texto: poder },
    { t: 'h1', texto: 'PODER DE REPRESENTACIÓN', salto: true },
    { t: 'p', texto: poder },
    { t: 'caja', titulo: 'Recomendaciones', texto: 'Reciba los poderes antes de iniciar la reunión y anéxelos al acta. Revise en el reglamento si hay un límite de poderes por persona o restricciones para que el administrador o los miembros del consejo actúen como apoderados.' },
    { t: 'nota', texto: AVISO },
  ];
}

function asistencia(d) {
  const b = base(d);
  const filas = Array.from({ length: 30 }, (_, i) => [String(i + 1), '', '', '', '', '']);
  return [
    { t: 'portada', kicker: `PLANILLA DE ASISTENCIA Y CONTROL DE QUÓRUM · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · Asamblea del ${b.fechaTxt}`, campos: [['Unidades', b.unidadesTxt], ['Quórum para deliberar', 'Más del 50 % de los coeficientes'], ['Hora de inicio', b.horaTxt]] },
    { t: 'h1', texto: 'REGISTRO DE ASISTENCIA', salto: true },
    { t: 'tabla', cols: ['#', 'Unidad', 'Propietario o apoderado', 'Coeficiente %', '¿Poder?', 'Firma'], filas },
    { t: 'h1', texto: 'CONTROL DEL QUÓRUM', salto: true },
    { t: 'tabla', cols: ['Momento', 'Hora', 'Suma de coeficientes presentes %', '¿Hay quórum?'], filas: [['Inicio', '', '', ''], ['Después de 30 minutos', '', '', ''], ['Antes de votar el presupuesto', '', '', ''], ['Antes de las elecciones', '', '', '']] },
    { t: 'caja', titulo: 'Cómo se calcula', texto: 'Sume los coeficientes de las unidades presentes o representadas. Hay quórum para deliberar cuando la suma supera el 50 %. Las decisiones generales se toman con más de la mitad de los coeficientes presentes; las del artículo 46 requieren el 70 % de los coeficientes de la copropiedad.' },
    { t: 'nota', texto: AVISO },
  ];
}

function acta(d) {
  const b = base(d);
  return [
    { t: 'portada', kicker: `MODELO DE ACTA DE ASAMBLEA GENERAL ORDINARIA · ${VERSION}`, titulo: `Acta No. ____ · ${d.nombre}`, subtitulo: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`, campos: [['Fecha', b.fechaTxt], ['Hora de inicio', b.horaTxt], ['Modalidad', b.modalidadTxt]] },
    { t: 'h1', texto: `ACTA No. ____ DE LA ASAMBLEA GENERAL ORDINARIA DE PROPIETARIOS`, salto: true },
    { t: 'p', texto: `En ${d.ciudad}, el ${b.fechaTxt}, siendo las ${b.horaTxt}, en ${d.modalidad === 'virtual' ? 'reunión no presencial' : d.lugar}, se reunieron los propietarios de ${d.nombre} – Propiedad Horizontal (NIT ${d.nit}), previa convocatoria realizada por el administrador el ____ de ______________ de ______, de acuerdo con el artículo 39 de la Ley 675 de 2001.` },
    { t: 'h2', texto: '1. Verificación del quórum' },
    { t: 'p', texto: 'Se verificó la asistencia de ____ propietarios, presentes o representados, que suman el ______ % de los coeficientes de copropiedad. Se declaró que existe quórum para deliberar y decidir.' },
    { t: 'h2', texto: '2. Aprobación del orden del día' },
    { t: 'p', texto: 'Se leyó el orden del día de la convocatoria y fue aprobado por el ______ % de los coeficientes presentes.' },
    { t: 'h2', texto: '3. Elección de presidente y secretario' },
    { t: 'p', texto: 'Fueron elegidos como presidente ______________________ y como secretario ______________________, con el ______ % de los coeficientes presentes.' },
    { t: 'h2', texto: '4. Comisión verificadora del acta' },
    { t: 'p', texto: 'Se designó a ______________________ y ______________________ para revisar y aprobar la presente acta.' },
    { t: 'h2', texto: '5 a 11. Desarrollo de los demás puntos' },
    { t: 'tabla', cols: ['Punto', 'Resumen de lo presentado', 'Decisión', '% de coeficientes a favor'], filas: [['Informe de gestión', '', '', ''], ['Estados financieros', '', '', ''], ['Presupuesto y cuotas', '', '', ''], ['Consejo de administración', '', '', ''], ['Revisor fiscal', '', '', ''], ['Comité de convivencia', '', '', '']] },
    { t: 'h2', texto: '12. Proposiciones y varios' },
    { t: 'p', texto: '______________________________________________________________________________________\n______________________________________________________________________________________' },
    { t: 'p', texto: 'Agotado el orden del día, se levantó la sesión siendo las ______. Para constancia firman:' },
    { t: 'firmas', items: ['PRESIDENTE DE LA ASAMBLEA\nC.C. ____________', 'SECRETARIO DE LA ASAMBLEA\nC.C. ____________', 'COMISIÓN VERIFICADORA\nC.C. ____________', 'COMISIÓN VERIFICADORA\nC.C. ____________'] },
    { t: 'caja', titulo: 'Después de la asamblea', texto: 'El acta debe estar firmada por el presidente y el secretario, y la copia debe quedar a disposición de los propietarios dentro de los 20 días hábiles siguientes a la reunión (artículo 47 de la Ley 675 de 2001). Anexe la planilla de asistencia y los poderes.' },
    { t: 'nota', texto: AVISO },
  ];
}

function guia675(d) {
  return [
    { t: 'portada', kicker: `GUÍA RÁPIDA DE LA LEY 675 PARA LA ASAMBLEA · ${VERSION}`, titulo: 'Plazos, quórum y mayorías', subtitulo: `Preparada para ${d.nombre}`, campos: [['Ciudad', d.ciudad], ['Copropiedad', TIPOS[d.tipo] || TIPOS.residencial]] },
    { t: 'h1', texto: 'LO QUE TODO ADMINISTRADOR DEBE TENER CLARO', salto: true },
    { t: 'tabla', cols: ['Tema', 'Regla general (Ley 675 de 2001)', 'Artículo'], filas: [
      ['Asamblea ordinaria', 'Al menos una vez al año, dentro de los tres meses siguientes al vencimiento de cada período presupuestal.', '39'],
      ['Convocatoria', 'La hace el administrador, con antelación no inferior a 15 días calendario, e indica los temas a tratar.', '39'],
      ['Asamblea extraordinaria', 'Cuando lo exijan necesidades imprevistas o urgentes. Pueden convocarla el administrador, el consejo, el revisor fiscal o propietarios que representen al menos la quinta parte de los coeficientes.', '39'],
      ['Reunión por derecho propio', 'Si no se convoca, la asamblea se reúne el primer día hábil del cuarto mes siguiente al vencimiento del período presupuestal, a las 8:00 p. m., en las instalaciones.', '40'],
      ['Segunda convocatoria', 'Si no hay quórum, se reúne el tercer día hábil siguiente a las 8:00 p. m. y decide con un número plural de propietarios, cualquiera que sea el porcentaje de coeficientes.', '41'],
      ['Reuniones no presenciales', 'Son válidas cuando todos los propietarios o sus representantes pueden deliberar y decidir por comunicación simultánea o sucesiva, y se puede probar.', '42'],
      ['Quórum y mayoría general', 'Deliberación con número plural que represente más de la mitad de los coeficientes; decisiones con más de la mitad de los coeficientes presentes.', '45'],
      ['Mayoría calificada', '70 % de los coeficientes para decisiones como reformar el reglamento, cambiar la destinación de bienes comunes o imponer expensas extraordinarias de más de cuatro veces las ordinarias.', '46'],
      ['Actas', 'Firmadas por presidente y secretario; copia a disposición de los propietarios dentro de los 20 días hábiles siguientes.', '47'],
      ['Fondo de imprevistos', 'Se constituye con un porcentaje de recargo no inferior al 1 % del presupuesto anual de gastos comunes.', '35'],
      ['Intereses de mora', 'Hasta una y media veces el interés bancario corriente, sin superar la tasa máxima legal; la asamblea puede fijar uno inferior.', '30'],
      ['Cobro ejecutivo', 'El certificado de deuda expedido por el administrador presta mérito ejecutivo.', '48'],
    ] },
    { t: 'h1', texto: 'CRONOGRAMA SUGERIDO PARA LA ASAMBLEA ORDINARIA', salto: true },
    { t: 'tabla', cols: ['Cuándo', 'Qué hacer'], filas: [
      ['6 semanas antes', 'Cierre contable, estados financieros, proyecto de presupuesto e informe de gestión.'],
      ['5 semanas antes', 'Reunión del consejo de administración para revisar los documentos.'],
      ['Mínimo 15 días calendario antes', 'Enviar la convocatoria con el orden del día y el formato de poder.'],
      ['1 semana antes', 'Preparar la planilla de asistencia con los coeficientes y el sistema de votación.'],
      ['El día de la asamblea', 'Registro, verificación del quórum, desarrollo del orden del día y elecciones.'],
      ['Hasta 20 días hábiles después', 'Acta firmada y disponible para los propietarios.'],
    ] },
    { t: 'nota', texto: AVISO },
  ];
}

// ---- Plan Administración Total ----
function extraordinaria(d) {
  const b = base(d);
  return [
    { t: 'portada', kicker: `CONVOCATORIA A ASAMBLEA EXTRAORDINARIA Y SEGUNDA CONVOCATORIA · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.ciudad}` , campos: [['Uso', 'Necesidades imprevistas o urgentes'], ['Convoca', 'Administrador, consejo, revisor fiscal o 1/5 de los coeficientes']] },
    { t: 'h1', texto: 'CONVOCATORIA A ASAMBLEA GENERAL EXTRAORDINARIA', salto: true },
    { t: 'p', texto: `${d.ciudad}, ____ de ______________ de ______\n\nSeñores PROPIETARIOS\n${d.nombre} – Propiedad Horizontal · NIT ${d.nit}\n\nDe acuerdo con el artículo 39 de la Ley 675 de 2001, se convoca a ASAMBLEA GENERAL EXTRAORDINARIA DE PROPIETARIOS, para tratar el siguiente asunto imprevisto o urgente: ______________________________________________.\n\nFecha: ______________  Hora: ________  Lugar o enlace: ______________________________\n\nOrden del día:\n1. Verificación del quórum.\n2. Aprobación del orden del día.\n3. Elección de presidente y secretario.\n4. ______________________________________________ (tema que motiva la convocatoria).\n5. Cierre.\n\nEn la asamblea extraordinaria solo pueden tomarse decisiones sobre los temas incluidos en este orden del día.` },
    { t: 'firmas', items: [`${b.admin}\nADMINISTRADOR(A) · ${d.nombre}`] },
    { t: 'h1', texto: 'AVISO DE REUNIÓN DE SEGUNDA CONVOCATORIA', salto: true },
    { t: 'p', texto: `${d.ciudad}, ____ de ______________ de ______\n\nSeñores PROPIETARIOS de ${d.nombre}:\n\nLa asamblea convocada para el día ______________ no se pudo realizar por falta de quórum. De acuerdo con el artículo 41 de la Ley 675 de 2001, la reunión de segunda convocatoria se realizará el tercer día hábil siguiente, es decir el ______________, a las 8:00 p. m., en ______________________. En ella se podrá deliberar y decidir válidamente con un número plural de propietarios, cualquiera que sea el porcentaje de coeficientes representados.` },
    { t: 'firmas', items: [`${b.admin}\nADMINISTRADOR(A) · ${d.nombre}`] },
    { t: 'nota', texto: AVISO },
  ];
}

function presupuesto(d) {
  const anio = Number(d.ejercicio) + 1;
  const rubros = ['Vigilancia y seguridad', 'Aseo y jardinería', 'Servicios públicos de zonas comunes', 'Mantenimiento de ascensores', 'Mantenimiento de bombas y equipos', 'Mantenimiento locativo', 'Pólizas de seguros de bienes comunes', 'Honorarios de administración', 'Honorarios de contabilidad y revisoría fiscal', 'Gastos bancarios y papelería', 'Imprevistos y otros'];
  const filas = rubros.map((r) => [r, '', '', '']);
  filas.push(['Subtotal gastos comunes', '', '', '']);
  filas.push(['Fondo de imprevistos (mínimo 1 % del presupuesto, Art. 35)', '', '', '']);
  filas.push(['TOTAL PRESUPUESTO', '', '', '']);
  return [
    { t: 'portada', kicker: `MODELO DE PRESUPUESTO ANUAL Y CUOTAS DE ADMINISTRACIÓN · ${VERSION}`, titulo: `Presupuesto ${anio}`, subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Unidades', base(d).unidadesTxt], ['Cuota actual de referencia', d.cuota ? cop(d.cuota) : '__________']] },
    { t: 'h1', texto: `PRESUPUESTO DE INGRESOS Y GASTOS ${anio}`, salto: true },
    { t: 'tabla', cols: ['Rubro', `Ejecutado ${d.ejercicio}`, `Presupuesto ${anio}`, 'Variación %'], filas },
    { t: 'h1', texto: 'CÁLCULO DE LA CUOTA POR UNIDAD' },
    { t: 'p', texto: 'Cuota mensual de cada unidad = (Total presupuesto anual ÷ 12) × coeficiente de la unidad.\n\nEjemplo: con un presupuesto anual de $120.000.000, el gasto mensual es $10.000.000. Una unidad con coeficiente de 1,25 % paga $125.000 al mes.' },
    { t: 'tabla', cols: ['Unidad', 'Coeficiente %', 'Cuota mensual', 'Cuota anual'], filas: Array.from({ length: 12 }, () => ['', '', '', '']) },
    { t: 'caja', titulo: 'Para la asamblea', texto: 'Presente la comparación entre lo ejecutado y lo presupuestado, explique cada aumento y someta a votación el presupuesto y la cuota resultante.' },
    { t: 'nota', texto: AVISO },
  ];
}

function cobro(d) {
  const b = base(d);
  const enc = `${d.ciudad}, ____ de ______________ de ______\n\nSeñor(a): ______________________________\nPropietario(a) de la unidad ________\n${d.nombre} – Propiedad Horizontal\n\n`;
  return [
    { t: 'portada', kicker: `CARTAS DE COBRO DE CUOTAS EN MORA Y CERTIFICADO DE DEUDA · ${VERSION}`, titulo: 'Gestión de cartera', subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Administrador', b.admin], ['Uso', 'Tres niveles de cobro + certificado para cobro ejecutivo']] },
    { t: 'h1', texto: 'CARTA 1 — RECORDATORIO AMABLE', salto: true },
    { t: 'p', texto: `${enc}Ref.: Recordatorio de cuotas de administración pendientes.\n\nLe recordamos que a la fecha su unidad presenta un saldo pendiente de $______________, correspondiente a ______ cuota(s) de administración. Le invitamos a ponerse al día o a comunicarse con la administración para acordar una forma de pago.\n\nCordialmente,\n${b.admin}\nAdministrador(a)` },
    { t: 'h1', texto: 'CARTA 2 — REQUERIMIENTO FORMAL', salto: false },
    { t: 'p', texto: `${enc}Ref.: Requerimiento de pago de cuotas en mora.\n\nA pesar de nuestro recordatorio, su unidad mantiene un saldo vencido de $______________ por concepto de cuotas de administración, más los intereses de mora causados conforme al artículo 30 de la Ley 675 de 2001. Le solicitamos cancelar el total o suscribir un acuerdo de pago dentro de los próximos diez (10) días calendario.\n\nCordialmente,\n${b.admin}\nAdministrador(a)` },
    { t: 'h1', texto: 'CARTA 3 — AVISO PREVIO A COBRO JURÍDICO', salto: true },
    { t: 'p', texto: `${enc}Ref.: Último aviso antes de iniciar cobro jurídico.\n\nSu unidad registra una deuda de $______________ por cuotas de administración e intereses de mora. Si en los próximos cinco (5) días hábiles no se cancela o no se firma un acuerdo de pago, la administración iniciará el proceso ejecutivo con base en el certificado de deuda, que presta mérito ejecutivo según el artículo 48 de la Ley 675 de 2001. Los costos del proceso podrán ser cobrados al deudor.\n\nCordialmente,\n${b.admin}\nAdministrador(a)` },
    { t: 'h1', texto: 'CERTIFICADO DE DEUDA (ARTÍCULO 48 DE LA LEY 675 DE 2001)', salto: true },
    { t: 'p', texto: `EL SUSCRITO ADMINISTRADOR Y REPRESENTANTE LEGAL DE ${d.nombre.toUpperCase()} – PROPIEDAD HORIZONTAL, NIT ${d.nit}\n\nCERTIFICA:\n\nQue el (la) señor(a) ______________________________, identificado(a) con C.C. No. ______________, propietario(a) de la unidad ________, adeuda a la copropiedad a la fecha las siguientes sumas:` },
    { t: 'tabla', cols: ['Período', 'Concepto', 'Valor cuota', 'Intereses de mora', 'Total'], filas: Array.from({ length: 8 }, () => ['', 'Cuota de administración', '', '', '']).concat([['', 'TOTAL ADEUDADO', '', '', '']]) },
    { t: 'p', texto: `Se expide en ${d.ciudad}, el ____ de ______________ de ______, para efectos del cobro ejecutivo.` },
    { t: 'firmas', items: [`${b.admin}\nADMINISTRADOR(A) Y REPRESENTANTE LEGAL · C.C. ${b.ccAdmin}`] },
    { t: 'nota', texto: AVISO },
  ];
}

function pazSalvo(d) {
  const b = base(d);
  return [
    { t: 'portada', kicker: `CERTIFICADO DE PAZ Y SALVO · ${VERSION}`, titulo: d.nombre, subtitulo: `NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`, campos: [['Uso', 'Venta, arriendo o trámites de la unidad']] },
    { t: 'h1', texto: 'CERTIFICADO DE PAZ Y SALVO POR CUOTAS DE ADMINISTRACIÓN', salto: true },
    { t: 'p', texto: `EL SUSCRITO ADMINISTRADOR DE ${d.nombre.toUpperCase()} – PROPIEDAD HORIZONTAL, NIT ${d.nit}\n\nCERTIFICA:\n\nQue la unidad privada No. ________, de propiedad de ______________________________, identificado(a) con C.C. No. ______________, se encuentra a PAZ Y SALVO por concepto de cuotas ordinarias y extraordinarias de administración, intereses de mora y sanciones hasta el mes de ______________ de ______.\n\nSe expide a solicitud del interesado en ${d.ciudad}, el ____ de ______________ de ______.` },
    { t: 'firmas', items: [`${b.admin}\nADMINISTRADOR(A) · C.C. ${b.ccAdmin}`] },
    { t: 'nota', texto: AVISO },
  ];
}

function informe(d) {
  return [
    { t: 'portada', kicker: `PLANTILLA DE INFORME DE GESTIÓN DEL ADMINISTRADOR · ${VERSION}`, titulo: `Informe de gestión ${d.ejercicio}`, subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Presenta', base(d).admin], ['Para', 'Asamblea General Ordinaria']] },
    { t: 'h1', texto: `INFORME DE GESTIÓN · EJERCICIO ${d.ejercicio}`, salto: true },
    { t: 'h2', texto: '1. Presentación' },
    { t: 'p', texto: `Señores propietarios: presento el informe de las actividades realizadas en ${d.nombre} durante el ejercicio ${d.ejercicio}, en cumplimiento del artículo 51 de la Ley 675 de 2001.` },
    { t: 'h2', texto: '2. Gestión administrativa' },
    { t: 'tabla', cols: ['Tema', 'Qué se hizo', 'Resultado'], filas: [['Contratos (vigilancia, aseo, mantenimiento)', '', ''], ['Pólizas de bienes comunes', '', ''], ['Reuniones del consejo', '', ''], ['Atención de solicitudes de propietarios', '', '']] },
    { t: 'h2', texto: '3. Mantenimiento y obras' },
    { t: 'tabla', cols: ['Obra o mantenimiento', 'Valor', 'Estado'], filas: Array.from({ length: 6 }, () => ['', '', '']) },
    { t: 'h2', texto: '4. Cartera' },
    { t: 'tabla', cols: ['Indicador', 'Inicio del año', 'Cierre del año'], filas: [['Unidades en mora', '', ''], ['Valor total en mora', '', ''], ['Procesos de cobro jurídico', '', ''], ['Acuerdos de pago', '', '']] },
    { t: 'h2', texto: '5. Convivencia y seguridad' },
    { t: 'p', texto: '______________________________________________________________________________________' },
    { t: 'h2', texto: '6. Proyectos propuestos para el próximo año' },
    { t: 'lista', items: ['____________________________________________', '____________________________________________', '____________________________________________'] },
    { t: 'nota', texto: AVISO },
  ];
}

function convivencia(d) {
  return [
    { t: 'portada', kicker: `FORMATOS DE CONVIVENCIA · ${VERSION}`, titulo: 'Quejas y comité de convivencia', subtitulo: `${d.nombre} · NIT ${d.nit}`, campos: [['Base', 'Artículo 58 de la Ley 675 de 2001 y manual de convivencia']] },
    { t: 'h1', texto: 'FORMATO DE QUEJA O SOLICITUD DE CONVIVENCIA', salto: true },
    { t: 'tabla', cols: ['Dato', 'Respuesta'], filas: [['Fecha', ''], ['Nombre de quien presenta la queja', ''], ['Unidad', ''], ['Teléfono', ''], ['Unidad o persona a quien se refiere', ''], ['Descripción de los hechos (fecha, hora, qué pasó)', ''], ['¿Hay pruebas? (fotos, videos, testigos)', ''], ['Qué solicita', '']] },
    { t: 'firmas', items: ['Firma de quien presenta la queja', 'Recibido por (administración)'] },
    { t: 'h1', texto: 'CITACIÓN A DILIGENCIA DE CONCILIACIÓN ANTE EL COMITÉ DE CONVIVENCIA', salto: true },
    { t: 'p', texto: `${d.ciudad}, ____ de ______________ de ______\n\nSeñor(a): ______________________________ · Unidad ________\n\nEl Comité de Convivencia de ${d.nombre} le invita a una reunión el día ______________ a las ________ en ______________________, con el fin de buscar una solución amigable a la situación reportada sobre ______________________________. El comité actúa como instancia de conciliación según el artículo 58 de la Ley 675 de 2001 y el manual de convivencia de la copropiedad.\n\nAtentamente,\nComité de Convivencia` },
    { t: 'h1', texto: 'ACTA DE COMPROMISO DE CONVIVENCIA', salto: true },
    { t: 'p', texto: 'En la fecha ____________, ante el Comité de Convivencia, las partes ______________________ (unidad ____) y ______________________ (unidad ____) acuerdan:\n1. ______________________________________________\n2. ______________________________________________\n3. ______________________________________________\nEl incumplimiento de estos compromisos podrá dar lugar a las sanciones previstas en el reglamento de propiedad horizontal.' },
    { t: 'firmas', items: ['Parte 1', 'Parte 2', 'Comité de Convivencia'] },
    { t: 'nota', texto: AVISO },
  ];
}

// Las columnas se escriben como texto; el renderizador las necesita como { titulo, ancho }
function normalizar(fn) {
  return (d) => fn(d).map((b) => {
    if (b.t !== 'tabla' || typeof b.cols[0] !== 'string') return b;
    const peso = (c) => (c === '#' || c === 'Artículo' ? 0.4 : c.length <= 8 ? 0.8 : 1.4);
    const total = b.cols.reduce((n, c) => n + peso(c), 0);
    return { ...b, cols: b.cols.map((c) => ({ titulo: c, ancho: peso(c) / total })) };
  });
}
const DOCS = { convocatoria, ordenDia, poderes, asistencia, acta, guia675, extraordinaria, presupuesto, cobro, pazSalvo, informe, convivencia };
for (const k of Object.keys(DOCS)) DOCS[k] = normalizar(DOCS[k]);

module.exports = { VERSION, AVISO, ...DOCS };
