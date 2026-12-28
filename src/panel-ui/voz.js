/* Nota de voz desde el chat del panel: grabar, escuchar y mandar. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var mic = $('btnMic'), caja = $('vozCaja'), texto = $('vozTexto'), player = $('vozAudio'), parar = $('vozParar'), mandar = $('vozMandar'), otra = $('vozOtra'), form = $('formTexto');
  if (!mic) return;
  var C = window.CHAT, grabador = null, pista = null, partes = [], listo = null, reloj = null, t0 = 0, cancelada = false, MAX = 180;

  function mmss(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function soltar() { clearInterval(reloj); if (pista) pista.getTracks().forEach(function (t) { t.stop(); }); pista = null; }
  function ver(que) {   // '', 'graba', 'lista', 'manda'
    caja.hidden = !que; form.hidden = !!que;
    parar.hidden = que !== 'graba'; mandar.hidden = otra.hidden = que === 'graba' || !que;
    player.hidden = que === 'graba' || !que;
    caja.classList.toggle('graba', que === 'graba');
    mandar.disabled = otra.disabled = que === 'manda';
  }
  function cerrar() { cancelada = true; if (grabador && grabador.state !== 'inactive') grabador.stop(); soltar(); player.pause(); listo = null; ver(''); }
  function falla(t) { soltar(); ver(''); alert(t); }

  function grabar() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return falla('Este navegador no deja grabar audio. Prueba con Chrome.');
    var tipo = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0];
    if (!tipo) return falla('Este navegador no graba en un formato que reciba WhatsApp. Prueba con Chrome.');
    mic.disabled = true;
    navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (s) {
      pista = s; partes = []; cancelada = false; listo = null;
      grabador = new MediaRecorder(s, { mimeType: tipo, audioBitsPerSecond: 32000 });
      grabador.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
      grabador.onstop = function () {
        var seg = (Date.now() - t0) / 1000;
        soltar();
        if (cancelada) return;
        if (seg < 1) { ver(''); return; }
        listo = new Blob(partes, { type: tipo.split(';')[0] });
        player.src = URL.createObjectURL(listo);
        texto.textContent = 'Escúchala antes de mandarla (' + mmss(seg) + ')';
        ver('lista');
      };
      t0 = Date.now(); grabador.start();
      ver('graba'); texto.textContent = 'Grabando 0:00';
      reloj = setInterval(function () { var s2 = (Date.now() - t0) / 1000; texto.textContent = 'Grabando ' + mmss(s2); if (s2 >= MAX) grabador.stop(); }, 250);
    }).catch(function (e) {
      falla(e.name === 'NotAllowedError' ? 'El micrófono está bloqueado para esta página. Dale permiso en los ajustes del navegador y vuelve a tocar el botón.' : 'No se pudo usar el micrófono: ' + e.message);
    }).then(function () { mic.disabled = false; });
  }
  function enviar() {
    if (!listo) return;
    ver('manda'); texto.textContent = 'Mandando…';
    fetch('/api/chats/' + encodeURIComponent(C.id) + '/audio', { method: 'POST', headers: { 'x-panel-token': C.tk, 'Content-Type': listo.type }, body: listo })
      .then(function (r) { return r.json().catch(function () { return { error: 'HTTP ' + r.status }; }); })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error || 'no salió');
        location.reload();
      }).catch(function (e) { ver('lista'); texto.textContent = '⚠️ No salió: ' + e.message; });
  }
  mic.addEventListener('click', grabar);
  parar.addEventListener('click', function () { grabador.stop(); });
  otra.addEventListener('click', grabar);
  mandar.addEventListener('click', enviar);
  $('vozCancelar').addEventListener('click', cerrar);
})();
