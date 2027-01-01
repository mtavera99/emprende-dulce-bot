// ============================================================================
// Catálogo de guías PDF (modelo "una guía por anuncio")
// ----------------------------------------------------------------------------
// Las guías NO van en Git (el repo es público). Viven en el disco de Render:
//   <DATA_DIR>/guias/<slug>/info.json    datos de venta (título, precio, IDs de anuncios, palabras clave…)
//   <DATA_DIR>/guias/<slug>/guia.pdf     la guía completa (solo con acceso pagado)
//   <DATA_DIR>/guias/<slug>/muestra.pdf  muestra gratis (portada + primeras fichas)
//   <DATA_DIR>/guias/<slug>/portada.jpg  imagen para el primer mensaje
// Se suben con POST /api/guias/:slug/:archivo (token del panel).
// ============================================================================
const fs = require('fs');
const path = require('path');
const store = require('../store');

const DIR = path.join(store.dataDir(), 'guias');
const ARCHIVOS = ['info.json', 'guia.pdf', 'muestra.pdf', 'portada.jpg', 'pagina1.jpg', 'pagina2.jpg', 'pagina3.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg', 'indice.jpg', 'indice.json', 'unidad.pdf', ...[1, 2, 4, 5, 6, 7].map((n) => `unidad${n}.pdf`)];

// Ediciones de otro país (26-dic): info.json con "pais":"MX" y "base":"<slug de la guía colombiana>". Solo se llega a ellas por su
// anuncio o desde un número de ese país: lista() no las trae, así un cliente de Colombia nunca las ve (ni en textos, ni en la lista
// "Ver opciones", ni en lo que la IA ofrece). listaTodas() sí las trae.
let cache = null;
let cacheAt = 0;
function lista(pais = null) { return listaTodas().filter((g) => (g.pais || null) === pais); }
function listaTodas() {
  if (cache && Date.now() - cacheAt < 60 * 1000) return cache;
  const out = [];
  try {
    for (const slug of fs.readdirSync(DIR)) {
      const f = path.join(DIR, slug, 'info.json');
      if (!fs.existsSync(f)) continue;
      try {
        const g = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (g.activa === false) continue;
        // 17-dic: la palabra clave tiene que empezar una palabra ("raciones" ya no coincide con "preparaciones")
        out.push({ ...g, slug, re: g.keywords ? new RegExp(`(?<![a-záéíóúüñ])(?:${g.keywords})`, 'iu') : null });
      } catch (e) { console.error(`[GUIAS] info.json inválido en ${slug}:`, e.message); }
    }
  } catch (_) { /* sin carpeta todavía */ }
  cache = out; cacheAt = Date.now();
  return out;
}
function limpiarCache() { cache = null; }

// Temas de cada unidad (indice.json, lo genera scripts/guias/indice.py): [{ unidad, temas: [] }] o []
function temas(slug) {
  try {
    const t = JSON.parse(fs.readFileSync(path.join(DIR, String(slug).replace(/[^\w-]/g, ''), 'indice.json'), 'utf8'));
    return Array.isArray(t) ? t.filter((u) => u && Array.isArray(u.temas)) : [];
  } catch (_) { return []; }
}

function get(slug) { return listaTodas().find((g) => g.slug === slug) || null; }

// La misma guía en la edición del país del cliente: un número de México que llega por Apicultura recibe apicultura-mx, y un número
// de Colombia que llega por el anuncio de México recibe la colombiana. Si no hay edición de su país, se queda la que era.
function edicion(slug, pais = null) {
  const g = get(slug);
  if (!g || (g.pais || null) === (pais || null)) return g;
  const base = g.base || g.slug;
  const propia = pais && lista(pais).find((x) => x.base === base);
  if (propia) return propia;
  if (g.pais && !pais) return get(base) || g;
  return g;
}

// Guía de un anuncio de Meta (ID del anuncio, conjunto o campaña)
function porAnuncio(id) {
  const s = String(id || '').trim();
  return s ? listaTodas().find((g) => (g.metaIds || []).map(String).includes(s)) || null : null;
}

// Guía que nombra un texto (mensaje del cliente o titular del anuncio)
function porTexto(texto) {
  const t = String(texto || '');
  return t ? lista().find((g) => g.re && g.re.test(t)) || null : null;
}

// 16-dic: respuesta corta a "¿qué anuncio viste?" ("Arepas", "Wok", "cerdos", "pizza"). Las keywords de cada guía son muy
// específicas ("arepas de peto"), así que aquí se compara con las palabras del título y el slug. Solo se usa cuando el bot
// preguntó por el anuncio; si dos guías empatan, no se adivina.
const NO_CUENTA = new Set(('guia guias practica practico para como negocio negocios vender venta ventas rentable casa desde cero cria crianza carne '
  + 'engorde produccion comercial comerciales recetas receta costos costo costeo manejo colombia colombiana colombiano equipos equipo reparacion taller '
  + 'aula calidad control procesos pequena escala poco espacio huevos menu porciones informacion quiero anuncio sobre tema comida curso libro pdf '
  + 'muestra gratis palabra envien enviame mandame plan planes kit quisiera saber mas info hola buenas buenos dias tardes noches gracias favor porfa este esta eso esa vi el la los las del de y en con por un una').split(' '));
