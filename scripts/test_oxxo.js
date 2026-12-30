// Prueba local de los pagos de OXXO pendientes de acreditación, sin Meta, Gemini ni Whop reales.
//   node scripts/test_oxxo.js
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


const oxxo = require(R + 'oxxo'), resumen = require(R + 'resumenNegocio'), panel = require(R + 'panel'), metaCapi = require(R + 'metaCapi');
let compras = 0; metaCapi.sendPurchase = async () => { compras++; };
const DIA = 864e5;
const pago = (p, id = 'pay_' + Math.random().toString(36).slice(2, 8)) => ({ id, total: 149, currency: 'mxn', metadata: { phone: p, producto: 'guias', guia: 'apicultura-mx', mxn: '149' } });
const fechaMx = (ms) => { const d = new Date(ms - 6 * 3600e3).toISOString(); return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 16)}`; };
let folio = 0;
const valido = (x = {}) => ok({ tipo: 'ticket_oxxo', referencia: '8710170365392027010800' + (1000 + ++folio), cuenta_destino: '', beneficiario: 'D LOCAL MEXICO SA DE CV', fecha: fechaMx(Date.now() - 3600e3), ...x });
const ticket = (x = {}) => valido({ beneficiario: '', ...x }); // le falta algo: la guía espera
const hoy = () => resumen.calcular({}).hoy.total, ayer = () => resumen.calcular({}).ayer.total;
const deP = (p) => store.pedidosDeTelefono(p);
const espera = () => new Promise((r) => setTimeout(r, 5));

(async () => {
  store.updateSettings({ clabeMx: CLABE, clabeTitularMx: 'Titular Prueba', modoAutoEntregaLeona: true });
  let p, t, i;

  console.log('1) Llega el ticket');
  p = await cliente(); await nuevo(p, btn('intl_guia'));
  lectura = ticket({ estado: 'pendiente' }); t = await nuevo(p, img());
  check(!deP(p).length && !/ya quedó anotado/.test(t), 'la referencia sin pagar no cuenta', t);
  lectura = ticket(); t = await nuevo(p, img()); let o = deP(p)[0];
  check(/ticket de \*OXXO\* por \*\$149 MXN\*/.test(t) && !/\/acceso\//.test(t), 'el cliente sabe que quedó anotado; la guía espera', t);
  check(o.status === 'POR_ACREDITAR' && o.montoMxn === 149 && o.amount > 20000 && o.amount < 30000 && o.guia === 'apicultura-mx', 'queda pendiente de acreditación con su valor', JSON.stringify(o));
  check(hoy().ventas === 1 && hoy().oxxo === 1 && hoy().recaudo === o.amount && hoy().oxxoMonto === o.amount, 'cuenta hoy como venta y se ve aparte', JSON.stringify(hoy()));
  check(!store.pedidosPendientes().length, 'no se mezcla con "Pagos por verificar"');
  await espera(); await nuevo(p, img()); lectura = null; t = await nuevo(p, img());
  check(deP(p).length === 1 && /ya quedó anotado/.test(t), 'otra foto (o una que no se lee) no crea otro pago', t);
  t = await nuevo(p, txt('ok gracias')); check(!/whop|CLABE/.test(t), '"ok gracias": no se le vuelve a cobrar', t);

  console.log('2) Al otro día avisa Whop');
  store.actualizarPedido(o.id, { pagadoAt: Date.now() - DIA, createdAt: Date.now() - DIA });
  check(hoy().ventas === 0 && ayer().ventas === 1 && ayer().oxxo === 1, 'queda en el día del pago');
  i = env.length; const pg = pago(p); await intl.procesarPago(pg, flow); t = env.slice(i).map((e) => e.t).join('\n'); o = deP(p)[0];
  check(o.status === 'VERIFICADO' && o.acreditadoAt && o.reference === pg.id && deP(p).length === 1, 'el mismo pedido queda acreditado, sin duplicar', JSON.stringify(o));
  check(/\/acceso\//.test(t), 'ahí le llega la guía', t);
  check(hoy().ventas === 0 && ayer().ventas === 1 && ayer().oxxo === 0, 'la venta sigue en el día del pago, no en el de hoy', JSON.stringify([hoy(), ayer()]));
  i = env.length; await intl.procesarPago(pg, flow); check(deP(p).length === 1 && env.length === i, 'el aviso repetido no hace nada');

  console.log('3) Guía entregada antes de la confirmación');
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ticket(); await nuevo(p, img()); o = deP(p)[0];
  i = env.length; await oxxo.entregarYa(o, flow); t = env.slice(i).map((e) => e.t).join('\n'); o = deP(p)[0];
  check(/\/acceso\//.test(t) && o.status === 'POR_ACREDITAR' && o.entregadoAt, 'se entrega y sigue pendiente', t);
  i = env.length; compras = 0; await intl.procesarPago(pago(p), flow);
  check(deP(p)[0].status === 'VERIFICADO' && env.length === i && compras === 1, 'al acreditarse no le llega la guía otra vez y la compra se reporta a Meta', JSON.stringify([env.length - i, compras]));

  console.log('4) A mano desde el panel');
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ticket(); await nuevo(p, img()); o = deP(p)[0];
  await oxxo.acreditar(o, flow); check(deP(p)[0].status === 'VERIFICADO', '"Ya entró la plata": acreditado');
  i = env.length; await intl.procesarPago(pago(p), flow); check(deP(p).length === 1 && env.length === i, 'si Whop avisa después, no es otra venta');
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ticket({ monto: 100 }); await nuevo(p, img()); o = deP(p)[0];
  check(/pagó \$100 y la guía cuesta \$149/.test(o.dudas) && !o.entregadoAt, 'valor menor: queda el aviso y no se entrega');
  const antes = hoy().ventas; store.descartarPedido(o.id); check(hoy().ventas === antes - 1, '"No entró": deja de contar');

  console.log('5) Ticket completo y válido: se entrega solo');
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = valido(); const usado = lectura.referencia; t = await nuevo(p, img()); o = deP(p)[0];
  check(/\/acceso\//.test(t) && /Apicultura en México/.test(t) && /\/d\/\S+\/guia/.test(t) && o.status === 'POR_ACREDITAR' && o.entregadoAt && !o.dudas, 'recibe enlace y PDF, y el pago sigue pendiente de acreditación', t);
  t = await nuevo(p, img()); check(deP(p).length === 1, 'el mismo ticket otra vez no crea otra venta', t);
  i = env.length; await intl.procesarPago(pago(p), flow); check(deP(p)[0].status === 'VERIFICADO' && env.length === i, 'al avisar Whop queda acreditado sin repetir la entrega');
  const malos = { 'código de otro cliente': { referencia: usado }, 'sin código': { referencia: '' }, 'código cortado': { referencia: '87101' }, 'valor menor': { monto: 100 }, 'sin valor': { monto: 0 },
    'cobro de otra empresa': { beneficiario: 'TELCEL' }, 'ticket viejo': { fecha: '02/11/2026 10:00' }, 'sin fecha': { fecha: '' }, 'no dice pagado': { estado: 'no_se_ve' } };
  for (const [nombre, x] of Object.entries(malos)) {
    await espera(); const c = await cliente(); await nuevo(c, btn('intl_guia')); lectura = valido(x); t = await nuevo(c, img()); o = deP(c)[0];
    check(o && o.status === 'POR_ACREDITAR' && !o.entregadoAt && o.dudas && !/\/acceso\//.test(t) && /ya quedó anotado/.test(t), `${nombre}: queda anotado y espera`, t + JSON.stringify(o)); store.descartarPedido(o.id);
  }
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = valido({ referencia: '' }); await nuevo(p, img()); lectura = valido(); t = await nuevo(p, img());
  check(deP(p).length === 1 && deP(p)[0].entregadoAt && /\/acceso\//.test(t), 'manda después una foto más clara: ahí se entrega', t);
  await espera(); p = await cliente(); lectura = valido(); t = await nuevo(p, img()); check(!/\/acceso\//.test(t), 'sin haber recibido el link de pago: no se entrega', t); if (deP(p)[0]) store.descartarPedido(deP(p)[0].id);
  store.updateSettings({ modoAutoEntregaLeona: false }); await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = valido(); t = await nuevo(p, img());
  check(!/\/acceso\//.test(t), 'con la entrega automática apagada en el panel, espera', t); store.updateSettings({ modoAutoEntregaLeona: true }); store.descartarPedido(deP(p)[0].id);

  console.log('5b) Año mal leído (29-dic: "2024" en un ticket de 2026)');
  const FX = path.join(process.env.DATA_DIR, 'oxxo_codigos.json'), DADO = '871017041564202701100000149001', malAnio = (f) => f.replace(/\/\d{4} /, '/2024 ');
  const conCodigo = async (x) => { await espera(); const c = await cliente(); await nuevo(c, btn('intl_guia')); const l = fs.existsSync(FX) ? JSON.parse(fs.readFileSync(FX, 'utf8')) : {};
    l['t' + c] = { phone: c, guia: 'apicultura-mx', mxn: 149, at: Date.now(), referencia: DADO }; fs.writeFileSync(FX, JSON.stringify(l)); lectura = valido(x); const r = await nuevo(c, img()), q = deP(c)[0], e = !!q.entregadoAt; store.descartarPedido(q.id); store.actualizarPedido(q.id, { ticket: null }); return { r, e, d: q.dudas }; };
  const bien = fechaMx(Date.now() - 3600e3); let z = await conCodigo({ referencia: DADO, fecha: malAnio(bien) }); check(z.e && /\/acceso\//.test(z.r), 'código que le dimos y año mal leído: se entrega', JSON.stringify(z));
  z = await conCodigo({ referencia: DADO.replace('0000', '00000'), fecha: malAnio(bien) }); check(z.e, 'aunque también lea un número de más en el código', JSON.stringify(z));
  z = await conCodigo({ referencia: '871017099999902701100000149001', fecha: malAnio(bien) }); check(!z.e && /la fecha del ticket/.test(z.d), 'con otro código, el año sí lo frena', JSON.stringify(z));
  z = await conCodigo({ referencia: DADO, fecha: '02/11/2024 10:00' }); check(!z.e && /la fecha del ticket/.test(z.d), 'si el día y el mes tampoco cuadran, espera', JSON.stringify(z));

  console.log('5c) Ticket que no es un pago nuestro (29-dic)');
  await espera(); p = await cliente(); let v0 = hoy().ventas; lectura = ticket({ monto: 500, referencia: '5498857' }); t = await nuevo(p, img());
  check(!deP(p).length && hoy().ventas === v0 && /ticket completo/.test(t) && /a qué cuenta/.test(t) && store.getLead(p).pidePersona, 'nunca recibió el código y no es de D LOCAL: no cuenta, se le pregunta y queda el aviso', t);
  t = await nuevo(p, img()); check(!deP(p).length && /Una persona revisa/.test(t) && !/COMPRAR/.test(t), 'segunda foto igual: no se le repite la pregunta', t);
  t = await nuevo(p, txt('COMPRAR')); check(/CLABE/.test(t), '"COMPRAR": recibe los datos de pago', t);
  await espera(); lectura = valido(); t = await nuevo(p, img()); check(/\/acceso\//.test(t) && deP(p).length === 1, 'y después, con su ticket bueno, recibe la guía', t); store.descartarPedido(deP(p)[0].id);
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); v0 = hoy().ventas; lectura = ticket({ monto: 17, solo_comision: true }); t = await nuevo(p, img());
  check(!deP(p).length && hoy().ventas === v0 && /comisión/.test(t) && !/\/acceso\//.test(t), 'con el link enviado, un ticket que solo trae la comisión tampoco cuenta', t);
  await espera(); { const q = await cliente(); const vq = hoy().ventas; lectura = valido({ monto: 477.76 }); const tq = await nuevo(q, img());
    check(!deP(q).length && hoy().ventas === vq && /ticket completo/.test(tq), 'D LOCAL por otro valor y sin haberle dado el código: es de otra compra, no cuenta', tq);
    await espera(); const q2 = await cliente(); await nuevo(q2, btn('intl_guia')); lectura = valido({ monto: 477.76 }); const t2 = await nuevo(q2, img());
    check(!deP(q2).length && !/\/acceso\//.test(t2), 'con el link enviado, un pago de otro valor tampoco cuenta', t2); }
  await espera(); lectura = valido({ solo_comision: false }); t = await nuevo(p, img()); check(/\/acceso\//.test(t), 'manda después el ticket del pago: se entrega', t); store.descartarPedido(deP(p)[0].id);
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ticket(); await nuevo(p, img()); lectura = ticket({ monto: 17, solo_comision: true }); t = await nuevo(p, img());
  check(deP(p).length === 1 && deP(p)[0].montoMxn === 149 && /ya quedó anotado/.test(t), 'si el pago ya estaba anotado, la foto de la comisión no lo cambia', t); store.descartarPedido(deP(p)[0].id);

  console.log('6) Panel');
  await espera(); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ticket(); await nuevo(p, img());
  const h = panel.render('', {});
  check(/Incluye <b>2 de OXXO pendientes de acreditación/.test(h) && /OXXO pendientes de acreditación<\/span><span class="tag warn">2</.test(h) && /📦 Entregar la guía ya/.test(h), 'resumen y tarjeta del pago');
  check(/OXXO · pendiente de acreditación/.test(h) && /✅ OXXO · acreditado/.test(h), 'en la lista de ventas: amarillo y verde');
  check(!/undefined|NaN/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), 'sin huecos en el panel');
  if (process.env.HTML) fs.writeFileSync(process.env.HTML, h);
  console.log(fallos ? `\n✘ ${fallos} de ${n} mal` : `\n✔ ${n} comprobaciones bien`); process.exit(fallos ? 1 : 0);
})();
