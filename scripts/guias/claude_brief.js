// Encargo para que un agente de Claude escriba el contenido de una guía (en vez de la API de Gemini).
// El agente escribe los mismos archivos que contenido.js guardaría y después la fábrica arma la guía y la revisa.
//   node scripts/guias/claude_brief.js <slug> --tema "..." [--publico "..."] [--pais Colombia]           → encargo del temario
//   node scripts/guias/claude_brief.js <slug> --tema "..." [--publico "..."] --unidad 3                  → encargo de la unidad 3
//   node scripts/guias/claude_brief.js <slug> --tema "..." [--publico "..."] --revisar [--nicho comida]  → arma y revisa
// Archivos (fuera de Git): guias-privadas/partes/<slug>/temario.json (objeto) y u1.json … u7.json (arreglo de 7 fichas).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { promptTemario, promptUnidad } = require('./contenido');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const slug = process.argv[2];
if (!slug || !arg('tema')) { console.error('Uso: claude_brief.js <slug> --tema "..." [--publico ...] [--unidad N | --revisar]'); process.exit(1); }
const t = { slug, tema: arg('tema'), publico: arg('publico', ''), pais: arg('pais', 'Colombia') };
const dir = path.join(__dirname, '../../guias-privadas/partes', slug);
const fTem = path.join(dir, 'temario.json');

if (process.argv.includes('--revisar')) {
  const r = spawnSync('node', [path.join(__dirname, 'contenido.js'), slug, '--tema', t.tema, '--publico', t.publico, '--pais', t.pais,
    ...(arg('nicho') ? ['--nicho', arg('nicho')] : [])], { env: { ...process.env, GUIAS_TEXTO: 'claude' }, encoding: 'utf8' });
  process.stdout.write(r.stdout + r.stderr);
  process.exit(r.status);
}

const formato = '\n\nFORMATO: escriba SOLO JSON válido (sin ``` ni comentarios) con la herramienta de escribir archivos, en ';
const u = arg('unidad');
if (!u) {
  console.log(promptTemario(t) + formato + fTem);
} else {
  if (!fs.existsSync(fTem)) { console.error('Primero el temario: falta ' + fTem); process.exit(1); }
  const tem = JSON.parse(fs.readFileSync(fTem, 'utf8'));
  const i = Number(u) - 1;
  console.log(promptUnidad(t, tem, i, '') + formato + path.join(dir, `u${i + 1}.json`)
    + '\nOJO: el archivo es directamente el ARREGLO de 7 fichas ([{...}, ...]), no el objeto {"fichas": [...]}. "tabla": null donde no haya tabla.');
}
