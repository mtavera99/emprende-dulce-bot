// ============================================================================
// Catálogo de documentos del producto drogueria (Manual Res. 1403 de 2007)
// ============================================================================
const C = require('./contenido');
const P = require('./planillas');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  plan: 'Manual de Procesos Res. 1403, Cronograma y Checklist IVC',
  carteles: 'Carteles normativos para áreas delimitadas y cadena de frío',
  blanco: 'Planillas con los datos de tu droguería (para fotocopiar cada mes)',
  meses: 'Planillas de 4 meses diligenciadas · Llave en Mano',
};

const PLANILLAS = C.REGISTROS.map((r) => r);
const CATALOGO = [
  { id: 'manual', grupo: 'plan', titulo: 'Manual de Procesos y Procedimientos (Res. 1403/2007)', sub: 'Selección, adquisición, recepción técnica INVIMA, almacenamiento FIFO/FEFO, control ambiental, dispensación, inyectología y PGIRASA', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Manual_Procesos_Res_1403' },
  { id: 'cronogramas', grupo: 'plan', titulo: 'Cronograma Anual Farmacéutico', sub: 'Plan de 12 meses: control ambiental, FEFO, calibración de termohigrómetros, fumigación y PGIRASA', formatos: ['pdf'], plan: 'personalizado', archivo: 'Cronograma_Drogueria_Res_1403' },
  { id: 'checklist', grupo: 'plan', titulo: 'Carpeta de Visita IVC y Soportes Externos', sub: 'Qué revisa la Secretaría de Salud y qué anexar (Director Técnico, calibración ONAC, gestor PGIRASA, fumigación)', formatos: ['pdf'], plan: 'personalizado', archivo: 'Checklist_Visita_IVC_Drogueria' },
  { id: 'carteles', grupo: 'carteles', titulo: '6 carteles normativos para la droguería', sub: 'Cadena de frío 2-8 °C, condiciones ambientales 15-25 °C, áreas delimitadas, PGIRASA, lavado de manos y Dirección Técnica', formatos: ['pdf'], plan: 'personalizado', archivo: 'Carteles_Drogueria_Res_1403' },
  ...PLANILLAS.map((r) => ({ id: `f_${r.id}`, grupo: 'blanco', titulo: `${r.codigo} · ${r.titulo}`, sub: `Frecuencia: ${r.frecuencia.toLowerCase()}`, formatos: ['pdf'], plan: 'personalizado', planilla: r.id, modo: 'blanco', archivo: `${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
  ...PLANILLAS.map((r) => ({ id: `m_${r.id}`, grupo: 'meses', titulo: `${r.codigo} · ${r.titulo} · 4 meses`, sub: 'Lecturas AM/PM dentro de norma (15-25 °C, 45-65 % HR, Nevera 2-8 °C), actas, FEFO y limpieza listas', formatos: ['pdf'], plan: 'llave', planilla: r.id, modo: 'meses', archivo: `4_meses_${r.codigo}_${r.titulo.replace(/\s+/g, '_')}` })),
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
  const encabezadoIzq = `${d.nombre} · NIT/C.C. ${d.nit}`;
  let datos;
  if (dc.planilla) {
    const hojas = P.hojas(dc.planilla, d, dc.modo).map((h) => ({
      ...h,
      subtituloCabecera: 'Manual de Procesos Farmacéuticos',
      normaCabecera: 'Res. 1403 de 2007',
      colorCabecera: '#1e3a8a',
    }));
    datos = R.planillasPDF(d, hojas, {
      titulo: dc.titulo,
      subtituloCabecera: 'Manual de Procesos Farmacéuticos',
      normaCabecera: 'Resolución 1403 de 2007 · Decreto 780 de 2016',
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
      pie: `${d.nombre} · ${d.direccion}, ${d.ciudad} · Res. 1403 de 2007`,
      encabezado: `${d.nombre} · NIT/C.C. ${d.nit} · ${dc.titulo} · ${C.VERSION}`,
    };
    datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  }
  return { nombre: nombreArchivo(dc, d, formato), tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', datos };
}

function zipTodo(d, plan) {
  const carpeta = { plan: '1_Manual_Res_1403_y_Checklist', carteles: '2_Carteles_Normativos', blanco: '3_Planillas_en_Blanco', meses: '4_Planillas_4_Meses' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Manual_Drogueria_Res1403_${sinTildes(d.nombre).slice(0, 40)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

function muestra(entrada, formato = 'pdf') {
  const d = {
    nombre: entrada.nombre, nit: entrada.nit,
    direccion: entrada.direccion || 'Dirección de la droguería', ciudad: entrada.ciudad || 'Ciudad',
    telefono: entrada.telefono || '__________', encargado: '______________________',
  };
  const hojas = P.FORMATOS.ambiente(d, 'blanco', null).map((h) => ({
    ...h,
    subtituloCabecera: 'Manual de Procesos Farmacéuticos',
    normaCabecera: 'Res. 1403 de 2007',
    colorCabecera: '#1e3a8a',
  }));
  const pdf = R.planillasPDF(d, hojas, {
    objeto: true,
    titulo: 'Muestra gratis · Control de Temperatura Ambiente y Humedad (FAR-01)',
    marca: `${d.nombre} · NIT/C.C. ${d.nit} · Muestra gratis del Manual Res. 1403 de 2007`,
  });
  return formato === 'svg' ? pdf.paginas[0].svg() : pdf.buffer();
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
