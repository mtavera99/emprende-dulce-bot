// Contenido jurídico completo del Kit Blindaje para Propietarios / Arrendadores (Ley 820 de 2003)
const F = require('../sanidad/fechas');
const { TIPOS_INMUEBLE } = require('./datos');

const VERSION = 'Edición 2026-2027 · Ley 820 de 2003 y Código de Comercio Colombia';

function contratoLey820(d) {
  const fIni = F.larga(F.fecha(d.inicio));
  const penal = '$' + (d.canon * 2).toLocaleString('es-CO') + ' COP';
  return [
    { t: 'portada', kicker: `CONTRATO DE ARRENDAMIENTO DE VIVIENDA URBANA · ${VERSION}`, titulo: d.direccion, subtitulo: `Arrendador: ${d.nombre} · Canon mensual: ${d.canonTexto}`, campos: [['Arrendador', `${d.nombre} · C.C./NIT ${d.cedula}`], ['Arrendatario', `${d.inquilino} · C.C. ${d.cedulaInquilino}`], ['Codeudor Solidario', `${d.codeudor} · C.C. ${d.cedulaCodeudor}`], ['Ciudad y Fecha', `${d.ciudad}, ${fIni}`]] },
    { t: 'h1', texto: 'CONTRATO DE ARRENDAMIENTO DE VIVIENDA URBANA (LEY 820 DE 2003)', salto: true },
    { t: 'p', texto: `Entre los suscritos a saber: ${d.nombre}, mayor de edad, identificado(a) con C.C./NIT No. ${d.cedula}, quien en adelante se denominará EL ARRENDADOR; y ${d.inquilino}, mayor de edad, identificado(a) con C.C. No. ${d.cedulaInquilino}, quien se denominará EL ARRENDATARIO, junto con ${d.codeudor}, identificado(a) con C.C. No. ${d.cedulaCodeudor}, en calidad de CODEUDOR SOLIDARIO, hemos convenido celebrar el presente Contrato de Arrendamiento de Vivienda Urbana regido por la Ley 820 de 2003 y las siguientes cláusulas:` },
    { t: 'lista', items: [
      `PRIMERA — OBJETO E INMUEBLE: EL ARRENDADOR entrega a título de arrendamiento a EL ARRENDATARIO el inmueble ubicado en ${d.direccion} (${d.ciudad}), matrícula inmobiliaria No. ${d.matricula}, destinado exclusivamente a VIVIENDA FAMILIAR. Queda estrictamente prohibido el subarriendo total o parcial, hospedaje turístico (Airbnb/renta corta) o cambio de destinación sin autorización escrita.`,
      `SEGUNDA — CANON Y FORMA DE PAGO: El canon mensual es de ${d.canonTexto}, pagadero por anticipado dentro de los primeros ${d.diaPago} días calendario de cada mes. La mera tolerancia en recibir pagos tardíos no modifica el plazo ni constituye novación.`,
      'TERCERA — REAJUSTE ANUAL (IPC): Cada doce (12) meses de ejecución del contrato, el canon se incrementará automáticamente en un porcentaje igual al 100 % del Índice de Precios al Consumidor (IPC) certificado por el DANE para el año calendario inmediatamente anterior (Art. 20 Ley 820 de 2003).',
      `CUARTA — DURACIÓN Y PRÓRROGA: El término inicial será de ${d.duracionMeses} meses contados a partir del ${fIni}. Se prorrogará automáticamente por períodos iguales salvo preaviso escrito con tres (3) meses de antelación al vencimiento.`,
      'QUINTA — SERVICIOS PÚBLICOS Y ADMINISTRACIÓN: Corren por cuenta exclusiva de EL ARRENDATARIO los servicios públicos domiciliarios (agua, energía, gas, internet) y la cuota de administración si aplica. El incumplimiento de dos (2) facturas faculta la terminación inmediata.',
      `SEXTA — CLÁUSULA PENAL Y MÉRITO EJECUTIVO: El incumplimiento de cualquiera de las obligaciones por parte de EL ARRENDATARIO causará a favor de EL ARRENDADOR una sanción equivalente a dos (2) cánones vigentes (${penal}), exigible por vía ejecutiva sin necesidad de requerimiento judicial previo (Art. 422 C.G.P.). El presente contrato presta mérito ejecutivo para el cobro de cánones, intereses, servicios públicos, daños y cláusula penal.`,
      'SÉPTIMA — SOLIDARIDAD DEL CODEUDOR Y RENUNCIA A REQUERIMIENTOS: EL CODEUDOR se obliga solidaria e indivisiblemente con EL ARRENDATARIO durante el término inicial y todas sus prórrogas hasta la restitución real y material del inmueble a paz y salvo. Ambas partes renuncian expresamente a los requerimientos privados o judiciales de constitución en mora (Art. 2035 C.C.).',
      'OCTAVA — INVENTARIO Y RESTITUCIÓN: EL ARRENDATARIO declara recibir el inmueble en perfecto estado conforme al Acta de Entrega e Inventario anexa y se obliga a restituirlo en las mismas condiciones, salvo el deterioro natural por uso legítimo.',
    ] },
    { t: 'firmas', items: [`${d.nombre}\nARRENDADOR · C.C. ${d.cedula}`, `${d.inquilino}\nARRENDATARIO · C.C. ${d.cedulaInquilino}`, `${d.codeudor}\nCODEUDOR SOLIDARIO · C.C. ${d.cedulaCodeudor}`] },
  ];
}

