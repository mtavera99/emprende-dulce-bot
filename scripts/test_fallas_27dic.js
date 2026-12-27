// Fallas del 27-dic: plan ya acordado, pregunta tomada como nombre, "todos los cursos" y "las dos cosas".
//   node scripts/test_fallas_27dic.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fallas27-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba'; process.env.WHOP_METODOS_MX = 'oxxo,spei';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const guia = (slug, d) => { const G = path.join(process.env.DATA_DIR, 'guias', slug); fs.mkdirSync(G, { recursive: true }); fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '📘', precio: 31900, fichas: 49, ...d })); for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg']) fs.writeFileSync(path.join(G, f), 'x'); };
guia('arepas-negocio', { titulo: 'Producción de Arepas y Masas Comerciales' }); guia('empanadas-negocio', { titulo: 'Empanadas para Vender: Masa, Rellenos y Costos' });
guia('frenos-de-aire', { titulo: 'Frenos de Aire en Camiones y Buses: Guía Práctica' }); guia('aire-inverter', { titulo: 'Aire acondicionado inverter: instalación' }); guia('guia-rara', { titulo: 'Relojería: Reparación' });
guia('apicultura-mx', { titulo: 'Apicultura en México: colmenas', pais: 'MX', base: 'apicultura', mxn: 149, mxnDescuento: 119, metaIds: ['12'] });
let IA = 'Claro, te cuento.'; const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) } : of(u, o));
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService');
let env = []; const envio = (f) => async (...a) => { env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => 'txt ' + t); wa.sendImage = envio(() => 'img'); wa.sendAudio = envio(() => 'audio');
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b); wa.sendList = envio(() => 'lista'); wa.sendDocument = envio((to, u, n) => 'doc ' + n);
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), temas = require(R + 'guias/temas');
flow.enviarLinkGuiaIntl = async (p) => { env.push('LINK WHOP'); };
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) mal++; };
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_type: 'ad', source_id: ref } } : {}) }); return env.join('\n'); };
let k = 101; const kit = (d = {}, msgs = []) => { const p = '573120000' + k++; store.saveLead(p, { producto: 'sanidad', productoFijado: true, step: 'MUESTRA_ENVIADA', muestraEnviada: true, pitchPendiente: false, status: 'INTERESADO', ...d }); for (const [de, x] of msgs) store.agregarMensaje(p, { from: de, text: x, type: 'text' }); return p; };
(async () => {
  console.log('1. Plan ya acordado');
  const LL = 'Para eso tenemos el Plan Llave en Mano ($79.900), con las planillas de 4 meses. ¿Te gustaría llevar este plan?';
  let p = kit({ plan: 'personalizado', precioOfrecido: 34900, precioProducto: 'sanidad' }, [['bot', LL], ['cliente', 'Yo le envío los datos']]);
  let r = await t(p, 'Páseme el número de cuenta para consignar'); check(/79\.900/.test(r) && /Llave en Mano/.test(r) && !/34\.900/.test(r), 'quedaron en el de 79.900: cuentas por 79.900');
  check(store.getLead(p).plan === 'llave', 'el plan queda guardado');
  p = kit({}, [['cliente', 'lo que quedamos en 79 es de que me lo haga'], ['bot', '¡Buenas tardes! Sí señor.']]); r = await t(p, 'a qué cuenta le consigno'); check(/79\.900/.test(r) && !/49\.900/.test(r), '"quedamos en 79": cuentas de ese plan');
  p = kit({}, [['bot', LL], ['cliente', 'Está muy caro']]); r = await t(p, 'a qué número le pago'); check(/49\.900/.test(r), 'dijo que era caro: no se le impone el Llave en Mano');
  p = kit({}, [['bot', LL], ['cliente', 'ok']]); r = await t(p, 'Quiero el personalizado'); check(/49\.900/.test(r) && !/79\.900/.test(r), 'si después elige el otro, manda el que eligió');
  p = kit({}, [['bot', '📋 *Plan Personalizado*: *$49.900*\n🔑 *Plan Llave en Mano*: *$79.900*\nResponde *1* o *2*']]); r = await t(p, 'a qué número le pago'); check(/49\.900/.test(r) && /79\.900/.test(r), 'solo vio la lista: se le muestran los dos');
  check(v.planAcordado([{ from: 'bot', text: LL }, { from: 'bot', text: '¡Listo! Estas son las cuentas para tu transferencia de *$34.900* (Plan Personalizado)' }], 'sanidad') === null, 'ya recibió unas cuentas: no se cambia solo');
  check(v.planAcordado([{ from: 'bot', text: LL }, { from: 'bot', text: '[SEGUIMIENTO 3/4] Hoy: Personalizado $34.900 y Llave en Mano $59.900' }], 'sanidad').valor === 59900, 'si después se le ofreció menos, vale el precio menor');
  check(v.planAcordado([{ from: 'cliente', text: 'le pago con llave de 79 años' }], 'sanidad') === null && v.planAcordado([{ from: 'bot', text: LL }], 'guias') === null, 'llave Bre-B y guías: nada');

  console.log('2. Pregunta tomada como nombre');
  p = kit({ step: 'ESPERA_DATOS_MUESTRA', muestraEnviada: false }, [['bot', 'Escríbeme el nombre de tu negocio']]);
  r = await t(p, 'Hay esplican como llenar eso o como es'); check(/^doc /m.test(r) && /Así se llenan/.test(r) && !/Hay.esplican/.test(r) && /nombre de tu negocio/.test(r), 'recibe el ejemplo lleno y se le pide el nombre');
  r = await t(p, 'Restaurante El Ejemplo'); check(/El.Ejemplo/.test(r), 'luego su nombre sí arma la planilla');
  for (const x of ['Me explican cómo es', 'como se llena eso', 'Expliqueme por favor']) check(!v.pareceNombreNegocio(x), `"${x}" no es un nombre`);
  for (const x of ['Donde Dora', 'Que chimba burger', 'Restaurante Llano Lindo', 'Como en casa']) check(v.pareceNombreNegocio(x), `"${x}" sí es un nombre`);

  console.log('3. Todos los cursos');
  p = '573130000001'; await t(p, '¡Hola! Quiero más información'); r = await t(p, 'Puedes mandar todos los cursos qe tengas');
  check(/Arepas/.test(r) && /Empanadas/.test(r) && /Relojería/.test(r) && !/México/.test(r), 'recibe la lista completa de Colombia');
  check(!store.isPaused(p) && store.getLead(p).esperaProducto, 'el bot sigue activo esperando cuál elige');
  r = await t(p, 'Empanadas'); check(store.getLead(p).guia === 'empanadas-negocio' && /Empanadas para Vender/.test(r), 'elige "Empanadas" y le llega esa guía');
  p = '573130000002'; await t(p, 'Hola'); r = await t(p, 'Del anuncio no recuerdo'); check(/todas nuestras guías/.test(r), '"no recuerdo": también recibe la lista');
  r = await t(p, 'frenos de aire'); check(store.getLead(p).guia === 'frenos-de-aire', '"frenos de aire" no va a aire acondicionado');
  check(!temas.pideCatalogo('Quiero la guía') && !temas.pideCatalogo('¡Hola! Quiero más información') && !temas.pideCatalogo('el curso trae todos los planos'), 'frases normales no la piden');

  console.log('4. Las dos cosas');
  p = '5215510000099'; await t(p, '¡Hola! Quiero más información', '12');
  store.agregarMensaje(p, { from: 'bot', text: '¿Te gustaría aprovecharla de una vez por los $149 pesos o prefieres revisar primero la muestra gratis?', type: 'text' });
  r = await t(p, 'Las dos cosass'); check(/^doc Muestra/m.test(r) && /LINK WHOP/.test(r), 'México: salen la muestra y el link');
  check(!v.pideMuestraYCuentas('los dos', '¿La quieres para uno o para los dos hijos?'), 'sin muestra en la pregunta: no aplica');
  check(v.pideMuestraYCuentas('Ambas', '¿Prefieres una muestra gratis o te paso los datos de pago?'), 'Colombia sigue igual');
  console.log(mal ? `\n❌ ${mal} mal` : '\n✅ todo bien'); process.exit(mal ? 1 : 0);
})();
