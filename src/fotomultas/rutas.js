// Rutas web del producto fotomultas (Ley 769/2002 + Sentencia C-038/2020)
const accesos = require('../accesos');
const D = require('./documentos');
const { validar, limpio, MAX_EDICIONES } = require('./datos');
const pagina = require('./pagina');

const visitas = new Map();
function limite(req, res, max = 40, ventanaMs = 10 * 60 * 1000) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const ahora = Date.now();
  const v = (visitas.get(ip) || []).filter((t) => ahora - t < ventanaMs);
  v.push(ahora);
  visitas.set(ip, v);
  if (v.length > max) { res.status(429).send('Demasiadas solicitudes. Intenta en unos minutos.'); return false; }
  return true;
}

function accesoFm(req, res) {
  const pa = require('../paginaAcceso');
  const st = accesos.estado(req.params.token);
  res.set('Cache-Control', 'private, no-store');
  if (!st.ok) { res.status(st.motivo === 'no_existe' ? 404 : 410).send(pa.paginaNoValida(st.motivo, st.acceso)); return null; }
  if (st.acceso.producto !== 'fotomultas' || st.acceso.tipo !== 'completo') { res.redirect(`/acceso/${encodeURIComponent(st.acceso.token)}`); return null; }
  return st.acceso;
}

function enviar(res, g, inline) {
  res.set({ 'Content-Type': g.tipo, 'Content-Length': g.datos.length, 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${g.nombre.replace(/"/g, '')}"` });
  res.end(g.datos);
}

function montar(app, opciones = {}) {
  app.get('/prueba-fotomultas', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.send(pagina.paginaVistaPrevia());
  });
  app.all('/prueba-fotomultas/diagnostico.pdf', (req, res) => {
    if (!limite(req, res)) return;
    const q = { ...req.query, ...(req.body || {}) };
    const nombre = limpio(q.nombre, 80), cedula = limpio(q.cedula || q.nit, 25), placa = limpio(q.placa, 12).toUpperCase();
    if (nombre.length < 2 || cedula.length < 5) return res.status(400).send('Escribe tu nombre y cédula.');
    const pdf = D.muestra({ nombre, cedula, placa: placa || 'ABC123', comparendo: limpio(q.comparendo, 40), fechaComparendo: limpio(q.fechaComparendo, 15), secretaria: limpio(q.secretaria, 90) });
    enviar(res, { nombre: `Diagnostico_Fotomulta_${placa || 'Muestra'}.pdf`, tipo: 'application/pdf', datos: pdf }, true);
  });

  app.post('/acceso/:token/datos-fm', (req, res) => {
    const a = accesoFm(req, res); if (!a) return;
    if (a.negocio && (a.ediciones || 0) >= MAX_EDICIONES) return res.status(403).send(pagina.paginaCompleta(a));
    const v = validar({ ...req.body, autorizaPrevio: !!a.negocio });
    if (!v.ok) return res.status(400).send(pagina.paginaCompleta(a, { entrada: { ...req.body, ...v.datos }, errores: v.errores }));
    const primera = !a.negocio;
    accesos.actualizar(a.token, { negocio: v.datos, negocioAt: Date.now(), negocioPor: 'web', ediciones: primera ? 0 : (a.ediciones || 0) + 1, autorizaDatosAt: Date.now() });
    if (opciones.alGuardar) Promise.resolve().then(() => opciones.alGuardar(a, primera)).catch((e) => console.error('[FOTOMULTAS] Aviso al guardar:', e.message));
    res.redirect(303, `/acceso/${encodeURIComponent(a.token)}?ok=1#documentos`);
  });

  app.get('/fm/:token/todo.zip', (req, res) => {
    const a = accesoFm(req, res); if (!a) return;
    if (!a.negocio) return res.redirect(`/acceso/${encodeURIComponent(a.token)}`);
    accesos.registrarUso(a.token, 'descargas');
    enviar(res, D.zipTodo(a.negocio, a.plan), false);
  });
  app.get('/fm/:token/:archivo', (req, res) => {
    const a = accesoFm(req, res); if (!a) return;
    if (!a.negocio) return res.redirect(`/acceso/${encodeURIComponent(a.token)}`);
    const m = /^([a-z0-9_]+)\.(pdf|docx)$/.exec(String(req.params.archivo || ''));
    const dc = m && D.doc(m[1]);
    if (!dc) return res.status(404).send('Documento no encontrado');
    if (!D.permitido(dc, a.plan)) return res.status(403).send(require('../paginaAcceso').paginaNoValida('bloqueado', a));
    const g = D.generar(m[1], m[2], a.negocio, a.plan);
    if (!g) return res.status(404).send('Documento no encontrado');
    accesos.registrarUso(a.token, 'descargas');
    enviar(res, g, m[2] === 'pdf');
  });
}

module.exports = { montar };
