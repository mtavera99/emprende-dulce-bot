// ============================================================================
// Planillas de Sostenibilidad Turística (TUR-01 a TUR-06)
// modo 'blanco': una hoja por formato con los datos del alojamiento.
// modo 'meses' (Plan Llave en Mano): 4 meses completos ya diligenciados.
// ============================================================================
const C = require('./contenido');
const F = require('../sanidad/fechas');

const COD = Object.fromEntries(C.REGISTROS.map((r) => [r.id, r.codigo]));
const vacias = (n, cols) => Array.from({ length: n }, () => Array(cols).fill(''));
const PERIODO_BLANCO = 'Mes: ____________________   Año: ________';

function crearRng(d, extra = '') {
  const txt = `${d.nit || ''}|${d.nombre || ''}|${extra}`;
  let s = 2166136261;
  for (let i = 0; i < txt.length; i++) s = Math.imul(s ^ txt.charCodeAt(i), 16777619) >>> 0;
  s = (s % 2147483646) + 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const num = (rand, min, max, dec = 0) => (min + rand() * (max - min)).toFixed(dec).replace('.', ',');

function consumos(d, modo, ci) {
  const cols = [
    { titulo: 'Mes / Periodo', ancho: 0.14 },
    { titulo: 'Noches ocupadas', ancho: 0.1, align: 'center' },
    { titulo: 'Agua (m³)', ancho: 0.1, align: 'center' },
    { titulo: 'Energía (kWh)', ancho: 0.11, align: 'center' },
    { titulo: 'Meta cumplida', ancho: 0.1, align: 'center' },
    { titulo: 'Observaciones / Acciones de ahorro', ancho: 0.25 },
    { titulo: 'Responsable', ancho: 0.12 },
    { titulo: 'Firma', ancho: 0.08 }
  ];
  const campos = [['RNT', d.rnt || 'En trámite'], ['Capacidad', `${d.habitaciones || 2} hab. / ${d.capacidad || 4} huésp.`]];
  const notas = ['Registra mensualmente los valores de las facturas de acueducto (m³) y energía eléctrica (kWh). Si detectas un aumento inusual, revisa fugas o equipos.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'consumos');
    const factor = Math.max(1, Math.min(20, Number(d.habitaciones) || 2));
    return [{
      codigo: COD.consumos, titulo: 'Control mensual de consumo de agua y energía', periodo: `Ciclo 4 meses · ${ci.porMes[0].titulo} a ${ci.porMes[ci.porMes.length - 1].titulo}`, campos, cols, notas,
      filas: ci.porMes.map((m) => [
        m.titulo, String(12 + Math.floor(rand() * 14)), num(rand, 4 * factor, 9 * factor, 1), num(rand, 65 * factor, 130 * factor, 0),
        'Sí', 'Consumo dentro de rango normal; sin fugas detectadas', d.encargado, ''
      ])
    }];
  }
  return [{ codigo: COD.consumos, titulo: 'Control mensual de consumo de agua y energía', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(12, cols.length) }];
}

function residuos(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha / Semana', ancho: 0.12 },
    { titulo: 'Bolsa Blanca (kg)', ancho: 0.12, align: 'center' },
    { titulo: 'Bolsa Verde (kg)', ancho: 0.12, align: 'center' },
    { titulo: 'Bolsa Negra (kg)', ancho: 0.12, align: 'center' },
    { titulo: 'Disposición / Gestor', ancho: 0.26 },
    { titulo: 'Responsable', ancho: 0.16 },
    { titulo: 'Firma', ancho: 0.1 }
  ];
  const campos = [['Empresa de aseo', d.empresaAseo || 'Servicio municipal de aseo'], ['Norma', 'Res. 2184 de 2019']];
  const notas = ['Registra semanalmente el peso estimado de residuos aprovechables (blanca), orgánicos (verde) y no aprovechables (negra).'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'residuos');
    const filas = [];
    for (const m of ci.porMes) {
      const lunes = m.dias.filter((x) => x.getUTCDay() === 1);
      for (const l of lunes) {
        filas.push([F.dia(l), num(rand, 1.2, 4.5, 1), num(rand, 0.8, 3.2, 1), num(rand, 1.5, 4.8, 1), d.empresaAseo || 'Ruta municipal + reciclador local', d.encargado, '']);
      }
    }
    return [{ codigo: COD.residuos, titulo: 'Control de separación y pesaje de residuos sólidos', periodo: `Ciclo 4 meses · ${ci.porMes[0].titulo} a ${ci.porMes[ci.porMes.length - 1].titulo}`, campos, cols, notas, filas }];
  }
  return [{ codigo: COD.residuos, titulo: 'Control de separación y pesaje de residuos sólidos', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(20, cols.length) }];
}

function mantenimiento(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.1 },
    { titulo: 'Área / Habitación', ancho: 0.18 },
    { titulo: 'Actividad realizada (aseo / revisión)', ancho: 0.3 },
    { titulo: 'Fugas / LED OK', ancho: 0.11, align: 'center' },
    { titulo: 'Novedades', ancho: 0.13 },
    { titulo: 'Responsable', ancho: 0.1 },
    { titulo: 'Firma', ancho: 0.08 }
  ];
  const notas = ['Verifica grifos, sanitarios, luminarias LED, lencería y desinfección general en cada cambio de huésped o revisión semanal.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'mant');
    const acts = ['Aseo profundo y cambio de lencería', 'Revisión de grifos, duchas y sanitarios', 'Verificación de luminarias LED y aires', 'Limpieza de punto ecológico y zonas comunes'];
    return ci.porMes.map((m) => {
      const dias = m.dias.filter((_, idx) => idx % 3 === 0);
      return {
        codigo: COD.mantenimiento, titulo: 'Mantenimiento preventivo, aseo y desinfección', periodo: m.titulo, campos: [['Unidades', String(d.habitaciones || 2)]], cols, notas,
        filas: dias.map((dia) => [F.dia(dia), 'Alojamiento completo', acts[Math.floor(rand() * acts.length)], 'Sí', 'Sin novedad', d.encargado, ''])
      };
    });
  }
  return [{ codigo: COD.mantenimiento, titulo: 'Mantenimiento preventivo, aseo y desinfección', periodo: PERIODO_BLANCO, campos: [['Unidades', String(d.habitaciones || 2)]], cols, notas, filas: vacias(24, cols.length) }];
}

