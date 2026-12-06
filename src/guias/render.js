// ============================================================================
// Guías visuales en PDF (modelo "muchas guías"): portada, índice, aperturas de
// unidad y una FICHA POR PÁGINA con diagrama, paso a paso, error frecuente y dato clave.
// Usa el motor PDF propio (src/sanidad/pdf.js): sin dependencias externas.
//
// guia = { slug, titulo, subtitulo, publico, pais, edicion,
//          unidades: [{ titulo, intro, fichas: [{ titulo, objetivo, diagrama: { tipo, pasos: [{ t, d }] },
//                                                  pasos: [..], tabla?: { cols: [..], filas: [[..]] }, error, dato }] }] }
// ============================================================================
const { PDF, lineas, ancho } = require('../sanidad/pdf');

const W = 612, H = 792, M = 42;
const PALETA = ['#0f766e', '#1d4ed8', '#7c3aed', '#b45309', '#be123c', '#047857', '#4338ca', '#0e7490', '#9333ea', '#c2410c'];
const TINTA = '#0f172a', GRIS = '#475569', SUAVE = '#f1f5f9';

const colorUnidad = (i) => PALETA[i % PALETA.length];
function aclarar(hex, f = 0.88) {
  const h = hex.replace('#', '');
  return '#' + [0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * f).toString(16).padStart(2, '0')).join('');
}

// Escribe un bloque de texto con corte de línea; recorta con "…" si pasa de maxLineas
function bloque(p, x, y, w, t, o = {}) {
  const size = o.size || 9.5, lh = size * (o.interlinea || 1.3);
  let ls = lineas(String(t || ''), size, !!o.bold, w);
  if (o.maxLineas && ls.length > o.maxLineas) { ls = ls.slice(0, o.maxLineas); ls[ls.length - 1] = ls[ls.length - 1].replace(/\s*\S*$/, '') + '…'; }
  ls.forEach((l, i) => p.texto(o.align === 'center' ? x + w / 2 : x, y + i * lh, l, { size, bold: !!o.bold, color: o.color || TINTA, align: o.align }));
  return ls.length * lh;
}
const altoBloque = (w, t, size, bold, maxLineas, inter = 1.3) => Math.min(lineas(String(t || ''), size, bold, w).length, maxLineas || 999) * size * inter;

function pie(p, guia, n) {
  p.linea(M, H - 34, W - M, H - 34, { color: '#cbd5e1', grosor: 0.5 });
  p.texto(M, H - 28, `${guia.titulo}${guia.edicion ? ' · ' + guia.edicion : ''}`, { size: 7, color: GRIS });
  p.texto(W - M, H - 28, String(n), { size: 7.5, color: GRIS, align: 'right', bold: true });
}

function portada(pdf, guia, total) {
  const p = pdf.pagina();
  const c = colorUnidad(0);
  p.rect(0, 0, W, H, { relleno: '#0b1324' });
  p.rect(0, 0, 14, H, { relleno: c });
  p.texto(M + 10, 70, 'GUÍA VISUAL DE ESTUDIO Y CONSULTA', { size: 10, bold: true, color: '#5eead4' });
  let y = 110;
  y += bloque(p, M + 10, y, W - 2 * M - 20, guia.titulo, { size: 30, bold: true, color: '#ffffff', interlinea: 1.15, maxLineas: 5 }) + 14;
  if (guia.subtitulo) y += bloque(p, M + 10, y, W - 2 * M - 20, guia.subtitulo, { size: 13, color: '#cbd5e1', maxLineas: 4 }) + 20;
  const datos = [`${total} páginas`, `${guia.unidades.reduce((n, u) => n + u.fichas.length, 0)} fichas`, `${guia.unidades.length} unidades`];
  let x = M + 10;
  for (const d of datos) {
    const w = ancho(d, 11, true) + 24;
    p.rect(x, y, w, 26, { relleno: c });
    p.texto(x + w / 2, y + 7.5, d, { size: 11, bold: true, color: '#ffffff', align: 'center' });
    x += w + 10;
  }
  y += 60;
  // Mosaico decorativo: las unidades como bloques de color
  guia.unidades.forEach((u, i) => {
    const yy = y + i * 34;
    if (yy > H - 150) return;
    p.rect(M + 10, yy, 26, 26, { relleno: colorUnidad(i) });
    p.texto(M + 23, yy + 7, String(i + 1), { size: 11, bold: true, color: '#ffffff', align: 'center' });
    bloque(p, M + 46, yy + 7, W - 2 * M - 60, u.titulo, { size: 10.5, color: '#e2e8f0', maxLineas: 1 });
  });
  if (guia.publico) bloque(p, M + 10, H - 110, W - 2 * M - 20, `Para: ${guia.publico}`, { size: 9.5, color: '#94a3b8', maxLineas: 3 });
  p.texto(M + 10, H - 60, guia.edicion ? `Edición ${guia.edicion} · ${guia.anio || new Date().getFullYear()}` : String(guia.anio || new Date().getFullYear()), { size: 9, color: '#94a3b8' });
  p.texto(W - M, H - 60, guia.marca || 'Guías Visuales', { size: 9, bold: true, color: '#5eead4', align: 'right' });
}

