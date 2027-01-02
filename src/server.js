require('dotenv').config();
// 26-dic: Node abandona cada intento de conexión a los 250 ms ("fetch failed", ETIMEDOUT); con el servidor ocupado eso tumbaba envíos a WhatsApp
try { require('net').setDefaultAutoSelectFamilyAttemptTimeout(2500); } catch (e) { /* versión de Node sin esta opción */ }
const express = require('express');
const path = require('path');
const store = require('./store');
const conversationFlow = require('./conversationFlow');
const waService = require('./whatsappService');
const panel = require('./panel');
const panelChat = require('./panel-chat');
const seguimiento = require('./seguimiento');
const paymentVerifier = require('./paymentVerifier');
const fs = require('fs');
const accesos = require('./accesos');
const paginaAcceso = require('./paginaAcceso');
const portalMuebles = require('./muebles/portal');
const productCatalog = require('./productCatalog');
const exportarChats = require('./exportarChats');
const zipLector = require('./zipLector');

const app = express();
// rawBody: el webhook de Whop verifica la firma sobre los bytes exactos del cuerpo
app.use(express.json({ limit: '10mb', verify: (req, _res, buf) => { if (req.url.startsWith('/webhooks/')) req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: true, limit: '10mb', verify: (req, _res, buf) => { if (req.url.startsWith('/webhooks/')) req.rawBody = buf; } })); // PayPal: el aviso se le devuelve tal cual

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN || 'lowticket_verify_token_2026';
const PANEL_TOKEN = panel.panelToken();

// Middleware de autenticación para rutas del panel y APIs
// 27-dic: al entrar con el token queda una cookie (no es el token, y el navegador no la deja leer). Solo sirve para VER el panel
// (GET /panel…): así el aviso del celular abre la página sin llevar el token. Las acciones siguen pidiendo el token.
const COOKIE_PANEL = require('crypto').createHmac('sha256', PANEL_TOKEN).update('novika-panel').digest('base64url');
function cookiePanel(req) {
  return req.method === 'GET' && /^\/panel(\/|$)/.test(req.path) && String(req.headers.cookie || '').split(/;\s*/).includes(`novika_panel=${COOKIE_PANEL}`);
}
function authPanel(req, res, next) {
  const token = req.query.token || req.headers['x-panel-token'] || req.body?.token;
  if ((!token || token !== PANEL_TOKEN) && !cookiePanel(req)) {
    return res.status(403).send(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Acceso Denegado · Emprende Dulce</title>
        <style>
          body { background: #0b0f17; color: #fff; font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
          .box { background: #151c28; border: 1px solid #222f44; padding: 30px; border-radius: 12px; text-align: center; max-width: 400px; }
          h2 { color: #ef4444; margin-bottom: 10px; }
          p { color: #94a3b8; font-size: 0.9rem; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="box">
          <h2>🔒 Acceso No Autorizado</h2>
          <p>Para entrar al panel debes incluir tu token de seguridad en la URL:<br><code>/panel?token=TU_TOKEN</code></p>
        </div>
      </body>
      </html>
    `);
  }
  next();
}

// ----------------------------------------------------------------------------
// 1. Health check para Render
// ----------------------------------------------------------------------------
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    app: 'Emprende Dulce Bot',
    product: 'Colección Repostería y Helados Artesanales ($10.000 COP)',
    discoPersistente: store.esDiscoPersistente(),
    rutaDatos: store.getDir(),
    timestamp: new Date().toISOString()
  });
});

app.get('/privacidad', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Política de Privacidad · Emprende Dulce</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#0b0f19;color:#e8edf7;line-height:1.6;margin:0;padding:0}
  .wrap{max-width:760px;margin:0 auto;padding:40px 22px}
  h1{color:#eab308;font-size:26px}
  h2{color:#4f9dff;font-size:18px;margin-top:28px}
  a{color:#4f9dff}
  .muted{color:#9aa7c2;font-size:14px}
</style>
</head>
<body>
<div class="wrap">
  <h1>Política de Privacidad — Emprende Dulce 🍰</h1>
  <p class="muted">Última actualización: 17 de noviembre de 2026</p>
  <p>En <strong>Emprende Dulce</strong> respetamos tu privacidad. Esta política explica cómo recopilamos, usamos y protegemos la información suministrada al comunicarte con nuestra línea oficial de atención en WhatsApp.</p>
  <h2>1. Información recopilada</h2>
  <p>Recopilamos tu número de teléfono, nombre de contacto y comprobantes de pago enviados voluntariamente para la entrega digital de los recetarios.</p>
  <h2>2. Uso de la información</h2>
  <p>Tus datos son utilizados exclusivamente para la entrega del material educativo digital adquirido y el soporte postventa.</p>
  <h2>3. Contacto</h2>
  <p>Para cualquier duda o solicitud de eliminación de datos, contáctanos en soporte@emprendedulce.com o directamente en nuestra línea oficial de WhatsApp (+57 310 5652478).</p>
</div>
</body>
</html>`);
});

// Servir archivos descargables y portal
// En /descargas solo quedan públicas las imágenes; los PDF, ZIP y planillas requieren enlace personal
app.use('/descargas', (req, res, next) => {
  if (/\.(jpe?g|png|webp|gif|svg)$/i.test(req.path)) return next();
  res.status(403).send(paginaAcceso.paginaNoValida('bloqueado'));
}, express.static(path.join(__dirname, '../public/descargas')));
app.use('/portal', express.static(path.join(__dirname, '../public/portal')));

// Portal Multi-Nicho de Superpacks Digitales (Estilo Creativos A-Z)
app.get(['/portal', '/catalogo', '/tienda'], (req, res) => {
  res.sendFile(path.join(__dirname, '../public/portal/index.html'));
});

// Páginas del comprador. Los archivos del pack ya no son públicos: se descargan con un
// enlace personal (/acceso/<token>) o de prueba (HONESTIDAD), que se revisa en cada descarga.
app.get(['/descargar', '/acceso'], (req, res) => {
  const pedido = req.query.p || req.query.producto;
  const prod = ['moldes', 'muebles'].includes(pedido) ? pedido : 'helados';
  res.send(paginaAcceso.paginaPublica(prod));
});
app.get(['/descargar-moldes', '/acceso-moldes'], (req, res) => res.send(paginaAcceso.paginaPublica('moldes')));

app.get(['/acceso/:token', '/prueba/:token'], (req, res) => {
  const st = accesos.estado(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!st.ok) return res.status(st.motivo === 'no_existe' ? 404 : 410).send(paginaAcceso.paginaNoValida(st.motivo, st.acceso));
  accesos.registrarUso(st.acceso.token, 'vistas');
  // Sanidad, Bioseguridad y Turismo tienen vista previa pública interactiva
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'sanidad') return res.redirect('/prueba-sanidad');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'bioseguridad') return res.redirect('/prueba-bioseguridad');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'turismo') return res.redirect('/prueba-turismo');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'drogueria') return res.redirect('/prueba-drogueria');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'odontologia') return res.redirect('/prueba-odontologia');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'fotomultas') return res.redirect('/prueba-fotomultas');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'arriendos') return res.redirect('/prueba-arriendos');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'asambleas') return res.redirect('/prueba-asambleas');
  if (st.acceso.tipo === 'prueba' && st.acceso.producto === 'bomberos') return res.redirect('/prueba-bomberos');
  res.send(st.acceso.tipo === 'prueba' ? paginaAcceso.paginaPrueba(st.acceso) : paginaAcceso.paginaCompleta(st.acceso, { guardado: req.query.ok === '1' }));
});

