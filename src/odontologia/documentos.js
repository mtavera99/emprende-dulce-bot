// ============================================================================
// Catálogo de documentos del producto odontologia (Bioseguridad Res. 3100)
// ============================================================================
const C = require('./contenido');
const P = require('./planillas');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  plan: 'Manual Res. 3100, Esterilización, PGIRASA y Checklist',
  carteles: 'Carteles clínicos normativos para consultorio y esterilización',
  blanco: 'Planillas con los datos de tu consultorio (para fotocopiar cada mes)',
  meses: 'Planillas de 4 meses diligenciadas · Llave en Mano',
};

const PLANILLAS = C.REGISTROS.map((r) => r);
const CATALOGO = [
  { id: 'manual', grupo: 'plan', titulo: 'Manual de Bioseguridad, Esterilización y PGIRASA (Res. 3100)', sub: 'Clasificación Spaulding, central de esterilización, limpieza de unidad dental, EPP, accidente biológico y PGIRASA odontológico', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Manual_Bioseguridad_Odontologia_Res3100' },
  { id: 'cronogramas', grupo: 'plan', titulo: 'Cronograma Clínico Anual', sub: 'Plan de 12 meses: autoclave, pruebas biológicas de esporas, calibración biomédica, PGIRASA y fumigación', formatos: ['pdf'], plan: 'personalizado', archivo: 'Cronograma_Odontologia_Res3100' },
  { id: 'checklist', grupo: 'plan', titulo: 'Carpeta de Verificación Res. 3100 y Soportes Externos', sub: 'Qué documentos tener en carpeta y soportes externos (REPS, calibración autoclave, gestor PGIRASA, RX)', formatos: ['pdf'], plan: 'personalizado', archivo: 'Checklist_Habilitacion_Odontologia' },
  { id: 'carteles', grupo: 'carteles', titulo: '6 carteles clínicos normativos', sub: 'Lavado clínico (5 momentos OMS), ruta de esterilización, PGIRASA odontológico, EPP clínico, unidad dental y accidente biológico', formatos: ['pdf'], plan: 'personalizado', archivo: 'Carteles_Consultorio_Odontologico' },
  ...PLANILLAS.map((r) => ({ id: `f_${r.id}`, grupo: 'blanco', titulo: `${r.codigo} · ${r.titulo}`, sub: `Frecuencia: ${r.frecuencia.toLowerCase()}`, formatos: ['pdf'], plan: 'personalizado', planilla: r.id, modo: 'blanco', archivo: `${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
  ...PLANILLAS.map((r) => ({ id: `m_${r.id}`, grupo: 'meses', titulo: `${r.codigo} · ${r.titulo} · 4 meses`, sub: 'Ciclos de autoclave 121/134 °C, esporas semanales, unidad dental, RH1 y chequeo ya diligenciados', formatos: ['pdf'], plan: 'llave', planilla: r.id, modo: 'meses', archivo: `4_meses_${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
];

const rango = (plan) => require('./planes').rango(plan);
const permitido = (doc, plan) => !!doc && rango(plan || 'personalizado') >= rango(doc.plan);
const doc = (id) => CATALOGO.find((x) => x.id === id) || null;
const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_');

function nombreArchivo(dc, d, formato) {
  return `${sinTildes(dc.archivo)}_${sinTildes(d.nombre).slice(0, 40)}.${formato}`;
}

function bloquesDe(id, d, plan) {
  if (id === 'manual') return C.manual(d);
  if (id === 'cronogramas') return C.cronogramas(d);
  if (id === 'checklist') return C.checklist(d, plan);
  return null;
}

function generar(id, formato, d, plan) {
  const dc = doc(id);
  if (!dc || !dc.formatos.includes(formato) || !permitido(dc, plan)) return null;
  const encabezadoIzq = `${d.nombre} · NIT/C.C. ${d.nit}${d.reps ? ` · REPS ${d.reps}` : ''}`;
  let datos;
  if (dc.planilla) {
    const hojas = P.hojas(dc.planilla, d, dc.modo).map((h) => ({
      ...h,
      subtituloCabecera: 'Bioseguridad y Esterilización Dental',
      normaCabecera: 'Res. 3100 de 2019',
      colorCabecera: '#0e7490',
    }));
    datos = R.planillasPDF(d, hojas, {
      titulo: dc.titulo,
      subtituloCabecera: 'Bioseguridad, Esterilización y PGIRASA',
      normaCabecera: 'Resolución 3100 de 2019 · Decreto 351 de 2014',
    });
  } else if (id === 'carteles') {
    datos = R.cartelesPDF(d, C.carteles(d));
  } else {
    const bloques = bloquesDe(id, d, plan);
    const meta = {
      titulo: `${dc.titulo} · ${d.nombre}`,
      negocio: d.nombre,
      bloques,
      encabezadoIzq,
      encabezadoDer: `${dc.titulo} · ${C.VERSION} · ${F.corta(F.fecha(d.inicio))}`,
      pie: `${d.nombre} · ${d.direccion}, ${d.ciudad} · Res. 3100 de 2019`,
      encabezado: `${d.nombre} · NIT/C.C. ${d.nit} · ${dc.titulo} · ${C.VERSION}`,
    };
    datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  }
  return { nombre: nombreArchivo(dc, d, formato), tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', datos };
}

function zipTodo(d, plan) {
  const carpeta = { plan: '1_Manual_Res3100_y_Checklist', carteles: '2_Carteles_Clinicos', blanco: '3_Planillas_en_Blanco', meses: '4_Planillas_4_Meses' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Bioseguridad_Odontologia_Res3100_${sinTildes(d.nombre).slice(0, 40)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

function muestra(entrada, formato = 'pdf') {
  const d = {
    nombre: entrada.nombre, nit: entrada.nit, reps: entrada.reps || 'En trámite',
    direccion: entrada.direccion || 'Dirección del consultorio', ciudad: entrada.ciudad || 'Ciudad',
    telefono: entrada.telefono || '__________', encargado: '______________________',
    autoclaves: ['Autoclave a vapor 1 (121 °C / 134 °C)'],
  };
  const hojas = P.FORMATOS.autoclave(d, 'blanco', null).map((h) => ({
    ...h,
    subtituloCabecera: 'Bioseguridad y Esterilización Dental',
    normaCabecera: 'Res. 3100 de 2019',
    colorCabecera: '#0e7490',
  }));
  const pdf = R.planillasPDF(d, hojas, {
    objeto: true,
    titulo: 'Muestra gratis · Control de Ciclos de Autoclave (ODO-01)',
    marca: `${d.nombre} · NIT/C.C. ${d.nit} · Muestra gratis del Manual Res. 3100 de 2019`,
  });
  return formato === 'svg' ? pdf.paginas[0].svg() : pdf.buffer();
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
