// ============================================================================
// Datos del establecimiento de belleza (bioseguridad): tipos, áreas y validación.
// ============================================================================
const TIPOS = {
  peluqueria: { nombre: 'Peluquería / Salón de belleza', areas: ['recepcion', 'corte', 'lavado', 'unas', 'esterilizacion', 'banos', 'residuos'] },
  barberia: { nombre: 'Barbería', areas: ['recepcion', 'corte', 'lavado', 'esterilizacion', 'banos', 'residuos'] },
  unas: { nombre: 'Spa de uñas / Manicure y pedicure', areas: ['recepcion', 'unas', 'esterilizacion', 'banos', 'residuos'] },
  estetica: { nombre: 'Estética facial / Cejas y pestañas', areas: ['recepcion', 'estetica', 'esterilizacion', 'banos', 'residuos'] },
  integral: { nombre: 'Centro integral de belleza y spa', areas: ['recepcion', 'corte', 'lavado', 'unas', 'estetica', 'esterilizacion', 'banos', 'residuos'] },
  otro: { nombre: 'Otro establecimiento de estética ornamental', areas: ['recepcion', 'corte', 'esterilizacion', 'banos', 'residuos'] },
};

const AREAS = {
  recepcion: 'Recepción y sala de espera',
  corte: 'Puestos de corte, peinado y barbería',
  lavado: 'Zona de lavado de cabello (lavacabezas)',
  unas: 'Mesas de manicure y zona de pedicure',
  estetica: 'Cabina de estética facial, cejas, pestañas o depilación',
  esterilizacion: 'Área de lavado, desinfección y esterilización',
  banos: 'Baños y lavamanos',
  residuos: 'Cuarto o zona de almacenamiento temporal de residuos (PGIRH)',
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
    propietario: limpio(entrada.propietario, 80),
    personal: lista(entrada.personal, 30, 60),
    equiposEsterilizacion: lista(entrada.equiposEsterilizacion, 12, 60),
    puestos: Math.min(50, Math.max(1, Math.round(Number(String(entrada.puestos || '3').replace(/\D/g, '')) || 3))),
    gestorResiduos: limpio(entrada.gestorResiduos, 80),
    frecuenciaRecoleccion: String(entrada.frecuenciaRecoleccion) === 'quincenal' ? 'Quincenal' : String(entrada.frecuenciaRecoleccion) === 'semanal' ? 'Semanal' : 'Mensual',
    desinfectante: limpio(entrada.desinfectante, 60) || 'Amonio cuaternario de 5ª generación / Glutaraldehído al 2%',
    hipoclorito: Math.min(15, Math.max(1, Number(String(entrada.hipoclorito || '5').replace(',', '.')) || 5)),
    horario: limpio(entrada.horario, 60),
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.inicio || '')) ? String(entrada.inicio) : hoyColombia(),
  };
  const areas = (Array.isArray(entrada.areas) ? entrada.areas : String(entrada.areas || '').split(',')).filter((a) => AREAS[a]);
  d.areas = areas.length ? [...new Set(areas)] : (TIPOS[d.tipo] || TIPOS.otro).areas.slice();
  if (!d.propietario) d.propietario = d.encargado;
  if (!d.equiposEsterilizacion.length) d.equiposEsterilizacion = ['Esterilizador de calor seco / UV', 'Cubeta de inmersión química'];

  if (d.nombre.length < 2) e.nombre = 'Escribe el nombre del salón o barbería.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT o la cédula solo con números (puede llevar puntos y el dígito de verificación con guion).';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del local.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!d.tipo) e.tipo = 'Elige el tipo de establecimiento.';
  if (d.encargado.length < 3) e.encargado = 'Escribe el nombre del responsable de bioseguridad.';
  if (!d.personal.length) e.personal = 'Escribe al menos un estilista, barbero o manicurista (puede ser el mismo encargado).';
  const ini = Date.parse(d.inicio + 'T12:00:00Z');
  const hoy = Date.parse(hoyColombia() + 'T12:00:00Z');
  if (!Number.isFinite(ini) || ini < hoy - 62 * 864e5 || ini > hoy + 62 * 864e5) e.inicio = 'La fecha de inicio debe estar dentro de los próximos (o últimos) 2 meses.';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Para generar los documentos necesitamos tu autorización para usar estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, AREAS, MAX_EDICIONES, validar, lista, limpio, hoyColombia };
