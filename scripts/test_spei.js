// Prueba local del cobro por transferencia SPEI en México (cuenta propia del dueño), sin Meta, Gemini ni Whop reales.
//   node scripts/test_spei.js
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

(async () => {
  console.log('1) CLABE');
  check(cmx.clabeValida(CLABE) && cmx.clabeValida('0321 8000 0118 3597 19'), 'válida, con o sin espacios');
  check(!cmx.clabeValida('032180000118359718') && !cmx.clabeValida('0321800001183597') && !cmx.clabeValida(''), 'un dígito mal, corta o vacía: no');
  let p = await cliente(), t = await nuevo(p, btn('intl_guia'));
  check(!/CLABE/.test(t) && /whop/.test(t), 'sin cuenta cargada: todo sigue por el link');
  store.updateSettings({ clabeMx: '032180000118359718' }); check(!intl.cuentaMx(), 'una CLABE dañada nunca sale');
  store.updateSettings({ clabeMx: CLABE });

  console.log('2) Datos de pago');
  p = await cliente(); t = await nuevo(p, btn('intl_guia'));
  check(t.includes(CLABE) && /TIT\*\*\* PRU\*\*\*/.test(t) && !/Titular Prueba/.test(t) && /\$149 MXN/.test(t) && /whop/.test(t) && /OXXO/.test(t), 'cuenta, titular tapado, valor y link para OXXO/tarjeta', t);
  check(t.split('\n---\n').pop() === CLABE, 'la CLABE sale sola al final para copiarla');
  check(/El número que sigue es la CLABE para tu transferencia\.\* [^\n]*:$/.test(t.split('\n---\n').slice(-2)[0]), 'justo antes se explica qué es ese número');
  check(!/Nequi|Daviplata|US\$|COP/.test(t), 'sin medios de Colombia');
  t = await nuevo(p, txt('Ok')); check(/Quedo pendiente/.test(t) && !/whop/.test(t), '"Ok": no repite las cuentas', t);
  t = await nuevo(p, txt('me pasa la cuenta')); check(t.includes(CLABE) && !/whop/.test(t), '"la cuenta": solo la cuenta', t);
  t = await nuevo(p, txt('por transferencia')); check(t.includes(CLABE) && !/una persona del equipo/.test(t), 'la pide otra vez: se repite, no va a una persona', t);
  t = await nuevo(p, txt('en Oxxo como es')); check(/whop/.test(t) && /referencia/.test(t) && !t.includes(CLABE) && !/no hay un número de cuenta/.test(t), 'OXXO: pasos del link', t);
  t = await nuevo(p, txt('ya pagué')); check(/captura/.test(t) && !/whop\.com/.test(t), '"ya pagué": pide la captura', t);
  console.log('2b) Nombre del titular (29-dic): tapado, y solo se dice si ya tiene la cuenta y lo necesita');
  p = await cliente(); t = await nuevo(p, txt('¿a nombre de quién está la cuenta?')); check(!/Titular Prueba/.test(t), 'sin haber recibido la cuenta: no se dice', t);
  p = await cliente(); await nuevo(p, btn('intl_guia'));
  for (const x of ['El Beneficiario es Titular Prueba?', 'Es que los asteriscos no me deja ponerlos mi teléfono', 'Ok a nombre de kien?', 'Que nombre pongo', 'Me pide el nombre completo del beneficiario', 'titular']) { t = await nuevo(p, txt(x)); check(/a nombre de \*Titular Prueba\*/.test(t) && /sin asteriscos/.test(t) && /\$149 MXN/.test(t) && !/undefined|null/.test(t), `"${x}" → lo dice`, t); }
  t = await nuevo(p, txt('me pasa la cuenta')); check(/TIT\*\*\* PRU\*\*\*/.test(t) && !/Titular Prueba/.test(t), 'el mensaje de la cuenta sigue tapado', t);
  for (const x of ['Mi nombre es Titular López', 'Le envío mi nombre', '¿Me dan factura a mi nombre?', 'Gracias Manuel', '¿Qué trae la guía?', '¿Cuál es el nombre de la guía?', 'Listo don Titular']) check(!intl.pideTitular(x), `"${x}" → no`);
  whopCae = true; p = await cliente(); t = await nuevo(p, btn('intl_guia')); whopCae = false;
  check(t.includes(CLABE) && !/null|undefined/.test(t), 'si Whop falla, queda la transferencia', t);

  console.log('3) Comprobante');
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ referencia: 'ABC123' }); t = await nuevo(p, img());
  let o = store.pedidosDeTelefono(p)[0];
  check(/Apicultura en México/.test(t) && /acceso/.test(t) && !/19\.900/.test(t), 'cuadra: entrega sola la guía', t);
  check(o && o.status !== 'PENDIENTE' && !pend(p).length && o.montoMxn === 149 && o.amount > 20000 && o.amount < 30000 && o.guia === 'apicultura-mx' && o.reference === 'ABC123' && o.aprobadoPor === 'ia_spei_auto', 'queda como venta aprobada con su valor', JSON.stringify(o));
  t = await nuevo(p, img()); check(store.pedidosDeTelefono(p).length === 1, 'la misma captura otra vez no crea otra venta', t);
  for (const b of ['MANUEL', 'TIT*** PRU***', 'Titular Segundo Prueba', 'Tit Pru', '']) {
    const c = await cliente(); await nuevo(c, btn('intl_guia')); lectura = ok({ beneficiario: b, ...(b ? { cuenta_destino: '' } : {}) }); await nuevo(c, img());
    check((pend(c).length === 1) === (b === 'MANUEL'), `beneficiario "${b}": ${b === 'MANUEL' ? 'lo retiene' : 'entrega'}`);
  }
  // Retenido: el cliente espera y el dueño aprueba a mano
  // 28-dic: el nombre lo escribe quien paga; si se ven los últimos 4 números de la cuenta y son los nuestros, se aprueba
  for (const [x, aprueba] of [[{ beneficiario: 'guia bambu' }, true], [{ beneficiario: 'libros', cuenta_destino: '*9719' }, true], [{ beneficiario: 'JLS', cuenta_destino: CLABE }, true], [{ beneficiario: 'libros', cuenta_destino: '719' }, false],
    [{ beneficiario: 'Titular Prueba', cuenta_destino: '****1111' }, false], [{ beneficiario: 'libros', monto: 49 }, false], [{ beneficiario: 'libros', estado: 'pendiente' }, false], [{ beneficiario: 'libros', cuenta_destino: '646180000000009719' }, false]]) {
    const c = await cliente(); await nuevo(c, btn('intl_guia')); lectura = ok(x); await nuevo(c, img());
    check((pend(c).length === 0) === aprueba, `${JSON.stringify(x).replace(CLABE, 'cuenta completa')}: ${aprueba ? 'entrega' : 'lo retiene'}`);
  }
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ beneficiario: 'Otra Persona', cuenta_destino: '' }); t = await nuevo(p, img()); o = pend(p)[0];
  check(o && /no alcanzo a confirmar/i.test(t) && /TIT\*\*\* PRU/.test(t) && !/Titular Prueba/.test(t) && /no es el titular/.test(o.ocrData.reason), 'otro titular: lo retiene y no revela el nombre', t);
  t = await nuevo(p, txt('muchas gracias')); check(!t, '"gracias": no repite nada', t);
  t = await nuevo(p, txt('la quiero')); check(/Ya tengo tu comprobante/.test(t) && !t.includes(CLABE), 'no le vuelve a mandar la cuenta', t);
  const i = env.length; store.aprobarPedido(o.id, { aprobadoPor: 'operador' }); await flow.enviarEntregaProducto(p, store.getSettings(), { pedidoId: o.id, producto: 'guias' });
  t = env.slice(i).map((e) => e.t).join('\n'); check(/Apicultura en México/.test(t) && /acceso|guia/.test(t) && !/19\.900/.test(t), 'al aprobar, le llega la guía', t);
  check(llamadas.some((l) => /"Purchase"/.test(JSON.stringify(l.body)) && /"currency":"USD","value":7\.49/.test(JSON.stringify(l.body))), 'Meta recibe la compra por su valor');
  const q = await cliente(); await nuevo(q, btn('intl_guia')); lectura = ok({ referencia: 'ABC123' }); await nuevo(q, img());
  check(/ya se usó en otra compra/.test(pend(q)[0].ocrData.reason), 'clave repetida de otro cliente: aviso en el panel');
  for (const [x, re, m] of [[{ cuenta_destino: '****1111' }, /no coincide/, 'otra cuenta'], [{ monto: 49 }, /\$49 MXN/, 'valor menor'], [{ estado: 'pendiente' }, /confirmando/, 'programada'], [{ monto: 0 }, /confirmando/, 'valor ilegible'], [{ beneficiario: '', cuenta_destino: '' }, /confirmando/, 'no se ve el destino']]) {
    p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok(x); t = await nuevo(p, img());
    check(re.test(t) && pend(p).length === 1 && !/coinciden/.test(pend(p)[0].ocrData.reason), `${m}: avisa y queda por revisar`, t);
  }
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ monto: 100 }); await nuevo(p, img()); lectura = ok({ monto: 49 }); t = await nuevo(p, img());
  check(pend(p).length === 1 && pend(p)[0].montoMxn === 149 && !/cuesta/.test(t), 'dos pagos: se suman y los revisa una persona', t);
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ estado: 'rechazada' }); t = await nuevo(p, img());
  check(/no se completó/.test(t) && !pend(p).length, 'rechazada: se lo dice y no crea pago', t);
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok({ tipo: 'ticket_oxxo' }); t = await nuevo(p, img());
  check(/OXXO/.test(t) && !pend(p).length, 'ticket de OXXO: queda pendiente de acreditación', t);
  lectura = { es_comprobante: false }; t = await nuevo(p, img()); check(!pend(p).length, 'una foto cualquiera no crea pago');
  p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = null; t = await nuevo(p, img()); check(pend(p).length === 1 && /no se pudo leer/.test(pend(p)[0].ocrData.reason), 'si falla la lectura, queda por revisar');

  store.updateSettings({ modoAutoEntregaLeona: false }); p = await cliente(); await nuevo(p, btn('intl_guia')); lectura = ok(); await nuevo(p, img());
  check(pend(p).length === 1, 'con la entrega automática apagada en el panel, todo queda por revisar'); store.updateSettings({ modoAutoEntregaLeona: true });

  console.log('4) Textos y Colombia');
  const g = cat.get('apicultura-mx'), l = { intl: true, producto: 'guias', guia: 'apicultura-mx' }, A = '5215510000001';
  const ia = intl.reglasIAGuia(A, g, l);
  check(!ia.includes(CLABE) && !/Titular Prueba/.test(ia) && !/Titular Prueba/.test(intl.textoConfianzaGuia(A, g)) && /los manda el sistema/.test(ia) && !/no está disponible/.test(ia), 'la IA sabe que hay transferencia y no escribe el número');
  check([1, 2, 3, 4].every((x) => !/link/.test(intl.textoSeguimientoGuia(x, g, l, A))) && /captura/.test(intl.textoRescateGuia('datos', g, A)), 'seguimientos hablan de los datos de pago');
  check(/transferencia, OXXO, tarjeta/.test(intl.textoPitchGuia(A, g, l)), 'la presentación nombra la transferencia');
  const C = '573100000003'; await nuevo(C, txt('Hola', '11')); t = await nuevo(C, txt('me pasa la cuenta por favor'));
  check(!t.includes(CLABE) && !/SPEI|OXXO/.test(t), 'Colombia no cambia', t);
  console.log('Número de Estados Unidos que está en México');
  const U = '13055500001'; await nuevo(U, txt('¡Hola! Quiero más información', '12')); store.saveLead(U, { intlDescuento: true });
  t = await nuevo(U, btn('intl_guia')); check(/US\$5\.99/.test(t) && !t.includes(CLABE), 'primero paga en dólares', t);
  t = await nuevo(U, txt('estoy en México como puedo pagar'));
  check(t.includes(CLABE) && /\$119 MXN/.test(t) && /OXXO/.test(t) && !/US\$/.test(t), '"estoy en México como puedo pagar": pesos mexicanos con su descuento, transferencia y OXXO', t);
  t = await nuevo(U, txt('en Oxxo como es')); check(/referencia/.test(t) && !/US\$/.test(t), 'después pide OXXO: sigue en pesos', t);
  const U2 = '13055500002'; await nuevo(U2, txt('Hola', '12')); t = await nuevo(U2, txt('Vivo en la ciudad de México, me la mandas?')); t += await nuevo(U2, btn('intl_guia')); check(/\$149 MXN/.test(t) && t.includes(CLABE), 'lo dice antes de pedir el pago', t);
  const U3 = '13055500003'; await nuevo(U3, txt('Hola', '12')); t = await nuevo(U3, txt('como puedo pagar')); check(/US\$7\.99/.test(t) && !t.includes(CLABE), 'los demás de Estados Unidos no cambian', t);
  check(['estoy en Mexico', 'Vivo aquí en México', 'ahorita ando en México'].every(intl.diceQueEstaEnMexico) && !['soy de México', 'no estoy en México', 'mandan a México?', 'estoy en Texas', 'la guía de México'].some(intl.diceQueEstaEnMexico), 'solo cuenta si dice que está allá');
  console.log(fallos ? `\n✘ ${fallos} fallos de ${n}` : `\n✔ ${n} comprobaciones bien`);
  process.exit(fallos ? 1 : 0);
})().catch((e) => { process.stdout.write(String(e.stack)); process.exit(1); });
