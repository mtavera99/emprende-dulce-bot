// Escribe con IA (Gemini) el contenido completo de una guía: 7 unidades × 7 fichas, escenas para las ilustraciones,
// palabras clave para el bot y el texto del anuncio. Pasa el control de calidad (calidad.js) y rehace lo que falle.
//   node scripts/guias/contenido.js <slug> --tema "Aire acondicionado inverter" [--publico "..."] [--pais Colombia] [--precio 31900]
// Escribe (fuera de Git):
//   guias-privadas/<slug>.json              contenido para construir.js / subir.js
//   guias-privadas/img/<slug>/escenas.json  escenas para ilustrar.js (portada, u1..u7, 1..49)
//   guias-privadas/salida/<slug>/anuncio.json  gancho, temas del reel y texto del anuncio
// Lo ya generado queda en guias-privadas/partes/<slug>/ (temario.json, u1.json…): si se corta, al repetir sigue donde iba.
const fs = require('fs');
const path = require('path');
const { pedirJSON } = require('./ia');
const { revisarUnidad, revisarGuia, parecido, MAX } = require('./calidad');

const RAIZ = path.join(__dirname, '../../guias-privadas');
const U = 7, F = 7;
const CLAUDE = process.env.GUIAS_TEXTO === 'claude';
const leer = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const guardar = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1)); };

const reglas = (t) => `Reglas:
- Español neutro latinoamericano, trato de "usted" o impersonal, claro y práctico, para ${t.publico || 'personas que quieren aprender el oficio'} en ${t.pais}.
- Contenido técnico correcto y aplicable: medidas, cantidades, tiempos, señales, herramientas. Nada de relleno ni frases motivacionales.
- Normas, entidades y cifras: solo reales y vigentes en ${t.pais}. Si no está seguro de un número exacto, explique el criterio sin inventarlo.
- Sin emojis en los textos (solo en los campos "icono" e "i"). Sin markdown, salvo **negrita** para resaltar 1 o 2 datos por ficha.`;

function promptTemario(t) {
  return `Usted es autor de guías técnicas visuales que se venden en PDF (60 páginas). Diseñe el temario de una guía sobre: "${t.tema}".
Público: ${t.publico || '(defínalo usted)'}. País: ${t.pais}.
Estructura fija: exactamente ${U} unidades y ${F} fichas por unidad (${U * F} fichas). Cada ficha es UNA página con un tema concreto y distinto:
nada de fichas repetidas ni que se pisen entre sí. De lo básico a lo avanzado, terminando en lo práctico (diagnóstico, costos, errores, checklist) cuando aplique.
${reglas(t)}
Devuelva JSON:
{
 "titulo": "título comercial claro, máx. 60 caracteres",
 "corto": "nombre corto del tema, máx. 28 caracteres (ej. 'Piscicultura', 'Frenos de Aire')",
 "subtitulo": "una frase de máx. 180 caracteres que diga qué logra el lector",
 "publico": "para quién es, empezando en minúscula (nombres propios con mayúscula), máx. 110 caracteres",
 "icono": "1 emoji del tema",
 "keywords": "expresión regular de JavaScript (sin barras) con 5 a 10 alternativas separadas por | que solo aparecen al hablar de este tema; en minúscula, tildes como [aá], plurales con s?; NADA genérico (guía, curso, pdf, manual, negocio, precio, información, ayuda) ni palabras sueltas muy comunes",
 "aviso": "aviso legal de 1-2 frases: material educativo independiente y no oficial, no reemplaza al profesional que corresponda ni a la autoridad de ${t.pais}",
 "cierre": "2 frases de cierre para la última página",
 "estiloIlustracion": "detalles de ambientación para todas las ilustraciones (lugar, tipo de personas, equipos típicos de ${t.pais}), máx. 140 caracteres",
 "escenaPortada": "escena para la ilustración de portada, concreta y visual, sin texto",
 "anuncio": {
   "_nota": "TODO el anuncio en tuteo (tú), cercano, como habla un vendedor por WhatsApp",
   "gancho": "pregunta corta para el inicio del video y del anuncio, máx. 45 caracteres (ej. '¿Quieres criar tilapia o cachama?'), en tú",
   "problema": "1-2 frases en tú con el dolor o deseo del cliente, máx. 220 caracteres",
   "incluye": ["5 viñetas de lo que trae, máx. 40 caracteres cada una"]
 },
 "unidades": [{
   "titulo": "máx. 55 caracteres",
   "icono": "1 emoji",
   "intro": "2 frases",
   "etiqueta": "2 a 4 palabras para nombrar la unidad en voz alta en el video, en minúscula (ej. 'calidad del agua'); que no empiece igual que otra",
   "escena": "escena para la ilustración de apertura de la unidad, concreta y visual, sin texto",
   "fichas": ["${F} títulos de ficha, máx. 60 caracteres cada uno"]
 }]
}`;
}

