// Segunda guía con descuento para quien acaba de comprar una (16-dic, aprobado por el dueño).
// Cada nicho lista las guías en orden de preferencia (primero las que más venden). Una guía nueva
// que no esté en ningún nicho simplemente no recibe ni da oferta.
const cat = require('./catalogo');

const NICHOS = {
  comida: ['comida-wok', 'arepas-negocio', 'hamburguesas-negocio', 'comida-callejera', 'pizzeria-negocio', 'tamales-lechona',
    'corrientazo', 'salsas-envasadas', 'jugos-naturales', 'cafeteria-barrio'],
  granja: ['gallinas-ponedoras', 'piscicultura', 'apicultura', 'codornices', 'pollos-engorde', 'conejos-carne', 'cuyes',
    'cerdos-engorde', 'raciones-animales', 'ganado-engorde', 'lombricultura', 'hidroponia-casa'],
  tecnico: ['aire-inverter', 'electricos', 'reparacion-sonido', 'mecanica-motos', 'frenos-de-aire'],
  obra: ['bloques-concreto', 'presupuestos-obra'],
};

const PRECIO_SEGUNDA = () => Number(process.env.PRECIO_GUIA_SEGUNDA) || 19900;

function nichoDe(slug) {
  return Object.keys(NICHOS).find((n) => NICHOS[n].includes(slug)) || null;
}

// Primera guía del mismo nicho que esté activa, tenga portada y que el cliente no tenga (yaTiene(slug) → bool)
function segundaGuia(slug, yaTiene = () => false) {
  const n = nichoDe(slug);
  if (!n) return null;
  for (const s of NICHOS[n]) {
    if (s === slug || yaTiene(s)) continue;
    const g = cat.get(s);
    if (g && cat.existe(s, 'portada.jpg')) return g;
  }
  return null;
}

module.exports = { NICHOS, nichoDe, segundaGuia, PRECIO_SEGUNDA };
