// Cliente mínimo de Gemini (texto → JSON) para la fábrica de guías, con reintentos y conteo de tokens.
// Usa GEMINI_API_KEY contra la API de Google (no el proxy de GEMINI_BASE_URL, que no sirve para esto).
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const KEY = process.env.GEMINI_API_KEY;
const BASE = process.env.GEMINI_GUIAS_BASE || 'https://generativelanguage.googleapis.com';
const MODELO = process.env.GEMINI_GUIAS_MODEL || 'gemini-3.1-pro-preview';

// Precios aproximados en USD (para el informe de costo; ajustar si cambian)
// Flash: precio estimado (no confirmado con la lista de Google); PRECIO_IA_ENTRADA/SALIDA lo corrigen
const FLASH = /flash/.test(MODELO);
const PRECIOS = {
  entrada: Number(process.env.PRECIO_IA_ENTRADA || (FLASH ? 0.5 : 2)) / 1e6, // por token de entrada
  salida: Number(process.env.PRECIO_IA_SALIDA || (FLASH ? 3 : 12)) / 1e6, // por token de salida (incluye "pensamiento")
  imagen: Number(process.env.PRECIO_IA_IMAGEN || 0.04), // por ilustración
  vozFrase: Number(process.env.PRECIO_IA_VOZ || 0.002), // por frase de TTS
};

const uso = { llamadas: 0, entrada: 0, salida: 0 };
const costoTexto = (u = uso) => u.entrada * PRECIOS.entrada + u.salida * PRECIOS.salida;

async function pedirJSON(prompt, { intentos = 4, temperatura = 0.6, maxTokens = 32000, modelo = MODELO } = {}) {
  // Modo Claude (GUIAS_TEXTO=claude): el texto lo escriben agentes de Claude en guias-privadas/partes/<slug>/; aquí no se llama a ninguna API
  if (process.env.GUIAS_TEXTO === 'claude') throw new Error('modo Claude: esta parte no está escrita o no pasa el control (ver guias-privadas/partes/<slug>/ y claude_brief.js)');
  if (!KEY) throw new Error('Falta GEMINI_API_KEY en .env');
  let ultimo;
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(`${BASE}/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: temperatura, responseMimeType: 'application/json', maxOutputTokens: maxTokens },
        }),
        signal: AbortSignal.timeout(300000),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt.slice(0, 200)}`);
      const d = JSON.parse(txt);
      const m = d.usageMetadata || {};
      uso.llamadas++;
      uso.entrada += m.promptTokenCount || 0;
      uso.salida += (m.candidatesTokenCount || 0) + (m.thoughtsTokenCount || 0);
      const out = (d.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
      if (!out) throw new Error(`respuesta vacía (${d.candidates?.[0]?.finishReason || 'sin motivo'})`);
      return JSON.parse(out.replace(/^```(json)?\s*|\s*```$/g, ''));
    } catch (e) {
      ultimo = e;
      console.warn(`  IA intento ${i}/${intentos}: ${e.message.slice(0, 200)}`);
      if (i < intentos) await new Promise((res) => setTimeout(res, 4000 * i));
    }
  }
  throw ultimo;
}

module.exports = { pedirJSON, uso, costoTexto, PRECIOS, MODELO };
