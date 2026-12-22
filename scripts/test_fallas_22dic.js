// Fallas del 22-dic (preguntas tomadas como nombre, comillas, diferencia entre planes, llave Bre-B, reintentos): node scripts/test_fallas_22dic.js
// Sin Meta ni Gemini; usa una carpeta de datos temporal.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u, c) => { enviados.push({ to, tipo: 'imagen', t: u.split('/').pop() + (c ? ' | ' + c : '') }); return {}; };
wa.sendButtons = async (to, body, botones) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + botones.map((b) => b.id + ':' + b.title).join(' | ') + ']', botones }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u, url: u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const seg = require(R + 'seguimiento');
const kits = require(R + 'kits');
const metaCapi = require(R + 'metaCapi');

let fallos = 0;
function check(cond, msg) { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) fallos++; }
function log(phone, quien, out) {
  console.log(`\n[${phone.slice(-4)}] CLIENTE: ${quien}`);
  out.forEach((e) => console.log(`   → ${e.tipo}: ${e.t.replace(/\n+/g, ' ⏎ ').slice(0, 170)}`));
}
async function txt(phone, body, referral) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'text', text: { body }, ...(referral ? { referral } : {}) });
  const out = enviados.slice(n); log(phone, body, out); return out;
}
async function boton(phone, id, title) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title } } });
  const out = enviados.slice(n); log(phone, '🔘 ' + title, out); return out;
}
const todo = (o) => o.map((e) => e.t).join(' \n ');


(async () => {
  const V = require(R + 'ventas');
  // La IA se simula: responde lo que diga `ia`
  let ia = 'Respuesta de la IA.'; let caidas = 0, llamadas = 0;
  global.fetch = async (u) => {
    llamadas++;
    if (caidas > 0) { caidas--; throw new TypeError('fetch failed'); }
    if (/generateContent/.test(u)) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: ia }] }, finishReason: 'STOP' }] }), { status: 200 });
    if (/archivo/.test(u)) return new Response(Buffer.from('audio'), { status: 200 });
    return new Response(JSON.stringify({ url: 'https://x/archivo', mime_type: 'audio/ogg' }), { status: 200 });
  };
  process.env.GEMINI_API_KEY = 'prueba';
  const empezar = async (p) => { await txt(p, 'Hola, quiero el plan de saneamiento para mi restaurante'); return boton(p, 'muestra', '🎁 Sí, la quiero'); };
  const esCuentas = (o) => /Estas son las cuentas/.test(todo(o)), hayDoc = (o) => o.some((e) => e.tipo === 'doc');

  const A = '573100000201'; await empezar(A);
  let o = await txt(A, 'Como es el pago');
  check(!hayDoc(o), '"Como es el pago" no genera planilla'); check(esCuentas(o), '"Como es el pago" recibe las cuentas');

  let k = 210;
  for (const t of ['El precio', 'Que precio tiene', 'Cuanto salen las dos cosas', 'Y lo puede vender a mi cliente', 'Listo gracias ya te envio la informacion', 'Costo']) {
    const p = '573100000' + (k++); await empezar(p); ia = 'Con gusto te explico.'; o = await txt(p, t);
    check(!hayDoc(o) && o.length > 0 && !/leer bien/.test(todo(o)), `"${t}" no es un nombre y recibe respuesta`);
  }
  for (const [t, nombre] of [['"LE MIE DELIZIE "', 'LE MIE DELIZIE'], ['Es un pequeño emprendimiento café y hojaldres gourmet "LE MIE DELIZIE "', 'LE MIE DELIZIE'], ['“Santo Grill”', 'Santo Grill'],
    ['Donde la Nena', 'Donde la Nena'], ['Que chimba burguer', 'Que chimba burguer'], ['El precio de las carnes', 'El precio de las carnes'], ['Restaurante Donde Dora', 'Restaurante Donde Dora']]) {
    const p = '573100000' + (k++); await empezar(p); o = await txt(p, t);
    check(hayDoc(o) && todo(o).includes(`*${nombre}*`), `${t} → planilla de ${nombre}`);
  }

  const B = '573100000240'; await empezar(B); await txt(B, 'Santo Grill');
  ia = 'El Personalizado lo llenas tú y el Llave en Mano ya viene armado por 4 meses. [ENVIAR_DATOS_PAGO]';
  for (const t of ['Buenos días cuál es la diferencia en el plan personalizado y el plan en mano me puedes explicar gracias', 'Que es la llave', 'Me explicas porfa el plan llave', 'Que es plan personalizado y plan llave en mano']) {
    o = await txt(B, t); check(!esCuentas(o) && /lo llenas tú/.test(todo(o)), `"${t.slice(0, 45)}" recibe la explicación, no las cuentas`);
  }
  check(!store.getLead(B).plan, 'preguntar no deja un plan elegido');
  ia = 'Claro que sí.'; o = await txt(B, 'Lo intenté con llave y sale esa imagen');
  check(store.getLead(B).plan !== 'llave', '"con llave" (Bre-B) no elige el plan de 79.900');
  o = await txt(B, 'Me interesa el plan llave en mano'); check(esCuentas(o) && /79\.900/.test(todo(o)), 'elegir el Llave en Mano sigue mandando las cuentas');
  const C = '573100000241'; await empezar(C); await txt(C, 'Santo Grill'); o = await txt(C, '1');
  check(esCuentas(o) && /49\.900/.test(todo(o)), '"1" sigue eligiendo el Personalizado');

  // La muestra ya se envió y la IA la menciona dentro de una respuesta útil
  const D = '573100000242'; await empezar(D); await txt(D, 'Santo Grill');
  ia = 'Sí, es un PDF que se descarga y queda guardado en tu celular para verlo sin internet. Ya te envié la muestra.';
  o = await txt(D, 'Trabajo en una finca, me interesa saber si lo puedo descargar');
  check(/queda guardado/.test(todo(o)) && /más arriba/.test(todo(o)) && !hayDoc(o), 'conserva la respuesta útil y recuerda dónde está la muestra');

  // Videos: un solo aviso
  const n0 = enviados.length;
  for (let i = 0; i < 3; i++) await flow.handleIncomingMessage(D, { type: 'video', video: { id: 'v' + i } });
  check(enviados.length - n0 === 1 && /video/.test(enviados[enviados.length - 1].t), 'tres videos reciben un solo aviso');

  // Cortes de red de un segundo
  process.env.META_ACCESS_TOKEN = 'x'; process.env.META_PHONE_NUMBER_ID = '1'; caidas = 1;
  const media = await wa.downloadMedia('m1').catch(() => null);
  check(media && media.buffer.length === 5, 'la descarga se repite si se cae la red una vez');
  caidas = 9; const n1 = llamadas; const mal = await wa.downloadMedia('m2').then(() => false, () => true);
  check(mal && llamadas - n1 === 3, 'si la red sigue caída, para a los 3 intentos'); caidas = 0;

  console.log(fallos ? `\n✘ ${fallos} fallas` : '\n✔ Todo bien'); process.exit(fallos ? 1 : 0);
})();
