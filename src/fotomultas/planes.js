// Planes del Kit Generador de Derechos de Petición para Fotomultas y Comparendos Colombia
const ORDEN = ['personalizado', 'llave'];

const PLANES = {
  personalizado: {
    id: 'personalizado',
    nombre: 'Plan Personalizado',
    emoji: '🚗',
    precio: Number(process.env.PRECIO_FOTOMULTAS) || 39900,
    descuento: Number(process.env.PRECIO_DESCUENTO_FOTOMULTAS) || 29900,
  },
  llave: {
    id: 'llave',
    nombre: 'Plan Blindaje Total',
    emoji: '🔑',
    precio: Number(process.env.PRECIO_FOTOMULTAS_LLAVE) || 59900,
    descuento: Number(process.env.PRECIO_DESCUENTO_FOTOMULTAS_LLAVE) || 44900,
  },
};

const hayPlanes = () => true;
const activo = (id) => !!PLANES[id];
const disponibles = () => ORDEN.slice();
const info = (id) => PLANES[id] || PLANES.personalizado;
const precio = (id, desc = false) => (desc ? info(id).descuento : info(id).precio);

function deMonto(monto) {
  const n = Number(monto) || 0;
  return n >= Math.min(PLANES.llave.descuento, PLANES.llave.precio) - 2000 ? 'llave' : 'personalizado';
}

function elegido(texto) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/\b(llave|blindaje|total|completo|plus|59\.?900|60\.?000|44\.?900|45\.?000|59\b|60\b|44\b|45\b)\b/.test(t)) return 'llave';
  if (/\b(personalizado|basico|sencillo|39\.?900|40\.?000|29\.?900|30\.?000|39\b|40\b|29\b|30\b)\b/.test(t)) return 'personalizado';
  return null;
}

module.exports = { ORDEN, PLANES, hayPlanes, activo, disponibles, info, precio, deMonto, elegido };
