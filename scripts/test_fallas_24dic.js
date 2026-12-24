// Fallas del 24-dic: "Ok" de despedida que mandaba las cuentas, "no me abre Nequi" y "quiero ver una página".
//   node scripts/test_fallas_24dic.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fallas24-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'lombricultura');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Lombricultura', icono: '🪱', precio: 31900, fichas: 49, keywords: 'lombricultura', metaIds: ['333444'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x');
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
(async () => {
  // Números impares: los pares ya reciben la muestra en el primer mensaje (prueba del 16-dic)
  let k = 901; const nuevo = async () => { const p = '573100000' + k; k += 2; await t(p, '¡Hola! Quiero más información', '333444'); return p; };
  // 1. "Ok" o "Vale" después de una despedida o de "no pague todavía": silencio, sin cuentas
  for (const [bot, x] of [['¡Qué bueno! 🙌 Entonces aquí lo espero cuando retome su estudio. Que disfrute mucho las fiestas 🎄', 'Vale.🙏👍💪'],
    ['Si es indispensable, no pague todavía; una persona del equipo revisa este chat y le confirma por aquí 🙌', 'Ok'],
    ['¡Tranquilo, no te preocupes! Por aquí quedo súper pendiente, me escribes cuando puedas 😊', 'Bueno señor'],
    ['Recuerda que te queda en $24.900 pago único cuando la quieras. Quedo súper pendiente.', 'dale']]) {
    const p = await nuevo(); IA = '¿Te gustaría tener la guía completa por $31.900? ¿Te paso los datos de pago?'; await t(p, 'Qué temas trae la guía');
    IA = bot; await t(p, 'Tengo muchas cosas en este momento'); const r = await t(p, x);
    check(!cuentas(r) && r === '', `"${x}" después de una despedida: sin cuentas (${r.slice(0, 40)})`);
  }
  // Un sí de verdad sigue recibiendo las cuentas
  for (const [bot, x] of [['La guía trae 49 fichas por $31.900. ¿Te paso los datos de pago?', 'Ok'], ['¡Qué bueno! Quedo pendiente. ¿Te paso los datos de pago?', 'Vale'], ['Quedo pendiente cuando quieras 🙌', 'Si, la quiero'], ['Quedo pendiente cuando quieras 🙌', 'Pásame la cuenta']]) {
    const p = await nuevo(); IA = bot; await t(p, 'Qué temas trae la guía'); const r = await t(p, x);
    check(cuentas(r), `"${x}" a "${bot.slice(0, 45)}": manda las cuentas`);
  }
  // 2. "No me abre neki"
  const a = await nuevo(); await t(a, 'muestra'); await t(a, 'Quiero comprar');
  let r = await t(a, 'Regaleme un momento \nNo me abre neki');
  check(/Bre-B/.test(r) && /PSE/.test(r) && !/img|páginas en imágenes/.test(r), '"No me abre neki" recibe otras formas de pago, no la muestra');
  for (const x of ['Está caído nequi', 'nequi no me deja', 'Tengo bloqueado el daviplata']) check(v.esFallaMedioPago(x), 'falla del medio: ' + x);
  for (const x of ['en el momento no tengo dinero en nequi', 'No me abre el archivo', 'Ya pagué por nequi', 'Pago por Nequi', 'No me abre el pdf']) check(!v.esFallaMedioPago(x), 'no es falla del medio: ' + x);
  check(v.esPedidoTarjeta('No tengo neky'), '"No tengo neky" ofrece tarjeta');
  // 3. "Si quiero ver una pagina" manda la muestra
  for (const x of ['Si quiero ver una pagina', 'Envieme una parte del contenido para leer']) { r = await t(await nuevo(), x); check(/doc/.test(r), `"${x}" manda la muestra`); }
  const b = await nuevo(); IA = 'La muestra gratis en PDF trae la portada y las primeras fichas. Si no te aparece aquí, escribe *MUESTRA*.';
  r = await t(b, 'Cómo está explicado'); check(/doc/.test(r), 'si la IA cree que ya la envió, sale de verdad');
  for (const x of ['Cuántas páginas tiene', 'Pensé que me la enviaran en hojas gracias']) check(!v.esPedidoMuestra(x), 'no pide la muestra: ' + x);
  // 4. Dijo "pago mañana", pagó y dio las gracias: no se le vuelve a pedir el comprobante
  const c = await nuevo(); await t(c, 'Quiero comprar'); await t(c, 'Te pago mañana');
  r = await t(c, 'Listo gracias'); check(!/cuentas para tu/.test(r) && !!store.getLead(c).pagoPospuesto, 'sin pagar, "Listo gracias" no reenvía las cuentas y sigue en pausa');
  IA = '¡Con gusto! Que disfrutes tu guía 🙌';
  await flow.enviarEntregaProducto(c, store.getSettings());
  for (const x of ['Listo don Manuel muchas gracias.', 'Ok', 'Gracias']) { r = await t(c, x); check(r !== '' && !/comprobante|cuentas/.test(r), `ya pagó y dice "${x}": ${r.slice(0, 70)}`); }
  check(!store.obtenerCandidatosSeguimiento().some((z) => z.phone === c), 'ya pagó: sin seguimientos');
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
