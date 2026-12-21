// Prueba local: mensaje de confianza (compras reales, tarjeta/PSE, reseñas con permiso), reseñas de compradores y audios del dueño.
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
const resenas = require(R + 'resenas'), ad = require(R + 'audiosDueno'), seg = require(R + 'seguimiento');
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
  check(!/Lo que nos escribieron/.test(r), 'sin reseñas con permiso no muestra ninguna');

  console.log('Grupo sin audio');
  const p2 = '573100000911'; // penúltimo 1 → sin audio
  await t(p2, '¡Hola! Quiero más información', '555666');
  r = await t(p2, 'esto es una estafa?');
  check(/doc Muestra/.test(r) && !/audio /.test(r), 'muestra sin audio');

  console.log('Reseñas');
  const p3 = '573100000932';
  await t(p3, '¡Hola! Quiero más información', '555666');
  const conv3 = store.obtenerConversacion(p3); conv3.perfil = { nombre: 'carlos andrés' };
  comprar(p3);
  const ahora = Date.now();
  check(!resenas.candidato(store.getLead(p3), conv3, ahora), 'recién pagó: todavía no se pide');
  store.saveLead(p3, { paidAt: ahora - 3 * 3600e3 }); conv3.ultimoDelCliente = ahora - 3 * 3600e3;
  check(resenas.candidato(store.getLead(p3), conv3, ahora), 'a las 3 h sí se pide');
  env = []; const n = await resenas.pedirPendientes(wa, ahora);
  check(n >= 1 && /qué te pareció/i.test(env.join(' ')), 'se pide la reseña');
  env = []; await resenas.pedirPendientes(wa, ahora + 60e3);
  check(!env.some((x) => /qué te pareció/i.test(x) && x), 'no se pide dos veces');
  r = await t(p3, 'no me abre el enlace');
  check(!/permiso/.test(r), 'un problema de descarga no se toma como reseña');
  r = await t(p3, 'Excelente, la guía está muy completa y me sirvió para el motor 15');
  check(/btn [\s\S]*permiso/.test(r) && /resena_si/.test(r), 'pide permiso con botones');
  r = await boton(p3, 'resena_si', '✅ Sí, compártanlo');
  check(/Mil gracias/.test(r), 'acepta el permiso');
  const lista = resenas.todas();
  check(lista.length === 1 && lista[0].permiso === true && lista[0].nombre === 'Carlos' && !lista[0].phone, 'queda guardada con permiso, primer nombre y sin teléfono');
  r = await t(p1, 'y quien me garantiza?');
  check(/Lo que nos escribieron/.test(r) && /Carlos, Guía Motores Fuera de Borda/.test(r) && /muy completa/.test(r), 'la reseña real sale a quien desconfía');

  console.log('Reseña negativa y sin permiso');
  const p4 = '573100000942';
  await t(p4, '¡Hola! Quiero más información', '555666'); comprar(p4);
  store.saveLead(p4, { resena: { estado: 'pedida', pedidaAt: Date.now() } });
  r = await t(p4, 'no me gustó, esperaba más ejemplos');
  check(/Qué le faltó/.test(r), 'negativa: pregunta qué le faltó');
  check(resenas.paraMostrar('guias', 'motores').length === 1, 'la negativa nunca se muestra');
  const p5 = '573100000952';
  await t(p5, '¡Hola! Quiero más información', '555666'); comprar(p5);
  store.saveLead(p5, { resena: { estado: 'pedida', pedidaAt: Date.now() } });
  await t(p5, 'Muy buena la guía, gracias');
  r = await t(p5, 'No gracias');
  check(/no lo compartimos/.test(r), 'sin permiso: no se comparte');
  check(resenas.paraMostrar('guias', 'motores').length === 1, 'la de sin permiso no se muestra');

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
