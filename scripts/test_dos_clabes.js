// 2-ene: dos CLABE de México, turnadas por cliente (o solo una). Datos inventados.
//   node scripts/test_dos_clabes.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'spei-'));
for (const k of ['GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'INTL_TASA_COP', 'GEMINI_BASE_URL', 'GEMINI_MODEL']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'k', META_CAPI_TOKEN: 'x', META_PIXEL_ID: '1', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', WHOP_API_KEY: 'k', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'prod', WHOP_PRODUCT_ID_GUIAS: 'prod_guias', WHOP_METODOS_MX: 'oxxo,spei', BOT_WHATSAPP: '573000000000', NEQUI_TITULAR: 'Titular Prueba' });
const guia = (slug, extra) => {
  const G = path.join(process.env.DATA_DIR, 'guias', slug);
  fs.mkdirSync(G, { recursive: true });
  fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], ...extra }));
  for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
  fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');
};
guia('apicultura', { titulo: 'Apicultura desde Cero', metaIds: ['11'] });
guia('apicultura-mx', { titulo: 'Apicultura en México', metaIds: ['12'], base: 'apicultura', pais: 'MX', mxn: 149, mxnDescuento: 119, mxnAntes: 289, usd: 7.99, usdDescuento: 5.99 });

let lectura = null, whopCae = false; const llamadas = [];
global.fetch = async (url, opts = {}) => {
  llamadas.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
  if (/checkout_configurations/.test(url)) return whopCae ? { ok: false, status: 400, json: async () => ({}), text: async () => '' } : { ok: true, status: 200, json: async () => ({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) };
  if (/generateContent/.test(url)) return lectura ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(lectura) }] } }] }), text: async () => '' } : { ok: false, status: 400, text: async () => '', json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
};
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const env = [];
wa.sendTextMessage = async (to, t) => { env.push({ to, t }); return {}; };
wa.sendImage = async (to, u) => { env.push({ to, t: u }); return {}; };
wa.sendButtons = async (to, b, x) => { env.push({ to, t: b + JSON.stringify(x) }); return {}; };
wa.sendList = async (to, b) => { env.push({ to, t: b }); return {}; };
wa.sendDocument = async (to, u, n) => { env.push({ to, t: n + ' <- ' + u }); return {}; };
wa.markAsRead = async () => {};
wa.downloadMedia = async () => ({ buffer: Buffer.from('x'), mimeType: 'image/jpeg' });
const store = require(R + 'store'), flow = require(R + 'conversationFlow'), intl = require(R + 'internacional'), cmx = require(R + 'comprobanteMx'), cat = require(R + 'guias/catalogo');
console.log = ((o) => (...a) => (/^\[/.test(String(a[0])) ? null : o(...a)))(console.log); console.error = () => {};
let n = 0, fallos = 0;
const check = (c, m, v) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) { fallos++; if (v !== undefined) console.log('     →', String(v).slice(0, 400)); } };
const nuevo = async (p, m) => { const i = env.length; await flow.handleIncomingMessage(p, m); return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const txt = (body, id) => ({ type: 'text', text: { body }, ...(id ? { referral: { source_type: 'ad', source_id: id } } : {}) });
const btn = (id) => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title: id } } });
const img = () => ({ type: 'image', image: { id: 'm' + Math.random() } });
const CLABE = '032180000118359719'; // CLABE de ejemplo pública
const ok = (x = {}) => ({ es_comprobante: true, tipo: 'transferencia', banco: 'BBVA', monto: 149, cuenta_destino: '**** 9719', beneficiario: 'Titular Prueba', ordenante: 'Cliente Uno', referencia: 'RASTREO' + Math.random().toString(36).slice(2, 8), estado: 'exitosa', ...x });
let k = 100;
const cliente = async () => { const p = '52155100' + (++k + 10000); await nuevo(p, txt('¡Hola! Quiero más información', '12')); return p; };
const pend = (p) => store.pedidosDeTelefono(p).filter((o) => o.status === 'PENDIENTE');