const ALIAS = { wok: 'comida-wok', pizza: 'pizzeria-negocio', pizzas: 'pizzeria-negocio', marrano: 'cerdos-engorde', marranos: 'cerdos-engorde', porcicultura: 'cerdos-engorde',
  cerdo: 'cerdos-engorde', chino: 'comida-wok', china: 'comida-wok', oriental: 'comida-wok', aire: 'aire-inverter', aires: 'aire-inverter',
  abejas: 'apicultura', miel: 'apicultura', tilapia: 'piscicultura', cachama: 'piscicultura', peces: 'piscicultura', gallinas: 'gallinas-ponedoras',
  pollos: 'pollos-engorde', toretes: 'ganado-engorde', ganado: 'ganado-engorde', novillos: 'ganado-engorde', humus: 'lombricultura', lombrices: 'lombricultura',
  ajies: 'salsas-envasadas', aji: 'salsas-envasadas', salsas: 'salsas-envasadas', jugos: 'jugos-naturales', tinto: 'cafeteria-barrio', cafe: 'cafeteria-barrio',
  frenos: 'frenos-de-aire', empanadas: 'empanadas-negocio', salchipapas: 'comida-callejera', hamburguesa: 'hamburguesas-negocio', almuerzos: 'corrientazo', tamal: 'tamales-lechona',
  amplificadores: 'reparacion-sonido', sonido: 'reparacion-sonido', scooter: 'electricos', scooters: 'electricos', apu: 'presupuestos-obra', dj: 'dj-desde-cero', djs: 'dj-desde-cero',
  paileria: 'caldereria', pailero: 'caldereria', paileros: 'caldereria', caldereria: 'caldereria' };
const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean);
const raiz = (w) => w.replace(/(es|s)$/, '');
function porNombre(texto, pais = null) {
  const palabras = normal(texto).filter((w) => w.length >= 3 && !NO_CUENTA.has(w));
  if (palabras.length > 8) return null;
  const guias = lista(pais);
  for (const w of normal(texto)) if (ALIAS[w]) { const g = guias.find((x) => (x.base || x.slug) === ALIAS[w]); if (g) return g; }
  if (!palabras.length) return null;
  let mejor = null, max = 0, empate = false;
  for (const g of guias) {
    const suyas = new Set([...normal(g.titulo), ...g.slug.split('-')].filter((w) => w.length >= 4 && !NO_CUENTA.has(w)).map(raiz));
    let n = 0;
    for (const w of palabras.map(raiz)) if (w.length >= 3 && [...suyas].some((s) => s === w || (w.length >= 5 && s.length >= 5 && (s.startsWith(w) || w.startsWith(s))))) n++;
    if (n > max) { max = n; mejor = g; empate = false; } else if (n && n === max) empate = true;
  }
  if (max) return !empate ? mejor : null;
  // 29-dic: con un error de dedo ("quiero vender empanafa"). Solo contra los nombres cortos de arriba y con una letra de diferencia:
  // comparar con los títulos confundía "congelador" con "congeladas"
  const { parecida } = require('../cambioProducto');
  const cerca = new Set();
  for (const w of palabras) if (w.length >= 7) for (const [k, slug] of Object.entries(ALIAS)) {
    for (const x of new Set([k, raiz(k)])) if (x.length >= 7 && x[0] === w[0] && Math.abs(x.length - w.length) <= 1 && parecida(w.slice(0, 8), x.slice(0, 8))) cerca.add(slug);
  }
  return cerca.size === 1 ? guias.find((x) => cerca.has(x.base || x.slug)) || null : null;
}
// 29-dic: "Empanadas" llevaba a Comida Callejera (la nombra entre sus palabras clave). Va a la guía de Empanadas, salvo que hable de la calle o de otras frituras
function soloEmpanadas(texto) {
  const t = normal(texto).join(' ');
  return /\bempanadas?\b/.test(t) && !/\b(callejer\w*|calle|salchipapas?|perros?|chuzos?|hamburguesas?|arepas?|comidas? rapidas?|visita|sanidad|saneamiento|secretaria)\b/.test(t) ? lista().find((g) => g.slug === 'empanadas-negocio') || null : null;
}

function ruta(slug, archivo) {
  if (!ARCHIVOS.includes(archivo) || !/^[a-z0-9-]+$/.test(slug)) return null;
  return path.join(DIR, slug, archivo);
}
function existe(slug, archivo) { const f = ruta(slug, archivo); return !!f && fs.existsSync(f); }

function guardarArchivo(slug, archivo, buffer) {
  const f = ruta(slug, archivo);
  if (!f) throw new Error('nombre de guía o archivo no permitido');
  if (archivo === 'info.json') JSON.parse(buffer.toString('utf8')); // debe ser JSON válido
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', buffer);
  fs.renameSync(f + '.tmp', f);
  limpiarCache();
  return { slug, archivo, bytes: buffer.length };
}

// Precio de la guía (cada guía puede tener el suyo; si no, el general de guías)
function precio(g) { return Number(g && g.precio) || Number(process.env.PRECIO_GUIAS) || 31900; }
function precioDescuento(g) { return Number(g && g.precioDescuento) || Number(process.env.PRECIO_DESCUENTO_GUIAS) || 24900; }

// Siempre el mismo tamaño en todos los mensajes: "60 páginas con 49 fichas"
function tamano(g) {
  const p = g && g.paginas ? `${g.paginas} páginas` : '', f = g && g.fichas ? `${g.fichas} fichas` : '';
  return p && f ? `${p} con ${f}` : p || f;
}

module.exports = { temas, ALIAS, DIR, ARCHIVOS, lista, listaTodas, edicion, get, porAnuncio, porTexto, porNombre, soloEmpanadas, ruta, existe, guardarArchivo, precio, precioDescuento, tamano, limpiarCache };
