// Fábrica de guías: de una lista de temas a guías listas para vender, en cadena y sin trabajo manual.
//   node scripts/guias/fabrica.js <lote.json> [--campanas] [--solo slug1,slug2] [--hasta paso] [--rehacer paso1,paso2] [--hilos 2] [--sin-subir]
// Pasos por guía: contenido → ilustrar → construir → reel → subir → campana (solo con --campanas o "campanas": true) → info
// Se puede repetir el mismo comando: lo ya hecho no se rehace (estado en guias-privadas/fabrica/<lote>/estado.json).
// Informe de la tanda: guias-privadas/fabrica/<lote>/informe.md (qué salió, qué falló, tiempos y costo aproximado de IA).
// Las campañas se crean SIEMPRE EN PAUSA: encenderlas lo decide el dueño. Ver docs/FABRICA_GUIAS.md.
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { revisarGuia } = require('./calidad');
const { armarReel, fijarTiempos } = require('./reel_auto');
const { PRECIOS } = require('./ia');
const banco = require('./banco');

const RAIZ = path.join(__dirname, '../../guias-privadas');
const PASOS = ['contenido', 'ilustrar', 'construir', 'reel', 'subir', 'campana', 'info'];
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const leer = (f, d = null) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const existe = (f) => fs.existsSync(f) && fs.statSync(f).size > 0;
const mtime = (f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0);
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 4).join('-');
const dur = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s` : `${Math.round(ms / 1000)} s`);

const archLote = process.argv[2];
if (!archLote || !fs.existsSync(archLote)) {
  console.error('Uso: node scripts/guias/fabrica.js <lote.json> [--campanas] [--solo slug] [--hasta paso] [--rehacer paso] [--hilos 2]');
  process.exit(1);
}
const lote = leer(archLote);
const nombreLote = lote.lote || path.basename(archLote, '.json');
const dirLote = path.join(RAIZ, 'fabrica', nombreLote);
fs.mkdirSync(path.join(dirLote, 'logs'), { recursive: true });
const fEstado = path.join(dirLote, 'estado.json');
const estado = leer(fEstado, { lote: nombreLote, guias: {} });
// Guarda solo las guías de esta corrida: otra corrida del mismo lote (con --solo) puede estar escribiendo las suyas
const propias = new Set();
const guardarEstado = () => {
  const disco = leer(fEstado, { lote: nombreLote, guias: {} });
  for (const s of propias) if (estado.guias[s]) disco.guias[s] = estado.guias[s];
  for (const [s, g] of Object.entries(disco.guias)) if (!propias.has(s)) estado.guias[s] = g;
  fs.writeFileSync(fEstado, JSON.stringify(disco, null, 1));
};

const CAMPANAS = process.argv.includes('--campanas') || lote.campanas === true;
const SIN_SUBIR = process.argv.includes('--sin-subir');
const HASTA = arg('hasta', null);
const REHACER = new Set((arg('rehacer', '') || '').split(',').filter(Boolean));
const SOLO = arg('solo', '') ? new Set(arg('solo').split(',')) : null;
const HILOS = Number(arg('hilos', lote.hilos || 2));
if (HASTA && !PASOS.includes(HASTA)) { console.error(`--hasta debe ser uno de: ${PASOS.join(', ')}`); process.exit(1); }

// Temas: completa con los valores por defecto del lote
const temas = (lote.temas || []).map((t) => {
  const base = { pais: lote.pais || 'Colombia', precio: lote.precio || 31900, precioDescuento: lote.precioDescuento || 24900, presupuesto: lote.presupuesto || 7500, nicho: lote.nicho, paises: lote.paises || ['CO'] };
  const x = { ...base, ...t };
  x.tema = x.tema || x.titulo;
  x.slug = x.slug || slugify(x.tema);
  return x;
}).filter((t) => !SOLO || SOLO.has(t.slug));
if (!temas.length) { console.error('El lote no tiene temas (o --solo no coincide con ninguno)'); process.exit(1); }
const dup = temas.map((t) => t.slug).filter((s, i, a) => a.indexOf(s) !== i);
if (dup.length) { console.error(`Slugs repetidos en el lote: ${dup.join(', ')}`); process.exit(1); }

// Entorno para los scripts hijos: clave de Gemini del .env; la voz va por Gemini (sin ElevenLabs ni voz local)
const ENV = { ...process.env };
delete ENV.ELEVENLABS_API_KEY;
delete ENV.VOZ_LOCAL;
// "voz": "local" en el lote → voz del Mac (Paulina), sin API
// "modelo" en el lote → modelo de texto (ej. gemini-3.8-flash, más barato)
if (lote.modelo) ENV.GEMINI_GUIAS_MODEL = lote.modelo;
// "texto": "claude" → el contenido lo escriben agentes de Claude (claude_brief.js); la fábrica solo arma y revisa
if (lote.texto === 'claude') ENV.GUIAS_TEXTO = 'claude';
if (lote.voz === 'local') ENV.VOZ_LOCAL = lote.vozLocal || 'Paulina';

function correr(slug, args, { env = ENV } = {}) {
  const log = fs.createWriteStream(path.join(dirLote, 'logs', `${slug}.log`), { flags: 'a' });
  log.write(`\n$ node ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}\n`);
  return new Promise((res, rej) => {
    const p = spawn('node', args, { cwd: path.join(__dirname, '../..'), env, stdio: ['ignore', 'pipe', 'pipe'] });
    let cola = '';
    const tomar = (d) => { log.write(d); cola = (cola + d).slice(-1500); };
    p.stdout.on('data', tomar); p.stderr.on('data', tomar);
    p.on('close', (code) => { log.end(); code === 0 ? res(cola) : rej(Object.assign(new Error(`salió con código ${code}: ${cola.trim().split('\n').slice(-3).join(' | ')}`), { code })); });
  });
}
const S = (s) => path.join(__dirname, s);
const sal = (slug, ...p) => path.join(RAIZ, 'salida', slug, ...p);
const imgDir = (slug) => path.join(RAIZ, 'img', slug);
const conImagen = (slug, n) => ['png', 'jpg', 'webp'].some((e) => fs.existsSync(path.join(imgDir(slug), `ficha_${n}.${e}`)));
// Huella del contenido (sin metaIds ni campaña) para saber si hay que reconstruir el PDF
const huella = (slug) => {
  const g = leer(path.join(RAIZ, `${slug}.json`), {});
  const { metaIds, campana, fabrica, ...resto } = g;
  return crypto.createHash('sha1').update(JSON.stringify(resto)).digest('hex').slice(0, 12);
};
const llavesEscenas = (slug) => Object.keys(leer(path.join(imgDir(slug), 'escenas.json'), {})).filter((k) => !k.startsWith('_'));

// ---------------------------------------------------------------------------- pasos
// Cada paso: listo(t) dice si ya está hecho (para reanudar) y correr(t, reg) lo hace; reg.costo suma USD aproximados
const PASO = {
  contenido: {
    listo: (t) => {
      const g = leer(path.join(RAIZ, `${t.slug}.json`));
      return g && existe(path.join(imgDir(t.slug), 'escenas.json')) && existe(sal(t.slug, 'anuncio.json')) && !revisarGuia(g).errores.length;
    },
    async correr(t, reg) {
      const antes = leer(sal(t.slug, 'costo_contenido.json'), { usd: 0 }).usd;
      try {
        await correr(t.slug, [S('contenido.js'), t.slug, '--tema', t.tema, '--publico', t.publico || '', '--pais', t.pais, '--precio', String(t.precio),
          '--descuento', String(t.precioDescuento), '--lote', nombreLote, ...(t.nicho ? ['--nicho', t.nicho] : []), ...(t.usd ? ['--usd', String(t.usd)] : [])]);
      } finally { reg.costo = +((leer(sal(t.slug, 'costo_contenido.json'), { usd: 0 }).usd - antes) || 0).toFixed(4); }
      const r = revisarGuia(leer(path.join(RAIZ, `${t.slug}.json`)));
      reg.detalle = `${r.fichas} fichas, ${r.avisos.length} avisos de calidad`;
      reg.avisos = r.avisos.slice(0, 20);
    },
  },
  // Imágenes: con "nicho" (método del 15-dic) salen del banco de guías anteriores y la portada se hace a mano en
  // gemini.google.com (nada por API: regla del 14-dic). Sin nicho, el método viejo por API queda bloqueado.
  ilustrar: {
    listo: (t) => banco.completa(t.slug),
    async correr(t, reg) {
      if (!t.nicho) throw new Error(`falta "nicho" en el tema (${banco.NICHOS.join(', ')}): las imágenes ya no se generan por API`);
      const { reg: r, faltan } = banco.asignar(t.slug, { nicho: t.nicho, log: (m) => console.log(`[${t.slug}] ${m}`) });
      const n = Object.values(r).filter((x) => x.origen === 'banco').length;
      const sin = Object.keys(faltan).filter((k) => k !== 'portada');
      reg.costo = 0;
      reg.detalle = `${n} imágenes del banco (${t.nicho})${sin.length ? `, ${sin.length} sin imagen` : ''}`;
      if (sin.length) reg.avisos = [`sin imagen (van con el diagrama): ${sin.join(', ')}`];
      if (faltan.portada) throw new Error(`falta la portada: hacerla en gemini.google.com con el prompt de "node scripts/guias/banco.js faltan ${t.slug}" y ponerla con "banco.js poner ${t.slug} portada <archivo>"`);
    },
  },
  construir: {
    listo: (t) => {
      const pdf = sal(t.slug, `${t.slug}.pdf`);
      const r = estado.guias[t.slug] && estado.guias[t.slug].pasos.construir;
      return existe(pdf) && existe(sal(t.slug, `${t.slug}_muestra.pdf`)) && existe(sal(t.slug, 'pagina_01.png')) && !!r && r.huella === huella(t.slug);
    },
    async correr(t, reg) {
      const { paginasPng } = armarReel(t.slug);
      const out = await correr(t.slug, [S('construir.js'), t.slug, '--png', paginasPng.join(',')]);
      reg.detalle = (out.trim().split('\n').pop() || '').replace(/ →.*$/, '');
      reg.huella = huella(t.slug);
    },
  },
  reel: {
    listo: (t) => {
      const v = sal(t.slug, 'reel', `reel_${t.slug}.mp4`), c = sal(t.slug, 'reel', `reel_${t.slug}_1x1.mp4`);
      return existe(v) && existe(c) && mtime(v) >= mtime(sal(t.slug, `${t.slug}.pdf`));
    },
    async correr(t, reg) {
      armarReel(t.slug);
      const cfg = leer(sal(t.slug, 'reel', 'reel.json'));
      const tiempos = leer(sal(t.slug, 'reel', 'tiempos.json'));
      const mismaVoz = tiempos && existe(sal(t.slug, 'reel', 'voz_norm.wav')) && JSON.stringify(tiempos.map((x) => x.frase)) === JSON.stringify(cfg.frases);
      if (!mismaVoz) {
        await correr(t.slug, [S('voz.js'), t.slug]);
        reg.costo = +(cfg.frases.length * PRECIOS.vozFrase).toFixed(4);
      }
      fijarTiempos(t.slug);
      await correr(t.slug, [S('reel.js'), t.slug]);
      await correr(t.slug, [S('reel.js'), t.slug, '--cuadrado']);
      const d = leer(sal(t.slug, 'reel', 'tiempos.json'));
      reg.detalle = `voz ${d[d.length - 1].fin.toFixed(1)} s${mismaVoz ? ' (reusada)' : ''}`;
    },
  },
  subir: {
    listo: (t) => { const r = estado.guias[t.slug] && estado.guias[t.slug].pasos.subir; return !!(r && r.ok && (!r.huella || r.huella === huella(t.slug))); },
    async correr(t, reg) {
      if (!process.env.PANEL_TOKEN) throw new Error('falta PANEL_TOKEN en .env');
      await correr(t.slug, [S('subir.js'), t.slug]);
      reg.detalle = await verificarRender(t.slug, ['info.json', 'guia.pdf', 'muestra.pdf', 'portada.jpg']);
      reg.huella = huella(t.slug);
    },
  },
  campana: {
    listo: (t) => { const c = leer(sal(t.slug, 'campana.json'), {}); return !!(c.anuncios && c.anuncios['9x16'] && c.anuncios['1x1']); },
    async correr(t, reg) {
      await correr(t.slug, [S('campana.js'), t.slug, '--presupuesto', String(t.presupuesto), '--paises', (t.paises || ['CO']).join(',')]);
      const c = leer(sal(t.slug, 'campana.json'), {});
      reg.detalle = `EN PAUSA · campaña ${c.campana} · conjunto ${c.conjunto} · anuncios ${Object.values(c.anuncios || {}).join(', ')}`;
    },
  },
  info: {
    // Vuelve a subir info.json para que el bot reconozca los anuncios nuevos
    listo: (t) => {
      const g = leer(path.join(RAIZ, `${t.slug}.json`), {});
      const r = estado.guias[t.slug] && estado.guias[t.slug].pasos.info;
      return !!(r && r.ok && JSON.stringify(r.metaIds || []) === JSON.stringify(g.metaIds || []));
    },
    async correr(t, reg) {
      await correr(t.slug, [S('subir.js'), t.slug, '--solo-info']);
      const g = leer(path.join(RAIZ, `${t.slug}.json`), {});
      reg.metaIds = g.metaIds || [];
      reg.detalle = await verificarRender(t.slug, ['info.json'], reg.metaIds);
    },
  },
};

async function verificarRender(slug, archivos, metaIds) {
  const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
  const r = await fetch(`${host}/api/guias`, { headers: { 'x-panel-token': process.env.PANEL_TOKEN }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Render respondió ${r.status} al verificar`);
  const g = (await r.json()).find((x) => x.slug === slug);
  if (!g) throw new Error('la guía no aparece en Render');
  const faltan = archivos.filter((a) => !(g.archivos || []).includes(a));
  if (faltan.length) throw new Error(`en Render faltan: ${faltan.join(', ')}`);
  if (metaIds && metaIds.some((id) => !(g.metaIds || []).includes(id))) throw new Error('Render no tiene los IDs de anuncio nuevos');
  return `en Render: ${(g.archivos || []).join(', ')}${metaIds ? ` · ${metaIds.length} anuncios` : ''}`;
}

