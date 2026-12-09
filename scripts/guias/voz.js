// Voz en off por frases con Gemini TTS + tiempos de cada palabra (para subtítulos animados).
//   GEMINI_API_KEY=... node scripts/guias/voz.js <slug>
// Lee "frases" de guias-privadas/salida/<slug>/reel/reel.json y escribe en esa carpeta:
//   voz_norm.wav (todas las frases seguidas) y tiempos.json ([{ frase, ini, fin, palabras: [{ p, ini, fin }] }])
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const slug = process.argv[2];
const KEY = process.env.GEMINI_API_KEY;
// Con ELEVENLABS_API_KEY la voz sale de ElevenLabs (ELEVENLABS_VOICE_ID opcional); si no, de Gemini TTS
const ELEVEN = process.env.ELEVENLABS_API_KEY;
// Con VOZ_LOCAL=<voz de macOS> (ej. Paulina) la voz sale del comando `say` del Mac, sin API (respaldo si no hay créditos)
const LOCAL = process.env.VOZ_LOCAL;
if (!slug || !(KEY || ELEVEN || LOCAL)) { console.error('Uso: GEMINI_API_KEY=... (o ELEVENLABS_API_KEY=...) node scripts/guias/voz.js <slug> [--variante x]'); process.exit(1); }
// --variante <nombre>: otra versión del reel en reel/<nombre>/ (mismo producto, otro ángulo)
const vi = process.argv.indexOf('--variante');
const VAR = vi > -1 ? process.argv[vi + 1] : '';
const dir = path.join(__dirname, '../../guias-privadas/salida', slug, 'reel', VAR);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8'));
const MODELO = cfg.modeloVoz || 'gemini-3.8-flash-tts';
const VOZ = cfg.voz_nombre || 'Kore';
// Sin instrucción de estilo: con ella el modelo a veces la lee en voz alta
const ESTILO = cfg.estiloVoz || '';
const PAUSA = cfg.pausa || 0.12;
const ff = (a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

const RECORTE = 'silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse';
async function ttsEleven(texto, out) {
  const voz = cfg.vozEleven || process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';
  for (let i = 1; i <= 3; i++) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'xi-api-key': ELEVEN },
      body: JSON.stringify({ text: texto, model_id: cfg.modeloEleven || 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3 } }),
    });
    if (r.ok) {
      const crudo = out + '.mp3';
      fs.writeFileSync(crudo, Buffer.from(await r.arrayBuffer()));
      ff(['-i', crudo, '-af', RECORTE, '-ar', '44100', '-ac', '1', out]);
      fs.unlinkSync(crudo);
      return;
    }
    console.log(`  intento ${i}: ${r.status} ${(await r.text()).slice(0, 160)}`);
    await new Promise((res) => setTimeout(res, 3000 * i));
  }
  throw new Error('ElevenLabs sin audio: ' + texto);
}

function ttsLocal(texto, out) {
  const aiff = out + '.aiff';
  execFileSync('say', ['-v', LOCAL, '-r', String(process.env.VOZ_LOCAL_VELOCIDAD || 185), '-o', aiff, texto]);
  ff(['-i', aiff, '-af', RECORTE, '-ar', '44100', '-ac', '1', out]);
  fs.unlinkSync(aiff);
}

async function tts(texto, out) {
  if (LOCAL) return ttsLocal(texto, out);
  if (ELEVEN) return ttsEleven(texto, out);
  for (let i = 1; i <= 3; i++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: ESTILO ? `${ESTILO}: ${texto}` : texto}] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOZ } } } } }),
    });
    const j = await r.json();
    const parte = r.ok && (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData);
    if (parte) {
      const buf = Buffer.from(parte.inlineData.data, 'base64');
      const crudo = out + '.raw';
      fs.writeFileSync(crudo, buf);
      // Puede venir como WAV o como PCM 24 kHz; se recorta el silencio de los extremos
      const entrada = buf.slice(0, 4).toString() === 'RIFF' ? ['-i', crudo] : ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', crudo];
      ff([...entrada, '-af', 'silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse', '-ar', '44100', '-ac', '1', out]);
      fs.unlinkSync(crudo);
      // Si dura mucho más de lo normal (~0,45 s por palabra) es que leyó también la instrucción: se repite
      const max = texto.split(/\s+/).length * 0.5 + 1;
      if (dur(out) > max && i < 3) { console.log(`  intento ${i}: ${dur(out).toFixed(1)} s, demasiado largo; repito`); continue; }
      return;
    }
    console.log(`  intento ${i}: ${JSON.stringify(j).slice(0, 160)}`);
    await new Promise((res) => setTimeout(res, 3000 * i));
  }
  throw new Error('TTS sin audio: ' + texto);
}

// Peso de cada palabra ≈ sílabas (grupos de vocales) + pausa si termina en coma/punto
const peso = (w) => Math.max(1, (w.toLowerCase().match(/[aeiouáéíóúü]+/g) || []).length) + (/[,.:;?!]$/.test(w) ? 0.8 : 0);

(async () => {
  const tiempos = [];
  const partes = [];
  let t = 0;
  for (const [i, frase] of cfg.frases.entries()) {
    const f = path.join(dir, `frase_${i + 1}.wav`);
    await tts(frase, f);
    const d = dur(f);
    const palabras = frase.split(/\s+/).filter(Boolean);
    const total = palabras.reduce((n, w) => n + peso(w), 0);
    let ini = t;
    const ps = palabras.map((w) => { const dd = d * peso(w) / total; const o = { p: w, ini: +ini.toFixed(3), fin: +(ini + dd).toFixed(3) }; ini += dd; return o; });
    tiempos.push({ frase, ini: +t.toFixed(3), fin: +(t + d).toFixed(3), palabras: ps });
    partes.push(f);
    t += d + PAUSA;
    console.log(`frase ${i + 1}: ${d.toFixed(2)} s — ${frase}`);
  }
  // Une las frases con una pausa corta y normaliza el volumen
  const sil = path.join(dir, 'pausa.wav');
  ff(['-f', 'lavfi', '-i', `anullsrc=r=44100:cl=mono`, '-t', String(PAUSA), sil]);
  const lista = path.join(dir, 'lista.txt');
  fs.writeFileSync(lista, partes.flatMap((p, i) => [`file '${p}'`, ...(i < partes.length - 1 ? [`file '${sil}'`] : [])]).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', lista, '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '44100', path.join(dir, 'voz_norm.wav')]);
  fs.writeFileSync(path.join(dir, 'tiempos.json'), JSON.stringify(tiempos, null, 1));
  console.log(`Voz: ${t.toFixed(2)} s`);
})().catch((e) => { console.error(e.message); process.exit(1); });
