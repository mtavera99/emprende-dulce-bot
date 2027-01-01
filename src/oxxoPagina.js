// 28-dic (pedido del dueño): código de OXXO con un solo botón. El formulario de Whop (correo, nombre y dirección) frenaba a los
// clientes de México, que esperan un número para la caja. El bot manda /ox/<token>: el cliente toca el botón, Whop crea el pago
// de OXXO y el código (número + ficha con código de barras) le llega al chat. El aviso del pago entra por el webhook de Whop de siempre.
// Whop exige que el medio de pago se elija en una página (Elements): el servidor no puede crear el código sin ese toque.
// Se enciende con el correo para OXXO en el panel (Configuración). Vacío = apagado. Correo y dirección NUNCA van en el código.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fetchReintento } = require('./reintento');
const codigoBarras = require('./codigoBarras');

const API = () => (process.env.WHOP_API_URL || 'https://api.whop.com/api/v1').replace(/\/$/, '');
const cab = () => ({ Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json' });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const correoValido = (c) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(c || '').trim());
const producto = () => (process.env.WHOP_PRODUCT_ID_GUIAS || process.env.WHOP_PRODUCT_ID || '').trim();
const ajustes = () => require('./store').getSettings() || {};
const whop = () => !!(process.env.WHOP_API_KEY && process.env.WHOP_ACCOUNT_ID && producto());
function listo() { return whop() && correoValido(ajustes().oxxoCorreo) && require('./internacional').metodosMx().includes('oxxo'); }

// Dirección en una línea del panel: "calle | colonia o local | ciudad | estado | código postal". Vacía = solo el país.
function direccion(texto) {
  const [line1, line2, city, state, postal_code] = String(texto || '').split('|').map((x) => x.trim());
  return line1 && postal_code ? { country: 'MX', line1, ...(line2 ? { line2 } : {}), city, state, postal_code } : { country: 'MX' };
}

// Códigos: token → { phone, guia, mxn, titulo, nombre, at, whop, pago, referencia, ficha, vence, enviado, prueba }
const archivo = () => path.join(require('./store').dataDir(), 'oxxo_codigos.json');
function leer() { try { return JSON.parse(fs.readFileSync(archivo(), 'utf8')); } catch (_) { return {}; } }
function guardar(t) { fs.writeFileSync(archivo() + '.tmp', JSON.stringify(t)); fs.renameSync(archivo() + '.tmp', archivo()); }
function cambiar(token, d) { const t = leer(); if (!t[token]) return null; Object.assign(t[token], d); guardar(t); return t[token]; }
const vigente = (c) => !!(c && (c.referencia || c.ficha) && (!c.vence || c.vence > Date.now() + 3600e3));

// Nombre de WhatsApp que sirve como nombre de persona ("Juan Pérez"); si no, la página lo pregunta
function nombrePersona(v) {
  const n = String(v || '').replace(/[^\p{L}\s.'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return /^\p{L}[\p{L}.'-]+( \p{L}[\p{L}.'-]*){1,4}$/u.test(n) ? n : '';
}

// Página de este cliente. Con la misma guía y el mismo precio se le repite el mismo enlace.
function crear(phone, { guia, mxn, titulo, nombre = '', whop: url = '', prueba = false }) {
  if (!prueba && !listo()) return null;
  const t = leer(), limite = Date.now() - 60 * 24 * 3600e3;
  for (const k of Object.keys(t)) if (t[k].at < limite) delete t[k];
  const igual = !prueba && Object.keys(t).find((k) => { const c = t[k]; return !c.prueba && c.phone === String(phone) && c.guia === guia && c.mxn === mxn && (vigente(c) || !c.pago); });
  const token = igual || crypto.randomBytes(8).toString('hex');
  t[token] = { ...(t[token] || {}), phone: prueba ? '' : String(phone), guia, mxn, titulo, nombre: nombrePersona(nombre), at: Date.now(), ...(url ? { whop: url } : {}), ...(prueba ? { prueba: true } : {}) };
  guardar(t);
  return { token, url: `${require('./ventas').host()}/ox/${token}`, mxn };
}
// Todos los códigos que se le han dado a este cliente (solo números)
function codigosDe(phone) { return Object.values(leer()).filter((c) => c.phone === String(phone) && !c.prueba && c.referencia).map((c) => String(c.referencia).replace(/\D/g, '')); }
// Código que ya tiene este cliente para esa guía y ese precio (para repetírselo si lo vuelve a pedir)
function codigoDe(phone, guia, mxn) {
  const t = leer();
  return Object.values(t).filter((c) => !c.prueba && c.phone === String(phone) && c.guia === guia && c.mxn === mxn && vigente(c)).sort((a, b) => b.at - a.at)[0] || null;
}

const enGrupos = (r) => String(r || '').replace(/\s/g, '').replace(/(.{5})(?=.)/g, '$1 ');
const fecha = (ms) => new Date(ms).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' });
// 28-dic: avisa que va para OXXO y ya tiene su código
const textoLlevar = (c) => (c.referencia ? `En la caja enseña este número:\n\n🔢 *${enGrupos(c.referencia)}*\n\n` : 'En la caja enseña tu código, está más arriba en este chat.\n\n') + 'Cuando pagues, mándame aquí la *foto del ticket* y te envío tu guía 📘';
function textoCodigo(c, conImagen = false) {
  return (conImagen ? '¡Listo! 🙌 Arriba está tu *código de barras* para pagar en *OXXO* 👆 Muestra la imagen en la caja. Si no la pueden escanear, dicta este número:\n\n' : '¡Listo! 🙌 Este es tu código para pagar en *OXXO*:\n\n') + (c.referencia ? `🔢 *${enGrupos(c.referencia)}*\n` : '') +
    `💵 *$${c.mxn} MXN* en efectivo\n` + (c.vence ? `📅 Vence el ${fecha(c.vence)}\n` : '') +
    (c.ficha && !conImagen ? `\n📊 Tu *código de barras*, para que lo escaneen en la caja:\n👉 ${c.ficha}\n` : '') +
    `\nCuando pagues, mándame por aquí la *foto del ticket* y te envío tu guía 📘`;
}

// 1-ene: la imagen del código de barras va con el código y cuando el cliente dice que no le sale. Si no se puede, va el enlace de la ficha.
const urlImagen = (token) => `${require('./ventas').host()}/ox/${token}/codigo.png`;
async function enviarCodigo(phone, c, flow) {
  const par = codigoBarras.barras(c.referencia) && Object.entries(leer()).find(([, x]) => !x.prueba && x.phone === String(phone) && x.referencia === c.referencia);
  const ok = !!par && await flow.enviarImagen(phone, urlImagen(par[0]), 'Tu código de barras para OXXO 🏪');
  return await flow.decir(phone, textoCodigo(c, ok));
}
// "No me sale el código de barras", "el código no lo lee", "mándame el código de barras"
function noVeCodigo(texto) {
  const n = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const falla = '(sale|salio|aparece|aparecio|abre|abrio|carga|cargo|ve|veo|ver|encuentro|llego|llega|lee|leyo|escanea|escaneo|escanear|pasa|paso|pueden leer)';
  return new RegExp(`\\bno\\b[^.?!]{0,20}\\b${falla}\\b[^.?!]{0,30}\\b(codigos?|barras?|ficha|referencia)\\b`).test(n) ||
    new RegExp(`\\b(codigo|barras?|ficha|referencia)\\b[^.?!]{0,20}\\bno\\b[^.?!]{0,15}\\b${falla}\\b`).test(n) ||
    /\b(donde (esta|veo|sale)|cual es|mandame|enviame|pasame|manda|envia)\b[^.?!]{0,12}\bcodigo de barras?\b/.test(n);
}

// Lo que contesta Whop sobre el pago → código para la caja (null = todavía no está)
function codigoDeEstado(e) {
  const a = e && e.next_action;
  if (!a) return null;
  if (a.type === 'display_instructions' && a.data && a.data.voucher) {
    const v = a.data.voucher, r = String(v.reference || v.barcode || '').replace(/\s/g, '');
    if (!r && !v.document_url) return null;
    return { referencia: r || null, ficha: /^https:\/\//.test(v.document_url || '') ? v.document_url : null, vence: Date.parse(v.expires_at) || null };
  }
  if (a.type === 'redirect' && a.data && /^https:\/\//.test(a.data.url || '')) return { referencia: null, ficha: a.data.url, vence: null };
  return null;
}

const enCurso = new Map(); // un toque doble no crea dos pagos
function generar(token, ctok, nombre, flow) {
  if (enCurso.has(token)) return enCurso.get(token);
  const p = generar_(token, ctok, nombre, flow).finally(() => enCurso.delete(token));
  enCurso.set(token, p);
  return p;
}
async function generar_(token, ctok, nombre, flow) {
  let c = leer()[token];
  if (!c) throw new Error('enlace vencido');
  if (vigente(c)) return c;
  const intento = (c.intentos || 0) + 1;
  c = cambiar(token, { intentos: intento, ...(nombrePersona(nombre) ? { nombre: nombrePersona(nombre) } : {}) });
  const wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
  const res = await fetchReintento(`${API()}/payments`, {
    method: 'POST', headers: { ...cab(), 'Idempotency-Key': `ox-${token}-${intento}` },
    body: JSON.stringify({
      account_id: process.env.WHOP_ACCOUNT_ID, confirmation_token: ctok, return_url: wa ? `https://wa.me/${wa}` : require('./ventas').host(),
      metadata: c.prueba ? { prueba: 'oxxo' } : { phone: c.phone, producto: 'guias', guia: c.guia, mxn: String(c.mxn), ox: token },
      line_items: [{ quantity: 1, variant: { product_id: producto(), initial_price: c.mxn, currency: 'mxn', billing_type: 'one_time', title: `Guía ${c.titulo}`.slice(0, 30), visibility: 'hidden' } }]
    })
  });
  const pago = await res.json().catch(() => ({}));
  if (!res.ok || !pago.id) throw new Error(`Whop HTTP ${res.status}: ${JSON.stringify(pago.error || pago).slice(0, 300)}`);
  cambiar(token, { pago: pago.id });
  let ultimo = '';
  for (let i = 0; i < 20; i++) {
    await espera(i < 6 ? PAUSA.corta : PAUSA.larga);
    const r = await fetch(`${API()}/payments/${pago.id}/status`, { headers: cab(), signal: AbortSignal.timeout(10000) }).catch(() => null);
    const e = r && r.ok ? await r.json().catch(() => null) : null;
    if (!e) continue;
    ultimo = `${e.status} ${(e.last_payment_error && (e.last_payment_error.code || e.last_payment_error.message)) || ''}`.trim();
    const cod = codigoDeEstado(e);
    if (cod) {
      c = cambiar(token, cod);
      await avisar(token, c, flow);
      return c;
    }
    if (e.status === 'canceled' || (e.status === 'requires_confirmation' && e.last_payment_error)) break;
  }
  throw new Error(`Whop no dio el código (${ultimo || 'sin respuesta'})`);
}
const PAUSA = { corta: 1000, larga: 2000 };

// El código le llega al chat una sola vez
async function avisar(token, c, flow) {
  if (c.prueba || c.enviado || !flow) return;
  cambiar(token, { enviado: Date.now() });
  const store = require('./store');
  store.saveLead(c.phone, { intlLinkAt: Date.now(), intlPasos: 'oxxo', status: 'ESPERA_PAGO' });
  try { await enviarCodigo(c.phone, c, flow); }
  catch (e) { cambiar(token, { enviado: null }); console.error('[OXXO] No salió el código al chat:', e.message); }
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
function pagina(token, c) {
  const wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, ''), s = ajustes();
  const hay = vigente(c), g = !c.prueba || c.guia ? require('./guias/catalogo').get(c.guia) : null;
  const d = { token, cuenta: process.env.WHOP_ACCOUNT_ID, centavos: Math.round(c.mxn * 100), nombre: c.nombre || '', correo: String(c.correo || s.oxxoCorreo || '').trim(), direccion: direccion(c.direccion || s.oxxoDireccion),
    vuelta: wa ? `https://wa.me/${wa}` : '/', codigo: hay ? vista(c, token) : null };
  return `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Tu código de OXXO</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:#1c1917;font:16px/1.45 system-ui,-apple-system,Roboto,sans-serif}main{max-width:440px;margin:0 auto;padding:18px 16px 40px}
.guia{display:flex;gap:14px;align-items:center;background:#fff;border-radius:18px;padding:14px;box-shadow:0 1px 3px #0001}.guia img{width:74px;height:98px;object-fit:cover;border-radius:10px;background:#eee}.guia b{display:block;font-size:17px;line-height:1.25}.precio{font-size:26px;font-weight:800;margin-top:4px}.precio small{font-size:14px;font-weight:600;color:#78716c}
.caja{background:#fff;border-radius:18px;padding:18px 16px;margin-top:14px;box-shadow:0 1px 3px #0001}h1{font-size:21px;margin:0 0 6px}p{margin:0 0 12px;color:#57534e}label{display:block;font-weight:600;margin:4px 0 6px}input{width:100%;font-size:17px;padding:13px 14px;border:1.5px solid #d6d3d1;border-radius:12px;margin-bottom:14px}
button,.btn{display:block;width:100%;border:0;border-radius:14px;padding:16px;font-size:18px;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}.rojo{background:#d9121f;color:#fff}.rojo:disabled{opacity:.55}.verde{background:#16803c;color:#fff;margin-top:10px}.claro{background:#f5f5f4;color:#1c1917;margin-top:10px}
#medio{margin-top:12px}#legal{margin-top:8px}.num{font:700 23px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.5px;background:#fffbe6;border:2px dashed #eab308;border-radius:14px;padding:14px;text-align:center;overflow-wrap:anywhere}.dato{display:flex;justify-content:space-between;padding:9px 2px;border-bottom:1px solid #eee}.error{color:#b91c1c;font-weight:600;margin-top:12px}.pie{font-size:14px;text-align:center;margin-top:16px}.pie a{color:#57534e}[hidden]{display:none!important}</style>
${hay ? '' : '<script src="https://cdn.whop.com/elements/amber/elements.js" data-whop-elements></script>'}</head><body><main>
<section class="guia">${g ? `<img src="/guias/${encodeURIComponent(c.guia)}/portada.jpg" alt="">` : ''}<div><b>${esc(c.titulo)}</b><div class="precio">$${esc(c.mxn)} <small>pesos, pago único</small></div></div></section>
<section class="caja" id="pedir"${hay ? ' hidden' : ''}><h1>Paga en efectivo en OXXO</h1><p>Toca el botón y te damos tu código para la caja. También te llega al chat.</p>
<div id="nom"${c.nombre ? ' hidden' : ''}><label for="n">Tu nombre y apellido</label><input id="n" autocomplete="name" maxlength="60" value="${esc(c.nombre)}"></div>
<button class="rojo" id="b" disabled>Cargando…</button><div id="medio"></div><div id="legal"></div><div class="error" id="e" role="alert" hidden></div></section>
<section class="caja" id="listo" hidden><h1>¡Listo! Este es tu código</h1><p>Enséñalo en la caja de cualquier OXXO y paga en efectivo.</p><img id="i" alt="Código de barras para OXXO" hidden style="display:block;width:100%;border-radius:12px;margin-bottom:12px"><div class="num" id="r"></div>
<div class="dato"><span>Valor</span><b>$${esc(c.mxn)} pesos</b></div><div class="dato" id="v"><span>Vence</span><b></b></div>
<a class="btn verde" id="f" target="_blank" rel="noopener">Ver código de barras</a><button class="btn claro" id="k">Copiar número</button><p style="margin-top:14px">Cuando pagues, manda la <b>foto del ticket</b> por WhatsApp y te llega tu guía.</p><a class="btn claro" href="${esc(d.vuelta)}">Volver a WhatsApp</a></section>
${c.whop && !hay ? `<p class="pie">¿No te funciona? <a href="${esc(c.whop)}">Paga por aquí</a>, también con tarjeta.</p>` : ''}</main>
<script type="module">
const D=${json(d)},$=(i)=>document.getElementById(i);
const mostrar=(c)=>{$('pedir').hidden=true;$('listo').hidden=false;$('r').textContent=c.referencia||'Tu código está en la ficha 👇';$('k').hidden=!c.referencia;$('f').hidden=!c.ficha;if(c.ficha)$('f').href=c.ficha;if(c.barras){$('i').onload=()=>{$('i').hidden=false;$('f').hidden=true};$('i').src=c.barras}$('v').hidden=!c.vence;$('v').lastElementChild.textContent=c.vence||'';
$('k').onclick=async()=>{try{await navigator.clipboard.writeText(c.referencia.replace(/\\s/g,''));$('k').textContent='Copiado ✓'}catch(_){$('k').textContent='Mantén oprimido el número para copiarlo'}};scrollTo(0,0)};
const falla=(t)=>{$('e').textContent=t;$('e').hidden=false;$('b').disabled=false;$('b').textContent='Intentar otra vez'};
if(D.codigo)mostrar(D.codigo);
else if(!window.WhopElements){$('b').textContent='No cargó la página';falla('Revisa tu internet y vuelve a abrir el enlace desde el chat.');$('b').onclick=()=>location.reload()}
else{const p=window.WhopElements({locale:'es'}).payments.create({accountId:D.cuenta,currency:'mxn',amount:D.centavos,returnUrl:location.href,paymentMethodConfiguration:{enabled:['oxxo'],disabled:[],include_platform_defaults:false}});let ok=false;
p.create('payment',{fields:{billingDetails:'never'},onChange:(e)=>{ok=e.complete&&e.paymentMethod&&e.paymentMethod.type==='oxxo';if($('b').dataset.uso)return;$('b').disabled=!ok;if(ok)$('b').textContent='Sacar mi código de OXXO'}}).mount('#medio');p.create('branding').mount('#legal');
setTimeout(()=>{if(!ok&&!$('b').dataset.uso)falla('Está tardando en cargar. Vuelve a abrir el enlace desde el chat.')},20000);
$('b').onclick=async()=>{if(!ok)return location.reload();const n=($('n').value||D.nombre).trim();if(!/\\S\\s+\\S/.test(n)){$('nom').hidden=false;$('n').focus();return falla('Escribe tu nombre y tu apellido.')}
$('e').hidden=true;$('b').dataset.uso='1';$('b').disabled=true;$('b').textContent='Sacando tu código…';
try{const t=await p.createConfirmationToken({billingDetails:{email:D.correo,name:n,address:D.direccion}});
const r=await fetch('/ox/'+D.token+'/codigo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ctok:t.confirmationToken,nombre:n})});const j=await r.json();if(!j.ok)throw 0;mostrar(j.codigo)}
catch(_){falla('No pudimos sacar tu código. Intenta otra vez o escríbenos por WhatsApp y te ayudamos.')}}}
</script></body></html>`;
}
const vista = (c, token) => ({ ...(codigoBarras.barras(c.referencia) ? { barras: `/ox/${token}/codigo.png` } : {}), referencia: c.referencia ? enGrupos(c.referencia) : '', ficha: c.ficha || '', vence: c.vence ? fecha(c.vence) : '' });

function montar(app, flow, authPanel) {
  app.get('/ox/:token', (req, res) => {
    const c = leer()[req.params.token], wa = String(process.env.BOT_WHATSAPP || '').replace(/\D/g, '');
    if (!c || !whop()) return res.redirect(wa ? `https://wa.me/${wa}` : '/');
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'strict-origin' }).type('html').send(pagina(req.params.token, c));
  });
  app.get('/ox/:token/codigo.png', (req, res) => {
    const c = leer()[req.params.token];
    try {
      const img = c && vigente(c) && codigoBarras.png({ referencia: c.referencia, mxn: c.mxn, vence: c.vence ? fecha(c.vence) : '' });
      if (!img) return res.status(404).end();
      res.set('Cache-Control', 'private, max-age=86400').type('png').send(img);
    } catch (e) { console.error('[OXXO] Sin imagen del código:', e.message); res.status(500).end(); }
  });
  app.post('/ox/:token/codigo', async (req, res) => {
    const token = req.params.token, c = leer()[token], ctok = String((req.body || {}).ctok || '');
    if (!c || !whop() || !/^ctok_[\w-]{4,200}$/.test(ctok)) return res.status(400).json({ ok: false });
    if ((c.intentos || 0) >= 6 && !vigente(c)) return res.status(429).json({ ok: false });
    try { res.json({ ok: true, codigo: vista(await generar(token, ctok, (req.body || {}).nombre, flow), token) }); }
    catch (e) {
      console.error(`[OXXO] Sin código (${token.slice(0, 4)}…):`, e.message);
      cambiar(token, { error: e.message.slice(0, 300) });
      res.status(502).json({ ok: false });
    }
  });
  // Prueba sin cliente (panel): crea una página que no le escribe a nadie. Trae el último error, para diagnosticar.
  app.post('/api/oxxo-prueba', authPanel, (req, res) => {
    const b = { ...req.query, ...(req.body || {}) }, g = require('./guias/catalogo').get(b.guia);
    if (!whop() || !g || !(Number(b.mxn) >= 10)) return res.status(400).json({ ok: false, error: 'Falta la guía, el valor o Whop' });
    const x = crear('', { guia: g.slug, mxn: Number(b.mxn), titulo: g.titulo, nombre: b.nombre || '', prueba: true });
    if (b.correo || b.direccion) cambiar(x.token, { ...(correoValido(b.correo) ? { correo: b.correo } : {}), ...(b.direccion ? { direccion: b.direccion } : {}) });
    res.json({ ok: true, ...x });
  });
  app.get('/api/oxxo-codigos', authPanel, (req, res) => {
    const l = Object.entries(leer()).map(([k, c]) => ({ token: k.slice(0, 4), tel: c.phone.slice(-4), guia: c.guia, mxn: c.mxn, at: c.at, codigo: vigente(c), enviado: !!c.enviado, intentos: c.intentos || 0, error: c.error, prueba: !!c.prueba }));
    res.json({ encendida: listo(), total: l.length, conCodigo: l.filter((c) => c.codigo && !c.prueba).length, lista: l.sort((a, b) => b.at - a.at).slice(0, 60) });
  });
}

module.exports = { enviarCodigo, noVeCodigo, listo, crear, codigoDe, codigosDe, textoCodigo, textoLlevar, codigoDeEstado, generar, nombrePersona, direccion, correoValido, pagina, montar, PAUSA };
