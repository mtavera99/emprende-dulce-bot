// Mensajes que quedan a medias cuando el bot se reinicia (src/entrantes.js).
//   node scripts/test_reinicio.js   (carpeta de datos temporal; no envía nada real)
const fs = require('fs'), os = require('os'), path = require('path');
const DIR = process.env.DATA_DIR = process.env.REINICIO_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'reinicio-'));
for (const k of ['META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_CAPI_TOKEN_CHATS', 'META_ADS_TOKEN']) delete process.env[k];
const R = path.join(__dirname, '../src/'), store = require(R + 'store');
let mal = 0; const check = (ok, t) => { console.log(ok ? '  ✅' : '  ❌', t); if (!ok) mal++; };
const txt = (id, body) => ({ id, type: 'text', text: { body } });
const F = path.join(DIR, 'entrantes.json'), espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Flujo de mentira: guarda el mensaje como el de verdad y contesta
const flow = { visto: [], async handleIncomingMessage(p, m) { flow.visto.push(m.id); store.agregarMensaje(p, { from: 'cliente', text: m.text.body, type: 'text' }); await espera(flow.tarda || 5); store.agregarMensaje(p, { from: 'bot', text: 'respuesta a ' + m.text.body }); } };
(async () => {
  // Proceso anterior: deja anotados varios mensajes
  const T = Date.now() - 60000, A = '573000000001', B = '573000000002', C = '573000000003', D = '573000000004', E = '573000000005', G = '573000000006';
  const f = (id, phone, body, extra = {}) => ({ id, phone, message: txt(id, body), at: T, intentos: 1, ...extra });
  store.agregarMensaje(A, { from: 'bot', text: 'Hola', timestamp: T - 5000 });
  store.agregarMensaje(A, { from: 'cliente', text: 'quiero la guía', type: 'text', timestamp: T + 10 });
  store.agregarMensaje(B, { from: 'cliente', text: 'precio', type: 'text', timestamp: T + 10 });
  store.agregarMensaje(B, { from: 'bot', text: 'vale 31.900', timestamp: T + 900 });
  store.agregarMensaje(E, { from: 'cliente', text: '📷 [Comprobante enviado]', type: 'image', timestamp: T + 10 });
  store.crearPedido(E, { producto: 'guias' });
  fs.writeFileSync(F, JSON.stringify([f('a1', A, 'quiero la guía'), f('a2', A, 'y cuánto vale'), f('b1', B, 'precio'), f('c1', C, 'viejo', { at: Date.now() - 45 * 60000 }), f('d1', D, 'ya van dos', { intentos: 2 }),
    { id: 'e1', phone: E, message: { id: 'e1', type: 'image', image: { id: 'x' } }, at: T, intentos: 1 }]));
  const en = require(R + 'entrantes');

  console.log('1. Al prender');
  const r = await en.recuperar(flow);
  check(r.total === 6 && r.atendidos === 2, 'de 6 anotados contesta los 2 que estaban sin respuesta');
  check(flow.visto.includes('a1') && flow.visto.includes('a2') && !flow.visto.includes('b1'), 'contesta los dos de A y no repite al que ya tenía respuesta');
  const msgsA = store.obtenerConversacion(A).messages; check(msgsA.filter((m) => m.text === 'quiero la guía').length === 1, 'el mensaje del cliente no sale dos veces en el chat');
  check(msgsA.filter((m) => /^respuesta/.test(m.text)).length === 2, 'los dos mensajes quedan con respuesta');
  check(!flow.visto.includes('c1'), 'uno de hace 45 minutos no se contesta');
  check(!flow.visto.includes('d1') && !!store.getLead(D).pidePersona, 'uno que ya falló 2 veces no se repite: avisa en el panel');
  check(!flow.visto.includes('e1') && !!store.getLead(E).pidePersona && store.pedidosDeTelefono(E).length === 1, 'un comprobante con el pedido ya creado lo mira una persona, sin duplicar la venta');
  check(JSON.parse(fs.readFileSync(F, 'utf8')).length === 0, 'el archivo queda vacío');
  check((await en.recuperar(flow)).total === 0, 'una segunda vuelta no hace nada');

  console.log('2. Mientras atiende');
  flow.tarda = 300; const p = en.atender(flow, G, txt('g1', 'hola')); await espera(50);
  check(JSON.parse(fs.readFileSync(F, 'utf8')).map((x) => x.id).join() === 'g1', 'el mensaje queda anotado');
  let salio = null, cerrado = false; const t0 = Date.now(); await en.alCerrar({ close() { cerrado = true; } }, (c) => { salio = c; }, 3000)();
  check(cerrado && salio === 0 && Date.now() - t0 >= 150 && store.obtenerConversacion(G).messages.some((m) => /respuesta a hola/.test(m.text)), 'al apagarse espera a que salga la respuesta'); await p;
  flow.tarda = 1500; const q = en.atender(flow, G, txt('g2', 'demora')); await espera(20); const t1 = Date.now(); await en.alCerrar({ close() {} }, () => {}, 400)();
  check(Date.now() - t1 < 1000 && en.enCurso() === 1, 'si se demora mucho, se apaga y lo deja anotado'); await q;
  let cayo = 0; await en.atender({ handleIncomingMessage: async () => { throw new Error('x'); } }, G, txt('g3', 'z')).catch(() => cayo++); check(cayo === 1 && en.enCurso() === 0, 'una falla del flujo no deja el mensaje pegado');
  check(!en.repetido('m1') && en.repetido('m1') && !en.repetido(undefined) && !en.repetido(undefined), 'el mismo mensaje entregado dos veces se atiende una');

  console.log('3. Servidor de verdad: se apaga con un mensaje en curso y otro proceso lo contesta');
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'reinicio-')), P = '573000000009';
  const cod = (tarda) => `process.env.DATA_DIR='${dir2}';const fw=require('${R}conversationFlow'),wa=require('${R}whatsappService'),st=require('${R}store');for(const k of ['sendTextMessage','sendImage','sendButtons','sendInteractiveButtons','sendList','sendDocument','sendAudio'])wa[k]=async()=>({});wa.markAsRead=async()=>({});
    fw.handleIncomingMessage=async(p,m)=>{st.agregarMensaje(p,{from:'cliente',text:m.text.body,type:'text'});await new Promise(r=>setTimeout(r,${tarda}));st.agregarMensaje(p,{from:'bot',text:'contestado'});};process.env.PORT='${38000 + process.pid % 900}';require('${R}server');`;
  const url = `http://127.0.0.1:${38000 + process.pid % 900}/webhook`;
  const cuerpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { messages: [{ from: P, ...txt('w1', 'hola de verdad') }] } }] }] });
  const { spawn } = require('child_process'); const corre = (c) => spawn(process.execPath, ['-e', c], { env: { ...process.env, DATA_DIR: dir2 }, stdio: 'ignore' });
  // Lo guardado = la última foto + el diario de cambios (src/disco.js), leído sin tocar los archivos del otro proceso
  const lee = () => {
    const f = path.join(dir2, 'conversations.json'); let d = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    for (const x of ['.diario.1', '.diario']) if (fs.existsSync(f + x)) for (const l of fs.readFileSync(f + x, 'utf8').split('\n')) { try { const o = JSON.parse(l); d[o.k] = o.v; } catch (e) { /* línea cortada */ } }
    return (d[P] || {}).messages || [];
  };
  const arriba = async () => { for (let i = 0; i < 60; i++) { try { await fetch(url.replace('/webhook', '/')); return; } catch (e) { await espera(200); } } };
  const h1 = corre(cod(60000)); await arriba(); await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo }); await espera(300);
  h1.kill('SIGKILL'); await new Promise((r) => h1.once('exit', r)); check(lee().length === 1, 'murió de golpe: el mensaje quedó sin respuesta');
  const h2 = corre(cod(10)); await arriba(); await espera(3800); const m = lee();
  check(m.length === 2 && m[1].text === 'contestado', 'el proceso nuevo lo contesta solo, sin duplicarlo');
  h2.kill('SIGTERM'); const cod2 = await new Promise((r) => h2.once('exit', (c) => r(c))); check(cod2 === 0, 'con la orden de Render se apaga bien');
  console.log(mal ? `\n${mal} fallas` : '\nTodo bien'); process.exit(mal ? 1 : 0);
})();
