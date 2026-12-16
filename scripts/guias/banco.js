// Banco de ilustraciones por nicho: las guías nuevas reusan imágenes de las anteriores en vez de generarlas por API.
// Regla del dueño (14-dic): nada de imágenes por la API de Gemini. Lo que falte se hace a mano en gemini.google.com.
//
//   node scripts/guias/banco.js indexar                     → arma guias-privadas/banco/indice.json
//   node scripts/guias/banco.js asignar <slug> --nicho comida  → copia del banco las imágenes de la guía
//   node scripts/guias/banco.js poner <slug> <clave> <archivo> → pone una imagen hecha en Gemini web (ej. portada)
//   node scripts/guias/banco.js faltan <slug>               → lista lo que hay que hacer en Gemini web (con el prompt)
//
// Qué lleva imagen en cada guía (~15): portada, apertura de las 7 unidades y la primera ficha de cada unidad
// (son las páginas que salen en el reel y en el libro animado). El resto de fichas va con el diagrama hecho por código.
// La portada se hace siempre nueva en Gemini web (es lo que se ve en el anuncio y en el chat); lo demás sale del banco.
//
// Fuentes del banco: guias-privadas/img/<slug>/ de las guías ya hechas (con su escenas.json) y lo que se agregue con
// "poner" (queda en guias-privadas/banco/<nicho>/). El índice guarda nicho, texto de la escena y cuántas veces se usó.
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '../../guias-privadas');
const BANCO = path.join(RAIZ, 'banco');
const FIND = path.join(BANCO, 'indice.json');
const imgDir = (slug) => path.join(RAIZ, 'img', slug);
const leer = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const escribir = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };

// Nicho de las guías que ya existían (las nuevas lo traen en guia.fabrica.nicho)
const NICHOS = ['comida', 'agro', 'construccion', 'taller', 'oficina', 'salud'];
const PREVIAS = {
  comida: ['comida-wok', 'arepas-negocio'],
  agro: ['gallinas-ponedoras', 'pollos-engorde', 'cerdos-engorde', 'piscicultura', 'raciones-animales'],
  construccion: ['presupuestos-obra', 'bloques-concreto'],
  taller: ['mecanica-motos', 'electricos', 'frenos-de-aire', 'reparacion-sonido', 'aire-inverter', 'caldereria'],
  oficina: ['propiedad-horizontal', 'metodologia-docente', 'contabilidad-pyme'],
  salud: ['laboratorio-clinico', 'ventilacion-mecanica'],
};
const nichoDe = (slug) => {
  const g = leer(path.join(RAIZ, `${slug}.json`), {});
  return (g.fabrica && g.fabrica.nicho) || Object.keys(PREVIAS).find((n) => PREVIAS[n].includes(slug)) || null;
};
// Claves de una guía de 7 unidades × 7 fichas que llevan imagen
function claves(guia) {
  const k = ['portada'];
  let n = 1;
  guia.unidades.forEach((u, i) => { k.push('u' + (i + 1), String(n)); n += u.fichas.length; });
  return k;
}
const archivoDe = (dir, clave) => ['png', 'jpg', 'jpeg', 'webp'].map((e) => path.join(dir, `ficha_${clave}.${e}`)).find((f) => fs.existsSync(f));
const tipoDe = (clave) => (clave === 'portada' ? 'portada' : /^u\d+$/.test(clave) ? 'unidad' : 'ficha');

