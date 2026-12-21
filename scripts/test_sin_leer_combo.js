// Prueba local: cliente que no lee bien (pide audio o sus audios no se escuchan) y combo sin dejar el chat mudo.
//   node scripts/test_sin_leer_combo.js   (carpeta de datos temporal; no envía nada real)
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
  for (const x of ['Hola, me me puede explicar todo eso por un audio, porque lo que manda escrito no te lo entiendo muy bien', 'Si me pudieras explicarme con un audio', 'La idea es que mandes un audio',
    'yo no sé de letra', 'Mándame un video hablado', 'lo que pasa es que yo no sé escribir muy bien'])
    check(v.pideAudio(x), 'pide audio: ' + x);
  for (const x of ['Te mando un audio', 'Escucha mi audio', 'No entiendo cuál es el precio', 'Hola', 'Quiero comprar', 'Le envié una nota de voz'])
    check(!v.pideAudio(x), 'no pide audio: ' + x);

  // Caso Motores (20-dic): pide audio → antes el bot contestaba con texto y, tras un audio que no se escuchó, le pedía escribir
  const p = '573100000901';
  await t(p, '¡Hola! Quiero más información', '555666');
  let r = await t(p, 'Hola, me puede explicar todo eso por un audio, porque lo que manda escrito no lo entiendo muy bien');
  check(/Ya le avisé a una persona/.test(r) && /\[muestra,comprar\]/.test(r) && !/escrib/i.test(r), 'pide audio → aviso a una persona y botones, sin pedirle escribir');
  check(v.esperaPersona(store.getLead(p)) && store.getLead(p).prefiereAudio, 'queda el aviso "espera que le escribas"');
  r = await nota(p);
  check(!/escribes/.test(r) && r === '', 'su audio que no se escucha: no se le pide escribir ni se repiten los botones');
  check(/espera que le escribas/.test(String(await panel.render({}))), 'el panel lo muestra');
  env = []; await flow.handleButtonReply(p, 'muestra', '🎁 Ver muestra gratis');
  check(/doc Muestra/.test(env.join('\n')), 'el botón de muestra manda la muestra');

  // Otro cliente: primer audio que no se escucha → se le pide escribir una vez; el segundo ya no
  const q = '573100000902';
  await t(q, '¡Hola! Quiero más información', '555666');
  r = await nota(q);
  check(/Me la escribes/.test(r), 'primer audio que no se escucha: se le pide escribir (una vez)');
  r = await nota(q);
  check(/Ya le avisé a una persona/.test(r) && !/escribes/.test(r), 'segundo audio: aviso a una persona y botones');

  // Combo (20-dic): Sanidad + Bomberos. Antes el chat quedaba en pausa y nadie respondía
  const s = '573100000903';
  await t(s, '¡Hola! Quiero el plan de saneamiento para mi negocio de comidas rápidas');
  IA = 'No, este es solo para la Secretaría de Salud. Lo de Bomberos es otro paquete aparte, pero si quieres ambos, una persona del equipo te arma un combo con descuento por aquí.';
  r = await t(s, 'Hay incluye bombero etc');
  check(!store.isPaused(s), 'el chat no queda en pausa');
  check(/te escriben por aquí/.test(r) && /nombre de tu negocio/.test(r), 'le dice cuándo le escriben y le ofrece la muestra mientras tanto');
  check(store.getLead(s).pideCombo && v.esperaPersona(store.getLead(s)), 'aviso del combo en el panel');
  check(/quiere un combo/.test(String(await panel.render({}))), 'el panel muestra el combo');
  IA = 'Perfecto.';
  r = await t(s, 'Comidas Rápidas El Buen Sabor');
  check(/doc /.test(r), 'con el nombre del negocio le llega la planilla de regalo');
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
