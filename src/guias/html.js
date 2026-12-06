// ============================================================================
// Guías visuales: plantilla HTML/CSS (Chrome la imprime a PDF y saca las imágenes de muestra).
// Cada página mide 8,5 × 11 in (carta). Las fichas ocupan una página completa.
//
// guia = { slug, titulo, subtitulo, publico, edicion, anio, marca, icono, aviso,
//          unidades: [{ titulo, intro, icono, fichas: [{ titulo, icono, objetivo,
//            diagrama: { tipo: 'flujo'|'tarjetas'|'ciclo', pasos: [{ i, t, d }] },
//            pasos: [..], tabla?: { cols, filas }, error, dato, consejo }] }] }
// ============================================================================
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// **negrita** dentro del texto
const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const TEMAS = [
  { c: '#0f766e', s: '#ccfbf1', d: '#134e4a' }, { c: '#2563eb', s: '#dbeafe', d: '#1e3a8a' }, { c: '#7c3aed', s: '#ede9fe', d: '#4c1d95' },
  { c: '#d97706', s: '#fef3c7', d: '#78350f' }, { c: '#e11d48', s: '#ffe4e6', d: '#881337' }, { c: '#059669', s: '#d1fae5', d: '#064e3b' },
  { c: '#4f46e5', s: '#e0e7ff', d: '#312e81' }, { c: '#0891b2', s: '#cffafe', d: '#164e63' },
];
const tema = (i) => TEMAS[i % TEMAS.length];

