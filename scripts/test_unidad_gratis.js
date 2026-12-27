// 27-dic: quien no quiere pagar por adelantado recibe una unidad completa gratis (una vez) y nunca las cuentas.
//   node scripts/test_unidad_gratis.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'unidad-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba'; process.env.WHOP_METODOS_MX = 'oxxo,spei';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const U = ['Primera', 'Segunda', 'Relleno de prueba', 'Cuarta', 'Quinta', 'Sexta', 'Séptima'];
const guia = (slug, d, sin) => { const G = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(G, { recursive: true }); fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🥟', precio: 31900, paginas: 60, fichas: 49, unidades: U, ...d })); for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg', ...(sin ? [] : ['unidad.pdf'])]) fs.writeFileSync(path.join(G, f), 'x'); };
guia('empanadas-negocio', { titulo: 'Empanadas para Vender', metaIds: ['11'] }); guia('sin-unidad', { titulo: 'Relojería práctica', metaIds: ['13'] }, true);
guia('apicultura-mx', { titulo: 'Apicultura en México', pais: 'MX', base: 'apicultura', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
global.fetch = ((of) => async (u, o) => (String(u).startsWith('http://fake') ? { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Claro, te cuento.' }] }, finishReason: 'STOP' }] }) } : of(u, o)))(global.fetch);
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const envio = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => 'txt ' + t); wa.sendImage = envio(() => 'img'); wa.sendAudio = envio(() => 'audio');
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b); wa.sendList = envio(() => 'lista'); wa.sendDocument = envio((to, u, n) => 'doc ' + n + ' ' + u);
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), seg = require(R + 'seguimiento'), intl = require(R + 'internacional');
flow.enviarLinkGuiaIntl = async () => { env.push('LINK WHOP'); };
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) { mal++; console.log(env.join('\n').slice(0, 900)); } };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_type: 'ad', source_id: ref } } : {}) }); return env.join('\n'); };
const CU = /Estas son las cuentas|LINK WHOP/;
(async () => {
  console.log('1. Detección');
  for (const x of ['No envío dinero adelantado', '¿Es contra entrega?', 'Primero mándame la guía y luego le pago', 'Pago cuando me llegue', 'Plata adelantada no', 'Si la envía se la pago', 'Mándela primero', 'primero debo pagar?', 'Me la manda y yo le consigno', 'Sinber no sepude lo ponen a perder', 'Sin ver no compro', 'No pago nada sin verlo', 'A primero pago .. jajaja y no los vuelvo a ver'])
    check(v.pideRecibirPrimero(x), `"${x}"`);
  for (const x of ['Mándame la cuenta y te pago', 'Primero envíame la muestra', 'Gracias por adelantado', 'Más adelante', 'Pago cuando llegue a la casa', 'Primero quiero ver', 'Cuando me llegaría', '¿Hacen envíos físicos?', 'Envíame los datos y pago ya', 'Quiero la guía', 'Ya pagué, mándame la guía', '¿Cuánto cobro de anticipo?', 'no puedo ver el pdf', 'No se puede ver', 'Sin ver la muestra no sé'])
    check(!v.pideRecibirPrimero(x), `"${x}" no cuenta`);
  console.log('2. Guía en Colombia');
  let p = '573140000001'; await t(p, 'Hola', '11'); let r = await t(p, 'No envío dinero adelantado');
  check(/doc Unidad gratis - Relleno de prueba\.pdf \S+\/guias\/empanadas-negocio\/unidad\.pdf/.test(r) && /No me pagues todavía/.test(r) && /31\.900/.test(r) && !CU.test(r), 'recibe la unidad y no las cuentas');
  r = await t(p, 'Ok gracias'); check(!CU.test(r), '"Ok gracias" no trae las cuentas');
  r = await t(p, 'Ok'); check(!CU.test(r), '"Ok" no trae las cuentas');
  r = await t(p, 'Pero yo pago contra entrega'); check(!/^doc/m.test(r) && /aquí arriba/.test(r) && !CU.test(r), 'segunda vez: no se repite el PDF');
  const s1 = v.textoSeguimiento(1, 'guias', 31900, store.getLead(p)); check(/¿Te sirvió\?/.test(s1) && /Relleno de prueba/.test(s1) && !/muestra|transferencia/.test(s1), 'el seguimiento pregunta si le sirvió');
  store.agregarMensaje(p, { from: 'bot', text: `[SEGUIMIENTO 1/4] ${s1}`, type: 'text' }); r = await t(p, 'Sí'); check(/Estas son las cuentas/.test(r) && /31\.900/.test(r), '"sí" al seguimiento: ahí van las cuentas');
  check(/transferencia/.test(v.textoSeguimiento(1, 'guias', 31900, store.getLead(p))), 'con las cuentas enviadas, el seguimiento normal');
  p = '573140000002'; await t(p, 'Hola', '11'); await t(p, 'Mándela primero y yo le pago'); r = await t(p, 'la quiero'); check(/Estas son las cuentas/.test(r), '"la quiero": cuentas');
  p = '573140000003'; await t(p, 'Hola', '11'); store.saveLead(p, { seguimientosEnviados: 4 }); await t(p, 'no pago por adelantado');
  env = []; await seg.ejecutarRescate15(Date.now() + 20 * 60e3); check(!env.some((x) => /¿Te sirvió/.test(x)), 'a los 20 minutos todavía no pregunta');
  env = []; await seg.ejecutarRescate15(Date.now() + 50 * 60e3); check(env.filter((x) => /¿Te sirvió/.test(x)).length === 1, 'ya sin seguimientos: pregunta una vez a los ~45 min');
  env = []; await seg.ejecutarRescate15(Date.now() + 60 * 60e3); check(!env.some((x) => /¿Te sirvió/.test(x)), 'no la repite');
  p = '573140000006'; await t(p, 'Hola', '11'); await t(p, 'Primero deme la prueba'); await t(p, 'no me ha llegado nada'); store.saveLead(p, { status: 'ESPERA_PAGO' });
  r = await t(p, 'Sinber no sepude lo ponen a perder'); check(/unidad\.pdf/.test(r) && !CU.test(r), 'después de reenviar la muestra: unidad, no "ya te la mandé"');
  fs.writeFileSync(path.join(process.env.DATA_DIR, 'guias', 'empanadas-negocio', 'unidad5.pdf'), 'x');
  p = '573140000007'; await t(p, 'Hola', '11'); store.saveLead(p, { unidadN: 5, unidadGuia: 'empanadas-negocio' }); env = []; await flow.enviarUnidadGratis(p); r = env.join('\n');
  check(/Unidad gratis - Quinta\.pdf \S+\/unidad5\.pdf/.test(r) && /\*Quinta\* completa/.test(r), 'a mano: otra unidad escogida');
  console.log('3. Sin unidad, kits y México');
  p = '573140000004'; await t(p, 'Hola', '13'); r = await t(p, 'No envío dinero adelantado'); check(!CU.test(r) && r.length > 50, 'guía sin unidad: confianza, no cuentas');
  p = '573140000005'; store.saveLead(p, { producto: 'sanidad', productoFijado: true, step: 'MUESTRA_ENVIADA', muestraEnviada: true, pitchPendiente: false, status: 'INTERESADO' }); store.agregarMensaje(p, { from: 'bot', text: '¿Te paso los datos de pago?', type: 'text' });
  r = await t(p, 'yo no pago por adelantado'); check(!CU.test(r) && !/unidad/.test(r) && /Te entiendo/.test(r), 'Sanidad: confianza, sin unidad ni cuentas');
  p = '5215510000078'; await t(p, 'Hola', '12'); await t(p, 'Haber la muestra'); r = await t(p, 'A primero pago .. jajaja jajaja y no los vuelvo a ver'); check(/unidad\.pdf/.test(r) && /149/.test(r) && !CU.test(r), 'México: "primero pago y no los vuelvo a ver" recibe la unidad');
  p = '5215510000077'; await t(p, 'Hola', '12'); r = await t(p, '¿Es contra entrega?'); check(/unidad\.pdf/.test(r) && /149/.test(r) && !CU.test(r) && !/31\.900/.test(r), 'México: unidad con precio en pesos mexicanos');
  r = await t(p, 'Ok'); check(!CU.test(r), 'México: "Ok" no manda el link');
  r = await t(p, 'La quiero'); check(/LINK WHOP/.test(r), 'México: "la quiero" manda el link');
  check(/¿Te sirvió\?/.test(intl.textoSeguimientoGuia(1, require(R + 'guias/catalogo').get('apicultura-mx'), store.getLead(p), p)), 'México: seguimiento de la unidad');
  console.log(mal ? `\n❌ ${mal} mal` : '\n✅ todo bien'); process.exit(mal ? 1 : 0);
})();
