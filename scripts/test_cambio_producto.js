// Prueba del cambio de producto por texto (src/cambioProducto.js). Uso: node scripts/test_cambio_producto.js
// Todo corre en una carpeta temporal, sin enviar nada a WhatsApp ni a la IA real.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cambio-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://ia-falsa';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_ADS_TOKEN', 'AI_PROVIDER', 'ANTHROPIC_API_KEY', 'GEMINI_AUDIO_API_KEY']) process.env[k] = '';
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const GUIAS = {
  apicultura: ['Apicultura en Colombia: colmenas, cosecha y venta de miel', 'apicultura|colmenas?|cosecha de miel', '1'],
  'ingenieria-forestal': ['Ingeniería Forestal Práctica: Inventario y Plantaciones', 'ingenier[ií]a forestal|inventario forestal', '2'],
  'ingenieria-economica': ['Ingeniería Económica Práctica: VPN, TIR y Proyectos', 'ingenier[ií]a econ[oó]mica', '3'],
  'arepas-negocio': ['Producción de Arepas y Masas Comerciales', 'arepas de peto|negocio de arepas', '4'],
  'comida-wok': ['Comida oriental al wok para negocio', 'wok|comida china|arroz chino', '5'],
  'salsas-envasadas': ['Salsas y Ajíes Envasados: Recetas, Conservación e INVIMA', 'salsas envasadas', '6'],
  'bloques-concreto': ['Fabricación Rentable de Bloques y Prefabricados de Concreto', 'bloques de (concreto|cemento)', '7'],
  'pizzeria-negocio': ['Pizzería Rentable: Masa, Salsa, Horno y Costeo', 'negocio de pizzas?', '8'],
  'raciones-animales': ['Raciones para Animales de Granja: Guía con Tablas de Cálculo', 'raci[oó]n(es)?', '9'],
  'gallinas-ponedoras': ['Gallinas Ponedoras: Crianza, Manejo y Negocio de Huevos', 'gallinas ponedoras', '10'],
};
for (const [s, [titulo, keywords, id]] of Object.entries(GUIAS)) {
  const d = path.join(process.env.DATA_DIR, 'guias', s); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'info.json'), JSON.stringify({ titulo, keywords, precio: 31900, precioDescuento: 24900, metaIds: [id], unidades: s === 'comida-wok' ? ['Insumos y salsas madre orientales'] : [], activa: true }));
}
let IA = 'Con gusto te ayudo con eso.', pidioIA = 0, ultimoPrompt = '';
const real = global.fetch;
global.fetch = async (u, o) => {
  if (!String(u).startsWith('http://ia-falsa')) return real(u, o);
  pidioIA++; ultimoPrompt = String(o.body);
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) };
};
const wa = require('../src/whatsappService');
let out = [];
for (const k of ['sendTextMessage', 'sendImage', 'sendDocument', 'sendButtons', 'sendList']) wa[k] = async (to, a) => { out.push(`${k}: ${a}`); return {}; };
const flow = require('../src/conversationFlow'), store = require('../src/store'), accesos = require('../src/accesos');
let mal = 0, n = 0, tel = 573100002000;
const check = (c, m) => { n++; if (!c) mal++; console.log(`  ${c ? '✔' : '✘'} ${m}`); };
const H = 3600e3;
const di = async (p, t, extra = {}) => { out = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: t }, ...extra }); return out.join('\n'); };
const toca = async (p, id) => { out = []; await flow.handleIncomingMessage(p, { type: 'interactive', interactive: { button_reply: { id, title: id } } }); return out.join('\n'); };
const pasan = (p, horas) => { for (const m of store.obtenerConversacion(p).messages) m.timestamp -= horas * H; };
const llega = async (anuncio, extra = {}) => { const p = String(++tel); await di(p, '¡Hola! Quiero más información', { referral: { source_id: anuncio } }); if (Object.keys(extra).length) store.saveLead(p, extra); return p; };
const guia = (p) => store.getLead(p).guia;
const compra = (p, g) => { accesos.crear(p, 'guias', 'completo', { guia: g }); store.saveLead(p, { status: 'PAGADO', productoFijado: true, step: 'ENTREGADO' }); };

