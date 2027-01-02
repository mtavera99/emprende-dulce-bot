/* Página del panel: pestañas que cargan aparte, filtros, actualización sola y avisos al celular. */
(function () {
  var P = window.PANEL || {};
  var $ = function (id) { return document.getElementById(id); };
  var todos = function (q, en) { return Array.prototype.slice.call((en || document).querySelectorAll(q)); };
  var IDS = ['resumen', 'pendientes', 'chats', 'pedidos', 'ledger', 'config', 'mexico'];
  var ALIAS = { metricas: 'resumen' };
  var actual = 'resumen';
  var ultimo = {};   // último HTML de cada parte: si no cambió, no se toca la pantalla
  var pidiendo = {};
  var F = { q: '', estado: '', pais: '', prod: '', n: '', paisVentas: '', nVentas: '' };
  try { F = Object.assign(F, JSON.parse(sessionStorage.getItem('panelFiltros') || '{}')); } catch (e) {}
  function guardarFiltros() { try { sessionStorage.setItem('panelFiltros', JSON.stringify(F)); } catch (e) {} }

  // --- Pedir partes ---------------------------------------------------------
  function estado(t) { var e = $('alDia'); if (e) e.textContent = t; }
  function pedir(ruta, op) {
    op = op || {};
    op.headers = Object.assign({ 'x-panel-token': P.tk }, op.headers || {});
    return fetch(ruta, op).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function filtroDe(id) {
    var q = new URLSearchParams();
    if (id === 'chats') ['q', 'estado', 'pais', 'prod', 'n'].forEach(function (k) { if (F[k]) q.set(k, F[k]); });
    if (id === 'pedidos') { if (F.paisVentas) q.set('pais', F.paisVentas); if (F.nVentas) q.set('n', F.nVentas); }
    return q;
  }
  function contar(c) {
    if (!c) return;
    todos('[data-cnt]').forEach(function (e) { var n = c[e.dataset.cnt] || 0; e.textContent = n; e.hidden = !n; });
  }
  function poner(el, clave, html) {
    if (!el || ultimo[clave] === html) return;
    ultimo[clave] = html;
    el.innerHTML = html;
  }
  function cargar(id) {
    if (pidiendo[id]) return pidiendo[id];
    var sec = $('sec-' + id);
    estado('actualizando…');
    // Con la pestaña ya puesta, en Chats y Ventas solo se cambia la lista: no se pierde lo que se está escribiendo
    var lista = !sec.dataset.vacia && (id === 'chats' || id === 'pedidos') ? { chats: 'lista-chats', pedidos: 'lista-ventas' }[id] : '';
    var q = filtroDe(id); if (lista) q.set('cnt', '1');
    var pregunta = q.toString();
    var p = pedir('/panel/parte/' + (lista || id) + '?' + pregunta).then(function (r) {
      var q2 = filtroDe(id); if (lista) q2.set('cnt', '1');
      if (q2.toString() === pregunta) {   // si el filtro cambió mientras llegaba, esta respuesta ya no sirve
        if (lista) poner($(lista), lista, r.html);
        else { poner(sec, id, r.html); delete sec.dataset.vacia; delete ultimo['lista-chats']; delete ultimo['lista-ventas']; arreglar(id); }
      }
      contar(r.contadores);
      if (r.v && P.v && r.v !== P.v && !ocupado()) { location.reload(); return; }   // hay versión nueva del panel
      estado('al día');
      if (r.pautaPendiente) reintentarPauta();
    }).catch(function (e) {
      estado('sin conexión');
      if (sec.dataset.vacia) sec.innerHTML = '<div class="vacio"><b>No se pudo cargar</b><p class="meta">' + (/403/.test(e.message) ? 'Abre el panel con tu enlace de siempre.' : 'Revisa la señal y toca ↻ para intentar de nuevo.') + '</p></div>';
    }).then(function () { delete pidiendo[id]; var l = $(lista); if (l) l.classList.remove('cargando'); });
    pidiendo[id] = p;
    return p;
  }
  // El gasto de Meta llega unos segundos después: se vuelve a preguntar hasta 4 veces
  var intentosPauta = 0;
  function reintentarPauta() { if (intentosPauta++ < 4) setTimeout(function () { if (!ocupado()) cargar('resumen'); }, 2500); }

  // --- Pestañas -------------------------------------------------------------
  function activar(h, subir) {
    var id = String(h || '').replace('#', '') || 'resumen';
    id = ALIAS[id] || id;
    if (IDS.indexOf(id) < 0) id = 'resumen';
    actual = id;
    todos('.tab-sec').forEach(function (s) { s.classList.toggle('on', s.id === 'sec-' + id); });
    todos('nav.tabs a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + id); });
    todos('.bn').forEach(function (a) { a.classList.toggle('active', (a.dataset.tabs || '').split(' ').indexOf(id) >= 0); });
    if (subir) window.scrollTo(0, 0);
    return subir || $('sec-' + id).dataset.vacia ? cargar(id) : Promise.resolve();
  }
  function ir(h) { history.replaceState(null, '', location.pathname + location.search + h); activar(h, true); }
  window.addEventListener('hashchange', function () { activar(location.hash, true); });

  // Deja los botones y selectores como estaban después de cambiar el HTML
  function arreglar(id) {
    if (id === 'resumen') { verPeriodo(leer('periodoPanel') || 'hoy'); invitar(); }
    if (id === 'chats' && $('chatSearch')) {
      $('chatSearch').value = F.q; $('fPais').value = F.pais; $('fProd').value = F.prod;
      marcar('estado', F.estado); pintarFiltros();
    }
    if (id === 'pedidos') marcar('paisVentas', F.paisVentas);
    if (id === 'config') estadoAvisos();
  }
  function marcar(grupo, v) { todos('[data-grupo="' + grupo + '"] button').forEach(function (b) { b.classList.toggle('on', b.dataset.valor === (v || '')); }); }
  function pintarFiltros() { ['fPais', 'fProd', 'chatSearch'].forEach(function (k) { var e = $(k); if (e) e.classList.toggle('activo', !!e.value); }); }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function anotar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function verPeriodo(p) {
    if (['hoy', 'ayer', 'd7'].indexOf(p) < 0) p = 'hoy';
    anotar('periodoPanel', p);
    todos('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.per === p); });
    todos('.per').forEach(function (d) { d.classList.toggle('on', d.dataset.per === p); });
  }
  function filtrar(id) { guardarFiltros(); var l = $(id === 'chats' ? 'lista-chats' : 'lista-ventas'); if (l) l.classList.add('cargando'); return (pidiendo[id] || Promise.resolve()).then(function () { return cargar(id); }); }

  // --- Toques ---------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('a, button') : null;
    if (!t) return;
    var href = t.getAttribute('href') || '';
    if (t.tagName === 'A' && href.charAt(0) === '#') { e.preventDefault(); return ir(href); }
    if (t.classList.contains('chat-row')) { try { sessionStorage.setItem('panelVuelve', JSON.stringify({ h: '#' + actual, y: window.scrollY })); } catch (x) {} return; }
    if (t.dataset.per && t.parentNode.classList.contains('seg')) return verPeriodo(t.dataset.per);
    if (t.dataset.chatsPais) { F.pais = t.dataset.chatsPais; F.n = ''; guardarFiltros(); $('sec-chats').dataset.vacia = '1'; return ir('#chats'); }
    if (t.dataset.mas) { if (actual === 'chats') F.n = t.dataset.mas; else F.nVentas = t.dataset.mas; t.textContent = 'Cargando…'; return filtrar(actual); }
    var g = t.parentNode.dataset && t.parentNode.dataset.grupo;
    if (g === 'estado') { F.estado = t.dataset.valor; F.n = ''; marcar(g, F.estado); return filtrar('chats'); }
    if (g === 'paisVentas') { F.paisVentas = t.dataset.valor; F.nVentas = ''; marcar(g, F.paisVentas); return filtrar('pedidos'); }
    if (t.dataset.mx) return tocarMx(t);
    if (t.id === 'btnRecargar') { t.classList.add('gira'); intentosPauta = 0; return cargar(actual).then(function () { t.classList.remove('gira'); }); }
    if (t.id === 'btnAvisos' || t.id === 'btnInvita') return activos ? desactivarAvisos() : activarAvisos();
    if (t.id === 'btnProbar') return probarAviso(t);
    if (t.id === 'cierraInvita') { anotar('sinInvitaAvisos', '1'); $('invitaAvisos').hidden = true; }
  });
  var espera;
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'chatSearch') return;
    clearTimeout(espera);
    espera = setTimeout(function () { F.q = e.target.value.trim(); F.n = ''; pintarFiltros(); filtrar('chats'); }, 220);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'fPais' || t.id === 'fProd') { F[t.id === 'fPais' ? 'pais' : 'prod'] = t.value; F.n = ''; pintarFiltros(); filtrar('chats'); }
    if (t.dataset && t.dataset.aviso) { var c = {}; c[t.dataset.aviso] = t.checked; mandar('/api/avisos/tipos', c).catch(function () { t.checked = !t.checked; }); }
  });
  // Un segundo toque en "Aprobar" no manda el formulario dos veces
  document.addEventListener('submit', function (e) {
    if (e.defaultPrevented) return;
    var b = e.target.querySelector('button[type=submit], button:not([type])');
    if (b) setTimeout(function () { b.disabled = true; b.style.opacity = .6; }, 0);
  });

  window.abrirZoom = function (url) { if (!url) return; $('modalImg').src = url; $('modalZoom').classList.add('active'); };
  window.cerrarZoom = function () { $('modalZoom').classList.remove('active'); };

  // --- Se actualiza solo ----------------------------------------------------
  function ocupado() {
    var a = document.activeElement;
    var escribe = a && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(a.tagName) >= 0 && a.id !== 'chatSearch';
    if (actual === 'mexico' && $('mxClabe') && $('mxClabe').value) return true;   // no borrar la CLABE que está pegando
    return escribe || $('modalZoom').classList.contains('active') || !!document.querySelector('#sec-' + actual + ' details[open]');
  }
  // --- Cuentas de México ----------------------------------------------------
  function clabeBien(d) { var s = 0; for (var i = 0; i < 17; i++) s += (Number(d[i]) * [3, 7, 1][i % 3]) % 10; return d.length === 18 && (10 - (s % 10)) % 10 === Number(d[17]); }
  function decirMx(t, clase) { var e = $('mxDice'); if (e) { e.textContent = t; e.className = clase || 'meta'; } }
  function tocarMx(b) {
    var d = b.dataset, ruta = '/api/cuentas-mx/' + d.mx, datos;
    if (d.pregunta && !confirm(d.pregunta)) return;
    if (d.mx === 'agregar') datos = { clabe: $('mxClabe').value, titular: $('mxTitular').value };
    else if (d.mx === 'marcar') datos = { ids: d.ids.split(','), llego: d.v };
    else datos = { cuenta: d.cta, at: d.v };
    b.disabled = true;
    return mandar(ruta, datos).then(function (r) {
      if (d.mx === 'agregar' && !r.ok) { decirMx(r.aviso, 'mal'); b.disabled = false; return; }
      if (d.mx === 'agregar') { $('mxClabe').value = ''; alert(r.aviso); }
      var abiertos = todos('#sec-mexico details[open][data-abre]').map(function (x) { return x.dataset.abre; });
      return cargar('mexico').then(function () { abiertos.forEach(function (k) { var x = document.querySelector('[data-abre="' + k + '"]'); if (x) x.open = true; }); b.disabled = false; });
    }).catch(function () { b.disabled = false; if (d.mx === 'agregar') decirMx('No se pudo guardar. Revisa la señal e intenta de nuevo.', 'mal'); else estado('no se guardó, toca otra vez'); });
  }
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'mxClabe') return;
    var d = e.target.value.replace(/\D/g, '');
    if (!d) decirMx('Puedes pegarla con espacios o con texto.');
    else if (d.length !== 18) decirMx('Van ' + d.length + ' números y deben ser 18.', 'mal');
    else if (clabeBien(d)) decirMx('✅ Número correcto, termina en ' + d.slice(-4) + '. Guardando…', 'bien'), setTimeout(function () { var b = document.querySelector('[data-mx="agregar"]'); if (b && !b.disabled) tocarMx(b); }, 300);
    else decirMx('Son 18, pero alguno está cambiado. Cópiala otra vez.', 'mal');
  });
  var ultimaVez = Date.now();
  function refrescar() { if (document.hidden || ocupado() || actual === 'config') return; ultimaVez = Date.now(); cargar(actual); }
  setInterval(refrescar, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - ultimaVez > 5000) refrescar(); });

  // --- Avisos al celular ----------------------------------------------------
  var activos = false;
  var ua = navigator.userAgent;
  var esIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var sirve = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var equipo = /iPhone/.test(ua) ? 'iPhone' : esIos ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Equipo';
  function mandar(ruta, datos) { return pedir(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos || {}) }); }
  function llave() {
    var s = (P.vapid + '==='.slice((P.vapid.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
  }
  function decir(t, clase) { var e = $('avisosEstado'); if (e) { e.textContent = t; e.className = clase || 'meta'; } }
  function estadoAvisos() {
    var b = $('btnAvisos');
    if (!b) return;
    b.textContent = activos ? '🔕 Quitar de este equipo' : '🔔 Activar en este equipo';
    b.className = 'btn ' + (activos ? 'btn-ghost' : 'btn-green');
    if (activos) decir('✅ Activos en este equipo: te llega cada venta aunque el panel esté cerrado.', 'bien');
    else if (!sirve && esIos && !instalada) decir('En iPhone: toca Compartir, luego "Agregar a inicio", abre Novika desde ese ícono y activa los avisos ahí.');
    else if (!sirve) decir('Este navegador no recibe avisos. Ábrelo en Chrome (Android o computador).');
    else if (Notification.permission === 'denied') decir('Los avisos están bloqueados para esta página. Actívalos en los ajustes del navegador (Notificaciones) y vuelve a tocar el botón.', 'mal');
  }
  function invitar() { var i = $('invitaAvisos'); if (i) i.hidden = activos || leer('sinInvitaAvisos') === '1' || (!sirve && !(esIos && !instalada)); }
  function registro() { return navigator.serviceWorker.register('/panel-sw.js', { scope: '/panel' }).then(function (r) {
    if (r.active) return r;
    return new Promise(function (ok) { var w = r.installing || r.waiting; if (!w) return ok(r); w.addEventListener('statechange', function () { if (w.state === 'activated') ok(r); }); });
  }); }
  function activarAvisos() {
    if (!sirve) { if (actual !== 'config') ir('#config'); setTimeout(function () { estadoAvisos(); if ($('avisos')) $('avisos').scrollIntoView(); }, 700); return; }
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { if (actual !== 'config') ir('#config'); setTimeout(estadoAvisos, 600); return; }
      decir('Activando…');
      return registro().then(function (r) {
        var op = { userVisibleOnly: true, applicationServerKey: llave() };
        return r.pushManager.subscribe(op).catch(function () {   // llave vieja: se quita y se pide otra
          return r.pushManager.getSubscription().then(function (s) { return s ? s.unsubscribe() : null; }).then(function () { return r.pushManager.subscribe(op); });
        });
      }).then(function (s) { return mandar('/api/avisos/suscribir', { sub: s.toJSON(), equipo: equipo }); })
        .then(function () { activos = true; invitar(); estadoAvisos(); var b = $('btnProbar'); if (b) b.hidden = false; return mandar('/api/avisos/probar'); });
    }).catch(function (e) { decir('No se pudieron activar: ' + e.message, 'mal'); if (actual !== 'config') alert('No se pudieron activar los avisos: ' + e.message); });
  }
  function desactivarAvisos() {
    navigator.serviceWorker.getRegistration('/panel').then(function (r) { return r && r.pushManager.getSubscription(); })
      .then(function (s) { if (!s) return; return s.unsubscribe().then(function () { return mandar('/api/avisos/quitar', { endpoint: s.endpoint }); }); })
      .then(function () { activos = false; estadoAvisos(); invitar(); decir('Avisos quitados de este equipo.'); }).catch(function (e) { decir('No se pudieron quitar: ' + e.message, 'mal'); });
  }
  function probarAviso(b) {
    b.disabled = true;
    mandar('/api/avisos/probar').then(function (r) { decir(r.enviados ? '✅ Prueba enviada: debe llegar en unos segundos.' : '⚠️ La prueba no salió. Quita los avisos de este equipo y actívalos otra vez.', r.enviados ? 'bien' : 'mal'); })
      .catch(function (e) { decir('No salió la prueba: ' + e.message, 'mal'); }).then(function () { b.disabled = false; });
  }
  if (sirve) {
    navigator.serviceWorker.getRegistration('/panel').then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (s) {
      activos = !!s && Notification.permission === 'granted';
      invitar(); estadoAvisos();
      // Una vez al día se confirma que el bot todavía tiene este celular anotado
      if (activos && leer('avisosDia') !== new Date().toDateString()) mandar('/api/avisos/suscribir', { sub: s.toJSON(), equipo: equipo }).then(function () { anotar('avisosDia', new Date().toDateString()); }).catch(function () {});
    }).catch(function () { invitar(); });
    // Llegó un aviso con el panel abierto, o lo tocaron
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.ir) { var h = d.ir.indexOf('#') >= 0 ? d.ir.slice(d.ir.indexOf('#')) : ''; if (/^\/panel(#|$)/.test(d.ir)) ir(h || '#resumen'); else location.href = d.ir; } else if (!ocupado()) cargar(actual);
    });
  }

  // --- Arranque -------------------------------------------------------------
  ultimo.resumen = null;
  var vuelve = null;
  try { vuelve = JSON.parse(sessionStorage.getItem('panelVuelve') || 'null'); sessionStorage.removeItem('panelVuelve'); } catch (e) {}
  if (/[?&]aviso=/.test(location.search)) {
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])aviso=[^&]*&?/, '$1').replace(/[?&]$/, '') + location.hash);
    setTimeout(function () { var a = $('avisoArriba'); if (a) a.hidden = true; }, 9000);
  }
  arreglar('resumen');
  activar(location.hash, false).then(function () {
    if (vuelve && vuelve.h === '#' + actual) window.scrollTo(0, vuelve.y);
    if (P.pautaPendiente) reintentarPauta();
    // Las otras pestañas se traen por detrás: al tocarlas ya están
    var faltan = ['chats', 'pendientes', 'pedidos'].filter(function (id) { return $('sec-' + id).dataset.vacia; });
    (function sigue() { var id = faltan.shift(); if (id) setTimeout(function () { cargar(id).then(sigue); }, 250); })();
  });
})();
