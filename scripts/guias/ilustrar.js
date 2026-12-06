// Genera con Gemini (API) las ilustraciones de las fichas que aún no tienen imagen.
//   GEMINI_API_KEY=... node scripts/guias/ilustrar.js <slug> [--solo 1,2,3] [--modelo gemini-3.1-flash-image] [--rehacer]
// Lee guias-privadas/img/<slug>/escenas.json ({ "n": "descripción de la escena" }) y escribe ficha_<n>.png
const fs = require('fs');
const path = require('path');

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
const slug = process.argv[2];
const KEY = process.env.GEMINI_API_KEY;
if (!slug || !KEY) { console.error('Uso: GEMINI_API_KEY=... node scripts/guias/ilustrar.js <slug> [--solo 1,2]'); process.exit(1); }
const MODELO = arg('modelo', 'gemini-3.1-flash-image');
const dir = path.join(__dirname, '../../guias-privadas/img', slug);
const escenas = JSON.parse(fs.readFileSync(path.join(dir, 'escenas.json'), 'utf8'));
const solo = arg('solo', '') ? arg('solo').split(',') : null;
const rehacer = process.argv.includes('--rehacer');
const existe = (n) => ['png', 'jpg', 'webp'].some((e) => fs.existsSync(path.join(dir, `ficha_${n}.${e}`)));

// Estilo fijo de la marca; cada guía puede sumar detalles propios con "_estilo" en escenas.json
const ESTILO = 'Ilustración isométrica 3D estilo infografía educativa moderna, colores suaves (verde azulado, beige, azul marino, rojo ladrillo), '
  + `fondo blanco puro y limpio, alto detalle, estilo vectorial pulido, iluminación suave${escenas._estilo ? ', ' + escenas._estilo : ''}. Escena: `;
const FIN = '. Sin texto, sin letras, sin números, sin logos, sin marcas de agua.';

async function generar(n) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: ESTILO + escenas[n] + FIN }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:5' } },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  const parte = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
  if (!parte) throw new Error('sin imagen en la respuesta');
  const ext = /jpe?g/.test(parte.inlineData.mimeType) ? 'jpg' : 'png';
  fs.writeFileSync(path.join(dir, `ficha_${n}.${ext}`), Buffer.from(parte.inlineData.data, 'base64'));
}

(async () => {
  const cola = Object.keys(escenas).filter((n) => !n.startsWith('_') && (!solo || solo.includes(n)) && (rehacer || !existe(n)));
  console.log(`${cola.length} ilustraciones con ${MODELO}`);
  const hilos = Number(arg('hilos', 4));
  let fallas = 0;
  await Promise.all(Array.from({ length: hilos }, async () => {
    while (cola.length) {
      const n = cola.shift();
      for (let intento = 1; intento <= 3; intento++) {
        try { await generar(n); console.log(`ficha ${n} ✓`); break; } catch (e) {
          console.log(`ficha ${n} intento ${intento}: ${e.message}`);
          if (intento === 3) fallas++; else await new Promise((r) => setTimeout(r, 5000 * intento));
        }
      }
    }
  }));
  console.log(`Listo. Fallas: ${fallas}`);
})();
