// Catálogo de documentos del producto arriendos (Ley 820 de 2003 + Código de Comercio)
const C = require('./contenido');
const R = require('../sanidad/render');
const F = require('../sanidad/fechas');
const { crearDocx } = require('../sanidad/docx');
const { crearZip } = require('../sanidad/zip');

const GRUPOS = {
  base: 'Contratos Blindados y Acta de Inventario (Personalizados PDF + Word)',
  blindaje: 'Blindaje Total: Pagaré, Carta de Instrucciones, 4 Cartas Legales y Filtro Anti-Morosos',
};

const CATALOGO = [
  { id: 'contrato_ley820', grupo: 'base', titulo: 'Contrato de Arrendamiento Vivienda Urbana (Ley 820 de 2003)', sub: 'Blindado con codeudor solidario, cláusula penal 2x, mérito ejecutivo, IPC y prohibición de subarriendo/Airbnb', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Contrato_Arrendamiento_Ley820' },
  { id: 'contrato_local', grupo: 'base', titulo: 'Contrato de Arrendamiento Local Comercial / Oficina', sub: 'Ajustado al Código de Comercio (Art. 518-524) con reajuste libre, permisos y solidaridad', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Contrato_Arrendamiento_Local_Comercial' },
  { id: 'inventario_entrega', grupo: 'base', titulo: 'Acta de Entrega e Inventario Detallado + Contadores', sub: 'Checklist zona por zona y lecturas iniciales de energía, agua y gas lista para firmar', formatos: ['pdf', 'docx'], plan: 'personalizado', archivo: 'Acta_Entrega_Inventario_Inmueble' },
  { id: 'pagare_carta', grupo: 'blindaje', titulo: 'Pagaré con Espacios en Blanco + Carta de Instrucciones', sub: 'Título ejecutivo (Art. 622 C.Co.) para respaldar cánones en mora, servicios públicos y daños', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Pagare_y_Carta_Instrucciones_Arriendo' },
  { id: 'cartas_legales', grupo: 'blindaje', titulo: 'Pack de 4 Cartas Legales Personalizadas', sub: 'Requerimiento de mora, preaviso de 3 meses, notificación de incremento IPC y Acta de Paz y Salvo', formatos: ['pdf', 'docx'], plan: 'llave', archivo: 'Pack_4_Cartas_Legales_Arrendador' },
  { id: 'checklist_estudio', grupo: 'blindaje', titulo: 'Checklist Anti-Morosos (7 Filtros antes de Entregar Llaves)', sub: 'Cómo verificar inquilino, codeudor, finca raíz y antecedentes gratis antes de firmar', formatos: ['pdf'], plan: 'llave', archivo: 'Checklist_Filtro_Inquilinos_Colombia' },
];

const rango = (plan) => (plan === 'llave' ? 2 : 1);
const permitido = (dc, plan) => !!dc && rango(plan || 'personalizado') >= rango(dc.plan);
const doc = (id) => CATALOGO.find((x) => x.id === id) || null;
const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_');

function nombreArchivo(dc, d, formato) {
  return `${sinTildes(dc.archivo)}_${sinTildes(d.nombre).slice(0, 35)}.${formato}`;
}

function bloquesDe(id, d) {
  if (id === 'contrato_ley820') return C.contratoLey820(d);
  if (id === 'contrato_local') return C.contratoLocal(d);
  if (id === 'inventario_entrega') return C.inventarioEntrega(d);
  if (id === 'pagare_carta') return C.pagareCarta(d);
  if (id === 'cartas_legales') return C.cartasLegales(d);
  if (id === 'checklist_estudio') return C.checklistEstudio(d);
  return null;
}

function generar(id, formato, d, plan) {
  const dc = doc(id);
  if (!dc || !dc.formatos.includes(formato) || !permitido(dc, plan)) return null;
  const bloques = bloquesDe(id, d);
  const meta = {
    titulo: `${dc.titulo} · ${d.direccion}`,
    negocio: d.nombre,
    bloques,
    encabezadoIzq: `${d.nombre} · C.C./NIT ${d.cedula}`,
    encabezadoDer: `${d.direccion} · ${F.corta(F.fecha(d.inicio))}`,
    pie: `${d.nombre} · ${d.direccion}, ${d.ciudad} · Ley 820 de 2003`,
    encabezado: `${d.nombre} · ${d.direccion} · ${dc.titulo}`,
  };
  const datos = formato === 'docx' ? crearDocx(meta) : R.documentoPDF(meta);
  return {
    nombre: nombreArchivo(dc, d, formato),
    tipo: formato === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf',
    datos,
  };
}

function zipTodo(d, plan) {
  const carpeta = { base: '1_Contratos_e_Inventario', blindaje: '2_Pagare_Cartas_y_Blindaje' };
  const archivos = [];
  for (const dc of CATALOGO) {
    if (!permitido(dc, plan)) continue;
    for (const f of dc.formatos) {
      const g = generar(dc.id, f, d, plan);
      if (g) archivos.push({ nombre: `${carpeta[dc.grupo]}/${g.nombre}`, datos: g.datos });
    }
  }
  return { nombre: `Kit_Arrendador_Ley820_${sinTildes(d.nombre).slice(0, 35)}.zip`, tipo: 'application/zip', datos: crearZip(archivos) };
}

function muestra(entrada) {
  const { hoyColombia } = require('./datos');
  const canonNum = Number(String(entrada.canon || '').replace(/\D/g, '')) || 1200000;
  const d = {
    nombre: entrada.nombre,
    cedula: entrada.cedula || entrada.nit || '[C.C.]',
    inquilino: '[Nombre del Arrendatario]',
    cedulaInquilino: '[C.C.]',
    direccion: entrada.direccion || 'Dirección del inmueble',
    ciudad: entrada.ciudad || 'Colombia',
    tipo: entrada.tipo || 'apartamento',
    canon: canonNum,
    canonTexto: '$' + canonNum.toLocaleString('es-CO') + ' COP',
    inicio: hoyColombia(),
  };
  return R.documentoPDF({
    titulo: `Acta de Entrega e Inventario · ${d.direccion}`,
    negocio: d.nombre,
    bloques: C.inventarioEntrega(d),
    encabezadoIzq: `${d.nombre} · C.C./NIT ${d.cedula}`,
    encabezadoDer: `Muestra Gratis · ${C.VERSION}`,
    pie: `Muestra gratuita generada para ${d.nombre} · ${d.direccion}`,
  });
}

module.exports = { CATALOGO, GRUPOS, doc, permitido, generar, zipTodo, muestra, nombreArchivo };