// ---------------------------------------------------------------------------- parecido de textos
const VACIAS = new Set('para como con sin una uno unos unas los las del que por sobre entre donde desde hasta cada este esta estos estas otro otra muy mas más sus todo toda todos todas fondo blanco escena lado mientras cerca junto mano manos frente tiene hace muestra mostrando grande pequeño pequeña vista isometrica ilustracion estilo detalle colores visual sencillo moderno moderna limpio limpia'.split(' '));
const sinTilde = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Sujetos concretos (animal, producto, máquina): una imagen que muestra uno solo sirve a guías que hablan de él.
// Así una guía de cerdos no recibe estanques de peces ni gallinas. Las imágenes sin sujeto (oficina, bodega, cuentas) sirven a todas.
const SUJETOS = {
  aves: /gallin|pollit|\bpollos?\b|pollon|avicol|\bgallo/, cerdos: /cerd|porcin|lechon|marran|cochin|estercol|biodigest|lavaza|porquinaz/,
  peces: /\bpez\b|peces|tilapi|cachama|estanq|piscic|alevin|trucha/, bovinos: /\bvacas?\b|bovin|ganad|toret|ternero|novill|ordeñ|ordeno/,
  codornices: /codorn/, conejos: /conej|cunicul/, cabras: /cabra|caprin/, ovejas: /oveja|ovin/, abejas: /abeja|colmen|apicul|miel/,
  wok: /\bwoks?\b|lumpia|chino|tallar|chaufa|oriental|soya|ostras|cai dao|salteand/, arepas: /arepa|maiz|\bmasa\b/, hamburguesas: /hamburgues|food truck/, pizza: /pizz/,
  empanadas: /empanad|frit/, helados: /helad|paleta/, cafe: /\bcafe\b|cafeter|barista/, panaderia: /panader|\bpan\b|hornead|pastel|torta/,
  motos: /\bmotos?\b|motocicl|motocarr/, carros: /\bcarros?\b|automov|vehicul|automotr/, electricos: /scooter|patinet|bicicl/,
  camiones: /camion|\bbus\b|buses|frenos? de aire/, aire: /aire acond|\bsplit\b|inverter|refriger|compresor/, caldera: /calder|soldad/,
  audio: /parlant|amplific|sonido|audio|bafle/, bloques: /bloque|adoquin|prefabric|mortero|concreto/,
  laboratorio: /laborator|microscop|muestra de sangre|tubo de ensayo/, ventilador: /ventilad|intubad|\buci\b/, aula: /\baula\b|docente|estudiant|tablero/,
};
const sujetos = (t) => { const s = sinTilde(t); return Object.keys(SUJETOS).filter((k) => SUJETOS[k].test(s)); };
// Una escena con animales (galpón, jaula, corral…) muestra el animal de su guía aunque el texto no lo nombre
const SUJETO_GUIA = { 'gallinas-ponedoras': 'aves', 'pollos-engorde': 'aves', 'cerdos-engorde': 'cerdos', piscicultura: 'peces', 'raciones-animales': 'varios' };
const CON_ANIMALES = /galpon|jaula|corral|comedero|bebedero|criador|\bnido|huevo|plum|estanq|lote de|animal|crianza|granja/;
// Devuelve si la imagen sirve: sus sujetos nombrados deben estar en la guía (título o escena) y, si muestra animales,
// el animal de su guía de origen debe ser el tema de la guía nueva (título)
const sirve = (x, permitidos, delTitulo) => {
  if (!sujetos(x.texto).every((k) => permitidos.has(k))) return false;
  const origen = SUJETO_GUIA[x.id.split('/')[0]];
  return !(origen && CON_ANIMALES.test(sinTilde(x.texto)) && !delTitulo.has(origen));
};
const raiz = (w) => w.slice(0, 6);
function bolsa(t) {
  return new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-zñ]+/)
    .filter((w) => w.length >= 4 && !VACIAS.has(w)).map(raiz));
}
function parecido(a, b) {
  if (!a.size || !b.size) return 0;
  let c = 0; for (const w of a) if (b.has(w)) c++;
  return c / Math.sqrt(a.size * b.size);
}

