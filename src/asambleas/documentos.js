// Catálogo de documentos del Kit Asamblea de Propiedad Horizontal (Ley 675 de 2001)
const C = require('./contenido');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  asamblea: 'Kit Asamblea Ordinaria: convocatoria, orden del día, poderes, quórum, acta y guía Ley 675 (PDF + Word)',
  administracion: 'Administración Total: extraordinaria, presupuesto, cobro de cartera, paz y salvo, informe y convivencia',
};

const CATALOGO = [
  { id: 'convocatoria', grupo: 'asamblea', titulo: 'Convocatoria a Asamblea General Ordinaria', sub: 'Con fecha, hora, lugar, orden del día y aviso de segunda convocatoria (Art. 39 y 41)', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Convocatoria_Asamblea_Ordinaria', fn: 'convocatoria' },
  { id: 'orden_dia', grupo: 'asamblea', titulo: 'Orden del Día y Guía para Desarrollar la Asamblea', sub: 'Los 12 puntos y qué hacer en cada uno', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Orden_del_Dia_Asamblea', fn: 'ordenDia' },
  { id: 'poderes', grupo: 'asamblea', titulo: 'Formato de Poder de Representación', sub: 'Para que el propietario que no asiste vote por medio de un apoderado', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Formato_Poder_Asamblea', fn: 'poderes' },
  { id: 'asistencia', grupo: 'asamblea', titulo: 'Planilla de Asistencia, Coeficientes y Quórum', sub: 'Registro de 30 unidades y control del quórum durante la reunión', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Planilla_Asistencia_Quorum', fn: 'asistencia' },
  { id: 'acta', grupo: 'asamblea', titulo: 'Modelo de Acta de Asamblea Ordinaria', sub: 'Lista para llenar y firmar por presidente y secretario (Art. 47)', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Modelo_Acta_Asamblea', fn: 'acta' },
  { id: 'guia_675', grupo: 'asamblea', titulo: 'Guía Rápida Ley 675: Plazos, Quórum y Mayorías', sub: 'Tabla de reglas con artículos y cronograma de 6 semanas', formatos: ['pdf'], plan: 'personalizado', archivo: 'Guia_Rapida_Ley_675', fn: 'guia675' },
  { id: 'extraordinaria', grupo: 'administracion', titulo: 'Convocatoria Extraordinaria y Segunda Convocatoria', sub: 'Para asuntos urgentes y para cuando no hay quórum', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Convocatoria_Extraordinaria_y_Segunda', fn: 'extraordinaria' },
  { id: 'presupuesto', grupo: 'administracion', titulo: 'Presupuesto Anual y Cálculo de Cuotas por Coeficiente', sub: 'Rubros, fondo de imprevistos (mínimo 1 %) y tabla de cuotas', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Presupuesto_y_Cuotas_Administracion', fn: 'presupuesto' },
  { id: 'cobro', grupo: 'administracion', titulo: 'Cartas de Cobro en Mora (3 niveles) y Certificado de Deuda', sub: 'Certificado para cobro ejecutivo según el Art. 48', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Cartas_Cobro_y_Certificado_Deuda', fn: 'cobro' },
  { id: 'paz_salvo', grupo: 'administracion', titulo: 'Certificado de Paz y Salvo', sub: 'Para venta o arriendo de una unidad', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Paz_y_Salvo_Administracion', fn: 'pazSalvo' },
  { id: 'informe', grupo: 'administracion', titulo: 'Plantilla de Informe de Gestión del Administrador', sub: 'Gestión, obras, cartera y proyectos para presentar en la asamblea', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Informe_Gestion_Administrador', fn: 'informe' },
  { id: 'convivencia', grupo: 'administracion', titulo: 'Formatos de Convivencia', sub: 'Queja, citación del comité y acta de compromiso', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Formatos_Comite_Convivencia', fn: 'convivencia' },
];

const rango = (plan) => (plan === 'llave' ? 2 : 1);
const permitido = (dc, plan) => !!dc && rango(plan || 'personalizado') >= rango(dc.plan);
const doc = (id) => CATALOGO.find((x) => x.id === id) || null;
const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_');

function nombreArchivo(dc, d, formato) {
  return `${sinTildes(dc.archivo)}_${sinTildes(d.nombre).slice(0, 35)}.${formato}`;
}

function generar(id, formato, d, plan) {
  const dc = doc(id);
  if (!dc || !dc.formatos.includes(formato) || !permitido(dc, plan)) return null;
  const meta = {
    titulo: `${dc.titulo} · ${d.nombre}`,
    negocio: d.nombre,
    bloques: C[dc.fn](d),
    encabezadoIzq: `${d.nombre} · NIT ${d.nit}`,
    encabezadoDer: `${d.ciudad} · Asamblea ${F.corta(F.fecha(d.fechaAsamblea))}`,
    pie: `${d.nombre} · NIT ${d.nit} · ${d.ciudad} · Ley 675 de 2001`,
    encabezado: `${d.nombre} · NIT ${d.nit} · ${dc.titulo}`,
  };
  const datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  return {
    nombre: nombreArchivo(dc, d, formato),
    tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf',
    datos,
  };
}

function zipTodo(d, plan) {
  const carpeta = { asamblea: '1_Asamblea_Ordinaria', administracion: '2_Administracion_Total' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Kit_Asamblea_PH_${sinTildes(d.nombre).slice(0, 35)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

// Muestra gratis: la convocatoria con el nombre y el NIT de la copropiedad
function muestra(entrada) {
  const { fechaPorDefecto, hoyColombia } = require('./datos');
  const hoy = hoyColombia();
  const d = {
    nombre: entrada.nombre,
    nit: entrada.nit || entrada.cedula || '[NIT]',
    direccion: entrada.direccion || '[Dirección de la copropiedad]',
    ciudad: entrada.ciudad || 'Colombia',
    tipo: 'residencial',
    unidades: '',
    administrador: entrada.administrador || '[Nombre del administrador]',
    cedulaAdmin: '',
    fechaAsamblea: fechaPorDefecto(),
    hora: '19:00',
    lugar: 'Salón comunal de la copropiedad',
    modalidad: 'presencial',
    ejercicio: Number(hoy.slice(0, 4)) - (Number(hoy.slice(5, 7)) <= 6 ? 1 : 0),
  };
  return R.documentoPDF({
    titulo: `Convocatoria a Asamblea · ${d.nombre}`,
    negocio: d.nombre,
    bloques: C.convocatoria(d),
    encabezadoIzq: `${d.nombre} · NIT ${d.nit}`,
    encabezadoDer: `Muestra Gratis · ${C.VERSION}`,
    pie: `Muestra gratuita generada para ${d.nombre} · NIT ${d.nit}`,
  });
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
