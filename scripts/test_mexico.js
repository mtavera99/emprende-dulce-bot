// Prueba local de las guías para México (149 MXN por Whop, edición propia), sin Meta, Gemini ni Whop reales.
//   node scripts/test_mexico.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mexico-'));
for (const k of ['GEMINI_API_KEY', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'WHOP_METODOS_MX', 'INTL_TASA_COP']) delete process.env[k];
process.env.META_CAPI_TOKEN = 'x'; process.env.META_PIXEL_ID = '1';
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
process.env.WHOP_API_KEY = 'k'; process.env.WHOP_ACCOUNT_ID = 'biz_test'; process.env.WHOP_PRODUCT_ID = 'prod_moldes'; process.env.WHOP_PRODUCT_ID_GUIAS = 'prod_guias';
process.env.BOT_WHATSAPP = '573000000000';

const guia = (slug, extra) => {
  const G = path.join(process.env.DATA_DIR, 'guias', slug);
  fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], ...extra }));
  for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
  fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');
};
const MX = { pais: 'MX', mxn: 149, mxnDescuento: 119, mxnAntes: 289, usd: 7.99, usdDescuento: 5.99 };
guia('apicultura', { titulo: 'Apicultura desde Cero', metaIds: ['11'], keywords: 'apicultura' });
guia('apicultura-mx', { titulo: 'Apicultura en México', metaIds: ['12'], base: 'apicultura', ...MX });
guia('comida-wok', { titulo: 'Comida al Wok', metaIds: ['21'] });
guia('comida-wok-mx', { titulo: 'Comida China al Wok', metaIds: ['22'], base: 'comida-wok', ...MX });
guia('caldereria', { titulo: 'Calderería', metaIds: ['31'] });

const llamadas = [];
global.fetch = async (url, opts = {}) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  llamadas.push({ url, body });
  if (/checkout_configurations/.test(url)) return { ok: true, status: 200, json: async () => ({ id: 'ch_1', purchase_url: `https://whop.com/checkout/ch_${llamadas.length}` }) };
  return { ok: true, status: 200, json: async () => ({ events_received: 1 }) };
};
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u) => { enviados.push({ to, tipo: 'imagen', t: u }); return {}; };
wa.sendButtons = async (to, body, b) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + b.map((x) => x.id + ':' + x.title).join(' | ') + ']' }); return {}; };
wa.sendList = async (to, body, b, filas) => { enviados.push({ to, tipo: 'lista', t: body + ' [' + filas.map((x) => x.id + ':' + x.title).join(' | ') + ']' }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'image/jpeg' });
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const intl = require(R + 'internacional');
const ventas = require(R + 'ventas');
const cat = require(R + 'guias/catalogo');
console.log = ((o) => (...a) => (/^\[/.test(String(a[0])) ? null : o(...a)))(console.log);

let fallos = 0, n = 0;
const check = (c, m) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallos++; };
const de = (p) => enviados.filter((e) => e.to === p).map((e) => e.t).join('\n---\n');
const nuevo = async (p, m) => { const i = enviados.length; await flow.handleIncomingMessage(p, m); return enviados.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const txt = (body, id) => ({ type: 'text', text: { body }, ...(id ? { referral: { source_type: 'ad', source_id: id } } : {}) });
const btn = (id, title) => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title } } });
const lst = (id, title) => ({ type: 'interactive', interactive: { type: 'list_reply', list_reply: { id, title } } });
const SIN_CO = /Nequi|Daviplata|COP|31\.900|Colombia|US\$/;

