// 27-dic: (1) quien solo saludó y recibió la muestra ya no recibe el mensaje de los 15 min; (2) preguntar el formato no es pedir un audio.
//   node scripts/test_fallas_27dic_c.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sinleer-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'motores');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Motores Fuera de Borda', icono: '🚤', precio: 31900, fichas: 49, keywords: 'fuera de borda', metaIds: ['555666'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x');
let IA = 'Claro, te cuento.';
const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) } : of(u, o));
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService'), audio = require(R + 'audioService');
let env = [];
wa.sendTextMessage = async (to, t) => { env.push('txt ' + t); return {}; };
wa.sendImage = async () => { env.push('img'); return {}; };
wa.sendButtons = wa.sendInteractiveButtons = async (to, b, bs) => { env.push('btn ' + b + ' [' + (bs || []).map((x) => x.id).join(',') + ']'); return {}; };
wa.sendList = async () => { env.push('lista'); return {}; };
wa.sendDocument = async (to, u, n) => { env.push('doc ' + n); return {}; };
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'audio/ogg' });
audio.transcribe = async () => ({ ok: false, inaudible: true });
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), panel = require(R + 'panel');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; console.log('     ', JSON.stringify(env).slice(0, 400)); } };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Motores' } } : {}) }); return env.join('\n'); };
const nota = async (p) => { env = []; await flow.handleIncomingMessage(p, { type: 'audio', audio: { id: 'a1' } }); return env.join('\n'); };
(async () => {
  const AUDIO = 'Hola, hermano, te hago una pregunta. Quiero aprender a reparar eso porque el técnico me queda muy lejos. Esto que tú estás vendiendo, ¿eso viene con solamente en PDF, viene en audios, explicaciones, videos o qué? Cuéntame.';
  for (const x of [AUDIO, '¿Viene en video o en audio?', 'La guía es física?', 'Es un libro físico o es un PDF?', '¿Eso trae videos?', 'Pero es en video', '¿Me puedes decir si viene en audio?'])
    check(v.preguntaFormato(x) && !v.pideAudio(x), 'pregunta el formato: ' + x.slice(0, 60));
  for (const x of ['¿Me puede explicar por un audio?', 'Mándame un audio', 'Me explicas en un audio qué es lo que trae', 'Explíqueme en audio si es en PDF', 'La idea es que mandes un audio'])
    check(!v.preguntaFormato(x) && v.pideAudio(x), 'sigue pidiendo audio: ' + x);
  // Caso Acordeones: ya tenía las cuentas y preguntó el formato por nota de voz
  const p = '573100000931';
  await t(p, '¡Hola! Quiero más información', '555666');
  await t(p, 'Quiero comprar');
  audio.transcribe = async () => ({ ok: true, text: AUDIO, texto: AUDIO });
  IA = 'Es una guía en PDF, no trae videos ni audios.';
  const r = await nota(p);
  check(/no trae videos/.test(r) && !/Ya le avisé/.test(r), 'el audio con la pregunta lo responde la IA, sin prometer otro audio');
  check(!(store.getLead(p) || {}).pidePersona && !(store.getLead(p) || {}).prefiereAudio, 'no deja aviso a una persona');
  // Rescate de los 15 minutos
  const seg = require(R + 'seguimiento'), real = Date.now;
  const arma = (q, n, tipo) => {
    store.saveLead(q, { producto: 'guias', guia: 'motores', muestraEnviada: true, rescate: { tipo, at: real(), enviado: false } });
    for (let i = 0; i < n; i++) store.agregarMensaje(q, { from: 'cliente', text: 'Hola', timestamp: real() - 1000 });
  };
  arma('573100000932', 1, 'muestra'); arma('573100000933', 2, 'muestra'); arma('573100000934', 1, 'datos');
  const por = {}; const de = wa.sendTextMessage; wa.sendTextMessage = async (to, x) => { (por[to] = por[to] || []).push(x); return {}; };
  Date.now = () => real() + 16 * 60e3; await seg.ejecutarRescate15(Date.now()); await seg.ejecutarRescate15(Date.now()); 
  check(!por['573100000932'] && store.getLead('573100000932').rescate.omitido, 'solo saludó: no recibe el de los 15 min');
  check((por['573100000933'] || []).length === 1, 'quien conversó y vio la muestra lo sigue recibiendo, una vez');
  check((por['573100000934'] || []).length === 1, 'el de las cuentas no cambia');
  Date.now = () => real() + 26 * 60e3;
  check(store.obtenerCandidatosSeguimiento().some((c) => c.phone === '573100000932' && c.paso === 1), 'a los 25 min sí le llega el seguimiento 1');
  Date.now = real; wa.sendTextMessage = de;
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