function comoUsar(pdf, guia, n) {
  const p = pdf.pagina();
  p.rect(0, 0, W, 90, { relleno: SUAVE });
  p.texto(M, 38, 'Cómo usar esta guía', { size: 20, bold: true, color: TINTA });
  let y = 120;
  const items = [
    ['Una ficha = un tema', 'Cada página trata un solo tema completo: para qué sirve, el esquema, los pasos y los errores que más se cometen.'],
    ['Lee el esquema primero', 'El diagrama de arriba resume la ficha en un vistazo. Si lo entiendes, el resto es detalle.'],
    ['Sigue el paso a paso', 'Los pasos están en el orden en que se hacen en la práctica.'],
    ['Revisa el error frecuente', 'El recuadro rojo te ahorra los errores típicos de quien empieza.'],
    ['Consulta, no memorices', 'Úsala como material de consulta en el trabajo, el taller o el aula. Imprímela o léela en el celular.'],
  ];
  items.forEach(([t, d], i) => {
    p.rect(M, y, 30, 30, { relleno: colorUnidad(i) });
    p.texto(M + 15, y + 9, String(i + 1), { size: 12, bold: true, color: '#fff', align: 'center' });
    p.texto(M + 44, y + 2, t, { size: 12, bold: true, color: TINTA });
    y += 20 + bloque(p, M + 44, y + 20, W - 2 * M - 44, d, { size: 10, color: GRIS }) + 22;
  });
  y += 10;
  p.rect(M, y, W - 2 * M, 70, { relleno: '#fff7ed', borde: '#fdba74' });
  bloque(p, M + 12, y + 12, W - 2 * M - 24, guia.aviso || 'Material educativo independiente y no oficial. No reemplaza la norma vigente, la asesoría de un profesional ni las indicaciones del fabricante. Verifica siempre la normativa de tu país y de tu entidad.', { size: 9, color: '#7c2d12', maxLineas: 5 });
  pie(p, guia, n);
}

function indice(pdf, guia, paginasFicha, nInicio) {
  // Puede ocupar 2 páginas
  let p = null, y = 0, n = nInicio;
  const abrir = () => { p = pdf.pagina(); p.texto(M, 40, 'Contenido', { size: 20, bold: true, color: TINTA }); y = 80; };
  abrir();
  let k = 0;
  guia.unidades.forEach((u, i) => {
    if (y > H - 120) { pie(p, guia, n++); abrir(); }
    p.rect(M, y, W - 2 * M, 20, { relleno: colorUnidad(i) });
    p.texto(M + 8, y + 5.5, `UNIDAD ${i + 1} · ${u.titulo}`.slice(0, 90), { size: 9.5, bold: true, color: '#fff' });
    y += 26;
    u.fichas.forEach((f) => {
      if (y > H - 60) { pie(p, guia, n++); abrir(); }
      const pg = paginasFicha[k++];
      p.texto(M + 10, y, f.titulo.slice(0, 85), { size: 9, color: TINTA });
      p.linea(M + 14 + Math.min(ancho(f.titulo.slice(0, 85), 9), 420), y + 7, W - M - 22, y + 7, { color: '#cbd5e1', punteada: true, grosor: 0.5 });
      p.texto(W - M, y, String(pg), { size: 9, bold: true, color: GRIS, align: 'right' });
      y += 15;
    });
    y += 8;
  });
  pie(p, guia, n);
  return n - nInicio + 1;
}

