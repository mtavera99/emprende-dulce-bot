// ============================================================================
// Datos del alojamiento turístico (producto "turismo"): tipos, áreas y validación.
// ============================================================================
const TIPOS = {
  vivienda_turistica: { nombre: 'Vivienda Turística / Airbnb / Apartamento', areas: ['recepcion', 'habitaciones', 'cocina', 'zonas_comunes', 'residuos'] },
  glamping: { nombre: 'Glamping / Cabañas ecológicas', areas: ['recepcion', 'habitaciones', 'zonas_comunes', 'residuos'] },
  hotel: { nombre: 'Hotel / Apartahotel', areas: ['recepcion', 'habitaciones', 'cocina', 'zonas_comunes', 'lavanderia', 'residuos'] },
  hostal: { nombre: 'Hostal / Posada turística', areas: ['recepcion', 'habitaciones', 'cocina', 'zonas_comunes', 'residuos'] },
  finca_turistica: { nombre: 'Finca turística / Casa campestre', areas: ['recepcion', 'habitaciones', 'cocina', 'zonas_comunes', 'piscina_spa', 'residuos'] },
  otro: { nombre: 'Otro alojamiento turístico', areas: ['recepcion', 'habitaciones', 'zonas_comunes', 'residuos'] },
};

const AREAS = {
  recepcion: 'Recepción / Check-in / Entrada principal',
  habitaciones: 'Habitaciones, baños privados y camas',
  cocina: 'Cocina / Cocineta / Comedor de huéspedes',
  zonas_comunes: 'Sala, terrazas, balcones y zonas sociales',
  piscina_spa: 'Piscina, jacuzzi, sauna o zonas húmedas',
  lavanderia: 'Zona de lavandería y almacenamiento de lencería',
  residuos: 'Punto ecológico / Almacenamiento de residuos',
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
    rnt: limpio(entrada.rnt, 20) || 'En trámite / Por asignar',
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 60),
    departamento: limpio(entrada.departamento, 40),
    telefono: limpio(entrada.telefono, 20),
    correo: limpio(entrada.correo, 80),
    tipo: TIPOS[entrada.tipo] ? entrada.tipo : '',
    encargado: limpio(entrada.encargado, 80),
    propietario: limpio(entrada.propietario, 80),
    personal: lista(entrada.personal, 30, 60),
    habitaciones: Math.min(500, Math.max(1, Math.round(Number(String(entrada.habitaciones || '2').replace(/\D/g, '')) || 2))),
    capacidad: Math.min(2000, Math.max(1, Math.round(Number(String(entrada.capacidad || '4').replace(/\D/g, '')) || 4))),
    empresaAseo: limpio(entrada.empresaAseo, 60) || 'Servicio municipal de aseo',
    plataformas: limpio(entrada.plataformas, 80) || 'Airbnb, Booking y reservas directas',
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.inicio || '')) ? String(entrada.inicio) : hoyColombia(),
  };
  const areas = (Array.isArray(entrada.areas) ? entrada.areas : String(entrada.areas || '').split(',')).filter((a) => AREAS[a]);
  d.areas = areas.length ? [...new Set(areas)] : (TIPOS[d.tipo] || TIPOS.otro).areas.slice();
  if (!d.propietario) d.propietario = d.encargado;
  if (!d.personal.length && d.encargado) d.personal = [d.encargado];

  if (d.nombre.length < 2) e.nombre = 'Escribe el nombre del alojamiento, Airbnb o hotel.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT o la cédula solo con números.';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del alojamiento.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!d.tipo) e.tipo = 'Elige el tipo de alojamiento.';
  if (d.encargado.length < 3) e.encargado = 'Escribe el nombre del anfitrión o responsable de sostenibilidad.';
  const ini = Date.parse(d.inicio + 'T12:00:00Z');
  const hoy = Date.parse(hoyColombia() + 'T12:00:00Z');
  if (!Number.isFinite(ini) || ini < hoy - 62 * 864e5 || ini > hoy + 62 * 864e5) e.inicio = 'La fecha de inicio debe estar dentro de los próximos (o últimos) 2 meses.';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Para generar los documentos necesitamos tu autorización para usar estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, AREAS, MAX_EDICIONES, validar, lista, limpio, hoyColombia };
