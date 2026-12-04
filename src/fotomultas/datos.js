// Validación y normalización de datos del conductor / comparendo (Fotomultas Colombia)
const MAX_EDICIONES = 3;

const TIPOS_CASO = {
  fotomulta: { nombre: 'Fotomulta / Cámara de fotodetección (Sentencia C-038/2020)', sigla: 'FOT' },
  prescripcion: { nombre: 'Comparendo antiguo (> 3 años · Prescripción Art. 159 Ley 769)', sigla: 'PRE' },
  notificacion: { nombre: 'Indebida notificación (nunca me notificaron en 3 días hábiles)', sigla: 'NOT' },
  coactivo: { nombre: 'Cobro coactivo o mandamiento de pago prescrito', sigla: 'COA' },
  otro: { nombre: 'Otro comparendo de tránsito / SIMIT', sigla: 'OTR' },
};

const VEHICULOS = {
  moto: 'Motocicleta',
  carro: 'Automóvil / Camioneta',
  publico: 'Vehículo de servicio público / carga',
};

function limpio(v, max = 120) {
  return String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function hoyColombia() {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

function aniosTranscurridos(fechaStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fechaStr || ''))) return 0;
  const f = Date.parse(fechaStr + 'T12:00:00Z');
  const hoy = Date.parse(hoyColombia() + 'T12:00:00Z');
  if (!Number.isFinite(f)) return 0;
  return Math.max(0, Number(((hoy - f) / (365.25 * 864e5)).toFixed(1)));
}

function validar(entrada = {}) {
  const e = {};
  const d = {
    nombre: limpio(entrada.nombre, 90),
    cedula: limpio(entrada.cedula || entrada.nit, 25),
    placa: limpio(entrada.placa, 12).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
    comparendo: limpio(entrada.comparendo, 40),
    fechaComparendo: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.fechaComparendo || '')) ? String(entrada.fechaComparendo) : hoyColombia(),
    secretaria: limpio(entrada.secretaria, 90) || 'Secretaría Distrital de Movilidad',
    ciudad: limpio(entrada.ciudad, 50),
    direccion: limpio(entrada.direccion, 110),
    telefono: limpio(entrada.telefono, 30),
    correo: limpio(entrada.correo, 90),
    tipo: TIPOS_CASO[entrada.tipo] ? entrada.tipo : 'fotomulta',
    vehiculo: VEHICULOS[entrada.vehiculo] ? entrada.vehiculo : 'moto',
    valorMulta: limpio(entrada.valorMulta, 30) || '$650.000 COP',
    inicio: hoyColombia(),
  };
  d.anios = aniosTranscurridos(d.fechaComparendo);
  d.prescrito = d.anios >= 3;
  // Compatibilidad con panel general (acceso.negocio.nombre)
  d.nit = d.cedula;

  if (d.nombre.length < 3) e.nombre = 'Escribe tu nombre completo tal como aparece en la cédula.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.cedula)) e.cedula = 'Escribe tu número de cédula solo con números.';
  if (d.placa.length < 5) e.placa = 'Escribe la placa del vehículo (ej. ABC123 o ABC12D).';
  if (d.comparendo.length < 4) e.comparendo = 'Escribe el número de comparendo o resolución del SIMIT.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.direccion.length < 5) e.direccion = 'Escribe tu dirección de notificación.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Necesitamos tu autorización para generar los documentos con estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS_CASO, VEHICULOS, MAX_EDICIONES, validar, limpio, hoyColombia, aniosTranscurridos };