// ---------------------------------------------------------------------------- índice
function indexar() {
  const previo = leer(FIND, { imagenes: [] });
  const usos = Object.fromEntries(previo.imagenes.map((x) => [x.id, x.usos || 0]));
  const imagenes = [];
  // 1. Guías hechas (solo las imágenes generadas para ellas, no las copiadas del banco)
  for (const slug of fs.readdirSync(path.join(RAIZ, 'img'))) {
    const nicho = nichoDe(slug);
    if (!nicho) continue;
    const dir = imgDir(slug);
    const esc = leer(path.join(dir, 'escenas.json'), {});
    const copiadas = leer(path.join(dir, 'banco.json'), {});
    for (const [clave, texto] of Object.entries(esc)) {
      if (clave.startsWith('_')) continue;
      if (copiadas[clave] && copiadas[clave].origen !== 'web') continue;
      const f = archivoDe(dir, clave);
      if (!f) continue;
      const id = `${slug}/${clave}`;
      imagenes.push({ id, archivo: path.relative(RAIZ, f), nicho, tipo: tipoDe(clave), texto, usos: usos[id] || 0 });
    }
  }
  // 2. Imágenes sueltas del banco (hechas en Gemini web): banco/<nicho>/<nombre>.jpg + <nombre>.txt con la descripción
  for (const nicho of NICHOS) {
    const dir = path.join(BANCO, nicho);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => /\.(png|jpe?g|webp)$/i.test(x))) {
      const base = f.replace(/\.[^.]+$/, '');
      const id = `banco/${nicho}/${base}`;
      if (imagenes.some((x) => x.archivo === path.join('banco', nicho, f))) continue;
      let texto = ''; try { texto = fs.readFileSync(path.join(dir, base + '.txt'), 'utf8').trim(); } catch {}
      imagenes.push({ id, archivo: path.join('banco', nicho, f), nicho, tipo: /portada/.test(base) ? 'portada' : 'unidad', texto, usos: usos[id] || 0 });
    }
  }
  escribir(FIND, { actualizado: new Date().toISOString(), imagenes });
  return imagenes;
}

// ---------------------------------------------------------------------------- asignar
// Para cada clave elige la imagen del banco que mejor se parece a su escena (mismo nicho, sin repetir en la guía,
// prefiriendo las menos usadas). Si nada se parece lo bastante, la clave queda sin imagen (ficha con diagrama de código;
// apertura sin ilustración). La portada nunca sale del banco: va a faltan.json para hacerla en Gemini web.
const MINIMO = Number(process.env.BANCO_MINIMO || 0.12);
function asignar(slug, { nicho, log = console.log } = {}) {
  const guia = leer(path.join(RAIZ, `${slug}.json`));
  if (!guia) throw new Error(`no existe guias-privadas/${slug}.json`);
  nicho = nicho || nichoDe(slug);
  if (!NICHOS.includes(nicho)) throw new Error(`nicho desconocido "${nicho}" (usa: ${NICHOS.join(', ')})`);
  const dir = imgDir(slug);
  const esc = leer(path.join(dir, 'escenas.json'), {});
  const indice = leer(FIND, null) || { imagenes: indexar() };
  const reg = leer(path.join(dir, 'banco.json'), {});
  const faltan = {};
  const usadas = new Set(Object.values(reg).map((r) => r.id).filter(Boolean));
  const estilo = esc._estilo ? `, ${esc._estilo}` : '';
  for (const clave of claves(guia)) {
    if (archivoDe(dir, clave) && reg[clave]) continue; // ya puesta (del banco o de Gemini web)
    const texto = esc[clave] || '';
    if (clave === 'portada') { faltan[clave] = prompt(texto, estilo); continue; }
    const b = bolsa(texto);
    const permitidos = new Set(sujetos(`${guia.titulo} ${guia.subtitulo || ''} ${texto}`));
    const delTitulo = new Set(sujetos(`${guia.titulo} ${guia.subtitulo || ''}`));
    const tipo = tipoDe(clave);
    const cand = indice.imagenes.filter((x) => x.nicho === nicho && !usadas.has(x.id) && sirve(x, permitidos, delTitulo) && !x.id.startsWith(slug + "/") && !(process.env.BANCO_EXCLUIR||"").split(",").some((s) => s && x.id.startsWith(s + "/")))
      .map((x) => ({ x, s: parecido(b, bolsa(x.texto)) + (x.tipo === tipo ? 0.03 : 0) - 0.01 * (x.usos || 0) }))
      .sort((a, c) => c.s - a.s);
    const mejor = cand[0];
    if (!mejor || mejor.s < MINIMO) { faltan[clave] = prompt(texto, estilo); continue; }
    const origen = path.join(RAIZ, mejor.x.archivo);
    const ext = path.extname(origen);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(origen, path.join(dir, `ficha_${clave}${ext}`));
    usadas.add(mejor.x.id);
    mejor.x.usos = (mejor.x.usos || 0) + 1;
    reg[clave] = { id: mejor.x.id, parecido: +mejor.s.toFixed(3), origen: 'banco' };
  }
  escribir(path.join(dir, 'banco.json'), reg);
  escribir(path.join(dir, 'faltan.json'), faltan);
  escribir(FIND, indice);
  const n = Object.values(reg).filter((r) => r.origen === 'banco').length;
  log(`${slug}: ${n} del banco (${nicho}), ${Object.keys(faltan).length} sin imagen${Object.keys(faltan).length ? ': ' + Object.keys(faltan).join(', ') : ''}`);
  return { reg, faltan };
}

