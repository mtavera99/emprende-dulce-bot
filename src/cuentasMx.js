// 2-ene (dueño): registro de lo que debió llegar a cada CLABE de México, para ir confirmándolo y moviéndolo. Sección "Cuentas de México" del panel.
// Cada transferencia es un pedido SPEI; aquí solo se le anota si llegó (llegoMx: 'si' | 'no') y cuándo se movió (movidoMx).
const store = require('./store');

const MARCA = { STP: 'Littio', NVIO: 'Morse' };
const TARIFA = { STP: 3 }; // Littio abona 3 pesos mexicanos menos por cada transferencia
const TZ = 'America/Bogota';
const diaDe = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });
const configuradas = () => require('./internacional').cuentasMx().map((c) => ({ fin: c.clabe.slice(-4), n: c.n, banco: c.banco, titular: c.titular }));

// A qué cuenta entró. Las de antes del 2-ene no lo anotaban: todas iban a la primera
function finDe(o, conf) {
  const m = String(o.notas || '').match(/cuenta (\w*) ?···(\d{4})/);
  const fin = o.cuentaMx || (m && m[2]) || (conf[0] && conf[0].fin) || '0000';
  const c = conf.find((x) => x.fin === fin);
  return { fin, banco: c ? c.banco : (m && m[2] === fin && m[1]) || '' };
}
function pagos() {
  const conf = configuradas();
  return store.todosLosPedidos()
    .filter((o) => o.pais === 'MX' && o.paymentMethod === 'SPEI' && Number(o.montoMxn) > 0 && !['RECHAZADO', 'DESCARTADO'].includes(o.status))
    .map((o) => {
      const at = o.cobroMxAt || o.createdAt || o.verifiedAt || 0;
      return { id: o.id, phone: String(o.phone), mxn: Number(o.montoMxn), at, dia: diaDe(at), quien: (o.ocrData && o.ocrData.sender) || '', llego: o.llegoMx || '', movido: o.movidoMx || 0, porAprobar: o.status === 'PENDIENTE', ...finDe(o, conf) };
    })
    .sort((a, b) => b.at - a.at);
}
// Las cuentas del panel y, si ya se quitó alguna, también la que recibió pagos antes
function cuentas(todos) {
  const l = configuradas();
  for (const p of todos) if (!l.some((c) => c.fin === p.fin)) l.push({ fin: p.fin, n: 9, banco: p.banco, titular: '', vieja: true });
  return l.sort((a, b) => a.n - b.n).map((c) => ({ ...c, nombre: MARCA[c.banco] || c.banco || 'Cuenta' }));
}
function datos() {
  const todos = pagos(), hoy = diaDe(Date.now());
  const suma = (l) => l.reduce((s, p) => s + p.neto, 0);
  return cuentas(todos).map((c) => {
    const l = todos.filter((p) => p.fin === c.fin).map((p) => ({ ...p, neto: p.mxn - (TARIFA[c.banco] || 0) }));
    const dias = [...new Set(l.map((p) => p.dia))].map((d) => {
      const x = l.filter((p) => p.dia === d);
      return { dia: d, pagos: x, n: x.length, debe: suma(x), faltan: x.filter((p) => !p.llego).length, no: x.filter((p) => p.llego === 'no').length };
    });
    const movs = [...new Set(l.map((p) => p.movido).filter(Boolean))].sort((a, b) => b - a).map((at) => { const x = l.filter((p) => p.movido === at); return { at, n: x.length, total: suma(x) }; });
    const sin = l.filter((p) => !p.llego), porMover = l.filter((p) => p.llego === 'si' && !p.movido), h = dias.find((d) => d.dia === hoy);
    return { ...c, hoy: { n: h ? h.n : 0, debe: h ? h.debe : 0 }, sin: { n: sin.length, total: suma(sin) }, mover: { n: porMover.length, total: suma(porMover) }, dias, movs };
  });
}
// ids: los pagos; llego: 'si', 'no' o '' (quita la marca). cuenta: últimos 4, cuando el cliente volvió a pagar a otra de las nuestras
function marcar(ids, llego, cuenta = '') {
  if (!['si', 'no', ''].includes(llego)) return 0;
  const mios = new Set(pagos().map((p) => p.id)), otra = cuenta && configuradas().some((c) => c.fin === String(cuenta));
  let n = 0;
  for (const id of [].concat(ids || []).map(String)) {
    if (!mios.has(id)) continue;
    store.actualizarPedido(id, { llegoMx: llego, ...(llego === 'si' ? {} : { movidoMx: 0 }), ...(otra ? { cuentaMx: String(cuenta), cobroMxAt: Date.now() } : {}) });
    n++;
  }
  return n;
}
function mover(fin) {
  const at = Date.now(), l = pagos().filter((p) => p.fin === String(fin) && p.llego === 'si' && !p.movido);
  for (const p of l) store.actualizarPedido(p.id, { movidoMx: at });
  return l.length;
}
function deshacer(fin, at) {
  const l = pagos().filter((p) => p.fin === String(fin) && p.movido && p.movido === Number(at));
  for (const p of l) store.actualizarPedido(p.id, { movidoMx: 0 });
  return l.length;
}