function paginasIndice(guia) {
  // misma lógica de corte que indice(), sin dibujar
  let paginas = 1, y = 80;
  guia.unidades.forEach((u) => {
    if (y > H - 120) { paginas++; y = 80; }
    y += 26;
    u.fichas.forEach(() => { if (y > H - 60) { paginas++; y = 80; } y += 15; });
    y += 8;
  });
  return paginas;
}

function aperturaUnidad(pdf, guia, u, i, n) {
  const p = pdf.pagina();
  const c = colorUnidad(i);
  p.rect(0, 0, W, H * 0.46, { relleno: c });
  p.texto(M, 70, `UNIDAD ${i + 1}`, { size: 14, bold: true, color: aclarar(c, 0.7) });
  bloque(p, M, 100, W - 2 * M, u.titulo, { size: 28, bold: true, color: '#fff', interlinea: 1.15, maxLineas: 4 });
  let y = H * 0.46 + 36;
  if (u.intro) y += bloque(p, M, y, W - 2 * M, u.intro, { size: 11, color: GRIS, maxLineas: 8 }) + 20;
  p.texto(M, y, 'En esta unidad', { size: 11, bold: true, color: c });
  y += 20;
  u.fichas.forEach((f, k) => {
    p.rect(M, y + 2, 6, 6, { relleno: c });
    y += bloque(p, M + 14, y, W - 2 * M - 14, f.titulo, { size: 10, color: TINTA, maxLineas: 2 }) + 6;
  });
  pie(p, guia, n);
}

// Diagrama: flujo horizontal (2-5 cajas con flechas) o lista vertical si son más
function diagrama(p, x, y, w, d, c) {
  const pasos = ((d && d.pasos) || []).filter((s) => s && (s.t || s.titulo)).slice(0, 6);
  if (!pasos.length) return 0;
  const tipo = (d.tipo || 'flujo').toLowerCase();
  if (pasos.length <= 4 && tipo !== 'vertical') {
    const gap = 16, bw = (w - gap * (pasos.length - 1)) / pasos.length;
    const altos = pasos.map((s) => 30 + altoBloque(bw - 14, s.d || s.desc || '', 8, false, 6) + 8);
    const bh = Math.max(...altos, 70);
    pasos.forEach((s, i) => {
      const bx = x + i * (bw + gap);
      p.rect(bx, y, bw, bh, { relleno: aclarar(c, 0.9), borde: c, grosor: 0.8 });
      p.rect(bx, y, bw, 22, { relleno: c });
      bloque(p, bx + 6, y + 6, bw - 12, `${i + 1}. ${s.t || s.titulo}`, { size: 8.5, bold: true, color: '#fff', maxLineas: 1 });
      bloque(p, bx + 7, y + 29, bw - 14, s.d || s.desc || '', { size: 8, color: TINTA, maxLineas: 6 });
      if (i < pasos.length - 1) {
        const ax = bx + bw + 2, ay = y + bh / 2;
        p.linea(ax, ay, ax + gap - 4, ay, { color: c, grosor: 1.6 });
        p.linea(ax + gap - 9, ay - 4, ax + gap - 4, ay, { color: c, grosor: 1.6 });
        p.linea(ax + gap - 9, ay + 4, ax + gap - 4, ay, { color: c, grosor: 1.6 });
      }
    });
    return bh;
  }
  // vertical: cajas en dos columnas
  const cols = 2, gap = 12, bw = (w - gap) / cols;
  const altoCaja = (s) => 26 + altoBloque(bw - 40, s.d || s.desc || '', 8, false, 3) + 6;
  let yy = y, maxFila = 0;
  pasos.forEach((s, i) => {
    const col = i % cols;
    if (col === 0 && i) { yy += maxFila + 8; maxFila = 0; }
    // misma altura para las dos cajas de la fila
    const fila = pasos.slice(i - col, i - col + cols);
    const h = Math.max(...fila.map(altoCaja));
    maxFila = Math.max(maxFila, h);
    const bx = x + col * (bw + gap);
    p.rect(bx, yy, bw, h, { relleno: aclarar(c, 0.9), borde: c, grosor: 0.7 });
    p.rect(bx, yy, 26, h, { relleno: c });
    p.texto(bx + 13, yy + h / 2 - 5, String(i + 1), { size: 11, bold: true, color: '#fff', align: 'center' });
    bloque(p, bx + 34, yy + 6, bw - 40, s.t || s.titulo, { size: 8.8, bold: true, color: TINTA, maxLineas: 1 });
    bloque(p, bx + 34, yy + 19, bw - 40, s.d || s.desc || '', { size: 8, color: GRIS, maxLineas: 3 });
  });
  return yy + maxFila - y;
}

