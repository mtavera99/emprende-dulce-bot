// Prueba local: quien dice que paga después no recibe seguimientos, aunque luego responda "Ok" o "Gracias".
//   node scripts/test_pago_pospuesto.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pospuesto-'));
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
const sale = (p, horas) => { const real = Date.now; const t0 = real(); for (let m = 5; m <= horas * 60; m += 5) { Date.now = () => t0 + m * 60e3; if (store.obtenerCandidatosSeguimiento().some((x) => x.phone === p)) { Date.now = real; return m; } } Date.now = real; return 0; };
(async () => {
  // Frases reales del 19 y 20-dic
  for (const x of ['Por nequi puedo pagar mañana', 'Té escribo mañana', 'Mañana', 'Hoy no', 'Mas adelante', 'Ok .Mañana a primera hora estoy en la montaña',
    'Ya me llego la muestra, deseo tomarlo la proxima semana', 'Por el momento no tengo el recurso,pero ya tengo su contacto cuando la tenga le escribo.',
    'Deme una espera mientras me pagan para hacerle el envío feliz día.', 'Estoy lejos de área urbana', 'Mañana le consigno', 'Ahora no puedo', 'el lunes te confirmo'])
    check(v.esPagoPospuesto(x), 'paga después: ' + x);
  for (const x of ['¿Mañana me llega?', 'Ya pagué', 'Pago y luego me llega el link', 'Quiero pagar', 'Hola', 'Me interesa', 'Si', 'Cuánto vale', 'Te mando el comprobante', 'No me llegó la muestra'])
    check(!v.esPagoPospuesto(x), 'no es pago después: ' + x);
  for (const x of ['Ok', 'Gracias', 'Listo don Manuel feliz tarde.', 'Atento', 'Gracias, aso quedamos', 'Ok gracias', '👍', 'Mil gracias', 'De acuerdo'])
    check(v.esAcuse(x), 'cortesía: ' + x);
  for (const x of ['Si', 'Quiero pagar', '¿Ok?', 'Ok y cuánto vale', 'Mándame la muestra', 'Ya transferí'])
    check(!v.esAcuse(x), 'no es solo cortesía: ' + x);

  // Caso Lombricultura (20-dic): cuentas → "pago mañana" → "Gracias" → antes a los 26 min "¿pudiste hacer la transferencia?"
  const p = '573100000801';
  await t(p, '¡Hola! Quiero más información', '333444');
  await t(p, 'Donde se paga?');
  let r = await t(p, 'Por nequi puedo pagar mañana');
  check(/Te guardo el precio/.test(r) && store.getLead(p).pagoPospuesto, 'guarda el precio y la pausa');
  const n0 = llamadasIA;
  r = await t(p, 'Gracias');
  check(r === '' && llamadasIA === n0, '"Gracias" no recibe otro mensaje ni pasa por la IA');
  check(!sale(p, 23), 'ningún seguimiento en las 23 h siguientes');
  r = await t(p, 'Ok');
  check(r === '' && !sale(p, 23), '"Ok" tampoco reactiva los seguimientos');
  // Si después escribe algo de verdad, el bot vuelve a atenderlo normal
  IA = 'Es un libro en PDF.';
  r = await t(p, '¿Es a color?');
  check(/PDF/.test(r) && sale(p, 23) > 0, 'una pregunta nueva vuelve a la conversación normal');

  // Caso Guadua (19-dic): "Mañana le consigno" y luego "Listo don Manuel feliz tarde."
  const q = '573100000802';
  await t(q, '¡Hola! Quiero más información', '333444');
  await t(q, 'Donde se paga?');
  r = await t(q, 'Mañana le consigno');
  check(/Te guardo el precio/.test(r), '"Mañana le consigno" guarda el precio');
  r = await t(q, 'Listo don Manuel feliz tarde.');
  check(r === '' && !sale(q, 23), '"Listo don Manuel feliz tarde." no reactiva nada');
  // El recordatorio acordado sí sale (una vez)
  const pp = store.getLead(q).pagoPospuesto;
  check(pp.recordarAt && pp.recordarAt > Date.now(), 'queda el recordatorio de mañana');

  // 23-dic: espera que le paguen → no se le mandan seguimientos
  for (const x of ['Estoy esperando la platica, que caiga la platica.', 'estoy interesado pero estoy esperando el pago amigo', 'Estoy esperando la quincena', 'Estoy esperando que me paguen'])
    check(v.esPagoPospuesto(x), 'paga después: ' + x);
  for (const x of ['Estoy esperando la guía', 'Ya hice el pago, estoy esperando el enlace', 'Que caiga bien en el celular'])
    check(!v.esPagoPospuesto(x), 'no es pago después: ' + x);
  const e = '573100000803';
  await t(e, '¡Hola! Quiero más información', '333444');
  await t(e, 'estoy interesado pero estoy esperando el pago amigo');
  r = await t(e, 'Listo');
  check(!/Nequi/.test(r) && !sale(e, 23), '"Listo" después de "estoy esperando el pago" no manda cuentas ni seguimientos');

  // 26-dic: "mañana le hago la consignación" → "Sí estoy interesada" → antes: cuentas otra vez, "¿pudiste hacer la transferencia?" y link de tarjeta
  const seg = require(R + 'seguimiento');
  const en = async (ms, f) => { const real = Date.now; Date.now = () => ms; env = []; try { await f(); } finally { Date.now = real; } return env.join('\n'); };
  const nuevo = async (tel) => { await t(tel, '¡Hola! Quiero más información', '333444'); await t(tel, 'Donde se paga?'); return t(tel, 'Buenas noches mañana en la mañana le hago la consignación vale gracias.'); };
  let k = 20;
  for (const x of ['Sí estoy interesada', 'Me interesa', 'Si claro', 'Si la quiero']) {
    const m = '5731000009' + (k++); await nuevo(m); r = await t(m, x);
    check(!/Nequi/.test(r) && !sale(m, 23) && store.getLead(m).pagoPospuesto.recordarAt, `"${x}": sin cuentas ni seguimientos, sigue el recordatorio`);
    check(!(await en(Date.now() + 20 * 60e3, () => seg.ejecutarRescate15())), `"${x}": sin "¿pudiste hacer la transferencia?"`);
  }
  const m1 = '573100000930'; await nuevo(m1);
  r = await t(m1, 'Yo le hago las transferencia mañana hoy no puedo no tengo nequi.');
  check(/Te guardo el precio/.test(r) && /corresponsal/.test(r) && !/bold/i.test(r), '"mañana, no tengo Nequi": guarda el precio y explica cómo pagar sin Nequi');
  check(store.getLead(m1).pagoPospuesto.recordarAt > Date.now() + 3600e3, 'el recordatorio queda para mañana, no para hoy');
  for (const l of store.getAllLeads()) if (l.phone !== m1 && l.pagoPospuesto) store.saveLead(l.phone, { pagoPospuesto: { ...l.pagoPospuesto, enviado: true } }); // solo este cliente
  r = await en(store.getLead(m1).pagoPospuesto.recordarAt + 60e3, () => seg.ejecutarRecordatorioPago());
  check(/Como quedamos/.test(r) && env.length === 1, 'mañana le llega un solo recordatorio');
  // Escribió otra vez "mañana" después de la pausa (caso ya guardado): igual recibe el recordatorio
  const m5 = '573100000934'; await nuevo(m5); const l5 = store.getLead(m5).pagoPospuesto; store.saveLead(m5, { pagoPospuesto: { ...l5, at: l5.at - 60e3 } });
  check(!sale(m5, 12), 'si repite "mañana", ningún seguimiento');
  r = await en(l5.recordarAt + 60e3, () => seg.ejecutarRecordatorioPago()); check(/Como quedamos/.test(r), 'si repite "mañana", también le llega');
  const m2 = '573100000931'; await nuevo(m2);
  r = await t(m2, 'Me regala el número de cuenta por favor'); check(/Nequi/.test(r), 'si pide el número, se le manda');
  check(!(await en(Date.now() + 20 * 60e3, () => seg.ejecutarRescate15())) && !sale(m2, 20), 'y tampoco se le insiste después');
  const m3 = '573100000932'; await nuevo(m3);
  r = await t(m3, 'Puedo pagar con tarjeta?'); check(/tarjeta o PSE aquí/.test(r), 'si pide tarjeta, recibe el link');
  const m4 = '573100000933'; await t(m4, '¡Hola! Quiero más información', '333444');
  r = await t(m4, 'No tengo nequi'); check(/tarjeta o PSE aquí/.test(r), '"no tengo Nequi" sin aplazar: link de tarjeta como antes');

  // 23-dic: pregunta dentro del primer mensaje → presentación y además la respuesta
  IA = 'La guía no incluye el esquemático de un equipo específico.';
  let n1 = llamadasIA;
  r = await t('573100000804', '¡Hola! Me gustaría conseguir más información sobre esto.,,,, tiene esquemático incluido????', '333444');
  check(/Lombricultura/.test(r) && /esquemático de un equipo/.test(r) && llamadasIA === n1 + 1, 'presenta la guía y responde la pregunta del primer mensaje');
  for (const [j, x] of ['¡Hola! Quiero más información', '¿Qué incluye exactamente?', '¿Cómo puedo comprarlo ahora mismo?', '¡Hola! Quiero más información cuanto vale', 'Hello! Can I get more info on this?', '¡Hola! Quiero más información y como es'].entries()) {
    n1 = llamadasIA; r = await t('57310000081' + j, x, '333444');
    check(/Lombricultura/.test(r) && llamadasIA === n1, 'solo la presentación: ' + x);
  }
  console.log(mal ? `❌ ${mal} mal` : '✅ todo bien'); process.exit(mal ? 1 : 0);
})();
