// ============================================================================
// Planillas de bioseguridad (registros BIO-01 a BIO-06)
// modo 'blanco': una hoja por formato con los datos del negocio para fotocopiar.
// modo 'meses' (Plan Llave en Mano): 4 meses completos ya diligenciados de forma
// determinista y realista con fechas, horarios, equipos, pesos RH1 y personal.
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
const hora = (rand, hIni, hFin) => {
  const h = hIni + Math.floor(rand() * (hFin - hIni + 1));
  const m = Math.floor(rand() * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

function esterilizacion(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Hora ciclo', ancho: 0.08, align: 'center' },
    { titulo: 'Herramientas procesadas', ancho: 0.24 },
    { titulo: 'Método / Equipo', ancho: 0.17 },
    { titulo: 'Tiempo / Temp.', ancho: 0.11, align: 'center' },
    { titulo: 'Estado', ancho: 0.08, align: 'center' },
    { titulo: 'Responsable', ancho: 0.14 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const eqs = d.equiposEsterilizacion && d.equiposEsterilizacion.length ? d.equiposEsterilizacion : ['Esterilizador calor seco / UV', 'Inmersión química'];
  const campos = [['Equipos registrados', eqs.join(' · ')], ['Desinfectante', d.desinfectante || 'Amonio cuaternario / Glutaraldehído']];
  const notas = ['Registra cada ciclo de esterilización o desinfección de alto nivel de tijeras, máquinas, alicates y herramientas. Verifica limpieza previa con jabón enzimático.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'esterilizacion');
    const herrs = ['Tijeras, peines y cuchillas', 'Máquinas de corte y guías', 'Alicates, cortacutículas y pinzas', 'Kit completo de puestos'];
    const personal = d.personal && d.personal.length ? d.personal : [d.encargado];
    return ci.porMes.map((m) => ({
      codigo: COD.esterilizacion, titulo: 'Control diario de esterilización y desinfección de herramientas', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), hora(rand, 18, 20), pick(rand, herrs), pick(rand, eqs), '30 min / OK', 'Cumple', pick(rand, personal), ''])
    }));
  }
  return [{ codigo: COD.esterilizacion, titulo: 'Control diario de esterilización y desinfección de herramientas', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(26, cols.length) }];
}

function limpieza(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Puestos / Sillones', ancho: 0.1, align: 'center' },
    { titulo: 'Mesas / Camillas', ancho: 0.1, align: 'center' },
    { titulo: 'Lavacabezas / Poceta', ancho: 0.11, align: 'center' },
    { titulo: 'Pisos y espejos', ancho: 0.1, align: 'center' },
    { titulo: 'Baños y lavamanos', ancho: 0.1, align: 'center' },
    { titulo: 'Canecas PGIRH', ancho: 0.1, align: 'center' },
    { titulo: 'Responsable', ancho: 0.18 },
    { titulo: 'Firma', ancho: 0.12 }
  ];
  const notas = ['Marca X al finalizar la limpieza y desinfección de cada área. Baños y pisos con solución desinfectante al cierre de jornada.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'limpieza');
    const personal = d.personal && d.personal.length ? d.personal : [d.encargado];
    return ci.porMes.map((m) => ({
      codigo: COD.limpieza, titulo: 'Limpieza y desinfección diaria de puestos y áreas', periodo: m.titulo, campos: [['Puestos activos', String(d.puestos || 3)]], cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), 'X', 'X', 'X', 'X', 'X', 'X', pick(rand, personal), ''])
    }));
  }
  return [{ codigo: COD.limpieza, titulo: 'Limpieza y desinfección diaria de puestos y áreas', periodo: PERIODO_BLANCO, campos: [['Puestos activos', String(d.puestos || 3)]], cols, notas, filas: vacias(28, cols.length) }];
}