function contratoLocal(d) {
  const fIni = F.larga(F.fecha(d.inicio));
  const penal = '$' + (d.canon * 2).toLocaleString('es-CO') + ' COP';
  return [
    { t: 'portada', kicker: `CONTRATO DE ARRENDAMIENTO DE LOCAL COMERCIAL · ${VERSION}`, titulo: d.direccion, subtitulo: `Código de Comercio Art. 518-524 · Canon: ${d.canonTexto}`, campos: [['Arrendador', `${d.nombre} · C.C./NIT ${d.cedula}`], ['Arrendatario', d.inquilino], ['Codeudor', d.codeudor], ['Ciudad y Fecha', `${d.ciudad}, ${fIni}`]] },
    { t: 'h1', texto: 'CONTRATO DE ARRENDAMIENTO DE LOCAL COMERCIAL / OFICINA', salto: true },
    { t: 'p', texto: `Celebrado en ${d.ciudad} el ${fIni}, entre ${d.nombre} (C.C./NIT ${d.cedula}, ARRENDADOR), ${d.inquilino} (C.C. ${d.cedulaInquilino}, ARRENDATARIO) y ${d.codeudor} (C.C. ${d.cedulaCodeudor}, CODEUDOR SOLIDARIO), respecto del inmueble comercial ubicado en ${d.direccion} (Matrícula ${d.matricula}).` },
    { t: 'lista', items: [
      `1. CANON Y PAGO: ${d.canonTexto} mensuales (+ IVA si aplica según régimen), pagaderos dentro de los primeros ${d.diaPago} días de cada mes.`,
      `2. PLAZO Y REAJUSTE: Duración de ${d.duracionMeses} meses desde el ${fIni}. Reajuste anual pactado de IPC + 2 % (en contratos comerciales el incremento es de libre acuerdo entre las partes).`,
      '3. DESTINACIÓN Y LICENCIAS: Uso comercial lícito autorizado. EL ARRENDATARIO asume todos los permisos (Cámara de Comercio, Sayco, Bomberos, Secretaría de Salud) y exime al ARRENDADOR de cualquier multa o sellamiento.',
      `4. CLÁUSULA PENAL Y MÉRITO EJECUTIVO: Sanción de ${penal} por incumplimiento, renuncia a requerimientos en mora y solidaridad total del codeudor hasta entrega real del local.`,
    ] },
    { t: 'firmas', items: [`${d.nombre}\nARRENDADOR`, `${d.inquilino}\nARRENDATARIO`, `${d.codeudor}\nCODEUDOR SOLIDARIO`] },
  ];
}

function inventarioEntrega(d) {
  const fIni = F.larga(F.fecha(d.inicio));
  return [
    { t: 'portada', kicker: `ACTA DE ENTREGA E INVENTARIO DETALLADO · ${VERSION}`, titulo: d.direccion, subtitulo: `Respaldo fotográfico y estado real del inmueble · ${d.ciudad}`, campos: [['Propietario', `${d.nombre} · C.C. ${d.cedula}`], ['Arrendatario', d.inquilino], ['Tipo', (TIPOS_INMUEBLE[d.tipo] || TIPOS_INMUEBLE.apartamento).nombre], ['Fecha de entrega', fIni]] },
    { t: 'h1', texto: 'Inventario zona por zona y lectura de contadores', salto: true },
    { t: 'tabla', cols: [{ titulo: 'Zona / Elemento', ancho: 0.34 }, { titulo: 'Estado (B/R/M)', ancho: 0.16, align: 'center' }, { titulo: 'Observaciones / Cantidad', ancho: 0.50 }], filas: [
      ['Puerta principal, chapa y llaves entregadas', '', 'Juego de ___ llaves · Control/Tag: ___'],
      ['Sala / Comedor (pisos, paredes, pintura, ventanas)', '', ''],
      ['Cocina (mesón, estufa, campana, gabinetes, grifería)', '', ''],
      ['Baño(s) (sanitario, lavamanos, ducha, espejo, división)', '', ''],
      ['Alcoba(s) (clóset, puertas, pisos, pintura, tomas)', '', ''],
      ['Zona de ropas / Lavadero / Calentador', '', ''],
      ['Parqueadero / Depósito / Citófono', '', ''],
      ['Contador Energía (lectura inicial)', '', 'Lectura: ____________ kWh'],
      ['Contador Agua (lectura inicial)', '', 'Lectura: ____________ m³'],
      ['Contador Gas Natural (lectura inicial)', '', 'Lectura: ____________ m³'],
    ] },
    { t: 'caja', titulo: 'Constancia de recibo a satisfacción', texto: `Las partes dejan constancia de que en la fecha ${fIni} se entrega el inmueble ubicado en ${d.direccion} (${d.ciudad}) en las condiciones aquí descritas y respaldadas con registro fotográfico enviado por WhatsApp/correo.` },
    { t: 'firmas', items: [`${d.nombre}\nARRENDADOR · C.C. ${d.cedula}`, `${d.inquilino}\nARRENDATARIO · C.C. ${d.cedulaInquilino}`] },
  ];
}