(async () => {
  const A = '5215510000001', B = '5215510000002', C = '573100000003', D = '5215510000004', E = '573100000005', F = '5215510000006';
  console.log('1) México llega por su anuncio');
  let t = await nuevo(A, txt('¡Hola! Quiero más información', '12'));
  check(/Apicultura en México/.test(t) && /\$149 MXN/.test(t) && /\$289 MXN/.test(t), 'pitch con 149 y 289 tachado');
  check(!SIN_CO.test(t), 'sin Nequi, pesos colombianos ni dólares');
  check(/Comprar \$149 MXN/.test(t), 'botón con el precio');
  check(!/OXXO|SPEI/.test(t), 'no ofrece OXXO ni SPEI mientras no estén activos');
  t = await nuevo(A, btn('muestra', '🎁 Muestra gratis'));
  check(/apicultura-mx\/muestra\.pdf/.test(t) && /\$149 MXN/.test(t), 'muestra de la edición México');
  t = await nuevo(A, btn('intl_guia', 'Comprar'));
  const ch = llamadas.filter((l) => /checkout/.test(l.url)).pop().body;
  check(ch.variant.currency === 'mxn' && ch.variant.initial_price === 149 && ch.variant.product_id === 'prod_guias', 'Whop: 149 en mxn');
  check(ch.metadata.guia === 'apicultura-mx' && ch.metadata.mxn === '149' && !ch.metadata.usd, 'metadata de la guía en mxn');
  check(/whop\.com\/checkout/.test(t) && !SIN_CO.test(t), 'le llega el link');
  check(llamadas.some((l) => /graph/.test(l.url) && /InitiateCheckout/.test(JSON.stringify(l.body)) && /"currency":"MXN","value":149/.test(JSON.stringify(l.body))), 'Meta recibe 149 MXN');
  t = await nuevo(A, txt('ya pagué'));
  check(/se confirma solo/.test(t), '"ya pagué" explica que se confirma solo');

  console.log('2) Pago confirmado');
  await intl.procesarPago({ id: 'pay_1', metadata: ch.metadata, currency: 'usd', total: { amount: '149.00', currency: 'mxn' }, usd_total: { amount: '7.50', currency: 'usd' } }, flow);
  const ped = store.todosLosPedidos().find((o) => o.reference === 'pay_1');
  check(ped && ped.guia === 'apicultura-mx' && ped.montoUsd === 7.5 && ped.amount === Math.round(7.5 * 3430), 'venta por su valor real en pesos');
  check(/Pago verificado/.test(de(A)) && /Apicultura en México/.test(de(A)), 'entrega la edición México');
  check(intl.montoEnUsd({ total: { amount: '149.00', currency: 'mxn' } }) < 8, '149 MXN sin usd_total no cuentan como 149 dólares');

  console.log('3) Cruce de países');
  t = await nuevo(B, txt('Hola', '21'));
  check(/Comida China al Wok/.test(t) && /\$149 MXN/.test(t), 'México por el anuncio de Colombia → edición México');
  t = await nuevo(C, txt('Hola', '12'));
  check(/Apicultura desde Cero/.test(t) && /31\.900/.test(t) && !/MXN/.test(t), 'Colombia por el anuncio de México → guía de Colombia en pesos');
  check(cat.lista().every((g) => !g.pais) && cat.porNombre('wok').slug === 'comida-wok' && cat.porNombre('wok', 'MX').slug === 'comida-wok-mx', 'Colombia nunca ve las de México');
  check(!/México|China al Wok/.test(flow._otrosProductos('guias', { guia: 'apicultura' })), 'la IA no ofrece las de México en Colombia');

  console.log('4) Sin dato del anuncio');
  t = await nuevo(D, txt('¡Hola! Quiero más información'));
  check(/elige_guia_apicultura-mx/.test(t) && /elige_guia_comida-wok-mx/.test(t) && !/sanidad|caldereria/.test(t), 'México: lista solo con sus guías');
  t = await nuevo(D, lst('elige_guia_comida-wok-mx', 'Wok'));
  check(/Comida China al Wok/.test(t) && /\$149 MXN/.test(t), 'elige de la lista → su guía');
  t = await nuevo(F, txt('abejas'));
  check(/Apicultura en México/.test(t), '"abejas" → Apicultura México');
  t = await nuevo(E, txt('¡Hola! Quiero más información'));
  check(!/-mx/.test(t), 'Colombia: su lista no trae las de México');

  console.log('4b) "Sí" a la muestra gratis');
  for (const [i, x] of ['Si', 'Si xfa', 'Claro que sí'].entries()) {
    const M = '52155500090' + (10 + i);
    await nuevo(M, txt('¡Hola! Quiero más información', '12')); t = await nuevo(M, txt(x));
    check(/muestra/i.test(t) && !/whop/i.test(t), `"${x}": manda la muestra, no el link`);
    t = await nuevo(M, txt('Si')); check(/whop/i.test(t), 'el "Si" siguiente ya manda el link');
  }
  await nuevo('5215550009020', txt('¡Hola! Quiero más información', '12')); t = await nuevo('5215550009020', txt('La quiero'));
  check(/whop/i.test(t), '"La quiero": manda el link');

  console.log('5) Textos con y sin OXXO');
  const g = cat.get('apicultura-mx'), l = { intl: true, producto: 'guias', guia: 'apicultura-mx', phone: A };
  check(/no está disponible/.test(intl.reglasIAGuia(A, g, l)) && /CLABE/.test(intl.reglasIAGuia(A, g, l)), 'la IA dice que OXXO/SPEI no están disponibles y no inventa cuentas');
  process.env.WHOP_METODOS_MX = 'oxxo,spei';
  check(/OXXO/.test(intl.textoPitchGuia(A, g, l)) && /SPEI/.test(intl.textoLinkGuia(A, g, 149, 'x')) && !/no está disponible/.test(intl.reglasIAGuia(A, g, l)), 'activos: se ofrecen en la presentación y en el link');
  check(/OXXO/.test(intl.textoAvisoPago(A, g)) && /OXXO/.test(intl.textoImagen(A, g)), 'aviso de pago y ticket explican la espera de OXXO');
  check([1, 2, 3, 4].every((p) => !SIN_CO.test(intl.textoSeguimientoGuia(p, g, l, A))) && /\$119 MXN/.test(intl.textoSeguimientoGuia(4, g, l, A)), 'seguimientos en MXN; el último a 119');
  check(!SIN_CO.test(ventas.textoRescate('datos', 'guias', l)) && /OXXO/.test(ventas.textoRescate('datos', 'guias', l)), 'rescate de 15 min con sus medios de pago');
  check(!SIN_CO.test(intl.textoConfianzaGuia(A, g, { vioMuestra: true })) && !/Manuel/.test(intl.textoConfianzaGuia(A, g, { vioMuestra: true })), 'confianza sin Nequi ni titular');
  t = await nuevo(B, txt('¿y si me estafan? me da desconfianza'));
  check(!SIN_CO.test(t), 'desconfianza en el chat: sin medios de Colombia');
  const US = '12135550000';
  check(/US\$7\.99/.test(intl.textoPitchGuia(US, g, { guia: 'apicultura-mx' })), 'número de EE. UU. por el anuncio de México: en dólares');

  console.log('6) Pago en México por pasos (27-dic)');
  const P = '5215510000071';
  await nuevo(P, txt('¡Hola! Quiero más información', '12'));
  t = await nuevo(P, txt('Por favor la cuenta'));
  check(/whop\.com\/checkout/.test(t) && /1️⃣[\s\S]*2️⃣[\s\S]*3️⃣/.test(t) && /referencia/.test(t) && /SPEI/.test(t), '"la cuenta": link con los 3 pasos de OXXO');
  t = await nuevo(P, txt('De Oxxo la cuenta'));
  check(/no hay un número de cuenta fijo/.test(t) && /whop\.com/.test(t) && !/Excelente/.test(t), '"De Oxxo la cuenta": explica la referencia y repite el link');
  t = await nuevo(P, txt('Link Oxxo'));
  check(/una persona del equipo te escribe/.test(t) && ventas.esperaPersona(store.getLead(P)), 'la pide otra vez: aviso a una persona');
  const P2 = '5215510000072';
  await nuevo(P2, txt('¡Hola! Quiero más información', '12')); await nuevo(P2, btn('intl_guia', 'Comprar'));
  t = await nuevo(P2, txt('Complican mucho las cosas y no son practicos'));
  check(/una persona del equipo te escribe/.test(t) && ventas.esperaPersona(store.getLead(P2)), 'se enreda: aviso a una persona');
  const P3 = '5215510000073';
  await nuevo(P3, txt('¡Hola! Quiero más información', '12'));
  t = await nuevo(P3, txt('¿Se puede pagar por transferencia?'));
  check(/Con SPEI/.test(t) && /whop\.com/.test(t), 'pregunta por transferencia: pasos de SPEI');
  t = await nuevo(P3, txt('Ya pagué en el Oxxo'));
  check(!/whop\.com/.test(t) && /OXXO/.test(t), '"ya pagué en el Oxxo": no repite el link');
  t = await nuevo(P3, txt('Muchas gracias'));
  check(!/whop\.com|una persona/.test(t), 'despedida: ni link ni aviso');
  check(intl.pideMedioMx('quiero la guia') === null && !intl.seEnredaPagando('no puedo hoy, mañana lo compro'), 'mensajes normales no activan nada');
  t = await nuevo(C, txt('¡Hola! Quiero más información', '11')); t = await nuevo(C, txt('me pasa la cuenta por favor'));
  check(!/whop|OXXO|SPEI/i.test(t), 'Colombia no cambia');

  console.log(fallos ? `\n✘ ${fallos} fallos de ${n}` : `\n✔ ${n} comprobaciones bien`);
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
