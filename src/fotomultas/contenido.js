// Contenido jurídico completo del Kit de Fotomultas y Prescripción de Comparendos Colombia
const F = require('../sanidad/fechas');
const { TIPOS_CASO, VEHICULOS } = require('./datos');

const VERSION = 'Edición 2026-2027 · Ley 769/2002 · Sentencia C-038/2020 · Ley 1755/2015';

function peticionPrescripcion(d) {
  const hoy = F.larga(F.fecha(d.inicio));
  const fComp = F.larga(F.fecha(d.fechaComparendo));
  return [
    { t: 'portada', kicker: `DERECHO DE PETICIÓN · PRESCRIPCIÓN ART. 159 LEY 769 · ${VERSION}`, titulo: `Comparendo No. ${d.comparendo}`, subtitulo: `Solicitante: ${d.nombre} · Placa ${d.placa}`, campos: [['Cédula', d.cedula], ['Placa', d.placa], ['Entidad', d.secretaria], ['Ciudad y fecha', `${d.ciudad}, ${hoy}`]] },
    { t: 'h1', texto: 'DERECHO DE PETICIÓN — SOLICITUD DE PRESCRIPCIÓN DE COMPARENDO', salto: true },
    { t: 'p', texto: `${d.ciudad}, ${hoy}\n\nSeñores:\n${d.secretaria.toUpperCase()}\nOficina de Cobro Coactivo / Subdirección de Contravenciones\nCiudad.` },
    { t: 'p', texto: `ASUNTO: DERECHO DE PETICIÓN (Art. 23 C.P. y Ley 1755 de 2015) — SOLICITUD DE DECLARATORIA DE PRESCRIPCIÓN Y DESCARGUE EN SIMIT DEL COMPARENDO No. ${d.comparendo} (PLACA ${d.placa}).` },
    { t: 'p', texto: `Yo, ${d.nombre}, mayor de edad, identificado(a) con cédula de ciudadanía No. ${d.cedula}, domiciliado(a) en ${d.direccion} (${d.ciudad}), en ejercicio del derecho fundamental de petición consagrado en el artículo 23 de la Constitución Política y la Ley 1755 de 2015, respetuosamente solicito se declare la PRESCRIPCIÓN de la acción de cobro del comparendo No. ${d.comparendo}, impuesto el ${fComp} sobre el vehículo tipo ${VEHICULOS[d.vehiculo] || 'Vehículo'} de placas ${d.placa} (valor aproximado ${d.valorMulta}).` },
    { t: 'h2', texto: 'I. HECHOS' },
    { t: 'lista', items: [
      `1. En el sistema integrado de información sobre multas y sanciones por infracciones de tránsito (SIMIT) figura registrado a mi nombre el comparendo No. ${d.comparendo} con fecha ${fComp}, asociado a la placa ${d.placa}.`,
      `2. A la fecha de presentación de esta petición (${hoy}), han transcurrido aproximadamente ${d.anios} años desde la ocurrencia de los hechos sin que la administración haya culminado eficazmente el cobro dentro del término legal perentorio.`,
      '3. De acuerdo con la normativa vigente, la acción de cobro de las sanciones por infracciones de tránsito prescribe en tres (3) años contados a partir de la ocurrencia del hecho, o en tres (3) años adicionales contados desde la notificación debida del mandamiento de pago en proceso de cobro coactivo (Art. 159 Ley 769 de 2002 y Art. 818 del Estatuto Tributario).',
      '4. La permanencia de este registro prescrito en SIMIT y RUNT vulnera mis derechos fundamentales al debido proceso (Art. 29 C.P.), al habeas data y a la libre movilidad/trabajo al impedir trámites ante organismos de tránsito.',
    ] },
    { t: 'h2', texto: 'II. FUNDAMENTOS DE DERECHO' },
    { t: 'lista', items: [
      'Artículo 23 de la Constitución Política de Colombia y Ley 1755 de 2015 (término de respuesta de 15 días hábiles).',
      'Artículo 159 de la Ley 769 de 2002 (Código Nacional de Tránsito), modificado por el Art. 206 del Decreto Ley 019 de 2012: prescripción de tres (3) años y obligación de la autoridad de tránsito de declararla de oficio o a solicitud de parte.',
      'Artículo 818 del Estatuto Tributario Nacional y jurisprudencia unificada del Consejo de Estado (Sección Cuarta / Concepto Sala de Consulta 2019): la interrupción con mandamiento de pago exige notificación personal en debida forma y reinicia un nuevo término máximo de tres (3) años.',
    ] },
    { t: 'h2', texto: 'III. PETICIONES CONCRETAS' },
    { t: 'lista', items: [
      `PRIMERA: Declarar la PRESCRIPCIÓN de la acción de cobro respecto del comparendo No. ${d.comparendo} (placa ${d.placa}) y cualquier resolución sancionatoria o mandamiento de pago derivado del mismo.`,
      'SEGUNDA: Ordenar el descargue, actualización y eliminación inmediata del registro en las plataformas SIMIT, RUNT y base de datos interna de la Secretaría de Movilidad.',
      'TERCERA: En caso de alegar interrupción de la prescripción, remitir copia íntegra y legible de: (a) resolución sancionatoria, (b) mandamiento de pago, y (c) constancia de notificación personal efectiva (guía de correo certificado con acuse de recibido o aviso debidamente surtido).',
      'CUARTA: Responder de fondo dentro de los quince (15) días hábiles siguientes conforme a la Ley 1755 de 2015.',
    ] },
    { t: 'h2', texto: 'IV. NOTIFICACIONES' },
    { t: 'p', texto: `Recibiré respuesta preferentemente al correo electrónico: ${d.correo || '[escribir tu correo electrónico]'}, al teléfono ${d.telefono}, o en la dirección física ${d.direccion}, ${d.ciudad}.` },
    { t: 'firmas', items: [`${d.nombre}\nC.C. ${d.cedula}\nTel: ${d.telefono}`] },
  ];
}

