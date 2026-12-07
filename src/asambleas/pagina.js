// Páginas web del Kit Asamblea de Propiedad Horizontal (Ley 675 de 2001)
const D = require('./documentos');
const { TIPOS, MODALIDADES, MAX_EDICIONES, fechaPorDefecto } = require('./datos');
const PLANES = require('./planes');

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cop = (n) => '$' + Number(n || 0).toLocaleString('es-CO');

const CSS = `
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.5}
  .wrap{max-width:780px;margin:0 auto;padding:20px 16px 60px}
  .hero{background:linear-gradient(135deg,#0a2529,#115e59);color:#fff;border-radius:16px;padding:24px 22px;margin-bottom:20px}
  .hero h1{margin:0 0 6px;font-size:23px;line-height:1.25}
  .hero p{margin:0;opacity:.92;font-size:14.5px}
  .pill{display:inline-block;background:rgba(255,255,255,.18);padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;margin-bottom:10px}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;margin-bottom:16px}
  .card h2{margin:0 0 12px;font-size:18px;color:#0a2529}
  label{display:block;font-weight:600;font-size:13.5px;margin:12px 0 4px}
  input,select{width:100%;padding:11px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:15px;font-family:inherit;background:#fff}
  input:focus,select:focus{outline:none;border-color:#0f766e;box-shadow:0 0 0 3px rgba(15,118,110,.12)}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  @media(max-width:580px){.row{grid-template-columns:1fr}}
  .err{color:#b91c1c;font-size:12.5px;margin-top:3px}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 18px;border-radius:11px;font-weight:700;font-size:15px;text-decoration:none;border:0;cursor:pointer}
  .btn-primary{background:#0f766e;color:#fff;width:100%}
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
  .plan-box.dest{border-color:#0f766e;background:#f0fdfa}
`;

function layout(titulo, body) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>${CSS}</style></head><body><div class="wrap">${body}</div></body></html>`;
}

function opciones(obj, sel) {
  return Object.entries(obj).map(([k, v]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(v)}</option>`).join('');
}

