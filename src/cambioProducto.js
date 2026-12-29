// ============================================================================
// Cambio de producto por texto (20-dic)
// ----------------------------------------------------------------------------
// Regla del negocio: quien llega por un producto recibe ESE producto, sin que el bot le mezcle los demás. Pero el mismo
// cliente puede volver otro día a pedir otro, o haber comprado ya uno y querer el siguiente. Qué hace el bot:
//   · Otro día (6 h o más sin escribir) y pide otro por su nombre → pasa a ese producto y se lo presenta ('directo').
//   · Ya compró el actual y pide otro → también pasa directo: esa venta ya está cerrada.
//   · Misma conversación, sin haber comprado → no se cambia solo: se le pregunta con dos botones ('preguntar').
//   · Menciona otro tema sin pedirlo ("¿trae salsas?", "tengo una pizzería") → no pasa nada: se le sigue vendiendo lo suyo.
// Un anuncio nuevo sigue mandando siempre (eso lo resuelve detectarProducto).
// ============================================================================
const catalogo = require('./guias/catalogo');
const productCatalog = require('./productCatalog');

const OTRO_DIA_MS = 6 * 3600e3;
const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const raiz = (w) => w.replace(/(es|s)$/, '');

// Distancia de edición con tope: tolera errores de dedo ("gorestal" → "forestal")
function parecida(a, b) {
  if (a === b) return true;
  const tope = Math.min(a.length, b.length) >= 9 ? 2 : Math.min(a.length, b.length) >= 6 ? 1 : 0;
  if (!tope || Math.abs(a.length - b.length) > tope) return false;
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length] <= tope;
}

// Productos que no son guías: solo con un nombre inconfundible ("moldes para adoquín" no es el pack de costura)
const PACKS = {
  sanidad: /\b(saneamiento|plan(illas?)? (de )?sanidad|kit (de )?sanidad)\b/,
  bomberos: /\b(visita (de )?(los )?bomberos|kit (de )?(los )?bomberos|plan (de )?(emergencias?|contingencias?)|(lo|el|la|los|informacion) (de|del|sobre) (los )?bomberos)\b/,
  asambleas: /\b(kit (de )?asambleas?|asambleas? (de )?(copropietarios|propiedad|propietarios|ordinaria|conjunto|edificio))\b/,
  moldes: /\b(moldes? (de |para )?(costura|ropa|coser|confeccion|modisteria|prendas?|vestidos?|blusas?|pantalon(es)?)|patrones de (costura|ropa))\b/,
  muebles: /\b((planos?|pack|paquete|kit|guia|manual|disenos?) (de |para )?(los )?muebles|muebles (en|de) melamina|melamina)\b/,
  helados: /\b(recetas? de (helados?|postres?)|postres en vaso|helados artesanales|emprende dulce)\b/,
};
const VENDIBLES = Object.keys(PACKS);
// "paletas y helados artesanales" es la guía, no el pack viejo de helados
const esPack = (k, t) => PACKS[k].test(t) && !(k === 'helados' && /\bpalet(as?|erias?)\b/.test(t));
// Pide de verdad (no solo menciona)
const VERBO = /\b(quiero|quisiera|necesito|busco|deseo|me interesa|me gustaria|informacion|info|tienen|tienes|venden|precio|cuanto|por el|es por|vi el)\b/;
// Estos sí pueden cambiar por una mención con el chat abierto: el cliente cuenta qué negocio tiene ("yo tengo es una droguería")
// y el kit que le sirve es otro. Los demás pasan por decidir().
const POR_MENCION = ['bioseguridad', 'drogueria', 'odontologia', 'turismo'];
// 25-dic: en Sanidad, mientras el bot espera el nombre del negocio, "es una droguería pequeña" o "Droguería San José" es otro tipo de negocio:
// ese plan no le sirve y sí hay un kit para droguerías. "Restaurante al lado de la droguería" no cuenta.
// 26-dic: lo mismo con peluquerías, barberías y estética ("Es peluqueria" salió como nombre del negocio) y con consultorios odontológicos.
const OTRO_NEGOCIO = {
  drogueria: /\b(droguerias?|farmacias?)\b/,
  bioseguridad: /\b(peluqueri\w*|peluquer[oa]s?|barberi\w*|barber ?shop|barberos?|salon(es)? de belleza|sala de belleza|centros? de estetica|centros? estetico|esteticas?|manicur\w*|pedicur\w*|spa|unas (acrilicas|semi\w*)|spa de unas)\b/,
  odontologia: /\b(odontolog\w*|consultorios? dentales?|clinicas? dentales?)\b/,
};
const DE_COMIDA = /\b(restaurantes?|panaderias?|pasteleria|reposteria|cafeterias?|cafe|carniceria|pizzeria|comidas?|asadero|heladeria|gastro\w*|burger|parrilla|cocina|fruteria|arepas?|pollos?|al lado|frente|cerca|diagonal|no (es|tengo|soy)|caninas?|mascotas?|veterinaria)\b/;
function otroNegocio(texto) {
  const t = normal(texto);
  if (!t || DE_COMIDA.test(t)) return null;
  return Object.keys(OTRO_NEGOCIO).find((k) => OTRO_NEGOCIO[k].test(t)) || null;
}
function permiteMencion(producto, texto) {
  if (POR_MENCION.includes(producto)) return true;
  if (producto === 'arriendos' || producto === 'fotomultas') { const t = normal(texto); return VERBO.test(t) && !/\b(pagar|pago|pagando|debo)\b/.test(t); }
  return false;
}