// Guarda una CLABE desde la sección del panel: en el lugar que ya tenga ese titular sin número o en el primero libre
function agregar(texto, titular = '') {
  const c = require('./comprobanteMx'), s = store.getSettings() || {}, v = c.sacarClabe(texto), t = String(titular).trim().slice(0, 60);
  const n = String(v).replace(/\D/g, '').length;
  if (!c.clabeValida(v)) return { ok: false, aviso: !n ? 'No llegó ningún número. Pega la CLABE en el campo.' : n === 18 ? 'Tiene 18 números, pero alguno está cambiado. Cópiala otra vez.' : `Llegaron ${n} números y deben ser 18. Cópiala otra vez.` };
  const K = ['clabeMx', 'clabeMx2', 'clabeMx3', 'clabeMx4'];
  const ya = K.find((k) => s[k] === v);
  const igual = (a) => a && t && require('./ventas').normalizar(a) === require('./ventas').normalizar(t);
  const libre = ya || ['clabeMx3', 'clabeMx4'].find((k) => !s[k] && igual(s[k.replace('clabeMx', 'clabeTitularMx')])) || ['clabeMx3', 'clabeMx4'].find((k) => !s[k]);
  if (!libre) return { ok: false, aviso: 'Ya hay 4 cuentas guardadas. Quita una en la configuración.' };
  store.updateSettings({ [libre]: v, ...(t && /[34]$/.test(libre) ? { [libre.replace('clabeMx', 'clabeTitularMx')]: t } : {}), clabeAviso: '' });
  return { ok: true, aviso: `✅ Guardada: ${MARCA[c.bancoDe(v)] || c.bancoDe(v) || 'cuenta'} ···${v.slice(-4)}${t ? ` a nombre de ${t}` : ''}.`, fin: v.slice(-4) };
}

const fDia = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'short', timeZone: TZ });
const fHora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const mx = (v) => `$${Math.round(v).toLocaleString('es-CO')}`;
const pl = (n) => `${n} pago${n === 1 ? '' : 's'}`;

