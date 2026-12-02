// ============================================================================
// Datos de la droguería / farmacia (producto "drogueria"): tipos, áreas y validación.
// ============================================================================
const TIPOS = {
  drogueria: { nombre: 'Droguería independiente / de barrio', areas: ['recepcion', 'almacenamiento', 'cuarentena', 'averiados', 'frio', 'dispensacion', 'banos', 'residuos'] },
  farmacia_drogueria: { nombre: 'Farmacia - Droguería', areas: ['recepcion', 'almacenamiento', 'cuarentena', 'averiados', 'frio', 'dispensacion', 'inyectologia', 'banos', 'residuos'] },
  naturista: { nombre: 'Tienda naturista / Fitoterapéuticos', areas: ['recepcion', 'almacenamiento', 'cuarentena', 'averiados', 'dispensacion', 'banos', 'residuos'] },
  deposito: { nombre: 'Depósito / Distribuidora farmacéutica', areas: ['recepcion', 'almacenamiento', 'cuarentena', 'averiados', 'frio', 'banos', 'residuos'] },
  otro: { nombre: 'Otro establecimiento farmacéutico', areas: ['recepcion', 'almacenamiento', 'cuarentena', 'averiados', 'dispensacion', 'banos', 'residuos'] },
};

const AREAS = {
  recepcion: 'Área de recepción técnica y administrativa',
  almacenamiento: 'Área de almacenamiento y estanterías (FIFO/FEFO)',
  cuarentena: 'Área de cuarentena (rotulada en naranja/amarillo)',
  averiados: 'Área de medicamentos vencidos, averiados y devoluciones (rojo)',
  frio: 'Área de cadena de frío (nevera 2 °C a 8 °C)',
  dispensacion: 'Área de dispensación y atención al usuario',
  inyectologia: 'Cabina de inyectología y monitoreo de glucometría',
  banos: 'Baños y lavamanos',
  residuos: 'Área de almacenamiento temporal de residuos (PGIRASA)',
};

const MAX_EDICIONES = 5;

const limpio = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
function lista(v, maxItems, maxLargo) {
  const xs = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[\n,;]+/);
  const out = [];
  for (const it of xs) {
    const t = limpio(it, maxLargo).replace(/^(\d{1,2}[.)]|[-•*])\s*/, '').trim();
    if (!t || /^(ninguno|ninguna|no|no tengo|n\/a|na)$/i.test(t)) continue;
    if (!out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

function hoyColombia() {
  return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
}

function validar(entrada = {}) {
  const e = {};
  const d = {
    nombre: limpio(entrada.nombre, 80),
    razonSocial: limpio(entrada.razonSocial, 100),
    nit: limpio(entrada.nit, 20),
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 60),
    departamento: limpio(entrada.departamento, 40),
    telefono: limpio(entrada.telefono, 20),
    correo: limpio(entrada.correo, 80),
    tipo: TIPOS[entrada.tipo] ? entrada.tipo : '',
    encargado: limpio(entrada.encargado, 80),
    cargoDirector: limpio(entrada.cargoDirector, 60) || 'Regente de Farmacia / Expendedor de Drogas',
    registroDirector: limpio(entrada.registroDirector, 40),
    propietario: limpio(entrada.propietario, 80),
    personal: lista(entrada.personal, 30, 60),
    neveras: lista(entrada.neveras, 8, 50),
    proveedores: lista(entrada.proveedores, 15, 60),
    gestorResiduos: limpio(entrada.gestorResiduos, 80),
    horario: limpio(entrada.horario, 60),
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.inicio || '')) ? String(entrada.inicio) : hoyColombia(),
  };
  const areas = (Array.isArray(entrada.areas) ? entrada.areas : String(entrada.areas || '').split(',')).filter((a) => AREAS[a]);
  d.areas = areas.length ? [...new Set(areas)] : (TIPOS[d.tipo] || TIPOS.otro).areas.slice();
  if (!d.propietario) d.propietario = d.encargado;
  if (!d.personal.length && d.encargado) d.personal = [d.encargado];
  if (!d.neveras.length) d.neveras = ['Nevera Cadena de Frío 1 (2 °C - 8 °C)'];

  if (d.nombre.length < 2) e.nombre = 'Escribe el nombre de la droguería o farmacia.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT o la cédula solo con números.';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del local.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!d.tipo) e.tipo = 'Elige el tipo de establecimiento.';
  if (d.encargado.length < 3) e.encargado = 'Escribe el nombre del Director Técnico o responsable.';
  const ini = Date.parse(d.inicio + 'T12:00:00Z');
  const hoy = Date.parse(hoyColombia() + 'T12:00:00Z');
  if (!Number.isFinite(ini) || ini < hoy - 62 * 864e5 || ini > hoy + 62 * 864e5) e.inicio = 'La fecha de inicio debe estar dentro de los próximos (o últimos) 2 meses.';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Para generar los documentos necesitamos tu autorización para usar estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, AREAS, MAX_EDICIONES, validar, lista, limpio, hoyColombia };