// "quiero información de X", "tienen la guía de X", "me interesa el curso sobre X", "y la de X"
const COSA = '(?:mas )?(?:info(?:rmacion)?|guia|manual|libro|curso|kit|pack|paquete|pdf|material|cartilla|anuncio|publicidad|muestra|detalles)';
const PIDE = new RegExp(`\\b(?:${COSA}(?: (?:pdf|completa?|visual|practica|gratis|digital))?|(?:quiero|quisiera|necesito|busco|deseo|tienen|tienes|tiene|venden|vende|manejan|hay|y|interesa|interesada?|vi|ahora|es|era|por|mejor)(?: \\w+)? (?:la|el|lo|los|las)) (?:de |del |sobre |acerca de |de la |de los |de las |en )+(.+)$`);
// Pregunta por el contenido de lo suyo, o cuenta su caso: no está pidiendo otro producto
const CONTENIDO = /\b(trae|traen|incluye|incluyen|viene|vienen|contiene|explica|ensena|habla|hablan|aparece|sale|tema de|temas|capitulo|ficha|pagina|paginas)\b/;
const MI_CASO = /\b(tengo|tenemos|soy|somos|trabajo|mi negocio|mi empresa|mi local|para (mi|una?|el|la) (negocio|empresa|local|restaurante|finca|conjunto|edificio|\w+eria)|se llama)\b/;
const LOS_DOS = /\b(tambien|ademas|las dos|los dos|ambas|ambos|combo|las 2|los 2|junto con|aparte)\b/;
const NIEGA = /\b(no (me )?(interesa|quiero|necesito|busco|es|era|gracias)|ya no|nada)\b/;
// Animales o servicios de verdad, no la guía ("¿venden cerdos?", "¿dónde compro codornices?")
const DE_VERDAD = /\b(a como|donde (estan|compro|consigo|queda)|ubicad\w*|animales vivos|en pie|la libra|el kilo|por kilo|domicilio)\b/;
// Verbos, saludos y frases hechas: si quedan junto al nombre, el mensaje no es solo el nombre de un producto
const RELLENO = new Set(('hola buenas buenos buen dia dias tarde tardes noche noches por favor porfa gracias la el lo los las de del un una guia curso manual info informacion quiero quisiera '
  + 'mas me interesa sobre ahora y amigo amiga senor senora visual pdf libro que tal').split(' '));

