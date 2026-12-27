// Lista completa de guías por tema, para quien pide "todos los cursos" o no recuerda el anuncio (27-dic).
// Antes el bot insistía en preguntar por el anuncio y dejaba el chat en pausa esperando a una persona.
// El nombre corto es también lo que el cliente escribe para elegir: scripts/test_fallas_27dic.js revisa que cada uno lleve a su guía.
const cat = require('./catalogo');

const TEMAS = [
  ['🍳 Comida para vender', { 'arepas-negocio': 'Arepas', 'comida-wok': 'Wok', 'empanadas-negocio': 'Empanadas', 'hamburguesas-negocio': 'Hamburguesas', 'pizzeria-negocio': 'Pizzería', 'alitas-negocio': 'Alitas', 'sushi-negocio': 'Sushi',
    'comida-callejera': 'Comida callejera', corrientazo: 'Corrientazo', 'tamales-lechona': 'Tamales', 'jugos-naturales': 'Jugos', 'pulpas-fruta': 'Pulpas', 'helados-paletas': 'Paletas', 'salsas-envasadas': 'Salsas', 'cafeteria-barrio': 'Cafetería', 'tostion-cafe': 'Tostión' }],
  ['🌱 Campo y animales', { apicultura: 'Apicultura', 'gallinas-ponedoras': 'Gallinas', 'pollos-engorde': 'Pollos', 'cerdos-engorde': 'Cerdos', piscicultura: 'Piscicultura', 'ganado-engorde': 'Toretes', 'conejos-carne': 'Conejos', codornices: 'Codornices', cuyes: 'Cuyes',
    'raciones-animales': 'Raciones', lombricultura: 'Lombricultura', 'hidroponia-casa': 'Hidroponía', 'vivero-plantas': 'Vivero', 'ingenieria-forestal': 'Forestal' }],
  ['🔧 Reparación y taller', { 'soldadoras-inverter': 'Soldadoras', 'electronica-practica': 'Electrónica', 'baterias-litio': 'Baterías', electricos: 'Scooters', 'aire-inverter': 'Aire acondicionado', 'reparacion-sonido': 'Amplificadores', 'reparacion-acordeones': 'Acordeones', 'mecanica-motos': 'Motocarros',
    'motores-fuera-borda': 'Motores fuera de borda', 'maquinaria-pesada': 'Maquinaria pesada', 'frenos-de-aire': 'Frenos de aire', 'mastercam-cnc': 'Mastercam', caldereria: 'Calderería' }],
  ['🏗️ Construcción y energía', { 'bambu-guadua': 'Guadua', 'electricidad-residencial': 'Instalaciones eléctricas', 'paneles-solares': 'Paneles solares', 'estructuras-metalicas': 'Estructuras metálicas', 'bloques-concreto': 'Bloques', 'presupuestos-obra': 'Presupuestos de obra', 'diseno-estructural': 'Diseño estructural',
    'diseno-vial': 'Vías', 'campanas-extractoras': 'Campanas extractoras', 'alumbrado-led': 'Alumbrado', 'acueducto-alcantarillado': 'Acueducto', 'potabilizacion-agua': 'Potabilización' }],
  ['🎬 Música, video y eventos', { 'dj-desde-cero': 'DJ', 'home-studio': 'Home studio', 'video-drones': 'Drones', 'colorimetria-video': 'Colorimetría', 'maestro-ceremonias': 'Maestro de ceremonias' }],
  ['📚 Leyes, oficina y profesiones', { 'contabilidad-pyme': 'Contabilidad pyme', 'contabilidad-transporte': 'Contabilidad de transporte', 'ingenieria-economica': 'Ingeniería económica', 'informatica-basica': 'Informática', 'metodologia-docente': 'Docente',
    'avaluo-predios': 'Avalúo', 'pot-predial': 'Predial', 'servicios-publicos': 'Servicios públicos', 'derecho-administrativo': 'Derecho administrativo', 'teoria-del-caso': 'Teoría del caso', 'capacidad-laboral': 'Capacidad laboral', 'investigador-privado': 'Investigador privado',
    'seguridad-privada': 'Seguridad privada', 'huella-carbono': 'Huella de carbono', 'ergonomia-reba-rula': 'Ergonomía', 'procesos-industriales': 'Procesos industriales', 'control-pozos': 'Control de pozos', 'laboratorio-clinico': 'Laboratorio', 'ventilacion-mecanica': 'Ventilación mecánica' }]
];

// "Puedes mandar todos los cursos que tengas", "¿qué guías tienen?", "del anuncio no recuerdo"
function pideCatalogo(texto) {
  const n = require('../ventas').normalizar(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 25) return false;
  const COSA = '(cursos?|guias?|libros?|manual(es)?|temas?|productos?|opciones|materiales?|infoproductos?|pdfs?)';
  return new RegExp(`\\b(todos|todas|toda la lista|lista|listado) (de )?(los |las |sus )?${COSA}\\b`).test(n) || /\b(catalogo|portafolio)\b/.test(n) ||
    new RegExp(`\\b(que|cuales|cuantos|cuantas) (otr[oa]s? )?(son )?(los |las )?${COSA} (que )?(mas )?(tienen?|tienes|hay|venden?|vendes|manejan?|manejas|ofrecen?|ofreces)\\b`).test(n) ||
    /\bno (lo |me )?(recuerdo|acuerdo)\b/.test(n) || /^(todos|todas|todo lo que tenga[ns]?|cual(es)? tienen?|que tienen?|que venden?)$/.test(n);
}

function textoCatalogo(pais = null) {
  const activas = cat.lista(pais);
  const corto = (g) => String(g.titulo || g.slug).split(':')[0].trim();
  if (pais) return `¡Claro! 🙌 Estas son las guías que tenemos, en PDF:\n\n${activas.map((g) => `${g.icono || '📘'} ${corto(g)}`).join('\n')}\n\n¿Cuál te interesa? Escríbeme el nombre y te mando la información con una muestra gratis 🎁`;
  const vistas = new Set(['propiedad-horizontal']); // ese nombre lleva al kit de asambleas (va en la lista de kits)
  const lineas = TEMAS.map(([titulo, guias]) => {
    const hay = Object.keys(guias).filter((s) => activas.some((g) => g.slug === s));
    hay.forEach((s) => vistas.add(s));
    return hay.length ? `*${titulo}*\n${hay.map((s) => guias[s]).join(' · ')}` : '';
  }).filter(Boolean);
  const otras = activas.filter((g) => !vistas.has(g.slug)).map(corto);
  if (otras.length) lineas.push(`*📘 Otras*\n${otras.join(' · ')}`);
  return `¡Claro! 🙌 Estas son todas nuestras guías, en PDF:\n\n${lineas.join('\n\n')}\n\n*🧼 Kits para tu negocio*\nPlan de saneamiento · Visita de Bomberos · Propiedad horizontal\n\n¿Cuál te interesa? Escríbeme el nombre y te mando la información con una muestra gratis 🎁`;
}

module.exports = { TEMAS, pideCatalogo, textoCatalogo };
