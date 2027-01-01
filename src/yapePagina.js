// 29-dic (pedido del dueño: "el mismo sistema de México, pero con Perú"): pago con Yape con un solo botón, sin el formulario de Whop
// (correo, celular, nombre y dirección). El bot manda /yp/<token>: el cliente toca el botón, Whop crea el pago y lo lleva a la
// pantalla "Abrir Yape", que abre su app con el pago listo (solo en el celular que tiene la app). La confirmación entra por el webhook de Whop de siempre.
// Usa el mismo correo del código de OXXO (panel, Configuración). Vacío = apagado y vuelve el link de Whop. El correo NUNCA va en el código.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fetchReintento } = require('./reintento');
const { correoValido, nombrePersona } = require('./oxxoPagina');

const API = () => (process.env.WHOP_API_URL || 'https://api.whop.com/api/v1').replace(/\/$/, '');
const cab = () => ({ Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json' });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const producto = () => (process.env.WHOP_PRODUCT_ID_GUIAS || process.env.WHOP_PRODUCT_ID || '').trim();
const correo = () => String((require('./store').getSettings() || {}).oxxoCorreo || '').trim();
const whop = () => !!(process.env.WHOP_API_KEY && process.env.WHOP_ACCOUNT_ID && producto());
// 1-ene: Whop dejó de abrir Yape (processing_error) y el cliente quedaba en una página de error. Si falla, por 1 hora el mensaje sale solo
// con el link de dLocal (QR de Yape, código, banco o tarjeta); después se prueba otra vez. Sin dLocal encendido, sigue el botón.
const CAIDA = 60 * 60e3;
let fallaAt = 0;
const caido = () => fallaAt > Date.now() - CAIDA && require('./dlocal').listo();
function listo() { return whop() && correoValido(correo()) && require('./internacional').conYape() && !caido(); }
async function otraForma(c) { // el link de dLocal de ese mismo cliente, con su precio
  if (!c.phone) return '';
  try { const d = await require('./dlocal').crear(c.phone, { guia: c.guia, pen: c.pen, titulo: c.titulo, nombre: c.nombre }); return d ? d.url : ''; }
  catch (e) { console.error('[YAPE] Sin otra forma de pago:', e.message); return ''; }
}
const wa = () => String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
const VIGENCIA = 3 * 60e3; // un toque repetido abre el mismo pago; después se crea otro (si no aprobó el primero)

// token → { phone, guia, pen, titulo, nombre, celular, at, whop, pago, url, urlAt, intentos, prueba }
const archivo = () => path.join(require('./store').dataDir(), 'yape_pagos.json');
function leer() { try { return JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (_) { return {}; } }
function guardar(t) { fs.writeFileSync(archivo() + '.tmp', JSON.stringify(t)); fs.renameSync(archivo() + '.tmp', archivo()); }
function cambiar(token, d) { const t = leer(); if (!t[token]) return null; Object.assign(t[token], d); guardar(t); return t[token]; }
const vigente = (c) => !!(c && c.url && c.urlAt > Date.now() - VIGENCIA);

// Celular de Perú: 9 dígitos que empiezan por 9, con o sin el 51
function celularPe(v) {
  const n = String(v || '').replace(/\D/g, '').replace(/^(00)?51(?=9\d{8}$)/, '');
  return /^9\d{8}$/.test(n) ? n : '';
}

// Con la misma guía y el mismo precio se le repite el mismo enlace
function crear(phone, { guia, pen, titulo, nombre = '', whop: url = '', prueba = false }) {
  if (!prueba && !listo()) return null;
  const t = leer(), limite = Date.now() - 60 * 24 * 3600e3;
  for (const k of Object.keys(t)) if (t[k].at < limite) delete t[k];
  const igual = !prueba && Object.keys(t).find((k) => !t[k].prueba && t[k].phone === String(phone) && t[k].guia === guia && t[k].pen === pen);
  const token = igual || crypto.randomBytes(8).toString('hex');
  t[token] = { ...(t[token] || {}), phone: prueba ? '' : String(phone), guia, pen, titulo, nombre: nombrePersona(nombre), celular: celularPe(phone), at: Date.now(), ...(url ? { whop: url } : {}), ...(prueba ? { prueba: true } : {}) };
  guardar(t);
  return { token, url: `${require('./ventas').host()}/yp/${token}` };
}

const PAUSA = { corta: 1000, larga: 2000 };
const enCurso = new Map(); // un toque doble no crea dos pagos
function generar(token, ctok, datos = {}) {
  if (enCurso.has(token)) return enCurso.get(token);
  const p = generar_(token, ctok, datos).finally(() => enCurso.delete(token));
  enCurso.set(token, p);
  return p;
}
async function generar_(token, ctok, { nombre, celular }) {
  let c = leer()[token];
  if (!c) throw new Error('enlace vencido');
  if (vigente(c)) return c;
  // Si ya aprobó el pago anterior, no se le crea otro
  if (c.pago) {
    const r = await fetch(`${API()}/payments/${c.pago}/status`, { headers: cab(), signal: AbortSignal.timeout(10000) }).catch(() => null);
    const e = r && r.ok ? await r.json().catch(() => null) : null;
    if (e && /^(succeeded|paid|completed|processing)$/.test(e.status || '')) return { ...c, url: wa() ? `https://wa.me/${wa()}?text=${encodeURIComponent('Ya pagué ✅')}` : '/' };
  }
  const intento = (c.intentos || 0) + 1;
  c = cambiar(token, { intentos: intento, url: null, ...(nombrePersona(nombre) ? { nombre: nombrePersona(nombre) } : {}), ...(celularPe(celular) ? { celular: celularPe(celular) } : {}) });
  const res = await fetchReintento(`${API()}/payments`, {
    method: 'POST', headers: { ...cab(), 'Idempotency-Key': `yp-${token}-${intento}` },
    body: JSON.stringify({
      account_id: process.env.WHOP_ACCOUNT_ID, confirmation_token: ctok, return_url: wa() ? `https://wa.me/${wa()}?text=${encodeURIComponent('Ya pagué ✅')}` : require('./ventas').host(),
      metadata: c.prueba ? { prueba: 'yape' } : { phone: c.phone, producto: 'guias', guia: c.guia, pen: String(c.pen), yp: token },
      line_items: [{ quantity: 1, variant: { product_id: producto(), initial_price: c.pen, currency: 'pen', billing_type: 'one_time', title: `Guía ${c.titulo}`.slice(0, 30), visibility: 'hidden' } }]
    })
  });
  const pago = await res.json().catch(() => ({}));
  if (!res.ok || !pago.id) throw new Error(`Whop HTTP ${res.status}: ${JSON.stringify(pago.error || pago).slice(0, 300)}`);
  cambiar(token, { pago: pago.id });
  let ultimo = '';
  for (let i = 0; i < 16; i++) {
    await espera(i < 6 ? PAUSA.corta : PAUSA.larga);
    const r = await fetch(`${API()}/payments/${pago.id}/status`, { headers: cab(), signal: AbortSignal.timeout(10000) }).catch(() => null);
    const e = r && r.ok ? await r.json().catch(() => null) : null;
    if (!e) continue;
    ultimo = `${e.status} ${(e.last_payment_error && (e.last_payment_error.code || e.last_payment_error.message)) || ''}`.trim();
    const a = e.next_action, url = a && a.data && (a.data.url || a.data.redirect_url);
    if (/^https:\/\//.test(url || '')) return cambiar(token, { url, urlAt: Date.now(), error: null });
    if (e.status === 'canceled' || (e.status === 'requires_confirmation' && e.last_payment_error)) break;
  }
  throw new Error(`Whop no abrió Yape (${ultimo || 'sin respuesta'})`);
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const soles = (v) => `S/ ${Number(v).toFixed(2)}`;
function pagina(token, c) {
  const g = require('./guias/catalogo').get(c.guia);
  const d = { token, cuenta: process.env.WHOP_ACCOUNT_ID, centavos: Math.round(c.pen * 100), nombre: c.nombre || '', celular: c.celular || '', correo: String(c.correo || correo()).trim() };
  // 30-dic: 5 clientes la recibieron y ninguno tocó el botón: ahora dice quién vende, por qué no hay número y muestra entregas reales
  let entregas = [], compras = '';
  try { entregas = require('./entregas').recientes(3); compras = require('./ventas').lineaCompras(require('./store').contarCompras()) || ''; } catch (e) { console.error('[YAPE] Entregas:', e.message); }
  const ayuda = wa() ? `https://wa.me/${wa()}?text=${encodeURIComponent('Necesito ayuda para pagar con Yape')}` : '';
  return `<!doctype html><html lang="es-PE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#742284"><title>Paga con Yape · Novika</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f1f7;color:#1c1917;font:16px/1.45 system-ui,-apple-system,Roboto,sans-serif}main{max-width:440px;margin:0 auto;padding:0 16px 40px}
.marca{background:#742284;color:#fff;text-align:center;padding:14px 16px 46px}.marca b{font-size:19px}.marca span{display:block;font-size:13px;opacity:.9}
.guia{display:flex;gap:14px;align-items:center;background:#fff;border-radius:18px;padding:14px;margin-top:-34px;box-shadow:0 2px 10px #0000001a}.guia img{width:74px;height:98px;object-fit:cover;border-radius:10px;background:#eee}.guia b{display:block;font-size:17px;line-height:1.25}.precio{font-size:22px;font-weight:800;margin-top:6px}.precio small{font-size:13px;font-weight:500;color:#78716c}
.caja{background:#fff;border-radius:18px;padding:18px 16px;margin-top:14px;box-shadow:0 1px 3px #0001}h1{font-size:21px;margin:0 0 12px}h2{font-size:17px;margin:0 0 6px}p{margin:0;color:#57534e}label{display:block;font-weight:600;margin:4px 0 6px}input{width:100%;font-size:17px;padding:13px;border:1px solid #d6d3d1;border-radius:12px;margin-bottom:12px}
button{display:block;width:100%;border:0;border-radius:14px;padding:17px;font-size:19px;font-weight:700;background:#742284;color:#fff;cursor:pointer}button:disabled{opacity:.55}
ol{list-style:none;counter-reset:p;margin:0 0 16px;padding:0}ol li{counter-increment:p;display:flex;gap:10px;align-items:center;margin:9px 0}ol li:before{content:counter(p);flex:none;width:28px;height:28px;border-radius:50%;background:#efe4f2;color:#742284;font-weight:800;display:grid;place-items:center}
.seguro{margin-top:12px;font-size:14px;text-align:center}ul{list-style:none;margin:10px 0 0;padding:0}ul li{display:flex;gap:10px;padding:9px 0;border-top:1px solid #f0ebf2;font-size:15px}ul li small{display:block;color:#78716c;font-size:13px}
#medio{margin-top:12px}#legal{margin-top:8px}.error{margin-top:12px;background:#fef2f2;color:#991b1b;border-radius:12px;padding:12px}.otra{display:block;margin-top:12px;border-radius:14px;padding:16px;font-size:18px;font-weight:700;text-align:center;text-decoration:none;background:#742284;color:#fff}.pie{text-align:center;margin-top:16px;font-size:15px}.pie a{color:#742284;font-weight:600}[hidden]{display:none!important}</style>
<script src="https://cdn.whop.com/elements/amber/elements.js" data-whop-elements></script></head><body>
<header class="marca"><b>Novika</b><span>Guías digitales en PDF por WhatsApp</span></header><main>
<section class="guia">${g ? `<img src="/guias/${encodeURIComponent(c.guia)}/portada.jpg" alt="">` : ''}<div><b>${esc(c.titulo)}</b><div class="precio">${soles(c.pen)} <small>pago único</small></div></div></section>
<section class="caja"><h1>Paga con tu Yape en 3 pasos</h1>
<ol><li><span>Toca el botón y luego <b>Abrir Yape</b></span></li><li>Aprueba ${soles(c.pen)} en tu app</li><li>Tu guía llega sola a tu WhatsApp</li></ol>
<div id="nom"${c.nombre ? ' hidden' : ''}><label for="n">Tu nombre y apellido</label><input id="n" autocomplete="name" maxlength="60" value="${esc(c.nombre)}"></div>
<div id="cel"${c.celular ? ' hidden' : ''}><label for="t">Tu celular con Yape</label><input id="t" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="15" value="${esc(c.celular)}"></div>
<button id="b" disabled>Cargando…</button><p class="seguro">🔒 Apruebas dentro de tu Yape. Nunca te pedimos tu clave.</p><div class="error" id="e" role="alert" hidden></div><a class="otra" id="o" hidden>Pagar con QR de Yape, banco o efectivo</a><div id="medio"></div><div id="legal"></div></section>
<section class="caja"><h2>¿Por qué un botón y no un número?</h2><p>Porque así el monto ya va puesto, el pago queda a tu nombre y tu guía te llega sola. No tienes que copiar un número ni mandar captura.</p></section>
${entregas.length >= 2 ? `<section class="caja"><h2>Últimas guías entregadas</h2>${compras ? `<p>${esc(compras.replace(/[*_]/g, '').replace('por este mismo chat', 'por WhatsApp'))}</p>` : ''}<ul>${entregas.map((x) => `<li><span>✅</span><span>${esc(x.nombre)}<small>${esc(require('./entregas').cuando(x.at))}</small></span></li>`).join('')}</ul></section>` : ''}
${ayuda ? `<p class="pie">¿Dudas? <a href="${esc(ayuda)}">Escríbenos por WhatsApp</a></p>` : ''}
${c.whop ? `<p class="pie">¿No tienes Yape? <a href="${esc(c.whop)}">Paga con tarjeta</a></p>` : ''}</main>
<script type="module">
const D=${json(d)},$=(i)=>document.getElementById(i);
const falla=(t)=>{$('e').textContent=t;$('e').hidden=false;$('b').disabled=false;$('b').textContent='Intentar otra vez';delete $('b').dataset.uso};
if(!window.WhopElements){falla('Revisa tu internet y vuelve a abrir el enlace desde el chat.');$('b').onclick=()=>location.reload()}
else{const p=window.WhopElements({locale:'es'}).payments.create({accountId:D.cuenta,currency:'pen',amount:D.centavos,returnUrl:location.href,paymentMethodConfiguration:{enabled:['yape'],disabled:[],include_platform_defaults:false}});let ok=false;
p.create('payment',{fields:{billingDetails:'never'},onChange:(e)=>{ok=e.complete&&e.paymentMethod&&e.paymentMethod.type==='yape';if($('b').dataset.uso)return;$('b').disabled=!ok;if(ok)$('b').textContent='Pagar con Yape'}}).mount('#medio');p.create('branding').mount('#legal');
setTimeout(()=>{if(!ok&&!$('b').dataset.uso)falla('Está tardando en cargar. Vuelve a abrir el enlace desde el chat.')},20000);
$('b').onclick=async()=>{if(!ok)return location.reload();const n=($('n').value||D.nombre).trim(),t=($('t').value||D.celular).replace(/\\D/g,'').replace(/^(00)?51(?=9\\d{8}$)/,'');
if(!/\\S\\s+\\S/.test(n)){$('nom').hidden=false;$('n').focus();return falla('Escribe tu nombre y tu apellido.')}
if(!/^9\\d{8}$/.test(t)){$('cel').hidden=false;$('t').focus();return falla('Escribe tu celular de 9 dígitos.')}
$('e').hidden=true;$('b').dataset.uso='1';$('b').disabled=true;$('b').textContent='Abriendo Yape…';
try{const k=await p.createConfirmationToken({billingDetails:{email:D.correo,name:n,phone:'+51'+t,address:{country:'PE'}}});
const r=await fetch('/yp/'+D.token+'/pago',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ctok:k.confirmationToken,nombre:n,celular:t})});const j=await r.json();if(!j.ok&&/^https:/.test(j.otra||'')){falla('Yape no está abriendo directo en este momento. Paga aquí con un QR que escaneas desde tu Yape, con tu banco o en efectivo:');$('b').hidden=true;$('o').href=j.otra;$('o').hidden=false;return}if(!j.ok)throw 0;location.href=j.url}
catch(_){falla('No pudimos abrir Yape. Intenta otra vez o escríbenos por WhatsApp y te ayudamos.')}}}
</script></body></html>`;
}

function montar(app, authPanel) {
  app.get('/yp/:token', (req, res) => {
    const c = leer()[req.params.token];
    if (!c || !whop()) return res.redirect(wa() ? `https://wa.me/${wa()}` : '/');
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'strict-origin' }).type('html').send(pagina(req.params.token, c));
  });
  app.post('/yp/:token/pago', async (req, res) => {
    const token = req.params.token, c = leer()[token], b = req.body || {}, ctok = String(b.ctok || '');
    if (!c || !whop() || !/^ctok_[\w-]{4,200}$/.test(ctok)) return res.status(400).json({ ok: false });
    if ((c.intentos || 0) >= 10 && !vigente(c)) return res.status(429).json({ ok: false });
    try { const url = (await generar(token, ctok, b)).url; fallaAt = 0; res.json({ ok: true, url }); }
    catch (e) {
      console.error(`[YAPE] No abrió (${token.slice(0, 4)}…):`, e.message);
      cambiar(token, { error: e.message.slice(0, 300) });
      fallaAt = Date.now();
      res.status(502).json({ ok: false, otra: await otraForma(c) });
    }
  });
  // Prueba sin cliente (panel): crea una página que no le escribe a nadie
  app.post('/api/yape-prueba', authPanel, (req, res) => {
    const b = { ...req.query, ...(req.body || {}) }, g = require('./guias/catalogo').get(b.guia);
    if (!whop() || !g || !(Number(b.pen) >= 3)) return res.status(400).json({ ok: false, error: 'Falta la guía, el valor o Whop' });
    res.json({ ok: true, ...crear('', { guia: g.slug, pen: Number(b.pen), titulo: g.titulo, nombre: b.nombre || '', prueba: true }) });
  });
  app.get('/api/yape-pagos', authPanel, (req, res) => {
    const l = Object.entries(leer()).map(([k, c]) => ({ token: k.slice(0, 4), tel: c.phone.slice(-4), guia: c.guia, pen: c.pen, at: c.at, abrioYape: !!c.url, intentos: c.intentos || 0, error: c.error, prueba: !!c.prueba }));
    res.json({ encendida: listo(), caido: caido(), total: l.length, abrieronYape: l.filter((c) => c.abrioYape && !c.prueba).length, lista: l.sort((a, b) => b.at - a.at).slice(0, 60) });
  });
}

module.exports = { listo, caido, crear, generar, celularPe, pagina, montar, PAUSA };
