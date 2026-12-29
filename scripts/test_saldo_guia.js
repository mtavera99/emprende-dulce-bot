// 28-dic: pagó una guía en dos partes y la oferta de la 2.ª guía le cambió la compra (src/saldoGuia.js). Uso: node scripts/test_saldo_guia.js
// Todo corre en una carpeta temporal, sin enviar nada a WhatsApp ni a la IA real.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cambio-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://ia-falsa';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_ADS_TOKEN', 'AI_PROVIDER', 'ANTHROPIC_API_KEY', 'GEMINI_AUDIO_API_KEY']) process.env[k] = '';
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23'; process.env.UPSELL_MINUTOS = '999';
const GUIAS = { apicultura: ['Apicultura en Colombia: colmenas, cosecha y venta de miel', 'apicultura|colmenas?', '1'], 'gallinas-ponedoras': ['Gallinas Ponedoras: Crianza, Manejo y Negocio de Huevos', 'gallinas ponedoras', '2'],
  'pollos-engorde': ['Pollos de Engorde: Cría y Venta', 'pollos de engorde', '3'], 'comida-wok': ['Comida oriental al wok para negocio', 'wok', '4'] };
for (const [s, [titulo, keywords, id]] of Object.entries(GUIAS)) { const d = path.join(process.env.DATA_DIR, 'guias', s); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'info.json'), JSON.stringify({ titulo, keywords, precio: 31900, precioDescuento: 24900, metaIds: [id], activa: true })); fs.writeFileSync(path.join(d, 'portada.jpg'), 'x'); }
global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'RESPUESTA IA' }] }, finishReason: 'STOP' }] }), text: async () => '' });
const wa = require('../src/whatsappService'); let out = [];
for (const k of ['sendTextMessage', 'sendImage', 'sendDocument', 'sendButtons', 'sendList', 'sendAudio']) wa[k] = async (to, a) => { out.push(`${k}: ${a}`); return {}; };
const flow = require('../src/conversationFlow'), store = require('../src/store'), accesos = require('../src/accesos'), ocr = require('../src/ocrValidator'), sg = require('../src/saldoGuia');
let mal = 0, n = 0, tel = 573100009000; const di0 = console.log;
const check = (c, m) => { n++; if (!c) { mal++; di0('     ', out.join('\n').slice(0, 600)); } di0(`  ${c ? '✔' : '✘'} ${m}`); };
console.log = (...a) => (/^\s*\[/.test(String(a[0])) ? null : di0(...a)); console.warn = console.error = () => {};
const di = async (p, t, extra = {}) => { out = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: t }, ...extra }); return out.join('\n'); };
const toca = async (p, id) => { out = []; await flow.handleIncomingMessage(p, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title: id } } }); return out.join('\n'); };
// Como el lector real: por debajo del mínimo, no es válido
const foto = async (p, amount, reference, x = {}) => { out = []; ocr.validateReceipt = async (b, e) => ({ isValid: amount >= e.minAmount && x.titularValido !== false, esComprobante: true, amount, reference, bank: 'nequi', titularValido: true, ...x });
  await flow.handleImageMessage(p, { id: null }, { buffer: Buffer.from('x'), url: `/${reference}.jpg` }); return out.join('\n'); };
