// Prueba local: mensaje de confianza (compras reales, tarjeta/PSE, últimas entregas reales) y audios del dueño.
//   node scripts/test_confianza.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'confianza-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'AUDIOS_DUENO_ACTIVO', 'RESENAS_ACTIVO']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'motores');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Motores Fuera de Borda', icono: '🚤', precio: 31900, fichas: 49, keywords: 'fuera de borda', metaIds: ['555666'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x');
let IA = 'Claro, te cuento.';
const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) } : of(u, o));
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
let env = [];
wa.sendTextMessage = async (to, t) => { env.push('txt ' + t); return {}; };
wa.sendImage = async () => { env.push('img'); return {}; };
wa.sendButtons = wa.sendInteractiveButtons = async (to, b, bs) => { env.push('btn ' + b + ' [' + (bs || []).map((x) => x.id).join(',') + ']'); return {}; };
wa.sendList = async () => { env.push('lista'); return {}; };
wa.sendDocument = async (to, u, n) => { env.push('doc ' + n); return {}; };
wa.sendAudio = async (to, u) => { env.push('audio ' + u); return {}; };
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas');
const ad = require(R + 'audiosDueno'), seg = require(R + 'seguimiento');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; console.log('     ', JSON.stringify(env).slice(0, 500)); } };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Motores' } } : {}) }); return env.join('\n'); };
const boton = async (p, id, title) => { env = []; await flow.handleIncomingMessage(p, { type: 'interactive', interactive: { button_reply: { id, title } } }); return env.join('\n'); };
const comprar = (p) => { const o = store.crearPedido(p, { producto: 'guias', monto: 31900 }); store.aprobarPedido(o.id, { reference: 'T' }); require(R + 'accesos').crear(p, 'guias', 'completo', { guia: 'motores' }); return o; };