// Catálogo interactivo de planos (pack de muebles): con acceso completo se abren todos; con prueba, solo la muestra
app.get('/planos/:token', (req, res) => {
  const st = accesos.estado(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!st.ok) return res.status(st.motivo === 'no_existe' ? 404 : 410).send(paginaAcceso.paginaNoValida(st.motivo, st.acceso));
  if (st.acceso.producto !== 'muebles') return res.redirect(`/acceso/${encodeURIComponent(st.acceso.token)}`);
  accesos.registrarUso(st.acceso.token, 'vistas');
  res.send(portalMuebles.catalogo(st.acceso, paginaAcceso.waLink));
});
// Acceso válido de muebles para las páginas del portal de planos (o null si ya respondió con error)
function accesoMuebles(req, res) {
  const st = accesos.estado(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!st.ok) { res.status(st.motivo === 'no_existe' ? 404 : 410).send(paginaAcceso.paginaNoValida(st.motivo, st.acceso)); return null; }
  if (st.acceso.producto !== 'muebles') { res.redirect(`/acceso/${encodeURIComponent(st.acceso.token)}`); return null; }
  return st.acceso;
}
app.get('/planos/:token/buscar', (req, res) => {
  const a = accesoMuebles(req, res); if (!a) return;
  res.send(portalMuebles.buscarMedida(a, req.query));
});
app.get('/planos/:token/d/:slug', (req, res) => {
  const a = accesoMuebles(req, res); if (!a) return;
  const html = portalMuebles.diseno(a, String(req.params.slug || '').toLowerCase(), paginaAcceso.waLink);
  if (!html) return res.status(404).send('Diseño no encontrado');
  res.send(html);
});
app.get('/planos/:token/:cod/despiece.csv', (req, res) => {
  const a = accesoMuebles(req, res); if (!a) return;
  const cod = String(req.params.cod || '');
  const csv = portalMuebles.despieceCSV(a, cod, req.query);
  if (!csv) return res.status(404).send('Plano no encontrado');
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="Despiece_${cod.replace(/[^A-Z0-9x-]/gi, '')}.csv"` });
  res.send(csv);
});
app.get('/planos/:token/:cod', (req, res) => {
  const st = accesos.estado(req.params.token);
  res.set('Cache-Control', 'no-store');
  if (!st.ok) return res.status(st.motivo === 'no_existe' ? 404 : 410).send(paginaAcceso.paginaNoValida(st.motivo, st.acceso));
  if (st.acceso.producto !== 'muebles') return res.redirect(`/acceso/${encodeURIComponent(st.acceso.token)}`);
  const html = portalMuebles.plano(st.acceso, String(req.params.cod || ''), req.query, paginaAcceso.waLink);
  if (!html) return res.status(404).send('Plano no encontrado');
  res.send(html);
});

// Tope diario por enlace (accesos.reservarDescarga) y registro de los bytes que de verdad salen
function controlDescarga(req, res, a, clave, tamano) {
  // Petición Range (visor de PDF o descarga retomada): solo se aparta el tramo pedido
  const rg = /^bytes=(\d*)-(\d*)$/i.exec(String(req.headers.range || '').trim());
  const continua = !!rg && rg[1] !== '' && rg[1] !== '0';
  if (rg && tamano) {
    const ini = rg[1] !== '' ? Number(rg[1]) : Math.max(0, tamano - Number(rg[2] || 0)); // "bytes=-N" = últimos N
    const fin = rg[1] !== '' && rg[2] !== '' ? Math.min(tamano, Number(rg[2]) + 1) : tamano;
    tamano = Math.max(0, fin - ini);
  }
  const r = accesos.reservarDescarga(a.token, clave, tamano, continua);
  if (!r.ok) {
    console.warn(`[DESCARGA] Tope (${r.motivo}) en enlace ${String(a.token).slice(0, 4)}… archivo ${clave}`);
    res.status(429).set({ 'Retry-After': '3600', 'Cache-Control': 'no-store' }).send(paginaAcceso.paginaTope(r.motivo, a));
    return false;
  }
  const sock = req.socket;
  const b0 = sock ? sock.bytesWritten : 0;
  res.once('close', () => accesos.cerrarDescarga(a.token, tamano, sock ? sock.bytesWritten - b0 : 0));
  return true;
}
function tamanoDe(f) { try { return fs.statSync(f).size; } catch (_) { return 0; } }

app.get('/d/:token/:id', (req, res) => {
  const st = accesos.estado(req.params.token);
  if (!st.ok) return res.status(410).send(paginaAcceso.paginaNoValida(st.motivo, st.acceso));
  const it = accesos.archivoPermitido(st.acceso, req.params.id);
  if (!it) return res.status(403).send(paginaAcceso.paginaNoValida('bloqueado', st.acceso));
  // Las guías viven en el disco de datos (it.ruta); el resto en public/descargas
  const f = it.ruta ? it.ruta : path.join(accesos.PUBLIC, it.archivo);
  const base = it.ruta ? require('./guias/catalogo').DIR : accesos.PUBLIC;
  if (!f.startsWith(base) || !fs.existsSync(f)) return res.status(404).send('Archivo no encontrado');
  const en = it.entradaZip ? accesos.entradaZip(it) : null;
  if (it.entradaZip && !en) return res.status(404).send('Archivo no encontrado');
  if (!controlDescarga(req, res, st.acceso, it.id, en ? en.tamano : tamanoDe(f))) return;
  accesos.registrarUso(st.acceso.token, 'descargas');
  res.set('Cache-Control', 'private, no-store');
  if (en) {
    // PDF guardado dentro del ZIP del pack: se envía por partes, sin cargarlo entero en memoria
    res.set({ 'Content-Type': 'application/pdf', 'Content-Length': en.tamano, 'Content-Disposition': `attachment; filename="${path.basename(en.nombre).replace(/"/g, '')}"` });
    const flujo = zipLector.abrirEntrada(f, en);
    flujo.on('error', (e) => { console.error('[ZIP]', e.message); res.destroy(e); });
    return flujo.pipe(res);
  }
  if (it.abrir) return res.sendFile(f);
  res.download(f, path.basename(f));
});

// Un PDF suelto dentro del ZIP de una colección (solo con acceso completo)
app.get('/d/:token/:id/:n', (req, res) => {
  const st = accesos.estado(req.params.token);
  if (!st.ok || st.acceso.tipo !== 'completo') return res.status(410).send(paginaAcceso.paginaNoValida(st.ok ? 'bloqueado' : st.motivo, st.acceso));
  const it = accesos.archivoPermitido(st.acceso, req.params.id);
  const en = it && accesos.entradaPdf(it, req.params.n);
  if (!en) return res.status(404).send('Archivo no encontrado');
  if (!controlDescarga(req, res, st.acceso, `${it.id}/${en.n}`, en.tamano)) return;
  try {
    const flujo = zipLector.abrirEntrada(path.join(accesos.PUBLIC, it.archivo), en);
    accesos.registrarUso(st.acceso.token, 'descargas');
    res.set({ 'Content-Type': 'application/pdf', 'Content-Length': en.tamano, 'Cache-Control': 'private, no-store',
      'Content-Disposition': `inline; filename="${path.basename(en.nombre).replace(/"/g, '')}"` });
    flujo.on('error', (e) => { console.error('[ZIP] Error leyendo', en.nombre, e.message); res.destroy(e); });
    flujo.pipe(res);
  } catch (e) {
    console.error('[ZIP]', e.message);
    res.status(500).send('No se pudo abrir el archivo');
  }
});

// Calculadora de costos que el bot regala en el primer seguimiento (abre en el navegador del celular)
app.get('/regalo/calculadora', (req, res) => {
  const archivo = req.query.p === 'moldes'
    ? 'moldes/11_Bonos/Bono_04_Calculadora_Costos_Precios_Confeccion.html'
    : req.query.p === 'muebles'
      ? 'muebles/Bonos/Calculadora_Costos_Laminas_y_Cotizacion.html'
      : 'Bono_01_Calculadora_Costos_y_Precios.html';
  const f = path.join(accesos.PUBLIC, archivo);
  if (!fs.existsSync(f)) return res.status(404).send('No encontrado');
  res.sendFile(f);
});

// Muestras gratis que el bot envía por WhatsApp (solo los PDF de public/descargas/muestras)
app.get('/muestra/:file', (req, res) => {
  const nombre = path.basename(String(req.params.file || ''));
  if (!/^Muestra_[\w-]+\.pdf$/.test(nombre)) return res.status(404).send('No encontrado');
  const f = path.join(accesos.PUBLIC, 'muestras', nombre);
  if (!fs.existsSync(f)) return res.status(404).send('No encontrado');
  res.set('Content-Disposition', `inline; filename="${nombre}"`);
  res.sendFile(f);
});

