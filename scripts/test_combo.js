// 29-dic: combo de dos guías armado desde el panel (src/combo.js). Uso: node scripts/test_combo.js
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
const dos = ['apicultura', 'gallinas-ponedoras'], tiene = (p) => dos.filter((s) => accesos.completoDe(p, 'guias', s)).length;
const arma = async (p, g = dos, v = '49.900') => { out = []; return flow.ofrecerCombo(p, g, v); };
const seg = require('../src/seguimiento'), panel = require('../src/panel-chat');
(async () => {
  di0('1. El mensaje del combo');
  let p = await nuevo(), r; store.saveLead(p, { pideCombo: Date.now(), pidePersona: Date.now() });
  r = await arma(p); const t = out.join('\n');
  check(r.ok && /Apicultura/.test(t) && /Gallinas/.test(t) && /49\.900 en total/.test(t) && /un solo pago/.test(t) && /Nequi/.test(t), 'nombra las dos guías, el total y las cuentas');
  check(!store.getLead(p).pideCombo && !store.getLead(p).pidePersona && !store.isPaused(p), 'se quita el aviso del panel y el bot sigue activo');
  r = await di(p, 'CUENTAS'); check(/49\.900 en total/.test(r) && /Gallinas/.test(r), 'si pide otra vez las cuentas, salen las del combo');

  di0('2. El pago');
  r = await foto(p, 49900, `A${tel}`); check(tiene(p) === 2 && /Y la segunda de tu combo/.test(r) && (r.match(/sendDocument/g) || []).length === 2, 'paga el total: recibe las dos con su enlace y su PDF');
  check(ventasDe(p).length === 1 && ventasDe(p)[0].amount === 49900 && ventasDe(p)[0].combo.length === 2, 'queda una sola venta de 49.900');
  check(await flow.enviarOfertaGuia(p, { guiaComprada: guia(p) }) === false, 'no se le ofrece otra guía encima');
  p = await nuevo(); await arma(p); r = await foto(p, 31900, `B${tel}`); check(tiene(p) === 0 && !!store.comprobantePendiente(p), 'paga 31.900 de 49.900: no se aprueba solo');
  await aprueba(p); check(tiene(p) === 1 && store.getLead(p).saldoGuia.falta === 18000, 'si lo apruebas, recibe la primera y queda el saldo de 18.000');
  r = await foto(p, 18000, `C${tel}`); check(tiene(p) === 2 && ventasDe(p).length === 1 && ventasDe(p)[0].amount === 49900, 'al completar, recibe la segunda en la misma venta');
  p = await nuevo(); await arma(p, ['gallinas-ponedoras', 'pollos-engorde'], '40000'); check(guia(p) === 'gallinas-ponedoras' && store.getLead(p).precioOfrecido === 40000, 'sirve con dos guías distintas a la de su anuncio');

  di0('3. Lo que no deja mandar');
  p = await nuevo(); check((await arma(p, ['apicultura', 'apicultura'])).error && (await arma(p, ['apicultura', 'no-existe'])).error && (await arma(p, dos, '49')).error && !out.length, 'misma guía dos veces, guía que no existe o precio mal escrito');
  accesos.crear(p, 'guias', 'completo', { guia: 'gallinas-ponedoras' }); check(/ya tiene Gallinas/.test((await arma(p)).error), 'una guía que ya compró');
  check(/Colombia/.test((await (async () => { await di('5215500009999', 'hola', { referral: { source_id: '1', headline: 'Guía' } }); return arma('5215500009999'); })()).error), 'clientes de otro país');

  di0('4. Lo demás sigue igual');
  p = await nuevo(); await arma(p); store.saveLead(p, { combo: { ...store.getLead(p).combo, at: Date.now() - 8 * 24 * 3600e3 }, precioOfrecido: 24900 }); check(require('../src/ventas').precioDe(store.getLead(p)) === 24900, 'a los 7 días el combo vence');
  p = await nuevo(); r = await foto(p, 24900, `D${tel}`); check(tiene(p) === 1 && !/combo/.test(r), 'una compra normal entrega una sola guía');
  p = await nuevo(); await arma(p); check(/COMBO ACORDADO/.test(require('../src/ventas').conocimiento('guias', store.getLead(p))), 'la IA sabe qué quedó acordado');
  store.obtenerCandidatosSeguimiento = () => [2, 3].map((paso) => ({ phone: p, paso, lead: store.getLead(p) })); out = []; await (seg.ejecutarSeguimientos || seg.procesarSeguimientos || Object.values(seg).find((f) => /seguimiento/i.test(f.name || '')))(); r = out.join('\n');
  check((r.match(/sendTextMessage/g) || []).length === 1 && /Apicultura.*Gallinas/.test(r) && /49\.900/.test(r), 'un solo recordatorio, con las dos guías y el total');
  store.saveLead(p, { pideCombo: Date.now() }); let h = panel.renderChat(p); check(/<details class="combo" open>/.test(h) && /name="guia2"/.test(h), 'el cuadro sale abierto cuando el cliente pidió combo');
  p = await nuevo(); h = panel.renderChat(p); check(/<details class="combo" >/.test(h), 'y cerrado en los demás chats de guías');
  if (process.env.HTML_COMBO) { store.saveLead(p, { pideCombo: Date.now(), pidePersona: Date.now() }); fs.writeFileSync(process.env.HTML_COMBO, panel.renderChat(p)); }
  di0(mal ? `\n✘ ${mal} de ${n} fallaron` : `\n✔ Todo bien (${n} comprobaciones)`); process.exit(mal ? 1 : 0);
})();
