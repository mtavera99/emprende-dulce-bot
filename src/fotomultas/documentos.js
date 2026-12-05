// Catálogo de documentos del producto fotomultas (Ley 769/2002 + Sentencia C-038/2020)
const C = require('./contenido');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  base: 'Derechos de Petición y Revocatoria Directa (Personalizados PDF + Word)',
  blindaje: 'Blindaje Total: Tutela, Recurso de Reposición y Guía de Radicación',
};

const CATALOGO = [
  { id: 'peticion_prescripcion', grupo: 'base', titulo: 'Derecho de Petición de Prescripción (Art. 159 Ley 769)', sub: 'Solicita la declaratoria de prescripción (>3 años) y descargue inmediato en SIMIT y RUNT', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Derecho_Peticion_Prescripcion_Comparendo' },
  { id: 'revocatoria_c038', grupo: 'base', titulo: 'Revocatoria Directa · Sentencia C-038/2020 e Indebida Notificación', sub: 'Exige prueba de plena identificación del conductor, guía en 3 días hábiles y calibración ANSV', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Revocatoria_Directa_Fotomulta_C038' },
  { id: 'guia_radicacion', grupo: 'base', titulo: 'Guía de Radicación Electrónica PQRSD y SIMIT', sub: 'Paso a paso desde tu celular + portales oficiales de Bogotá, Medellín, Cali, Barranquilla y todo Colombia', formatos: ['pdf'], plan: 'personalizado', archivo: 'Guia_Radicacion_Fotomultas_Colombia' },
  { id: 'tutela_silencio', grupo: 'blindaje', titulo: 'Acción de Tutela por Silencio Administrativo (Art. 86 C.P.)', sub: 'Si la Secretaría no responde en 15 días hábiles, el juez les ordena responder en 48 horas', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Accion_Tutela_Derecho_Peticion_Transito' },
  { id: 'recurso_reposicion', grupo: 'blindaje', titulo: 'Solicitud de Audiencia Virtual e Impugnación / Reposición', sub: 'Para controvertir fotomultas recientes en audiencia pública o recurrir resoluciones sancionatorias', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Recurso_Reposicion_Impugnacion_Comparendo' },
];

const rango = (plan) => (plan === 'llave' ? 2 : 1);
const permitido = (dc, plan) => !!dc && rango(plan || 'personalizado') >= rango(dc.plan);
const doc = (id) => CATALOGO.find((x) => x.id === id) || null;
const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_');

function nombreArchivo(dc, d, formato) {
  return `${sinTildes(dc.archivo)}_${sinTildes(d.placa || d.nombre).slice(0, 30)}.${formato}`;
}

function bloquesDe(id, d, plan) {
  if (id === 'peticion_prescripcion') return C.peticionPrescripcion(d);
  if (id === 'revocatoria_c038') return C.revocatoriaC038(d);
  if (id === 'tutela_silencio') return C.tutelaSilencio(d);
  if (id === 'recurso_reposicion') return C.recursoReposicion(d);
  if (id === 'guia_radicacion') return C.guiaRadicacion(d, plan);
  return null;
}

function generar(id, formato, d, plan) {
  const dc = doc(id);
  if (!dc || !dc.formatos.includes(formato) || !permitido(dc, plan)) return null;
  const bloques = bloquesDe(id, d, plan);
  const meta = {
    titulo: `${dc.titulo} · Placa ${d.placa}`,
    negocio: d.nombre,
    bloques,
    encabezadoIzq: `${d.nombre} · C.C. ${d.cedula} · Placa ${d.placa}`,
    encabezadoDer: `Comparendo ${d.comparendo} · ${F.corta(F.fecha(d.inicio))}`,
    pie: `${d.nombre} · ${d.secretaria} · Ley 769/2002 y Sentencia C-038/2020`,
    encabezado: `${d.nombre} · C.C. ${d.cedula} · Placa ${d.placa} · ${dc.titulo}`,
  };
  const datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  return {
    nombre: nombreArchivo(dc, d, formato),
    tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf',
    datos,
  };
}

function zipTodo(d, plan) {
  const carpeta = { base: '1_Derechos_de_Peticion_y_Guia', blindaje: '2_Tutela_y_Impugnacion_Blindaje' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Kit_Fotomultas_Comparendos_${sinTildes(d.placa || d.nombre).slice(0, 30)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

function muestra(entrada) {
  const { hoyColombia, aniosTranscurridos } = require('./datos');
  const fc = /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.fechaComparendo || '')) ? entrada.fechaComparendo : hoyColombia();
  const anios = aniosTranscurridos(fc);
  const d = {
    nombre: entrada.nombre,
    cedula: entrada.cedula || entrada.nit || '[C.C.]',
    placa: entrada.placa ? String(entrada.placa).toUpperCase() : '[placa]',
    comparendo: entrada.comparendo || '00000000',
    fechaComparendo: fc,
    secretaria: entrada.secretaria || 'Secretaría de Movilidad',
    ciudad: entrada.ciudad || 'Colombia',
    inicio: hoyColombia(),
    anios,
    prescrito: anios >= 3,
  };
  return R.documentoPDF({
    titulo: entrada.placa ? `Diagnóstico Gratuito Fotomulta · Placa ${d.placa}` : 'Diagnóstico Gratuito Fotomulta',
    negocio: d.nombre,
    bloques: C.diagnosticoMuestra(d),
    encabezadoIzq: `${d.nombre} · C.C. ${d.cedula} · Placa ${d.placa}`,
    encabezadoDer: `Diagnóstico Preliminar · ${C.VERSION}`,
    pie: `Muestra gratuita generada para ${d.nombre}${entrada.placa ? ` · Placa ${d.placa}` : ''}`,
  });
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