function paginaVistaPrevia() {
  const wa = process.env.BOT_WHATSAPP_NUMERO || '573107229591';
  const p1 = PLANES.PLANES.personalizado, p2 = PLANES.PLANES.llave;
  const wa1 = `https://wa.me/${wa}?text=${encodeURIComponent(`Ya probé la convocatoria gratis y quiero el ${p1.nombre} (${cop(p1.precio)})`)}`;
  const wa2 = `https://wa.me/${wa}?text=${encodeURIComponent(`Ya probé la convocatoria gratis y quiero el ${p2.nombre} (${cop(p2.precio)})`)}`;
  return layout('Muestra Gratis · Kit Asamblea Propiedad Horizontal', `
    <div class="hero">
      <span class="pill">🏢 PRUEBA GRATIS · LEY 675 DE 2001</span>
      <h1>Genera gratis la convocatoria a la asamblea de tu conjunto</h1>
      <p>Escribe el nombre y el NIT de la copropiedad y descarga la Convocatoria a Asamblea Ordinaria en PDF, con el orden del día y los plazos de la Ley 675.</p>
    </div>
    <div class="card">
      <h2>1. Genera tu muestra gratis en 30 segundos</h2>
      <form method="post" action="/prueba-asambleas/convocatoria.pdf" target="_blank">
        <div class="row">
          <div><label>Nombre del conjunto o edificio</label><input name="nombre" required placeholder="Ej. Conjunto Residencial Los Pinos"></div>
          <div><label>NIT de la copropiedad</label><input name="nit" required placeholder="Ej. 900123456-1"></div>
        </div>
        <div class="row">
          <div><label>Dirección</label><input name="direccion" placeholder="Ej. Calle 10 # 20-30"></div>
          <div><label>Ciudad</label><input name="ciudad" placeholder="Ej. Bogotá / Medellín / Cali"></div>
        </div>
        <label>Nombre del administrador (opcional)</label><input name="administrador" placeholder="Ej. Carolina Gómez">
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">📥 Descargar mi convocatoria gratis (PDF)</button></div>
      </form>
    </div>
    <div class="card">
      <h2>2. ¿Qué incluye el kit?</h2>
      ${D.CATALOGO.map((dc) => `<div class="doc"><div><div class="doc-t">${dc.plan === 'llave' ? '🔑 ' : '✅ '}${esc(dc.titulo)}</div><div class="doc-s">${esc(dc.sub)} · (${dc.formatos.join(' + ').toUpperCase()})</div></div></div>`).join('')}
      <div class="cta-grid">
        <div class="plan-box">
          <strong>${p1.emoji} ${esc(p1.nombre)} · ${cop(p1.precio)}</strong>
          <p class="doc-s">Convocatoria, orden del día, poderes, planilla de quórum, modelo de acta y guía de la Ley 675 (PDF y Word).</p>
          <a class="btn btn-wa" style="width:100%" href="${wa1}">Quiero el ${esc(p1.nombre)} (${cop(p1.precio)})</a>
        </div>
        <div class="plan-box dest">
          <strong>${p2.emoji} ${esc(p2.nombre)} · ${cop(p2.precio)}</strong>
          <p class="doc-s">Todo lo anterior + extraordinaria y segunda convocatoria, presupuesto y cuotas, cartas de cobro y certificado de deuda, paz y salvo, informe de gestión y formatos de convivencia.</p>
          <a class="btn btn-wa" style="width:100%" href="${wa2}">Quiero ${esc(p2.nombre)} (${cop(p2.precio)})</a>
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
  const campo = (k, etiqueta, extra = '') => `<div><label>${etiqueta}</label><input name="${k}" value="${esc(d[k])}" ${extra}>${err[k] ? `<div class="err">${esc(err[k])}</div>` : ''}</div>`;

  const formHtml = `
    <div class="card">
      <h2>${acceso.negocio ? `Actualizar datos (ediciones usadas: ${ediciones}/${MAX_EDICIONES})` : '1. Ingresa los datos de la copropiedad para generar todos los documentos'}</h2>
      <form method="post" action="/acceso/${esc(acceso.token)}/datos-as">
        <div class="row">${campo('nombre', 'Nombre del conjunto o edificio *', 'required')}${campo('nit', 'NIT de la copropiedad *', 'required')}</div>
        <div class="row">${campo('direccion', 'Dirección *', 'required')}${campo('ciudad', 'Ciudad *', 'required')}</div>
        <div class="row">
          <div><label>Tipo de copropiedad</label><select name="tipo">${opciones(TIPOS, d.tipo)}</select></div>
          ${campo('unidades', 'Número de unidades privadas (opcional)')}
        </div>
        <div class="row">${campo('administrador', 'Nombre del administrador *', 'required')}${campo('cedulaAdmin', 'Cédula del administrador (opcional)')}</div>
        <div class="row">${campo('telefono', 'Teléfono *', 'required')}${campo('correo', 'Correo (opcional)')}</div>
        <div class="row">
          <div><label>Fecha de la asamblea</label><input type="date" name="fechaAsamblea" value="${esc(d.fechaAsamblea || fechaPorDefecto())}"></div>
          <div><label>Hora</label><input type="time" name="hora" value="${esc(d.hora || '19:00')}"></div>
        </div>
        <div class="row">
          ${campo('lugar', 'Lugar de la reunión')}
          <div><label>Modalidad</label><select name="modalidad">${opciones(MODALIDADES, d.modalidad)}</select></div>
        </div>
        <div class="row">${campo('ejercicio', 'Año del ejercicio que se presenta')}${campo('cuota', 'Cuota de administración de referencia (opcional)')}</div>
        ${!acceso.negocio ? `<label style="font-weight:500;margin-top:14px"><input type="checkbox" name="autoriza" value="1" required style="width:auto;margin-right:8px">Autorizo usar estos datos únicamente para generar los documentos de la copropiedad.</label>${err.autoriza ? `<div class="err">${esc(err.autoriza)}</div>` : ''}` : ''}
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">${acceso.negocio ? 'Guardar cambios y regenerar documentos' : '✨ Generar todos los documentos ahora'}</button></div>
      </form>
    </div>`;

  let docsHtml = '';
  if (acceso.negocio) {
    const grupos = Object.entries(D.GRUPOS).map(([gk, gt]) => {
      const items = D.CATALOGO.filter((x) => x.grupo === gk);
      return `<div class="card"><h2>${esc(gt)}</h2>${items.map((dc) => {
        const ok = D.permitido(dc, plan);
        return `<div class="doc ${ok ? '' : 'lock'}"><div><div class="doc-t">${esc(dc.titulo)}</div><div class="doc-s">${esc(dc.sub)}</div></div><div class="acts">${
          ok ? dc.formatos.map((f) => `<a class="btn btn-sec" href="/as/${esc(acceso.token)}/${dc.id}.${f}" target="_blank">${f === 'docx' ? '📝 Word' : '📄 PDF'}</a>`).join('') : `<span class="doc-s">🔒 ${esc(PLANES.PLANES.llave.nombre)}</span>`
        }</div></div>`;
      }).join('')}</div>`;
    }).join('');
    docsHtml = `<div id="documentos" class="ok">✅ Documentos listos para <strong>${esc(acceso.negocio.nombre)}</strong> · NIT <strong>${esc(acceso.negocio.nit)}</strong> (${esc(pl.nombre)}).</div>
      <div style="margin-bottom:16px"><a class="btn btn-wa" style="width:100%" href="/as/${esc(acceso.token)}/todo.zip">📦 Descargar todo junto en ZIP</a></div>${grupos}`;
  }

  return layout(`Tu Kit Asamblea PH · ${pl.nombre}`, `
    <div class="hero">
      <span class="pill">${pl.emoji} ${esc(pl.nombre.toUpperCase())} · ACCESO PERSONAL</span>
      <h1>Kit Asamblea de Propiedad Horizontal · Ley 675 de 2001</h1>
      <p>Descarga la convocatoria, el orden del día, los poderes, la planilla de quórum, el acta y los demás formatos en PDF y Word editable.</p>
    </div>
    ${docsHtml}
    ${puedeEditar ? formHtml : ''}
  `);
}

module.exports = { paginaVistaPrevia, paginaCompleta };
