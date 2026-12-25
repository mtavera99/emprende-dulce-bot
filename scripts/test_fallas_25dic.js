// Fallas del 25-dic: muestra que no abre (con errores de dedo), foto con texto, "ambos" y pago en efectivo.
//   node scripts/test_fallas_25dic.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fallas25-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'lombricultura');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Lombricultura', icono: '🪱', precio: 31900, fichas: 49, keywords: 'lombricultura', metaIds: ['333444'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg']) fs.writeFileSync(path.join(G, f), 'x');
let IA = 'Claro, te cuento.', llamadasIA = 0;
const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? (llamadasIA++, { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) }) : of(u, o));
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
let env = [];
wa.sendTextMessage = async (to, t) => { env.push('txt ' + t); return {}; };
wa.sendImage = async (to, u) => { env.push('img'); return {}; };
wa.sendButtons = wa.sendInteractiveButtons = async (to, b) => { env.push('btn ' + b); return {}; };
wa.sendList = async () => { env.push('lista'); return {}; };
wa.sendDocument = async (to, u, n) => { env.push('doc ' + n); return {}; };
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) mal++; };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Lombricultura' } } : {}) }); return env.join('\n'); };
const cuentas = (r) => /Estas son las cuentas/.test(r);
const ocr = require(R + 'ocrValidator');
const foto = async (p, caption) => { env = []; await flow.handleImageMessage(p, { id: null, caption }, { buffer: Buffer.from('x'), url: '/x.jpg' }); return env.join('\n'); };
const imgs = (r) => (r.match(/^img$/gm) || []).length;
let ultimoPrompt = ''; const of2 = global.fetch; global.fetch = async (u, o) => { if (String(u).startsWith('http://fake')) ultimoPrompt = String(o && o.body); return of2(u, o); };
(async () => {
  let k = 701; const nuevo = async () => { const p = '573100000' + k; k += 2; await t(p, '¡Hola! Quiero más información', '333444'); return p; };
  // 1. No puede ver la muestra, con errores de dedo: páginas en imágenes, una sola vez
  for (const x of ['Nono ceñor. Nopude ber nada', 'Asii. Yoestube intentando. Aber siabria. Perono. Abre', 'No pude verla', 'No habre el archivo']) {
    const p = await nuevo(); await t(p, 'muestra'); const r = await t(p, x); check(imgs(r) === 3 && !cuentas(r), `"${x}": páginas en imágenes`);
  }
  // La IA le pide escribir "no me llegó": sale en imágenes de una
  let p = await nuevo(); await t(p, 'muestra'); IA = 'Te la dejé arribita en el chat 👆. Si de pronto no te aparece, escribe "no me llegó" y con gusto te ayudamos.';
  let r = await t(p, 'Quisiera la muestra, gracias'); check(imgs(r) === 3 && !/no me lleg/i.test(r), 'pide otra vez la muestra: imágenes, sin pedirle escribir la frase');
  r = await t(p, 'Quisiera la muestra, gracias'); check(imgs(r) === 0, 'las imágenes van una sola vez');
  p = await nuevo(); await t(p, 'muestra'); IA = 'Trae 49 fichas con el manejo de camas, riego y cosecha del humus. Si no ves la muestra, escribe "no me llegó".';
  r = await t(p, 'Qué temas explica'); check(imgs(r) === 0 && /camas, riego/.test(r), 'si la IA respondió algo útil, se deja esa respuesta');
  // 2. Foto con un texto: se responde a lo que cuenta
  ocr.validateReceipt = async () => ({ isValid: false, esComprobante: false });
  p = await nuevo(); IA = 'La guía explica cómo recuperar camas que se secan. ¿Quieres ver la muestra?';
  r = await foto(p, 'Yo lo necesito para arreglar esto que se me seca'); check(/recuperar camas/.test(r) && !/en qué te puedo ayudar/.test(r), 'foto con texto: responde a lo que cuenta');
  check(/se me seca/.test(ultimoPrompt) && /no puedes ver/.test(ultimoPrompt), 'la IA recibe el texto y sabe que no ve la foto');
  r = await foto(p); check(/Recibí tu imagen! 😊 Cuéntame/.test(r), 'foto sola: igual que antes');
  r = await foto(p, 'Este es el pago de la guía'); check(!/recuperar camas/.test(r), 'foto que habla de pago: no va a la IA');
  // 3. "Ambos": muestra y cuentas
  p = await nuevo(); IA = '¿Te gustaría que te comparta una muestra gratis para que la mires, o prefieres los datos de pago?'; await t(p, 'Buenas tardes, qué temas trae');
  r = await t(p, 'Ambos me sirven'); check(/doc /.test(r) && cuentas(r) && r.indexOf('doc ') < r.indexOf('Estas son las cuentas'), '"Ambos me sirven": muestra y después cuentas');
  p = await nuevo(); r = await t(p, 'Mándame la muestra y los datos de pago'); check(/doc /.test(r) && cuentas(r), '"la muestra y los datos": las dos');
  for (const [x, b] of [['Ambos', '¿Cuál producto te interesa?'], ['Ya vi la muestra y quiero los datos', ''], ['Quiero comprar', 'muestra o datos de pago']]) check(!v.pideMuestraYCuentas(x, b), 'no son las dos: ' + x);
  // 4. Pago en efectivo
  for (const x of ['Yo retiro del banco y consignó estamos en vereda', 'Hoy todo cerrado para enviar consignar', 'El dinero lo tengo en efectivo', 'Puedo pagar por corresponsal?']) {
    p = await nuevo(); r = await t(p, x); check(/corresponsal Bancolombia/.test(r) && /31\.900/.test(r) && !cuentas(r) && store.getLead(p).status === 'ESPERA_PAGO', `"${x}": cómo pagar en efectivo`);
  }
  for (const x of ['Ya le consigné por efecty', 'Cuando tenga efectivo en nequi les escribo', 'Dónde consigno', 'Mañana le consigno', 'No tengo nequi']) check(!v.pagaEnEfectivo(x), 'no es pago en efectivo: ' + x);
  p = await nuevo(); r = await t(p, 'Dónde consigno'); check(cuentas(r), '"Dónde consigno" sigue mandando las cuentas');
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
