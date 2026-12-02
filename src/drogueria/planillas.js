// ============================================================================
// Planillas de Droguerías (FAR-01 a FAR-06)
// modo 'blanco': una hoja por formato con los datos de la droguería.
// modo 'meses' (Plan Llave en Mano): 4 meses completos ya diligenciados con
// lecturas realistas dentro de norma (15-25°C, 45-65% HR, Nevera 2-8°C).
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
const dec = (rand, min, max, suf = '') => (min + rand() * (max - min)).toFixed(1).replace('.', ',') + suf;
const ent = (rand, min, max, suf = '') => String(min + Math.floor(rand() * (max - min + 1))) + suf;

function ambiente(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Hora AM', ancho: 0.07, align: 'center' },
    { titulo: 'Temp AM', ancho: 0.08, align: 'center' },
    { titulo: 'HR % AM', ancho: 0.08, align: 'center' },
    { titulo: 'Hora PM', ancho: 0.07, align: 'center' },
    { titulo: 'Temp PM', ancho: 0.08, align: 'center' },
    { titulo: 'HR % PM', ancho: 0.08, align: 'center' },
    { titulo: 'En rango', ancho: 0.07, align: 'center' },
    { titulo: 'Observaciones / Acción', ancho: 0.18 },
    { titulo: 'Responsable', ancho: 0.12 },
    { titulo: 'Firma', ancho: 0.08 }
  ];
  const campos = [['Rango Temperatura', '15 °C a 25 °C'], ['Rango Humedad Relativa', '40 % a 70 %'], ['Director Técnico', d.encargado]];
  const notas = ['Registra la lectura del termohigrómetro calibrado en la mañana (apertura) y en la tarde. Si sale de rango, activa ventilación/deshumidificador y anota la acción correctiva.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'ambiente');
    return ci.porMes.map((m) => ({
      codigo: COD.ambiente, titulo: 'Control diario de Temperatura Ambiente y Humedad Relativa', periodo: m.titulo, campos, cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), hora(rand, 8, 9), dec(rand, 18.2, 22.8, ' °C'), ent(rand, 48, 62, ' %'), hora(rand, 14, 15), dec(rand, 19.5, 24.2, ' °C'), ent(rand, 46, 60, ' %'), 'Sí', 'En rango normal', d.encargado, ''])
    }));
  }
  return [{ codigo: COD.ambiente, titulo: 'Control diario de Temperatura Ambiente y Humedad Relativa', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(31, cols.length) }];
}