// Palabras que identifican cada guía: las del título y el slug que no comparte con ninguna otra (ni son genéricas)
const GENERICAS = new Set(('guia practica practico para como negocio vender venta rentable casa desde cero cria crianza carne engorde produccion comercial recetas costos costeo manejo colombia '
  + 'colombiana equipos reparacion mantenimiento taller aula calidad control procesos pequena escala poco espacio huevos menu porciones paso conserva conservacion empresas ingenieria '
  + 'instalacion diagnostico basica carta domicilios primeros eventos equipo mezcla construccion fabricacion trabajo puestos cosecha practicas diseno animales granja naturales '
  + 'construir antes revisa tablas calculo toma tomas muestras tecnicos proyectos inventario medio encargo barrio servicios lee factura gana gratis trazado horno masa salsa '
  + 'cocina natural lote mide reporta reduce perdida juntas diario mayor aire agua comida cine legal vuelo presiones planeacion supervisor privada seguridad torno normativa').split(' '));
function claves() {
  const guias = catalogo.lista();
  const veces = new Map(); const mias = new Map();
  for (const g of guias) {
    const s = new Set([...normal(g.titulo).split(' '), ...g.slug.split('-')].filter((w) => w.length >= 4 && !GENERICAS.has(w)).map(raiz));
    mias.set(g.slug, s); for (const w of s) veces.set(w, (veces.get(w) || 0) + 1);
  }
  for (const s of mias.values()) for (const w of [...s]) if (veces.get(w) > 1) s.delete(w);
  return { guias, mias };
}

// Qué productos nombra un trozo de texto. Devuelve claves 'guias:<slug>' o '<pack>'.
function nombrados(trozo) {
  const t = normal(trozo); const palabras = t.split(' ').filter(Boolean); const out = new Set();
  if (!t) return out;
  const { guias, mias } = claves();
  for (const g of guias) {
    if ((g.re && g.re.test(trozo)) || (g.re && g.re.test(t))) { out.add(`guias:${g.slug}`); continue; }
    const suyas = mias.get(g.slug);
    if (palabras.some((w) => w.length >= 4 && !GENERICAS.has(w) && [...suyas].some((s) => parecida(raiz(w), s)))) out.add(`guias:${g.slug}`);
  }
  for (const w of palabras) { const s = catalogo.ALIAS[w]; if (s && !/^(aires?|chin[oa]|cafe|tinto|sonido|almuerzos)$/.test(w) && guias.some((g) => g.slug === s)) out.add(`guias:${s}`); }
  if (/\baires? acondicionados?\b/.test(t) && guias.some((g) => g.slug === 'aire-inverter')) out.add('guias:aire-inverter');
  for (const k of VENDIBLES) if (esPack(k, t)) out.add(k);
  return out;
}

const claveDe = (lead) => (lead.producto === 'guias' ? `guias:${lead.guia || ''}` : lead.producto);
const abrir = (c) => (c.startsWith('guias:') ? { producto: 'guias', guia: c.slice(6) } : { producto: c, guia: null });

// ¿El mensaje habla de algo que está dentro de lo que el cliente ya está viendo? ("raciones" en Gallinas)
function esDeLoSuyo(lead, trozo) {
  if (lead.producto !== 'guias') return false;
  const g = catalogo.get(lead.guia);
  if (!g) return false;
  const mio = normal([g.titulo, g.slug, g.resumen, ...(g.unidades || [])].join(' ')).split(' ').filter((w) => w.length >= 4 && !GENERICAS.has(w)).map(raiz);
  return normal(trozo).split(' ').some((w) => w.length >= 4 && !GENERICAS.has(w) && mio.includes(raiz(w)));
}

/**
 * ¿El cliente está pidiendo otro producto?
 * @param {object} p { lead, texto, huecoMs: tiempo desde su mensaje anterior, comprador: ya compró el actual, esperaDatos: el bot le pidió el nombre del negocio }
 * @returns {null | { accion: 'directo'|'preguntar', producto, guia }}
 */