const CSS = `
@page { size: 8.5in 11in; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { font-family: 'Avenir Next', 'Avenir', 'Helvetica Neue', Arial, sans-serif; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pag { width: 8.5in; height: 11in; position: relative; overflow: hidden; page-break-after: always; background: #fff; }
.pag:last-child { page-break-after: auto; }
.pie { position: absolute; left: 0.55in; right: 0.55in; bottom: 0.32in; display: flex; justify-content: space-between; font-size: 8.5pt; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; }
.pie b { color: var(--c); }
.emoji { font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif; }

/* Portada */
.portada { background: radial-gradient(circle at 85% 12%, var(--s) 0, transparent 38%), linear-gradient(160deg, #0b1220 0%, #111c33 60%, var(--d) 140%); color: #fff; padding: 0.75in 0.7in; }
.portada .sello { display: inline-block; font-size: 9.5pt; letter-spacing: 2.5px; font-weight: 700; color: var(--s); border: 1.5px solid var(--s); border-radius: 30px; padding: 6px 14px; }
.portada .icono-grande { position: absolute; right: 0.6in; top: 1.15in; font-size: 120pt; opacity: .95; filter: drop-shadow(0 10px 30px rgba(0,0,0,.4)); }
.portada h1 { font-size: 36pt; line-height: 1.08; font-weight: 800; margin-top: 1.55in; max-width: 6.3in; }
.portada .sub { font-size: 14pt; line-height: 1.45; color: #cbd5e1; margin-top: 18px; max-width: 6in; }
.portada .chips { display: flex; gap: 10px; margin-top: 26px; }
.portada .chip { background: var(--c); color: #fff; font-weight: 700; font-size: 11pt; border-radius: 10px; padding: 9px 16px; }
.portada .unidades { margin-top: 36px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; max-width: 7in; }
.portada .u { display: flex; align-items: center; gap: 10px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1); border-radius: 12px; padding: 9px 12px; font-size: 10.5pt; color: #e2e8f0; }
.portada .u span.n { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-weight: 800; font-size: 10pt; color: #fff; }
.portada .base { position: absolute; left: 0.7in; right: 0.7in; bottom: 0.55in; display: flex; justify-content: space-between; align-items: end; font-size: 9.5pt; color: #94a3b8; }
.portada .base b { color: #fff; font-size: 12pt; letter-spacing: .5px; }

/* Páginas de texto general */
.interior { padding: 0.65in 0.6in 0.8in; }
.interior h2 { font-size: 24pt; font-weight: 800; }
.interior .bajada { color: #475569; font-size: 11.5pt; margin-top: 6px; }
.pasos-uso { margin-top: 28px; display: grid; gap: 14px; }
.uso { display: flex; gap: 14px; align-items: flex-start; background: #f8fafc; border-radius: 14px; padding: 14px 16px; border: 1px solid #e2e8f0; }
.uso .ic { font-size: 22pt; line-height: 1; }
.uso h4 { font-size: 12pt; margin-bottom: 3px; }
.uso p { font-size: 10.5pt; color: #475569; line-height: 1.45; }
.aviso { margin-top: 22px; background: #fff7ed; border: 1px solid #fed7aa; color: #7c2d12; border-radius: 12px; padding: 12px 16px; font-size: 9.5pt; line-height: 1.45; }

/* Índice */
.indice { margin-top: 18px; columns: 2; column-gap: 26px; }
.ind-u { break-inside: avoid; margin-bottom: 12px; }
.ind-u .cab { display: flex; gap: 8px; align-items: center; color: #fff; border-radius: 9px; padding: 6px 10px; font-weight: 700; font-size: 9.5pt; }
.ind-f { display: flex; justify-content: space-between; gap: 6px; font-size: 9pt; padding: 3.5px 4px; border-bottom: 1px dotted #cbd5e1; }
.ind-f span:last-child { font-weight: 700; color: #64748b; }

/* Apertura de unidad */
.apertura .banda { height: 5.1in; background: linear-gradient(150deg, var(--c), var(--d)); color: #fff; padding: 0.8in 0.7in; position: relative; }
.apertura .banda .num { font-size: 13pt; letter-spacing: 3px; font-weight: 700; color: var(--s); }
.apertura .banda h2 { font-size: 34pt; line-height: 1.1; font-weight: 800; margin-top: 14px; max-width: 5.6in; }
.apertura .banda .ic { position: absolute; right: 0.65in; bottom: 0.55in; font-size: 96pt; }
.apertura .cuerpo { padding: 0.45in 0.7in; }
.apertura .intro { font-size: 12.5pt; line-height: 1.55; color: #334155; }
.apertura .lista { margin-top: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.apertura .li { display: flex; gap: 10px; align-items: center; border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px; font-size: 10pt; font-weight: 600; }
.apertura .li .n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--s); color: var(--d); display: grid; place-items: center; font-weight: 800; font-size: 9pt; }

/* Ficha */
.ficha { padding: 0 0 0.7in; }
.ficha .cab { background: linear-gradient(120deg, var(--c), var(--d)); color: #fff; padding: 0.32in 0.55in 0.3in; position: relative; }
.ficha .cab .tag { font-size: 8.5pt; letter-spacing: 2px; font-weight: 700; color: var(--s); }
.ficha .cab h3 { font-size: 19pt; line-height: 1.15; font-weight: 800; margin-top: 5px; max-width: 6.3in; }
.ficha .cab .ic { position: absolute; right: 0.5in; top: 50%; transform: translateY(-50%); font-size: 44pt; }
.ficha .cuerpo { padding: 0.2in 0.55in 0; }
.objetivo { background: var(--s); color: var(--d); border-radius: 12px; padding: 10px 14px; font-size: 10.3pt; line-height: 1.45; display: flex; gap: 10px; align-items: flex-start; }
.objetivo .emoji { font-size: 15pt; line-height: 1.1; }
.seccion { font-size: 9pt; letter-spacing: 1.8px; font-weight: 800; color: var(--c); margin: 14px 0 8px; }

.flujo { display: flex; align-items: stretch; gap: 0; }
.flujo .paso { flex: 1; background: #fff; border: 1.5px solid var(--c); border-radius: 14px; padding: 10px 10px 11px; text-align: center; box-shadow: 0 2px 0 var(--s); }
.flujo .paso .emoji { font-size: 22pt; line-height: 1.1; display: block; }
.flujo .paso h5 { font-size: 9.8pt; margin: 5px 0 3px; color: var(--d); line-height: 1.2; }
.flujo .paso p { font-size: 8.6pt; color: #475569; line-height: 1.35; }
.flujo .flecha { flex: none; width: 22px; display: grid; place-items: center; color: var(--c); font-size: 16pt; font-weight: 800; }
.tarjetas { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.tarjetas .t { display: flex; gap: 10px; align-items: flex-start; background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid var(--c); border-radius: 12px; padding: 9px 11px; }
.tarjetas .t .emoji { font-size: 19pt; line-height: 1.1; }
.tarjetas .t h5 { font-size: 9.8pt; color: var(--d); margin-bottom: 2px; }
.tarjetas .t p { font-size: 8.6pt; color: #475569; line-height: 1.35; }

.dos { display: grid; grid-template-columns: 1.35fr 1fr; gap: 16px; margin-top: 2px; }
.lista-pasos { list-style: none; display: grid; gap: 7px; }
.lista-pasos li { display: flex; gap: 9px; align-items: flex-start; font-size: 9.6pt; line-height: 1.42; }
.lista-pasos li .n { flex: none; width: 21px; height: 21px; border-radius: 50%; background: var(--c); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 8.5pt; margin-top: 1px; }
.caja { border-radius: 13px; padding: 10px 12px 11px; margin-bottom: 10px; font-size: 9.3pt; line-height: 1.45; }
.caja h6 { font-size: 8.8pt; letter-spacing: 1.2px; margin-bottom: 4px; display: flex; gap: 6px; align-items: center; }
.caja.error { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }
.caja.error h6 { color: #dc2626; }
.caja.dato { background: #f0fdf4; border: 1px solid #bbf7d0; color: #14532d; }
.caja.dato h6 { color: #16a34a; }
.caja.consejo { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; }
.caja.consejo h6 { color: #2563eb; }
table.tb { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 4px; font-size: 9pt; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
table.tb th { background: var(--c); color: #fff; text-align: left; padding: 7px 10px; font-size: 9pt; }
table.tb td { padding: 6px 10px; border-top: 1px solid #e2e8f0; }
table.tb tr:nth-child(even) td { background: #f8fafc; }

/* Cierre */
.cierre { background: linear-gradient(160deg, #0b1220, #111c33 70%, var(--d)); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1in; }
.cierre .emoji { font-size: 70pt; }
.cierre h2 { font-size: 28pt; margin: 18px 0 12px; }
.cierre p { color: #cbd5e1; font-size: 12.5pt; line-height: 1.5; max-width: 5.5in; }
.cierre .aviso2 { position: absolute; bottom: 0.7in; left: 1in; right: 1in; color: #94a3b8; font-size: 8.5pt; line-height: 1.4; }
`;

