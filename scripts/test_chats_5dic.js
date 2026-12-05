// Casos reales del 5-dic (anonimizados) donde el bot respondió mal:
//   node scripts/test_chats_5dic.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'chats5-'));
delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_AUDIO_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const enviados = [];
wa.sendTextMessage = async (to, t) => { enviados.push({ to, tipo: 'texto', t }); return {}; };
wa.sendImage = async (to, u) => { enviados.push({ to, tipo: 'imagen', t: u }); return {}; };
wa.sendButtons = async (to, body) => { enviados.push({ to, tipo: 'botones', t: body }); return {}; };
wa.sendDocument = async (to, u, n) => { enviados.push({ to, tipo: 'doc', t: n }); return {}; };
wa.sendTemplate = async () => { throw new Error('sin plantilla'); };
wa.markAsRead = async () => {};
const store = require(R + 'store');
const flow = require(R + 'conversationFlow');
const rec = require(R + 'recuperacion');

let fallos = 0;
const check = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallos++; };
async function txt(phone, body) {
  const n = enviados.length;
  await flow.handleIncomingMessage(phone, { type: 'text', text: { body } });
  const out = enviados.slice(n);
  console.log(`\n[${phone.slice(-4)}] CLIENTE: ${body}`);
  out.forEach((e) => console.log(`   → ${e.tipo}: ${String(e.t).replace(/\n+/g, ' ⏎ ').slice(0, 160)}`));
  return out;
}
const texto = (out) => out.map((e) => e.t).join(' ');