function promptUnidad(t, tem, i, problemas) {
  const u = tem.unidades[i];
  const otras = tem.unidades.map((x, k) => (k === i ? null : `Unidad ${k + 1} (${x.titulo}): ${x.fichas.join(' · ')}`)).filter(Boolean).join('\n');
  return `Guía: "${tem.titulo}" (${t.pais}). Público: ${tem.publico}.
Escriba la unidad ${i + 1}: "${u.titulo}". Sus ${F} fichas (cada ficha ocupa UNA página impresa, sea concreto):
${u.fichas.map((f, k) => `${k + 1}. ${f}`).join('\n')}
Para no repetir, estas son las fichas de las otras unidades (no las cubra aquí):
${otras}
${reglas(t)}
Para cada ficha devuelva:
- "titulo": el título dado (puede ajustarlo un poco, máx. ${MAX.titulo - 10} caracteres).
- "icono": 1 emoji.
- "objetivo": para qué sirve saber esto, 80 a 150 caracteres.
- "diagrama": {"tipo": "flujo", "pasos": exactamente 4 cajas en orden, cada una {"i": "1 emoji", "t": "2-3 palabras, máx. 18 caracteres", "d": "máx. 50 caracteres"}}.
- "pasos": exactamente 6 pasos o puntos prácticos, cada uno de 60 a 150 caracteres, con verbos de acción y datos concretos.
- "error": el error más común y cómo evitarlo, 100 a 190 caracteres.
- "dato": un dato técnico clave o regla práctica con una cifra si existe, 90 a 190 caracteres.
- "consejo": aplicación práctica inmediata, 80 a 170 caracteres.
- "tabla": SOLO en 1 o 2 fichas de la unidad donde una tabla aporte (dosis, medidas, rangos, tiempos, comparaciones): {"cols": [2-3 encabezados cortos], "filas": [3-4 filas, celdas de máx. 35 caracteres]}; en las demás, null. Si lleva tabla, los 6 pasos deben ser más cortos (máx. 110 caracteres).
- "escena": descripción visual de la ilustración de la ficha (40 a 220 caracteres): personas, objetos y acción concretos, en vista isométrica; sin texto, letreros ni números.
${problemas ? `\nOJO, en el intento anterior hubo estos problemas; corríjalos:\n${problemas}\n` : ''}
Devuelva JSON: {"fichas": [ ...${F} fichas en el mismo orden... ]}`;
}

function revisarTemario(tem) {
  const p = [];
  if (!tem || !Array.isArray(tem.unidades) || tem.unidades.length !== U) return [`temario con ${(tem && tem.unidades || []).length} unidades (deben ser ${U})`];
  tem.unidades.forEach((u, i) => { if (!Array.isArray(u.fichas) || u.fichas.length !== F) p.push(`unidad ${i + 1} con ${(u.fichas || []).length} fichas`); });
  const tit = tem.unidades.flatMap((u, i) => (u.fichas || []).map((f, k) => ({ f, l: `U${i + 1}F${k + 1}` })));
  for (let a = 0; a < tit.length; a++) for (let b = a + 1; b < tit.length; b++) {
    if (parecido(tit[a].f, tit[b].f) >= 0.75) p.push(`${tit[b].l} "${tit[b].f}" repite ${tit[a].l} "${tit[a].f}"`);
  }
  const et = tem.unidades.map((u) => String(u.etiqueta || '').trim().split(/\s+/)[0].toLowerCase());
  if (new Set(et).size !== et.length) p.push('dos etiquetas de unidad empiezan con la misma palabra');
  for (const k of ['titulo', 'corto', 'subtitulo', 'keywords', 'anuncio']) if (!tem[k]) p.push(`falta "${k}"`);
  return p;
}

