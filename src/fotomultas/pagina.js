// Páginas web del Kit de Fotomultas y Prescripción de Comparendos: vista previa gratis y portal de descarga
const D = require('./documentos');
const { TIPOS_CASO, VEHICULOS, MAX_EDICIONES, hoyColombia } = require('./datos');
const PLANES = require('./planes');

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cop = (n) => '$' + Number(n || 0).toLocaleString('es-CO');

const CSS = `
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.5}
  .wrap{max-width:780px;margin:0 auto;padding:20px 16px 60px}
  .hero{background:linear-gradient(135deg,#0b1f3a,#1e3a5f);color:#fff;border-radius:16px;padding:24px 22px;margin-bottom:20px}
  .hero h1{margin:0 0 6px;font-size:23px;line-height:1.25}
  .hero p{margin:0;opacity:.92;font-size:14.5px}
  .pill{display:inline-block;background:rgba(255,255,255,.18);padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;margin-bottom:10px}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;margin-bottom:16px}
  .card h2{margin:0 0 12px;font-size:18px;color:#0b1f3a}
  label{display:block;font-weight:600;font-size:13.5px;margin:12px 0 4px}
  input,select{width:100%;padding:11px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:15px;font-family:inherit;background:#fff}
  input:focus,select:focus{outline:none;border-color:#0b1f3a;box-shadow:0 0 0 3px rgba(11,31,58,.12)}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  @media(max-width:580px){.row{grid-template-columns:1fr}}
  .err{color:#b91c1c;font-size:12.5px;margin-top:3px}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 18px;border-radius:11px;font-weight:700;font-size:15px;text-decoration:none;border:0;cursor:pointer}
  .btn-primary{background:#0b1f3a;color:#fff;width:100%}
  .btn-wa{background:#16a34a;color:#fff}
  .btn-sec{background:#e2e8f0;color:#0f172a;font-size:13.5px;padding:8px 13px}
  .doc{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #f1f5f9}
  .doc:last-child{border-bottom:0}
  .doc-t{font-weight:700;font-size:14.5px}
  .doc-s{font-size:12.5px;color:#475569}
  .acts{display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0}
  .ok{background:#dcfce7;border:1px solid #86efac;color:#14532d;padding:12px 14px;border-radius:11px;margin-bottom:16px;font-weight:600;font-size:14px}
  .lock{opacity:.55}
  .cta-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
  @media(max-width:580px){.cta-grid{grid-template-columns:1fr}}
  .plan-box{border:2px solid #e2e8f0;border-radius:13px;padding:15px}
  .plan-box.dest{border-color:#0b1f3a;background:#f0f9ff}
`;