// Plan de Saneamiento (sanidad): vista previa gratis, formulario de datos del negocio y documentos generados
require('./sanidad/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Manual de Bioseguridad y PGIRH (bioseguridad): peluquerías, barberías, spa de uñas y estéticas
require('./bioseguridad/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Kit RNT + Sostenibilidad Turística (turismo): Airbnb, viviendas turísticas, glampings y hoteles
require('./turismo/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Manual de Procesos Res. 1403 (drogueria): droguerías y farmacias minoristas
require('./drogueria/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Bioseguridad, Esterilización y PGIRASA (odontologia): consultorios odontológicos Res. 3100
require('./odontologia/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Kit Fotomultas y Prescripción de Comparendos (fotomultas): Ley 769/2002 + Sentencia C-038/2020
require('./fotomultas/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Kit Blindaje para Propietarios / Arrendadores (arriendos): Ley 820 de 2003
require('./arriendos/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Kit Asamblea de Propiedad Horizontal (asambleas): Ley 675 de 2001
require('./asambleas/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Kit Visita de Bomberos (bomberos): Plan de Emergencias y Contingencias
require('./bomberos/rutas').montar(app, { alGuardar: (a, primera) => conversationFlow.avisarDocumentosSanidad(a, primera) });
// Muestras de los kits generadas desde el chat de WhatsApp (enlace temporal que descarga Meta)
require('./kits').montar(app);
// Webhook de Whop: pagos internacionales en dólares → venta + entrega automática por WhatsApp
require('./internacional').montar(app, conversationFlow);
require('./paypal').montar(app, conversationFlow); // /pp/:token y /webhooks/paypal
require('./oxxoPagina').montar(app, conversationFlow, authPanel); // /ox/:token: código de OXXO con un botón
require('./yapePagina').montar(app, authPanel); // /yp/:token: Yape con un botón (Perú)
require('./dlocal').montar(app, conversationFlow, authPanel); // /webhooks/dlocal: cobro en soles con dLocal Go (Perú)
// Recuperación de leads de la caída 2→5 dic (simulacro con GET; envío con POST ...&enviar=1)
require('./recuperacion').montar(app, authPanel);

// ----------------------------------------------------------------------------
// 2. Webhook de Meta: Handshake inicial (GET)
// ----------------------------------------------------------------------------
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('[WEBHOOK] Handshake de Meta verificado con éxito.');
      return res.status(200).send(challenge);
    } else {
      console.warn('[WEBHOOK] Token de verificación de Meta inválido.');
      return res.sendStatus(403);
    }
  }
  res.sendStatus(400);
});

// ----------------------------------------------------------------------------
// 3. Webhook de Meta: Recepción de eventos y mensajes (POST)
// ----------------------------------------------------------------------------
const entrantes = require('./entrantes');
const ultimosReferral = []; // diagnóstico de ctwa_clid (en memoria, sin datos personales)
app.post('/webhook', async (req, res) => {
  // Respuesta inmediata 200 OK a Meta para evitar reintentos duplicados
  res.status(200).send('EVENT_RECEIVED');

  try {
    const body = req.body;
    if (body.object === 'whatsapp_business_account') {
      const entry = body.entry?.[0];
      const change = entry?.changes?.[0]?.value;

      // Guardar los recibos de Meta (sent, delivered, read o failed). Esto
      // permite diagnosticar mensajes aceptados por la API que no llegan.
      const statuses = change?.statuses || [];
      for (const status of statuses) {
        const saved = store.registrarEstadoEntrega(status);
        console.log('[WA DELIVERY]', JSON.stringify(saved));
      }

      // Actualizar perfil del cliente si viene en contacts
      const contact = change?.contacts?.[0];
      if (contact && contact.wa_id) {
        store.actualizarPerfil(contact.wa_id, {
          nombre: contact.profile?.name || null
        });
      }

      // Procesar mensajes entrantes
      const messages = change?.messages;
      if (!messages || messages.length === 0) return;

      const message = messages[0];
      const from = message.from;
      if (!from || from === 'undefined') return;
      if (message.referral) {
        ultimosReferral.unshift({ at: new Date().toISOString(), campos: Object.keys(message.referral), ctwa: !!message.referral.ctwa_clid, sourceType: message.referral.source_type || null });
        ultimosReferral.length = Math.min(ultimosReferral.length, 30);
        console.log('[REFERRAL]', JSON.stringify(ultimosReferral[0]));
      }

      if (message.id) {
        waService.markAsRead(message.id).catch(() => {});
      }

      if (entrantes.repetido(message.id)) return;
      await entrantes.atender(conversationFlow, from, message);
    }
  } catch (error) {
    console.error('[SERVER ERROR] Error procesando evento de webhook:', error);
  }
});

// ----------------------------------------------------------------------------
// 4. Panel Web Administrativo
// ----------------------------------------------------------------------------
// 23-dic: totales para el widget del celular. SIN token a propósito (OK del dueño): un widget no
// puede guardar tokens. Solo totales: nunca teléfonos, nombres ni comprobantes. Se guarda 1 minuto
// para que el botón de refrescar traiga lo del momento; si nadie la pide, no se calcula nada.
// El gasto de hoy también se relee cada minuto; el de 7 días, cada 10.
let widgetGuardado = null;
async function totalesWidget() {
  const resumenNegocio = require('./resumenNegocio');
  const pautaMeta = require('./pautaMeta');
  const P = resumenNegocio.periodos();
  const ids = Object.keys(P);
  const filas = await Promise.all(ids.map((k) => pautaMeta.obtener(P[k].fDesde, P[k].fHasta, k === 'hoy' ? 55 * 1000 : undefined)));
  const R = resumenNegocio.calcular(Object.fromEntries(ids.map((k, i) => [k, filas[i]])));
  const salida = { ok: true, at: Date.now(), pautaOk: true };
  for (const k of ids) {
    const { total: t, pauta, productos, guias } = R[k];
    const conPauta = !!(pauta && pauta.conectada && !pauta.error);
    if (!conPauta) salida.pautaOk = false;
    salida[k] = { dia: P[k].fHasta, ventas: t.ventas, vendido: t.recaudo, porAcreditar: t.oxxo, chats: t.chats, cierre: t.cierre == null ? null : Number(t.cierre.toFixed(1)), pauta: conPauta ? t.pauta : null, libre: conPauta ? t.recaudo - t.pauta : null };
    if (k === 'd7') {
      salida[k].top = [
        ...productos.filter((p) => p.id && p.id !== 'guias').map((p) => ({ nombre: productCatalog.infoProducto(p.id).etiqueta, ventas: p.ventas, vendido: p.recaudo })),
        ...guias.filter((g) => g.slug).map((g) => ({ nombre: g.titulo, ventas: g.ventas, vendido: g.recaudo }))
      ].filter((x) => x.ventas > 0).sort((a, b) => b.vendido - a.vendido).slice(0, 4);
    }
  }
  return salida;
}
app.get('/widget.json', async (req, res) => {
  try {
    if (!widgetGuardado || Date.now() > widgetGuardado.hasta) {
      const promesa = totalesWidget();
      widgetGuardado = { hasta: Date.now() + 60 * 1000, promesa };
    }
    res.set('Cache-Control', 'no-store').json(await widgetGuardado.promesa);
  } catch (e) {
    widgetGuardado = null;
    console.warn('[WIDGET]', e.message);
    res.status(500).json({ ok: false });
  }
});

app.get('/panel', authPanel, async (req, res) => {
  const aviso = req.query.aviso || '';
  // Pauta de Meta (opcional): sale el último dato guardado y la página pide el nuevo a los pocos segundos
  const pautas = await panel.cargarPauta();
  res.set('Cache-Control', 'no-store');
  res.append('Set-Cookie', `novika_panel=${COOKIE_PANEL}; Path=/panel; Max-Age=${180 * 86400}; HttpOnly; SameSite=Lax${req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`);
  res.send(panel.render(aviso, { pautas, ligero: true }));
});

// 27-dic: cada pestaña del panel llega aparte (chats y ventas de a 40, ya filtrados)
app.get('/panel/parte/:nombre', authPanel, async (req, res) => {
  try {
    const t = (v) => String(v == null ? '' : v).slice(0, 80);
    const q = req.query;
    const filtro = { q: t(q.q), pais: t(q.pais), prod: t(q.prod), estado: t(q.estado), n: t(q.n), cnt: q.cnt === '1' };
    const pautas = req.params.nombre === 'resumen' ? await panel.cargarPauta() : {};
    const r = panel.parte(req.params.nombre, { pautas, filtro });
    if (!r) return res.status(404).json({ error: 'no existe' });
    res.set('Cache-Control', 'no-store').json(r);
  } catch (e) {
    console.error('[PANEL] Parte', req.params.nombre, e);
    res.status(500).json({ error: 'no se pudo armar' });
  }
});

// 2-ene: registro de las cuentas de México (src/cuentasMx.js)
app.post('/api/cuentas-mx/:que', authPanel, (req, res) => {
  const c = require('./cuentasMx'), b = req.body || {}, q = req.params.que;
  if (q === 'agregar') { const r = c.agregar(b.clabe, b.titular); console.log('[CUENTAS MX] Agregar:', String(b.clabe || '').replace(/\D/g, '').length, 'números ·', r.ok ? 'guardada' : r.aviso); return res.json(r); }
  const n = q === 'marcar' ? c.marcar(b.ids, String(b.llego || ''), String(b.cuenta || '')) : q === 'mover' ? c.mover(b.cuenta) : q === 'deshacer' ? c.deshacer(b.cuenta, b.at) : -1;
  if (n < 0) return res.status(404).json({ error: 'no existe' });
  res.json({ ok: true, n });
});
app.get('/api/cuentas-mx', authPanel, (req, res) => res.json(require('./cuentasMx').datos()));

// 27-dic: el panel como app en el celular y sus avisos (src/avisos.js)
const panelUi = require('./panel-estilo');
app.get('/panel/app.webmanifest', authPanel, (req, res) => res.type('application/manifest+json').set('Cache-Control', 'no-store').send(JSON.stringify(panelUi.manifiesto(PANEL_TOKEN))));
app.get('/panel-sw.js', (req, res) => res.type('application/javascript').set('Cache-Control', 'no-cache').send(panelUi.SW));
app.get('/panel-icono-:lado.png', (req, res) => {
  const png = panelUi.icono(Number(req.params.lado));
  if (!png) return res.status(404).end();
  res.type('image/png').set('Cache-Control', 'public, max-age=604800').send(png);
});
app.post('/api/avisos/suscribir', authPanel, (req, res) => {
  const ok = require('./avisos').suscribir(req.body?.sub, req.body?.equipo);
  res.status(ok ? 200 : 400).json({ ok });
});
app.post('/api/avisos/quitar', authPanel, (req, res) => res.json({ ok: require('./avisos').quitar(String(req.body?.endpoint || '')) }));
app.post('/api/avisos/tipos', authPanel, (req, res) => res.json({ ok: true, tipos: require('./avisos').cambiarTipos(req.body || {}) }));
app.post('/api/avisos/probar', authPanel, async (req, res) => { const r = await require('./avisos').probar(); res.json({ ok: true, enviados: r.filter((x) => x.ok).length, errores: r.filter((x) => !x.ok).map((x) => x.error) }); });

// 5. Visor de Chat Individual
// Comprobantes e imágenes recibidas por WhatsApp (solo con el token del panel)
app.get('/panel/media/:file', authPanel, (req, res) => {
  const f = store.rutaMedia(req.params.file);
  if (!f) return res.status(404).send('Imagen no encontrada');
  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(f);
});

// 27-dic: oír en el panel las notas de voz de los clientes (Meta las guarda unos días)
app.get('/panel/audio/:id/:media', authPanel, async (req, res) => {
  const conv = store.todasLasConversaciones()[String(req.params.id).replace(/\D/g, '')];
  if (!conv || !(conv.messages || []).some((m) => m.mediaId === req.params.media)) return res.status(404).send('No está ese audio');
  try {
    const m = await waService.downloadMedia(req.params.media);
    res.set('Cache-Control', 'private, max-age=86400').type(String(m.mimeType || 'audio/ogg').split(';')[0]).send(m.buffer);
  } catch (e) { res.status(404).send('Meta ya no tiene este audio'); }
});
// Nota de voz grabada en el panel: la manda por WhatsApp y deja el chat en manos de la persona
app.post('/api/chats/:id/audio', authPanel, express.raw({ type: () => true, limit: '12mb' }), async (req, res) => {
  try {
    const r = await require('./notaVoz').enviar(waService, String(req.params.id).replace(/\D/g, ''), req.body);
    res.json({ ok: true, ...r });
  } catch (e) { console.error('[NOTA DE VOZ]', e.message); res.status(400).json({ ok: false, error: e.message }); }
});
app.get('/voz/:nombre', (req, res) => {
  const f = require('./notaVoz').archivoDe(String(req.params.nombre).split('.')[0]);
  if (!f) return res.status(404).end();
  res.type(f.endsWith('.ogg') ? 'audio/ogg' : 'audio/mp4').sendFile(f);
});

app.get('/panel/chat', authPanel, (req, res) => {
  const phone = req.query.id;
  if (!phone) return res.redirect(`/panel?token=${PANEL_TOKEN}#chats`);
  const aviso = req.query.aviso || '';
  res.send(panelChat.renderChat(phone, aviso));
});

// ----------------------------------------------------------------------------
// 6. APIs Administrativas
// ----------------------------------------------------------------------------

// 19-dic: corregir el monto de un pedido (p. ej. pago en dos partes que quedó con el valor de la segunda)
app.post('/api/pedidos/:id/monto', authPanel, (req, res) => {
  const pedido = store.obtenerPedido(req.params.id);
  // 28-dic: ventas de México, el valor se corrige en pesos mexicanos (?mxn=150) y se recalcula lo demás
  const mxn = Number(req.query.mxn || req.body?.mxn) || 0;
  if (pedido && mxn) {
    if (!pedido.montoMxn || mxn < 10 || mxn > 5000) return res.status(400).json({ ok: false, error: 'no es una venta de México o el valor no es válido' });
    const montoUsd = require('./internacional').montoEnUsd({}, { mxn }), amount = Math.round(montoUsd * (Number(process.env.INTL_TASA_COP) || 3430));
    store.actualizarPedido(pedido.id, { amount, montoUsd, montoMxn: mxn, montoCorregido: { anterior: pedido.amount, anteriorMxn: pedido.montoMxn, at: Date.now() } });
    return res.json({ ok: true, id: pedido.id, anteriorMxn: pedido.montoMxn, mxn, monto: amount });
  }
  const monto = Math.round(Number(String(req.query.monto || req.body?.monto || '').replace(/\D/g, '')));
  if (!pedido || !monto || monto < 100 || monto > 1000000) return res.status(400).json({ ok: false, error: 'pedido o monto inválido' });
  const anterior = pedido.amount;
  store.actualizarPedido(pedido.id, { amount: monto, montoCorregido: { anterior, at: Date.now() } });
  res.json({ ok: true, id: pedido.id, anterior, monto });
});

// Aprobación manual de un pedido
app.post('/api/pedidos/:id/aprobar', authPanel, async (req, res) => {
  const id = req.params.id;
  const pedido = store.obtenerPedido(id);

  if (!pedido) {
    return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Error:+Pedido+no+encontrado#pendientes`);
  }

  // 19-dic: doble clic en "Aprobar" (la entrega tarda unos segundos) mandaba la guía 2 veces
  const otro = store.pedidosDeTelefono(pedido.phone).some((p) => p.id !== pedido.id && p.status === 'VERIFICADO' && Date.now() - (p.verifiedAt || 0) < 10 * 60 * 1000);
  if ((pedido.status === 'VERIFICADO' && Date.now() - (pedido.verifiedAt || 0) < 10 * 60 * 1000) || (pedido.status === 'DESCARTADO' && otro)) {
    return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Ese+pago+ya+estaba+aprobado+y+entregado#pendientes`);
  }

  // Ticket de OXXO: queda acreditado con la fecha del pago y no se vuelve a entregar si ya se entregó
  if (pedido.status === require('./oxxo').ESTADO) {
    try { await require('./oxxo').acreditar(pedido, conversationFlow); } catch (err) { console.error('[OXXO] Error al acreditar:', err.message); }
    return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=${encodeURIComponent('✅ Pago de OXXO acreditado')}#pendientes`);
  }

  const settings = store.getSettings();
  store.aprobarPedido(id, { aprobadoPor: 'operador' });

  // Enviar mensaje de confirmación y entrega por WhatsApp usando la lógica centralizada
  try {
    await conversationFlow.enviarEntregaProducto(pedido.phone, settings, { pedidoId: pedido.id, producto: pedido.producto });
  } catch (err) {
    console.error('[APROBAR ERROR] Error enviando mensaje de entrega a WhatsApp:', err.message);
  }

  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=¡Pedido+${id}+aprobado+y+entregado+con+éxito!#pendientes`);
});

// OXXO pendiente de acreditación: entregar la guía sin esperar a Whop
app.post('/api/pedidos/:id/entregar', authPanel, async (req, res) => {
  const oxxo = require('./oxxo'), pedido = store.obtenerPedido(req.params.id);
  const volver = (m) => res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=${encodeURIComponent(m)}#pendientes`);
  if (!pedido || pedido.status !== oxxo.ESTADO) return volver('Ese pago ya no está pendiente');
  if (pedido.entregadoAt) return volver('Esa guía ya se había entregado');
  try { await oxxo.entregarYa(pedido, conversationFlow); volver('📦 Guía entregada. El pago sigue pendiente de acreditación'); } catch (e) { volver('Error: ' + e.message); }
});

// Anotar a mano un ticket de OXXO: { mxn, pagado (ms), imagen, referencia, entregado: '1' }. No le escribe al cliente.
app.post('/api/chats/:id/oxxo', authPanel, (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, ''), lead = store.getLead(phone) || {}, b = req.body || {};
  const mxn = Number(b.mxn) || 0, imagen = /^\/panel\/media\/[\w.-]+$/.test(b.imagen || '') ? b.imagen : null;
  if (!lead.guia || !mxn) return res.status(400).json({ error: 'falta la guía del cliente o el valor (mxn)' });
  if (store.compradorDe(phone, 'guias')) return res.status(409).json({ error: 'ya tiene una venta registrada' });
  const montoUsd = require('./internacional').montoEnUsd({}, { mxn });
  const p = require('./oxxo').registrar(phone, { guia: lead.guia, mxn, montoUsd, url: imagen, referencia: String(b.referencia || '').slice(0, 40) || null, pagadoAt: Number(b.pagado) || Date.now(), entregado: b.entregado === '1' });
  res.json({ ok: true, id: p.id, monto: p.amount, estado: p.status });
});

// Corregir el producto de una venta (p. ej. quedó como postres y era moldes).
// Desactiva el enlace del producto equivocado, crea el del correcto y, si se pide, lo envía por WhatsApp.
app.post('/api/pedidos/:id/producto', authPanel, async (req, res) => {
  const pedido = store.obtenerPedido(req.params.id);
  const nuevo = req.body?.producto;
  const volver = (m) => res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=${encodeURIComponent(m)}#pedidos`);
  if (!pedido || !productCatalog.PRODUCTOS[nuevo]) return volver('Pedido o producto no válido');
  try {
    const anterior = pedido.producto || 'helados';
    store.actualizarPedido(pedido.id, { producto: nuevo, product: productCatalog.PRODUCTOS[nuevo].nombre, productoCorregido: `${anterior} → ${nuevo}` });
    store.saveLead(pedido.phone, { producto: nuevo, productoFijado: true });
    // los demás pedidos abiertos de este cliente también pasan al producto correcto
    store.pedidosDeTelefono(pedido.phone).filter((p) => p.id !== pedido.id && p.status === 'PENDIENTE')
      .forEach((p) => store.actualizarPedido(p.id, { producto: nuevo, product: productCatalog.PRODUCTOS[nuevo].nombre }));
    if (anterior !== nuevo) {
      const viejo = accesos.completoDe(pedido.phone, anterior);
      if (viejo) accesos.desactivar(viejo.token);
    }
    const a = accesos.crear(pedido.phone, nuevo, 'completo', { pedidoId: pedido.id });
    store.actualizarPedido(pedido.id, { accesoToken: a.token });
    if (req.body?.reenviar === '1') {
      const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
      const info = productCatalog.infoProducto(nuevo);
      const txt = `Aquí tienes tu enlace personal de descarga del *${productCatalog.PRODUCTOS[nuevo].nombre}* ${info.emoji}\n\n${host}/acceso/${a.token}\n\nGuárdalo: es solo tuyo y no vence 🙌`;
      await waService.sendTextMessage(pedido.phone, txt);
      store.agregarMensaje(pedido.phone, { from: 'operador', text: txt, type: 'text' });
    }
    volver(`Venta ${pedido.id} corregida a ${productCatalog.infoProducto(nuevo).etiqueta}${req.body?.reenviar === '1' ? ' y enlace enviado' : ''}`);
  } catch (e) {
    volver('Error: ' + e.message);
  }
});

// Enlaces personales: reenviar por WhatsApp o desactivar
app.post('/api/accesos/reenviar', authPanel, async (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '');
  const producto = req.body?.producto || (store.getLead(phone) || {}).producto || 'helados';
  try {
    const a = accesos.crear(phone, producto, 'completo');
    const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
    const txt = `Aquí tienes de nuevo tu enlace personal de descarga 🙌\n\n${host}/acceso/${a.token}\n\nGuárdalo: es solo tuyo y no vence.`;
    await waService.sendTextMessage(phone, txt);
    store.agregarMensaje(phone, { from: 'operador', text: txt, type: 'text' });
    res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Enlace+reenviado+a+%2B${phone}#pedidos`);
  } catch (e) {
    res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Error+al+reenviar:+${encodeURIComponent(e.message)}#pedidos`);
  }
});

app.post('/api/accesos/:tok/desactivar', authPanel, (req, res) => {
  const a = accesos.desactivar(req.params.tok);
  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=${a ? 'Enlace+desactivado.+Puedes+reenviar+uno+nuevo.' : 'Enlace+no+encontrado'}#pedidos`);
});

// Rechazo de un pedido
app.post('/api/pedidos/:id/rechazar', authPanel, async (req, res) => {
  const id = req.params.id;
  const motivo = req.body?.motivo || 'Comprobante no válido o valor incompleto';
  const pedido = store.obtenerPedido(id);

  if (pedido) {
    store.rechazarPedido(id, motivo);
    const mensajeRechazo =
      `Hola 🙌 Revisamos tu comprobante pero no pudimos validar la transferencia de los ${pedido.montoMxn ? '$' + pedido.montoMxn + ' MXN' : '$' + Number(pedido.amount || require('./ventas').precioNormal(pedido.producto)).toLocaleString('es-CO') + ' COP'} en la cuenta bancaria (${motivo}).\n\n` +
      `Si ya realizaste el pago, por favor envíanos de nuevo una captura donde se vea clara la fecha, hora y número de referencia para verificarlo de inmediato.`;
    try {
      await waService.sendTextMessage(pedido.phone, mensajeRechazo);
      store.agregarMensaje(pedido.phone, { from: 'bot', text: mensajeRechazo, type: 'text' });
    } catch {}
  }

  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Pedido+${id}+marcado+como+rechazado#pendientes`);
});

// Descarte silencioso de un pedido pendiente (quitar de la lista sin enviar mensaje por WhatsApp)
app.post('/api/pedidos/:id/descartar', authPanel, async (req, res) => {
  const id = req.params.id;
  const pedido = store.obtenerPedido(id);

  if (pedido) {
    store.descartarPedido(id, 'Descartado manualmente desde el panel (sin notificar)');
    console.log(`[PANEL] Pedido ${id} descartado silenciosamente (sin mensaje al cliente).`);
  }

  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Pedido+${id}+descartado+de+la+lista+(sin+notificar)#pendientes`);
});

// Responder directamente a un cliente desde el panel
app.post('/api/chats/:id/responder', authPanel, async (req, res) => {
  const phone = req.params.id;
  const mensaje = req.body?.mensaje;

  if (phone && mensaje) {
    try {
      // 1. Enviar mensaje por WhatsApp
      await waService.sendTextMessage(phone, mensaje);

      // 2. Guardar en el historial como 'operador' y destrabar pitchPendiente si acababan de corregir el producto
      store.agregarMensaje(phone, { from: 'operador', text: mensaje, type: 'text' });
      const leadOp = store.getLead(phone);
      if (leadOp && leadOp.pitchPendiente) {
        store.saveLead(phone, { pitchPendiente: false, ...(leadOp.step === 'INICIO' ? { step: 'PLANES_ENVIADOS' } : {}) });
      }

      // 3. Pausar el bot automáticamente para que el humano tenga el control total
      store.setPaused(phone, true);
      store.marcarAtendido(phone, true);
      if ((store.getLead(phone) || {}).pidePersona) store.saveLead(phone, { pidePersona: null });
    } catch (err) {
      console.error('[RESPONDER ERROR]:', err.message);
      return res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=Error+al+enviar+mensaje#chats`);
    }
  }

  res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}`);
});

// Corregir a mano el producto de un chat (sin pedido): el lead empieza de cero en el producto correcto
// y queda fijado para que las palabras clave no lo vuelvan a cambiar. No le envía nada al cliente.
// Guías PDF: subir sus archivos al disco de datos (no van en Git). Cuerpo = el archivo tal cual.
//   curl -X POST -H "x-panel-token: …" --data-binary @guia.pdf https://…/api/guias/<slug>/guia.pdf
app.post('/api/guias/:slug/:archivo', authPanel, express.raw({ type: () => true, limit: '80mb' }), (req, res) => {
  try {
    const cat = require('./guias/catalogo');
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ ok: false, error: 'cuerpo vacío' });
    res.json({ ok: true, ...cat.guardarArchivo(req.params.slug, req.params.archivo, req.body) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});
app.get('/api/guias', authPanel, (req, res) => {
  const cat = require('./guias/catalogo');
  res.json(cat.listaTodas().map((g) => ({ slug: g.slug, titulo: g.titulo, precio: cat.precio(g), pais: g.pais || null, mxn: g.mxn || null, pen: g.pen || null, penDescuento: g.penDescuento || null, penAntes: g.penAntes || null, usd: g.usd || null, usdDescuento: g.usdDescuento || null, metaIds: g.metaIds || [],
    archivos: cat.ARCHIVOS.filter((a) => cat.existe(g.slug, a)) })));
});
// 27-dic: unidad gratis a quien no paga por adelantado: cuántos la recibieron y cuántos compraron después (sin datos de clientes)
app.get('/api/diagnostico-unidad', authPanel, (req, res) => {
  const ls = store.getAllLeads().filter((l) => l.unidadEnviada);
  const compro = (l) => !!store.compradorDe(l.phone, 'guias') && (l.unidadGuia === l.guia);
  res.json({ recibieron: ls.length, compraron: ls.filter(compro).length, detalle: ls.sort((a, b) => b.unidadEnviada - a.unidadEnviada).slice(0, 60).map((l) => ({ at: new Date(l.unidadEnviada).toISOString(), guia: l.unidadGuia, compro: compro(l) })) });
});
// Prueba del link de pago de una guía para afuera (no le escribe a nadie)
app.post('/api/guias-link-prueba/:slug', authPanel, async (req, res) => {
  try { res.json({ ok: true, ...(await require('./internacional').linkPrueba(req.params.slug)) }); } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
// Imagen de portada y muestra de una guía (públicas: se mandan por WhatsApp y se ven antes de pagar)
app.get('/guias/:slug/:archivo', (req, res) => {
  const cat = require('./guias/catalogo');
  if (!/^unidad[1-7]\.pdf$/.test(req.params.archivo) && !['portada.jpg', 'muestra.pdf', 'unidad.pdf', 'pagina1.jpg', 'pagina2.jpg', 'pagina3.jpg', 'vista1.jpg', 'vista2.jpg', 'vista3.jpg', 'indice.jpg'].includes(req.params.archivo)) return res.status(404).end();
  const f = cat.ruta(req.params.slug, req.params.archivo);
  if (!f || !fs.existsSync(f)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=3600');
  res.sendFile(f);
});

// 21-dic: notas de voz del dueño (claves: desconfianza, cuentas, muestra)
//   curl -X POST -H "x-panel-token: …" --data-binary @audio.ogg https://…/api/audios/desconfianza
//   POST /api/audios/<clave>/desde-chat/<teléfono>?n=1  → toma la nota de voz n (1 = la última) que esa persona le mandó al bot
// 21-dic: tarjetas de entrega real (PNG, sin datos del cliente) para quien desconfía
app.get('/tarjetas/:archivo', (req, res) => {
  const f = require('./tarjetas').ruta(req.params.archivo);
  if (!f) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400').type('image/png').sendFile(f);
});
app.get('/api/audios', authPanel, (req, res) => res.json(require('./audiosDueno').lista()));
app.post('/api/audios/:clave', authPanel, express.raw({ type: () => true, limit: '10mb' }), (req, res) => {
  try { res.json({ ok: true, ...require('./audiosDueno').guardar(req.params.clave, req.body) }); } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
app.post('/api/audios/:clave/desde-chat/:id', authPanel, async (req, res) => {
  try {
    const ad = require('./audiosDueno');
    if (!ad.valida(req.params.clave)) return res.status(400).json({ ok: false, error: 'clave inválida' });
    const phone = String(req.params.id).replace(/\D/g, '');
    const audios = ((store.obtenerConversacion(phone) || {}).messages || []).filter((m) => m.from === 'cliente' && m.mediaId);
    const n = Math.max(1, Number(req.query.n) || 1);
    const m = audios[audios.length - n];
    if (!m) return res.status(404).json({ ok: false, error: `ese chat no tiene la nota de voz ${n} (tiene ${audios.length})` });
    const media = await waService.downloadMedia(m.mediaId);
    res.json({ ok: true, ...ad.guardar(req.params.clave, media.buffer), mime: media.mimeType });
  } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
app.delete('/api/audios/:clave', authPanel, (req, res) => { require('./audiosDueno').borrar(req.params.clave); res.json({ ok: true }); });
app.get('/audios/:archivo', (req, res) => {
  const f = require('./audiosDueno').ruta(String(req.params.archivo).replace(/\.ogg$/, ''));
  if (!f || !fs.existsSync(f)) return res.status(404).end();
  res.set('Content-Type', 'audio/ogg');
  res.sendFile(f);
});

app.post('/api/chats/:id/producto', authPanel, (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  const nuevo = String(req.body?.producto || req.query.producto || '').trim();
  const lead = store.getLead(phone);
  if (!lead || !productCatalog.PRODUCTOS[nuevo]) return res.status(400).json({ error: 'Chat o producto no válido' });
  const anterior = lead.producto;
  // 16-dic: para guías se puede indicar cuál (?guia=<slug>)
  const guia = nuevo === 'guias' ? String(req.body?.guia || req.query.guia || '').trim() : '';
  if (guia && !require('./guias/catalogo').get(guia)) return res.status(400).json({ error: 'Guía no válida' });
  if (anterior !== nuevo || guia) conversationFlow.cambiarProducto(phone, lead, nuevo, guia ? { guia, esperaProducto: false, productoSinAclarar: false } : {});
  store.saveLead(phone, { productoFijado: true });
  // ?enviar=1: reanuda el bot y le manda ya la presentación normal del producto (para chats que quedaron sin atender)
  if (String(req.body?.enviar || req.query.enviar || '') === '1') {
    store.setPaused(phone, false);
    conversationFlow.sendMainPitch(phone, conversationFlow.getSettings(), null, nuevo)
      .then(() => res.json({ ok: true, anterior, producto: nuevo, guia: guia || null, enviado: true }))
      .catch((e) => res.status(500).json({ ok: false, error: e.message }));
    return;
  }
  res.json({ ok: true, anterior, producto: nuevo, guia: guia || null });
});

// 29-dic: combo de dos guías armado desde el chat del panel
app.post('/api/chats/:id/combo', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  let r;
  try { r = await conversationFlow.ofrecerCombo(phone, [req.body?.guia1, req.body?.guia2], req.body?.precio); } catch (e) { r = { error: 'no se pudo enviar: ' + e.message }; }
  res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=${encodeURIComponent(r.ok ? '🎁 Combo enviado con las cuentas' : 'Error: ' + r.error)}`);
});

