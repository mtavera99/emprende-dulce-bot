// Prueba local del embudo nuevo de los kits normativos (sin Meta ni Gemini).
//   node scripts/test_kits.js
// Usa una carpeta de datos temporal; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u, c) => { enviados.push({ to, tipo: 'imagen', t: u.split('/').pop() + (c ? ' | ' + c : '') }); return {}; };
wa.sendButtons = async (to, body, botones) => { enviados.push({ to, tipo: 'botones', t: body + ' [' + botones.map((b) => b.id + ':' + b.title).join(' | ') + ']', botones }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n + ' <- ' + u, url: u }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const seg = require(R + 'seguimiento');
const kits = require(R + 'kits');
const metaCapi = require(R + 'metaCapi');

let fallos = 0;
function check(cond, msg) { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) fallos++; }
function log(phone, quien, out) {
  console.log(`\n[${phone.slice(-4)}] CLIENTE: ${quien}`);
  out.forEach((e) => console.log(`   → ${e.tipo}: ${e.t.replace(/\n+/g, ' ⏎ ').slice(0, 170)}`));
}
async function txt(phone, body, referral) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'text', text: { body }, ...(referral ? { referral } : {}) });
  const out = enviados.slice(n); log(phone, body, out); return out;
}
async function boton(phone, id, title) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id, title } } });
  const out = enviados.slice(n); log(phone, '🔘 ' + title, out); return out;
}
const todo = (o) => o.map((e) => e.t).join(' \n ');

