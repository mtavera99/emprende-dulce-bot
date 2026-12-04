// Validación y normalización de datos del inmueble y arrendador (Ley 820 de 2003)
const MAX_EDICIONES = 3;

const TIPOS_INMUEBLE = {
  apartamento: { nombre: 'Apartamento / Vivienda urbana (Ley 820)', ley: 'Ley 820 de 2003' },
  casa: { nombre: 'Casa / Vivienda familiar (Ley 820)', ley: 'Ley 820 de 2003' },
  apartaestudio: { nombre: 'Apartaestudio / Habitación independiente (Ley 820)', ley: 'Ley 820 de 2003' },
  local: { nombre: 'Local comercial / Oficina / Bodega (Cód. de Comercio)', ley: 'Código de Comercio Art. 518-524' },
};

function limpio(v, max = 120) {
  return String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function hoyColombia() {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

function validar(entrada = {}) {
  const e = {};
  const canonNum = Number(String(entrada.canon || '').replace(/\D/g, '')) || 1200000;
  const d = {
    nombre: limpio(entrada.nombre, 90), // Nombre del propietario / arrendador
    cedula: limpio(entrada.cedula || entrada.nit, 25),
    inquilino: limpio(entrada.inquilino, 90) || '[Nombre completo del Arrendatario]',
    cedulaInquilino: limpio(entrada.cedulaInquilino, 25) || '[C.C. Arrendatario]',
    codeudor: limpio(entrada.codeudor, 90) || '[Nombre completo del Codeudor Solidario]',
    cedulaCodeudor: limpio(entrada.cedulaCodeudor, 25) || '[C.C. Codeudor]',
    direccion: limpio(entrada.direccion, 120),
    ciudad: limpio(entrada.ciudad, 50),
    matricula: limpio(entrada.matricula, 40) || '[Matrícula Inmobiliaria]',
    tipo: TIPOS_INMUEBLE[entrada.tipo] ? entrada.tipo : 'apartamento',
    canon: canonNum,
    canonTexto: '$' + canonNum.toLocaleString('es-CO') + ' COP',
    duracionMeses: Math.min(60, Math.max(1, Math.round(Number(String(entrada.duracionMeses || '12').replace(/\D/g, '')) || 12))),
    diaPago: Math.min(28, Math.max(1, Math.round(Number(String(entrada.diaPago || '5').replace(/\D/g, '')) || 5))),
    telefono: limpio(entrada.telefono, 30),
    correo: limpio(entrada.correo, 90),
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(entrada.inicio || '')) ? String(entrada.inicio) : hoyColombia(),
  };
  d.nit = d.cedula;

  if (d.nombre.length < 3) e.nombre = 'Escribe el nombre completo del propietario o arrendador.';
  if (!/^[0-9][0-9.\- ]{4,18}[0-9]$/.test(d.cedula)) e.cedula = 'Escribe la cédula o NIT del propietario solo con números.';
  if (d.direccion.length < 5) e.direccion = 'Escribe la dirección del inmueble a arrendar.';
  if (d.ciudad.length < 3) e.ciudad = 'Escribe la ciudad o municipio.';
  if (d.telefono.replace(/\D/g, '').length < 7) e.telefono = 'Escribe un teléfono de contacto.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) e.correo = 'El correo no parece válido (puedes dejarlo vacío).';
  if (!entrada.autoriza && !entrada.autorizaPrevio) e.autoriza = 'Necesitamos tu autorización para generar los documentos con estos datos.';
  return { ok: Object.keys(e).length === 0, datos: d, errores: e };
}

module.exports = { TIPOS_INMUEBLE, MAX_EDICIONES, validar, limpio, hoyColombia };
