// Validación y normalización de los datos del establecimiento (Kit Visita de Bomberos)
const MAX_EDICIONES = 3;

const TIPOS = {
  restaurante: 'Restaurante o cafetería',
  comidas_rapidas: 'Comidas rápidas',
  panaderia: 'Panadería o pastelería',
  carnes: 'Carnicería o expendio de alimentos',
  tienda: 'Tienda, minimercado o almacén',
  belleza: 'Peluquería, barbería o spa',
  oficina: 'Oficina o consultorio',
  bodega: 'Bodega o taller',
  otro: 'Otro establecimiento comercial',
};
const CON_COCINA = ['restaurante', 'comidas_rapidas', 'panaderia'];

function limpio(v, max = 120) {
  return String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function hoyColombia() {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

const entero = (v, min, max) => {
  const n = Math.round(Number(String(v || '').replace(/\D/g, '')) || 0);
  return n ? Math.min(max, Math.max(min, n)) : '';
};

function validar(entrada = {}) {
  const e = {};
  const d = {
    nombre: limpio(entrada.nombre, 90),
    nit: limpio(entrada.nit, 25),
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 50),
    tipo: TIPOS[entrada.tipo] ? entrada.tipo : 'restaurante',
    area: entero(entrada.area, 5, 20000),
    pisos: entero(entrada.pisos, 1, 30) || 1,
    trabajadores: entero(entrada.trabajadores, 1, 500) || 1,
    aforo: entero(entrada.aforo, 1, 5000),
    horario: limpio(entrada.horario, 60) || 'Lunes a domingo',
    responsable: limpio(entrada.responsable, 90),
    cedulaResp: limpio(entrada.cedulaResp, 25),
    telefono: limpio(entrada.telefono, 30),
    extintores: entero(entrada.extintores, 1, 60) || 2,
    gas: entrada.gas === 'no' ? 'no' : entrada.gas === 'si' ? 'si' : (CON_COCINA.includes(entrada.tipo) ? 'si' : 'no'),
    puntoEncuentro: limpio(entrada.puntoEncuentro, 120),
    hospital: limpio(entrada.hospital, 120),
    fechaInicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.fechaInicio || '')) ? String(entrada.fechaInicio) : hoyColombia(),
  };
  if (d.nombre.length < 3) e.nombre = 'Escribe el nombre del negocio.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.nit)) e.nit = 'Escribe el NIT (o la cédula si eres persona natural) solo con números.';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del local.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.responsable.length < 3) e.responsable = 'Escribe el nombre del responsable o propietario.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Necesitamos tu autorización para generar los documentos con estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS, CON_COCINA, MAX_EDICIONES, validar, limpio, hoyColombia };