// 19-dic: chat en pausa porque no se supo qué producto quería: reanuda el bot y le vuelve a mandar la lista de opciones
app.post('/api/chats/:id/preguntar-producto', authPanel, (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  if (!store.getLead(phone)) return res.status(404).json({ ok: false, error: 'Chat no encontrado' });
  // 27-dic: ?catalogo=1 manda la lista completa de guías en vez de las opciones
  if (String(req.query.catalogo || '') === '1') {
    store.setPaused(phone, false);
    store.saveLead(phone, { pidePersona: null });
    return conversationFlow.enviarCatalogo(phone).then(() => res.json({ ok: true, enviado: true })).catch((e) => res.status(500).json({ ok: false, error: e.message }));
  }
  conversationFlow.preguntarProductoLista(phone, true)
    .then(() => {
      store.setPaused(phone, false);
      store.saveLead(phone, { esperaProducto: true, productoSinAclarar: false, productoFijado: false, metodoDeteccion: 'DEFAULT', preguntasProducto: 1, listasReenviadas: 0, pitchPendiente: true, step: 'INICIO' });
      res.json({ ok: true, enviado: true });
    })
    .catch((e) => res.status(500).json({ ok: false, error: e.message }));
});

// 19-dic: quitar el aviso "espera que le escribas" sin escribirle al cliente
app.post('/api/chats/:id/atendido', authPanel, (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  if (store.getLead(phone)) store.saveLead(phone, { pidePersona: null });
  store.marcarAtendido(phone, true);
  res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=${encodeURIComponent('Listo, aviso quitado')}`);
});

// 19-dic: mandar la muestra de la guía en imágenes (cliente al que no le abre el PDF)
app.post('/api/chats/:id/muestra-imagenes', authPanel, (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  if (!store.getLead(phone)) return res.status(404).json({ ok: false, error: 'Chat no encontrado' });
  conversationFlow.enviarMuestraImagenes(phone)
    .then((ok) => { if (ok) store.saveLead(phone, { pidePersona: null }); res.status(ok ? 200 : 400).json({ ok }); })
    .catch((e) => res.status(500).json({ ok: false, error: e.message }));
});

// 27-dic: a mano, la unidad gratis de la guía a quien no quiere pagar sin ver (?n=5 manda otra unidad, si su PDF está subido)
app.post('/api/chats/:id/unidad', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  const lead = store.getLead(phone), n = Number(req.query.n) || null;
  const u = lead && require('./guias/unidad').de({ ...lead, unidadGuia: lead.guia, unidadN: n });
  if (!u || lead.unidadEnviada || (n && u.archivo !== `unidad${n}.pdf`)) return res.status(400).json({ ok: false, error: !u ? 'Chat sin guía o guía sin esa unidad' : lead.unidadEnviada ? 'Ya la recibió' : 'Esa unidad no está subida' });
  try {
    store.saveLead(phone, { unidadN: n, unidadGuia: lead.guia });
    await conversationFlow.enviarUnidadGratis(phone);
    const ok = !!(store.getLead(phone) || {}).unidadEnviada;
    if (ok) store.saveLead(phone, { pidePersona: null });
    res.status(ok ? 200 : 502).json({ ok, unidad: u.titulo });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// 27-dic: a mano, los datos de pago de México (CLABE, OXXO y tarjeta) a un número de otro país que está en México
app.post('/api/chats/:id/datos-mx', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, ''), intl = require('./internacional');
  const lead = store.getLead(phone), g = lead && intl.guiaDe(phone, lead);
  if (!g || !(Number(g.mxn) > 0)) return res.status(400).json({ ok: false, error: 'La guía de este chat no tiene precio en pesos mexicanos' });
  try {
    store.saveLead(phone, { paisDicho: 'MX', intl: true, pais: 'MX' });
    await conversationFlow.enviarLinkGuiaIntl(phone);
    res.json({ ok: true, enMxn: intl.enMxn(g, phone), conCuenta: !!intl.cuentaMx() });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// 31-dic: a mano, las cuentas de siempre a un cliente de guías de afuera (Perú, México…), con sus propios links. ?medio=yape|plin|cuenta|efectivo|oxxo|spei · ?descuento=1 usa el precio del último seguimiento
app.post('/api/chats/:id/datos-pago', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, ''), intl = require('./internacional');
  const lead = store.getLead(phone), medio = String(req.query.medio || '');
  if (!lead || !intl.esInternacional(phone, 'guias', lead) || !intl.guiaDe(phone, lead)) return res.status(400).json({ ok: false, error: 'No es un cliente de guías de otro país' });
  if (req.query.descuento === '1') store.saveLead(phone, { intlDescuento: true }); // precio del último seguimiento
  if (medio === 'qr') { // Perú: le pide los datos para sacarle el QR
    const g = intl.guiaDe(phone, lead), qr = require('./qrPeru');
    if (!qr.activo() || !intl.enPen(g, phone)) return res.status(400).json({ ok: false, error: 'El QR es solo para clientes de Perú' });
    try { await qr.pedir(phone, conversationFlow, { guia: g.slug, pen: intl.precioGuia(g, store.getLead(phone), phone) }); return res.json({ ok: true }); }
    catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
  }
  try { await conversationFlow.enviarLinkGuiaIntl(phone, ['yape', 'plin', 'cuenta', 'efectivo', 'oxxo', 'spei'].includes(medio) ? medio : null); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// 22-dic: rescate a mano: manda la muestra del kit con el nombre del negocio que el bot no reconoció
app.post('/api/chats/:id/muestra', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  const lead = store.getLead(phone);
  const nombre = String(req.query.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const kits = require('./kits');
  // 28-dic: también las guías (sin nombre): sale el PDF de muestra
  if (lead && lead.producto === 'guias' && lead.guia) {
    try { await conversationFlow.enviarMuestraGuia(phone); return res.json({ ok: true }); } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
  }
  if (!lead || !nombre || !kits.esKit(lead.producto) || !kits.info(lead.producto, lead).soloNombre) return res.status(400).json({ ok: false, error: 'Falta el nombre o el chat no es de Sanidad ni Bomberos' });
  try { await conversationFlow.enviarMuestraChat(phone, lead.producto, { nombre, nit: '__________' }); res.json({ ok: true }); } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// Pausar o reanudar el bot para un chat
app.post('/api/chats/:id/pausar', authPanel, (req, res) => {
  const phone = req.params.id;
  const pausar = req.body?.pausar === '1';
  store.setPaused(phone, pausar);
  res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}`);
});