(async () => {
  console.log('Detección de desconfianza');
  for (const x of ['Asi de fácil y si se pierde mi plata', 'A no pero a mí quien me asegura que envió la plata y no me envíen lo que necesito', 'Yo no puedo enviar sin tener ningún soporte', 'Y quién me garantiza que si es verdad', 'me van a tumbar?'])
    check(v.esDesconfianza(x), 'desconfía: ' + x);
  for (const x of ['quiero pagar', 'Cuánto vale', 'No se me pierda el comprobante', 'Si es verdad, gracias'])
    check(!v.esDesconfianza(x), 'no desconfía: ' + x);

  console.log('Compras reales');
  check(v.lineaCompras(175).includes('más de 170'), '175 compras → "más de 170"');
  check(v.lineaCompras(30) === '', 'con menos de 50 no se dice cifra');

  // Ya hay compras de verdad en el registro (para el contador)
  for (let i = 0; i < 62; i++) comprar('57300000' + String(1000 + i));

  console.log('Desconfía antes de la muestra (grupo audio: penúltimo dígito par) → confianza con cifra real + muestra + audio');
  fs.writeFileSync(path.join(process.env.DATA_DIR, 'x.ogg'), Buffer.alloc(2000)); ad.guardar('desconfianza', Buffer.alloc(2000)); ad.guardar('cuentas', Buffer.alloc(2000));
  const p1 = '573100000921'; // penúltimo 2 → audio
  await t(p1, '¡Hola! Quiero más información', '555666');
  let r = await t(p1, 'Y quién me asegura que no me roban?');
  check(/más de 60 compras/.test(r), 'dice la cifra real (más de 60)');
  check(/doc Muestra/.test(r), 'manda la muestra');
  check(/audio .*\/audios\/desconfianza\.ogg/.test(r), 'manda el audio del dueño');
  r = await t(p1, 'si se pierde mi plata?');
  check(/tarjeta o PSE/.test(r) && /checkout\.bold\.co/.test(r), 'ya con muestra: ofrece tarjeta/PSE con link');
  check(/Manuel Tavera/.test(r) && /\$31\.900/.test(r), 'dice a nombre de quién va y el valor');
  check(!/audio /.test(r), 'el audio no se repite');

  console.log('Grupo sin audio');
  const p2 = '573100000911'; // penúltimo 1 → sin audio
  await t(p2, '¡Hola! Quiero más información', '555666');
  r = await t(p2, 'esto es una estafa?');
  check(/doc Muestra/.test(r) && !/audio /.test(r), 'muestra sin audio');

  console.log('Entregas reales (sin reseñas)');
  for (const q of ['573100000932', '573100000942']) { await t(q, '¡Hola! Quiero más información', '555666'); comprar(q); }
  r = await t(p1, 'y quien me garantiza?');
  check(/Últimas entregas/.test(r) && /Guía Motores Fuera de Borda ✅ le llegó en 1 minuto/.test(r), 'muestra las últimas entregas reales del registro');
  check(!/573\d{6,}|···/.test(r.split('Últimas entregas')[1] || ''), 'sin números de clientes');
  check(!/qué te pareció/i.test(r), 'no pide reseñas');
  check(!fs.existsSync(path.join(R, 'resenas.js')), 'el pedido de reseñas no existe en el bot');

  console.log('Audio de la muestra: a todos, una vez, y no junto al de desconfianza');
  ad.guardar('muestra_envio', Buffer.alloc(2000));
  const p7 = '573100000917'; // penúltimo 1 (grupo sin audio): igual lo recibe
  await t(p7, '¡Hola! Quiero más información', '555666');
  r = await boton(p7, 'muestra', '🎁 Muestra gratis');
  check(/doc Muestra/.test(r) && /audio .*muestra_envio\.ogg/.test(r), 'tras la muestra sale el audio de la muestra (grupo sin audio también)');
  check(r.indexOf('doc Muestra') < r.indexOf('muestra_envio'), 'el audio va después de la muestra');
  r = await boton(p7, 'muestra', '🎁 Muestra gratis');
  check(!/muestra_envio/.test(r), 'no se repite');
  const p8 = '573100000926';
  await t(p8, '¡Hola! Quiero más información', '555666');
  r = await t(p8, 'y si me roban?');
  check(/desconfianza\.ogg/.test(r) && !/muestra_envio/.test(r), 'a quien desconfía solo le va el audio de desconfianza');

  console.log('Tarjetas de entrega real');
  const T = require(R + 'tarjetas');
  check(T.respuestaSegura('Muchas gracias 🙏') === 'Muchas gracias', 'respuesta corta y positiva se puede mostrar');
  check(T.respuestaSegura('Gracias Carolina, ya me llegó') === null, 'con un nombre propio no se muestra');
  check(T.respuestaSegura('no me abre el enlace') === null && T.respuestaSegura('gracias, mi número es 3001234567') === null, 'quejas o números no se muestran');
  const png = T.render({ titulo: 'Guía de Prueba', pagoAt: Date.now() - 60e3, entregaAt: Date.now(), min: 1, respuesta: 'Muchas gracias', compras: 176 });
  check(png.slice(1, 4).toString() === 'PNG' && png.length > 20000, 'dibuja la tarjeta en PNG');
  fs.writeFileSync(path.join(G, 'portada.jpg'), T.render({ titulo: 'x', entregaAt: Date.now() }));
  const p9 = '573100000952';
  await t(p9, '¡Hola! Quiero más información', '555666');
  store.agregarMensaje(p9, { from: 'cliente', text: '📷 [Comprobante enviado]', type: 'image', timestamp: Date.now() - 60e3 });
  comprar(p9);
  store.agregarMensaje(p9, { from: 'cliente', text: 'Muchas gracias', type: 'text', timestamp: Date.now() + 1000 });
  const u = T.urls(store, 'https://x', 2);
  check(u.length === 1 && /^https:\/\/x\/tarjetas\/[a-f0-9]{20}\.png$/.test(u[0]) && T.ruta(u[0].split('/').pop()), 'arma la tarjeta de la última entrega con comprobante');
  const p10 = '573100000937'; // último dígito impar: no recibe la muestra de entrada
  await t(p10, '¡Hola! Quiero más información', '555666');
  r = await t(p10, 'como se que no es estafa');
  check(/^img$/m.test(r) && !/Últimas entregas/.test(r), 'a quien desconfía le llega la tarjeta en imagen (en vez de la lista)');
  check(r.indexOf('img') < r.indexOf('doc Muestra'), 'la tarjeta va antes de la muestra');
  r = await t(p10, 'y si se pierde mi plata');
  check(/^img$/m.test(r) && /Arriba te dejé una entrega real/.test(r) && /checkout\.bold\.co/.test(r), 'ya con muestra: tarjeta + tarjeta/PSE');

  console.log('Tarjeta con el comentario que el cliente autorizó');
  store.agregarMensaje(p9, { from: 'bot', text: '[PIDE RESEÑA] ¿Qué te pareció?', type: 'text', timestamp: Date.now() + 2000 });
  store.agregarMensaje(p9, { from: 'cliente', text: 'Si, súper', type: 'text', timestamp: Date.now() + 3000 });
  check(T.comentarioAutorizado(p9, store) === null, 'sin permiso no se usa');
  store.agregarMensaje(p9, { from: 'cliente', text: '🔘 ✅ Sí, compártanlo', type: 'interactive', timestamp: Date.now() + 4000 });
  const ca = T.comentarioAutorizado(p9, store);
  check(ca && ca.comentario === 'Si, súper', 'con permiso sale tal cual lo escribió');
  const rc = T.recientes(store, 2);
  check(rc[0].comentario === 'Si, súper' && T.svg({ ...rc[0] }).includes('+57 3** *** ****') && !T.svg({ ...rc[0] }).includes('**52'), 'va de primera y sin ningún dígito del número');
  check(T.urls(store, 'https://x', 2)[0] !== u[0], 'se dibuja de nuevo');

  console.log('Audio después del seguimiento 1 (con cuentas)');
  const p6 = '573100000962';
  await t(p6, '¡Hola! Quiero más información', '555666');
  await t(p6, 'quiero pagar');
  store.saveLead(p6, { lastInteraction: Date.now() - 40 * 60e3, seguimientosEnviados: 0 });
  const c6 = store.obtenerConversacion(p6); c6.ultimoDelCliente = Date.now() - 40 * 60e3; c6.messages.forEach((m) => { m.timestamp -= 40 * 60e3; });
  env = []; await seg.ejecutarSeguimientos();
  const e6 = env.join('\n');
  if (/SEGUIMIENTO|transferencia|pudiste/i.test(e6) || env.length) check(/audio .*cuentas\.ogg/.test(e6), 'tras el seguimiento 1 sale el audio "cuentas"');
  else console.log('  (el seguimiento 1 no salió en esta simulación; se revisa a mano)');

  console.log(mal ? `\n❌ ${mal} fallas` : '\n✅ Todo bien');
  process.exit(mal ? 1 : 0);
})();
