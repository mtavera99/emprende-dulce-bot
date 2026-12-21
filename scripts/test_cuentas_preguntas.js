// Prueba local (21-dic): no se mandan las cuentas cuando el cliente pregunta o cuenta su caso; "sí" a la muestra manda la muestra.
//   node scripts/test_cuentas_preguntas.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cuentaspreg-'));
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
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; console.log('     ', JSON.stringify(env).slice(0, 300)); } };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Motores' } } : {}) }); return env.join('\n'); };
const CUENTAS = /Estas son las cuentas/;
(async () => {
  console.log('Detectores');
  for (const x of ['¿Cómo pago?', 'Me pasa el nequi?', 'Como para comprarlos gracias', 'Pásame los datos para pagar', 'Envíame todo y yo te mando la plata por nequi'])
    check(v.esPedidoPago(x), 'pide pagar: ' + x);
  for (const x of ['Pues la verdad, el señor que me hace los papeles, él viene acá y me toma los datos, o sea, él ya sabe los datos míos y eso y apenas me trae los documentos yo de una vez le pago.'])
    check(!v.esPedidoPago(x), 'relato, no pide pagar: ' + x.slice(0, 50));
  for (const x of ['Si', 'Dale', 'O como', 'Listo'])
    check(v.aceptaDatosPago(x), 'acepta los datos: ' + x);
  for (const x of ['Y todo el plan como es', 'Cuanto vale', 'Que incluye porfa', 'Como así'])
    check(!v.aceptaDatosPago(x), 'pregunta, no acepta: ' + x);
  for (const x of ['¿Cómo pago?', 'Lo quiero, ¿cómo hago?', '¿Por nequi?', 'Buenas tardes, ¿cómo están? quiero las guías para criar gallinas', 'Si'])
    check(!v.noEsMomentoDeCuentas(x), 'sí es momento de cuentas: ' + x);
  for (const x of ['¿Y si no me llega?', 'No entiendo osea primero debo pagar y luego me lo envías?', 'Venga, le pregunto, ¿cómo así? ¿Eso hay que dentrar pagando? Yo les estoy pidiendo una asesoría', 'Yo necesito es un abogado laboral'])
    check(v.noEsMomentoDeCuentas(x), 'no es momento de cuentas: ' + x.slice(0, 50));

  console.log('Guía: "Si" a "¿Quieres ver primero una muestra gratis?"');
  const p = '573100000911';
  await t(p, '¡Hola! Quiero más información', '555666');
  let r = await t(p, 'Si');
  check(/doc Muestra/.test(r) && !CUENTAS.test(r), 'manda la muestra, no las cuentas');

  console.log('Guía: la IA pide las cuentas mientras el cliente reclama o cuenta su caso');
  IA = '[ENVIAR_DATOS_PAGO]';
  r = await t(p, 'Venga, le pregunto, ¿cómo así? ¿Eso hay que dentrar pagando? Yo les estoy pidiendo una asesoría, ustedes ya me están cobrando, explíquenme');
  check(!CUENTAS.test(r) && /no es una asesoría personalizada/.test(r), 'no salen las cuentas; se le explica qué es y se le pregunta su duda');
  r = await t(p, 'Lo quiero, ¿cómo hago?');
  check(CUENTAS.test(r), 'si quiere comprar, sí salen las cuentas');

  console.log('Sanidad: pregunta por el plan y relato largo');
  const s = '573100000912';
  IA = 'El Plan Personalizado trae el plan completo y las planillas con tus datos.';
  await t(s, '¡Hola! Quiero el plan de saneamiento para mi restaurante');
  await t(s, 'Si');
  r = await t(s, 'Restaurante varsovia');
  check(/Responde \*1\* o \*2\*/.test(r), 'muestra con precios ("Responde 1 o 2")');
  r = await t(s, 'Y todo el plan como es');
  check(!CUENTAS.test(r), '"Y todo el plan como es": responde, sin cuentas');
  r = await t(s, 'Pues la verdad, el señor que me hace los papeles, él viene acá y me toma los datos, o sea, él ya sabe los datos míos y eso y apenas me trae los documentos yo de una vez le pago.');
  check(!CUENTAS.test(r), 'relato de cómo paga hoy: sin cuentas');
  r = await t(s, '1');
  check(CUENTAS.test(r), 'elige el plan 1: salen las cuentas');

  console.log('Sanidad: "¿cómo se llenan?" manda el ejemplo ya lleno');
  for (const x of ['Un ejemplo como se llenaría', '¿Cómo lleno las planillas?', 'Me podrías explicar cómo lleno las planillas de diciembre', 'Y el plan básico como se llena', 'tiene una muestra de una planilla diligenciada?'])
    check(v.pideEjemploLleno(x), 'pide el ejemplo lleno: ' + x);
  for (const x of ['Ósea llega todo diligenciado?', 'No entiendo planillas ya diligenciadas?', 'Tienes un ejemplo', '¿Cómo pago?', 'Como llega el plan'])
    check(!v.pideEjemploLleno(x), 'no lo pide: ' + x);
  const s2 = '573100000914';
  await t(s2, '¡Hola! Quiero el plan de saneamiento para mi restaurante');
  await t(s2, 'Si');
  await t(s2, 'Restaurante varsovia');
  r = await t(s2, 'Un ejemplo como se llenaría');
  check(/doc Ejemplo_lleno_Restaurante_varsovia/.test(r) && /\$49\.900/.test(r) && /\$79\.900/.test(r) && !CUENTAS.test(r), 'llega el PDF de ejemplo con su nombre y los precios, sin cuentas');
  const pdf = require(R + 'kits').generarPdf('sanidad', { nombre: 'Restaurante varsovia', ejemplo: true });
  check(pdf.slice(0, 4).toString() === '%PDF', 'el PDF de ejemplo se genera');

  console.log(mal ? `\n${mal} mal` : '\n✔ Todo bien');
  process.exit(mal ? 1 : 0);
})();