// Prompt para pegar en gemini.google.com (mismo estilo que las ilustraciones por API)
function prompt(escena, estilo) {
  return 'Genera una imagen vertical 4:5. Ilustración isométrica 3D estilo infografía educativa moderna, colores suaves '
    + `(verde azulado, beige, azul marino, rojo ladrillo), fondo blanco puro y limpio, alto detalle, estilo vectorial pulido, iluminación suave${estilo}. `
    + `Escena: ${escena}. Sin texto, sin letras, sin números, sin logos, sin marcas de agua.`;
}

// Pone una imagen hecha en Gemini web: la copia a la guía y la suma al banco de su nicho
function poner(slug, clave, archivo) {
  if (!fs.existsSync(archivo)) throw new Error(`no existe ${archivo}`);
  const dir = imgDir(slug);
  const nicho = nichoDe(slug);
  // .jpeg → .jpg: construir.js y subir.js solo buscan png/jpg/webp
  const ext = (path.extname(archivo).toLowerCase() || '.png').replace('.jpeg', '.jpg');
  for (const e of ['.png', '.jpg', '.jpeg', '.webp']) { const f = path.join(dir, `ficha_${clave}${e}`); if (fs.existsSync(f)) fs.unlinkSync(f); }
  fs.copyFileSync(archivo, path.join(dir, `ficha_${clave}${ext}`));
  const reg = leer(path.join(dir, 'banco.json'), {});
  reg[clave] = { origen: 'web', fecha: new Date().toISOString() };
  escribir(path.join(dir, 'banco.json'), reg);
  const faltan = leer(path.join(dir, 'faltan.json'), {});
  delete faltan[clave];
  escribir(path.join(dir, 'faltan.json'), faltan);
  if (nicho) {
    const esc = leer(path.join(dir, 'escenas.json'), {});
    const nombre = `${slug}_${clave}`;
    fs.mkdirSync(path.join(BANCO, nicho), { recursive: true });
    fs.copyFileSync(archivo, path.join(BANCO, nicho, nombre + ext));
    fs.writeFileSync(path.join(BANCO, nicho, nombre + '.txt'), esc[clave] || '');
  }
  indexar();
}

// ¿La guía tiene ya todas sus imágenes resueltas? (asignada del banco y con portada)
function completa(slug) {
  const dir = imgDir(slug);
  const reg = leer(path.join(dir, 'banco.json'), null);
  return !!(reg && archivoDe(dir, 'portada') && reg.portada);
}

module.exports = { indexar, asignar, poner, completa, claves, nichoDe, NICHOS };

if (require.main === module) {
  const [cmd, slug, a3, a4] = process.argv.slice(2);
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
  try {
    if (cmd === 'indexar') {
      const im = indexar();
      const por = {}; im.forEach((x) => { por[x.nicho] = (por[x.nicho] || 0) + 1; });
      console.log(`Banco: ${im.length} imágenes`, por);
    } else if (cmd === 'asignar' && slug) asignar(slug, { nicho: arg('nicho') });
    else if (cmd === 'poner' && slug && a3 && a4) { poner(slug, a3, a4); console.log(`${slug}: ${a3} puesta`); }
    else if (cmd === 'faltan' && slug) console.log(JSON.stringify(leer(path.join(imgDir(slug), 'faltan.json'), {}), null, 1));
    else { console.error('Uso: banco.js indexar | asignar <slug> [--nicho x] | poner <slug> <clave> <archivo> | faltan <slug>'); process.exit(1); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