// ---------------------------------------------------------------------------- corrida
function pasosDe() {
  let lista = PASOS.filter((p) => !(p === 'campana' || p === 'info') || CAMPANAS);
  if (SIN_SUBIR) lista = lista.filter((p) => !['subir', 'campana', 'info'].includes(p));
  if (HASTA) lista = lista.slice(0, lista.indexOf(HASTA) + 1 || lista.length);
  return lista;
}

async function procesar(t) {
  propias.add(t.slug);
  const g = (estado.guias[t.slug] = estado.guias[t.slug] || { tema: t.tema, pasos: {} });
  g.tema = t.tema;
  for (const p of pasosDe()) {
    const previo = g.pasos[p] || {};
    if (!REHACER.has(p) && previo.ok && PASO[p].listo(t)) continue;
    if (!REHACER.has(p) && !previo.ok && PASO[p].listo(t)) { g.pasos[p] = { ...previo, ok: true, detalle: previo.detalle || 'ya estaba hecho', fin: new Date().toISOString() }; guardarEstado(); continue; }
    const reg = { ok: false, inicio: new Date().toISOString(), intentos: (previo.intentos || 0) + 1, costoAcum: previo.costoAcum || 0 };
    g.pasos[p] = reg; guardarEstado();
    console.log(`[${t.slug}] ${p}…`);
    const t0 = Date.now();
    try {
      await PASO[p].correr(t, reg);
      reg.ok = true;
      console.log(`[${t.slug}] ${p} ✓ ${dur(Date.now() - t0)}${reg.detalle ? ' · ' + reg.detalle : ''}`);
    } catch (e) {
      reg.error = e.message.slice(0, 600);
      console.log(`[${t.slug}] ${p} ✗ ${reg.error}`);
    }
    reg.ms = Date.now() - t0;
    reg.costoAcum = +((reg.costoAcum || 0) + (reg.costo || 0)).toFixed(4);
    reg.fin = new Date().toISOString();
    guardarEstado();
    if (!reg.ok) return false; // los pasos siguientes dependen de este
  }
  return true;
}

