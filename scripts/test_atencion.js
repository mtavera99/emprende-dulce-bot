// Prueba local: aviso "espera que le escribas", muestra en imágenes, contra entrega, bajas y comprobante de tarjeta.
//   node scripts/test_atencion.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'aten-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'jugos-naturales');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Jugos Naturales para Vender', icono: '🥤', precio: 31900, fichas: 49, keywords: 'jugos naturales', metaIds: ['111222'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg']) fs.writeFileSync(path.join(G, f), 'x');
let IA = '';
const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) } : of(u, o));
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
let env = [];
wa.sendTextMessage = async (to, t) => { env.push('txt ' + t); return {}; };
wa.sendImage = async (to, u) => { env.push('img ' + u.split('/').pop()); return {}; };
wa.sendButtons = wa.sendInteractiveButtons = async (to, b) => { env.push('btn ' + b); return {}; };
wa.sendList = async () => { env.push('lista'); return {}; };
wa.sendDocument = async (to, u, n) => { env.push('doc ' + n); return {}; };
wa.markAsRead = async () => {}; wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), seg = require(R + 'seguimiento'), panel = require(R + 'panel');
let ok = 0, mal = 0;
const c = (n, x) => { if (x) ok++; else { mal++; console.log('❌', n, env); } };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Jugos' } } : {}) }); return env.join('\n'); };
(async () => {
  for (const x of ['Una persona de nuestro equipo revisa este chat y te responderá por aquí', 'Un asesor revisa tu caso y te escribe en un momento.', 'ya le dejé la alerta prioritaria a una persona del equipo para que te responda', 'En un momento una persona del equipo te escribe por aquí para ayudarte.']) c('promete: ' + x, v.prometePersona(x));
  for (const x of ['Si llegas a tener problemas, una persona del equipo te ayuda por aquí', 'Aprenderás a revisar el equipo de sonido paso a paso', 'una persona del equipo te arma un combo y te escribe', 'La Secretaría de Salud revisa el plan', '¿Te paso los datos de pago?']) c('no promete: ' + x, !v.prometePersona(x));

  // Caso Jugos: no abre → imágenes de una; la segunda vez, una persona
  const p = '573100000711';
  await t(p, '¡Hola! Quiero más información', '111222'); await t(p, 'muestra');
  let r = await t(p, 'NO ME ABRIO EL ARCHIVO');
  c('no abre → 3 imágenes', (r.match(/img vista/g) || []).length === 3 && /en imágenes/.test(r) && !/doc /.test(r));
  r = await t(p, 'NO ME ABRE EL ARCHIVO');
  c('otra vez → persona', /Un asesor revisa tu caso/.test(r) && v.esperaPersona(store.getLead(p)));
  let html = String(await panel.render({}));
  c('panel avisa', /espera que le escribas/.test(html) && /🙋 Espera que le escribas/.test(html));
  c('chat muestra el aviso', /Al responderle se quita/.test(String(require(R + 'panel-chat').renderChat(p))));
  // Chat que tomó el operador (en pausa) y el cliente contestó: también avisa
  const pq = '573100000741'; await t(pq, 'Hola quiero info', '111222');
  store.agregarMensaje(pq, { from: 'operador', text: 'Cuéntenos su duda', type: 'text' }); store.setPaused(pq, true); store.marcarAtendido(pq, true);
  c('sin respuesta aún: sin aviso', !new RegExp(`${pq} espera`).test(String(await panel.render({}))));
  await t(pq, 'Quiero saber si trae ají de maní');
  c('contestó en pausa: avisa', new RegExp(`${pq} espera`).test(String(await panel.render({}))));
  c('no es "no reenvié"', !v.esNoVeMuestra('No reenvié mil veces lo mismo'));
  const p2 = '573100000713';
  await t(p2, 'Hola quiero info', '111222'); await t(p2, 'muestra');
  c('no me llegó → PDF', /doc /.test(await t(p2, 'no me llegó')));
  c('reenviarlo → imágenes', /vista1/.test(await t(p2, 'PODRIAS REENVIARLO')));
  const p3 = '573100000715';
  await t(p3, 'Hola quiero info', '111222'); await t(p3, 'muestra');
  c('en imágenes', /vista1/.test(await t(p3, 'Y LA MUESTRA ME LA PUEDEN ENVIAR EN IMAGENES ?')));

  // 20-dic: pide que no le manden mensajes o va a bloquear → se despide y no le llega nada más
  for (const x of ['No me llamen más, no me manden mensajes ni nada. No me llamen nunca más, lo voy a borrar de mi WhatsApp.', 'No me mandan letra no. Lo voy a a bloquear, chao', 'No más No llame más. Ni mensajes nada, chao.', 'Chao. Lo bloqueo', 'No me manden más mensajes', 'los voy a bloquear', 'Te voy a bloquear', 'dejen de mandarme mensajes', 'no quiero más mensajes']) c('no contacto: ' + x, v.esRechazo(x) === 'fuerte');
  for (const x of ['¿Por qué no me mandan la guía?', 'No me mandaron el archivo', 'No me llegó', 'no manden nada porque necesito el audio', 'Ya lo pagué, no me envíe más mensajes automáticos', 'No me mande el PDF todavía, mañana pago', 'el banco me bloqueó la cuenta', 'quiero hacer bloques', 'voy a reportar el pago', 'no me llame, escríbame por aquí']) c('sí atender: ' + x, !v.pideNoContacto(x));
  for (const x of ['Te pido una disculpa, no te volveré a escribir.', 'Tranquila, ya mismo dejamos de escribirte.']) c('promete no escribir: ' + x, v.prometeNoEscribir(x));
  const pn = '573100000751'; await t(pn, '¡Hola! Quiero más información', '111222');
  const rn = await t(pn, 'No me manden mensajes, lo voy a bloquear');
  c('se despide sin muestra ni cuentas', env.length === 1 && /no te escribo más/.test(rn) && store.getLead(pn).optOut === true);
  store.obtenerConversacion(pn).ultimoDelCliente = Date.now() - 3 * 3600e3; env = []; await seg.ejecutarSeguimientos();
  c('sin seguimientos después', !store.obtenerCandidatosSeguimiento().some((x) => x.phone === pn));
  c('"gracias" no lo reactiva', !(await t(pn, 'Gracias')) && store.getLead(pn).optOut === true);
  c('si vuelve a pedir la guía, se le atiende', /./.test(await t(pn, 'muestra')) && !store.getLead(pn).optOut);

  // Pide una persona → aviso, sin seguimientos hasta que el operador responda
  const p4 = '573100000717';
  await t(p4, 'Hola quiero info', '111222');
  IA = 'Soy Sofía, la asistente virtual, pero una persona de nuestro equipo revisa este chat y te responderá por aquí muy pronto.';
  await t(p4, 'deseo hablar con alguien');
  c('aviso por IA', v.esperaPersona(store.getLead(p4)));
  const conv = store.obtenerConversacion(p4); conv.ultimoDelCliente = Date.now() - 40 * 60000; conv.ultimoDelBot = conv.ultimoDelCliente + 1000;
  env = []; await seg.ejecutarSeguimientos(); c('sin seguimiento mientras espera', !env.length);
  store.saveLead(p4, { pidePersona: null });
  env = []; await seg.ejecutarSeguimientos(); c('con seguimiento al resolver', env.length > 0);

  // Contra entrega
  const p5 = '573100000719';
  await t(p5, 'Hola quiero info', '111222');
  c('contra entrega', /digital en PDF/.test(await t(p5, 'Contra entrega en Barranquilla.. Que vale.')));
  c('contraentrega junto', /digital en PDF/.test(await t(p5, '¿manejan contraentrega?')));

  // Baja
  const p6 = '573100000721';
  await t(p6, 'Hola quiero info', '111222');
  await t(p6, 'No jodan.'); c('no jodan → baja', store.getLead(p6).optOut === true);
  const p7 = '573100000723';
  await t(p7, 'Hola quiero info', '111222'); IA = 'Te pido disculpas. No te escribo más; que tengas un buen día.';
  await t(p7, 'qué falta de seriedad tan grande'); c('IA se despide → baja', store.getLead(p7).optOut === true);

  // Tarjeta: link con aviso; con comprobante en revisión, "Ok" no vuelve a pedir la captura
  const p8 = '573100000725';
  await t(p8, 'Hola quiero info', '111222'); await t(p8, 'quiero comprar, pásame los datos');
  c('tarjeta avisa revisión', /confirmamos a mano/.test(await t(p8, 'Tarjeta')));
  store.crearPedido(p8, { producto: 'guias', amount: 31900, status: 'PENDIENTE' });
  store.saveLead(p8, { step: 'DATOS_PAGO_ENVIADOS' });
  r = await t(p8, 'Ok.'); c('Ok con comprobante', /Ya tengo tu comprobante/.test(r) && !v.esperaPersona(store.getLead(p8)));
  c('no repite', !(await t(p8, 'Ok')));

  // 20-dic: la IA promete la muestra en presente → sale el PDF de verdad
  const dice = (s) => v.iaDiceQueEnvio(s);
  c('"ya te dejo la muestra" = la envía', dice('¡Con gusto! 😊 Ya te dejo la muestra por este chat, para que veas cómo está hecha. Si te gusta, te cuento cómo conseguir la completa por $31.900.'));
  c('"te comparto la muestra" = la envía', dice('¡De una! Te comparto la muestra gratis en PDF. ¿Te gustaría verla ya mismo?'));
  c('una condición no cuenta', !dice('Si quieres, te dejo la muestra por aquí.') && !dice('Escribe MUESTRA y te mando la muestra gratis.') && !dice('¿Te envío la muestra gratis?') && !dice('Cuando quieras te mando la muestra.'));
  c('las cuentas no son la muestra', !dice('Listo, te paso los datos de pago. Con la muestra ya viste cómo es.'));
  const p9 = '573100000727';
  await t(p9, 'Hola quiero info', '111222'); store.saveLead(p9, { muestraEnviada: false, step: 'SEGUIMIENTO_1' });
  IA = '¡Con gusto! Ya te dejo la muestra por este chat con la portada y las primeras fichas. Si te gusta, te cuento más.';
  r = await t(p9, 'bueno le argadesc'); c('llega la muestra real', /Ahí tienes la muestra/.test(r) && store.getLead(p9).muestraEnviada === true);

  // 20-dic: "sí" a una pregunta de contenido → la responde la IA, no las cuentas
  const pc = (s) => !!v.preguntaDeContenido(s);
  c('preguntas de contenido', pc('Es material educativo. ¿Quieres que te cuente qué trae cada unidad?') && pc('¿Te gustaría saber qué temas incluye esa?') && pc('¿Te quedó alguna duda sobre la guía?'));
  c('preguntas de compra o muestra no', !pc('¿La quieres completa?') && !pc('¿La quieres?') && !pc('¿Te paso los datos de pago?') && !pc('¿Quieres que te cuente más? ¿Te paso los datos de pago?') && !pc('¿Te gustaría ver la muestra gratis?') && !pc('¿Te gustaría tener la guía completa?') && !pc('¿Te animas con el pack completo por los $8.000?'));
  const p10 = '573100000729';
  await t(p10, 'Hola quiero info', '111222'); IA = 'Te lleva paso a paso. ¿Quieres que te cuente qué trae cada unidad?';
  await t(p10, 'necesito quien me guíe bien'); IA = 'Son 7 unidades: la primera arranca desde cero. ¿La quieres completa?';
  r = await t(p10, 'Sii'); c('"Sii" → cuenta qué trae', /7 unidades/.test(r) && !/Nequi/.test(r));
  r = await t(p10, 'Sí'); c('"Sí" a "¿la quieres completa?" → cuentas', /Nequi/.test(r));
  console.log(`${ok} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