async function temario(t, dir) {
  const f = path.join(dir, 'temario.json');
  let tem = leer(f);
  if (tem && !revisarTemario(tem).length) return tem;
  if (CLAUDE) throw new Error(tem ? `temario.json no pasa el control: ${revisarTemario(tem).join('; ')}` : 'falta temario.json');
  let problemas = '';
  for (let intento = 1; intento <= 3; intento++) {
    tem = await pedirJSON(promptTemario(t) + (problemas ? `\n\nOJO, corrija estos problemas del intento anterior:\n${problemas}` : ''));
    const p = revisarTemario(tem);
    if (!p.length) { guardar(f, tem); return tem; }
    problemas = p.join('\n');
    console.log(`  temario intento ${intento}: ${p.length} problemas`);
  }
  throw new Error(`temario sin pasar el control: ${problemas}`);
}

async function unidad(t, tem, i, dir, extra = '') {
  const f = path.join(dir, `u${i + 1}.json`);
  const previa = !extra && leer(f);
  if (previa && !revisarUnidad(armarUnidad(tem, i, previa)).some((x) => x.grave)) return previa;
  if (CLAUDE && !extra) throw new Error(previa ? `u${i + 1}.json no pasa el control: ${revisarUnidad(armarUnidad(tem, i, previa)).filter((x) => x.grave).map((x) => x.msg).join('; ')}` : `falta u${i + 1}.json`);
  if (CLAUDE) throw new Error(`u${i + 1}.json repite otras unidades: ${extra}`);
  let problemas = extra, mejor = null, menos = Infinity;
  for (let intento = 1; intento <= 3; intento++) {
    const r = await pedirJSON(promptUnidad(t, tem, i, problemas));
    const fichas = (r.fichas || []).map((x) => ({ ...x, tabla: x.tabla && x.tabla.filas && x.tabla.filas.length ? x.tabla : undefined }));
    const graves = revisarUnidad(armarUnidad(tem, i, fichas)).filter((x) => x.grave);
    if (graves.length < menos) { mejor = fichas; menos = graves.length; }
    if (!graves.length) break;
    problemas = graves.map((x) => x.msg).join('\n');
    console.log(`  unidad ${i + 1} intento ${intento}: ${graves.length} problemas (${graves.slice(0, 3).map((x) => x.msg).join('; ')})`);
  }
  guardar(f, mejor);
  return mejor;
}

const armarUnidad = (tem, i, fichas) => {
  const u = tem.unidades[i];
  return { titulo: u.titulo, icono: u.icono, intro: u.intro, etiqueta: u.etiqueta, escena: u.escena, fichas };
};

// Corre tareas con un máximo de hilos a la vez
async function enParalelo(items, hilos, fn) {
  const cola = items.map((x, i) => [x, i]);
  const out = [];
  await Promise.all(Array.from({ length: hilos }, async () => {
    while (cola.length) { const [x, i] = cola.shift(); out[i] = await fn(x, i); }
  }));
  return out;
}

const anioEdicion = () => new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0);

