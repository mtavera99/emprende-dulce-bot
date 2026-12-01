// ============================================================================
// Planes del Kit RNT + Manual de Sostenibilidad Turística (producto "turismo")
// Airbnb, Viviendas Turísticas, Glampings, Hostales y Hoteles (NTS-TS 002 / Ley 2068)
// ----------------------------------------------------------------------------
//   Personalizado   $59.900 (seguimiento $44.900): Manual NTS-TS 002, Política ESCNNA,
//                   matrices, 6 carteles para enmarcar, checklist RNT y planillas en blanco.
//   Llave en Mano   $89.900 (seguimiento $69.900): todo lo anterior + planillas TUR-01 a TUR-06
//                   de 4 meses ya diligenciadas con consumos, residuos, mantenimiento y chequeos.
// ============================================================================
const PLANES = {
  personalizado: {
    id: 'personalizado', rango: 1, nombre: 'Plan Personalizado',
    precio: Number(process.env.PRECIO_TURISMO) || 59900,
    descuento: Number(process.env.PRECIO_DESCUENTO_TURISMO) || 44900,
    boton: '🏡 Personalizado', emoji: '🏡'
  },
  llave: {
    id: 'llave', rango: 2, nombre: 'Plan Llave en Mano',
    precio: Number(process.env.PRECIO_TURISMO_LLAVE) || 89900,
    descuento: Number(process.env.PRECIO_DESCUENTO_TURISMO_LLAVE) || 69900,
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
  if (/\b(llave( en mano)?|diligenciad\w*|completo|el mas completo|4 meses|cuatro meses|el de (89|79|69)|(89|79|69) ?(mil|900)|89900|79900|69900)\b/.test(n)) return 'llave';
  if (/\b(personalizad\w*|el sencillo|el basico|el mas barato|el de (59|49|44)|(59|49|44) ?(mil|900)|59900|49900|44900|el primero)\b/.test(n)) return 'personalizado';
  return null;
}

const enfoqueMaster = () => false;

module.exports = { PLANES, ORDEN, disponibles, hayPlanes, activo, rango, info, deMonto, elegido, enfoqueMaster };
