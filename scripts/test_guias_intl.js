// Prueba local de las guías en dólares para números de afuera (Whop), sin Meta, Gemini ni Whop reales.
//   node scripts/test_guias_intl.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'guias-intl-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN;
process.env.META_CAPI_TOKEN = 'x'; process.env.META_PIXEL_ID = '1';
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
process.env.WHOP_API_KEY = 'k'; process.env.WHOP_ACCOUNT_ID = 'biz_test'; process.env.WHOP_PRODUCT_ID = 'prod_moldes'; process.env.WHOP_PRODUCT_ID_GUIAS = 'prod_guias';
process.env.WHOP_WEBHOOK_SECRET = 'ws_' + 'cd'.repeat(32); process.env.BOT_WHATSAPP = '573000000000';

const guia = (slug, extra) => {
  const G = path.join(process.env.DATA_DIR, 'guias', slug);
  fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: `Guía ${slug}`, icono: '🧪', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], ...extra }));
  for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
  fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');
};
guia('laboratorio-clinico', { usd: 7.99, usdDescuento: 5.99, metaIds: ['111'], keywords: 'laboratorio cl[ií]nico' });
guia('propiedad-horizontal', { metaIds: ['222'], keywords: 'propiedad horizontal' });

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
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const seg = require(R + 'seguimiento');
const intl = require(R + 'internacional');

let fallos = 0;
const check = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallos++; };
const de = (p) => enviados.filter((e) => e.to === p).map((e) => e.t).join('\n---\n');
const msg = (from, body, referral) => [from, { type: 'text', text: { body }, ...(referral ? { referral } : {}) }];
const btn = (from, id, title) => [from, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title } } }];
const entrar = async ([p, m]) => { await flow.handleIncomingMessage(p, m); };

(async () => {
  const PE = '51987654321', CO = '573001112233', MXph = '5215512345678';
  console.log('1) Perú llega por el anuncio de Laboratorio');
  await entrar(msg(PE, 'Hola, quiero la guía', { source_type: 'ad', source_id: '111' }));
  let t = de(PE);
  check(/US\$7\.99/.test(t) && !/31\.900|Nequi/.test(t), 'pitch en dólares, sin pesos ni Nequi');
  check(/intl_guia/.test(t), 'botón de compra internacional');
  check((store.getLead(PE) || {}).intl === true, 'lead marcado internacional');

  console.log('2) Pide muestra y luego compra');
  await entrar(btn(PE, 'muestra', '🎁 Muestra gratis'));
  check(/Muestra/.test(de(PE)) && /US\$7\.99/.test(de(PE).split('---').pop()), 'muestra + texto con precio en USD');
  await entrar(btn(PE, 'intl_guia', 'Comprar'));
  const ch = llamadas.filter((l) => /checkout/.test(l.url)).pop();
  check(ch && ch.body.metadata.producto === 'guias' && ch.body.metadata.guia === 'laboratorio-clinico', 'checkout con la guía en la metadata');
  check(ch && ch.body.variant.initial_price === 7.99 && ch.body.variant.product_id === 'prod_guias', 'precio 7.99 en el producto de guías');
  check(/whop\.com\/checkout/.test(de(PE)), 'le llega el link de pago');
  check(llamadas.some((l) => /graph\.facebook/.test(l.url) && JSON.stringify(l.body).includes('InitiateCheckout') && JSON.stringify(l.body).includes('USD')), 'CAPI InitiateCheckout en USD');

  console.log('3) Escribe "sí" otra vez → nuevo link, no cuentas en pesos');
  await entrar(msg(PE, 'si'));
  check(!/Nequi|Daviplata/.test(de(PE)), 'nunca ve cuentas colombianas');

  console.log('4) Whop confirma el pago → entrega automática');
  const cuerpo = JSON.stringify({ type: 'payment.succeeded', data: { id: 'pay_1', metadata: ch.body.metadata, usd_total: { amount: 7.99 } } });
  await intl.procesarPago(JSON.parse(cuerpo).data, flow);
  const ped = store.todosLosPedidos().find((o) => o.reference === 'pay_1');
  check(ped && ped.producto === 'guias' && ped.moneda === 'USD' && ped.status !== 'PENDIENTE', 'pedido de guía en USD aprobado');
  check(/Pago verificado/.test(de(PE)) && /Guía laboratorio-clinico/.test(de(PE)), 'entrega con la guía correcta');
  check(/\.pdf/.test(de(PE).split('Pago verificado')[1] || ''), 'envía el PDF');
  await intl.procesarPago(JSON.parse(cuerpo).data, flow);
  check(store.todosLosPedidos().filter((o) => o.reference === 'pay_1').length === 1, 'no duplica si Whop repite');

  console.log('5) Colombia por la misma guía → pesos y Nequi como siempre');
  await entrar(msg(CO, 'Hola', { source_type: 'ad', source_id: '111' }));
  check(/31\.900/.test(de(CO)) && !/US\$/.test(de(CO)), 'Colombia ve el precio en pesos');

  console.log('6) México por una guía solo-Colombia → flujo normal en pesos');
  await entrar(msg(MXph, 'Hola', { source_type: 'ad', source_id: '222' }));
  check(!/US\$/.test(de(MXph)), 'sin precio en dólares (la guía no tiene usd)');

  console.log('7) Seguimientos del extranjero que no pagó');
  const P2 = PE;
  const t4 = intl.textoSeguimientoGuia(4, intl.guiaDe(P2), {}, P2);
  check(/US\$5\.99/.test(t4) && /US\$7\.99/.test(t4), 'último seguimiento con descuento a US$5.99');

  console.log(fallos ? `\n✘ ${fallos} fallas` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