(async () => {
  console.log('1. Otro día pide otra guía: cambia de una');
  let p = await llega('1', { step: 'SEGUIMIENTO_4', seguimientosEnviados: 4, precioOfrecido: 24900, precioProducto: 'guias', muestraEnviada: true });
  pasan(p, 60);
  let r = await di(p, '¡Hola! Quiero más información de ingenieria gorestal');
  check(guia(p) === 'ingenieria-forestal' && /Forestal/.test(r) && /31\.900/.test(r), 'caso real (con error de dedo): presenta Forestal a $31.900');
  check(store.getLead(p).seguimientosEnviados === 0 && !pidioIA, 'seguimientos desde cero y sin gastar IA');
  r = await di(p, 'como pago');
  check(/31\.900/.test(r) && /Forestal/.test(r) && !/Apicultura|24\.900/.test(r), 'las cuentas salen de Forestal, no de Apicultura');
  p = await llega('1'); pasan(p, 30); r = await di(p, 'AREPAS'); check(guia(p) === 'arepas-negocio' && /Arepas/.test(r), 'escribe solo AREPAS (reel) otro día: pasa a Arepas');
  p = await llega('5'); pasan(p, 30); r = await di(p, 'Buenas tardes, quisiera más información del plan de saneamiento'); check(store.getLead(p).producto === 'sanidad' && /Saneamiento/.test(r), 'de Wok al Plan de Saneamiento otro día');

  console.log('2. Misma conversación: no cambia solo, pregunta');
  p = await llega('5', { precioOfrecido: 24900, precioProducto: 'guias', muestraEnviada: true });
  r = await di(p, 'quiero información de arepas');
  check(guia(p) === 'comida-wok' && /¿Cuál te muestro/.test(r) && /Arepas/.test(r) && /oriental al wok/.test(r), 'pregunta cuál, y sigue en Wok mientras tanto');
  r = await di(p, 'cómo pago?'); check(guia(p) === 'comida-wok' && /¿Cuál te muestro/.test(r) && !/Nequi/.test(r), '"¿cómo pago?" sin decir cuál: no manda cuentas al azar');
  r = await toca(p, 'cambio_no'); check(guia(p) === 'comida-wok' && /Seguimos con/.test(r) && /24\.900/.test(r), 'elige la primera: sigue en Wok y conserva su descuento');
  r = await di(p, 'si'); check(/Nequi/.test(r) && /24\.900/.test(r) && /wok/i.test(r), 'y con "sí" recibe las cuentas de Wok');
  p = await llega('5'); await di(p, 'me interesa la guía de arepas'); r = await di(p, 'si'); check(guia(p) === 'arepas-negocio' && /Arepas/.test(r) && /31\.900/.test(r), 'responde "si" a la pregunta: pasa a Arepas');
  p = await llega('5'); await di(p, 'me interesa la guía de arepas'); await toca(p, 'cambio_si'); r = await toca(p, 'cambio_si'); check(guia(p) === 'arepas-negocio' && !r, 'dos toques al botón: no repite la presentación');
  p = await llega('5'); await di(p, 'me interesa la guía de arepas'); r = await di(p, 'no, sigo con la del wok'); check(guia(p) === 'comida-wok' && /Seguimos con/.test(r), 'responde "no, sigo con la del wok"');

  p = String(++tel); await di(p, 'hola quiero el plan de saneamiento'); r = await di(p, '¡Hola! Quiero el plan de emergencias para la visita de Bomberos'); check(store.getLead(p).producto === 'bomberos', 'saludo escrito de otro anuncio (sin dato de Meta): pasa a ese');

  console.log('3. Menciones que NO son pedir otro producto');
  for (const [ad, t, horas, q] of [
    ['5', 'Que preparaciones vienen ?', 0, 'preparaciones en Wok'], ['5', 'trae recetas de salsas?', 0, 'salsas dentro de Wok'], ['5', 'quiero la de salsas madre', 30, 'salsas madre es de la misma guía'],
    ['5', 'tengo una pizzería y quiero vender arroz', 30, 'cuenta su negocio'], ['7', 'tienen moldes para adoquin?', 30, 'moldes para adoquín en Bloques'],
    ['10', 'quiero información de raciones para gallinas', 0, 'raciones para gallinas en Gallinas'], ['1', 'no me interesa la de arepas', 30, 'dice que no le interesa'],
    ['5', 'arepas', 0, 'nombre suelto a mitad de charla'], ['10', 'a como las gallinas ponedoras y los pollos?', 0, 'pregunta por animales'],
  ]) { p = await llega(ad); const antes = guia(p); if (horas) pasan(p, horas); r = await di(p, t); check(guia(p) === antes && store.getLead(p).producto === 'guias' && !/¿Cuál te muestro/.test(r), q); }
  p = String(++tel); await di(p, 'hola quiero el plan de saneamiento'); await toca(p, 'btn_muestra');
  check(store.getLead(p).step === 'ESPERA_DATOS_MUESTRA', '(Sanidad espera el nombre del negocio)');
  pasan(p, 30); r = await di(p, 'Arepas Doña Rosa'); check(store.getLead(p).producto === 'sanidad' && /sendDocument/.test(r), 'el negocio se llama "Arepas…": le llega su planilla');
  r = await di(p, 'si me interesa, déjame que estoy pagando los arriendos y te escribo'); check(store.getLead(p).producto === 'sanidad', '"pagando los arriendos" no lo pasa a Arriendos');
  r = await di(p, 'sirve si ya tengo extintores y la visita de bomberos?'); check(store.getLead(p).producto === 'sanidad' && !/¿Cuál te muestro/.test(r), 'nombra extintores y bomberos: sigue en Sanidad');
  r = await di(p, 'quiero el plan de emergencias de bomberos'); check(store.getLead(p).producto === 'sanidad' && /¿Cuál te muestro/.test(r), 'pide el de Bomberos en la misma charla: pregunta');
  r = await toca(p, 'cambio_si'); check(store.getLead(p).producto === 'bomberos' && /Bomberos/.test(r), 'y al aceptar pasa a Bomberos');

  console.log('4. Quien ya compró');
  p = await llega('1'); compra(p, 'apicultura');
  r = await di(p, 'ahora quiero la guía de arepas'); check(guia(p) === 'arepas-negocio' && /31\.900/.test(r) && /Arepas/.test(r), 'compró Apicultura y pide Arepas: se la presenta para vender');
  check(store.getLead(p).status === 'INTERESADO' && !!accesos.completoDe(p, 'guias', 'apicultura'), 'queda como interesado en Arepas y conserva su acceso a Apicultura');
  pasan(p, 30); r = await di(p, 'quiero la guía de apicultura'); check(guia(p) === 'apicultura' && /acceso\//.test(r) && !/Nequi/.test(r), 'pide la que ya compró: le manda su enlace, no le cobra');
  p = await llega('1'); compra(p, 'apicultura'); store.saveLead(p, { oferta2: { slug: 'arepas-negocio', de: 'apicultura', at: Date.now(), precio: 19900, respuesta: null } });
  r = await di(p, 'quiero la de arepas'); check(/19\.900/.test(r) && /Nequi/.test(r), 'pide la 2.ª guía que se le ofreció: respeta los $19.900');
  // 26-dic, caso real: preguntó por el contenido de la guía ofrecida; la IA detecta el cambio y se le volvía a cobrar el precio normal
  const oferta = (extra = {}) => ({ oferta2: { slug: 'arepas-negocio', de: 'apicultura', at: Date.now(), precio: 19900, respuesta: null, ...extra } });
  p = await llega('1'); compra(p, 'apicultura'); store.saveLead(p, oferta()); IA = '[OTRO:arepas-negocio]';
  r = await di(p, 'Guia de arepas enseña como conservar masas'); check(/¿Cuál te muestro/.test(r) && /19\.900/.test(r) && !/31\.900/.test(r), 'pregunta por el contenido de la ofrecida: la pregunta sale a $19.900');
  check(/ya se le ofreció en \$19\.900/.test(ultimoPrompt), 'la IA sabe que esa guía se le ofreció en $19.900'); IA = 'Con gusto te ayudo con eso.';
  r = await toca(p, 'cambio_si'); check(guia(p) === 'arepas-negocio' && /~\$31\.900~ \*\$19\.900\*/.test(r) && !/49\.900/.test(r) && /precio especial/.test(r), 'al decir "sí, esa" se la presenta a $19.900');
  r = await di(p, 'cuántas recetas trae para vender en la calle?'); check(/PRECIO: \$19\.900/.test(JSON.parse(ultimoPrompt).contents[0].parts[0].text) && !/PRECIO: \$31\.900/.test(ultimoPrompt), 'la IA ya no recibe dos precios distintos');
  r = await di(p, 'como pago'); check(/19\.900/.test(r) && !/31\.900/.test(r) && /Nequi/.test(r) && /Arepas/.test(r), 'y las cuentas salen por $19.900');
  p = await llega('1'); compra(p, 'apicultura'); store.saveLead(p, oferta({ respuesta: 'no' })); pasan(p, 30); r = await di(p, 'quiero la guía de arepas'); check(/19\.900/.test(r) && !/49\.900/.test(r), 'dijo que no y vuelve al otro día: se le respeta');
  p = await llega('1'); compra(p, 'apicultura'); store.saveLead(p, oferta({ at: Date.now() - 8 * 24 * H })); r = await di(p, 'quiero la guía de arepas'); check(/31\.900/.test(r) && !/19\.900/.test(r), 'a los 8 días la oferta ya venció: precio normal');
  p = await llega('1'); compra(p, 'apicultura'); store.saveLead(p, oferta()); r = await di(p, 'quiero la guía de ingeniería forestal'); check(guia(p) === 'ingenieria-forestal' && /31\.900/.test(r) && !/19\.900/.test(r), 'pide otra guía distinta a la ofrecida: precio normal');
  p = await llega('1'); compra(p, 'apicultura'); r = await di(p, 'no me abre el pdf de la guía'); check(guia(p) === 'apicultura', 'soporte de su guía: no cambia');

  p = await llega('1'); compra(p, 'apicultura'); await di(p, 'ahora quiero la guía de arepas'); r = await di(p, 'la de apicultura no me abre'); check(guia(p) === 'apicultura' && /acceso\//.test(r) && !/Nequi/.test(r) && accesos.deTelefono(p).every((a) => a.guia === 'apicultura'), 'mirando Arepas pide ayuda con la que compró: le manda su enlace');

  p = await llega('1'); compra(p, 'apicultura'); IA = '[OTRO:arepas-negocio]'; r = await di(p, 'y lo de las arepitas que vi el otro día?'); check(guia(p) === 'apicultura' && /¿Cuál te muestro/.test(r) && !/OTRO/.test(r), 'comprador: si la IA lo detecta, también pregunta'); IA = 'Con gusto te ayudo con eso.';

  console.log('5. Pago en revisión, anuncio nuevo y lo que entiende la IA');
  p = await llega('5'); const cp = store.comprobantePendiente; store.comprobantePendiente = () => true; pasan(p, 30); await di(p, 'quiero la guía de arepas'); store.comprobantePendiente = cp;
  check(guia(p) === 'comida-wok', 'con un comprobante por revisar no se cambia');
  r = await di(p, 'Hola', { referral: { source_id: '3' } }); check(guia(p) === 'ingenieria-economica', 'un anuncio nuevo sigue mandando');
  p = await llega('5'); IA = '[OTRO:arepas-negocio]'; r = await di(p, 'pensé que era lo de las arepitas que salió en facebook'); check(guia(p) === 'comida-wok' && /¿Cuál te muestro/.test(r) && !/OTRO/.test(r), 'la IA lo detecta: se pregunta, no se cambia solo');
  check(/\[arepas-negocio\]/.test(ultimoPrompt) && /\[OTRO:id\]/.test(ultimoPrompt), 'la IA recibe los ids de la lista');
  await toca(p, 'cambio_no'); r = await di(p, 'y lo de las arepitas que salió'); check(!/¿Cuál te muestro|OTRO/.test(r) && r.length > 20, 'si ya dijo que no, no se le insiste');
  p = await llega('5'); IA = '[OTRO:no-existe]'; r = await di(p, 'y lo del curso ese raro'); check(!/OTRO/.test(r) && r.length > 20, 'un id inventado nunca le llega al cliente');
  console.log(mal ? `\n✘ ${mal} de ${n} fallaron` : `\n✔ Todo bien (${n} comprobaciones)`);
  process.exit(mal ? 1 : 0);
})();