function ficha(pdf, guia, u, i, f, k, nFicha, n) {
  const p = pdf.pagina();
  const c = colorUnidad(i);
  // Cabecera
  p.rect(0, 0, W, 78, { relleno: c });
  p.texto(M, 18, `UNIDAD ${i + 1} · FICHA ${nFicha}`, { size: 8, bold: true, color: aclarar(c, 0.7) });
  bloque(p, M, 32, W - 2 * M, f.titulo, { size: 16, bold: true, color: '#fff', maxLineas: 2, interlinea: 1.15 });
  let y = 92;
  if (f.objetivo) {
    p.rect(M, y, W - 2 * M, 4 + altoBloque(W - 2 * M - 20, f.objetivo, 9.5, false, 3) + 8, { relleno: SUAVE });
    y += bloque(p, M + 10, y + 7, W - 2 * M - 20, f.objetivo, { size: 9.5, color: GRIS, maxLineas: 3 }) + 20;
  }
  // Diagrama
  const hd = diagrama(p, M, y, W - 2 * M, f.diagrama, c);
  if (hd) y += hd + 18;
  // Dos columnas: paso a paso (izq) y error + dato (der)
  const colW = (W - 2 * M - 16) * 0.58, col2 = W - 2 * M - 16 - colW, x2 = M + colW + 16;
  const limite = H - 60;
  let yl = y, yr = y;
  p.texto(M, yl, 'PASO A PASO', { size: 9, bold: true, color: c });
  yl += 16;
  for (const [j, s] of (f.pasos || []).slice(0, 8).entries()) {
    const h = altoBloque(colW - 22, s, 8.8, false, 4);
    if (yl + h > limite - (f.tabla ? 90 : 0)) break;
    p.rect(M, yl, 15, 15, { relleno: aclarar(c, 0.75) });
    p.texto(M + 7.5, yl + 3.5, String(j + 1), { size: 8, bold: true, color: c, align: 'center' });
    yl += bloque(p, M + 22, yl + 1.5, colW - 22, s, { size: 8.8, maxLineas: 4 }) + 7;
  }
  const caja = (titulo, texto, fondo, borde, tinta) => {
    if (!texto) return;
    const h = 24 + altoBloque(col2 - 20, texto, 8.6, false, 9) + 10;
    if (yr + h > limite) return;
    p.rect(x2, yr, col2, h, { relleno: fondo, borde, grosor: 0.7 });
    p.rect(x2, yr, 3, h, { relleno: borde });
    p.texto(x2 + 10, yr + 8, titulo, { size: 8.5, bold: true, color: borde });
    bloque(p, x2 + 10, yr + 24, col2 - 20, texto, { size: 8.6, color: tinta, maxLineas: 9 });
    yr += h + 12;
  };
  caja('ERROR FRECUENTE', f.error, '#fef2f2', '#dc2626', '#7f1d1d');
  caja('DATO CLAVE', f.dato, '#f0fdf4', '#16a34a', '#14532d');
  if (f.consejo) caja('CONSEJO PRÁCTICO', f.consejo, '#eff6ff', '#2563eb', '#1e3a8a');
  // Tabla opcional debajo, a todo el ancho
  if (f.tabla && Array.isArray(f.tabla.filas) && f.tabla.filas.length) {
    let yt = Math.max(yl, yr) + 6;
    const cols = (f.tabla.cols || []).slice(0, 4);
    const nc = cols.length || (f.tabla.filas[0] || []).length || 2;
    const cw = (W - 2 * M) / nc;
    if (yt + 22 < limite) {
      cols.forEach((t, j) => { p.rect(M + j * cw, yt, cw, 18, { relleno: c }); bloque(p, M + j * cw + 5, yt + 5, cw - 10, t, { size: 8, bold: true, color: '#fff', maxLineas: 1 }); });
      if (cols.length) yt += 18;
      for (const [r, fila] of f.tabla.filas.slice(0, 8).entries()) {
        const h = Math.max(...fila.slice(0, nc).map((t) => altoBloque(cw - 10, t, 8, false, 3))) + 8;
        if (yt + h > limite) break;
        fila.slice(0, nc).forEach((t, j) => {
          p.rect(M + j * cw, yt, cw, h, { relleno: r % 2 ? SUAVE : '#ffffff', borde: '#cbd5e1', grosor: 0.4 });
          bloque(p, M + j * cw + 5, yt + 4, cw - 10, t, { size: 8, maxLineas: 3 });
        });
        yt += h;
      }
    }
  }
  pie(p, guia, n);
}