(async () => {
  // 1. Sanidad: gancho corto sin precios → botón muestra → datos en el chat → PDF → precios → plan → cuentas
  const A = '573100000001';
  let o = await txt(A, '¡Hola! Quiero mi plan de saneamiento!');
  check(o.some((e) => e.tipo === 'botones'), 'sanidad: primer mensaje con botones');
  const g = o.find((e) => e.tipo === 'botones');
  check(g && !/\$\d/.test(g.t), 'primer mensaje sin precios');
  check(g && g.botones.length === 2 && g.botones[0].id === 'muestra' && g.botones[1].id === 'ver_planes', 'botones: muestra y ver precios');
  check(store.getLead(A).step === 'GANCHO_ENVIADO', 'queda en GANCHO_ENVIADO');
  o = await boton(A, 'muestra', '🎁 Sí, la quiero');
  check(/nombre de tu negocio/.test(todo(o)) && !/NIT/.test(todo(o)), 'Sanidad (13-dic): pide solo el nombre del negocio');
  check(!o.some((e) => /prueba-sanidad/.test(e.t)), 'ya no manda el enlace web genérico');
  check(store.getLead(A).step === 'ESPERA_DATOS_MUESTRA', 'queda esperando los datos');
  o = await txt(A, 'Restaurante El Buen Sabor 901.234.567-1');
  const doc = o.find((e) => e.tipo === 'doc');
  check(!!doc && /Planilla_Recepcion_Restaurante_El_Buen_Sabor\.pdf/.test(doc.t), 'envía el PDF con el nombre del negocio');
  check(/\$49\.900/.test(todo(o)) && /\$79\.900/.test(todo(o)) && /Restaurante El Buen Sabor/.test(todo(o)), 'después de la muestra: precios normales y nombre del negocio');
  const lA = store.getLead(A);
  check(lA.muestraChat && lA.muestraDatos.nit === '901.234.567-1', 'guarda la muestra en el lead (muestraChat, datos)');
  // El enlace temporal genera un PDF real
  const tok = doc.url.split('/mc/')[1];
  const m = kits._MUESTRAS.get(tok);
  const pdf = m && kits.generarPdf(m.producto, m.datos);
  check(pdf && pdf.slice(0, 5).toString() === '%PDF-', 'el enlace /mc/<token> genera un PDF real');
  o = await txt(A, '2');
  check(/Nequi/.test(todo(o)) && /\$79\.900/.test(todo(o)), '"2": cuentas del Llave en Mano por $79.900');

  // 2. Datos mal escritos: reintento una vez; una pregunta no se toma como datos
  const B = '573100000002';
  await txt(B, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(B, 'si');
  check(store.getLead(B).step === 'ESPERA_DATOS_MUESTRA', 'escribir "si" al gancho pide los datos');
  o = await txt(B, 'mi correo es cliente@gmail.com');
  check(!o.some((e) => e.tipo === 'doc'), 'un correo no se toma como nombre del negocio');
  o = await txt(B, '3001234567');
  check(!o.some((e) => e.tipo === 'doc') || !/@/.test((store.getLead(B).muestraDatos || {}).nombre || ''), 'correo + número: no sale muestra con el correo');
  o = await txt(B, 'La Fonda de Mary cc 43123456');
  check(o.some((e) => e.tipo === 'doc') && /Fonda/.test((store.getLead(B).muestraDatos || {}).nombre || ''), 'nombre + cédula: envía el PDF');

  // 2b. Nombre y NIT en dos mensajes (caso real del 6-dic): se juntan y sale el PDF
  const B2 = '573100000022';
  await txt(B2, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(B2, 'si');
  o = await txt(B2, 'Delipollos jep');
  check(o.some((e) => e.tipo === 'doc') && /Delipollos/i.test(store.getLead(B2).muestraDatos ? store.getLead(B2).muestraDatos.nombre : ''), 'Sanidad: solo el nombre ya envía el PDF');

  // 2c. Solo el nombre y "sin NIT": sale la muestra con el NIT en blanco (casos reales del 8 y 9-dic)
  const B3 = '573100000023';
  await txt(B3, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(B3, 'si');
  o = await txt(B3, 'Kao coffe gastrobar');
  check(o.some((e) => e.tipo === 'doc') && /Kao/i.test((store.getLead(B3).muestraDatos || {}).nombre || '') && store.getLead(B3).muestraDatos.nit === '__________', 'Sanidad: nombre solo → PDF con el NIT en blanco');
  // 2c2. Asamblea: primero "No tengo el NIT" y luego solo el nombre con número (caso real del 9-dic)
  const B5 = '573100000025';
  await txt(B5, 'Hola, info del Kit Asamblea de Propiedad Horizontal');
  await txt(B5, 'si');
  o = await txt(B5, 'No tengo el NIT.');
  check(/solo el \*nombre del conjunto o edificio\*/.test(todo(o)) && !/No alcancé a leer/.test(todo(o)), '"No tengo el NIT": pide solo el nombre del conjunto');
  o = await txt(B5, 'Mazuren 15.');
  check(o.some((e) => e.tipo === 'doc') && (store.getLead(B5).muestraDatos || {}).nombre === 'Mazuren 15', '"Mazuren 15": envía la convocatoria solo con el nombre');
  // Sanidad: da el nombre y luego "Aún no lo e registrado" (caso real del 10-dic): sale la muestra sin NIT
  const B7 = '573100000027';
  await txt(B7, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(B7, 'si');
  o = await txt(B7, 'Aún no lo e registrado');
  o = await txt(B7, 'Comidas rapidas La Esquina');
  check(o.some((e) => e.tipo === 'doc') && /Esquina/i.test((store.getLead(B7).muestraDatos || {}).nombre || ''), '"Aún no lo e registrado" y luego el nombre: envía la muestra');
  // Nombre con número sin avisar antes: pide el NIT, no dice que no leyó
  const B6 = '573100000026';
  await txt(B6, 'Hola, info del Kit Asamblea de Propiedad Horizontal');
  await txt(B6, 'si');
  o = await txt(B6, 'Torres del Parque 2');
  check(/solo me falta el \*NIT\*/.test(todo(o)), 'nombre con número: pide solo el NIT');

  // 2d. Responde "me gustaría" cuando se le piden los datos: no le dice que no leyó nada
  const B4 = '573100000024';
  await txt(B4, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(B4, 'si');
  o = await txt(B4, 'Me gustaría');
  check(!/No alcancé a leer/.test(todo(o)) && /nombre de tu negocio/.test(todo(o)), '"me gustaría": vuelve a pedir los datos sin decir que no leyó');

  // 3. Ver precios desde el gancho → pitch completo con planes
  const C = '573100000003';
  await txt(C, 'Quiero información del Manual de Procesos Res. 1403 para mi droguería');
  o = await boton(C, 'ver_planes', '💰 Ver precios');
  check(/\$59\.900/.test(todo(o)) && /Plan/.test(todo(o)), 'droguería: "Ver precios" manda los planes');
  o = await txt(C, '1');
  check(/Nequi/.test(todo(o)) && /\$59\.900/.test(todo(o)), 'droguería "1": cuentas por $59.900');

  // 4. Pide precio en el primer mensaje → pitch completo directo
  const D = '573100000004';
  o = await txt(D, 'Hola cuánto vale el plan de saneamiento');
  check(/\$49\.900/.test(todo(o)), 'pregunta el precio de entrada: recibe los planes');

  // 5. Fotomultas: cédula + placa; botón "Blindaje" en vez de "Llave"
  const F = '573100000005';
  await txt(F, 'Quiero mi diagnóstico gratis y precios del Kit Fotomultas');
  check(store.getLead(F).step === 'GANCHO_ENVIADO', 'fotomultas: el anuncio pide "gratis y precios" → gancho con la muestra');
  await boton(F, 'muestra', '🎁 Sí, la quiero');
  o = await txt(F, 'Carlos Pérez 1020304050 placa ABC12D');
  check(o.some((e) => e.tipo === 'doc' && /Diagnostico_Fotomulta_ABC12D/.test(e.t)), 'fotomultas: diagnóstico con la placa');
  const bots = require(R + 'ventas').botonesPitch('fotomultas', {});
  check(bots.some((b) => /Blindaje/.test(b.title)) && !bots.some((b) => /Llave/.test(b.title)), 'fotomultas: botón dice Blindaje, no Llave');

  // 6. Arriendos: cédula + dirección
  const G = '573100000006';
  await txt(G, 'Quiero mi muestra gratis y precios del Kit Arrendador Ley 820');
  await boton(G, 'muestra', '🎁 Sí, la quiero');
  o = await txt(G, 'Ana Gómez 43.123.456 Calle 10 # 20-30 Medellín');
  check(o.some((e) => e.tipo === 'doc' && /Acta_Inventario/.test(e.t)), 'arriendos: acta con la dirección');
  check(store.getLead(G).muestraDatos.direccion === 'Calle 10 # 20-30 Medellín', 'arriendos: guarda la dirección');

  // 7. Rescate a los 15 min propio del kit
  const lA2 = store.getLead('573100000006');
  store.obtenerConversacion(G).ultimoDelCliente = Date.now() - 20 * 60e3;
  store.saveLead(G, { rescate: { ...lA2.rescate, at: Date.now() - 16 * 60e3 } });
  let n = enviados.length; await seg.ejecutarRescate15();
  o = enviados.slice(n).filter((e) => e.to === G);
  check(o.length === 1 && /Ana Gómez/.test(o[0].t) && !/Nequi o con abrir el archivo/.test(o[0].t), 'rescate 15 min: habla de su muestra, no del mensaje de moldes');

  // 8. Seguimientos del kit: sin descuento en 1, 2 y 3; descuento solo en el 4
  const S = '573100000007';
  await txt(S, '¡Hola! Quiero mi plan de saneamiento!');
  store.saveLead(S, { rescate: null });
  const avanzar = async (horas) => {
    store.obtenerConversacion(S).ultimoDelCliente = Date.now() - horas * 3600e3;
    store.saveLead(S, { ultimoSeguimiento: 0 });
    const k = enviados.length; await seg.ejecutarSeguimientos();
    return enviados.slice(k).filter((e) => e.to === S);
  };
  o = await avanzar(0.5);
  check(o.length >= 1 && /nombre de tu negocio/.test(todo(o)) && !/en lugar de/.test(todo(o)), 'seguimiento 1: ofrece la muestra con sus datos, sin descuento');
  check(store.getLead(S).step === 'ESPERA_DATOS_MUESTRA', 'seguimiento 1 deja listo para recibir nombre y NIT');
  o = await avanzar(2.2);
  check(o.length === 1 && /Secretaría de Salud/.test(o[0].t) && /\$49\.900/.test(o[0].t) && !/en lugar de/.test(o[0].t), 'seguimiento 2: dato normativo a precio normal');
  // 20-dic: quien solo saludó se salta el de las 6 h; quien conversó lo recibe
  o = await avanzar(6.5);
  check(o.length === 0, 'seguimiento 3: no le sale a quien solo saludó');
  store.agregarMensaje(S, { from: 'cliente', text: '¿Sirve para una cafetería?' });
  o = await avanzar(6.5);
  check(o.length === 1 && /\$49\.900/.test(o[0].t) && !/en lugar de/.test(o[0].t), 'seguimiento 3: cierre suave sin descuento');
  o = await avanzar(18.5);
  check(o.length === 1 && /en lugar de/.test(o[0].t) && /\$34\.900/.test(o[0].t), 'seguimiento 4: único descuento ($34.900)');
  o = await txt(S, '1');
  check(/Nequi/.test(todo(o)) && /\$34\.900/.test(todo(o)), 'responde "1" después del descuento: cuentas por $34.900');

  // 9. Link de pago opcional
  process.env.LINK_PAGO_SANIDAD = 'https://checkout.example.com/sanidad';
  const P = '573100000008';
  await txt(P, 'Hola cuánto vale el plan de saneamiento');
  o = await txt(P, '1');
  check(/tarjeta de crédito, débito o PSE/.test(todo(o)) && !/checkout\.example\.com/.test(todo(o)), 'con link de pago: avisa que hay tarjeta/PSE sin mandar el link');
  o = await txt(P, 'puedo pagar con tarjeta?');
  check(/checkout\.example\.com\/sanidad/.test(todo(o)) && /Carbonata/.test(todo(o)), 'pide tarjeta: manda el link de pago con el valor');
  delete process.env.LINK_PAGO_SANIDAD;

  // 10. CAPI: external_id siempre y WABA con ctwa_clid
  process.env.META_WABA_ID = '123456789';
  const u = metaCapi.datosUsuario('573001112233', 'clid_x');
  check(u.external_id && u.ph && u.ctwa_clid === 'clid_x' && u.whatsapp_business_account_id === '123456789', 'CAPI: ph + external_id + ctwa_clid + WABA');
  check(!metaCapi.datosUsuario('573001112233', null).whatsapp_business_account_id, 'CAPI: sin clic de anuncio no manda WABA');

  // 11. Moldes no cambia: sigue con su pitch de siempre
  const M = '573100000009';
  o = await txt(M, 'Hola, quiero los +2.000 Moldes de Costura en PDF por $10.000 🧵', { source_id: '120250542591850743', headline: '+2.000 Moldes' });
  check(/2\.420 moldes/.test(todo(o)), 'moldes: pitch de siempre');

  // 25-dic: una droguería que llega por Sanidad pasa a su kit (antes seguía en Sanidad)
  const N0 = '573100000093';
  await txt(N0, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(N0, 'si');
  o = await txt(N0, 'Yo tengo es una Drogueria');
  check(!o.some((e) => e.tipo === 'doc') && /1403/.test(todo(o)), '"Yo tengo es una Drogueria" pasa al kit de droguerías');

  // 14-dic: saludos y frases no son el nombre del negocio; "Ok" tras "no me interesa" no reactiva
  const N1 = '573100000091';
  await txt(N1, '¡Hola! Quiero mi plan de saneamiento!');
  await txt(N1, 'si');
  o = await txt(N1, 'Buenas');
  check(!o.some((e) => e.tipo === 'doc'), '"Buenas" no se toma como nombre del negocio');
  o = await txt(N1, 'Yo tengo es un restaurante');
  check(!o.some((e) => e.tipo === 'doc'), '"Yo tengo es un restaurante" no se toma como nombre');
  o = await txt(N1, 'Carnes Don Pepe');
  check(o.some((e) => e.tipo === 'doc') && /Don Pepe/.test((store.getLead(N1).muestraDatos || {}).nombre || ''), 'después sí toma el nombre real');
  const N2 = '573100000092';
  await txt(N2, '¡Hola! Quiero mi plan de saneamiento!');
  o = await txt(N2, 'Gracias ya no me interesa');
  check(store.getLead(N2).optOut && /no te escribo más/.test(todo(o)), 'no me interesa: opt-out');
  o = await txt(N2, 'Ok');
  check(store.getLead(N2).optOut && o.length === 0, '"Ok" después del opt-out: no responde ni reactiva');
  o = await txt(N2, 'Ok muchas gracias');
  check(store.getLead(N2).optOut, '"Ok muchas gracias": sigue en opt-out');
  o = await txt(N2, 'Pensándolo bien sí quiero el plan');
  check(!store.getLead(N2).optOut, 'si vuelve con interés real, se reactiva');

  console.log(fallos ? `\n✘ ${fallos} fallos` : '\n✔ todo correcto');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