function informe(t0) {
  const fila = (s, g) => {
    const ps = pasosDe().map((p) => { const r = g.pasos[p]; return !r ? '·' : r.ok ? '✓' : '✗'; }).join(' ');
    const ms = Object.values(g.pasos).reduce((n, r) => n + (r.ms || 0), 0);
    const usd = Object.values(g.pasos).reduce((n, r) => n + (r.costoAcum || 0), 0);
    const guia = leer(path.join(RAIZ, `${s}.json`), {});
    return { s, ps, ms, usd, titulo: guia.titulo || g.tema, ok: pasosDe().every((p) => g.pasos[p] && g.pasos[p].ok) };
  };
  const filas = Object.entries(estado.guias).filter(([s]) => temas.some((t) => t.slug === s)).map(([s, g]) => fila(s, g));
  const totalUsd = filas.reduce((n, f) => n + f.usd, 0);
  const L = [];
  L.push(`# Informe de la tanda \`${nombreLote}\``, '');
  L.push(`Actualizado: ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })} (COT) · esta corrida: ${dur(Date.now() - t0)}`);
  L.push(`Pasos: ${pasosDe().join(' → ')}${CAMPANAS ? ' (campañas creadas EN PAUSA)' : ' (sin campañas)'}`, '');
  L.push(`**${filas.filter((f) => f.ok).length} de ${filas.length} guías completas.** Costo aproximado de IA: **US$${totalUsd.toFixed(2)}** (texto ${PRECIOS.entrada * 1e6}/${PRECIOS.salida * 1e6} US$ por millón de tokens, US$${PRECIOS.imagen} por ilustración).`, '');
  L.push(`| Guía | Título | ${pasosDe().join(' | ')} | Tiempo | IA (US$) |`, `| :-- | :-- | ${pasosDe().map(() => ':-:').join(' | ')} | --: | --: |`);
  for (const f of filas) L.push(`| \`${f.s}\` | ${f.titulo} | ${f.ps.split(' ').join(' | ')} | ${dur(f.ms)} | ${f.usd.toFixed(2)} |`);
  L.push('', '## Detalle por guía', '');
  for (const [s, g] of Object.entries(estado.guias).filter(([x]) => temas.some((t) => t.slug === x))) {
    L.push(`### ${s}`);
    for (const p of pasosDe()) {
      const r = g.pasos[p];
      if (!r) { L.push(`- ${p}: pendiente`); continue; }
      L.push(`- ${p}: ${r.ok ? 'OK' : 'FALLÓ'}${r.ms ? ` (${dur(r.ms)})` : ''}${r.detalle ? ' · ' + r.detalle : ''}${r.error ? ' · **' + r.error.replace(/\|/g, '/') + '**' : ''}${r.intentos > 1 ? ` · intento ${r.intentos}` : ''}`);
      for (const a of r.avisos || []) L.push(`  - aviso: ${a}`);
    }
    L.push('');
  }
  L.push('Para reanudar lo que falló, repetir el mismo comando. Para rehacer un paso: `--rehacer <paso> --solo <slug>`.');
  fs.writeFileSync(path.join(dirLote, 'informe.md'), L.join('\n') + '\n');
  return { filas, totalUsd };
}

(async () => {
  const t0 = Date.now();
  console.log(`Fábrica · lote ${nombreLote} · ${temas.length} guías · pasos: ${pasosDe().join(' → ')} · ${HILOS} a la vez`);
  if (CAMPANAS) console.log('Las campañas se crean EN PAUSA (nunca se encienden desde aquí).');
  const cola = [...temas];
  await Promise.all(Array.from({ length: Math.max(1, HILOS) }, async () => {
    while (cola.length) {
      const t = cola.shift();
      try { await procesar(t); } catch (e) { console.log(`[${t.slug}] error inesperado: ${e.message}`); }
      informe(t0);
    }
  }));
  const { filas, totalUsd } = informe(t0);
  console.log(`\nListo: ${filas.filter((f) => f.ok).length}/${filas.length} guías completas · IA ~US$${totalUsd.toFixed(2)} · ${dur(Date.now() - t0)}`);
  console.log(`Informe: ${path.join(dirLote, 'informe.md')}`);
  process.exit(filas.every((f) => f.ok) ? 0 : 2);
})();