const vars = (t) => `--c:${t.c};--s:${t.s};--d:${t.d};`;
const pie = (guia, n, t) => `<div class="pie" style="${vars(t)}"><span>${esc(guia.titulo)}${guia.edicion ? ' · ' + esc(guia.edicion) : ''}</span><b>${n}</b></div>`;

function portada(guia, total, nFichas) {
  const t = tema(0);
  return `<section class="pag portada" style="${vars(t)}">
  <span class="sello">GUÍA VISUAL DE ESTUDIO Y CONSULTA</span>
  <div class="icono-grande emoji">${esc(guia.icono || '📘')}</div>
  <h1>${esc(guia.titulo)}</h1>
  ${guia.subtitulo ? `<p class="sub">${esc(guia.subtitulo)}</p>` : ''}
  <div class="chips"><span class="chip">${total} páginas</span><span class="chip">${nFichas} fichas</span><span class="chip">${guia.unidades.length} unidades</span></div>
  <div class="unidades">${guia.unidades.map((u, i) => `<div class="u"><span class="n" style="background:${tema(i).c}">${i + 1}</span>${esc(u.titulo)}</div>`).join('')}</div>
  <div class="base"><span>${guia.publico ? 'Para ' + esc(guia.publico) + '<br>' : ''}${guia.edicion ? 'Edición ' + esc(guia.edicion) + ' · ' : ''}${esc(guia.anio || '')}</span><b>${esc(guia.marca || 'Guías Visuales')}</b></div>
</section>`;
}