function layout(titulo, body) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>${CSS}</style></head><body><div class="wrap">${body}</div></body></html>`;
}

function paginaVistaPrevia() {
  const wa = process.env.BOT_WHATSAPP_NUMERO || '573107229591';
  const p1 = PLANES.PLANES.personalizado, p2 = PLANES.PLANES.llave;
  const wa1 = `https://wa.me/${wa}?text=${encodeURIComponent('Ya probé mi diagnóstico gratis de fotomultas y quiero el Plan Personalizado ($39.900)')}`;
  const wa2 = `https://wa.me/${wa}?text=${encodeURIComponent('Ya probé mi diagnóstico gratis de fotomultas y quiero el Plan Blindaje Total ($59.900)')}`;
  return layout('Diagnóstico Gratis · Kit Fotomultas y Comparendos Colombia', `
    <div class="hero">
      <span class="pill">🚗 PRUEBA GRATIS · LEY 769/2002 Y SENTENCIA C-038/2020</span>
      <h1>Genera gratis tu Diagnóstico de Fotomulta y Carátula de Petición</h1>
      <p>Ingresa tu placa y fecha del comparendo para descargar gratis tu diagnóstico en PDF y ver qué ruta jurídica aplica a tu caso.</p>
    </div>
    <div class="card">
      <h2>1. Genera tu muestra gratis en 30 segundos</h2>
      <form method="post" action="/prueba-fotomultas/diagnostico.pdf" target="_blank">
        <div class="row">
          <div><label>Tu nombre completo</label><input name="nombre" required placeholder="Ej. Carlos Andrés Pérez"></div>
          <div><label>Tu cédula</label><input name="cedula" required placeholder="Ej. 1020304050"></div>
        </div>
        <div class="row">
          <div><label>Placa del vehículo</label><input name="placa" required placeholder="Ej. ABC12D"></div>
          <div><label>Número de comparendo (SIMIT)</label><input name="comparendo" required placeholder="Ej. 11001000000034567890"></div>
        </div>
        <div class="row">
          <div><label>Fecha aproximada del comparendo</label><input type="date" name="fechaComparendo" value="2022-06-15" required></div>
          <div><label>Secretaría de Movilidad / Tránsito</label><input name="secretaria" placeholder="Ej. Secretaría Distrital de Movilidad de Bogotá"></div>
        </div>
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">📥 Descargar mi Diagnóstico Gratis (PDF)</button></div>
      </form>
    </div>
    <div class="card">
      <h2>2. ¿Qué incluye el Kit Completo personalizado con tus datos?</h2>
      ${D.CATALOGO.map((dc) => `<div class="doc"><div><div class="doc-t">${dc.plan === 'llave' ? '🔑 ' : '✅ '}${esc(dc.titulo)}</div><div class="doc-s">${esc(dc.sub)} · (${dc.formatos.join(' + ').toUpperCase()})</div></div></div>`).join('')}
      <div class="cta-grid">
        <div class="plan-box">
          <strong>${p1.emoji} ${esc(p1.nombre)} · ${cop(p1.precio)}</strong>
          <p class="doc-s">Derecho de Petición de Prescripción + Revocatoria Sentencia C-038 (PDF y Word editable) + Guía de radicación PQRSD.</p>
          <a class="btn btn-wa" style="width:100%" href="${wa1}">Quiero el Personalizado (${cop(p1.precio)})</a>
        </div>
        <div class="plan-box dest">
          <strong>${p2.emoji} ${esc(p2.nombre)} · ${cop(p2.precio)}</strong>
          <p class="doc-s">Todo lo anterior + Acción de Tutela por silencio administrativo + Recurso de Reposición/Impugnación (PDF y Word).</p>
          <a class="btn btn-wa" style="width:100%" href="${wa2}">Quiero el Blindaje Total (${cop(p2.precio)})</a>
        </div>
      </div>
    </div>
  `);
}