const aprueba = async (p) => { const o = store.pedidosDeTelefono(p).find((q) => q.status === 'PENDIENTE'); store.aprobarPedido(o.id, { aprobadoPor: 'operador' }); out = []; await flow.enviarEntregaProducto(p, flow.getSettings(), { pedidoId: o.id, producto: o.producto }); return o.id; };
const guia = (p) => store.getLead(p).guia, ventasDe = (p) => store.pedidosDeTelefono(p).filter((o) => o.status === 'VERIFICADO');
const nuevo = async (ad = '1') => { const p = String(++tel); await di(p, '¡Hola! Quiero más información', { referral: { source_id: ad, headline: 'Guía' } }); store.saveLead(p, { precioOfrecido: 24900, precioProducto: 'guias', status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS' }); return p; };
const corto = async () => { const p = await nuevo(); await foto(p, 20000, `A${tel}`); await aprueba(p); return p; };
const oferta = async (p) => { store.saveLead(p, { oferta2: null, saldoGuia: null }); out = []; return flow.enviarOfertaGuia(p, { guiaComprada: guia(p) }); };
(async () => {
  di0('1. El caso real: 20.000 y luego 5.000');
  let p = await corto(), r;
  check(guia(p) === 'apicultura' && store.getLead(p).saldoGuia.falta === 4900, 'se entrega Apicultura y quedan anotados los 4.900');
  check(await flow.enviarOfertaGuia(p, { guiaComprada: 'apicultura' }) === false, 'no se le ofrece otra guía mientras debe el resto');
  r = await foto(p, 5000, `B${tel}`); check(/quedó completo/.test(r) && /Apicultura/.test(r) && !/Gallinas/.test(r) && /acceso\//.test(r), 'el comprobante de 5.000 completa la compra de Apicultura');
  check(ventasDe(p).length === 1 && ventasDe(p)[0].amount === 25000 && !store.comprobantePendiente(p), 'queda UNA venta de 25.000, sin pago por verificar');
  r = await di(p, 'Ok'); check(!/Nequi|19\.900|Gallinas/.test(r) && guia(p) === 'apicultura', '"Ok" no le manda cuentas');
  r = await foto(p, 5000, `B${tel}`); check(ventasDe(p).length === 1 && ventasDe(p)[0].amount === 25000 && !/19\.900|Gallinas/.test(r), 'si reenvía el comprobante no se suma dos veces');
  p = await corto(); r = await foto(p, 20000, `A${tel}`); check(/primer pago/.test(r) && /4\.900/.test(r) && ventasDe(p)[0].amount === 20000, 'si repite el primero, le dice cuánto falta');
  p = await corto(); r = await foto(p, 5000, `C${tel}`, { titularValido: false }); check(/Una persona/.test(r) && !store.comprobantePendiente(p) && store.getLead(p).pidePersona && ventasDe(p)[0].amount === 20000, 'si el destino no cuadra lo revisa una persona');
  p = await corto(); const otra = `B${tel - 2}`; await foto(p, 5000, 'REPE1'); const q = await corto(); r = await foto(q, 5000, 'REPE1'); check(/Una persona/.test(r) && ventasDe(q)[0].amount === 20000, 'un comprobante ya usado por otro cliente no completa nada');
  p = await nuevo(); await foto(p, 24900, `D${tel}`); check(ventasDe(p).length === 1 && !store.getLead(p).saldoGuia, 'quien paga completo no queda con saldo');

  p = await nuevo(); store.saveLead(p, { precioOfrecido: 31900 }); await foto(p, 24900, `I${tel}`); await aprueba(p); check(!store.getLead(p).saldoGuia, 'le cobraban 31.900 y se le aprobaron 24.900 (el descuento): no debe nada');
  p = await nuevo(); store.agregarMensaje(p, { from: 'operador', text: 'Te la dejo en $20.000 para hoy', type: 'text' }); await foto(p, 20000, `J${tel}`); await aprueba(p); check(!store.getLead(p).saldoGuia, 'una persona le ofreció 20.000 por el chat: no debe nada');
  p = await nuevo(); store.agregarMensaje(p, { from: 'operador', text: 'El precio es 24.900', type: 'text' }); await foto(p, 20000, `K${tel}`); await aprueba(p); check((store.getLead(p).saldoGuia || {}).falta === 4900, 'le escribieron 24.900 y pagó 20.000: sigue debiendo');

  di0('2. La oferta de la 2.ª guía');
  p = await nuevo(); await foto(p, 24900, `E${tel}`); check(await oferta(p) === true && /Gallinas/.test(out.join()), 'quien pagó completo sí la recibe');
  r = await di(p, 'Si'); check(/19\.900/.test(r) && /Nequi/.test(r) && guia(p) === 'gallinas-ponedoras', '"Si" a la oferta la acepta');
  p = await nuevo(); await foto(p, 24900, `F${tel}`); await oferta(p); await flow.decir(p, 'Listo, una persona del equipo revisa el comprobante de la guía de abejas y le confirma por aquí.');
  r = await di(p, 'Ok'); check(!/Nequi/.test(r) && guia(p) === 'apicultura', '"Ok" a otro mensaje no compra Gallinas');
  r = await toca(p, 'btn_guia2_si'); check(/19\.900/.test(r) && /Nequi/.test(r), 'el botón de la oferta sigue sirviendo');

  di0('3. "Yo no pedí esa"');
  const suya = (x, m) => check(/Qué pena la confusión/.test(x) && /Apicultura/.test(x) && /sendDocument/.test(x) && !/Nequi/.test(x) && guia(p) === 'apicultura', m);
  const acepto = async () => { p = await nuevo(); await foto(p, 24900, `G${tel}`); await oferta(p); await toca(p, 'btn_guia2_si'); };
  await acepto(); suya(await di(p, 'Yo no estoy pidiendo pollos 🐔,,, es la guía de 60 páginas de avejas y ya envié 25000 pesos'), 'el mensaje real, con "avejas": vuelve a la suya');
  await acepto(); suya(await di(p, 'Yo no pedí esa guía'), '"Yo no pedí esa guía"');
  await acepto(); accesos.crear(p, 'guias', 'completo', { guia: 'gallinas-ponedoras' }); suya(await di(p, 'Te compré la guía de avejas,'), 'recibió las dos: "Te compré la guía de avejas"');
  await acepto(); accesos.crear(p, 'guias', 'completo', { guia: 'gallinas-ponedoras' }); suya(await di(p, 'Yo no te compre guía de gallinas,'), 'recibió las dos: "no te compré guía de gallinas"');
  await acepto(); r = await di(p, 'ya te mandé el pago de las gallinas'); check(guia(p) === 'gallinas-ponedoras' && !/confusión/.test(r), 'el que sí quiere Gallinas sigue en Gallinas');
  p = await nuevo(); await foto(p, 24900, `H${tel}`); for (const t of ['ya compré la guía de abejas, gracias', 'gracias muy buena', 'no me abre la guía de abejas que compré', 'cuánto vale la de gallinas?']) { r = await di(p, t); check(!/confusión/.test(r), `compra normal, no se confunde: "${t}"`); }
  p = await nuevo(); r = await di(p, 'yo no pedí eso'); check(!/confusión/.test(r), 'quien no ha comprado sigue como siempre');
  di0(mal ? `\n✘ ${mal} de ${n} fallaron` : `\n✔ Todo bien (${n} comprobaciones)`); process.exit(mal ? 1 : 0);
})();
