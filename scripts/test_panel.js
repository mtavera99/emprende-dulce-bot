// Panel por partes, país, avisos al celular, notas de voz y guardado en diario. node scripts/test_panel.js
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-'));
Object.assign(process.env, { DATA_DIR: dir, PANEL_TOKEN: 'tk-prueba', META_ACCESS_TOKEN: '', META_PHONE_NUMBER_ID: '', META_ADS_TOKEN: '', META_AD_ACCOUNT: '' });
const R = path.join(__dirname, '..', 'src') + '/';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let mal = 0;
const check = (ok, que, extra = '') => { if (!ok) mal++; console.log(`${ok ? '  ✅' : '  ❌'} ${que}${ok || !extra ? '' : ` → ${String(extra).slice(0, 200)}`}`); };
const store = require(R + 'store'), panel = require(R + 'panel'), paises = require(R + 'paises'), avisos = require(R + 'avisos'), voz = require(R + 'notaVoz'), resumen = require(R + 'resumenNegocio');
const CO = (i) => `5730000${String(10000 + i)}`, MX = (i) => `5215500${String(10000 + i)}`;

(async () => {
  console.log('1. Guardado en diario');
  store.agregarMensaje(CO(1), { from: 'cliente', text: 'hola' }); store.saveLead(CO(1), { producto: 'guias', guia: 'arepas-negocio' });
  const diario = path.join(dir, 'conversations.json.diario');
  check(fs.existsSync(diario) && !fs.existsSync(path.join(dir, 'conversations.json')), 'un mensaje solo agrega al diario');
  const disco = require(R + 'disco');
  const leer = () => { const d = fs.existsSync(path.join(dir, 'conversations.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'conversations.json'), 'utf8')) : {}; disco.abrir(path.join(dir, 'conversations.json'), d); return d; };
  check(leer()[CO(1)].messages[0].text === 'hola', 'si el proceso muere de golpe, al prender se recupera');
  const f = path.join(dir, 'x.json'), d = { a: 1 }, X = disco.abrir(f, d);
  for (let i = 0; i < 400; i++) { d['k' + i] = { i }; X.guardar('k' + i); }
  const p = X.rehacer(); d.k5 = { i: 'nuevo' }; X.guardar('k5'); await p;
  const foto = JSON.parse(fs.readFileSync(f, 'utf8')); check(Object.keys(foto).length === 401, 'la foto trae todo'); const d2 = foto; disco.abrir(f, d2);
  check(d2.k5.i === 'nuevo' && !fs.existsSync(f + '.diario.1'), 'un cambio durante la foto no se pierde');
  fs.appendFileSync(f + '.diario', '{"k":"k6","v":{"i":'); const d3 = JSON.parse(fs.readFileSync(f, 'utf8')); const Y = disco.abrir(f, d3);
  check(d3.k6.i === 6, 'una línea cortada no daña nada'); d3.k7 = { i: 'z' }; Y.guardar('k7'); const d4 = JSON.parse(fs.readFileSync(f, 'utf8')); disco.abrir(f, d4); check(d4.k7.i === 'z', 'después del corte se sigue guardando bien');
  Y.cerrar(); check(!fs.existsSync(f + '.diario') && JSON.parse(fs.readFileSync(f, 'utf8')).k7.i === 'z', 'al apagarse todo queda en el archivo');

  console.log('2. País');
  check(paises.deTelefono(CO(1)).codigo === 'CO' && paises.deTelefono(MX(1)).codigo === 'MX' && paises.deTelefono('593900000000').codigo === 'EC' && paises.deTelefono('4915000000000').codigo === 'XX', 'por el prefijo del número');
  check(paises.dePauta({ campaign_name: '[MX] Guía X - WA' }).codigo === 'MX' && paises.dePauta({ campaign_name: '[CO] Sanidad' }).codigo === 'CO' && paises.dePauta({ campaign_name: 'x' }, { slug: 'wok-mx' }).codigo === 'MX' && paises.dePauta({ campaign_name: 'Venta' }).codigo === 'CO', 'el gasto, por la campaña o la guía');
  for (let i = 2; i < 90; i++) { store.agregarMensaje(i % 4 ? CO(i) : MX(i), { from: 'cliente', text: `mensaje ${i}` }); store.actualizarPerfil(i % 4 ? CO(i) : MX(i), { nombre: i === 7 ? 'José Peña <b>' : `Cliente ${i}` }); }
  const v1 = store.crearPedido(CO(2), { producto: 'guias', amount: 24900 }); store.aprobarPedido(v1.id);
  const v2 = store.crearPedido(MX(4), { producto: 'guias', amount: 25691, montoMxn: 149 }); store.aprobarPedido(v2.id);
  const hoy = resumen.calcular({ hoy: { conectada: true, at: Date.now(), filas: [{ ad_id: '1', campaign_name: '[MX] Guía a', spend: 7000 }, { ad_id: '2', campaign_name: '[CO] Guía b', spend: 9000 }], total: 16000 } }).hoy;
  const de = (c) => hoy.paises.find((x) => x.codigo === c);
  check(hoy.paises[0].codigo === 'CO' && de('CO').ventas === 1 && de('CO').pauta === 9000 && de('MX').recaudo === 25691 && de('MX').mxn === 149 && de('MX').pauta === 7000, 'resumen por país', JSON.stringify(hoy.paises));
  check(hoy.paises.reduce((s, x) => s + x.chats, 0) === hoy.total.chats && hoy.paises.reduce((s, x) => s + x.pauta, 0) === hoy.total.pauta, 'los países suman el total');

  console.log('3. Panel por partes');
  const lig = panel.render('', { ligero: true }), todo = panel.render('', {});
  check(lig.length < 90000 && /sec-chats[^>]*data-vacia/.test(lig) && !/chat-row"/.test(lig), 'la página ligera no trae los chats', lig.length);
  check(/class="chat-row"/.test(todo) && /Por país/.test(todo) && !/undefined|NaN/.test(todo.replace(/<script[\s\S]*?<\/script>/g, '')), 'la completa sí, sin huecos');
  const filas = (h) => (h.match(/class="chat-row"/g) || []).length;
  let l = panel.parte('lista-chats', { filtro: {} }); check(filas(l.html) === 40 && l.total === 89 && /Ver más \(49\)/.test(l.html), 'chats de a 40', `${filas(l.html)} ${l.total}`);
  check(filas(panel.parte('lista-chats', { filtro: { n: '80' } }).html) === 80, 'ver más');
  l = panel.parte('lista-chats', { filtro: { pais: 'MX' } }); check(l.total === 22, 'filtro de México', l.total);
  l = panel.parte('lista-chats', { filtro: { q: 'jose pena' } }); check(l.total === 1 && /José Peña &lt;b&gt;/.test(l.html), 'busca sin tildes y escapa el nombre');
  check(panel.parte('lista-chats', { filtro: { q: CO(9).slice(-6) } }).total === 1 && panel.parte('lista-chats', { filtro: { estado: 'pagaron' } }).total === 2, 'busca por número y por estado');
  check(panel.parte('lista-chats', { filtro: { q: 'zzzz' } }).total === 0, 'sin resultados');
  l = panel.parte('lista-ventas', { filtro: { pais: 'MX' } }); check(l.total === 1 && /\$149 MXN/.test(l.html) && /1 venta · \$25\.691/.test(l.html), 'ventas de México con el total del día');
  check(panel.parte('pedidos').contadores.ventas === 2 && panel.parte('no') === null && panel.parte('constructor') === null, 'contadores y partes que no existen');

  console.log('4. Avisos al celular');
  const rfc = avisos.cifrar('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { privada: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw' }).toString('base64url');
  check(rfc === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN', 'el cifrado es igual al ejemplo del estándar (RFC 8291)');
  const cel = crypto.createECDH('prime256v1'); cel.generateKeys(); const auth = crypto.randomBytes(16);
  const sub = { endpoint: 'https://push.ejemplo.test/abc', keys: { p256dh: cel.getPublicKey('base64url'), auth: auth.toString('base64url') } };
  const abrir = (b) => { const s = b.subarray(0, 16), as = b.subarray(21, 86), c = b.subarray(86), hk = (sal, k, i, n) => Buffer.from(crypto.hkdfSync('sha256', k, sal, i, n)); const ikm = hk(auth, cel.computeSecret(as), Buffer.concat([Buffer.from('WebPush: info\0'), cel.getPublicKey(), as]), 32); const x = crypto.createDecipheriv('aes-128-gcm', hk(s, ikm, 'Content-Encoding: aes128gcm\0', 16), hk(s, ikm, 'Content-Encoding: nonce\0', 12)); x.setAuthTag(c.subarray(-16)); const t = Buffer.concat([x.update(c.subarray(0, -16)), x.final()]); return JSON.parse(t.subarray(0, -1)); };
  let llegan = [], estado = 201; avisos._prueba(async (u, op) => { llegan.push({ u, op, d: abrir(op.body) }); return { status: estado, ok: estado < 300, text: async () => '' }; }, { venta: 20, revisar: 60 });
  store.aprobarPedido(store.crearPedido(CO(20), { producto: 'guias', amount: 24900 }).id); await espera(100); check(!llegan.length, 'sin celulares suscritos no manda nada');
  check(!avisos.suscribir({ endpoint: 'http://x', keys: sub.keys }) && !avisos.suscribir({ endpoint: 'https://x', keys: {} }) && avisos.suscribir(sub, 'Android'), 'solo acepta suscripciones válidas');
  store.aprobarPedido(store.crearPedido(CO(21), { producto: 'guias', amount: 24900 }).id); await espera(150);
  check(llegan.length === 1 && /^✅ Pago aprobado · \$24\.900/.test(llegan[0].d.titulo) && /🇨🇴/.test(llegan[0].d.texto) && /Hoy: 4 ventas/.test(llegan[0].d.texto), 'una venta aprobada sola avisa una vez', JSON.stringify(llegan.map((x) => x.d)));
  check(!JSON.stringify(llegan[0].d).includes(CO(21)), 'el aviso de venta no lleva el teléfono');
  const [t, k] = llegan[0].op.headers.Authorization.replace('vapid t=', '').split(', k='), [h, c, s] = t.split('.');
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: Buffer.from(k, 'base64url').subarray(1, 33).toString('base64url'), y: Buffer.from(k, 'base64url').subarray(33).toString('base64url') }, format: 'jwk' });
  check(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')) && JSON.parse(Buffer.from(c, 'base64url')).aud === 'https://push.ejemplo.test', 'firma válida');
  llegan = []; const pend = store.crearPedido(MX(22), { producto: 'guias', amount: 25691, montoMxn: 149 }); await espera(150); check(llegan.length === 1 && /Pago por verificar · \$149 MXN$/.test(llegan[0].d.titulo), 'pago por verificar');
  store.actualizarPedido(pend.id, { ocrData: {} }); await espera(120); check(llegan.length === 1, 'no repite el mismo aviso'); store.aprobarPedido(pend.id); await espera(80); check(llegan.length === 2 && /✅ Pago aprobado/.test(llegan[1].d.titulo), 'y avisa cuando se aprueba');
  store.actualizarPedido(v1.id, { verifiedAt: Date.now() - 864e5, nota: 1 }); await espera(80); check(llegan.length === 2, 'un cambio en una venta vieja no avisa');
  llegan = []; store.saveLead(CO(30), { pidePersona: Date.now() }); store.saveLead(CO(30), { pidePersona: Date.now() + 5 }); await espera(30); check(llegan.length === 1 && /Un cliente te espera/.test(llegan[0].d.titulo), 'cliente que espera a una persona, una vez');
  avisos.cambiarTipos({ persona: false }); store.saveLead(CO(31), { pidePersona: Date.now() }); await espera(30); check(llegan.length === 1, 'se puede apagar un tipo');
  estado = 410; await avisos.probar(); check(avisos.resumen().equipos.length === 0, 'si el celular quitó el permiso, se borra');

  console.log('5. Notas de voz');
  const ebml = (id, datos, fin) => Buffer.concat([Buffer.from(id, 'hex'), fin ? Buffer.from([0x01, 255, 255, 255, 255, 255, 255, 255]) : Buffer.from([0x40 | (datos.length >> 8), datos.length & 255]), datos]);
  const cab = Buffer.concat([Buffer.from('OpusHead'), Buffer.from([1, 1, 0x38, 1, 0x80, 0xbb, 0, 0, 0, 0, 0])]);
  const bloque = (n) => ebml('a3', Buffer.concat([Buffer.from([0x81, 0, n, 0x80, 0x78]), crypto.randomBytes(n % 2 ? 80 : 300)])); // 0x78 = 20 ms
  const webm = Buffer.concat([ebml('1a45dfa3', Buffer.from('428682')), ebml('18538067', Buffer.concat([ebml('1654ae6b', ebml('ae', ebml('63a2', cab))), ebml('1f43b675', Buffer.concat(Array.from({ length: 120 }, (_, i) => bloque(i))), true)]), true)]);
  const o = voz.preparar(webm); check(o.ext === 'ogg' && o.buffer.toString('latin1', 0, 4) === 'OggS' && Math.abs(o.segundos - 2.4) < 0.01, 'cambia WebM a Ogg con su duración', o.segundos);
  let err = ''; try { voz.preparar(Buffer.alloc(2000, 7)); } catch (e) { err = e.message; } check(/no reconocido/.test(err), 'rechaza otros formatos');
  const mandados = [], wa = { sendAudio: async (a, u) => mandados.push([a, u]) }; const q = CO(41);
  store.saveLead(q, { pidePersona: Date.now() }); await voz.enviar(wa, q, webm); const ult = store.obtenerConversacion(q).messages.slice(-1)[0];
  check(mandados.length === 1 && /\/voz\/[\w-]{20,}\.ogg$/.test(mandados[0][1]) && !!voz.archivoDe(mandados[0][1].split('/').pop().split('.')[0]) && !voz.archivoDe('otro'), 'sale con un enlace al azar');
  check(ult.from === 'operador' && ult.type === 'audio' && store.rutaMedia(ult.mediaUrl.split('/').pop()) && store.isPaused(q) && !store.getLead(q).pidePersona, 'queda en el chat, con el bot en pausa y sin el aviso');
  store.obtenerConversacion(q).messages.forEach((m) => { if (m.from === 'cliente') m.timestamp -= 25 * 3600e3; }); err = ''; await voz.enviar(wa, q, webm).catch((e) => { err = e.message; }); check(/24 horas/.test(err) && mandados.length === 1, 'fuera de las 24 horas avisa y no la manda');
  check(/<audio controls/.test(require(R + 'panel-chat').renderChat(q)), 'se puede oír en el chat');

  console.log('6. Entrada al panel');
  const http = require('http'); process.env.PORT = String(39000 + process.pid % 900); process.env.SEGUIMIENTO_ACTIVO = '0'; process.env.VIGILANTE_ACTIVO = '0'; const log = console.log; console.log = () => {}; require(R + 'server'); await espera(400); console.log = log;
  const U = `http://127.0.0.1:${process.env.PORT}`; const r1 = await fetch(U + '/panel?token=tk-prueba'); const ck = (r1.headers.get('set-cookie') || '').split(';')[0];
  const con = async (u, op = {}) => (await fetch(U + u, { redirect: 'manual', ...op, headers: { cookie: ck, ...(op.headers || {}) } })).status;
  check(r1.status === 200 && /^novika_panel=/.test(ck) && !ck.includes('tk-prueba') && /HttpOnly/.test(r1.headers.get('set-cookie')), 'el token deja una cookie que no es el token');
  check(await con('/panel') === 200 && await con('/panel/parte/chats') === 200 && await con(`/panel/chat?id=${CO(3)}`) === 200, 'con la cookie se puede ver');
  check(await con('/api/pedidos/csv') === 403 && await con(`/api/chats/${CO(3)}/pausar`, { method: 'POST' }) === 403 && await con('/panel', { headers: { cookie: 'novika_panel=x' } }) === 403 && await con('/panel', { headers: { cookie: '' } }) === 403, 'pero no hacer cambios ni bajar datos, ni entrar sin ella');
  check((await (await fetch(U + '/panel-sw.js')).text()).includes('showNotification') && await con('/panel/app.webmanifest', { headers: { cookie: '' } }) === 403, 'el archivo de avisos es público y la ficha de la app no');
  console.log(mal ? `\n${mal} fallas` : '\nTodo bien'); process.exit(mal ? 1 : 0);
})();