function revocatoriaC038(d) {
  const hoy = F.larga(F.fecha(d.inicio));
  const fComp = F.larga(F.fecha(d.fechaComparendo));
  return [
    { t: 'portada', kicker: `REVOCATORIA DIRECTA · SENTENCIA C-038 DE 2020 · ${VERSION}`, titulo: `Fotomulta No. ${d.comparendo}`, subtitulo: `Indebida Notificación y Plena Identificación del Conductor · Placa ${d.placa}`, campos: [['Solicitante', d.nombre], ['Cédula', d.cedula], ['Entidad', d.secretaria], ['Fecha', hoy]] },
    { t: 'h1', texto: 'SOLICITUD DE REVOCATORIA DIRECTA — SENTENCIA C-038 DE 2020 E INDEBIDA NOTIFICACIÓN', salto: true },
    { t: 'p', texto: `${d.ciudad}, ${hoy}\n\nSeñores:\n${d.secretaria.toUpperCase()}\nInspección de Tránsito / Oficina Jurídica\nCiudad.` },
    { t: 'p', texto: `ASUNTO: SOLICITUD DE REVOCATORIA DIRECTA (Art. 93 CPACA) Y DERECHO DE PETICIÓN — COMPARENDO ELECTRÓNICO / FOTOMULTA No. ${d.comparendo} · PLACA ${d.placa}.` },
    { t: 'p', texto: `Yo, ${d.nombre}, identificado(a) con C.C. No. ${d.cedula}, propietario(a) registrado(a) del vehículo de placas ${d.placa}, solicito la REVOCATORIA DIRECTA de la orden de comparendo electrónico No. ${d.comparendo} de fecha ${fComp} y de su resolución sancionatoria, por vulneración directa al debido proceso (Art. 29 C.P.) y desconocimiento de la Sentencia C-038 de 2020 de la Corte Constitucional.` },
    { t: 'h2', texto: 'FUNDAMENTOS JURÍDICOS PRINCIPALES' },
    { t: 'lista', items: [
      '1. SENTENCIA C-038 DE 2020 (CORTE CONSTITUCIONAL): Declaró inexequible la solidaridad automática entre propietario y conductor en fotomultas. La autoridad de tránsito TIENE la carga de la prueba de identificar plenamente quién iba conduciendo el vehículo al momento de la supuesta infracción; sancionar al propietario sin prueba de conducción vulnera el principio de responsabilidad personal.',
      '2. INDEBIDA NOTIFICACIÓN (LEY 1843 DE 2017, ART. 8): La orden de comparendo por medios tecnológicos debe validarse dentro de los diez (10) días hábiles siguientes a la infracción y enviarse por correo certificado dentro de los tres (3) días hábiles siguientes a la dirección registrada en el RUNT. La falta de envío oportuno o de prueba de entrega vicia de nulidad toda la actuación.',
      '3. SEÑALIZACIÓN Y CALIBRACIÓN (RESOLUCIÓN 20203040011245 DE 2020): Las cámaras SAST deben contar con autorización vigente de la Agencia Nacional de Seguridad Vial (ANSV), señalización visible a 500 metros y certificado de calibración vigente al día del comparendo.',
    ] },
    { t: 'h2', texto: 'PETICIONES' },
    { t: 'lista', items: [
      `PRIMERA: Revocar directamente el comparendo No. ${d.comparendo} y la resolución sancionatoria asociada, ordenando su eliminación del SIMIT y RUNT.`,
      'SEGUNDA: De no accederse a la revocatoria, entregar copia completa de: (1) prueba fotográfica/video donde se identifique plenamente al conductor, (2) guía de envío y constancia de entrega de notificación dentro de los 3 días hábiles siguientes a la validación, (3) autorización ANSV y certificado de calibración de la cámara SAST vigente al día de los hechos.',
    ] },
    { t: 'p', texto: `Notificaciones: ${d.correo || '[tu correo]'} · Tel. ${d.telefono} · ${d.direccion}, ${d.ciudad}.` },
    { t: 'firmas', items: [`${d.nombre}\nC.C. ${d.cedula}`] },
  ];
}

