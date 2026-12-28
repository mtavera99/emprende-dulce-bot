// 27-dic (pedido del dueño): avisos al celular cuando entra una venta, un pago por verificar o un cliente que espera respuesta.
// Web Push estándar (RFC 8291 + VAPID) con el crypto de Node, sin librerías. Las llaves y los celulares suscritos quedan en
// DATA_DIR/avisos.json, nunca en Git. El aviso no lleva nombre ni teléfono del cliente a la vista.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TIPOS = { venta: 'Ventas y pagos acreditados', revisar: 'Pagos por verificar', persona: 'Clientes que esperan que les escribas' };
const b64 = (b) => Buffer.from(b).toString('base64url');
const de64 = (s) => Buffer.from(String(s || ''), 'base64url');
const store = () => require('./store');
const archivo = () => path.join(store().getDir(), 'avisos.json');

let E = null;
function guardar() {
  try { fs.writeFileSync(`${archivo()}.tmp`, JSON.stringify(E), { mode: 0o600 }); fs.renameSync(`${archivo()}.tmp`, archivo()); } catch (e) { console.warn('[AVISOS] No se guardó:', e.message); }
}
function estado() {
  if (E) return E;
  try { E = JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (e) { E = null; }
  if (!E || !E.vapid) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const j = privateKey.export({ format: 'jwk' });
    E = { vapid: { jwk: j, publica: b64(Buffer.concat([Buffer.from([4]), de64(j.x), de64(j.y)])) }, subs: [], tipos: { venta: true, revisar: true, persona: true } };
    guardar();
  }
  return E;
}
// ¿Hay algún celular suscrito? (sin crear el archivo si nadie ha activado los avisos)
function hayCelulares() { return (!!E || fs.existsSync(archivo())) && estado().subs.length > 0; }

// Cifrado del aviso para un celular (aes128gcm). fijo: solo para comprobar contra el ejemplo del estándar
function cifrar(texto, { p256dh, auth }, fijo = {}) {
  const ua = de64(p256dh);
  const ecdh = crypto.createECDH('prime256v1');
  if (fijo.privada) ecdh.setPrivateKey(de64(fijo.privada)); else ecdh.generateKeys();
  const as = ecdh.getPublicKey();
  const salt = fijo.salt ? de64(fijo.salt) : crypto.randomBytes(16);
  const hk = (sal, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, sal, info, n));
  const ikm = hk(de64(auth), ecdh.computeSecret(ua), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const cuerpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([as.length]), as, cuerpo]);
}