// Desbloquear el acceso completo a un cliente desde su chat.
// Si hay un pedido pendiente y se marca «registrar venta», se aprueba y se entrega como una venta normal.
app.post('/api/chats/:id/dar-acceso', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  const lead = store.getLead(phone) || {};
  const producto = req.body?.producto || lead.producto || 'helados';
  const volver = (msg) => res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=${encodeURIComponent(msg)}`);
  try {
    const montoManual = Number(req.body?.amount) || 0;
    const planManual = req.body?.plan ? String(req.body.plan).trim() : null;
    store.saveLead(phone, { producto, productoFijado: true, ...(planManual ? { plan: planManual } : {}) });
    const pend = store.pedidosDeTelefono(phone).filter((p) => p.status === 'PENDIENTE').pop();
    if (req.body?.venta === '1') {
      const amount = montoManual || require('./ventas').precioDe({ ...lead, producto, ...(planManual ? { plan: planManual } : {}) });
      const ped = pend || store.crearPedido(phone, { producto, amount, ...(planManual ? { plan: planManual } : {}), notas: 'Venta registrada a mano desde el chat' });
      store.actualizarPedido(ped.id, { producto, ...(montoManual ? { amount: montoManual } : {}), ...(planManual ? { plan: planManual } : {}) });
      store.aprobarPedido(ped.id, { aprobadoPor: 'operador' });
      await conversationFlow.enviarEntregaProducto(phone, store.getSettings(), { pedidoId: ped.id, producto, ...(planManual ? { plan: planManual } : {}) });
      return volver('✅ Venta registrada y acceso completo enviado por WhatsApp');
    }
    const a = accesos.crear(phone, producto, 'completo', { manual: true, ...(planManual ? { plan: planManual } : {}) });
    store.saveLead(phone, { status: 'PAGADO', accesoToken: a.token });
    const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
    const txt = `¡Listo! 🔓 Te desbloqueamos el acceso completo. Este es tu enlace personal de descarga (guárdalo, es solo tuyo y no vence):\n\n${host}/acceso/${a.token}`;
    await waService.sendTextMessage(phone, txt);
    store.agregarMensaje(phone, { from: 'operador', text: txt, type: 'text' });
    volver('🔓 Acceso completo desbloqueado y enviado por WhatsApp');
  } catch (e) {
    volver('Error: ' + e.message);
  }
});

// Extender o reabrir la prueba HONESTIDAD de un cliente
app.post('/api/chats/:id/extender-prueba', authPanel, async (req, res) => {
  const phone = String(req.params.id).replace(/\D/g, '');
  const lead = store.getLead(phone) || {};
  const producto = req.body?.producto || lead.producto || 'helados';
  const minutos = Math.max(10, Math.min(24 * 60, Number(req.body?.minutos) || accesos.MINUTOS_PRUEBA));
  try {
    const a = accesos.extenderPrueba(phone, producto, minutos);
    store.saveLead(phone, { prueba: { token: a.token, inicio: Date.now(), vence: a.expiresAt, pasos: 0 } });
    const host = process.env.RENDER_EXTERNAL_URL || 'https://emprende-dulce-bot.onrender.com';
    const txt = `Te reabrí el acceso de prueba por ${minutos >= 60 ? (minutos / 60) + (minutos === 60 ? ' hora' : ' horas') : minutos + ' minutos'} 🙌\n\n${host}/prueba/${a.token}`;
    await waService.sendTextMessage(phone, txt);
    store.agregarMensaje(phone, { from: 'operador', text: txt, type: 'text' });
    res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=${encodeURIComponent('⏱ Prueba reabierta y enviada')}`);
  } catch (e) {
    res.redirect(`/panel/chat?id=${phone}&token=${PANEL_TOKEN}&aviso=${encodeURIComponent('Error: ' + e.message)}`);
  }
});