function html({ esc, tk }) {
  const D = datos(), hoy = diaDe(Date.now()), ayer = diaDe(Date.now() - 86400e3);
  const nomDia = (d) => (d === hoy ? 'Hoy' : d === ayer ? 'Ayer' : fDia.format(new Date(`${d}T12:00:00-05:00`)));
  const boton = (p, v, t, que) => `<button type="button" class="${p.llego === v ? 'on' : ''}" data-mx="marcar" data-ids="${esc(p.id)}" data-v="${p.llego === v ? '' : v}" aria-label="${que}" aria-pressed="${p.llego === v}">${t}</button>`;
  const fila = (p) => `<div class="mxp ${p.llego}">
      <div class="mxp-d"><b>${mx(p.neto)}</b><span class="meta">${fHora.format(p.at)} · <a href="/panel/chat?id=${esc(p.phone)}&token=${esc(tk)}">···${esc(p.phone.slice(-4))}</a>${p.quien ? ` · ${esc(p.quien)}` : ''}${p.porAprobar ? ' · por aprobar' : ''}${p.movido ? ' · 💸 movido' : ''}</span></div>
      <div class="mxp-b">${boton(p, 'si', '✅', 'Llegó')}${boton(p, 'no', '❌', 'No llegó')}</div>
    </div>`;
  const dia = (d) => {
    const sin = d.pagos.filter((p) => !p.llego).map((p) => p.id);
    return `<div class="mx-dia">
      <div class="mx-dia-t"><b>${esc(nomDia(d.dia))}</b><span class="meta">${pl(d.n)} · ${mx(d.debe)}${d.no ? ` · ❌ ${d.no} no ${d.no === 1 ? 'llegó' : 'llegaron'}` : ''}${!d.faltan && !d.no ? ' · completo' : ''}</span></div>
      ${d.pagos.map(fila).join('')}
      ${sin.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-mx="marcar" data-ids="${esc(sin.join(','))}" data-v="si">✅ Llegaron los ${sin.length}</button>` : ''}
    </div>`;
  };
  const tarjeta = (c) => {
    const deQuien = `${esc(c.nombre)}${c.titular ? ` · ${esc(c.titular)}` : ''}`;
    return `<div class="card mx-cta">
      <div class="mx-h"><b>${deQuien}</b><span class="meta">···${esc(c.fin)}${c.vieja ? ' · ya no se usa' : ''}</span></div>
      <div class="mx-n">
        <div><span>Hoy</span><b>${mx(c.hoy.debe)}</b><small>${pl(c.hoy.n)}</small></div>
        <div><span>Por revisar</span><b>${mx(c.sin.total)}</b><small>${pl(c.sin.n)}</small></div>
        <div><span>Por mover</span><b class="t-ok">${mx(c.mover.total)}</b><small>${pl(c.mover.n)}</small></div>
      </div>
      ${c.mover.n ? `<button type="button" class="btn btn-green mx-mover" data-mx="mover" data-cta="${esc(c.fin)}" data-pregunta="¿Ya moviste ${mx(c.mover.total)} pesos mexicanos de ${deQuien}?">💸 Ya moví los ${mx(c.mover.total)}</button>` : ''}
      ${c.dias.length ? c.dias.slice(0, 2).map(dia).join('') : '<p class="meta" style="margin:12px 0 0">Todavía no le ha entrado ningún pago.</p>'}
      ${c.dias.length > 2 ? `<details class="mini" data-abre="dias-${esc(c.fin)}"><summary>Días anteriores (${c.dias.length - 2})</summary>${c.dias.slice(2, 32).map(dia).join('')}</details>` : ''}
      ${c.movs.length ? `<details class="mini" data-abre="movs-${esc(c.fin)}"><summary>Lo que has movido (${c.movs.length})</summary>${c.movs.slice(0, 20).map((m, i) => `<div class="mxp"><div class="mxp-d"><b>${mx(m.total)}</b><span class="meta">${esc(fDia.format(m.at))}, ${fHora.format(m.at)} · ${pl(m.n)}</span></div>${i ? '' : `<div class="mxp-b"><button type="button" class="ancho" data-mx="deshacer" data-cta="${esc(c.fin)}" data-v="${m.at}">Deshacer</button></div>`}</div>`).join('')}</details>` : ''}
    </div>`;
  };
  const s = store.getSettings() || {}, sinNumero = [3, 4].map((i) => (!s['clabeMx' + i] && s['clabeTitularMx' + i]) || '').find(Boolean) || '';
  const nueva = `<details class="card mx-nueva" ${sinNumero ? 'open' : ''}><summary><b>➕ ${sinNumero ? `Falta el número de la cuenta de ${esc(sinNumero)}` : 'Agregar otra cuenta'}</b></summary>
      <label class="lbl" for="mxClabe">CLABE (18 números)</label><input type="text" id="mxClabe" inputmode="numeric" autocomplete="off" placeholder="Pégala aquí">
      <p class="meta" id="mxDice">Puedes pegarla con espacios o con texto.</p>
      <label class="lbl" for="mxTitular">¿A nombre de quién está?</label><input type="text" id="mxTitular" autocomplete="off" value="${esc(sinNumero)}">
      <button type="button" class="btn btn-green mx-mover" data-mx="agregar">Guardar cuenta</button>
    </details>`;
  return `
    <h2 class="titulo"><span>🇲🇽 Cuentas de México</span></h2>
    <p class="meta" style="margin:-4px 0 12px">Lo que debió entrar por transferencia a cada cuenta, en pesos mexicanos. Mira la app y marca ✅ si llegó o ❌ si no. En Littio ya va descontado lo que cobra: 3 por pago.</p>
    ${sinNumero ? nueva : ''}${D.length ? D.map(tarjeta).join('') : '<div class="vacio">Todavía no hay cuentas de México guardadas.</div>'}${sinNumero ? '' : nueva}`;
}

module.exports = { agregar, datos, marcar, mover, deshacer, html };