function pagareCarta(d) {
  const fIni = F.larga(F.fecha(d.inicio));
  return [
    { t: 'portada', kicker: `PAGARÉ EN BLANCO + CARTA DE INSTRUCCIONES · ${VERSION}`, titulo: 'Respaldo Ejecutivo de Arrendamiento', subtitulo: `A favor de: ${d.nombre} · Inmueble: ${d.direccion}`, campos: [['Acreedor', `${d.nombre} · C.C. ${d.cedula}`], ['Deudor', `${d.inquilino} · C.C. ${d.cedulaInquilino}`], ['Codeudor', `${d.codeudor} · C.C. ${d.cedulaCodeudor}`], ['Ciudad', d.ciudad]] },
    { t: 'h1', texto: '1. PAGARÉ CON ESPACIOS EN BLANCO (ART. 622 CÓDIGO DE COMERCIO)', salto: true },
    { t: 'p', texto: `PAGARÉ No. ______ · VALOR CAPITAL: $______________________ · INTERESES: $______________________ · FECHA DE VENCIMIENTO: ______________________\n\nNosotros, ${d.inquilino} (C.C. ${d.cedulaInquilino}) y ${d.codeudor} (C.C. ${d.cedulaCodeudor}), declaramos que debemos y pagaremos solidaria e incondicionalmente a la orden de ${d.nombre} (C.C./NIT ${d.cedula}), en la ciudad de ${d.ciudad}, la suma de dinero que se indique en la casilla de valor capital, correspondiente a obligaciones insolutas derivadas del contrato de arrendamiento del inmueble ubicado en ${d.direccion}. En caso de mora, pagaremos la tasa máxima legal vigente certificada por la Superintendencia Financiera.` },
    { t: 'h1', texto: '2. CARTA DE INSTRUCCIONES PARA LLENAR EL PAGARÉ', salto: true },
    { t: 'p', texto: `${d.ciudad}, ${fIni}\nSeñor(a): ${d.nombre}\n\nDe conformidad con el artículo 622 del Código de Comercio, autorizamos expresa e irrevocablemente a usted o a quien represente sus derechos para diligenciar los espacios en blanco del Pagaré anexo sin previo aviso, bajo las siguientes instrucciones:\n1. CUANTÍA: Será igual al monto total de cánones de arrendamiento vencidos, cuotas de administración, facturas de servicios públicos pendientes, reparaciones por daños al inmueble y cláusula penal derivada del contrato del inmueble ${d.direccion}.\n2. FECHA DE VENCIMIENTO: Será la del día en que se diligencie el título valor.\n3. EXIGIBILIDAD: Presta mérito ejecutivo inmediato sin necesidad de protesto ni requerimiento judicial.` },
    { t: 'firmas', items: [`${d.inquilino}\nDEUDOR · C.C. ${d.cedulaInquilino}\nHuella:`, `${d.codeudor}\nCODEUDOR SOLIDARIO · C.C. ${d.cedulaCodeudor}\nHuella:`] },
  ];
}

