// Fallas del 26-dic: audio sin respuesta por corte de red, seguir vendiendo a quien no le sirve y foto con los datos del negocio.
//   node scripts/test_fallas_26dic.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fallas26-'));
process.env.GEMINI_API_KEY = 'x'; process.env.GEMINI_BASE_URL = 'http://fake'; process.env.PANEL_TOKEN = 'prueba';
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN', 'AI_PROVIDER', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY']) delete process.env[k];
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
const G = path.join(process.env.DATA_DIR, 'guias', 'paletas-prueba'); fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Paletas Prueba', icono: '🍦', precio: 31900, fichas: 49, keywords: 'paletas prueba', metaIds: ['999'] }));
for (const f of ['guia.pdf', 'muestra.pdf', 'portada.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg']) fs.writeFileSync(path.join(G, f), 'x');
let IA = 'Claro, te cuento.', llamadasIA = 0;
const of = global.fetch;
global.fetch = async (u, o) => (String(u).startsWith('http://fake') ? (llamadasIA++, { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: IA }] }, finishReason: 'STOP' }] }) }) : of(u, o));
const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
let env = [], red = true;
const envio = (f) => async (...a) => { if (!red) throw new Error('fetch failed'); env.push(f(...a)); return {}; };
wa.sendTextMessage = envio((to, t) => 'txt ' + t);
wa.sendImage = envio(() => 'img'); wa.sendAudio = envio(() => 'audio');
wa.sendButtons = wa.sendInteractiveButtons = envio((to, b) => 'btn ' + b);
wa.sendList = envio(() => 'lista'); wa.sendDocument = envio((to, u, n) => 'doc ' + n);
wa.markAsRead = async () => {}; wa.sendTemplate = async () => ({});
wa.downloadMedia = async () => { if (!red) throw new Error('fetch failed'); return { buffer: Buffer.from('x'), mimeType: 'audio/ogg' }; };
const audio = require(R + 'audioService');
let oye = '¿Qué trae el plan?'; audio.transcribe = async () => (oye ? { ok: true, text: oye } : { ok: false, inaudible: true });
const flow = require(R + 'conversationFlow'), store = require(R + 'store'), v = require(R + 'ventas'), ocr = require(R + 'ocrValidator');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) mal++; };
const t = async (p, b) => { env = []; await flow.handleIncomingMessage(p, { type: 'text', text: { body: b } }); return env.join('\n'); };
const foto = async (p, r) => { env = []; ocr.validateReceipt = async () => ({ isValid: false, esComprobante: false, ...r }); await flow.handleImageMessage(p, { id: null }, { buffer: Buffer.from('x'), url: '/x.jpg' }); return env.join('\n'); };
const cuentas = (r) => /Estas son las cuentas/.test(r), vende = (r) => cuentas(r) || /muestra|plan \*1\*|^doc /mi.test(r);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
let k = 101; const nuevo = () => { const p = '573110000' + k; k += 2; store.saveLead(p, { producto: 'sanidad', productoFijado: true, step: 'ESPERA_DATOS_MUESTRA', pitchPendiente: false, status: 'INTERESADO', muestraOfrecidaAt: Date.now() }); store.agregarMensaje(p, { from: 'bot', text: 'Escríbeme el nombre de tu negocio', type: 'text' }); return p; };
const NO = 'Te soy honesta: este plan es para negocios de alimentos y no trae residuos patológicos. Para tu IPS no te sirve, mejor no lo compres 🙏';
(async () => {
  console.log('1. No le sirve');
  let p = nuevo(); IA = NO;
  let r = await t(p, 'Yo soy un consultorio médico de baja complejidad'); check(/honesta/.test(r) && !/No alcancé a leer/.test(r), 'consultorio médico: se le aclara, no se pide el nombre otra vez');
  check(!!store.getLead(p).noLeSirve, 'queda anotado que no le sirve');
  r = await t(p, 'Gracias'); check(!vende(r) && /mucho gusto/i.test(r), '"Gracias": despedida sin ofrecer planes');
  r = await t(p, 'Si'); check(!vende(r), '"Si": no manda las cuentas');
  IA = 'Entiendo, y tienes razón: ese ejemplo es de cocina.'; r = await t(p, 'Pero el ejemplo que me manda no aplica para un consultorio médico'); check(!/doc /.test(r) && /tienes razón/.test(r), '"el ejemplo no aplica": responde la IA, no reenvía la planilla');
  IA = '[ENVIAR_DATOS_PAGO]'; r = await t(p, 'mmm entonces'); check(!cuentas(r), 'aunque la IA pida las cuentas, no salen');
  const conv = store.obtenerConversacion(p); conv.ultimoDelCliente = Date.now() - 3 * 3600e3; conv.messages.forEach((m) => { m.timestamp -= 3 * 3600e3; });
  check(!store.obtenerCandidatosSeguimiento().some((c) => c.phone === p), 'sin seguimientos');
  r = await t(p, 'Quiero pagar, ¿a qué número?'); check(cuentas(r) && !store.getLead(p).noLeSirve, 'si pide pagar de verdad, recibe las cuentas');
  p = nuevo(); IA = NO; await t(p, 'es una ips'); IA = '¡Ah, perfecto! Para la cafetería sí te sirve.'; await t(p, 'pero también tengo la cafetería del edificio'); check(!store.getLead(p).noLeSirve, 'si aclara y sí le sirve, se quita la marca');
  p = nuevo(); r = await t(p, 'Restaurante El Consultorio'); check(/doc /.test(r), 'un restaurante recibe su planilla');
  for (const x of ['Este plan sí te sirve para tu cafetería', 'No te recomiendo comprarla sin ver la muestra del plan', 'La guía no le sirve si no tiene horno, pero sí te sirve para lo demás', 'No te preocupes, el kit te llega por aquí', 'La guía no te va a servir para el motor. Te ayudaría con frenos y electricidad', 'Es una guía visual educativa. No pague si no le sirve']) check(!v.iaDiceNoSirve(x), `no es rechazo: "${x}"`);
  for (const x of ['Cafetería frente a la IPS', 'Veterinaria no, es un asadero', 'La Clínica del Sabor', 'Panadería Consultorio Médico']) check(!v.negocioSinAlimentos(x), `sigue siendo de alimentos: "${x}"`);

  console.log('2. Foto con los datos del negocio');
  const dn = { nombre: 'Asadero Prueba', nit: '900111222-3', direccion: 'Calle 1' };
  p = nuevo(); r = await foto(p, { datosNegocio: dn }); check(/doc /.test(r) && /Asadero Prueba/.test(r) && !/no parece un comprobante/.test(r), 'sin muestra todavía: se le arma con el nombre de la foto');
  r = await foto(p, { datosNegocio: dn }); check(/Recibido/.test(r) && /49\.900/.test(r) && !/no parece un comprobante/.test(r), 'con la muestra ya enviada: confirma los datos y dice qué falta');
  store.saveLead(p, { status: 'ESPERA_PAGO', step: 'ESPERA_PAGO', plan: null }); r = await foto(p, { datosNegocio: dn }); check(!/no parece un comprobante/.test(r), 'esperando el pago: tampoco lo rechaza');
  r = await foto(p, { datosNegocio: { nombre: '', nit: '' } }); check(!/Recibido! 🙌 Ya vi/.test(r), 'foto sin datos: sigue como antes');

  console.log('3. Audio con la red caída');
  flow.pausasRed = [60, 60, 60];
  p = nuevo(); store.saveLead(p, { step: 'MUESTRA_ENVIADA', muestraEnviada: true }); IA = 'El plan trae 10 planillas.'; env = [];
  red = false; await flow.handleIncomingMessage(p, { type: 'audio', audio: { id: 'a1' } }); check(env.length === 0, 'con la red caída no sale nada');
  setTimeout(() => { red = true; }, 90); await esperar(500); check(env.length === 1 && /10 planillas/.test(env[0]), 'cuando vuelve la red, oye el audio y responde una sola vez');
  p = nuevo(); store.saveLead(p, { step: 'MUESTRA_ENVIADA', muestraEnviada: true }); oye = ''; env = []; red = false; await flow.handleIncomingMessage(p, { type: 'audio', audio: { id: 'a2' } }); red = true; await esperar(300);
  check(env.length === 1 && /No alcancé a reproducir/.test(env[0]), 'si no se puede oír, pide que lo escriba (una vez)');
  p = nuevo(); env = []; red = false; await flow.handleIncomingMessage(p, { type: 'audio', audio: { id: 'a3' } }); store.setPaused(p, true); red = true; await esperar(300); check(env.length === 0, 'chat en pausa: no escribe');
  p = nuevo(); store.saveLead(p, { step: 'MUESTRA_ENVIADA', muestraEnviada: true }); env = []; red = false; await flow.handleIncomingMessage(p, { type: 'text', text: { body: '¿Qué trae el plan?' } }); red = true; await esperar(400); check(env.length === 1, 'texto con la red caída: también recibe respuesta');
  console.log('4. "Gracias" después de las cuentas');
  const conCuentas = async (d) => { const x = nuevo(); store.saveLead(x, { step: 'MUESTRA_ENVIADA', muestraEnviada: true, ...d }); await t(x, 'Quiero pagar, ¿a qué número?'); return x; };
  for (const g of ['Gracias', 'Muchas gracias', 'Gracias por la información', 'Ok gracias', 'Listo, muchas gracias', 'Ok', 'Listo', 'Vale']) {
    p = await conCuentas(); IA = 'RESPUESTA IA'; r = await t(p, g); console.log('    ', g, '→', r.replace(/\n/g, ' ').slice(0, 110));
    if (/gracias/i.test(g)) check(/comprobante/.test(r) && !/datos de pago|elegir el plan|MUESTRA\*/.test(r) && !cuentas(r), `"${g}": queda pendiente del comprobante`);
  }
  p = await conCuentas(); await t(p, 'Gracias'); r = await t(p, 'Gracias'); check(r === '', 'segundo "Gracias" seguido: no repite');
  p = await conCuentas(); r = await t(p, 'Buenas tardes'); check(/cuentas están más arriba/.test(r), 'saludo: recuerda dónde están las cuentas');
  p = nuevo(); store.saveLead(p, { step: 'MUESTRA_ENVIADA', muestraEnviada: true }); r = await t(p, 'Gracias'); check(/plan \*1\*/.test(r), 'sin cuentas todavía: sigue ofreciendo como antes');
  console.log('5. Transcripción con texto interno del modelo');
  const sr = audio.sinRazonamiento;
  check(sr('The user wants an exact transcription of the provided audio into Spanish.\nAudio transcript:\n"Buenas noches. ¿Cuánto cuesta la máquina?"\nCheck details:\n- "Buenas noches"\nFormat: Plain text only, no extra intro or outro.Buenas noches.') === 'Buenas noches. ¿Cuánto cuesta la máquina?', 'se queda solo con lo que dijo el cliente');
  check(sr('The user wants an exact transcription. Let me think.') === '', 'si no se puede separar, no se usa');
  for (const x of ['Me interesa el de muebles', 'Quiero el home studio, ¿trae plugins?', 'Mi negocio es The Burger House']) check(sr(x) === x, `audio normal intacto: "${x}"`);
  const { limpio, pide } = await (async () => { const g0 = global.fetch; let n = 0; global.fetch = async () => { n++; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: n === 1 ? 'The user wants an exact transcription.' : 'Hola, ¿qué trae?' }] } }] }) }; };
    const x = await Object.getPrototypeOf(audio)._transcribeWithGemini.call(audio, Buffer.from('x'), 'audio/ogg', 'k'); global.fetch = g0; return { limpio: x.text, pide: n }; })();
  check(limpio === 'Hola, ¿qué trae?' && pide === 2, 'pide la transcripción otra vez y usa la buena');

  console.log('6. Pide otra vez la muestra de la guía');
  p = '573110000991'; store.saveLead(p, { producto: 'guias', guia: 'paletas-prueba', productoFijado: true, pitchPendiente: false, step: 'BOTONES_ENVIADOS', status: 'INTERESADO' }); store.agregarMensaje(p, { from: 'bot', text: 'Hola', type: 'text' });
  r = await t(p, 'Enviame ina miestra'); check(/doc Muestra/.test(r), '"miestra": manda la muestra');
  IA = 'Arribita te la dejé 👆. Si no la ves, escribe "no me llegó".';
  r = await t(p, 'Enviame ina miestra de las paletas'); check((r.match(/^img$/gm) || []).length === 3, 'la pide otra vez: páginas en imágenes');
  r = await t(p, 'Envia muestra'); check(/doc Muestra/.test(r) && !/no me lleg/i.test(r), 'tercera vez: el PDF de nuevo, sin pedirle escribir la frase');
  r = await t(p, 'Envia muestra'); check(/persona del equipo/.test(r) && !!store.getLead(p).pidePersona, 'si insiste: aviso a una persona');

  console.log('6b. "Sí" informal a la oferta de la muestra');
  const seg = '[SEGUIMIENTO 1/4] 🍦 ¿Quieres ver antes unas páginas de *Paletas Prueba*? Escribe *MUESTRA* y te las envío gratis 🎁'; let z = 10;
  const guia = (d) => { const x = '5731100009' + (z++); store.saveLead(x, { producto: 'guias', guia: 'paletas-prueba', productoFijado: true, pitchPendiente: false, step: 'SEGUIMIENTO_1', status: 'INTERESADO', ...d }); store.agregarMensaje(x, { from: 'bot', text: seg, type: 'text' }); return x; };
  IA = '[ENVIAR_DATOS_PAGO]';
  for (const x of ['Si por fa', 'Si', 'Sí por favor', 'Claro qe si quiero una', 'Yo deseo', 'Si me gustaría.', 'Xfa']) { r = await t(guia(), x); check(/doc Muestra/.test(r) && !cuentas(r), `"${x}": manda la muestra`); }
  r = await t(guia({ step: 'DATOS_OFRECIDOS' }), 'Si por fa'); check(/doc Muestra/.test(r) && !cuentas(r), 'aunque antes se le ofrecieron los datos');
  for (const x of ['Deseo hablar con alguien', 'Quiero moldes de ropa deportiva', 'Sí, buenas, para requisitos para carnicería', 'Ok gracias', 'Buenos días', 'Farmiscelanea']) check(!v.aceptaMuestra(x), `no es un sí a la muestra: "${x}"`);
  for (const x of ['Quiero la guía', 'La kiero', 'Quiero comprarla', 'Si, ¿dónde pago?']) { r = await t(guia(), x); check(cuentas(r), `"${x}": manda las cuentas`); }

  console.log('7. Exportación y pauta');
  const ex = require(R + 'exportarChats'), txt = await ex.exportarTexto({ dias: 1 });
  check(/CHAT 01/.test(txt) && !/\+?573110000/.test(txt), 'exporta sin teléfonos completos');
  const viejo = store.obtenerConversacion('573110000101'); viejo.messages.forEach((m) => { m.timestamp = Date.now() - 5 * 864e5; });
  const nn = (x) => (x.match(/^CHAT /gm) || []).length; check(nn(await ex.exportarTexto({ dias: 1 })) === nn(await ex.exportarTexto({})) - 1, '"dias" deja fuera los chats viejos');
  const f = require(R + 'fechas'); let igual = true;
  for (const ms of [0, 1766707200000, Date.now(), 1798261200000 + 5 * 3600e3]) igual = igual && f.corta(ms) === new Date(ms).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }) && f.dia(ms) === new Date(ms).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
  check(igual, 'las fechas salen igual que antes');
  process.env.META_ADS_TOKEN = 'x'; process.env.META_AD_ACCOUNT = 'act_123456'; const pm = require(R + 'pautaMeta'); const g1 = global.fetch; let nf = 0;
  global.fetch = async () => { nf++; if (nf === 1) throw new TypeError('fetch failed'); return { ok: true, json: async () => ({ data: [{ ad_id: '1', spend: '500' }] }) }; };
  let pa = await pm.obtener('2026-12-26', '2026-12-26'); check(pa.total === 500 && !pa.error, 'un corte de un segundo no deja el panel sin pauta');
  global.fetch = async () => { throw new TypeError('fetch failed'); }; await esperar(5);
  pa = await pm.obtener('2026-12-26', '2026-12-26', 1); check(pa.total === 500 && !pa.error, 'si Meta no responde, usa el último dato bueno'); global.fetch = g1;
  console.log(mal ? `\n${mal} fallas` : '\nTodo bien'); process.exit(mal ? 1 : 0);
})();