function decidir({ lead, texto, huecoMs = 0, comprador = false, esperaDatos = false }) {
  if (!lead || !lead.producto || (lead.producto === 'guias' && !lead.guia)) return null;
  const t = normal(texto);
  if (!t || t.length > 160) return null;
  const otroDia = huecoMs >= OTRO_DIA_MS;
  if (NIEGA.test(t) || DE_VERDAD.test(t) || CONTENIDO.test(t)) return null;
  // Con el chat abierto, "también" o "las dos" es un combo: lo arma una persona (lo maneja la IA)
  if (LOS_DOS.test(t) && !comprador) return null;
  // Un pack o kit por su nombre completo ("quiero el plan de emergencias para la visita de Bomberos") no necesita más señales
  const packs = VERBO.test(t) ? VENDIBLES.filter((k) => esPack(k, t)) : [];
  // "¡Hola! Quiero el Mega Pack de Planos de Muebles": es el saludo que trae escrito el anuncio, o sea que acaba de tocar otro
  const saludoDeAnuncio = /^hola (quiero|me interesa|necesito) (el|la|los|las|mi) /.test(t);
  if (packs.length === 1 && packs[0] !== lead.producto) return { accion: otroDia || comprador || saludoDeAnuncio ? 'directo' : 'preguntar', producto: packs[0], guia: null };
  if (packs.length) return null;
  const m = t.match(PIDE);
  let trozo = m ? m[1].split(' ').slice(0, 9).join(' ') : null;
  // Solo el nombre ("WOK", "arepas por favor"): los reels de la página piden escribir esa palabra
  const solo = t.split(' ').filter((w) => !RELLENO.has(w));
  const soloNombre = !trozo && solo.length >= 1 && solo.length <= 3 && t.split(' ').length <= 6;
  if (soloNombre) trozo = solo.join(' ');
  if (!trozo) return null;
  if (MI_CASO.test(t)) return null;
  const hits = [...nombrados(trozo)];
  if (hits.length !== 1 || hits[0] === claveDe(lead)) return null;
  if (esDeLoSuyo(lead, trozo)) return null;
  // Un nombre suelto a mitad de conversación puede ser cualquier cosa (el nombre del negocio, una respuesta): no se toca
  if (soloNombre && (esperaDatos || (!otroDia && !comprador))) return null;
  // En los kits el cliente escribe el nombre y el tipo de su negocio: un nombre suelto nunca lo cambia sin preguntar
  const enKit = !['guias', 'moldes', 'muebles', 'helados'].includes(lead.producto);
  const accion = (otroDia || comprador) && !(soloNombre && enKit) ? 'directo' : 'preguntar';
  return { accion, ...abrir(hits[0]) };
}

// Nombre corto para escribirle al cliente
const NOMBRES = { sanidad: 'Plan de Saneamiento Básico', bomberos: 'Kit Visita de Bomberos', drogueria: 'Manual de Procesos para Droguerías (Res. 1403)', bioseguridad: 'Kit de Bioseguridad para Peluquerías, Barberías y Spa',
  odontologia: 'Manual de Bioseguridad para Consultorios Odontológicos', turismo: 'Kit RNT para Alojamientos', asambleas: 'Kit Asamblea de Propiedad Horizontal', moldes: 'Pack de Moldes de Costura',
  muebles: 'Planos de Muebles en Melamina', helados: 'Recetario de Helados y Postres' };
function nombre(producto, guia) {
  if (producto === 'guias') { const g = catalogo.get(guia); return g ? `guía ${String(g.titulo).split(':')[0].trim()}` : 'guía'; }
  return NOMBRES[producto] || (productCatalog.PRODUCTOS[producto] || {}).nombre || producto;
}

// La IA marca [OTRO:<id>] cuando el cliente pide otro producto; aquí se valida el id
function leerMarca(texto) {
  const m = String(texto || '').match(/\[OTRO:\s*([a-z0-9-]+)\s*\]/i);
  if (!m) return null;
  const id = m[1].toLowerCase();
  if (catalogo.get(id)) return { producto: 'guias', guia: id };
  return VENDIBLES.includes(id) || POR_MENCION.includes(id) ? { producto: id, guia: null } : null;
}

module.exports = { parecida, OTRO_DIA_MS, VENDIBLES, permiteMencion, otroNegocio, decidir, nombrados, nombre, leerMarca, claveDe };
