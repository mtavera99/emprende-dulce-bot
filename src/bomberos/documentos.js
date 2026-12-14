// Catálogo de documentos del Kit Visita de Bomberos (Plan de Emergencias y Contingencias)
const C = require('./contenido');
const R = require('../sanidad/render');
const { PDF, lineas } = require('../sanidad/pdf');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  visita: 'Kit Visita de Bomberos: plan de emergencias, evacuación, brigada, planillas y lista de chequeo (PDF + Word)',
  llave: 'Llave en Mano: planillas con fechas de 12 meses, señalización, simulacro, capacitación, cronograma y gas',
};

const CATALOGO = [
  { id: 'plan', grupo: 'visita', titulo: 'Plan de Emergencias y Contingencias del Establecimiento', sub: 'Amenazas y vulnerabilidad, recursos, brigada, procedimientos de incendio, sismo, gas y primeros auxilios', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Plan_de_Emergencias_y_Contingencias', fn: 'plan' },
  { id: 'checklist', grupo: 'visita', titulo: 'Lista de Chequeo para la Visita de Bomberos', sub: 'Los 16 puntos que revisa el inspector, para corregir antes de la visita', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Lista_Chequeo_Visita_Bomberos', fn: 'checklist' },
  { id: 'evacuacion', grupo: 'visita', titulo: 'Plan de Evacuación y Croquis del Local', sub: 'Instrucciones, símbolos y cuadrícula para dibujar la ruta y el punto de encuentro', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Plan_Evacuacion_y_Croquis', fn: 'evacuacion' },
  { id: 'brigada', grupo: 'visita', titulo: 'Acta de Conformación de la Brigada de Emergencias', sub: 'Roles, funciones y firmas del personal', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Acta_Brigada_de_Emergencias', fn: 'brigada' },
  { id: 'extintores', grupo: 'visita', titulo: 'Planilla de Inspección Mensual de Extintores', sub: '12 meses por extintor + control de recargas', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Planilla_Inspeccion_Extintores', fn: 'extintores' },
  { id: 'botiquin', grupo: 'visita', titulo: 'Planilla de Revisión del Botiquín', sub: 'Elementos mínimos y revisión mensual', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Planilla_Revision_Botiquin', fn: 'botiquin' },
  { id: 'numeros', grupo: 'visita', titulo: 'Cartel de Números de Emergencia', sub: 'Para pegar junto a la caja o la entrada', formatos: ['pdf'], plan: 'personalizado', archivo: 'Cartel_Numeros_Emergencia', fn: 'numeros' },
  { id: 'senales', grupo: 'llave', titulo: 'Señalización para Imprimir (8 señales)', sub: 'Salida, ruta de evacuación, extintor, botiquín, punto de encuentro, riesgo eléctrico, no fumar y gas', formatos: ['pdf'], plan: 'llave', archivo: 'Senalizacion_Emergencias', fn: null },
  { id: 'locativa', grupo: 'llave', titulo: 'Inspección Mensual de Seguridad Locativa', sub: 'Salidas, electricidad, gas, inflamables y orden, con los 12 meses ya fechados', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Inspeccion_Seguridad_Locativa', fn: 'locativa' },
  { id: 'cronograma', grupo: 'llave', titulo: 'Cronograma Anual de Emergencias', sub: 'Inspecciones, capacitaciones, simulacro y recarga con fechas de los 12 meses', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Cronograma_Anual_Emergencias', fn: 'cronograma' },
  { id: 'simulacro', grupo: 'llave', titulo: 'Guion, Evaluación y Acta de Simulacro de Evacuación', sub: 'Paso a paso para hacer el simulacro anual y dejarlo documentado', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Simulacro_Evacuacion', fn: 'simulacro' },
  { id: 'capacitacion', grupo: 'llave', titulo: 'Programa de Capacitación y Registro de Asistencia', sub: 'Temas mínimos para el personal y planilla de firmas', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Capacitacion_Emergencias', fn: 'capacitacion' },
  { id: 'gas', grupo: 'llave', titulo: 'Procedimiento Seguro de Gas y Cocina', sub: 'Rutina diaria, prohibiciones y registro de revisión', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Procedimiento_Gas_y_Cocina', fn: 'gas' },
];

const rango = (plan) => (plan === 'llave' ? 2 : 1);
const permitido = (dc, plan) => !!dc && rango(plan || 'personalizado') >= rango(dc.plan);
const doc = (id) => CATALOGO.find((x) => x.id === id) || null;
const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_');

function nombreArchivo(dc, d, formato) {
  return `${sinTildes(dc.archivo)}_${sinTildes(d.nombre).slice(0, 35)}.${formato}`;
}

// ---------------------------------------------------------------------------- Señalización
const SENALES = [
  { titulo: 'SALIDA', sub: 'Salida de emergencia', color: '#15803d', icono: '>>' },
  { titulo: 'RUTA DE EVACUACIÓN', sub: 'Siga la flecha hasta la salida', color: '#15803d', icono: '>>' },
  { titulo: 'EXTINTOR', sub: 'Úselo solo en fuegos pequeños', color: '#dc2626', icono: 'E' },
  { titulo: 'BOTIQUÍN', sub: 'Primeros auxilios', color: '#15803d', icono: '+' },
  { titulo: 'PUNTO DE ENCUENTRO', sub: 'Reúnase aquí en caso de evacuación', color: '#15803d', icono: 'PE' },
  { titulo: 'RIESGO ELÉCTRICO', sub: 'No manipule tableros ni cables', color: '#ca8a04', icono: '!' },
  { titulo: 'PROHIBIDO FUMAR', sub: 'En todo el establecimiento', color: '#dc2626', icono: 'X' },
  { titulo: 'GAS · CIERRE AQUÍ', sub: 'Llave de paso del gas', color: '#ca8a04', icono: 'G' },
];

function senalesPDF(d) {
  const pdf = new PDF({ titulo: 'Señalización de emergencias', autor: d.nombre });
  for (const s of SENALES) {
    const p = pdf.pagina('carta', true);
    p.rect(30, 30, p.w - 60, p.h - 60, { relleno: s.color });
    p.rect(60, 60, 190, 190, { relleno: '#ffffff' });
    p.texto(155, 100, s.icono, { size: s.icono.length > 1 ? 80 : 120, bold: true, color: s.color, align: 'center' });
    let tam = 54;
    while (tam > 26 && lineas(s.titulo, tam, true, p.w - 340).length > 2) tam -= 4;
    lineas(s.titulo, tam, true, p.w - 340).forEach((l, i) => p.texto(290, 95 + i * (tam + 6), l, { size: tam, bold: true, color: '#ffffff' }));
    lineas(s.sub, 22, false, p.w - 120).forEach((l, i) => p.texto(p.w / 2, 300 + i * 28, l, { size: 22, color: '#ffffff', align: 'center' }));
    p.texto(p.w / 2, p.h - 70, `${d.nombre} · Plan de Emergencias`, { size: 12, color: '#ffffff', align: 'center' });
  }
  return pdf.buffer();
}

function generar(id, formato, d, plan) {
  const dc = doc(id);
  if (!dc || !dc.formatos.includes(formato) || !permitido(dc, plan)) return null;
  let datos;
  if (id === 'senales') datos = senalesPDF(d);
  else {
    const meta = {
      titulo: `${dc.titulo} · ${d.nombre}`,
      negocio: d.nombre,
      bloques: C[dc.fn](d, plan),
      encabezadoIzq: `${d.nombre} · NIT ${d.nit}`,
      encabezadoDer: `${d.ciudad} · Plan de Emergencias 2026-2027`,
      pie: `${d.nombre} · NIT ${d.nit} · ${d.direccion}, ${d.ciudad}`,
      encabezado: `${d.nombre} · NIT ${d.nit} · ${dc.titulo}`,
    };
    datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  }
  return {
    nombre: nombreArchivo(dc, d, formato),
    tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf',
    datos,
  };
}

function zipTodo(d, plan) {
  const carpeta = { visita: '1_Kit_Visita_de_Bomberos', llave: '2_Llave_en_Mano' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Kit_Bomberos_${sinTildes(d.nombre).slice(0, 35)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

// Muestra gratis: la lista de chequeo de la visita con el nombre del negocio
function muestra(entrada) {
  const d = {
    nombre: entrada.nombre,
    nit: entrada.nit || '__________',
    direccion: entrada.direccion || '',
    ciudad: entrada.ciudad || '',
    tipo: entrada.tipo || 'restaurante',
    responsable: entrada.responsable || '',
    gas: entrada.gas || '',
  };
  return R.documentoPDF({
    titulo: `Lista de Chequeo Visita de Bomberos · ${d.nombre}`,
    negocio: d.nombre,
    bloques: C.checklist(d),
    encabezadoIzq: `${d.nombre} · NIT ${d.nit}`,
    encabezadoDer: `Muestra Gratis · ${C.VERSION}`,
    pie: `Muestra gratuita generada para ${d.nombre}`,
  });
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo, senalesPDF };