(async () => {
  // 1. Esperando nombre y NIT, pregunta el precio sin signo de interrogación
  const a = '573001230001';
  store.saveLead(a, { producto: 'bioseguridad', status: 'INTERESADO', step: 'ESPERA_DATOS_MUESTRA', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(a, { from: 'bot', text: 'Escríbeme el nombre y el NIT' });
  let out = await txt(a, 'Cuanto todo.');
  check(out.length && !/No alcancé a leer/.test(texto(out)), '"Cuanto todo." no se toma como datos mal escritos');

  // 2. Esperando datos, comenta que es para una fundación
  const b = '573001230002';
  store.saveLead(b, { producto: 'sanidad', status: 'INTERESADO', step: 'ESPERA_DATOS_MUESTRA', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(b, { from: 'bot', text: 'Escríbeme el nombre y el NIT' });
  out = await txt(b, 'Es para una fundación');
  check(out.length && !/No alcancé a leer/.test(texto(out)), '"Es para una fundación" no se toma como datos mal escritos');

  // 2b. Un nombre sin NIT sí recibe el reintento
  const b2 = '573001230022';
  store.saveLead(b2, { producto: 'sanidad', status: 'INTERESADO', step: 'ESPERA_DATOS_MUESTRA', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(b2, { from: 'bot', text: 'Escríbeme el nombre y el NIT' });
  out = await txt(b2, 'Restaurante La Esquina');
  check(/No alcancé a leer/.test(texto(out)), 'un nombre sin NIT sigue recibiendo el reintento');

  // 3. "Sí" al mensaje de disculpa de la caída teniendo ya los datos de pago: se le cumple lo prometido
  const c = '573001230003';
  store.saveLead(c, { producto: 'sanidad', status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', pitchPendiente: false, productoFijado: true, muestraEnviada: false });
  store.agregarMensaje(c, { from: 'bot', text: rec.textoLibre(c, { producto: 'sanidad' }, { perfil: { nombre: 'Ana' } }) });
  out = await txt(c, 'Sí');
  check(out.length && !/Quedo pendiente de la \*captura/.test(texto(out)), '"Sí" a la disculpa no responde solo "quedo pendiente del comprobante"');
  const c2 = '573001230033';
  store.saveLead(c2, { producto: 'moldes', status: 'ESPERA_PAGO', step: 'DATOS_PAGO_ENVIADOS', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(c2, { from: 'bot', text: rec.textoLibre(c2, { producto: 'moldes' }, { perfil: {} }) });
  out = await txt(c2, 'Sí');
  check(/Nequi/.test(texto(out)), 'moldes: "Sí" a la disculpa reenvía las cuentas');

  // 4. Respuesta automática de WhatsApp Business del cliente: silencio
  const d = '573001230004';
  store.saveLead(d, { producto: 'odontologia', status: 'INTERESADO', step: 'SEGUIMIENTO_3', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(d, { from: 'bot', text: '[PLANTILLA HSM RECUPERACIÓN: x]' });
  out = await txt(d, 'Gracias por tu mensaje. En este momento no podemos responder, pero lo haremos lo antes posible 💬');
  check(out.length === 0, 'no le contesta a una respuesta automática');

  // 5. QR de pago: si está configurado, va una sola vez después de las cuentas
  process.env.QR_PAGO_URL = 'https://ejemplo.test/qr.png';
  const e = '573001230005';
  store.saveLead(e, { producto: 'moldes', status: 'INTERESADO', step: 'BOTONES_ENVIADOS', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(e, { from: 'bot', text: 'pitch' });
  out = await txt(e, 'Sí');
  check(/Nequi/.test(texto(out)) && out.some((x) => x.tipo === 'imagen' && /qr\.png/.test(x.t)), 'con QR_PAGO_URL: cuentas + imagen del QR');
  out = await flow.sendPaymentDetails(e, flow.getSettings(), 10000).then(() => enviados.slice(-1));
  check(!(out[0].tipo === 'imagen'), 'el QR no se repite');
  delete process.env.QR_PAGO_URL;

  // 6. Lead de odontología pregunta "¿De qué planillas hablas?": no se pasa a Sanidad
  const f = '573001230006';
  store.saveLead(f, { producto: 'odontologia', status: 'INTERESADO', step: 'SEGUIMIENTO_3', pitchPendiente: false });
  store.agregarMensaje(f, { from: 'bot', text: '[PLANTILLA HSM RECUPERACIÓN: seguimiento_odontologia_2026]' });
  out = await txt(f, 'De que planillas hablas?');
  check(store.getLead(f).producto === 'odontologia' && !/Saneamiento/.test(texto(out)), '"planillas" no cambia odontología a Sanidad');

  // 7. Ya se le ofrecieron los datos y hace otra pregunta: se responde la duda, no se mandan las cuentas
  process.env.GEMINI_API_KEY = 'prueba';
  const fetchOrig = global.fetch;
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'No necesitas un ingeniero: tú misma lo presentas impreso en la visita, ya va con los datos de tu spa. ¿Te paso los datos para aprovechar la promo de $34.900?' }] } }] }) });
  const g = '573001230007';
  store.saveLead(g, { producto: 'bioseguridad', status: 'INTERESADO', step: 'DATOS_OFRECIDOS', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(g, { from: 'bot', text: 'La norma pide revisarlo al menos una vez al año. ¿Te paso los datos para aprovechar la promo de $34.900?' });
  out = await txt(g, 'Te pregunto y el manual lo da algún ingeniero o cómo puedo yo pasarlo en caso tal una visita');
  check(/ingeniero/.test(texto(out)) && !/Nequi/.test(texto(out)) && !/Te paso los datos/.test(texto(out)), 'pregunta tras la oferta: responde la duda sin cuentas ni repetir la oferta');
  // ...pero un "listo, de una" sí recibe las cuentas
  out = await txt(g, 'Listo de una');
  check(/Nequi/.test(texto(out)), '"Listo de una" tras la oferta: manda las cuentas');
  global.fetch = fetchOrig; delete process.env.GEMINI_API_KEY;

  // 8. Fotomultas: el cliente cuenta su caso en vez de dar los datos → no se le contesta "no alcancé a leer"
  const kitsM = require(R + 'kits');
  const h = '573001230008';
  store.saveLead(h, { producto: 'fotomultas', status: 'INTERESADO', step: 'ESPERA_DATOS_MUESTRA', pitchPendiente: false, productoFijado: true });
  store.agregarMensaje(h, { from: 'bot', text: 'Escríbeme tu nombre, tu cédula y la placa' });
  out = await txt(h, 'Tengo una indebida notificación');
  check(out.length && !/No alcancé a leer/.test(texto(out)), 'fotomultas: "Tengo una indebida notificación" no recibe el reintento');
  // 9. Solo el nombre: igual se arma la muestra
  out = await txt(h, 'William salinas');
  check(out.some((x) => x.tipo === 'doc'), 'fotomultas: con solo el nombre se envía la muestra en PDF');
  // 10. Primer mensaje que pide muestra y precios: el gancho trae el precio desde
  const i2 = '573001230009';
  out = await flow.handleIncomingMessage(i2, { type: 'text', text: { body: 'Quiero mi diagnóstico gratis y precios del Kit Fotomultas' } }).then(() => enviados.filter((x) => x.to === i2));
  check(out.some((x) => /Planes desde \*\$/.test(x.t)), 'primer mensaje con "precios": el gancho muestra el precio desde');
  // 11. Seguimiento 1 de fotomultas/arriendos no habla de "negocio"
  check(!/negocio/.test(kitsM.textoSeguimientoKit(1, 'fotomultas', {}, require(R + 'ventas'))) &&
    !/negocio/.test(kitsM.textoSeguimientoKit(1, 'arriendos', {}, require(R + 'ventas'))), 'seguimiento 1 de fotomultas y arriendos sin "negocio"');
  // 12. La muestra de fotomultas trae la ruta y la lista de documentos (antes salían vacías)
  const R2 = require(R + 'sanidad/render');
  let bloquesVistos = [];
  const origDoc = R2.documentoPDF;
  R2.documentoPDF = (d) => { bloquesVistos = d.bloques; return origDoc(d); };
  const pdf = require(R + 'fotomultas/documentos').muestra({ nombre: 'Prueba', cedula: '1' });
  R2.documentoPDF = origDoc;
  const sinListas = origDoc({ titulo: 'x', negocio: 'x', encabezadoIzq: 'x', encabezadoDer: 'x', pie: 'x', bloques: bloquesVistos.filter((b) => b.t !== 'lista' && b.t !== 'caja') });
  const conListas = origDoc({ titulo: 'x', negocio: 'x', encabezadoIzq: 'x', encabezadoDer: 'x', pie: 'x', bloques: bloquesVistos });
  check(pdf.length > 0 && conListas.length > sinListas.length + 300, 'la muestra de fotomultas dibuja la ruta y la lista de documentos (lista/caja)');

  console.log(fallos ? `\n✘ ${fallos} fallo(s)` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})();