function satisfaccion(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.1 },
    { titulo: 'Huésped / Reserva', ancho: 0.18 },
    { titulo: 'Limpieza (1-5)', ancho: 0.1, align: 'center' },
    { titulo: 'Atención (1-5)', ancho: 0.1, align: 'center' },
    { titulo: 'Sostenibilidad (1-5)', ancho: 0.12, align: 'center' },
    { titulo: 'Comentarios / Sugerencias', ancho: 0.28 },
    { titulo: 'Registró', ancho: 0.12 }
  ];
  const notas = ['Puedes transcribir aquí las reseñas recibidas en Airbnb, Booking o encuestas físicas para demostrar seguimiento de satisfacción ante MinCIT.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'sat');
    const coms = ['Excelente limpieza y ubicación', 'Muy buena atención y señalización clara', 'Todo impecable, volveríamos', 'Espacio cómodo y organizado'];
    const filas = [];
    for (const m of ci.porMes) {
      for (const idx of [4, 12, 20, 26]) {
        const dia = m.dias[Math.min(idx, m.dias.length - 1)];
        filas.push([F.dia(dia), `Reserva #${100 + Math.floor(rand() * 899)}`, '5', '5', '5', coms[Math.floor(rand() * coms.length)], d.encargado]);
      }
    }
    return [{ codigo: COD.satisfaccion, titulo: 'Encuesta de satisfacción del huésped y sostenibilidad', periodo: `Ciclo 4 meses`, campos: [], cols, notas, filas }];
  }
  return [{ codigo: COD.satisfaccion, titulo: 'Encuesta de satisfacción del huésped y sostenibilidad', periodo: PERIODO_BLANCO, campos: [], cols, notas, filas: vacias(20, cols.length) }];
}

function pqrs(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.1 },
    { titulo: 'Tipo (P/Q/R/S)', ancho: 0.11, align: 'center' },
    { titulo: 'Huésped / Canal', ancho: 0.16 },
    { titulo: 'Descripción breve', ancho: 0.25 },
    { titulo: 'Solución aplicada / Estado', ancho: 0.24 },
    { titulo: 'Responsable', ancho: 0.14 }
  ];
  const notas = ['Registra peticiones, quejas, reclamos o sugerencias. Si en el mes no hubo quejas, deja constancia de «Sin PQRS recibidas».'];
  if (modo === 'meses') {
    return [{
      codigo: COD.pqrs, titulo: 'Registro y seguimiento de PQRS y novedades TRA', periodo: `Ciclo 4 meses`, campos: [['RNT', d.rnt || 'En trámite']], cols, notas,
      filas: ci.porMes.map((m) => [F.dia(m.dias[m.dias.length - 1]), 'Cierre mes', 'Airbnb / Directo', 'Revisión mensual de bandeja y reportes TRA/SIRE', 'Sin quejas ni reclamos pendientes (Cerrado)', d.encargado])
    }];
  }
  return [{ codigo: COD.pqrs, titulo: 'Registro y seguimiento de PQRS y novedades TRA', periodo: PERIODO_BLANCO, campos: [['RNT', d.rnt || 'En trámite']], cols, notas, filas: vacias(18, cols.length) }];
}

function chequeo(d, modo, ci) {
  const cols = [
    { titulo: 'N.°', ancho: 0.05, align: 'center' },
    { titulo: 'Requisito NTS-TS 002 / Renovación RNT', ancho: 0.57 },
    { titulo: 'Cumple', ancho: 0.08, align: 'center' },
    { titulo: 'No cumple', ancho: 0.08, align: 'center' },
    { titulo: 'Observación / Evidencia', ancho: 0.22 }
  ];
  const notas = ['Autoevaluación periódica para verificar el cumplimiento de la norma NTS-TS 002 antes de la renovación anual del RNT.'];
  if (modo === 'meses') {
    return ci.porMes.map((m) => ({
      codigo: COD.chequeo, titulo: 'Lista de chequeo de autoevaluación NTS-TS 002 y RNT', periodo: m.titulo, campos: [['RNT', d.rnt || 'En trámite'], ['Responsable', d.encargado]], cols, notas,
      filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, 'X', '', 'Conforme'])
    }));
  }
  return [{ codigo: COD.chequeo, titulo: 'Lista de chequeo de autoevaluación NTS-TS 002 y RNT', periodo: PERIODO_BLANCO, campos: [['RNT', d.rnt || 'En trámite'], ['Responsable', d.encargado]], cols, notas,
    filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, '', '', '']) }];
}

const FORMATOS = { consumos, residuos, mantenimiento, satisfaccion, pqrs, chequeo };

function hojas(id, d, modo = 'blanco') {
  const fn = FORMATOS[id];
  if (!fn) return [];
  const ci = modo === 'meses' ? F.ciclo(d.inicio, 4) : null;
  return fn(d, modo, ci);
}

module.exports = { FORMATOS, hojas };
