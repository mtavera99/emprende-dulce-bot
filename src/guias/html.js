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

/* ===== Ficha estilo infografía (v2) ===== */
.pag { --navy: #13355c; --teal: #128477; --beige: #f8f0e3; --mint: #e9f6f2; --rojo: #c4473a; --rosa: #fbe4df; }
.cond { font-family: 'Avenir Next Condensed', 'Avenir Next', Arial Narrow, sans-serif; }
.fx { padding: 0.32in 0.45in 0; height: calc(11in - 0.95in); display: flex; flex-direction: column; }
.fx .top { display: flex; justify-content: space-between; align-items: end; border-bottom: 1px solid #d6dde5; padding-bottom: 6px; font-size: 9.5pt; }
.fx .top .marca { color: var(--teal); font-weight: 600; }
.fx .top .tema { color: #64748b; font-size: 7.6pt; letter-spacing: .6px; text-transform: uppercase; }
.fx h3 { text-align: center; color: var(--navy); font-weight: 800; text-transform: uppercase; letter-spacing: -.3px; line-height: 1.02; margin-top: 16px; }
.fx .uni { text-align: center; color: #334155; font-weight: 700; font-size: 12pt; margin-top: 4px; }
.fx .lead { text-align: center; color: #334155; font-size: 11.8pt; line-height: 1.38; margin: 8px auto 0; max-width: 6.9in; }
.fx .lead.caja-lead { border: 1.5px solid var(--navy); background: var(--beige); border-radius: 10px; padding: 8px 16px; }
.hero { display: flex; gap: 14px; margin-top: 14px; align-items: stretch; flex: 1; min-height: 2.3in; max-height: 4.2in; }
.hero .img { flex: 0 0 46%; position: relative; }
.hero .img img { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); max-width: 100%; max-height: 100%; border-radius: 14px; }
.pasosx { flex: 1; display: flex; align-items: stretch; }
.pasox { flex: 1; display: flex; flex-direction: column; border: 2px solid var(--teal); border-radius: 14px; background: #fff; position: relative; margin-top: 16px; overflow: visible; }
.pasox .num { position: absolute; top: -17px; left: 50%; transform: translateX(-50%); width: 34px; height: 34px; border-radius: 50%; background: var(--teal); border: 3px solid #fff; box-shadow: 0 0 0 2px var(--teal); color: #fff; font-weight: 800; font-size: 14pt; display: grid; place-items: center; }
.pasox .ph { background: var(--teal); color: #fff; text-align: center; font-weight: 700; font-size: 10.3pt; line-height: 1.15; padding: 20px 6px 8px; border-radius: 11px 11px 0 0; min-height: 52px; display: grid; place-items: center; }
.pasox .pi { flex: 1; display: grid; place-items: center; background: linear-gradient(180deg, var(--mint), #fff); font-size: 84pt; padding: 8px 0 2px; }
.pasox .pd { font-size: 9.2pt; color: #334155; text-align: center; line-height: 1.3; padding: 4px 8px 9px; }
.pasosx .fl { flex: none; width: 20px; display: grid; place-items: center; color: var(--teal); font-size: 22pt; font-weight: 900; padding-top: 16px; }
.tarjx { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.tarjx .t { border: 2px solid var(--teal); border-radius: 14px; background: linear-gradient(180deg, var(--mint), #fff 70%); padding: 9px 10px; display: flex; gap: 10px; align-items: center; }
.tarjx .t .emoji { font-size: 42pt; line-height: 1; }
.tarjx .t h5 { color: var(--navy); font-size: 12pt; line-height: 1.15; }
.tarjx .t p { font-size: 9.4pt; color: #334155; line-height: 1.3; margin-top: 2px; }
.gridx { display: grid; grid-template-columns: 1.08fr 1fr; gap: 12px; margin-top: 14px; flex: none; }
.colx > .cardx .cinta { align-self: flex-start; }
.cardx { border-radius: 12px; position: relative; padding: 12px 14px; font-size: 9.4pt; line-height: 1.4; color: #1e293b; }
.cardx.beige { background: var(--beige); }
.cardx .tit { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; }
.cardx .circ { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-size: 17pt; background: var(--navy); }
.cardx h4 { color: var(--navy); font-size: 13.5pt; font-weight: 800; line-height: 1.1; }
.olx { list-style: none; display: grid; gap: 5px; }
.olx li { display: flex; gap: 8px; align-items: flex-start; font-size: 9.6pt; line-height: 1.36; }
.olx li .n { flex: none; width: 19px; height: 19px; border-radius: 50%; background: var(--teal); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 8.2pt; margin-top: 1px; }
.colx { display: flex; flex-direction: column; gap: 12px; }
.cinta { display: inline-block; color: #fff; font-weight: 800; font-size: 12pt; letter-spacing: .4px; padding: 4px 16px 4px 12px; border-radius: 6px 6px 6px 0; margin: -12px 0 8px -14px; clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%); }
.cardx.dato { background: var(--mint); }
.cardx.dato .cinta { background: var(--teal); }
.cardx.dato .big { color: var(--teal); font-weight: 800; font-size: 30pt; line-height: 1; margin-bottom: 4px; }
.cardx.error { background: var(--rosa); }
.cardx.error .cinta { background: var(--rojo); }
.cardx.app { background: var(--mint); border: 1.5px solid #bfe3d9; }
.cardx.app h4 { color: var(--navy); font-size: 11.5pt; letter-spacing: .3px; margin-bottom: 3px; }
.flexic { display: flex; gap: 11px; align-items: flex-start; }
.flexic .circ { width: 44px; height: 44px; font-size: 19pt; }
.circ.rojo { background: var(--rojo); }
.circ.teal { background: var(--teal); }
.refx { margin: 14px auto 0; width: fit-content; max-width: 6.6in; border: 2px solid var(--navy); border-radius: 10px; padding: 7px 26px; text-align: center; font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-size: 12pt; color: var(--navy); }
.tbx { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 9pt; border: 1.5px solid var(--navy); border-radius: 10px; overflow: hidden; margin-top: 14px; }
.tbx th { background: var(--navy); color: #fff; text-align: left; padding: 6px 10px; }
.tbx td { padding: 5px 10px; border-top: 1px solid #dbe3ea; }
.tbx tr:nth-child(even) td { background: #f6f8fa; }
.piex { position: absolute; left: 0; right: 0; bottom: 0; }
.piex .l { display: flex; justify-content: space-between; align-items: center; margin: 0 0.45in; border-top: 1px solid #d6dde5; padding: 6px 0 7px; font-size: 8pt; color: #64748b; }
.piex .l .c { width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid var(--teal); display: grid; place-items: center; color: var(--navy); font-weight: 700; font-size: 8pt; }
.piex .barra { background: var(--navy); color: #fff; display: flex; justify-content: space-between; padding: 9px 0.45in; font-size: 9.5pt; font-weight: 700; font-family: Arial, sans-serif; }
.piex .barra b { color: #fbbf24; }

/* Con ilustración: pasos en columna */
.pasosv { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; gap: 8px; }
.pv { display: flex; align-items: center; gap: 10px; border: 2px solid var(--teal); border-radius: 14px; background: linear-gradient(90deg, var(--mint), #fff); padding: 8px 12px; }
.pv .num { flex: none; width: 30px; height: 30px; border-radius: 50%; background: var(--teal); color: #fff; font-weight: 800; font-size: 13pt; display: grid; place-items: center; }
.pv .emoji { font-size: 26pt; line-height: 1; }
.pv h5 { color: var(--navy); font-size: 11.5pt; line-height: 1.15; }
.pv p { font-size: 9.2pt; color: #334155; line-height: 1.3; margin-top: 2px; }
/* Fichas con tabla: todo un poco más compacto para que la imagen quede completa y la tabla no pise el pie */
.fx.con-tabla h3 { margin-top: 10px; }
.fx.con-tabla .lead { font-size: 10.8pt; line-height: 1.3; margin-top: 5px; }
.fx.con-tabla .hero { margin-top: 10px; min-height: 2.35in; }
.fx.con-tabla .hero .img { flex-basis: 30%; }
.fx.con-tabla .pasosv { gap: 5px; }
.fx.con-tabla .pv { padding: 4px 12px; }
.fx.con-tabla .pv h5 { font-size: 10.8pt; }
.fx.con-tabla .pv p { font-size: 8.8pt; margin-top: 1px; }
.fx.con-tabla .gridx, .fx.con-tabla .tbx { margin-top: 10px; }
.fx.con-tabla .colx { gap: 8px; }
.fx.con-tabla .cardx { padding: 9px 12px; font-size: 9pt; line-height: 1.33; }
.fx.con-tabla .cardx .cinta { margin: -9px 0 6px -12px; font-size: 11pt; padding: 3px 14px 3px 10px; }
.fx.con-tabla .cardx .tit { margin-bottom: 4px; }
.fx.con-tabla .cardx.dato .big { font-size: 24pt; margin-bottom: 2px; }
.fx.con-tabla .olx { gap: 4px; }
.fx.con-tabla .olx li { font-size: 9.1pt; line-height: 1.3; }
.fx.con-tabla .tbx th { padding: 4px 10px; }
.fx.con-tabla .tbx td { padding: 3px 10px; }

/* Portada y aperturas v2 (claras, con ilustración) */
.portx { background: #fff; }
.portx .fx { height: calc(11in - 0.42in); }
.portx .sello { align-self: center; margin-top: 18px; color: var(--teal); border: 1.5px solid var(--teal); border-radius: 30px; padding: 5px 16px; font-size: 9pt; letter-spacing: 2.5px; font-weight: 700; }
.portx h1 { text-align: center; color: var(--navy); font-weight: 800; text-transform: uppercase; font-size: 40pt; line-height: 1; margin-top: 14px; }
.portx .sub { text-align: center; color: #334155; font-size: 13pt; line-height: 1.4; margin: 10px auto 0; max-width: 6.6in; }
.portx .ilu { flex: 1; min-height: 0; position: relative; margin: 10px 0 10px; }
.portx .ilu img, .aperx .ilu img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.portx .chips { display: flex; justify-content: center; gap: 10px; }
.portx .chip { background: var(--teal); color: #fff; font-weight: 700; font-size: 11pt; border-radius: 10px; padding: 8px 18px; }
.portx .para { text-align: center; color: #475569; font-size: 10pt; margin: 10px 0 14px; }
.aperx .fx { height: calc(11in - 0.95in); }
.aperx .num { text-align: center; color: var(--teal); font-weight: 800; letter-spacing: 3px; font-size: 13pt; margin-top: 22px; }
.aperx h2 { text-align: center; color: var(--navy); font-weight: 800; text-transform: uppercase; font-size: 38pt; line-height: 1.02; margin-top: 6px; }
.aperx .ilu { flex: 1; min-height: 0; position: relative; margin: 12px 0; }
.aperx .intro { background: var(--beige); border-radius: 12px; padding: 12px 16px; font-size: 11.5pt; line-height: 1.5; color: #1e293b; text-align: center; }
.aperx .lista { margin-top: 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.aperx .li { display: flex; gap: 10px; align-items: center; border: 2px solid var(--teal); border-radius: 12px; padding: 7px 12px; font-size: 10pt; font-weight: 600; color: var(--navy); }
.aperx .li .n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--teal); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 9pt; }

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

// Pie estilo infografía: línea con marca y número, y barra azul "página X de N"
let TOTAL = 0;
const piex = (guia, n) => `<div class="piex"><div class="l"><span>© ${esc(guia.marca || '')} ${esc(guia.anio || '')}</span><span class="c">${n}</span><span>${esc(guia.edicion ? 'Edición ' + guia.edicion : '')}</span></div>
  <div class="barra"><span>${esc(guia.titulo)}</span><b>página ${n} de ${TOTAL}</b></div></div>`;

// Un número o porcentaje destacado al inicio del dato clave (ej. "70 %", "16 horas") se muestra en grande.
// "92 grados centígrados" sale como "92 °C", "30 grados" como "30°" y "256 GB" completo (antes salían "92 g" y "256 G")
function datoGrande(txt) {
  const m = String(txt || '').match(/(\d+(?:[.,]\d+)?(?:\s?-\s?\d+)?\s?(?:%|horas|semanas|días|litros|gramos|grados (?:centígrados|celsius)|grados|[GMT]B(?!\/)|g|°C|meses|años|aves)(?![a-záéíóúñ]))/i);
  // "-18 °C" conserva el signo (antes salía "18 °C")
  const bajoCero = m && /(?:°C|grados)/i.test(m[1]) && /(?:^|[\s(*])[-−–]\s?$/.test(String(txt).slice(0, m.index)) ? '-' : '';
  return m ? bajoCero + m[1].replace(/\s?-\s?/, '-').replace(/\s?grados (?:centígrados|celsius)/i, ' °C').replace(/\s?grados/i, '°') : '';
}

const SVG = {
  check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>',
  alerta: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5L2.8 19.5h18.4z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".6" fill="#fff"/></svg>',
  foco: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.4 1.1 2.2h5c0-.8.3-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg>',
};

function portadaX(guia, total, nFichas) {
  const img = guia._img && guia._img('portada');
  return `<section class="pag portx" style="${vars(tema(0))}"><div class="fx">
  <div class="top"><span class="marca">${esc(guia.marca || '')}</span><span class="tema">${esc(guia.edicion ? 'Edición ' + guia.edicion : '')} · ${esc(guia.anio || '')}</span></div>
  <span class="sello">GUÍA VISUAL DE ESTUDIO Y CONSULTA</span>
  <h1 class="cond">${esc(guia.titulo)}</h1>
  ${guia.subtitulo ? `<p class="sub">${esc(guia.subtitulo)}</p>` : ''}
  <div class="ilu">${img ? `<img src="${esc(img)}">` : ''}</div>
  <div class="chips"><span class="chip">${total} páginas</span><span class="chip">${nFichas} fichas ${guia._img && Array.from({ length: nFichas }, (_, k) => k + 1).every((k) => guia._img(k)) ? 'ilustradas' : 'paso a paso'}</span><span class="chip">${guia.unidades.length} unidades</span></div>
  ${guia.publico ? `<p class="para">Para ${esc(guia.publico)}</p>` : ''}
  </div><div class="piex"><div class="barra"><span>${esc(guia.marca || '')}</span><b>Guía completa en PDF</b></div></div></section>`;
}

function aperturaX(guia, u, i, n) {
  const img = guia._img && guia._img('u' + (i + 1));
  return `<section class="pag aperx" style="${vars(tema(i))}"><div class="fx">
  <div class="top"><span class="marca">${esc(guia.marca || '')}</span><span class="tema">${esc(guia.corto || guia.titulo)}</span></div>
  <div class="num">UNIDAD ${i + 1}</div><h2 class="cond">${esc(u.titulo)}</h2>
  <div class="ilu">${img ? `<img src="${esc(img)}">` : ''}</div>
  <p class="intro">${fmt(u.intro || '')}</p>
  <div class="lista">${u.fichas.map((f, k) => `<div class="li"><span class="n">${k + 1}</span>${esc(f.titulo)}</div>`).join('')}</div>
  </div>${piex(guia, n)}</section>`;
}

function fichaX(guia, u, i, f, nFicha, n) {
  const t = String(f.titulo || '');
  const tam = t.length <= 22 ? 40 : t.length <= 32 ? 33 : t.length <= 44 ? 27 : 23;
  const pasos = ((f.diagrama && f.diagrama.pasos) || []).filter((p) => p && p.t);
  const img = guia._img && guia._img(nFicha);
  const flujo = (f.diagrama && (f.diagrama.tipo || 'flujo') === 'flujo') && pasos.length <= 4;
  const usados = pasos;
  const hero = !pasos.length ? '' : img
    ? `<div class="pasosv">${pasos.map((p, k) => `<div class="pv"><span class="num">${k + 1}</span><div><h5>${esc(p.t)}</h5><p>${fmt(p.d || '')}</p></div></div>`).join('')}</div>`
    : flujo
    ? `<div class="pasosx">${usados.map((p, k) => `${k ? '<div class="fl">➜</div>' : ''}<div class="pasox"><span class="num">${k + 1}</span><div class="ph">${esc(p.t)}</div><div class="pi emoji">${esc(p.i || '')}</div><div class="pd">${fmt(p.d || '')}</div></div>`).join('')}</div>`
    : `<div class="tarjx">${pasos.map((p) => `<div class="t"><span class="emoji">${esc(p.i || '')}</span><div><h5>${esc(p.t)}</h5><p>${fmt(p.d || '')}</p></div></div>`).join('')}</div>`;
  const big = datoGrande(f.dato);
  const tabla = f.tabla && f.tabla.filas && f.tabla.filas.length
    ? `<table class="tbx"><thead><tr>${(f.tabla.cols || []).map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${f.tabla.filas.map((r) => `<tr>${r.map((c) => `<td>${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  return `<section class="pag" style="${vars(tema(i))}"><div class="fx${tabla ? ' con-tabla' : ''}">
  <div class="top"><span class="marca">${esc(guia.marca || '')}</span><span class="tema">${esc(guia.corto || guia.titulo)} · Unidad ${i + 1}</span></div>
  <h3 class="cond" style="font-size:${tam}pt">${esc(t)}</h3>
  <div class="uni">${esc(u.titulo)} · Ficha ${nFicha}</div>
  ${f.objetivo ? `<p class="lead${pasos.length ? '' : ' caja-lead'}">${fmt(f.objetivo)}</p>` : ''}
  ${hero ? `<div class="hero">${img ? `<div class="img"><img src="${esc(img)}"></div>` : ''}${hero}</div>` : ''}
  <div class="gridx">
    <div class="cardx beige"><div class="tit"><span class="circ">${SVG.check}</span><h4>Paso a paso</h4></div>
      <ol class="olx">${(f.pasos || []).map((p, k) => `<li><span class="n">${k + 1}</span><span>${fmt(p)}</span></li>`).join('')}</ol></div>
    <div class="colx">
      ${f.dato ? `<div class="cardx dato"><span class="cinta cond">DATO CLAVE</span>${big ? `<div class="big cond">${esc(big)}</div>` : ''}<div>${fmt(f.dato)}</div></div>` : ''}
      ${f.error ? `<div class="cardx error"><span class="cinta cond">ERROR COMÚN</span><div class="flexic"><span class="circ rojo">${SVG.alerta}</span><div>${fmt(f.error)}</div></div></div>` : ''}
      ${f.consejo ? `<div class="cardx app"><div class="flexic"><span class="circ teal">${SVG.foco}</span><div><h4 class="cond">APLICACIÓN PRÁCTICA</h4>${fmt(f.consejo)}</div></div></div>` : ''}
    </div>
  </div>
  ${tabla}
  ${f.ref ? `<div class="refx">${esc(f.ref)}</div>` : ''}
  </div>${piex(guia, n)}</section>`;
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
  TOTAL = total;
  const v1 = guia.estilo === 'v1';
  const pags = [(v1 ? portada : portadaX)(guia, total, nFichas)];
  const muestra = opciones.muestra || 0;
  if (!muestra) { pags.push(comoUsar(guia, 2)); pags.push(indice(guia, paginasFicha, 3)); }
  let num = 3, k = 0, nF = 0;
  for (const [i, u] of guia.unidades.entries()) {
    num++;
    if (!muestra) pags.push((v1 ? apertura : aperturaX)(guia, u, i, num));
    for (const f of u.fichas) {
      num++; nF++;
      if (!muestra || k < muestra) pags.push((guia.estilo === 'v1' ? ficha : fichaX)(guia, u, i, f, nF, num));
      k++;
    }
  }
  if (!muestra) pags.push(cierre(guia));
  const lista = opciones.solo ? opciones.solo.map((x) => pags[x - 1]).filter(Boolean) : pags;
  return { html: `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(guia.titulo)}</title><style>${CSS}</style></head><body>${lista.join('\n')}</body></html>`, paginas: total, fichas: nFichas, n: pags.length };
}

module.exports = { construir };
