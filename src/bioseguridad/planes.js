// ============================================================================
// Planes del Manual de Bioseguridad y PGIRH (producto "bioseguridad")
// Peluquerías, Barberías, Spa de Uñas y Estéticas (Res. 2827/2006 y 2117/2010)
// ----------------------------------------------------------------------------
//   Personalizado   $49.900 (seguimiento $34.900): manual de bioseguridad + PGIRH,
//                   protocolos, cronogramas, 6 carteles, checklist IVC y planillas en blanco.
//   Llave en Mano   $79.900 (seguimiento $59.900): todo lo anterior + planillas de 4 meses ya
//                   diligenciadas con fechas, puestos, equipos de esterilización y personal.
// ============================================================================
const PLANES = {
  personalizado: {
    id: 'personalizado', rango: 1, nombre: 'Plan Personalizado',
    precio: Number(process.env.PRECIO_BIOSEGURIDAD) || 49900,
    descuento: Number(process.env.PRECIO_DESCUENTO_BIOSEGURIDAD) || 34900,
    boton: '💈 Personalizado', emoji: '💈'
  },
  llave: {
    id: 'llave', rango: 2, nombre: 'Plan Llave en Mano',
    precio: Number(process.env.PRECIO_BIOSEGURIDAD_LLAVE) || 79900,
    descuento: Number(process.env.PRECIO_DESCUENTO_BIOSEGURIDAD_LLAVE) || 59900,
    boton: '🔑 Llave en mano', emoji: '🔑'
  },
};
const ORDEN = ['personalizado', 'llave'];

const disponibles = () => ORDEN.slice();
const hayPlanes = () => true;
const activo = (plan) => ORDEN.includes(plan);
const rango = (plan) => (PLANES[plan] ? PLANES[plan].rango : 1);
const info = (plan) => ({ ...(PLANES[plan] || PLANES.personalizado) });

function deMonto(monto) {
  const m = Number(monto) || 0;
  return m >= PLANES.llave.descuento ? 'llave' : 'personalizado';
}

function elegido(texto) {
  const n = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.$]/g, '');
  if (/\b(llave( en mano)?|diligenciad\w*|completo|el mas completo|4 meses|cuatro meses|el de (79|69|59)|(79|69|59) ?(mil|900)|79900|69900|59900)\b/.test(n)) return 'llave';
  if (/\b(personalizad\w*|el sencillo|el basico|el mas barato|el de (49|39|34)|(49|39|34) ?(mil|900)|49900|39900|34900|el primero)\b/.test(n)) return 'personalizado';
  return null;
}

const enfoqueMaster = () => false;

module.exports = { PLANES, ORDEN, disponibles, hayPlanes, activo, rango, info, deMonto, elegido, enfoqueMaster };