const dv = (c) => c + ((10 - ([...c].reduce((s, d, i) => s + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0) % 10)) % 10);
const DOS = dv('71000000000012345');
const cual = (t) => (t.includes(CLABE) ? 1 : 0) + (t.includes(DOS) ? 2 : 0);
(async () => {
  store.updateSettings({ clabeMx: CLABE, clabeTitularMx: 'Titular Prueba', modoAutoEntregaLeona: true });
  let p = await cliente(), t = await nuevo(p, btn('intl_guia')); check(cual(t) === 1, 'con una sola cuenta: la de siempre', t);
  const viejo = p;
  store.updateSettings({ clabeMx2: DOS, clabeTurno: 'turnar' });
  const cta = []; const tels = [];
  for (let i = 0; i < 6; i++) { p = await cliente(); tels.push(p); t = await nuevo(p, btn('intl_guia')); cta.push(cual(t)); }
  check(cta.filter((x) => x === 1).length === 3 && cta.filter((x) => x === 2).length === 3 && cta.every((x, i) => !i || x !== cta[i - 1]), 'turnadas: una y una', cta.join());
  t = await nuevo(tels[0], txt('me pasa la cuenta')); check(cual(t) === cta[0], 'si la pide otra vez, le sale la misma', t);
  const a2 = tels[cta.indexOf(2)], a1 = tels[cta.indexOf(1)];
  t = await nuevo(a2, txt('¿a nombre de quién está la cuenta?')); check(/NVIO/.test(t), 'el titular sale con el banco de su cuenta', t);
  lectura = ok({ cuenta_destino: '****' + DOS.slice(-4) }); t = await nuevo(a2, img()); check(/Pago verificado/.test(t), 'pago a la segunda cuenta: entrega sola', t);
  check(new RegExp('NVIO ···' + DOS.slice(-4)).test(store.pedidosDeTelefono(a2)[0].notas), 'el pedido dice a qué cuenta entró');
  lectura = ok({ cuenta_destino: '****' + CLABE.slice(-4) }); t = await nuevo(a1, img()); check(/Pago verificado/.test(t), 'pago a la primera: entrega sola', t);
  store.updateSettings({ clabeTurno: '2' });
  for (let i = 0; i < 3; i++) { p = await cliente(); t = await nuevo(p, btn('intl_guia')); check(cual(t) === 2, 'solo la 2', t); }
  t = await nuevo(viejo, txt('me pasa la cuenta')); check(cual(t) === 2, 'quien tenía la 1 recibe ahora la 2', t);
  lectura = ok({ cuenta_destino: CLABE }); t = await nuevo(viejo, img()); check(/Pago verificado/.test(t), 'pero si ya pagó a la 1, también vale', t);
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ cuenta_destino: '****1111' }); t = await nuevo(p, img()); check(/no coincide/.test(t) && pend(p).length === 1, 'otra cuenta: a revisar', t);
  const TRES = dv('64618000000012345'), CUATRO = dv('72296900000012345');
  store.updateSettings({ clabeMx3: TRES, clabeMx4: CUATRO, clabeTurno: 'sin1' }); const v = { l: 0, 2: 0, 3: 0, 4: 0 };
  for (let i = 0; i < 6; i++) { p = await cliente(); t = await nuevo(p, btn('intl_guia')); if (t.includes(CLABE)) v.l++; if (t.includes(DOS)) v[2]++; if (t.includes(TRES)) v[3]++; if (t.includes(CUATRO)) v[4]++; }
  check(v.l === 0 && v[2] === 2 && v[3] === 2 && v[4] === 2, 'cuatro cuentas, turnar menos la 1: dos clientes a cada una', JSON.stringify(v));
  lectura = ok({ cuenta_destino: '****' + CLABE.slice(-4) }); t = await nuevo(p, img()); check(/Pago verificado/.test(t), 'y un pago a la 1 sigue valiendo', t);
  // Otro titular en la 3
  store.updateSettings({ clabeMx4: '', clabeTitularMx3: 'Otro Ejemplo', clabeTurno: '3' }); p = await cliente(); t = await nuevo(p, btn('intl_guia'));
  check(t.includes(TRES) && /OTR\*\*\* EJE\*\*\*/.test(t) && !/TIT\*\*\*/.test(t), 'la 3 sale con su propio titular tapado', t);
  t = await nuevo(p, txt('¿a nombre de quién está la cuenta?')); check(/Otro Ejemplo/.test(t), 'y si lo pregunta, el nombre correcto', t);
  lectura = ok({ cuenta_destino: '', beneficiario: 'Otro Ejemplo' }); t = await nuevo(p, img()); check(/Pago verificado/.test(t), 'comprobante sin cuenta, con ese titular: vale', t);
  t = await nuevo(viejo, txt('hola')); store.updateSettings({ clabeTurno: '1' }); p = await cliente(); t = await nuevo(p, btn('intl_guia')); check(/TIT\*\*\* PRU\*\*\*/.test(t) && t.includes(CLABE), 'la 1 sigue con el suyo', t);
  lectura = ok({ cuenta_destino: '', beneficiario: 'Otro Ejemplo' }); t = await nuevo(p, img()); check(/Pago verificado/.test(t), 'pagó a otra de las nuestras sin que se vea la cuenta: vale', t);
  // Littio (STP) descansa una hora después de cada pago
  store.updateSettings({ clabeTurno: 'turnar' }); const w = [];
  for (let i = 0; i < 4; i++) { p = await cliente(); t = await nuevo(p, btn('intl_guia')); w.push(t.includes(TRES) ? 3 : t.includes(DOS) ? 2 : 1); }
  check(!w.includes(3) && w.includes(1) && w.includes(2), 'la de STP que acaba de recibir un pago descansa', w.join());
  for (const o of store.todosLosPedidos()) o.createdAt -= 2 * 3600e3;
  w.length = 0; for (let i = 0; i < 3; i++) { p = await cliente(); t = await nuevo(p, btn('intl_guia')); w.push(t.includes(TRES) ? 3 : t.includes(DOS) ? 2 : 1); }
  check(w.slice().sort().join() === '1,2,3', 'pasada la hora vuelve al turno', w.join());
  store.updateSettings({ clabeMx2: '', clabeMx3: '', clabeMx4: '' }); p = await cliente(); t = await nuevo(p, btn('intl_guia')); check(cual(t) === 1, 'sin la segunda guardada, sale la primera', t);
  console.log(`\n${n - fallos} de ${n} bien`); process.exit(fallos ? 1 : 0);
})();