// Firma VAPID: le demuestra al servicio de avisos (Google / Apple) que quien envía es este bot
function firma(endpoint) {
  const v = estado().vapid;
  const sub = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
  const cab = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const dat = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub }));
  const s = crypto.sign('sha256', Buffer.from(`${cab}.${dat}`), { key: crypto.createPrivateKey({ key: v.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${cab}.${dat}.${b64(s)}, k=${v.publica}`;
}

let enviarHttp = (url, op) => fetch(url, { ...op, signal: AbortSignal.timeout(10000) });

async function aUno(s, aviso) {
  for (let i = 0; i < 3; i++) {
    try {
      const headers = { Authorization: firma(s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'high' };
      const r = await enviarHttp(s.endpoint, { method: 'POST', headers, body: cifrar(JSON.stringify(aviso), s.keys) });
      // El celular quitó el permiso o borró la app: se deja de intentar
      if (r.status === 404 || r.status === 410) { E.subs = E.subs.filter((x) => x.endpoint !== s.endpoint); guardar(); return { ok: false, error: 'el celular ya no recibe avisos' }; }
      if (r.ok) { s.ultimo = Date.now(); delete s.error; return { ok: true }; }
      s.error = `${r.status} ${String(await r.text().catch(() => '')).slice(0, 120)}`;
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) { s.error = e.message; }
    if (i < 2) await new Promise((x) => setTimeout(x, 1500 * (i + 1)));
  }
  console.warn('[AVISOS] No salió un aviso:', s.error);
  return { ok: false, error: s.error };
}

async function enviar(tipo, aviso) {
  if (!hayCelulares()) return [];
  const e = estado();
  if (tipo && e.tipos[tipo] === false) return [];
  return Promise.all(e.subs.slice().map((s) => aUno(s, aviso)));
}

function suscribir(sub, equipo = '') {
  const k = (sub && sub.keys) || {};
  let u; try { u = new URL(sub.endpoint); } catch (e) { return false; }
  if (u.protocol !== 'https:' || de64(k.p256dh).length !== 65 || de64(k.auth).length !== 16) return false;
  const e = estado();
  e.subs = e.subs.filter((s) => s.endpoint !== sub.endpoint);
  e.subs.push({ endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth }, equipo: String(equipo).slice(0, 40), at: Date.now() });
  e.subs = e.subs.slice(-10);
  guardar();
  return true;
}
function quitar(endpoint) { const e = estado(); const n = e.subs.length; e.subs = e.subs.filter((s) => s.endpoint !== endpoint); guardar(); return n !== e.subs.length; }
function cambiarTipos(cambios) { const e = estado(); for (const t of Object.keys(TIPOS)) if (cambios && t in cambios) e.tipos[t] = !!cambios[t]; guardar(); return e.tipos; }

// ---------------------------------------------------------------------------
// Qué se avisa
// ---------------------------------------------------------------------------
const cop = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO').replace(/,/g, '.');
const RECIENTE = 10 * 60 * 1000;
let ESPERAS = { venta: 4000, revisar: 20000 }; // un comprobante nace "por verificar" y casi siempre se aprueba solo a los segundos
const dichos = new Set();
const personas = new Map();

function nombreProducto(prod, guia) {
  if (prod === 'guias' && guia) { const g = require('./guias/catalogo').get(guia); if (g && g.titulo) return g.titulo; }
  return require('./productCatalog').infoProducto(prod).etiqueta;
}
const valor = (o) => (o.montoMxn ? `$${o.montoMxn} MXN` : cop(o.amount));
// En la pantalla del celular cabe poco: "Home Studio: graba, mezcla y…" sale como "Home Studio"
const corto = (t) => String(t || '').split(/: | \(/)[0];

function vanHoy() {
  const desde = require('./resumenNegocio').periodos().hoy.desde;
  const v = store().todosLosPedidos().filter((o) => ['VERIFICADO', 'ENTREGADO', 'POR_ACREDITAR'].includes(o.status) && (o.verifiedAt || o.pagadoAt || o.createdAt || 0) >= desde);
  return `Hoy: ${v.length} ${v.length === 1 ? 'venta' : 'ventas'} · ${cop(v.reduce((s, o) => s + (Number(o.amount) || 0), 0))}`;
}

function avisoDePedido(o, ahora = Date.now()) {
  if (!o) return null;
  const nuevo = (t) => ahora - (t || 0) <= RECIENTE;
  const que = `${require('./paises').deTelefono(o.phone).bandera} ${corto(nombreProducto(o.producto, o.guia || (store().getLead(o.phone) || {}).guia))}`;
  if (o.status === 'PENDIENTE') return nuevo(o.updatedAt || o.createdAt) ? { tipo: 'revisar', titulo: `🟡 Pago por verificar · ${valor(o)}`, texto: `${que}\nToca para revisarlo`, url: '/panel#pendientes' } : null;
  if (o.status === 'POR_ACREDITAR') return nuevo(o.createdAt) ? { tipo: 'venta', titulo: `🕐 OXXO por acreditar · ${valor(o)}`, texto: `${que}\n${vanHoy()}`, url: '/panel#pendientes' } : null;
  if (o.status !== 'VERIFICADO' && o.status !== 'ENTREGADO') return null;
  if (o.acreditadoAt) return nuevo(o.acreditadoAt) ? { tipo: 'venta', titulo: `✅ OXXO acreditado · ${valor(o)}`, texto: `${que}\nYa entró la plata`, url: '/panel#pedidos' } : null;
  return nuevo(o.verifiedAt || o.createdAt) ? { tipo: 'venta', titulo: `✅ ${o.aporte ? 'Aporte' : 'Pago'} aprobado · ${valor(o)}`, texto: `${que}\n${vanHoy()}`, url: '/panel#pedidos' } : null;
}

// Lo llama store.js cuando un pedido nace o cambia; decide con el estado que tenga unos segundos después
function pedido(o) {
  if (!o || !hayCelulares()) return;
  const t = setTimeout(() => {
    try {
      const p = store().obtenerPedido(o.id);
      const a = avisoDePedido(p);
      if (!a) return;
      const k = `${p.id}|${p.status === 'ENTREGADO' ? 'VERIFICADO' : p.status}`;
      if (dichos.has(k)) return;
      dichos.add(k);
      enviar(a.tipo, { ...a, etiqueta: p.id }).catch(() => {});
    } catch (e) { console.warn('[AVISOS]', e.message); }
  }, o.status === 'PENDIENTE' ? ESPERAS.revisar : ESPERAS.venta);
  if (t.unref) t.unref();
}

// Un cliente espera a una persona (máx. un aviso cada 30 min por chat)
function persona(phone) {
  if (!hayCelulares() || Date.now() - (personas.get(phone) || 0) < 30 * 60 * 1000) return;
  personas.set(phone, Date.now());
  const l = store().getLead(phone) || {};
  const cual = l.producto ? nombreProducto(l.producto, l.guia) : 'Sin producto definido';
  const etiqueta = `persona-${crypto.createHash('sha256').update(String(phone)).digest('hex').slice(0, 8)}`;
  enviar('persona', { tipo: 'persona', titulo: '🙋 Un cliente te espera', texto: `${require('./paises').deTelefono(phone).bandera} ${corto(cual)}\nToca para abrir el chat`, url: `/panel/chat?id=${encodeURIComponent(phone)}`, etiqueta }).catch(() => {});
}

function resumen() {
  const e = estado();
  return { publica: e.vapid.publica, tipos: e.tipos, nombres: TIPOS, equipos: e.subs.map((s) => ({ equipo: s.equipo, desde: s.at, ultimo: s.ultimo || null, error: s.error || null })) };
}
function probar() { return enviar(null, { tipo: 'prueba', titulo: '✅ Avisos activos', texto: `Así te llega cada pago aprobado\n${vanHoy()}`, url: '/panel', etiqueta: 'prueba' }); }

module.exports = { TIPOS, cifrar, firma, suscribir, quitar, cambiarTipos, enviar, probar, pedido, persona, avisoDePedido, resumen, _prueba: (f, esperas) => { enviarHttp = f; if (esperas) ESPERAS = esperas; } };