function tutelaSilencio(d) {
  const hoy = F.larga(F.fecha(d.inicio));
  return [
    { t: 'portada', kicker: `ACCIÓN DE TUTELA · ART. 86 C.P. · ${VERSION}`, titulo: 'Acción de Tutela por Vulneración al Derecho de Petición', subtitulo: `Accionante: ${d.nombre} vs. ${d.secretaria}`, campos: [['Cédula', d.cedula], ['Comparendo', d.comparendo], ['Placa', d.placa], ['Ciudad', d.ciudad]] },
    { t: 'h1', texto: 'ACCIÓN DE TUTELA — DERECHO FUNDAMENTAL DE PETICIÓN Y DEBIDO PROCESO', salto: true },
    { t: 'p', texto: `Señor(a):\nJUEZ MUNICIPAL / DE PEQUEÑAS CAUSAS (REPARTO)\n${d.ciudad}\nE. S. D.` },
    { t: 'p', texto: `REFERENCIA: ACCIÓN DE TUTELA (Art. 86 C.P. y Decreto 2591 de 1991)\nACCIONANTE: ${d.nombre} (C.C. ${d.cedula})\nACCIONADA: ${d.secretaria.toUpperCase()}` },
    { t: 'p', texto: `Yo, ${d.nombre}, identificado(a) con C.C. No. ${d.cedula}, interpongo ACCIÓN DE TUTELA contra ${d.secretaria} por la vulneración de mi derecho fundamental de petición (Art. 23 C.P.) y debido proceso (Art. 29 C.P.), al no haber dado respuesta de fondo, clara, precisa y congruente dentro de los quince (15) días hábiles siguientes al Derecho de Petición radicado respecto del comparendo No. ${d.comparendo} (placa ${d.placa}).` },
    { t: 'h2', texto: 'PRETENSIONES' },
    { t: 'lista', items: [
      '1. Tutelar mi derecho fundamental de petición (Art. 23 C.P.) vulnerado por la entidad accionada.',
      `2. Ordenar a ${d.secretaria} que en el término improrrogable de cuarenta y ocho (48) horas contadas desde la notificación del fallo, emita y notifique respuesta de fondo, completa y congruente frente a cada una de las solicitudes del Derecho de Petición radicado sobre el comparendo No. ${d.comparendo}.`,
    ] },
    { t: 'h2', texto: 'JURAMENTO Y PRUEBAS' },
    { t: 'p', texto: `Bajo la gravedad del juramento manifiesto que no he interpuesto otra acción de tutela por los mismos hechos y derechos. Adjunto: (1) Copia del Derecho de Petición radicado, (2) Constancia/pantallazo del correo o número de radicado PQRSD, (3) Copia de mi cédula de ciudadanía y consulta SIMIT.\n\nNotificaciones: ${d.correo || '[tu correo]'} · Tel: ${d.telefono} · ${d.direccion}, ${d.ciudad}.\nFecha: ${hoy}.` },
    { t: 'firmas', items: [`${d.nombre}\nC.C. ${d.cedula}`] },
  ];
}

