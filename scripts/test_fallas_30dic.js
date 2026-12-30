// 30-dic: "Ya" es sí (Perú) y quien avisa que paga más tarde el mismo día no recibe insistencia. Sin Meta, IA ni Whop reales.
//   node scripts/test_fallas_30dic.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'f30-'));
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
guia('apicultura-pe', { titulo: 'Apicultura en Perú', metaIds: ['13'], base: 'apicultura', pais: 'PE', pen: 22.9, penDescuento: 17.9, penAntes: 39 });

let lectura = null, whopCae = false; const llamadas = [];
const real = global.fetch; let estadosYp = [];
global.fetch = async (url, opts = {}) => {
  if (String(url).startsWith('http://127.0.0.1')) return real(url, opts);
  llamadas.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
  if (/checkout_configurations/.test(url)) return whopCae ? { ok: false, status: 400, json: async () => ({}), text: async () => '' } : { ok: true, status: 200, json: async () => ({ id: 'ch', purchase_url: 'https://whop.com/checkout/ch_1' }) };
  if (/\/payments\/pay_\w+\/status/.test(url)) return { ok: true, status: 200, json: async () => (estadosYp.length > 1 ? estadosYp.shift() : estadosYp[0]) };
  if (/\/payments$/.test(url)) return { ok: true, status: 201, json: async () => ({ id: 'pay_yp' }), text: async () => '' };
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
const t = (p, texto, ad) => nuevo(p, { type: 'text', text: { body: texto }, ...(ad ? { referral: { source_id: ad, headline: 'Guía' } } : {}) });
const whop = () => llamadas.filter((l) => /checkout_configurations/.test(l.url)).slice(-1)[0].body;
const v = require(R + 'ventas'), seg = require(R + 'seguimiento'), H = 3600e3;
const sale = async (p, ms) => { const i = env.length, D = Date.now; Date.now = () => D() + ms; try { await seg.ejecutarRescate15(D() + ms); const c = store.obtenerCandidatosSeguimiento().filter((x) => x.phone === p); return env.slice(i).filter((e) => e.to === p).length + c.length; } finally { Date.now = D; } };
(async () => {
  let r, k = 0, p; const pe = () => `5190000010${10 + ++k}`, mx = () => `52181000010${10 + ++k}`, co = () => `5731000010${10 + ++k}`;
  console.log('1. "Ya" es sí');
  for (const x of ['Ya', 'ya pues', 'Ya porfa', 'ya, envíame', 'Ya gracias', 'ok ya']) check(v.esYaSi(x) && v.aceptaMuestra(x), `sí: ${x}`);
  for (const x of ['Ya listo', 'Ya pagué', 'ya la vi', 'Ya no', 'Ya la tengo, gracias', '¿Ya?', 'ya vendo', 'ya se eso', 'Ya completado']) check(!v.esYaSi(x), `no es sí: ${x}`);
  p = pe(); await t(p, 'hola', '13'); r = await t(p, 'Ya'); check(/muestra\.pdf/.test(r) && !/whop|\/yp\//.test(r), 'Perú: "Ya" a la muestra ofrecida la manda', r);
  store.agregarMensaje(p, { from: 'bot', text: '¿Te paso los datos de pago?', type: 'text' }); r = await t(p, 'Ya'); check(/whop\.com|\/yp\//.test(r), 'Perú: "Ya" a "¿Te paso los datos de pago?" manda el link', r);
  store.agregarMensaje(p, { from: 'bot', text: '¿Pudiste abrir tu link de pago? Te paso los datos otra vez si quieres', type: 'text' }); r = await t(p, 'Ya'); check(!/whop\.com|\/yp\//.test(r), '"Ya" a "¿Pudiste abrir tu link?" no repite el link', r);
  console.log('2. Paga más tarde el mismo día');
  for (const x of ['En la tarde te yapeo', 'Si, en el transcurso del día hago el movimento', 'Perfecto saliendo de la oficina hago el movimiento', 'Si, muy interesante! En un rato deposito, mil gracias', 'Apenas salga de laborar te consigno', 'Si ahorita llego a la casa y hago la transacción']) check(v.pagaMasTarde(x) && v.esPagoPospuesto(x), `más tarde: ${x}`);
  for (const x of ['¿Puedo pagar en la tarde?', 'Ya pagué en la tarde', 'Quiero pagar', 'En la tarde no puedo', 'Trabajo en la tarde', 'La quiero', 'En la noche hago arepas']) check(!v.pagaMasTarde(x), `no: ${x}`);
  const casos = [['Perú', pe, '13', 'En la tarde te yapeo'], ['México', mx, '12', 'Perfecto saliendo de la oficina hago el movimiento'], ['México', mx, '12', 'En un rato deposito, mil gracias'], ['Colombia', co, '11', 'En el transcurso del día hago la transferencia']];
  for (const [pais, num, ad, x] of casos) {
    p = num(); await t(p, 'hola', ad); await t(p, pais === 'Colombia' ? '¿Cómo pago?' : 'comprar'); check(await sale(p, 16 * 60e3) > 0, `${pais}: sin avisar, sí sale el mensaje de los 15 min`);
    p = num(); await t(p, 'hola', ad); await t(p, pais === 'Colombia' ? '¿Cómo pago?' : 'comprar'); r = await t(p, x);
    check(!/whop\.com|\/yp\/|undefined/.test(r) && /precio/.test(r), `${pais}: "${x}" guarda el precio sin repetir los datos`, r);
    const pp = store.getLead(p).pagoPospuesto; check(!!pp, `${pais}: queda anotado`);
    check(await sale(p, 16 * 60e3) === 0 && await sale(p, 3 * H) === 0 && await sale(p, 19 * H) === 0, `${pais}: no se le insiste`);
    await t(p, 'Gracias'); check(await sale(p, 3 * H) === 0, `${pais}: "Gracias" no reactiva la insistencia`);
    if (pp && pp.recordarAt) { const i = env.length, D = Date.now, at = pp.recordarAt + 60e3; Date.now = () => at; await seg.ejecutarRecordatorioPago(at); await seg.ejecutarRecordatorioPago(at + 60e3); Date.now = D; const e = env.slice(i).filter((z) => z.to === p); check(e.length === 1 && !/undefined|NaN/.test(e[0].t) && (pais !== 'Perú' || /S\/ 22\.90/.test(e[0].t)), `${pais}: un solo recordatorio, en su moneda`, JSON.stringify(e)); }
  }
  p = pe(); await t(p, 'hola', '13'); r = await t(p, 'En la tarde te yapeo'); check(/whop\.com|\/yp\//.test(r) && store.getLead(p).pagoPospuesto, 'si aún no tenía el link, se le manda y queda anotado', r);
  check(await sale(p, 16 * 60e3) === 0, 'y tampoco se le insiste');
  console.log('3. "Oki" es "ok"');
  const adios = 'Muchas gracias a ti, un abrazo y que estés muy bien. Quedo a la orden por acá si algún día necesitas algo.';
  for (const x of ['Oki', 'oky', 'Okeo', 'Oki gracias']) check(v.esOkDeCierre(x, adios) && v.esAcuse(x), `cierra la charla: ${x}`);
  check(v.esAfirmacion('Oki') && !v.esOkDeCierre('Oki', '¿Te paso los datos de pago?'), '"Oki" a "¿Te paso los datos de pago?" sigue siendo un sí');
  for (const [num, ad] of [[co, '11'], [mx, '12'], [pe, '13']]) {
    p = num(); await t(p, 'hola', ad); store.agregarMensaje(p, { from: 'bot', text: adios, type: 'text' }); r = await t(p, 'Oki'); check(r === '', '"Oki" a la despedida: no manda cuentas ni link', r);
    store.agregarMensaje(p, { from: 'bot', text: '¿Te paso los datos de pago?', type: 'text' }); r = await t(p, 'Oki'); check(/Nequi|whop\.com|\/yp\//.test(r), '"Oki" a los datos de pago: los manda', r);
  }
  console.log(fallos ? `\n❌ ${fallos} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log('ERROR', e.stack); process.exit(1); });
