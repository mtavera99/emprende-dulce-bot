// Validación y normalización de los datos de la copropiedad (Ley 675 de 2001)
const MAX_EDICIONES = 3;

const TIPOS = {
  residencial: 'Conjunto o edificio residencial',
  mixto: 'Copropiedad mixta (vivienda y comercio)',
  comercial: 'Centro comercial o copropiedad comercial',
};
const MODALIDADES = {
  presencial: 'Presencial',
  virtual: 'No presencial (virtual)',
  mixta: 'Mixta (presencial y virtual)',
};

function limpio(v, max = 120) {
  return String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function hoyColombia() {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

// Fecha por defecto de la asamblea: 30 días después de hoy
function fechaPorDefecto() {
  return new Date(Date.now() - 5 * 3600 * 1000 + 30 * 86400000).toISOString().slice(0, 10);
}

function validar(entrada = {}) {
  const e = {};
  const anioActual = Number(hoyColombia().slice(0, 4));
  const d = {
    nombre: limpio(entrada.nombre, 90), // Nombre de la copropiedad
    nit: limpio(entrada.nit, 25),
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 50),
    tipo: TIPOS[entrada.tipo] ? entrada.tipo : 'residencial',
    unidades: (() => { const u = Math.round(Number(String(entrada.unidades || '').replace(/\D/g, '')) || 0); return u ? Math.min(5000, Math.max(2, u)) : ''; })(),
    administrador: limpio(entrada.administrador, 90),
    cedulaAdmin: limpio(entrada.cedulaAdmin, 25),
    telefono: limpio(entrada.telefono, 30),
    correo: limpio(entrada.correo, 90),
    fechaAsamblea: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.fechaAsamblea || '')) ? String(entrada.fechaAsamblea) : fechaPorDefecto(),
    hora: /^\d{1,2}:\d{2}$/.test(String(entrada.hora || '')) ? String(entrada.hora) : '19:00',
    lugar: limpio(entrada.lugar, 120) || 'Salón comunal de la copropiedad',
    modalidad: MODALIDADES[entrada.modalidad] ? entrada.modalidad : 'presencial',
    ejercicio: Math.min(anioActual + 1, Math.max(anioActual - 3, Number(entrada.ejercicio) || anioActual - (Number(hoyColombia().slice(5, 7)) <= 6 ? 1 : 0))),
    cuota: Number(String(entrada.cuota || '').replace(/\D/g, '')) || 0,
  };
  if (d.nombre.length < 3) e.nombre = 'Escribe el nombre completo de la copropiedad.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT de la copropiedad solo con números (y guion si tiene dígito de verificación).';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección de la copropiedad.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.administrador.length < 3) e.administrador = 'Escribe el nombre del administrador o representante legal.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Necesitamos tu autorización para generar los documentos con estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, MODALIDADES, MAX_EDICIONES, validar, limpio, hoyColombia, fechaPorDefecto };