function comoUsar(guia, n) {
  const t = tema(1);
  const items = [
    ['🧩', 'Una ficha = un tema', 'Cada página trata un tema completo: para qué sirve, el esquema, el paso a paso y los errores más comunes.'],
    ['👀', 'Mira el esquema primero', 'El diagrama de arriba resume la ficha en un vistazo. Si lo entiendes, lo demás es detalle.'],
    ['✅', 'Sigue el paso a paso', 'Los pasos están en el orden en que se hacen en la práctica.'],
    ['⚠️', 'Lee el error frecuente', 'El recuadro rojo te ahorra los errores típicos de quien empieza.'],
    ['📲', 'Consulta cuando lo necesites', 'Léela en el celular o imprímela. Está hecha para consultar en el trabajo, no para memorizar.'],
  ];
  return `<section class="pag interior" style="${vars(t)}">
  <h2>Cómo usar esta guía</h2><p class="bajada">${esc(guia.subtitulo || '')}</p>
  <div class="pasos-uso">${items.map(([ic, h, p]) => `<div class="uso"><span class="ic emoji">${ic}</span><div><h4>${h}</h4><p>${p}</p></div></div>`).join('')}</div>
  <div class="aviso">${esc(guia.aviso || 'Material educativo independiente y no oficial. No reemplaza la asesoría de un profesional ni la norma vigente de tu país. Verifica siempre las indicaciones de las autoridades y de los fabricantes.')}</div>
  ${pie(guia, n, t)}
</section>`;
}

function indice(guia, paginasFicha, n) {
  const t = tema(2);
  let k = 0;
  return `<section class="pag interior" style="${vars(t)}">
  <h2>Contenido</h2>
  <div class="indice">${guia.unidades.map((u, i) => `<div class="ind-u"><div class="cab" style="background:${tema(i).c}"><span class="emoji">${esc(u.icono || '')}</span>Unidad ${i + 1} · ${esc(u.titulo)}</div>
    ${u.fichas.map((f) => `<div class="ind-f"><span>${esc(f.titulo)}</span><span>${paginasFicha[k++]}</span></div>`).join('')}</div>`).join('')}</div>
  ${pie(guia, n, t)}
</section>`;
}

function apertura(guia, u, i, n) {
  const t = tema(i);
  return `<section class="pag apertura" style="${vars(t)}">
  <div class="banda"><div class="num">UNIDAD ${i + 1}</div><h2>${esc(u.titulo)}</h2><div class="ic emoji">${esc(u.icono || '')}</div></div>
  <div class="cuerpo"><p class="intro">${fmt(u.intro || '')}</p>
  <div class="seccion">EN ESTA UNIDAD</div>
  <div class="lista">${u.fichas.map((f, k) => `<div class="li"><span class="n">${k + 1}</span>${esc(f.titulo)}</div>`).join('')}</div></div>
  ${pie(guia, n, t)}
</section>`;
}

function diagrama(d) {
  const pasos = ((d && d.pasos) || []).filter((p) => p && p.t);
  if (!pasos.length) return '';
  if ((d.tipo || 'flujo') === 'flujo' && pasos.length <= 5) {
    return `<div class="flujo">${pasos.map((p, i) => `${i ? '<div class="flecha">›</div>' : ''}<div class="paso"><span class="emoji">${esc(p.i || '')}</span><h5>${esc(p.t)}</h5><p>${fmt(p.d || '')}</p></div>`).join('')}</div>`;
  }
  return `<div class="tarjetas">${pasos.map((p) => `<div class="t"><span class="emoji">${esc(p.i || '')}</span><div><h5>${esc(p.t)}</h5><p>${fmt(p.d || '')}</p></div></div>`).join('')}</div>`;
}

