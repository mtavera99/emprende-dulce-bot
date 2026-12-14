// Control de calidad automático del contenido de una guía (fábrica de guías).
//   node scripts/guias/calidad.js <slug>      → revisa guias-privadas/<slug>.json y lista errores y avisos
// Errores = la guía no puede seguir (faltan cosas, texto vacío, fichas repetidas, textos que no caben en la página).
// Avisos  = cosas a mirar que no frenan la tanda.
const fs = require('fs');
const path = require('path');

const UNIDADES = 7, FICHAS = 7;
// Largos máximos: salen de las guías que ya están a la venta (p90 + margen) para que todo quepa en una página
const MAX = { titulo: 70, objetivo: 175, paso: 190, pasosTotal: 950, error: 230, dato: 230, consejo: 230, diagT: 24, diagD: 70, celda: 48 };
const MIN = { objetivo: 40, paso: 25, error: 50, dato: 40, consejo: 40, escena: 40 };
const RELLENO = /lorem ipsum|\bxxx\b|\btodo\b:|\[[^\]]*\]|\{[^}]*\}|insertar aqu[ií]|texto aqu[ií]|placeholder|n\/a\b|\.\.\.\s*$/i;

const STOP = new Set('para como con los las del una uno unos unas que por sus son este esta estos estas desde entre sobre cada todo toda todos todas cual cuando donde hacer tener debe deben puede pueden segun más mas muy sin hasta antes despues tipo tipos'.split(' '));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
const palabras = (s) => new Set(norm(s).split(' ').filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.replace(/(es|s)$/, '')));
function parecido(a, b) {
  const A = palabras(a), B = palabras(b);
  if (!A.size || !B.size) return 0;
  let c = 0; for (const w of A) if (B.has(w)) c++;
  return c / (A.size + B.size - c);
}
const vacio = (s) => !String(s == null ? '' : s).trim();
const largo = (s) => String(s || '').length;

// Revisa una ficha; devuelve [{ grave: true|false, msg }]
function revisarFicha(f) {
  const p = [];
  const err = (msg) => p.push({ grave: true, msg });
  const av = (msg) => p.push({ grave: false, msg });
  if (!f || typeof f !== 'object') { err('ficha vacía'); return p; }
  for (const k of ['titulo', 'icono', 'objetivo', 'error', 'dato', 'consejo', 'escena']) if (vacio(f[k])) err(`sin "${k}"`);
  if (largo(f.titulo) > MAX.titulo) err(`título largo (${largo(f.titulo)})`);
  for (const k of ['objetivo', 'error', 'dato', 'consejo']) {
    if (!vacio(f[k]) && largo(f[k]) < (MIN[k] || 0)) err(`"${k}" muy corto (${largo(f[k])})`);
    if (largo(f[k]) > MAX[k] * 1.15) err(`"${k}" no cabe (${largo(f[k])} > ${MAX[k]})`);
    else if (largo(f[k]) > MAX[k]) av(`"${k}" algo largo (${largo(f[k])})`);
  }
  if (!vacio(f.escena) && largo(f.escena) < MIN.escena) err('escena de la ilustración muy corta');
  const pasos = Array.isArray(f.pasos) ? f.pasos : [];
  if (pasos.length < 5 || pasos.length > 7) err(`${pasos.length} pasos (deben ser 5-7)`);
  pasos.forEach((x, i) => {
    if (vacio(x)) err(`paso ${i + 1} vacío`);
    else if (largo(x) < MIN.paso) err(`paso ${i + 1} muy corto`);
    else if (largo(x) > MAX.paso * 1.15) err(`paso ${i + 1} no cabe (${largo(x)})`);
  });
  const total = pasos.reduce((n, x) => n + largo(x), 0) + (f.tabla ? 250 : 0);
  if (total > MAX.pasosTotal * 1.1) err(`pasos (+tabla) ocupan demasiado (${total})`);
  const d = f.diagrama;
  if (!d || !Array.isArray(d.pasos) || d.pasos.length < 3 || d.pasos.length > 4) err('diagrama con 3-4 cajas requerido');
  else d.pasos.forEach((c, i) => {
    if (!c || vacio(c.t) || vacio(c.d)) err(`caja ${i + 1} del diagrama vacía`);
    else {
      if (largo(c.t) > MAX.diagT * 1.2) err(`caja ${i + 1}: título largo (${largo(c.t)})`);
      if (largo(c.d) > MAX.diagD * 1.2) err(`caja ${i + 1}: texto largo (${largo(c.d)})`);
    }
  });
  if (f.tabla) {
    const t = f.tabla;
    if (!Array.isArray(t.cols) || t.cols.length < 2 || t.cols.length > 3) err('tabla: 2-3 columnas');
    else if (!Array.isArray(t.filas) || t.filas.length < 2 || t.filas.length > 4) err('tabla: 2-4 filas');
    else t.filas.forEach((r, i) => {
      if (!Array.isArray(r) || r.length !== t.cols.length) err(`tabla: fila ${i + 1} no cuadra con las columnas`);
      else if (r.some((c) => vacio(c))) err(`tabla: celda vacía en fila ${i + 1}`);
      else if (r.some((c) => largo(c) > MAX.celda)) av(`tabla: celda larga en fila ${i + 1}`);
    });
  }
  const todo = [f.titulo, f.objetivo, f.error, f.dato, f.consejo, ...pasos].join(' \n ');
  if (RELLENO.test(todo)) err('texto de relleno o marcador sin completar');
  return p;
}