// Actualizar configuración
app.post('/api/settings', authPanel, (req, res) => {
  const { nequiNumero, nequiTitular, daviplataNumero, llaveNumero, precioOferta, precioDescuento, productoPorDefecto, driveLink, driveLinkMoldes, driveLinkMoldesMaster, driveLinkMuebles, botWhatsApp, modoAutoEntregaLeona, clabeMx, clabeTurno, clabeTitularMx, paypalComercio, oxxoCorreo, oxxoDireccion, peNombre, peTipoDoc, peDocumento, peCorreo, yapeNequiNombre, yapeNequiDepto } = req.body;
  const txt = (v) => (v === undefined ? undefined : String(v).trim());
  const ppId = paypalComercio === undefined ? undefined : String(paypalComercio).trim().toUpperCase();
  const ppMalo = !!ppId && !require('./paypal').comercioValido(ppId);
  // Cuenta de México (SPEI): vacía = apagada; una CLABE con un dígito mal no se guarda (la plata se iría a otra cuenta)
  const clabe = clabeMx === undefined ? undefined : require('./comprobanteMx').sacarClabe(clabeMx);
  const clabeMala = !!clabe && !require('./comprobanteMx').clabeValida(clabe);
  const otras = {}; let otraMala = false; // CLABE 2 a 4
  const porque = (v) => { const d = String(v).replace(/\D/g, '').length; return d === 18 ? 'algún número está cambiado' : `tiene ${d} números y son 18`; };
  let clabeAviso = clabeMala ? `La CLABE 1 no se guardó: ${porque(clabe)}.` : '';
  for (const k of ['clabeMx2', 'clabeMx3', 'clabeMx4']) {
    if (req.body[k] === undefined) continue;
    const v = require('./comprobanteMx').sacarClabe(req.body[k]);
    if (v && !require('./comprobanteMx').clabeValida(v)) { otraMala = true; clabeAviso += ` La CLABE ${k.slice(-1)} no se guardó: ${porque(v)}.`; } else otras[k] = v;
  }
  if ('clabeMx3' in (req.body || {})) console.log('[CUENTAS MX] Configuración:', ['clabeMx', 'clabeMx2', 'clabeMx3', 'clabeMx4'].map((k) => String(req.body[k] || '').replace(/\D/g, '').length).join('/'), 'números', clabeAviso);
  store.updateSettings({
    nequiNumero: nequiNumero || undefined,
    nequiTitular: nequiTitular || undefined,
    daviplataNumero: daviplataNumero || undefined,
    llaveNumero: llaveNumero || undefined,
    precioOferta: precioOferta ? Number(precioOferta) : undefined,
    precioDescuento: precioDescuento ? Number(precioDescuento) : undefined,
    productoPorDefecto: productCatalog.PRODUCTOS[productoPorDefecto] ? productoPorDefecto : undefined,
    driveLink: driveLink || undefined,
    driveLinkMoldes: driveLinkMoldes || undefined,
    driveLinkMoldesMaster: driveLinkMoldesMaster || undefined,
    driveLinkMuebles: driveLinkMuebles || undefined,
    botWhatsApp: botWhatsApp || undefined,
    clabeMx: clabeMala ? undefined : clabe,
    ...otras,
    clabeAviso: clabeMx === undefined && !('clabeMx2' in req.body) && !('clabeMx3' in req.body) ? undefined : clabeAviso.trim(), // se ve en la configuración hasta que se guarde bien
    clabeTitularMx3: txt(req.body.clabeTitularMx3), clabeTitularMx4: txt(req.body.clabeTitularMx4), // vacío = el titular de siempre
    clabeTurno: ['1', '2', '3', '4', 'sin1', 'turnar'].includes(clabeTurno) ? clabeTurno : undefined, // cuál CLABE reciben los clientes
    clabeTitularMx: clabeTitularMx || undefined,
    paypalComercio: ppMalo ? undefined : ppId,
    oxxoCorreo: oxxoCorreo === undefined || (oxxoCorreo.trim() && !require('./oxxoPagina').correoValido(oxxoCorreo)) ? undefined : oxxoCorreo.trim(),
    oxxoDireccion: oxxoDireccion === undefined ? undefined : String(oxxoDireccion).trim(),
    peNombre: txt(peNombre), peTipoDoc: ['PASS', 'DNI', 'CE', 'RUC'].includes(peTipoDoc) ? peTipoDoc : undefined, peDocumento: txt(peDocumento), peCorreo: txt(peCorreo), // titular de los QR de Perú (dlocal.js)
    yapeNequiNombre: txt(yapeNequiNombre), yapeNequiDepto: txt(yapeNequiDepto), // Yape → Nequi (yapeNequi.js); sin departamento queda apagado
    modoAutoEntregaLeona: modoAutoEntregaLeona === '1' || modoAutoEntregaLeona === 'true' || modoAutoEntregaLeona === true || modoAutoEntregaLeona === 'on'
  });
  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=${encodeURIComponent(ppMalo ? '⚠️ El ID de comercio de PayPal NO quedó guardado: son 13 letras y números. Lo demás sí se guardó.' : clabeMala || otraMala ? `⚠️ ${clabeAviso.trim()} Lo demás sí se guardó.` : 'Configuración guardada con éxito')}#config`);
});

