// ============================================================================
// Catálogo de documentos del producto turismo (Kit RNT + NTS-TS 002)
// ============================================================================
const C = require('./contenido');
const P = require('./planillas');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  plan: 'Manual de Sostenibilidad NTS-TS 002, Política ESCNNA y Guías RNT',
  carteles: 'Carteles normativos para enmarcar y pegar en el alojamiento',
  blanco: 'Planillas con los datos de tu alojamiento (para llevar mes a mes)',
  meses: 'Planillas de 4 meses diligenciadas · Llave en Mano',
};

const PLANILLAS = C.REGISTROS.map((r) => r);
const CATALOGO = [
  { id: 'manual', grupo: 'plan', titulo: 'Manual de Sostenibilidad Turística (NTS-TS 002)', sub: 'Política de sostenibilidad, cláusula obligatoria ESCNNA, matriz legal, matriz de impactos, protocolo check-in/TRA y aprobación', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Manual_Sostenibilidad_NTS_TS_002' },
  { id: 'cronogramas', grupo: 'plan', titulo: 'Cronograma Anual de Sostenibilidad', sub: 'Plan de actividades de 12 meses (agua, energía, residuos, mantenimiento y renovación RNT)', formatos: ['pdf'], plan: 'personalizado', archivo: 'Cronograma_Sostenibilidad_RNT' },
  { id: 'checklist', grupo: 'plan', titulo: 'Guía de Renovación RNT y Visitas de Control', sub: 'Qué documentos tener en carpeta y trámites externos (RNT Cámara de Comercio, TRA MinCIT, SIRE, FONTUR)', formatos: ['pdf'], plan: 'personalizado', archivo: 'Checklist_Renovacion_RNT_MinCIT' },
  { id: 'carteles', grupo: 'carteles', titulo: '6 carteles normativos para enmarcar', sub: 'Prevención ESCNNA Ley 679, ahorro de agua/energía, código de colores, política de sostenibilidad, convivencia y aviso RNT', formatos: ['pdf'], plan: 'personalizado', archivo: 'Carteles_Alojamiento_RNT' },
  ...PLANILLAS.map((r) => ({ id: `f_${r.id}`, grupo: 'blanco', titulo: `${r.codigo} · ${r.titulo}`, sub: `Frecuencia: ${r.frecuencia.toLowerCase()}`, formatos: ['pdf'], plan: 'personalizado', planilla: r.id, modo: 'blanco', archivo: `${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
  ...PLANILLAS.map((r) => ({ id: `m_${r.id}`, grupo: 'meses', titulo: `${r.codigo} · ${r.titulo} · 4 meses`, sub: 'Consumos, residuos, mantenimientos, encuestas y autoevaluación ya diligenciados', formatos: ['pdf'], plan: 'llave', planilla: r.id, modo: 'meses', archivo: `4_meses_${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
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
  const encabezadoIzq = `${d.nombre} · NIT/C.C. ${d.nit}${d.rnt ? ` · RNT ${d.rnt}` : ''}`;
  let datos;
  if (dc.planilla) {
    const hojas = P.hojas(dc.planilla, d, dc.modo).map((h) => ({
      ...h,
      subtituloCabecera: 'Manual de Sostenibilidad Turística',
      normaCabecera: 'NTS-TS 002 · RNT',
      colorCabecera: '#065f46',
    }));
    datos = R.planillasPDF(d, hojas, {
      titulo: dc.titulo,
      subtituloCabecera: 'Manual de Sostenibilidad Turística',
      normaCabecera: 'Norma NTS-TS 002 · Ley 2068 de 2020',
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
      pie: `${d.nombre} · ${d.direccion}, ${d.ciudad} · NTS-TS 002 · RNT ${d.rnt || ''}`,
      encabezado: `${d.nombre} · NIT/C.C. ${d.nit} · ${dc.titulo} · ${C.VERSION}`,
    };
    datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  }
  return { nombre: nombreArchivo(dc, d, formato), tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', datos };
}

function zipTodo(d, plan) {
  const carpeta = { plan: '1_Manual_NTS_TS_002_y_RNT', carteles: '2_Carteles_para_Enmarcar', blanco: '3_Planillas_en_Blanco', meses: '4_Planillas_4_Meses' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Kit_RNT_Sostenibilidad_${sinTildes(d.nombre).slice(0, 40)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

function muestra(entrada, formato = 'pdf') {
  const d = {
    nombre: entrada.nombre, nit: entrada.nit, rnt: entrada.rnt || 'En trámite',
    direccion: entrada.direccion || 'Dirección del alojamiento', ciudad: entrada.ciudad || 'Ciudad',
    telefono: entrada.telefono || '__________', encargado: '______________________',
    habitaciones: 2, capacidad: 4,
  };
  const hojas = P.FORMATOS.consumos(d, 'blanco', null).map((h) => ({
    ...h,
    subtituloCabecera: 'Manual de Sostenibilidad Turística',
    normaCabecera: 'NTS-TS 002 · RNT',
    colorCabecera: '#065f46',
  }));
  const pdf = R.planillasPDF(d, hojas, {
    objeto: true,
    titulo: 'Muestra gratis · Control de Agua y Energía (NTS-TS 002)',
    marca: `${d.nombre} · NIT/C.C. ${d.nit} · Muestra gratis del Kit RNT y Sostenibilidad (NTS-TS 002)`,
  });
  return formato === 'svg' ? pdf.paginas[0].svg() : pdf.buffer();
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