function recursoReposicion(d) {
  const hoy = F.larga(F.fecha(d.inicio));
  return [
    { t: 'portada', kicker: `IMPUGNACIÓN Y RECURSO DE REPOSICIÓN · ${VERSION}`, titulo: `Comparendo No. ${d.comparendo}`, subtitulo: `Solicitud de Audiencia Virtual / Impugnación · Placa ${d.placa}`, campos: [['Solicitante', d.nombre], ['Cédula', d.cedula], ['Entidad', d.secretaria], ['Fecha', hoy]] },
    { t: 'h1', texto: 'SOLICITUD DE AUDIENCIA / RECURSO DE REPOSICIÓN EN SUBSIDIO APELACIÓN', salto: true },
    { t: 'p', texto: `${d.ciudad}, ${hoy}\nSeñores: ${d.secretaria.toUpperCase()}\nASUNTO: Solicitud de audiencia pública (impugnación) y/o Recurso de Reposición contra comparendo No. ${d.comparendo} (Placa ${d.placa}).` },
    { t: 'p', texto: `Yo, ${d.nombre}, identificado(a) con C.C. No. ${d.cedula}, solicito formalmente ser vinculado(a) a audiencia pública virtual para controvertir el comparendo No. ${d.comparendo}, ejerciendo mi derecho de defensa y contradicción (Art. 136 Ley 769 de 2002 y Art. 29 C.P.). En caso de existir resolución sancionatoria expedida sin mi debida vinculación, interpongo Recurso de Reposición y en subsidio Apelación solicitando su revocatoria total por ausencia de plena identificación del conductor (Sentencia C-038/2020) y vicios de notificación.` },
    { t: 'firmas', items: [`${d.nombre}\nC.C. ${d.cedula}\nCorreo: ${d.correo || '__________________'}`] },
  ];
}

