// ============================================================================
// Planillas Clínicas de Odontología (ODO-01 a ODO-06)
// modo 'blanco': una hoja por formato con los datos del consultorio.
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
const hora = (rand, hIni, hFin) => `${String(hIni + Math.floor(rand() * (hFin - hIni + 1))).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}`;
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
const dec = (rand, min, max, suf = '') => (min + rand() * (max - min)).toFixed(1).replace('.', ',') + suf;

function autoclave(d, modo, ci) {
  const eqs = d.autoclaves && d.autoclaves.length ? d.autoclaves : ['Autoclave a vapor 1 (121 °C / 134 °C)'];
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Ciclo / Lote', ancho: 0.08, align: 'center' },
    { titulo: 'Hora', ancho: 0.07, align: 'center' },
    { titulo: 'Carga / Instrumental', ancho: 0.22 },
    { titulo: 'Temp. / Presión', ancho: 0.13, align: 'center' },
    { titulo: 'Tiempo', ancho: 0.07, align: 'center' },
    { titulo: 'Testigo Quím.', ancho: 0.1, align: 'center' },
    { titulo: 'Responsable', ancho: 0.15 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const notas = ['Registra cada ciclo de esterilización. Verifica que el testigo químico interno y externo vire completamente antes de liberar la carga a zona estéril.'];
  const hojas = [];
  for (const eq of eqs) {
    const campos = [['Equipo', eq], ['REPS', d.reps || 'En trámite'], ['Responsable', d.encargado]];
    if (modo === 'meses') {
      const rand = crearRng(d, `auto:${eq}`);
      const cargas = ['Kits básicos, espejos y pinzas', 'Piezas de mano y fresas', 'Instrumental cirugía / endodoncia', 'Instrumental ortodoncia y periodoncia'];
      const pers = d.personal && d.personal.length ? d.personal : [d.encargado];
      for (const m of ci.porMes) {
        hojas.push({
          codigo: COD.autoclave, titulo: 'Control diario de ciclos de Autoclave y Testigo Químico', periodo: m.titulo, campos, cols, notas,
          filas: m.dias.map((dia, i) => [F.dia(dia), `C-${String(i + 1).padStart(2, '0')}`, hora(rand, 12, 18), pick(rand, cargas), '121 °C / 18 PSI', '20 min', 'Vira / OK', pick(rand, pers), ''])
        });
      }
    } else {
      hojas.push({ codigo: COD.autoclave, titulo: 'Control diario de ciclos de Autoclave y Testigo Químico', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(26, cols.length) });
    }
  }
  return hojas;
}

function biologico(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha prueba', ancho: 0.1 },
    { titulo: 'Autoclave', ancho: 0.18 },
    { titulo: 'Lote ampolla esporas', ancho: 0.14 },
    { titulo: 'Hora incubación', ancho: 0.1, align: 'center' },
    { titulo: 'Lectura (24-48 h)', ancho: 0.12, align: 'center' },
    { titulo: 'Resultado', ancho: 0.11, align: 'center' },
    { titulo: 'Responsable', ancho: 0.16 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const notas = ['Prueba semanal obligatoria con esporas (Geobacillus stearothermophilus). Si un resultado llega a ser positivo, cuarentena la carga y realiza mantenimiento inmediato al autoclave.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'bio');
    const eq = (d.autoclaves && d.autoclaves[0]) || 'Autoclave a vapor 1';
    const filas = [];
    for (const m of ci.porMes) {
      const lunes = m.dias.filter((x) => x.getUTCDay() === 1);
      for (const l of lunes) {
        filas.push([F.dia(l), eq, `ESP-${2026}${10 + Math.floor(rand() * 89)}`, '09:00', '24 h OK', 'Negativo', d.encargado, '']);
      }
    }
    return [{ codigo: COD.biologico, titulo: 'Control semanal de Indicadores Biológicos (Esporas)', periodo: 'Ciclo 4 meses', campos: [['REPS', d.reps || 'En trámite']], cols, notas, filas }];
  }
  return [{ codigo: COD.biologico, titulo: 'Control semanal de Indicadores Biológicos (Esporas)', periodo: PERIODO_BLANCO, campos: [['REPS', d.reps || 'En trámite']], cols, notas, filas: vacias(16, cols.length) }];
}

function limpieza(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Unidad Dental', ancho: 0.11, align: 'center' },
    { titulo: 'Escupidera/Líneas', ancho: 0.12, align: 'center' },
    { titulo: 'Central Esteril.', ancho: 0.11, align: 'center' },
    { titulo: 'Mesones/Lámpara', ancho: 0.12, align: 'center' },
    { titulo: 'Pisos y Baños', ancho: 0.11, align: 'center' },
    { titulo: 'Canecas PGIRASA', ancho: 0.11, align: 'center' },
    { titulo: 'Responsable', ancho: 0.14 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const notas = ['Marca X al finalizar la limpieza y desinfección diaria. Entre cada paciente se desinfectan unidad, bandeja, lámpara y mangueras.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'limp');
    const pers = d.personal && d.personal.length ? d.personal : [d.encargado];
    return ci.porMes.map((m) => ({
      codigo: COD.limpieza, titulo: 'Limpieza y Desinfección de Unidad Odontológica y Áreas Clínicas', periodo: m.titulo, campos: [['Unidades', String(d.unidades || 1)]], cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), 'X', 'X', 'X', 'X', 'X', 'X', pick(rand, pers), ''])
    }));
  }
  return [{ codigo: COD.limpieza, titulo: 'Limpieza y Desinfección de Unidad Odontológica y Áreas Clínicas', periodo: PERIODO_BLANCO, campos: [['Unidades', String(d.unidades || 1)]], cols, notas, filas: vacias(28, cols.length) }];
}