function paginaCompleta(acceso, opts = {}) {
  const plan = acceso.plan || 'personalizado';
  const pl = PLANES.info(plan);
  const d = opts.entrada || acceso.negocio || {};
  const err = opts.errores || {};
  const ediciones = acceso.ediciones || 0;
  const puedeEditar = !acceso.negocio || ediciones < MAX_EDICIONES;

  const formHtml = `
    <div class="card">
      <h2>${acceso.negocio ? `Actualizar datos (ediciones usadas: ${ediciones}/${MAX_EDICIONES})` : '1. Ingresa tus datos para generar todos tus documentos'}</h2>
      <form method="post" action="/acceso/${esc(acceso.token)}/datos-fm">
        <div class="row">
          <div><label>Nombre completo *</label><input name="nombre" value="${esc(d.nombre)}" required>${err.nombre ? `<div class="err">${esc(err.nombre)}</div>` : ''}</div>
          <div><label>Cédula de ciudadanía *</label><input name="cedula" value="${esc(d.cedula || d.nit)}" required>${err.cedula ? `<div class="err">${esc(err.cedula)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Placa del vehículo *</label><input name="placa" value="${esc(d.placa)}" required placeholder="Ej. ABC12D">${err.placa ? `<div class="err">${esc(err.placa)}</div>` : ''}</div>
          <div><label>Número de comparendo (SIMIT) *</label><input name="comparendo" value="${esc(d.comparendo)}" required>${err.comparendo ? `<div class="err">${esc(err.comparendo)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Fecha del comparendo *</label><input type="date" name="fechaComparendo" value="${esc(d.fechaComparendo || hoyColombia())}" required></div>
          <div><label>Valor aproximado en SIMIT</label><input name="valorMulta" value="${esc(d.valorMulta || '$650.000 COP')}"></div>
        </div>
        <div class="row">
          <div><label>Secretaría de Movilidad / Tránsito *</label><input name="secretaria" value="${esc(d.secretaria || 'Secretaría de Movilidad')}" required></div>
          <div><label>Ciudad *</label><input name="ciudad" value="${esc(d.ciudad)}" required>${err.ciudad ? `<div class="err">${esc(err.ciudad)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Dirección de notificación *</label><input name="direccion" value="${esc(d.direccion)}" required>${err.direccion ? `<div class="err">${esc(err.direccion)}</div>` : ''}</div>
          <div><label>Teléfono / WhatsApp *</label><input name="telefono" value="${esc(d.telefono)}" required>${err.telefono ? `<div class="err">${esc(err.telefono)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Correo electrónico (para respuesta PQRSD)</label><input type="email" name="correo" value="${esc(d.correo)}">${err.correo ? `<div class="err">${esc(err.correo)}</div>` : ''}</div>
          <div><label>Tipo de vehículo</label><select name="vehiculo">${Object.entries(VEHICULOS).map(([k, v]) => `<option value="${k}"${d.vehiculo === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        </div>
        <label>Tipo de caso principal</label>
        <select name="tipo">${Object.entries(TIPOS_CASO).map(([k, v]) => `<option value="${k}"${d.tipo === k ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select>
        ${!acceso.negocio ? `<label style="font-weight:500;margin-top:14px"><input type="checkbox" name="autoriza" value="1" required style="width:auto;margin-right:8px">Autorizo usar estos datos únicamente para generar mis documentos personalizados.</label>${err.autoriza ? `<div class="err">${esc(err.autoriza)}</div>` : ''}` : ''}
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">${acceso.negocio ? 'Guardar cambios y regenerar documentos' : '✨ Generar todos mis documentos ahora'}</button></div>
      </form>
    </div>`;

  let docsHtml = '';
  if (acceso.negocio) {
    const grupos = Object.entries(D.GRUPOS).map(([gk, gt]) => {
      const items = D.CATALOGO.filter((x) => x.grupo === gk);
      return `<div class="card"><h2>${esc(gt)}</h2>${items.map((dc) => {
        const ok = D.permitido(dc, plan);
        return `<div class="doc ${ok ? '' : 'lock'}"><div><div class="doc-t">${esc(dc.titulo)}</div><div class="doc-s">${esc(dc.sub)}</div></div><div class="acts">${
          ok ? dc.formatos.map((f) => `<a class="btn btn-sec" href="/fm/${esc(acceso.token)}/${dc.id}.${f}" target="_blank">${f === 'docx' ? '📝 Word' : '📄 PDF'}</a>`).join('') : '<span class="doc-s">🔒 Plan Blindaje Total</span>'
        }</div></div>`;
      }).join('')}</div>`;
    }).join('');
    docsHtml = `<div id="documentos" class="ok">✅ Documentos listos para <strong>${esc(acceso.negocio.nombre)}</strong> · Placa <strong>${esc(acceso.negocio.placa)}</strong> (${esc(pl.nombre)}).</div>
      <div style="margin-bottom:16px"><a class="btn btn-wa" style="width:100%" href="/fm/${esc(acceso.token)}/todo.zip">📦 Descargar todo junto en ZIP</a></div>${grupos}`;
  }

  return layout(`Tu Kit Fotomultas · ${pl.nombre}`, `
    <div class="hero">
      <span class="pill">${pl.emoji} ${esc(pl.nombre.toUpperCase())} · ACCESO PERSONAL</span>
      <h1>Kit de Derechos de Petición · Fotomultas y Comparendos</h1>
      <p>Descarga tus documentos personalizados en PDF y Word editable cuantas veces necesites.</p>
    </div>
    ${docsHtml}
    ${puedeEditar ? formHtml : ''}
  `);
}

module.exports = { paginaVistaPrevia, paginaCompleta };