function cartasLegales(d) {
  const fIni = F.larga(F.fecha(d.inicio));
  return [
    { t: 'portada', kicker: `PACK DE 4 CARTAS LEGALES PERSONALIZADAS · ${VERSION}`, titulo: 'Mora, Preaviso, Incremento IPC y Paz y Salvo', subtitulo: `Propietario: ${d.nombre} · Inmueble: ${d.direccion}`, campos: [['Propietario', d.nombre], ['Inquilino', d.inquilino], ['Canon actual', d.canonTexto], ['Ciudad', d.ciudad]] },
    { t: 'h1', texto: 'CARTA 1 — REQUERIMIENTO FORMAL DE MORA Y AVISO DE TERMINACIÓN', salto: true },
    { t: 'p', texto: `${d.ciudad}, ${fIni}\nSeñor(a): ${d.inquilino} (y Codeudor ${d.codeudor})\nRef.: Requerimiento de pago canon en mora — Inmueble ${d.direccion}.\n\nLe informo que a la fecha se encuentra vencido el canon de arrendamiento (${d.canonTexto}) correspondiente al mes de ______________. Le concedo un plazo perentorio de tres (3) días hábiles para ponerse al día. De persistir el incumplimiento, daré por terminado el contrato por justa causa (Art. 22 Ley 820/2003) e iniciaré proceso de restitución y cobro ejecutivo con cláusula penal.\nAtentamente, ${d.nombre} · C.C. ${d.cedula}.` },
    { t: 'h1', texto: 'CARTA 2 — PREAVISO LEGAL DE NO RENOVACIÓN (3 MESES ANTES)', salto: false },
    { t: 'p', texto: `${d.ciudad}, ____________\nSeñor(a): ${d.inquilino}\nRef.: Preaviso de terminación de contrato — Art. 22 Ley 820 de 2003.\n\nCon la antelación legal de tres (3) meses previos al vencimiento del período contractual del inmueble ${d.direccion}, le notifico formalmente mi decisión de NO prorrogar el contrato de arrendamiento. El inmueble deberá ser restituido a paz y salvo el día ____________.\nAtentamente, ${d.nombre} · C.C. ${d.cedula}.` },
    { t: 'h1', texto: 'CARTA 3 — NOTIFICACIÓN DE INCREMENTO ANUAL DEL CANON (IPC)', salto: true },
    { t: 'p', texto: `${d.ciudad}, ____________\nSeñor(a): ${d.inquilino}\nRef.: Reajuste anual del canon de arrendamiento (Art. 20 Ley 820/2003).\n\nAl cumplirse 12 meses de ejecución del contrato del inmueble ${d.direccion}, le notifico que a partir del mes de ____________ el canon mensual (${d.canonTexto}) tendrá el reajuste legal del ____ % correspondiente al IPC certificado por el DANE, quedando en un nuevo valor mensual de $______________.\nAtentamente, ${d.nombre} · C.C. ${d.cedula}.` },
    { t: 'h1', texto: 'CARTA 4 — ACTA DE RESTITUCIÓN DE INMUEBLE Y PAZ Y SALVO', salto: false },
    { t: 'p', texto: `En ${d.ciudad}, el día ____________, ${d.inquilino} hace entrega real y material de las llaves del inmueble ${d.direccion} a ${d.nombre}. Observaciones de daños/servicios pendientes: ________________________. Valor a descontar o paz y salvo total: ________________________.` },
    { t: 'firmas', items: [`${d.nombre}\nARRENDADOR`, `${d.inquilino}\nARRENDATARIO`] },
  ];
}

function checklistEstudio(d) {
  return [
    { t: 'portada', kicker: `CHECKLIST ANTI-MOROSOS PARA PROPIETARIOS · ${VERSION}`, titulo: 'Cómo Filtrar Inquilinos Antes de Entregar Llaves', subtitulo: `Guía práctica para ${d.nombre} · ${d.ciudad}`, campos: [['Inmueble', d.direccion], ['Canon', d.canonTexto]] },
    { t: 'h1', texto: '7 filtros obligatorios antes de firmar contrato y entregar llaves', salto: true },
    { t: 'lista', items: [
      '1. Regla de ingresos 2X: exige certificación laboral reciente + últimos 3 desprendibles de nómina (o extractos bancarios de 3 meses si es independiente) que demuestren ingresos mínimos de 2 veces el valor del canon.',
      '2. Codeudor solidario con finca raíz o ingresos estables: solicita certificado de tradición y libertad reciente (<30 días) libre de patrimonio de familia o afectación a vivienda familiar.',
      '3. Verifica antecedentes gratis en línea: consulta Procuraduría, Policía Nacional y Rama Judicial (procesos de restitución o ejecutivos anteriores).',
      '4. Llama directamente a la empresa y al arrendador anterior (confirma que el teléfono sea de la empresa real, no de un amigo).',
      '5. Autenticación en notaría del Contrato + Pagaré + Carta de Instrucciones (cuesta ~$15.000 por firma y te blinda 100% ante un juez).',
      '6. Video + fotos del inmueble el mismo día de entrega, enviados por WhatsApp con el mensaje "Adjunto estado inicial conforme al Acta de Inventario".',
      '7. Nunca entregues llaves sin haber recibido el primer canon anticipado y todos los documentos firmados.',
    ] },
  ];
}

module.exports = { VERSION, contratoLey820, contratoLocal, inventarioEntrega, pagareCarta, cartasLegales, checklistEstudio };