async function generarContenido(t, { hilos = 3, log = console.log } = {}) {
  t = { pais: 'Colombia', precio: 31900, precioDescuento: 24900, ...t };
  const dir = path.join(RAIZ, 'partes', t.slug);
  fs.mkdirSync(dir, { recursive: true });
  log(`  temario: ${t.tema}`);
  const tem = await temario(t, dir);
  log(`  temario listo: ${tem.titulo}`);
  let fichasU = await enParalelo(tem.unidades, hilos, async (_, i) => { const r = await unidad(t, tem, i, dir); log(`  unidad ${i + 1}/${U} lista`); return r; });
  const armar = () => ({
    slug: t.slug, titulo: tem.titulo, subtitulo: tem.subtitulo, publico: tem.publico || t.publico, edicion: t.pais, anio: anioEdicion(),
    icono: tem.icono || '📘', marca: 'Guías Visuales Novika', corto: tem.corto, keywords: tem.keywords,
    precio: Number(t.precio), precioDescuento: Number(t.precioDescuento),
    ...(t.usd ? { usd: Number(t.usd), usdDescuento: Number(t.usdDescuento || (t.usd - 2).toFixed(2)) } : {}),
    aviso: tem.aviso, cierre: tem.cierre, fabrica: { tema: t.tema, lote: t.lote || null, nicho: t.nicho || null, imagenes: t.nicho ? 'banco' : 'api', fecha: new Date().toISOString() },
    unidades: tem.unidades.map((_, i) => armarUnidad(tem, i, fichasU[i])),
  });
  let guia = armar();
  // Repeticiones entre unidades: se rehace la unidad que repite, una vez
  let r = revisarGuia(guia);
  const rehacer = new Map();
  for (const e of r.errores) {
    const m = e.match(/^U(\d+)F\d+: (.*)$/);
    if (m && /repetid|igual a|casi igual/.test(m[2])) rehacer.set(Number(m[1]) - 1, [...(rehacer.get(Number(m[1]) - 1) || []), e]);
  }
  for (const [i, errs] of rehacer) {
    log(`  rehaciendo unidad ${i + 1} por repeticiones`);
    fichasU[i] = await unidad(t, tem, i, dir, errs.join('\n') + '\nCambie el enfoque de esas fichas para que no repitan contenido de las otras unidades.');
  }
  if (rehacer.size) { guia = armar(); r = revisarGuia(guia); }
  guardar(path.join(RAIZ, `${t.slug}.json`), guia);
  // Escenas para ilustrar.js
  const esc = { _estilo: tem.estiloIlustracion || `ambientado en ${t.pais}, personas latinoamericanas`, portada: tem.escenaPortada };
  guia.unidades.forEach((u, i) => { esc[`u${i + 1}`] = u.escena; });
  guia.unidades.flatMap((u) => u.fichas).forEach((f, k) => { esc[k + 1] = f.escena; });
  guardar(path.join(RAIZ, 'img', t.slug, 'escenas.json'), esc);
  guardar(path.join(RAIZ, 'salida', t.slug, 'anuncio.json'), { ...tem.anuncio, etiquetas: guia.unidades.map((u) => u.etiqueta) });
  return { guia, calidad: r };
}

module.exports = { generarContenido, revisarTemario, promptTemario, promptUnidad };

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
  const slug = process.argv[2];
  if (!slug || !arg('tema')) { console.error('Uso: node scripts/guias/contenido.js <slug> --tema "..." [--publico ...] [--pais Colombia] [--precio 31900]'); process.exit(1); }
  const { uso, costoTexto, MODELO } = require('./ia');
  // Costo acumulado de IA de esta guía (lo lee el informe de la fábrica)
  const anotarCosto = () => {
    const f = path.join(RAIZ, 'salida', slug, 'costo_contenido.json');
    const prev = leer(f) || { llamadas: 0, entrada: 0, salida: 0, usd: 0 };
    guardar(f, { modelo: MODELO, llamadas: prev.llamadas + uso.llamadas, entrada: prev.entrada + uso.entrada, salida: prev.salida + uso.salida, usd: +(prev.usd + costoTexto()).toFixed(4) });
  };
  process.on('exit', anotarCosto);
  const usd = arg('usd', null);
  generarContenido({ slug, tema: arg('tema'), publico: arg('publico', ''), pais: arg('pais', 'Colombia'), precio: arg('precio', 31900), precioDescuento: arg('descuento', 24900), lote: arg('lote', null), nicho: arg('nicho', null), ...(usd ? { usd: Number(usd) } : {}) })
    .then(({ calidad }) => {
      console.log(`Listo. ${calidad.errores.length} errores, ${calidad.avisos.length} avisos de calidad. IA: ${uso.llamadas} llamadas, ~US$${costoTexto().toFixed(2)}`);
      calidad.errores.forEach((e) => console.log('  ✗', e));
      process.exit(calidad.errores.length ? 2 : 0);
    })
    .catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
