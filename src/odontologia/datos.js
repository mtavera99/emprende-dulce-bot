// ============================================================================
// Datos del consultorio o clínica odontológica (producto "odontologia")
// ============================================================================
const TIPOS = {
  independiente: { nombre: 'Consultorio Odontológico Independiente (Prof. Independiente)', areas: ['recepcion', 'consultorio', 'esterilizacion', 'banos', 'residuos'] },
  clinica: { nombre: 'Clínica Odontológica / IPS', areas: ['recepcion', 'consultorio', 'esterilizacion', 'rx', 'almacenamiento', 'banos', 'residuos'] },
  especialidades: { nombre: 'Consultorio de Especialidades (Ortodoncia / Endodoncia / Cirugía)', areas: ['recepcion', 'consultorio', 'esterilizacion', 'rx', 'almacenamiento', 'banos', 'residuos'] },
  otro: { nombre: 'Otro prestador de salud oral', areas: ['recepcion', 'consultorio', 'esterilizacion', 'banos', 'residuos'] },
};

const AREAS = {
  recepcion: 'Recepción y sala de espera de pacientes',
  consultorio: 'Consultorio / Unidad odontológica',
  esterilizacion: 'Central o área de esterilización (zona sucia, limpia y estéril)',
  rx: 'Área de Rayos X periapical / imagenología',
  almacenamiento: 'Almacenamiento de insumos odontológicos y anestésicos',
  banos: 'Baños de pacientes y personal',
  residuos: 'Cuarto o área de almacenamiento temporal de residuos (PGIRASA)',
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
    reps: limpio(entrada.reps, 30) || 'En trámite / Por asignar',
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 60),
    departamento: limpio(entrada.departamento, 40),
    telefono: limpio(entrada.telefono, 20),
    correo: limpio(entrada.correo, 80),
    tipo: TIPOS[entrada.tipo] ? entrada.tipo : '',
    encargado: limpio(entrada.encargado, 80),
    tarjetaProfesional: limpio(entrada.tarjetaProfesional, 40),
    propietario: limpio(entrada.propietario, 80),
    personal: lista(entrada.personal, 30, 60),
    unidades: Math.min(30, Math.max(1, Math.round(Number(String(entrada.unidades || '1').replace(/\D/g, '')) || 1))),
    autoclaves: lista(entrada.autoclaves, 8, 60),
    gestorResiduos: limpio(entrada.gestorResiduos, 80),
    horario: limpio(entrada.horario, 60),
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.inicio || '')) ? String(entrada.inicio) : hoyColombia(),
  };
  const areas = (Array.isArray(entrada.areas) ? entrada.areas : String(entrada.areas || '').split(',')).filter((a) => AREAS[a]);
  d.areas = areas.length ? [...new Set(areas)] : (TIPOS[d.tipo] || TIPOS.otro).areas.slice();
  if (!d.propietario) d.propietario = d.encargado;
  if (!d.personal.length && d.encargado) d.personal = [d.encargado];
  if (!d.autoclaves.length) d.autoclaves = ['Autoclave a vapor 1 (121 °C / 134 °C)'];

  if (d.nombre.length < 2) e.nombre = 'Escribe el nombre del consultorio o clínica odontológica.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT o la cédula solo con números.';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del consultorio.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!d.tipo) e.tipo = 'Elige el tipo de prestador.';
  if (d.encargado.length < 3) e.encargado = 'Escribe el nombre del odontólogo(a) responsable.';
  const ini = Date.parse(d.inicio + 'T12:00:00Z');
  const hoy = Date.parse(hoyColombia() + 'T12:00:00Z');
  if (!Number.isFinite(ini) || ini < hoy - 62 * 864e5 || ini > hoy + 62 * 864e5) e.inicio = 'La fecha de inicio debe estar dentro de los próximos (o últimos) 2 meses.';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Para generar los documentos necesitamos tu autorización para usar estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, AREAS, MAX_EDICIONES, validar, lista, limpio, hoyColombia };
