// 25-dic noche: droguería que llega por Sanidad, "Yo quiero" a la muestra y despedida mientras se espera el nombre del negocio.
//   node scripts/test_drogueria_despedida.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'drog-'));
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
const t = async (p, b, ref) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b }, ...(ref ? { referral: { source_id: ref, headline: 'Plan de Saneamiento' } } : {}) }); return env.join('\n'); };
const cuentas = (r) => /Estas son las cuentas/.test(r);
const pideNombre = (r) => /nombre de tu negocio/i.test(r);
const cambio = require(R + 'cambioProducto');
const SAN = '120250787663380743';
const nuevo = async (p) => t(p, '¡Hola! Quiero más información', SAN);
(async () => {
  console.log('1) "Yo quiero" acepta la muestra');
  for (const [i, f] of ['Yo quiero', 'yo la quiero', 'Yo quiero gracias', 'Si yo quiero'].entries()) {
    const p = `57310000910${i}`; const r0 = await nuevo(p);
    if (!i) check(/Planilla de Recepci/.test(r0), 'llega por Sanidad y recibe el gancho');
    const r = await t(p, f); check(!cuentas(r) && pideNombre(r), `"${f}" pide el nombre, no manda cuentas`);
  }
  { const p = '573100009111'; await nuevo(p); const a = require(R + 'audioService');
    for (const k of Object.keys(a)) if (/transcri|proces|descarg/i.test(k) && typeof a[k] === 'function') a[k] = async () => ({ ok: false, success: false, inaudible: true, error: 'inaudible' });
    env = []; await flow.handleAudioMessage(p, { id: 'x' }); const r = await t(p, 'Yo quiero'); check(!cuentas(r) && pideNombre(r), 'igual después de una nota de voz que no se oyó'); }
  { const p = '573100009113'; await nuevo(p); const r = await t(p, 'Quiero comprar, pásame las cuentas'); check(cuentas(r), 'quien pide las cuentas las sigue recibiendo'); }

  console.log('2) Droguería que llega por Sanidad');
  const casos = ['Mira es una drogueria pequeña lo que uno.llama drogueria de barrio \nNo se maneja recepción de MP más si de medicamentos', 'Droguería VidaMax J&M', 'Yo tengo es una Drogueria', 'también sirve para farmacia'];
  for (const [i, f] of casos.entries()) {
    const p = `57310000912${i}`; await nuevo(p); await t(p, 'Sí, la quiero'); const r = await t(p, f);
    check(store.getLead(p).producto === 'drogueria' && /1403/.test(r) && !/doc Planilla_Recepcion/.test(r), `"${f.slice(0, 32)}…" pasa al kit de droguerías`);
  }
  { const p = '573100009131'; await nuevo(p); await t(p, 'Sí, la quiero'); const r = await t(p, 'Restaurante La Farmacia'); check(store.getLead(p).producto === 'sanidad' && /doc Planilla_Recepcion/.test(r), 'Restaurante La Farmacia sigue en Sanidad'); }
  { const p = '573100009133'; await nuevo(p); await t(p, 'Sí, la quiero'); const r = await t(p, 'Panadería El Trigal'); check(/doc Planilla_Recepcion/.test(r), 'una panadería recibe su planilla'); }
  // 26-dic: peluquerías, barberías, estética y odontología
  for (const [i, [f, prod]] of [['Es peluqueria', 'bioseguridad'], ['Barbería El Patrón', 'bioseguridad'], ['Buenos días yo tengo peluquería infantil', 'bioseguridad'], ['Es para un spa de uñas', 'bioseguridad'], ['Consultorio odontológico Sonríe', 'odontologia']].entries()) {
    const p = `57310000915${i}`; await nuevo(p); await t(p, 'Sí, la quiero'); const r = await t(p, f);
    check(store.getLead(p).producto === prod && !/doc Planilla_Recepcion/.test(r) && !cuentas(r) && env.length > 0, `"${f}" pasa al kit de ${prod}`);
  }
  for (const f of ['Barber Burger', 'Restaurante La Peluquería', 'Asadero al lado de la barbería', 'Peluquería canina Firulais', 'Pollos El Barbero', 'Restaurante Don Pelo', 'Panadería Spazio']) check(cambio.otroNegocio(f) === null, `"${f}" no cambia de kit`);
  const lista = flow._otrosProductos('sanidad', {});
  check(['drogueria', 'bioseguridad', 'odontologia', 'turismo'].every((k) => lista.includes(`[${k}]`)) && lista.includes('$59.900'), 'la IA conoce los kits con su precio');
  check(!flow._otrosProductos('drogueria', {}).includes('[drogueria]'), 'no se ofrece el mismo que está viendo');
  check((cambio.leerMarca('[OTRO:drogueria]') || {}).producto === 'drogueria', 'la marca de la IA se reconoce');
  { const p = '573100009135'; await nuevo(p); IA = '[OTRO:drogueria]'; const r = await t(p, '¿Eso le sirve a un negocio que vende medicamentos?'); check(/Droguer/.test(r) && /btn/.test(r), 'si la IA lo marca, el bot pregunta con botones'); IA = 'Claro, te cuento.';
    const r2 = await t(p, 'Sí, esa'); check(store.getLead(p).producto === 'drogueria' || /1403/.test(r2), 'y con "sí" pasa al kit'); }

  console.log('3) Despedida mientras se espera el nombre');
  for (const [i, f] of ['OK muchas gracias por su honestidad\nMuchos exitos', 'Muchas gracias por la información, hasta luego', 'Gracias que Dios los bendiga', 'Muchas gracias feliz navidad', 'Bueno grasias me estare comunicando con ustedes', 'Listo, les aviso mas tarde', 'Muchas grasias, hasta luego', 'Me comunico con ustedes luego'].entries()) {
    const p = `57310000914${i}`; await nuevo(p); await t(p, 'Sí, la quiero'); const r = await t(p, f);
    check(!/No alcanc|Ejemplo:|prueba\//.test(r) && !cuentas(r) && !/doc /.test(r) && /gusto/.test(r), `"${f.slice(0, 34)}…" se responde con cortesía`);
    const r2 = await t(p, 'Restaurante Doña Rosa'); if (!i) check(/doc Planilla_Recepcion/.test(r2), 'si después manda el nombre, sale la planilla');
  }
  for (const f of ['Restaurante Los Éxitos', 'Panadería Dios los bendiga', 'Exitos Burger', 'Si gracias', 'gracias', 'ok', 'gracias, ¿cuánto vale?']) check(!v.esCierreCortes(f), `"${f}" no es despedida`);
  if (process.env.VER) console.log(JSON.stringify(env)); console.log(mal ? `\n❌ ${mal} fallas` : '\n✅ Todo bien'); process.exit(mal ? 1 : 0);
})();
