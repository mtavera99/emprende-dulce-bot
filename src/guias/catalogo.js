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
const ARCHIVOS = ['info.json', 'guia.pdf', 'muestra.pdf', 'portada.jpg', 'pagina1.jpg', 'pagina2.jpg', 'pagina3.jpg'];

let cache = null;
let cacheAt = 0;
function lista() {
  if (cache && Date.now() - cacheAt < 60 * 1000) return cache;
  const out = [];
  try {
    for (const slug of fs.readdirSync(DIR)) {
      const f = path.join(DIR, slug, 'info.json');
      if (!fs.existsSync(f)) continue;
      try {
        const g = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (g.activa === false) continue;
        out.push({ ...g, slug, re: g.keywords ? new RegExp(g.keywords, 'i') : null });
      } catch (e) { console.error(`[GUIAS] info.json inválido en ${slug}:`, e.message); }
    }
  } catch (_) { /* sin carpeta todavía */ }
  cache = out; cacheAt = Date.now();
  return out;
}
function limpiarCache() { cache = null; }

function get(slug) { return lista().find((g) => g.slug === slug) || null; }

// Guía de un anuncio de Meta (ID del anuncio, conjunto o campaña)
function porAnuncio(id) {
  const s = String(id || '').trim();
  return s ? lista().find((g) => (g.metaIds || []).map(String).includes(s)) || null : null;
}

// Guía que nombra un texto (mensaje del cliente o titular del anuncio)
function porTexto(texto) {
  const t = String(texto || '');
  return t ? lista().find((g) => g.re && g.re.test(t)) || null : null;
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

module.exports = { DIR, ARCHIVOS, lista, get, porAnuncio, porTexto, ruta, existe, guardarArchivo, precio, precioDescuento, limpiarCache };
