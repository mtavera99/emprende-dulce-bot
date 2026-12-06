// Genera el contenido de una guía visual con Gemini y lo guarda en src/guias/contenido/<slug>.json
//   node scripts/guias/generar.js --slug gallinas-ponedoras --tema "Crianza de gallinas ponedoras" \
//        --pais "Colombia y Perú" --publico "pequeños productores y emprendedores rurales" [--unidades 7 --fichas 7]
// Después: node scripts/guias/pdf.js gallinas-ponedoras   (arma el PDF completo y la muestra)
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const slug = arg('slug'), tema = arg('tema'), pais = arg('pais', 'Colombia'), publico = arg('publico', '');
const nU = Number(arg('unidades', 7)), nF = Number(arg('fichas', 7));
if (!slug || !tema) { console.error('Faltan --slug y --tema'); process.exit(1); }

const KEY = process.env.GEMINI_API_KEY;
const MODEL = arg('modelo', process.env.GEMINI_GUIAS_MODEL || 'gemini-3.1-pro-preview');
const BASE = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
if (!KEY) { console.error('Falta GEMINI_API_KEY en .env'); process.exit(1); }

async function pedir(prompt, intentos = 3) {
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(`${BASE}/v1beta/models/${MODEL}:generateContent?key=${KEY}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.6, responseMimeType: 'application/json', maxOutputTokens: 16000 } }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const d = await r.json();
      const txt = (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      return JSON.parse(txt);
    } catch (e) {
      console.warn(`  intento ${i} falló: ${e.message}`);
      if (i === intentos) throw e;
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

const REGLAS = `Reglas de estilo:
- Español neutro latinoamericano, claro y práctico, para ${publico || 'personas que quieren aprender el oficio'} de ${pais}.
- Contenido técnico correcto y aplicable. Nada de relleno ni frases motivacionales.
- Si mencionas normas, entidades o cifras, que sean reales y vigentes en ${pais}; si no estás seguro de un dato exacto, explica el criterio sin inventar el número.
- Sin emojis. Sin markdown.`;

(async () => {
  console.log(`Modelo ${MODEL} · ${tema} (${pais})`);
  const plan = await pedir(`Eres un autor de guías técnicas visuales. Diseña el temario de una guía de estudio y consulta sobre: "${tema}".
Debe tener exactamente ${nU} unidades y ${nF} fichas por unidad, de lo básico a lo avanzado, terminando en lo práctico (costos, negocio, errores, checklist) cuando aplique.
${REGLAS}
Devuelve JSON: {"titulo": "título comercial corto y claro", "subtitulo": "una frase que diga qué logra el lector", "publico": "para quién es", "unidades": [{"titulo": "", "intro": "2 frases", "fichas": ["título de ficha", ...]}]}`);
  if (!plan.unidades || plan.unidades.length < 2) throw new Error('Temario inválido');
  console.log(`Temario: ${plan.titulo} · ${plan.unidades.length} unidades`);

  const guia = { slug, titulo: plan.titulo, subtitulo: plan.subtitulo, publico: plan.publico || publico, pais, edicion: pais, anio: new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0), unidades: [] };
  for (const [i, u] of plan.unidades.entries()) {
    process.stdout.write(`Unidad ${i + 1}/${plan.unidades.length}: ${u.titulo} … `);
    const r = await pedir(`Guía: "${plan.titulo}". Unidad ${i + 1}: "${u.titulo}".
Escribe el contenido de estas fichas (cada ficha ocupa UNA página impresa, así que sé concreto):
${u.fichas.map((f, k) => `${k + 1}. ${f}`).join('\n')}
${REGLAS}
Para cada ficha devuelve:
- "titulo": el título.
- "objetivo": 1-2 frases: para qué sirve saber esto (máx. 220 caracteres).
- "diagrama": {"tipo": "flujo" si es un proceso en orden o "vertical" si son elementos/partes, "pasos": 3 o 4 cajas para flujo (hasta 6 para vertical), cada una {"t": "2-4 palabras", "d": "explicación de máx. 110 caracteres"}}.
- "pasos": 5 a 7 pasos o puntos prácticos, cada uno de máx. 170 caracteres, con verbos de acción y datos concretos (medidas, cantidades, tiempos, señales).
- "error": el error más común y cómo evitarlo (máx. 300 caracteres).
- "dato": un dato técnico clave o regla práctica (máx. 260 caracteres).
- "tabla": SOLO si aporta (comparaciones, dosis, medidas, tiempos): {"cols": [2-3 encabezados], "filas": [[...], ... máx. 5 filas, celdas cortas]}; si no aporta, null.
Devuelve JSON: {"fichas": [ ... ]} en el mismo orden.`);
    const fichas = (r.fichas || []).map((f) => ({ ...f, tabla: f.tabla && f.tabla.filas && f.tabla.filas.length ? f.tabla : undefined }));
    guia.unidades.push({ titulo: u.titulo, intro: u.intro, fichas });
    console.log(`${fichas.length} fichas`);
  }
  const dir = path.join(__dirname, '../../src/guias/contenido');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${slug}.json`);
  fs.writeFileSync(out, JSON.stringify(guia, null, 2));
  console.log(`Guardado: ${out}`);
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
