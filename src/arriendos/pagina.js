// Páginas web del Kit Blindaje para Propietarios / Arrendadores (Ley 820 de 2003)
const D = require('./documentos');
const { TIPOS_INMUEBLE, MAX_EDICIONES, hoyColombia } = require('./datos');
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

function paginaVistaPrevia() {
  const wa = process.env.BOT_WHATSAPP_NUMERO || '573107229591';
  const p1 = PLANES.PLANES.personalizado, p2 = PLANES.PLANES.llave;
  const wa1 = `https://wa.me/${wa}?text=${encodeURIComponent('Ya probé mi acta gratis de arrendamiento y quiero el Plan Personalizado ($49.900)')}`;
  const wa2 = `https://wa.me/${wa}?text=${encodeURIComponent('Ya probé mi acta gratis de arrendamiento y quiero el Plan Blindaje Total ($79.900)')}`;
  return layout('Muestra Gratis · Kit Arrendador Ley 820 Colombia', `
    <div class="hero">
      <span class="pill">🏠 PRUEBA GRATIS · LEY 820 DE 2003 COLOMBIA</span>
      <h1>Genera gratis tu Acta de Entrega e Inventario del Inmueble</h1>
      <p>Ingresa tu nombre y dirección del inmueble para descargar gratis tu Acta de Entrega e Inventario personalizada en PDF, lista para imprimir y firmar.</p>
    </div>
    <div class="card">
      <h2>1. Genera tu muestra gratis en 30 segundos</h2>
      <form method="post" action="/prueba-arriendos/acta.pdf" target="_blank">
        <div class="row">
          <div><label>Nombre del propietario</label><input name="nombre" required placeholder="Ej. María Fernanda López"></div>
          <div><label>Cédula o NIT</label><input name="cedula" required placeholder="Ej. 52345678"></div>
        </div>
        <div class="row">
          <div><label>Dirección del inmueble</label><input name="direccion" required placeholder="Ej. Calle 85 # 15-40 Apto 402"></div>
          <div><label>Ciudad</label><input name="ciudad" required placeholder="Ej. Bogotá / Medellín / Cali"></div>
        </div>
        <div class="row">
          <div><label>Tipo de inmueble</label><select name="tipo">${Object.entries(TIPOS_INMUEBLE).map(([k, v]) => `<option value="${k}">${esc(v.nombre)}</option>`).join('')}</select></div>
          <div><label>Canon mensual aproximado</label><input name="canon" value="1500000" placeholder="Ej. 1500000"></div>
        </div>
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">📥 Descargar mi Acta de Inventario Gratis (PDF)</button></div>
      </form>
    </div>
    <div class="card">
      <h2>2. ¿Qué incluye el Kit Completo de Blindaje para Propietarios?</h2>
      ${D.CATALOGO.map((dc) => `<div class="doc"><div><div class="doc-t">${dc.plan === 'llave' ? '🔑 ' : '✅ '}${esc(dc.titulo)}</div><div class="doc-s">${esc(dc.sub)} · (${dc.formatos.join(' + ').toUpperCase()})</div></div></div>`).join('')}
      <div class="cta-grid">
        <div class="plan-box">
          <strong>${p1.emoji} ${esc(p1.nombre)} · ${cop(p1.precio)}</strong>
          <p class="doc-s">Contrato Vivienda Ley 820 + Contrato Local Comercial + Acta de Entrega e Inventario (PDF y Word editable).</p>
          <a class="btn btn-wa" style="width:100%" href="${wa1}">Quiero el Personalizado (${cop(p1.precio)})</a>
        </div>
        <div class="plan-box dest">
          <strong>${p2.emoji} ${esc(p2.nombre)} · ${cop(p2.precio)}</strong>
          <p class="doc-s">Todo lo anterior + Pagaré en Blanco + Carta de Instrucciones + 4 Cartas Legales (Mora, Preaviso, IPC, Paz y Salvo) + Checklist Anti-Morosos.</p>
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
      <h2>${acceso.negocio ? `Actualizar datos (ediciones usadas: ${ediciones}/${MAX_EDICIONES})` : '1. Ingresa los datos de tu inmueble para generar todos tus documentos'}</h2>
      <form method="post" action="/acceso/${esc(acceso.token)}/datos-ar">
        <div class="row">
          <div><label>Nombre del propietario / arrendador *</label><input name="nombre" value="${esc(d.nombre)}" required>${err.nombre ? `<div class="err">${esc(err.nombre)}</div>` : ''}</div>
          <div><label>Cédula o NIT del propietario *</label><input name="cedula" value="${esc(d.cedula || d.nit)}" required>${err.cedula ? `<div class="err">${esc(err.cedula)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Dirección del inmueble *</label><input name="direccion" value="${esc(d.direccion)}" required>${err.direccion ? `<div class="err">${esc(err.direccion)}</div>` : ''}</div>
          <div><label>Ciudad *</label><input name="ciudad" value="${esc(d.ciudad)}" required>${err.ciudad ? `<div class="err">${esc(err.ciudad)}</div>` : ''}</div>
        </div>
        <div class="row">
          <div><label>Tipo de inmueble</label><select name="tipo">${Object.entries(TIPOS_INMUEBLE).map(([k, v]) => `<option value="${k}"${d.tipo === k ? ' selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select></div>
          <div><label>Matrícula inmobiliaria (opcional)</label><input name="matricula" value="${esc(d.matricula)}"></div>
        </div>
        <div class="row">
          <div><label>Canon mensual (COP) *</label><input name="canon" value="${esc(d.canon || '1500000')}" required></div>
          <div><label>Duración (meses) y día máximo de pago</label><div class="row"><input name="duracionMeses" value="${esc(d.duracionMeses || 12)}" placeholder="12 meses"><input name="diaPago" value="${esc(d.diaPago || 5)}" placeholder="Día 5"></div></div>
        </div>
        <div class="row">
          <div><label>Nombre del inquilino (opcional, editable en Word)</label><input name="inquilino" value="${esc(d.inquilino)}"></div>
          <div><label>Cédula del inquilino (opcional)</label><input name="cedulaInquilino" value="${esc(d.cedulaInquilino)}"></div>
        </div>
        <div class="row">
          <div><label>Nombre del codeudor solidario (opcional)</label><input name="codeudor" value="${esc(d.codeudor)}"></div>
          <div><label>Cédula del codeudor (opcional)</label><input name="cedulaCodeudor" value="${esc(d.cedulaCodeudor)}"></div>
        </div>
        <div class="row">
          <div><label>Teléfono del propietario *</label><input name="telefono" value="${esc(d.telefono)}" required>${err.telefono ? `<div class="err">${esc(err.telefono)}</div>` : ''}</div>
          <div><label>Fecha de inicio del contrato</label><input type="date" name="inicio" value="${esc(d.inicio || hoyColombia())}"></div>
        </div>
        ${!acceso.negocio ? `<label style="font-weight:500;margin-top:14px"><input type="checkbox" name="autoriza" value="1" required style="width:auto;margin-right:8px">Autorizo usar estos datos únicamente para generar mis documentos de arrendamiento.</label>${err.autoriza ? `<div class="err">${esc(err.autoriza)}</div>` : ''}` : ''}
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
          ok ? dc.formatos.map((f) => `<a class="btn btn-sec" href="/ar/${esc(acceso.token)}/${dc.id}.${f}" target="_blank">${f === 'docx' ? '📝 Word' : '📄 PDF'}</a>`).join('') : '<span class="doc-s">🔒 Plan Blindaje Total</span>'
        }</div></div>`;
      }).join('')}</div>`;
    }).join('');
    docsHtml = `<div id="documentos" class="ok">✅ Documentos listos para <strong>${esc(acceso.negocio.nombre)}</strong> · Inmueble <strong>${esc(acceso.negocio.direccion)}</strong> (${esc(pl.nombre)}).</div>
      <div style="margin-bottom:16px"><a class="btn btn-wa" style="width:100%" href="/ar/${esc(acceso.token)}/todo.zip">📦 Descargar todo junto en ZIP</a></div>${grupos}`;
  }

  return layout(`Tu Kit Arrendador Ley 820 · ${pl.nombre}`, `
    <div class="hero">
      <span class="pill">${pl.emoji} ${esc(pl.nombre.toUpperCase())} · ACCESO PERSONAL</span>
      <h1>Kit Blindaje para Propietarios · Ley 820 de 2003</h1>
      <p>Descarga tus contratos, pagaré, acta de inventario y cartas legales en PDF y Word editable.</p>
    </div>
    ${docsHtml}
    ${puedeEditar ? formHtml : ''}
  `);
}

module.exports = { paginaVistaPrevia, paginaCompleta };