function residuos(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Bolsa Roja (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Guardián (kg)', ancho: 0.1, align: 'center' },
    { titulo: 'Quím/Plomo (kg)', ancho: 0.11, align: 'center' },
    { titulo: 'Blanca/Negra (kg)', ancho: 0.12, align: 'center' },
    { titulo: 'Gestor / Manifiesto', ancho: 0.22 },
    { titulo: 'Responsable', ancho: 0.15 },
    { titulo: 'Firma', ancho: 0.1 }
  ];
  const campos = [['Gestor PGIRASA', d.gestorResiduos || '___________________________'], ['REPS', d.reps || 'En trámite']];
  const notas = ['Formato RH1 odontológico (Decreto 351 de 2014). Registra el pesaje diario y anota el número de manifiesto de recolección del gestor autorizado.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'rh1');
    const kg = (a, b) => (a + rand() * (b - a)).toFixed(2).replace('.', ',');
    return ci.porMes.map((m) => ({
      codigo: COD.residuos, titulo: 'Registro RH1 de Residuos Peligrosos (PGIRASA)', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia, idx) => [
        F.dia(dia), kg(0.25, 0.95), idx % 5 === 0 ? kg(0.08, 0.25) : '0,00', idx % 10 === 0 ? kg(0.02, 0.08) : '0,00', kg(0.3, 1.1),
        idx === m.dias.length - 1 ? (d.gestorResiduos || 'Entrega gestor autorizado') : 'Almacenamiento temporal', d.encargado, ''
      ])
    }));
  }
  return [{ codigo: COD.residuos, titulo: 'Registro RH1 de Residuos Peligrosos (PGIRASA)', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(28, cols.length) }];
}

function ambiente(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Hora AM', ancho: 0.08, align: 'center' },
    { titulo: 'Temp AM', ancho: 0.09, align: 'center' },
    { titulo: 'HR % AM', ancho: 0.09, align: 'center' },
    { titulo: 'Hora PM', ancho: 0.08, align: 'center' },
    { titulo: 'Temp PM', ancho: 0.09, align: 'center' },
    { titulo: 'HR % PM', ancho: 0.09, align: 'center' },
    { titulo: 'Insumos INVIMA OK', ancho: 0.14, align: 'center' },
    { titulo: 'Responsable', ancho: 0.15 },
    { titulo: 'Firma', ancho: 0.1 }
  ];
  const campos = [['Rango Temp.', '15 °C a 25 °C'], ['Rango Humedad', '40 % a 70 %'], ['Responsable', d.encargado]];
  const notas = ['Control de condiciones ambientales del consultorio y almacenamiento de anestésicos, resinas e insumos con registro sanitario INVIMA.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'amb');
    return ci.porMes.map((m) => ({
      codigo: COD.ambiente, titulo: 'Control de Temperatura, Humedad e Insumos (INVIMA)', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), hora(rand, 8, 9), dec(rand, 18.5, 22.5, ' °C'), `${46 + Math.floor(rand() * 14)} %`, hora(rand, 14, 15), dec(rand, 19.2, 23.8, ' °C'), `${45 + Math.floor(rand() * 14)} %`, 'Vigentes / OK', d.encargado, ''])
    }));
  }
  return [{ codigo: COD.ambiente, titulo: 'Control de Temperatura, Humedad e Insumos (INVIMA)', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(31, cols.length) }];
}

function chequeo(d, modo, ci) {
  const cols = [
    { titulo: 'N.°', ancho: 0.05, align: 'center' },
    { titulo: 'Estándar verificado (Resolución 3100 de 2019)', ancho: 0.57 },
    { titulo: 'Cumple', ancho: 0.08, align: 'center' },
    { titulo: 'No cumple', ancho: 0.08, align: 'center' },
    { titulo: 'Observación / Evidencia', ancho: 0.22 }
  ];
  const notas = ['Autoevaluación mensual de bioseguridad, esterilización y PGIRASA para visitas de verificación de la Secretaría de Salud.'];
  if (modo === 'meses') {
    return ci.porMes.map((m) => ({
      codigo: COD.chequeo, titulo: 'Lista de Chequeo de Autoevaluación Res. 3100 de 2019', periodo: m.titulo, campos: [['REPS', d.reps || 'En trámite'], ['Responsable', d.encargado]], cols, notas,
      filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, 'X', '', 'Conforme'])
    }));
  }
  return [{ codigo: COD.chequeo, titulo: 'Lista de Chequeo de Autoevaluación Res. 3100 de 2019', periodo: PERIODO_BLANCO, campos: [['REPS', d.reps || 'En trámite'], ['Responsable', d.encargado]], cols, notas,
    filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, '', '', '']) }];
}

const FORMATOS = { autoclave, biologico, limpieza, residuos, ambiente, chequeo };

function hojas(id, d, modo = 'blanco') {
  const fn = FORMATOS[id];
  if (!fn) return [];
  const ci = modo === 'meses' ? F.ciclo(d.inicio, 4) : null;
  return fn(d, modo, ci);
}

module.exports = { FORMATOS, hojas };