// Toggle rápido de Auto-Entrega Leona (Modelo A)
app.post('/api/settings/toggle-leona', authPanel, (req, res) => {
  const current = store.getSettings().modoAutoEntregaLeona !== false;
  const nuevo = !current;
  store.updateSettings({ modoAutoEntregaLeona: nuevo });
  const estadoStr = nuevo ? 'ACTIVADA+🟢+(Entrega+inmediata+por+IA)' : 'DESACTIVADA+🔴+(Solo+Banco+o+Aprobación+Manual)';
  res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Auto-Entrega+Leona+${estadoStr}#config`);
});

// Exportar CSV de pedidos confirmados
app.get('/api/pedidos/csv', authPanel, (req, res) => {
  const confirmados = [...store.pedidosVerificados(), ...require('./oxxo').lista()];
  let csv = 'ID,Fecha,Telefono,ProductoId,Producto,Origen,DetalleOrigen,Monto,Referencia,AprobadoPor,Estado\n';
  const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  for (const p of confirmados) {
    const f = new Date(p.verifiedAt || p.pagadoAt || p.createdAt).toISOString();
    const o = p.origen || store.origenDeLead(store.getLead(p.phone));
    csv += [p.id, f, `+${p.phone}`, p.producto || 'helados', p.product, o.canal, o.detalle, p.amount, p.reference || p.ticket, p.aprobadoPor || (p.status === 'POR_ACREDITAR' ? 'oxxo_por_acreditar' : ''), p.status === 'POR_ACREDITAR' ? 'Pendiente de acreditación' : 'Acreditado'].map(q).join(',') + '\n';
  }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="ventas_emprende_dulce.csv"');
  res.send(csv);
});