function revisarUnidad(u) {
  const p = [];
  for (const k of ['titulo', 'intro', 'icono', 'etiqueta', 'escena']) if (vacio(u && u[k])) p.push({ grave: true, msg: `unidad sin "${k}"` });
  const fs_ = (u && u.fichas) || [];
  if (fs_.length !== FICHAS) p.push({ grave: true, msg: `${fs_.length} fichas (deben ser ${FICHAS})` });
  fs_.forEach((f, i) => revisarFicha(f).forEach((x) => p.push({ ...x, msg: `ficha ${i + 1}: ${x.msg}` })));
  return p;
}

// Revisa la guía completa, incluida la repetición de fichas entre unidades
function revisarGuia(g) {
  const errores = [], avisos = [];
  const add = (lugar, x) => (x.grave ? errores : avisos).push(`${lugar}: ${x.msg}`);
  for (const k of ['slug', 'titulo', 'subtitulo', 'publico', 'corto', 'icono', 'keywords', 'aviso', 'cierre']) if (vacio(g[k])) errores.push(`guía sin "${k}"`);
  if (!Array.isArray(g.unidades) || g.unidades.length !== UNIDADES) errores.push(`${(g.unidades || []).length} unidades (deben ser ${UNIDADES})`);
  (g.unidades || []).forEach((u, i) => revisarUnidad(u).forEach((x) => add(`U${i + 1}`, x)));
  const fichas = (g.unidades || []).flatMap((u, i) => (u.fichas || []).map((f, k) => ({ f, lugar: `U${i + 1}F${k + 1}` })));
  for (let a = 0; a < fichas.length; a++) {
    for (let b = a + 1; b < fichas.length; b++) {
      const A = fichas[a], B = fichas[b];
      if (norm(A.f.titulo) === norm(B.f.titulo)) errores.push(`${B.lugar}: título igual a ${A.lugar}`);
      else if (parecido(A.f.titulo, B.f.titulo) >= 0.75) errores.push(`${B.lugar}: ficha repetida (título casi igual a ${A.lugar})`);
      else if (parecido(A.f.titulo, B.f.titulo) >= 0.5) avisos.push(`${B.lugar}: título parecido a ${A.lugar}`);
      const cA = [A.f.objetivo, ...(A.f.pasos || [])].join(' '), cB = [B.f.objetivo, ...(B.f.pasos || [])].join(' ');
      if (parecido(cA, cB) >= 0.55) errores.push(`${B.lugar}: contenido casi igual a ${A.lugar}`);
    }
  }
  // Pasos copiados tal cual entre fichas
  const vistos = new Map();
  for (const { f, lugar } of fichas) for (const x of f.pasos || []) {
    const k = norm(x);
    if (k.length > 30 && vistos.has(k) && vistos.get(k) !== lugar) errores.push(`${lugar}: paso repetido de ${vistos.get(k)}`);
    vistos.set(k, lugar);
  }
  if (g.keywords) {
    try {
      const re = new RegExp(g.keywords, 'i');
      const genericos = ['hola', 'quiero información', 'cuánto vale', 'precio', 'me interesa la guía', 'pdf', 'plan de saneamiento', 'kit de asamblea', 'moldes de ropa', 'buenas tardes', 'muestra gratis'];
      const choca = genericos.filter((t) => re.test(t));
      if (choca.length) errores.push(`keywords demasiado genéricas: atrapan "${choca.join('", "')}"`);
      if (!re.test(g.titulo) && !re.test(g.corto)) avisos.push('keywords no reconocen el título de la guía');
    } catch (e) { errores.push(`keywords no es una expresión válida: ${e.message}`); }
  }
  return { errores, avisos, fichas: fichas.length };
}

module.exports = { revisarFicha, revisarUnidad, revisarGuia, parecido, norm, UNIDADES, FICHAS, MAX };

if (require.main === module) {
  const slug = process.argv[2];
  if (!slug) { console.error('Uso: node scripts/guias/calidad.js <slug>'); process.exit(1); }
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '../../guias-privadas', `${slug}.json`), 'utf8'));
  const r = revisarGuia(g);
  console.log(`${slug}: ${r.fichas} fichas · ${r.errores.length} errores · ${r.avisos.length} avisos`);
  r.errores.forEach((e) => console.log('  ✗', e));
  r.avisos.forEach((e) => console.log('  ·', e));
  process.exit(r.errores.length ? 2 : 0);
}