function nevera(d, modo, ci) {
  const eqs = d.neveras && d.neveras.length ? d.neveras : ['Nevera Cadena de Frío 1 (2 °C - 8 °C)'];
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Hora AM', ancho: 0.08, align: 'center' },
    { titulo: '°C Mañana', ancho: 0.09, align: 'center' },
    { titulo: 'Hora PM', ancho: 0.08, align: 'center' },
    { titulo: '°C Tarde', ancho: 0.09, align: 'center' },
    { titulo: '¿En rango? (2-8 °C)', ancho: 0.1, align: 'center' },
    { titulo: 'Acción correctiva / Observación', ancho: 0.25 },
    { titulo: 'Responsable', ancho: 0.13 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const notas = ['Cadena de frío estricta: 2 °C a 8 °C. Nunca almacenar alimentos ni bebidas. Si hay corte de energía, mantener la puerta cerrada y activar nevera portátil con pilas refrigerantes.'];
  const hojas = [];
  for (const eq of eqs) {
    const campos = [['Equipo', eq], ['Rango permitido', '2 °C a 8 °C'], ['Director Técnico', d.encargado]];
    if (modo === 'meses') {
      const rand = crearRng(d, `nevera:${eq}`);
      for (const m of ci.porMes) {
        hojas.push({
          codigo: COD.nevera, titulo: 'Control diario de Nevera / Cadena de Frío (2 °C a 8 °C)', periodo: m.titulo, campos, cols, notas,
          filas: m.dias.map((dia) => [F.dia(dia), hora(rand, 8, 9), dec(rand, 3.2, 6.4, ' °C'), hora(rand, 14, 15), dec(rand, 3.5, 6.8, ' °C'), 'Sí', 'Cadena de frío conforme', d.encargado, ''])
        });
      }
    } else {
      hojas.push({ codigo: COD.nevera, titulo: 'Control diario de Nevera / Cadena de Frío (2 °C a 8 °C)', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(31, cols.length) });
    }
  }
  return hojas;
}

function recepcion(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.08 },
    { titulo: 'Proveedor / Factura', ancho: 0.15 },
    { titulo: 'Medicamento / Dispositivo', ancho: 0.18 },
    { titulo: 'Lote', ancho: 0.08 },
    { titulo: 'Vence', ancho: 0.08, align: 'center' },
    { titulo: 'Reg. INVIMA', ancho: 0.1 },
    { titulo: 'Cant.', ancho: 0.06, align: 'center' },
    { titulo: 'Empaque/Sellos', ancho: 0.08, align: 'center' },
    { titulo: 'Acepta', ancho: 0.07, align: 'center' },
    { titulo: 'Recibió', ancho: 0.12 }
  ];
  const campos = [['Proveedores habituales', d.proveedores && d.proveedores.length ? d.proveedores.join(', ') : '___________________________']];
  const notas = ['Diligencia esta acta al recibir cada pedido de depósito o laboratorio. Verifica registro sanitario INVIMA, lote, fecha de vencimiento e integridad de sellos.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'recep');
    const provs = d.proveedores && d.proveedores.length ? d.proveedores : ['Depósito Farmacéutico Autorizado', 'Cooperativa de Droguistas'];
    const prods = ['Analgésicos / Venta libre', 'Medicamentos con fórmula', 'Dispositivos médicos / Insumos', 'Multivitamínicos / Pediátricos'];
    return ci.porMes.map((m) => {
      const dias = m.dias.filter((_, idx) => idx % 4 === 0);
      return {
        codigo: COD.recepcion, titulo: 'Acta de Recepción Técnica y Administrativa de Medicamentos', periodo: m.titulo, campos, cols, notas,
        filas: dias.map((dia) => [F.dia(dia), `${provs[Math.floor(rand() * provs.length)]}`, prods[Math.floor(rand() * prods.length)], `L${2026}${ent(rand, 10, 99)}`, '2028-06', 'INVIMA Vigente', ent(rand, 12, 60), 'Íntegro', 'Sí', d.encargado])
      };
    });
  }
  return [{ codigo: COD.recepcion, titulo: 'Acta de Recepción Técnica y Administrativa de Medicamentos', periodo: PERIODO_BLANCO, campos, cols, notas, filas: vacias(22, cols.length) }];
}

function vencimientos(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha revisión', ancho: 0.1 },
    { titulo: 'Producto / Presentación', ancho: 0.24 },
    { titulo: 'Lote', ancho: 0.1 },
    { titulo: 'Fecha vence', ancho: 0.1, align: 'center' },
    { titulo: 'Semáforo (R/A/V)', ancho: 0.11, align: 'center' },
    { titulo: 'Acción (FEFO / Retiro / Devolución)', ancho: 0.23 },
    { titulo: 'Revisó', ancho: 0.12 }
  ];
  const notas = ['Semaforización FEFO: ROJO (<3 meses — retirar a área de vencidos/devolución), AMARILLO (3 a 6 meses — prioridad de salida), VERDE (>6 meses — stock normal).'];
  if (modo === 'meses') {
    return [{
      codigo: COD.vencimientos, titulo: 'Control de Fechas de Vencimiento (Semaforización FEFO)', periodo: 'Ciclo 4 meses', campos: [['Director Técnico', d.encargado]], cols, notas,
      filas: ci.porMes.map((m) => [F.dia(m.dias[m.dias.length - 1]), 'Revisión general de estanterías y cadena de frío', 'Todo el stock', 'Vigente', 'Verde', 'Sin medicamentos vencidos en estantería; rotación FEFO verificada', d.encargado])
    }];
  }
  return [{ codigo: COD.vencimientos, titulo: 'Control de Fechas de Vencimiento (Semaforización FEFO)', periodo: PERIODO_BLANCO, campos: [['Director Técnico', d.encargado]], cols, notas, filas: vacias(20, cols.length) }];
}