function ficha(guia, u, i, f, nFicha, n) {
  const t = tema(i);
  const tabla = f.tabla && f.tabla.filas && f.tabla.filas.length
    ? `<table class="tb"><thead><tr>${(f.tabla.cols || []).map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${f.tabla.filas.map((r) => `<tr>${r.map((c) => `<td>${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  return `<section class="pag ficha" style="${vars(t)}">
  <div class="cab"><div class="tag">UNIDAD ${i + 1} · FICHA ${nFicha}</div><h3>${esc(f.titulo)}</h3><div class="ic emoji">${esc(f.icono || u.icono || '')}</div></div>
  <div class="cuerpo">
    ${f.objetivo ? `<div class="objetivo"><span class="emoji">🎯</span><div>${fmt(f.objetivo)}</div></div>` : ''}
    ${f.diagrama ? `<div class="seccion">EN UN VISTAZO</div>${diagrama(f.diagrama)}` : ''}
    <div class="dos">
      <div><div class="seccion">PASO A PASO</div><ol class="lista-pasos">${(f.pasos || []).map((p, k) => `<li><span class="n">${k + 1}</span><span>${fmt(p)}</span></li>`).join('')}</ol></div>
      <div style="padding-top:30px">
        ${f.error ? `<div class="caja error"><h6><span class="emoji">⚠️</span>ERROR FRECUENTE</h6>${fmt(f.error)}</div>` : ''}
        ${f.dato ? `<div class="caja dato"><h6><span class="emoji">💡</span>DATO CLAVE</h6>${fmt(f.dato)}</div>` : ''}
        ${f.consejo ? `<div class="caja consejo"><h6><span class="emoji">👉</span>CONSEJO</h6>${fmt(f.consejo)}</div>` : ''}
      </div>
    </div>
    ${tabla ? `<div class="seccion">${esc(f.tabla.titulo || 'TABLA DE CONSULTA')}</div>${tabla}` : ''}
  </div>
  ${pie(guia, n, t)}
</section>`;
}

function cierre(guia) {
  const t = tema(guia.unidades.length - 1);
  return `<section class="pag cierre" style="${vars(t)}"><div class="emoji">🎉</div><h2>¡Terminaste la guía!</h2>
  <p>${esc(guia.cierre || 'Vuelve a las fichas cada vez que lo necesites. La práctica es lo que convierte esta guía en experiencia.')}</p>
  <div class="aviso2">${esc(guia.aviso || 'Material educativo independiente y no oficial. No reemplaza la asesoría de un profesional ni la norma vigente.')}</div></section>`;
}

// Devuelve el HTML de la guía. opciones.muestra = n → portada + primeras n fichas. opciones.solo = [números de página]
function construir(guia, opciones = {}) {
  const nFichas = guia.unidades.reduce((n, u) => n + u.fichas.length, 0);
  const paginasFicha = [];
  let n = 3; // 1 portada, 2 cómo usar, 3 índice
  guia.unidades.forEach((u) => { n++; u.fichas.forEach(() => paginasFicha.push(++n)); });
  const total = n + 1;
  const pags = [portada(guia, total, nFichas)];
  const muestra = opciones.muestra || 0;
  if (!muestra) { pags.push(comoUsar(guia, 2)); pags.push(indice(guia, paginasFicha, 3)); }
  let num = 3, k = 0, nF = 0;
  for (const [i, u] of guia.unidades.entries()) {
    num++;
    if (!muestra) pags.push(apertura(guia, u, i, num));
    for (const f of u.fichas) {
      num++; nF++;
      if (!muestra || k < muestra) pags.push(ficha(guia, u, i, f, nF, num));
      k++;
    }
  }
  if (!muestra) pags.push(cierre(guia));
  const lista = opciones.solo ? opciones.solo.map((x) => pags[x - 1]).filter(Boolean) : pags;
  return { html: `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(guia.titulo)}</title><style>${CSS}</style></head><body>${lista.join('\n')}</body></html>`, paginas: total, fichas: nFichas, n: pags.length };
}

module.exports = { construir };
