// ============================================================================
// Planes del Kit de Bioseguridad, Esterilización y PGIRASA para Odontología
// Resolución 3100 de 2019 (Habilitación REPS) y Decreto 351 de 2014 (PGIRASA)
// ----------------------------------------------------------------------------
//   Personalizado   $69.900 (seguimiento $54.900): Manual Res. 3100 (PDF + Word),
//                   cronograma, 6 carteles clínicos, checklist y planillas ODO-01 a ODO-06.
//   Llave en Mano   $99.900 (seguimiento $79.900): todo lo anterior + 4 meses de planillas
//                   diligenciadas (Autoclave, Esporas, Unidad Dental, RH1, Temp/HR y Chequeo).
// ============================================================================
const PLANES = {
  personalizado: {
    id: 'personalizado', rango: 1, nombre: 'Plan Personalizado',
    precio: Number(process.env.PRECIO_ODONTOLOGIA) || 69900,
    descuento: Number(process.env.PRECIO_DESCUENTO_ODONTOLOGIA) || 54900,
    boton: '🦷 Personalizado', emoji: '🦷'
  },
  llave: {
    id: 'llave', rango: 2, nombre: 'Plan Llave en Mano',
    precio: Number(process.env.PRECIO_ODONTOLOGIA_LLAVE) || 99900,
    descuento: Number(process.env.PRECIO_DESCUENTO_ODONTOLOGIA_LLAVE) || 79900,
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
  if (/\b(llave( en mano)?|diligenciad\w*|completo|el mas completo|4 meses|cuatro meses|el de (99|89|79)|(99|89|79) ?(mil|900)|99900|89900|79900)\b/.test(n)) return 'llave';
  if (/\b(personalizad\w*|el sencillo|el basico|el mas barato|el de (69|59|54)|(69|59|54) ?(mil|900)|69900|59900|54900|el primero)\b/.test(n)) return 'personalizado';
  return null;
}

const enfoqueMaster = () => false;

module.exports = { PLANES, ORDEN, disponibles, hayPlanes, activo, rango, info, deMonto, elegido, enfoqueMaster };