function limpieza(d, modo, ci) {
  const cols = [
    { titulo: 'Fecha', ancho: 0.09 },
    { titulo: 'Mostrador / Dispens.', ancho: 0.12, align: 'center' },
    { titulo: 'Estanterías', ancho: 0.11, align: 'center' },
    { titulo: 'Nevera / Frío', ancho: 0.11, align: 'center' },
    { titulo: 'Pisos y vitrinas', ancho: 0.11, align: 'center' },
    { titulo: 'Baño / Lavamanos', ancho: 0.12, align: 'center' },
    { titulo: 'Canecas PGIRASA', ancho: 0.11, align: 'center' },
    { titulo: 'Responsable', ancho: 0.14 },
    { titulo: 'Firma', ancho: 0.09 }
  ];
  const notas = ['Marca X al finalizar la limpieza y desinfección diaria. Estanterías y nevera con limpieza profunda semanal sin afectar medicamentos.'];
  if (modo === 'meses') {
    const rand = crearRng(d, 'limp');
    const pers = d.personal && d.personal.length ? d.personal : [d.encargado];
    return ci.porMes.map((m) => ({
      codigo: COD.limpieza, titulo: 'Limpieza y Desinfección de Áreas, Estanterías y Nevera', periodo: m.titulo, campos: [], cols, notas,
      filas: m.dias.map((dia) => [F.dia(dia), 'X', 'X', 'X', 'X', 'X', 'X', pers[Math.floor(rand() * pers.length)], ''])
    }));
  }
  return [{ codigo: COD.limpieza, titulo: 'Limpieza y Desinfección de Áreas, Estanterías y Nevera', periodo: PERIODO_BLANCO, campos: [], cols, notas, filas: vacias(28, cols.length) }];
}

function residuos(d, modo, ci) {
  const cols = [
    { titulo: 'N.°', ancho: 0.05, align: 'center' },
    { titulo: 'Aspecto verificado (Res. 1403/2007 y PGIRASA)', ancho: 0.57 },
    { titulo: 'Cumple', ancho: 0.08, align: 'center' },
    { titulo: 'No cumple', ancho: 0.08, align: 'center' },
    { titulo: 'Observación / Manifiesto RH1', ancho: 0.22 }
  ];
  const campos = [['Gestor autorizado', d.gestorResiduos || '___________________________'], ['Director Técnico', d.encargado]];
  const notas = ['Autoevaluación mensual de requisitos IVC y verificación de entrega de residuos peligrosos/vencidos al gestor autorizado.'];
  if (modo === 'meses') {
    return ci.porMes.map((m) => ({
      codigo: COD.residuos, titulo: 'Registro RH1 (PGIRASA) y Autoevaluación IVC Res. 1403', periodo: m.titulo, campos, cols, notas,
      filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, 'X', '', 'Conforme'])
    }));
  }
  return [{ codigo: COD.residuos, titulo: 'Registro RH1 (PGIRASA) y Autoevaluación IVC Res. 1403', periodo: PERIODO_BLANCO, campos, cols, notas,
    filas: C.CHEQUEO.map((t, i) => [String(i + 1), t, '', '', '']) }];
}

const FORMATOS = { ambiente, nevera, recepcion, vencimientos, limpieza, residuos };

function hojas(id, d, modo = 'blanco') {
  const fn = FORMATOS[id];
  if (!fn) return [];
  const ci = modo === 'meses' ? F.ciclo(d.inicio, 4) : null;
  return fn(d, modo, ci);
}

module.exports = { FORMATOS, hojas };