// Chats por anuncio en texto (teléfonos y enlaces de acceso ocultos) para analizar el embudo
// 18-dic: últimos errores al atender mensajes o al enviar a WhatsApp (en memoria, se borran al reiniciar)
app.get('/api/diagnostico-errores', authPanel, (req, res) => {
  res.json({ errores: require('./whatsappService').errores });
});

// 27-dic: topes de gasto de las guías en prueba (src/topes.js). Pausa por tope y mete el relevo de la fila
app.get('/api/topes', authPanel, async (req, res) => {
  const topes = require('./topes');
  try {
    if (String(req.query.ahora || '') === '1') await topes.vuelta();
    res.set('Cache-Control', 'no-store').json(topes.resumen());
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/relevos', authPanel, (req, res) => {
  try { res.json({ ok: true, ...require('./topes').ponerFila(req.body || {}) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/topes', authPanel, (req, res) => {
  const topes = require('./topes');
  const q = { ...req.query, ...(req.body || {}) };
  try {
    if (String(q.quitar || '') === '1') return res.json({ ok: true, quitadas: topes.quitar(q.campana) });
    res.json({ ok: true, regla: topes.poner(q) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// 20-dic: lo que encontró el vigilante (?ahora=1 corre una vuelta; ?desde=ms trae solo lo nuevo)
app.get('/api/vigilante', authPanel, async (req, res) => {
  const vigilante = require('./vigilante');
  try {
    const vuelta = String(req.query.ahora || '') === '1' ? await vigilante.vuelta() : null;
    res.set('Cache-Control', 'no-store').json({ ...(vuelta ? { vuelta } : {}), ...vigilante.resumen(Number(req.query.desde) || 0) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/chats/exportar', authPanel, async (req, res) => {
  const anuncio = exportarChats.anuncioValido(req.query.anuncio);
  if (!anuncio) return res.status(400).send('Anuncio no válido');
  const soloCompradores = req.query.solo === 'compradores';
  const dias = Math.min(Math.max(Number(req.query.dias) || 0, 0), 400);
  let txt;
  try { txt = await exportarChats.exportarTexto({ anuncio, soloCompradores, dias }); } catch (e) { return res.status(500).send(`No se pudo exportar: ${e.message}`); }
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  res.set('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="chats_${anuncio}${soloCompradores ? '_compradores' : ''}_${hoy}.txt"`);
  res.send(txt);
});

// Diagnóstico de entrega de WhatsApp (protegido por el token del panel)
app.get('/api/delivery-status', authPanel, (req, res) => {
  res.json({ statuses: store.estadosEntrega() });
});

// Diagnóstico de atribución (14-dic): ¿los leads de anuncios traen el código de clic (ctwa_clid)?
// Solo cuenta y lista los nombres de los campos del referral; nunca teléfonos ni valores.
// 16-dic: reenvío de compras pasadas al dataset de chats de Meta (?desde=ms&hasta=ms&seco=1)
app.post('/api/capi/reenviar-compras', authPanel, async (req, res) => {
  const desde = Number(req.query.desde || req.body.desde) || 0;
  const hasta = Number(req.query.hasta || req.body.hasta) || Date.now();
  const seco = String(req.query.seco || req.body.seco || '') === '1';
  res.json(await require('./metaCapi').reenviarComprasChats({ store, desde, hasta, seco }));
});

// 18-dic: chats que llegan por los reels orgánicos de la página ("escríbenos WOK"). Solo conteos, nunca teléfonos.
// organico = primer mensaje sin anuncio que nombró una guía; sinAnuncio = todos los chats nuevos sin referral (incluye los anteriores).
app.get('/api/diagnostico-organico', authPanel, (req, res) => {
  const desde = Number(req.query.desde) || Date.now() - 14 * 864e5;
  const leads = store.getAllLeads().filter((l) => (l.createdAt || 0) >= desde);
  const sinRef = leads.filter((l) => !(l.referral && (l.referral.source_id || l.referral.headline)) && !l.adId);
  const org = leads.filter((l) => l.organico);
  const compro = (l) => l.status === 'PAGADO';
  const porGuia = {};
  for (const l of org) {
    const k = l.organicoGuia || 'otro';
    porGuia[k] = porGuia[k] || { chats: 0, compras: 0 };
    porGuia[k].chats++; if (compro(l)) porGuia[k].compras++;
  }
  const porDia = {};
  for (const l of org) { const d = new Date(l.organicoAt || l.createdAt).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); porDia[d] = (porDia[d] || 0) + 1; }
  const metodos = {};
  for (const l of sinRef) metodos[l.metodoDeteccion || 'sin'] = (metodos[l.metodoDeteccion || 'sin'] || 0) + 1;
  res.json({ desde: new Date(desde).toISOString(), chatsNuevos: leads.length, sinAnuncio: sinRef.length, sinAnuncioMetodos: metodos,
    organico: { chats: org.length, compras: org.filter(compro).length, porGuia, porDia } });
});

app.get('/api/diagnostico-ctwa', authPanel, (req, res) => {
  const desde = Number(req.query.desde) || 0;
  const leads = store.getAllLeads().filter((l) => (l.createdAt || l.updatedAt || 0) >= desde);
  const conRef = leads.filter((l) => l.referral && (l.referral.source_id || l.referral.source_url || l.referral.headline));
  const conClid = conRef.filter((l) => l.ctwaClid || (l.referral && l.referral.ctwa_clid));
  const campos = {};
  for (const l of conRef) for (const k of Object.keys(l.referral)) campos[k] = (campos[k] || 0) + 1;
  const tipos = {};
  for (const l of conRef) { const t = l.referral.source_type || '—'; tipos[t] = (tipos[t] || 0) + 1; }
  res.json({ leads: leads.length, conReferral: conRef.length, conCtwaClid: conClid.length, camposDelReferral: campos, sourceType: tipos, ultimos: ultimosReferral, capi: { datasetChats: require('./metaCapi').DATASET_CHATS, ultimosEnvios: require('./metaCapi').ultimosEnvios } });
});

// ----------------------------------------------------------------------------
// 8. Ingesta de Notificaciones Bancarias (Nequi, Daviplata, Bre-B, Gmail)
// ----------------------------------------------------------------------------
app.post('/api/payment-notification', (req, res) => {
  const secret = req.headers['x-api-key'] || req.query.token || req.body?.token;
  const expectedKey = paymentVerifier.getWebhookKey();

  if (secret !== expectedKey && secret !== PANEL_TOKEN) {
    return res.status(403).json({ error: 'Token de webhook bancario inválido' });
  }

  try {
    const result = paymentVerifier.ingestNotification(req.body);
    console.log('[API WEBHOOK PAGO]', result);
    return res.status(200).json(result);
  } catch (err) {
    console.error('[API WEBHOOK ERROR]:', err);
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint para simular alerta de Nequi desde el panel o tests
app.post('/api/payment-ledger/simulate', authPanel, (req, res) => {
  const { amount = 10000, reference = `M${Math.floor(1000000 + Math.random() * 9000000)}`, bank = 'NEQUI', sender = 'Cliente Simulado' } = req.body;
  paymentVerifier.ingestNotification({
    bank,
    amount: Number(amount),
    reference,
    sender
  });
  return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Pago+simulado+registrado+con+Ref+${reference}#ledger`);
});

// Registrar pago manual en libro mayor
app.post('/api/payment-ledger/manual-add', authPanel, (req, res) => {
  const { amount, reference, bank, sender } = req.body;
  if (!amount || !reference) {
    return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Error:+Monto+y+Referencia+son+obligatorios#ledger`);
  }
  paymentVerifier.ingestNotification({
    bank: bank || 'NEQUI',
    amount: Number(amount),
    reference: String(reference).trim(),
    sender: sender || 'Registro Manual'
  });
  return res.redirect(`/panel?token=${PANEL_TOKEN}&aviso=Transacción+registrada+en+Libro+Mayor#ledger`);
});

// Consultar libro mayor en JSON
app.get('/api/payment-ledger', authPanel, (req, res) => {
  res.json(paymentVerifier.getAllTransactions());
});

// ----------------------------------------------------------------------------
// 7. Arranque del Servidor y del Motor de Seguimiento
// ----------------------------------------------------------------------------
const servidor = app.listen(PORT, () => {
  console.log(`==================================================================`);
  console.log(`🚀 Emprende Dulce WhatsApp Bot iniciado en puerto ${PORT}`);
  console.log(`🔗 Webhook Meta:    http://localhost:${PORT}/webhook`);
  console.log(`💻 Panel de Control: http://localhost:${PORT}/panel?token=${PANEL_TOKEN}`);
  console.log(`💾 Directorio Datos: ${store.getDir()} (Persistente: ${store.esDiscoPersistente()})`);
  console.log(`==================================================================`);

  // Iniciar motor de remarketing / seguimiento automático cada 5 minutos
  seguimiento.iniciarScheduler();
  require('./vigilante').iniciar();
  require('./topes').iniciar();
  try { accesos.migrarVentas(); } catch (e) { console.error('[ACCESOS] Migración:', e.message); }
  // 27-dic: contesta lo que quedó a medias en el reinicio (src/entrantes.js)
  setTimeout(() => entrantes.recuperar(conversationFlow).catch((e) => console.error('[ENTRANTES]', e.message)), 3000);
});
process.on('SIGTERM', entrantes.alCerrar(servidor));

module.exports = app;