function guiaRadicacion(d, plan) {
  return [
    { t: 'portada', kicker: `GUÍA PRÁCTICA DE RADICACIÓN ELECTRÓNICA · ${VERSION}`, titulo: 'Cómo Radicar Gratis Desde tu Celular', subtitulo: `Paso a paso para ${d.nombre} · Placa ${d.placa}`, campos: [['Caso', (TIPOS_CASO[d.tipo] || TIPOS_CASO.fotomulta).nombre], ['Comparendo', d.comparendo], ['Plan', plan === 'llave' ? 'Plan Blindaje Total' : 'Plan Personalizado']] },
    { t: 'h1', texto: 'Paso a paso para radicar tus documentos sin pagar tramitadores', salto: true },
    { t: 'lista', items: [
      'PASO 1 — Descarga tu consulta del SIMIT: entra a fcm.org.co/simit, busca por tu cédula o placa y toma captura de pantalla del comparendo.',
      'PASO 2 — Firma el documento correcto: si el comparendo tiene más de 3 años sin cobro efectivo, usa el Derecho de Petición de Prescripción; si es fotomulta mal notificada o sin identificar conductor, usa la Revocatoria Directa Sentencia C-038.',
      'PASO 3 — Radica gratis por internet: busca en Google "[Nombre de tu Secretaría de Movilidad] PQRSD" o radica por su ventanilla virtual/correo oficial adjuntando: (1) el PDF firmado, (2) copia de tu cédula por ambas caras y (3) captura del SIMIT.',
      'PASO 4 — Guarda el número de radicado y cuenta 15 días hábiles: por Ley 1755 de 2015 están obligados a responder de fondo en 15 días hábiles.',
      'PASO 5 — Si no responden en 15 días hábiles: radica gratis la Acción de Tutela incluida en tu kit en el portal de la Rama Judicial (procesojudicial.ramajudicial.gov.co/tutelaenlinea) — el juez les ordena responder en 48 horas.',
    ] },
    { t: 'h2', texto: 'Canales oficiales de referencia (principales ciudades)' },
    { t: 'tabla', cols: [{ titulo: 'Ciudad / Entidad', ancho: 0.35 }, { titulo: 'Portal PQRSD / Ventanilla Virtual', ancho: 0.65 }], filas: [
      ['Bogotá (SDM)', 'movilidadbogota.gov.co → Bogotá te Escucha / PQRSD'],
      ['Medellín (STM)', 'medellin.gov.co → Movilidad en Línea / PQRSD'],
      ['Cali (Movilidad)', 'cali.gov.co/movilidad → Ventanilla Única PQRSD'],
      ['Barranquilla', 'barranquilla.gov.co/transito → PQRSD'],
      ['Bucaramanga', 'transitobucaramanga.gov.co → PQRSD'],
      ['SIMIT Nacional', 'fcm.org.co/simit (consulta estado y resoluciones)'],
      ['Tutela en Línea (Todo el país)', 'procesojudicial.ramajudicial.gov.co/tutelaenlinea'],
    ] },
    { t: 'caja', titulo: 'Aviso legal transparente', texto: 'Estos documentos son formatos jurídicos personalizados basados en la normatividad colombiana vigente (Ley 769/2002, Sentencia C-038/2020 y Ley 1755/2015). La decisión final siempre corresponde a la Secretaría de Movilidad o al juez competente según las pruebas de cada expediente.' },
  ];
}

function diagnosticoMuestra(d) {
  const hoy = F.larga(F.fecha(d.inicio));
  const fComp = F.larga(F.fecha(d.fechaComparendo));
  const ruta = d.prescrito
    ? 'ALTA PROBABILIDAD DE PRESCRIPCIÓN (Art. 159 Ley 769/2002): Han transcurrido 3 años o más. Documento prioritario: Derecho de Petición de Prescripción.'
    : 'RUTA RECOMENDADA — REVOCATORIA SENTENCIA C-038/2020 E INDEBIDA NOTIFICACIÓN: Solicitar prueba de plena identificación del conductor y guía de notificación en 3 días hábiles.';
  return [
    { t: 'portada', kicker: `DIAGNÓSTICO GRATUITO Y CARÁTULA PERSONALIZADA · ${VERSION}`, titulo: d.placa && d.placa !== '[placa]' ? `Placa ${d.placa} · Comparendo ${d.comparendo}` : `Diagnóstico de ${d.nombre}`, subtitulo: `Titular: ${d.nombre} · C.C. ${d.cedula}`, campos: [['Fecha comparendo', fComp], ['Tiempo transcurrido', `${d.anios} años`], ['Entidad', d.secretaria], ['Generado el', hoy]] },
    { t: 'h1', texto: 'Diagnóstico preliminar de tu comparendo', salto: false },
    { t: 'caja', titulo: 'Ruta jurídica sugerida según tu fecha', texto: ruta },
    { t: 'h2', texto: 'Documentos que incluye el Kit Completo personalizado con tus datos' },
    { t: 'lista', items: [
      '1. Derecho de Petición de Prescripción (Art. 159 Ley 769/2002 y Art. 818 E.T.) — PDF + Word editable',
      '2. Solicitud de Revocatoria Directa por Sentencia C-038/2020 e Indebida Notificación — PDF + Word editable',
      '3. Acción de Tutela por vulneración al Derecho de Petición (para radicar gratis en línea) — PDF + Word editable',
      '4. Solicitud de Audiencia Virtual y Recurso de Reposición — PDF + Word editable',
      '5. Guía de Radicación Electrónica PQRSD (Bogotá, Medellín, Cali, Barranquilla, SIMIT y Rama Judicial)',
    ] },
  ];
}

module.exports = { VERSION, peticionPrescripcion, revocatoriaC038, tutelaSilencio, recursoReposicion, guiaRadicacion, diagnosticoMuestra };