function cierre(pdf, guia, n) {
  const p = pdf.pagina();
  p.rect(0, 0, W, H, { relleno: '#0b1324' });
  p.texto(W / 2, 260, '¡Terminaste la guía!', { size: 26, bold: true, color: '#fff', align: 'center' });
  bloque(p, M + 40, 310, W - 2 * M - 80, guia.cierre || 'Vuelve a las fichas cada vez que lo necesites. La práctica es lo que convierte esta guía en experiencia.', { size: 12, color: '#cbd5e1', align: 'center', maxLineas: 6 });
  bloque(p, M + 40, H - 160, W - 2 * M - 80, guia.aviso || 'Material educativo independiente y no oficial. No reemplaza la norma vigente ni la asesoría de un profesional.', { size: 8.5, color: '#94a3b8', align: 'center', maxLineas: 4 });
  p.texto(W / 2, H - 60, guia.marca || 'Guías Visuales', { size: 10, bold: true, color: '#5eead4', align: 'center' });
}

// Arma el PDF completo. opciones.muestra = n → solo portada + las primeras n fichas (vista previa gratis)
function generar(guia, opciones = {}) {
  const pdf = new PDF({ titulo: guia.titulo, autor: guia.marca || 'Guías Visuales' });
  const muestra = opciones.muestra || 0;
  const totalFichas = guia.unidades.reduce((n, u) => n + u.fichas.length, 0);
  const pi = paginasIndice(guia);
  // Numeración: 1 portada, 2 cómo usar, índice, luego por unidad: apertura + fichas, y cierre
  const paginasFicha = [];
  let n = 2 + pi;
  guia.unidades.forEach((u) => { n++; u.fichas.forEach(() => paginasFicha.push(++n)); });
  const total = n + 1;
  portada(pdf, guia, total);
  if (!muestra) { comoUsar(pdf, guia, 2); indice(pdf, guia, paginasFicha, 3); }
  let k = 0, num = 2 + pi, nFicha = 0;
  for (const [i, u] of guia.unidades.entries()) {
    num++;
    if (!muestra) aperturaUnidad(pdf, guia, u, i, num);
    for (const f of u.fichas) {
      num++; nFicha++;
      if (!muestra || k < muestra) ficha(pdf, guia, u, i, f, k, nFicha, num);
      k++;
      if (muestra && k >= muestra) break;
    }
    if (muestra && k >= muestra) break;
  }
  if (!muestra) cierre(pdf, guia, total);
  return { buffer: pdf.buffer(), paginas: total, fichas: totalFichas };
}

module.exports = { generar };