function residuos(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Bolsa Roja (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Guardián (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Bolsa Blanca (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Bolsa Negra (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Gestor / Manifiesto', ancho: 0.22 },
    { titulo: 'Responsable', ancho: 0.15 },
    { titulo: 'Firma', ancho: 0.1 }
  ];
  const campos = [['Gestor autorizado', d.gestorResiduos || '___________________________'], ['Frecuencia recolección', d.frecuenciaRecoleccion || 'Mensual']];
  const notas = ['Formato RH1 simplificado (Res. 1164/2002 y Dec. 351/2014). Registra el peso diario o por jornada y anota el número de manifiesto cuando recolecte el gestor autorizado.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'residuos');
    const kg = (min, max) => (min + rand() * (max - min)).toFixed(2).replace('.', ',');
    return ci.porMes.map((m) => ({
      codigo: COD.residuos, titulo: 'Registro RH1 de residuos peligrosos (Bolsa Roja y Guardián)', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia, idx) => [
        F.dia(dia), kg(0.15, 0.55), idx % 7 === 0 ? kg(0.05, 0.18) : '0,00', kg(0.2, 0.7), kg(0.4, 1.4),
        idx === m.dias.length - 1 ? (d.gestorResiduos || 'Entrega gestor autorizado') : 'Almacenamiento temporal', d.encargado, ''
      ])
    }));
  }
  return [{ codigo: COD.residuos, titulo: 'Registro RH1 de residuos peligrosos (Bolsa Roja y Guardián)', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(28, cols.length) }];
}

function lenceria(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.1 },
    { titulo: 'Toallas lavadas (cant.)', ancho: 0.14, align: 'center' },
    { titulo: 'Capas / batas lavadas', ancho: 0.14, align: 'center' },
    { titulo: 'Desinfección aplicada', ancho: 0.18 },
    { titulo: 'Almacenado cerrado', ancho: 0.12, align: 'center' },
    { titulo: 'Responsable', ancho: 0.2 },
    { titulo: 'Firma', ancho: 0.12 }
  ];
  const notas = ['Usa toalla limpia y seca por cada cliente. Mantén las toallas limpias en mueble cerrado y separadas de la lencería usada.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'lenceria');
    const personal = d.personal && d.personal.length ? d.personal : [d.encargado];
    return ci.porMes.map((m) => ({
      codigo: COD.lenceria, titulo: 'Control de lavado y cambio de toallas, capas y lencería', periodo: m.titulo, campos: [], cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), String(8 + Math.floor(rand() * 14)), String(4 + Math.floor(rand() * 8)), 'Detergente + desinfectante textil', 'Sí', pick(rand, personal), ''])
    }));
  }
  return [{ codigo: COD.lenceria, titulo: 'Control de lavado y cambio de toallas, capas y lencería', periodo: PERIODO_BLANCO, campos: [], cols, notas, filas: vacias(26, cols.length) }];
}

function soluciones(d, modo, ci) {
  const c = d.hipoclorito || 5;
  const cols = [
    { titulo: 'Fecha', ancho: 0.1 },
    { titulo: `500 ppm (${C.fmt(C.mlPorLitro(500, c))} mL/L)`, ancho: 0.14, align: 'center' },
    { titulo: `1000 ppm (${C.fmt(C.mlPorLitro(1000, c))} mL/L)`, ancho: 0.14, align: 'center' },
    { titulo: 'Desinfectante alto nivel', ancho: 0.18, align: 'center' },
    { titulo: 'Insumos vigentes (INVIMA)', ancho: 0.16, align: 'center' },
    { titulo: 'Preparó / Revisó', ancho: 0.16 },
    { titulo: 'Firma', ancho: 0.12 }
  ];
  const campos = [['Hipoclorito', `${C.fmt(c)} %`], ['Desinfectante principal', d.desinfectante || 'Amonio cuaternario / Glutaraldehído']];
  const notas = ['Prepara las soluciones de hipoclorito a diario en envase opaco y rotulado. Verifica fechas de vencimiento de tintes, esmaltes y desinfectantes cada semana.'];
  if (modo === 'meses') {
    return ci.porMes.map((m) => ({
      codigo: COD.soluciones, titulo: 'Preparación de soluciones desinfectantes y control de insumos', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), 'X', 'X', 'Vigente', 'OK (sin vencidos)', d.encargado, ''])
    }));
  }
  return [{ codigo: COD.soluciones, titulo: 'Preparación de soluciones desinfectantes y control de insumos', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(26, cols.length) }];
}

function chequeo(d, modo, ci) {
  const cols = [
    { titulo: 'N.°', ancho: 0.05, align: 'center' },
    { titulo: 'Aspecto verificado (Resolución 2827 de 2006)', ancho: 0.55 },
    { titulo: 'Cumple', ancho: 0.08, align: 'center' },
    { titulo: 'No cumple', ancho: 0.08, align: 'center' },
    { titulo: 'Acción correctiva / Observación', ancho: 0.24 }
  ];
  const notas = ['Realiza esta autoevaluación al menos una vez al mes para verificar que el salón está listo ante cualquier visita sorpresa de la Secretaría de Salud.'];
  if (modo === 'meses') {
    return ci.porMes.map((m) => ({
      codigo: COD.chequeo, titulo: 'Lista de chequeo de autoevaluación de bioseguridad', periodo: m.titulo, campos: [['Responsable', d.encargado]], cols, notas,
      filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, 'X', '', 'Conforme'])
    }));
  }
  return [{ codigo: COD.chequeo, titulo: 'Lista de chequeo de autoevaluación de bioseguridad', periodo: PERIODO_BLANCO, campos: [['Responsable', d.encargado]], cols, notas,
    filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, '', '', '']) }];
}

const FORMATOS = { esterilizacion, limpieza, residuos, lenceria, soluciones, chequeo };

function hojas(id, d, modo = 'blanco') {
  const fn = FORMATOS[id];
  if (!fn) return [];
  const ci = modo === 'meses' ? F.ciclo(d.inicio, 4) : null;
  return fn(d, modo, ci);
}

module.exports = { FORMATOS, hojas };
