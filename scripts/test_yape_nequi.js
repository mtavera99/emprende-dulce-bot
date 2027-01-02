// Yape (Perú) → Nequi (Colombia): imagen de 3 pasos, texto, otras formas si no le sale, y el comprobante. Sin Meta, IA ni dLocal reales.
//   node scripts/test_yape_nequi.js
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'yn-'));
for (const k of ['GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'META_ACCESS_TOKEN', 'META_ADS_TOKEN', 'INTL_TASA_COP', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'DLOCALGO_API_URL', 'DLOCALGO_SITIO', 'YAPE_NEQUI_AUTO', 'WHOP_METODOS_PE']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'k', META_CAPI_TOKEN: 'x', META_PIXEL_ID: '1', SILENCIO_DESDE: '23', SILENCIO_HASTA: '23', WHOP_API_KEY: 'k', WHOP_ACCOUNT_ID: 'biz', WHOP_PRODUCT_ID: 'prod', WHOP_PRODUCT_ID_GUIAS: 'prod_guias', WHOP_METODOS_PE: 'ninguno', BOT_WHATSAPP: '573000000000', DLOCALGO_API_KEY: 'llave', DLOCALGO_SECRET_KEY: 'secreto', DLOCALGO_PE: '1', DLOCALGO_QR_PE: '1' });
const G = path.join(process.env.DATA_DIR, 'guias', 'apicultura-pe'); fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ icono: '🐝', precio: 31900, paginas: 60, fichas: 49, unidades: ['Uno', 'Dos'], titulo: 'Apicultura en Perú', metaIds: ['13'], pais: 'PE', pen: 22.9, penDescuento: 17.9, penAntes: 39 }));
for (const f of ['guia.pdf', 'muestra.pdf']) fs.writeFileSync(path.join(G, f), '%PDF-1.4');
fs.writeFileSync(path.join(G, 'portada.jpg'), 'jpg');
let ocr = null, k = 0; const pagos = {};
global.fetch = async (url, o = {}) => {
  url = String(url); const body = o.body && String(o.body).startsWith('{') ? JSON.parse(o.body) : null;
  const ok = (j, s = 200) => ({ ok: s < 400, status: s, json: async () => j, text: async () => JSON.stringify(j) });
  if (/dlocalgo\.com\/v1\/payments$/.test(url)) { const id = `DP-${++k}`; pagos[id] = { id, amount: body.amount, currency: body.currency, status: 'PENDING', status_detail: 'CREATED' }; return ok({ ...pagos[id], redirect_url: `https://checkout.dlocalgo.com/validate/${id}` }); }
  const m = /dlocalgo\.com\/v1\/payments\/(DP-\d+)$/.exec(url); if (m) return ok(pagos[m[1]]);
  if (/generateContent/.test(url)) return ocr && /auditor/.test(o.body) ? ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(ocr) }] } }] }) : ok({}, 400);
  return ok({});
};
const R = path.join(__dirname, '../src/'), wa = require(R + 'whatsappService'), env = [];
wa.sendTextMessage = async (to, t) => { env.push({ to, t }); return {}; }; wa.sendImage = async (to, u, c) => { env.push({ to, t: `[IMG ${u}] ${c || ''}` }); return {}; };
wa.sendButtons = async (to, b) => { env.push({ to, t: b }); return {}; }; wa.sendList = async (to, b) => { env.push({ to, t: b }); return {}; }; wa.sendDocument = async (to, u, n) => { env.push({ to, t: n + ' <- ' + u }); return {}; }; wa.markAsRead = async () => {};
const store = require(R + 'store'), flow = require(R + 'conversationFlow'), Y = require(R + 'yapeNequi'), intl = require(R + 'internacional'), cat = require(R + 'guias/catalogo');
const log = console.log; console.log = (...a) => (/^\[/.test(String(a[0])) ? null : log(...a)); console.error = () => {}; console.warn = () => {};
let n = 0, fallos = 0; const check = (c, m, v) => { n++; console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) { fallos++; if (v !== undefined) console.log('     →', String(v).slice(0, 700)); } };
const t = async (p, texto, ad) => { const i = env.length; await flow.handleIncomingMessage(p, { type: 'text', text: { body: texto }, ...(ad ? { referral: { source_id: ad, headline: 'Guía' } } : {}) }); return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const foto = async (p, j) => { ocr = j; const i = env.length; await flow.handleImageMessage(p, { id: 'x' }, { buffer: Buffer.from('img'), mimeType: 'image/jpeg', url: '/panel/media/a.jpg' }); ocr = null; return env.slice(i).filter((e) => e.to === p).map((e) => e.t).join('\n---\n'); };
const BUENO = { es_comprobante: true, app: 'yape', a_colombia: true, destino: 'nequi', monto_soles: 12.9, comision_soles: 10, recibe_cop: 12300, celular_destino: '**** 567', beneficiario: 'Ana P. Gil', operacion: '80024120560', fecha: '', estado: 'en_proceso' };
const set = (x) => store.updateSettings(x);
(async () => {
  let r, p = '51911111101';
  set({ nequiNumero: '3001234567', nequiTitular: 'Ana Pérez' });
  await t(p, 'Hola, quiero más información', '13');
  r = await t(p, 'Comprar'); check(/\[IMG .*tarjetas\/[a-f0-9]{20}\.png\]/.test(r) && /Paga directo con tu Yape/.test(r), 'primer mensaje de pago: lleva la imagen de 4 pasos del link', r);
  r = await t(p, 'Dame el yape'); check(!/3001234567|Remesas/.test(r) && /\[IMG .*tarjetas/.test(r) && /en 4 pasos/.test(r) && /Solicitar aprobación/.test(r) && /Aprobar compras/.test(r) && /dlocalgo\.com/.test(r) && /Confirmar pago/.test(r) && !/dlocal(?!go\.com)/i.test(r.replace(/https\S+/g, '')), 'Remesas apagado, pide el Yape: imagen y los 3 pasos del link', r);
  { const z = '51911111102'; await t(z, 'Hola, quiero más información', '13'); r = await t(z, 'QR'); check(!/\[IMG/.test(r) && /DNI/.test(r), 'quien pide el QR no recibe la imagen del link', r);
    const y = '51911111103'; await t(y, 'Hola, quiero más información', '13'); r = await t(y, 'Pásame tu número de yape'); check(/\[IMG/.test(r) && /en 4 pasos/.test(r), 'pide el número sin haber visto las cuentas: imagen y pasos', r);
    const i0 = env.length; await require(R + 'tutorialYape').enviar(y, { enviarImagen: async () => { throw new Error('x'); } }, 22.9); check(env.length === i0, 'si la imagen falla no se rompe el mensaje'); }

  set({ yapeNequiDepto: 'Cundinamarca', yapeNequiNombre: 'Ana María Pérez Gil' });
  check(Y.activo() && Y.cuenta().nombres === 'Ana María' && Y.cuenta().apellidos === 'Pérez Gil', 'se enciende con el departamento; separa nombres y apellidos');
  const png = Y.render(Y.cuenta(), 22.9); check(png.length > 20000 && png.slice(1, 4).toString() === 'PNG', 'dibuja la imagen');
  for (const x of ['Dame el yape', 'Pásame tu número de yape', '¿Cuál es el yape?', 'Yape', 'Comprar, enviar Yape y nombre']) {
    p = `5191111120${n % 10}${n}`; await t(p, 'Hola, quiero más información', '13'); r = await t(p, x);
    check(/\[IMG .*\/tarjetas\/[a-f0-9]{20}\.png\]/.test(r) && /Remesas/.test(r) && /Quiero yapear/.test(r) && /Nequi/.test(r) && /3001234567/.test(r) && /Ana María/.test(r) && /Cundinamarca/.test(r) && /captura/.test(r), `"${x}": imagen y los pasos con los datos`, r);
  }
  check(/Envía \*S\/ 12\.90\*/.test(r) && /S\/ 10 de comisión/.test(r) && /en total pagas \*S\/ 22\.90\*/.test(r), 'envía 12,90 y con la comisión paga 22,90 en total', r);
  check(r.indexOf('Remesas') < r.indexOf('dlocalgo.com') && /elige \*Yape\*/.test(r) && /\*QR\*/.test(r), 'después van el link directo y el QR', r);
  const archivo = r.match(/tarjetas\/([a-f0-9]{20}\.png)/)[1]; check(!!require(R + 'tarjetas').ruta(archivo), 'la imagen se puede abrir en /tarjetas');
  const L = store.getLead(p); check(L.status === 'ESPERA_PAGO' && L.yapeNequiPen === 22.9, 'queda esperando el pago');

  r = await t(p, 'Ok'); check(/Quedo pendiente/.test(r) && !/3001234567/.test(r), '"Ok": queda pendiente, sin repetir', r);
  r = await t(p, 'Número?'); check(/3001234567/.test(r) && !/\[IMG/.test(r) && /no me sale/.test(r), 'pide el número otra vez: solo los datos', r);
  r = await t(p, 'El número de yape'); check(/persona|ayud/i.test(r), 'insiste de nuevo: lo ayuda una persona', r);

  const q = '51911111301'; await t(q, 'Hola, quiero más información', '13'); await t(q, 'Dame el yape');
  r = await t(q, 'No me sale Remesas'); check(/dlocalgo\.com/.test(r) && /QR/.test(r) && !/3001234567/.test(r), '"No me sale": van las otras formas', r);
  for (const x of ['no tengo esa opción', 'no me deja enviar a Colombia', 'hay otra forma?', 'muy cara la comisión']) check(Y.noLeSale(x), `no le sale: "${x}"`);
  for (const x of ['no me sale la muestra', 'ya envié', 'no me abre el pdf', 'Dame el yape', 'sí']) check(!Y.noLeSale(x), `no es eso: "${x}"`);

  const c1 = '51911111401'; await t(c1, 'Hola, quiero más información', '13'); await t(c1, 'Dame el yape');
  r = await t(c1, 'Ya yapeé'); check(/captura/.test(r) && !/correo/.test(r), '"Ya yapeé": pide la captura', r);
  r = await foto(c1, BUENO); let o = store.pedidosDeTelefono(c1);
  check(o.length === 1 && o[0].status === 'PENDIENTE' && o[0].reference === 'YN-80024120560' && o[0].amount === 12300 && o[0].pais === 'PE', 'comprobante bueno: queda por verificar con el valor en pesos', JSON.stringify(o));
  check(/Recibí tu comprobante/.test(r) && !/acceso\//.test(r), 'le avisa que lo está confirmando, sin entregar', r);
  r = await t(c1, 'ok gracias'); check(!/3001234567/.test(r), 'después del comprobante no repite los datos', r);
  store.aprobarPedido(o[0].id, { reference: o[0].reference, aprobadoPor: 'operador' }); let i = env.length;
  await flow.enviarEntregaProducto(c1, store.getSettings(), { pedidoId: o[0].id, producto: 'guias' }); check(env.slice(i).some((e) => /acceso\//.test(e.t)), 'al aprobarlo en el panel se entrega la guía');

  process.env.YAPE_NEQUI_AUTO = '1';
  const c2 = '51911111402'; await t(c2, 'Hola, quiero más información', '13'); await t(c2, 'Dame el yape');
  r = await foto(c2, BUENO); o = store.pedidosDeTelefono(c2); check(o[0].status === 'PENDIENTE' && /ya se usó/.test(o[0].notas), 'captura repetida de otro cliente: no se entrega', JSON.stringify(o));
  const c3 = '51911111403'; await t(c3, 'Hola, quiero más información', '13'); await t(c3, 'Dame el yape');
  r = await foto(c3, { ...BUENO, operacion: '999', celular_destino: '300 999 1111' }); check(store.pedidosDeTelefono(c3)[0].status === 'PENDIENTE' && /termina en 111/.test(store.pedidosDeTelefono(c3)[0].notas), 'otro celular: por verificar');
  const c4 = '51911111404'; await t(c4, 'Hola, quiero más información', '13'); await t(c4, 'Dame el yape');
  r = await foto(c4, { ...BUENO, operacion: '80024999' }); check(/acceso\//.test(r) && ['VERIFICADO', 'ENTREGADO'].includes(store.pedidosDeTelefono(c4)[0].status), 'con la entrega automática encendida, si todo cuadra sale sola', r);
  const c6 = '51911111406'; await t(c6, 'Hola, quiero más información', '13'); await t(c6, 'Dame el yape');
  r = await foto(c6, { ...BUENO, operacion: '80025000', monto_soles: 5 }); check(store.pedidosDeTelefono(c6)[0].status === 'PENDIENTE' && /menor/.test(store.pedidosDeTelefono(c6)[0].notas), 'envió menos: por verificar');
  delete process.env.YAPE_NEQUI_AUTO;
  const c5 = '51911111405'; await t(c5, 'Hola, quiero más información', '13'); await t(c5, 'Dame el yape');
  r = await foto(c5, { es_comprobante: false, app: 'otro', a_colombia: false, destino: '', monto_soles: 0 }); check(!store.pedidosDeTelefono(c5).length, 'otra foto no crea un pedido', r);
  r = await foto(c5, { ...BUENO, app: 'pagoefectivo', a_colombia: false, destino: '' }); check(!store.pedidosDeTelefono(c5).length && /confirmando/.test(r), 'captura de PagoEfectivo: sigue por dLocal', r);
  r = await foto(c5, { ...BUENO, operacion: '7', estado: 'rechazado' }); check(!store.pedidosDeTelefono(c5).length && /no se completó/.test(r), 'envío rechazado: se lo dice', r);

  const g = cat.get('apicultura-pe'); check(/YAPE/.test(intl.reglasIAGuia('51911111101', g, {})) && !/3001234567|Ana/.test(intl.reglasIAGuia('51911111101', g, {})), 'la IA conoce el método sin los datos');
  const d = '51911111501'; await t(d, 'Hola, quiero más información', '13'); r = await t(d, 'QR'); check(/DNI/.test(r) && !/3001234567/.test(r), 'quien escribe QR sigue por el QR', r);
  r = await t('51911111502', 'Hola, quiero más información', '13'); r = await t('51911111502', '¿Aceptan Plin?'); check(/PagoEfectivo/.test(r) && !/Remesas/.test(r), 'Plin sigue como antes', r);
  console.log(fallos ? `\n❌ ${fallos} de ${n} fallaron` : `\n✅ ${n} comprobaciones bien`); process.exit(fallos ? 1 : 0);
})().catch((e) => { log('ERROR', e); process.exit(1); });
