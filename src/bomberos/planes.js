// Planes del Kit Visita de Bomberos (Plan de Emergencias y Contingencias)
const ORDEN = ['personalizado', 'llave'];

const PLANES = {
  personalizado: {
    id: 'personalizado',
    nombre: 'Kit Visita de Bomberos',
    emoji: '🧯',
    precio: Number(process.env.PRECIO_BOMBEROS) || 49900,
    descuento: Number(process.env.PRECIO_DESCUENTO_BOMBEROS) || 34900,
  },
  llave: {
    id: 'llave',
    nombre: 'Kit Bomberos Llave en Mano',
    emoji: '🔑',
    precio: Number(process.env.PRECIO_BOMBEROS_LLAVE) || 79900,
    descuento: Number(process.env.PRECIO_DESCUENTO_BOMBEROS_LLAVE) || 59900,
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
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/\b(llave|en mano|completo|total|plus|79\.?900|80\.?000|59\.?900|60\.?000|79\b|80\b|59\b|60\b)\b/.test(t)) return 'llave';
  if (/\b(kit visita|visita de bomberos|personalizado|basico|sencillo|formatos|49\.?900|50\.?000|34\.?900|35\.?000|49\b|50\b|34\b|35\b)\b/.test(t)) return 'personalizado';
  return null;
}

module.exports = { ORDEN, PLANES, hayPlanes, activo, disponibles, info, precio, deMonto, elegido };
