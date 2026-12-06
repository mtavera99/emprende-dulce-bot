// Reel de una guía, vertical (1080×1920) o cuadrado (1080×1080, --cuadrado): hook → portada → hojear fichas → detalle → precio y WhatsApp.
//   node scripts/guias/reel.js <slug>
// Lee guias-privadas/salida/<slug>/reel/reel.json y la voz (voz_norm.wav) de esa carpeta; usa las páginas
// pagina_XX.png ya construidas (construir.js --png …) y las ilustraciones de img/<slug>/.
// reel.json = { escenas: [{ tipo: 'hook'|'pagina'|'stats'|'detalle'|'cta', d: segundos, ... }], marca, precio, antes }
//   --cuadrado → versión 1080×1080 para el feed (reel_<slug>_1x1.mp4), con la misma voz y tiempos.
// Vertical: lo importante va entre y≈250 y y≈1450 (zona segura de Reels/Stories: arriba el perfil, abajo el texto y el botón).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const slug = process.argv[2];
const Q = process.argv.includes('--cuadrado');
const ALTO = Q ? 1080 : 1920;
if (!slug) { console.error('Uso: node scripts/guias/reel.js <slug>'); process.exit(1); }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const raiz = path.join(__dirname, '../../guias-privadas');
const sal = path.join(raiz, 'salida', slug);
// --variante <nombre>: otra versión (ángulo) en reel/<nombre>/reel.json; la música se toma de reel/ si no tiene propia
const vi = process.argv.indexOf('--variante');
const VAR = vi > -1 ? process.argv[vi + 1] : '';
const dir = path.join(sal, 'reel', VAR);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8'));
const guia = JSON.parse(fs.readFileSync(path.join(raiz, `${slug}.json`), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
const img = (n) => ['png', 'jpg'].map((e) => path.join(raiz, 'img', slug, `ficha_${n}.${e}`)).find((f) => fs.existsSync(f));
const pag = (n) => path.join(sal, `pagina_${String(n).padStart(2, '0')}.png`);
const url = (f) => `file://${f}`;
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:${ALTO}px;overflow:hidden;font-family:'Avenir Next',Arial,sans-serif}
.cond{font-family:'Avenir Next Condensed','Avenir Next',sans-serif;font-weight:800;text-transform:uppercase;letter-spacing:-.5px}
.fondo{position:absolute;inset:0;background:linear-gradient(170deg,#0f2a4a 0%,#13355c 55%,#0f6e63 130%)}
.marca{position:absolute;left:0;right:0;bottom:${Q ? 26 : 70}px;text-align:center;color:#9fe3d6;font-size:30px;font-weight:600;letter-spacing:1px}
.chip{display:inline-block;background:#fbbf24;color:#13355c;font-weight:800;font-size:38px;border-radius:16px;padding:12px 28px}
.tit{color:#fff;font-size:92px;line-height:.98;text-align:center}
.sub{color:#d8f3ee;font-size:44px;text-align:center;line-height:1.25;margin-top:18px}
.hoja{position:absolute;left:50%;transform:translateX(-50%);width:1000px;border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.45);background:#fff}
`;

// ---------------------------------------------------------------------------- libro 3D animado (cuadro a cuadro)
// { tipo: 'libro', chip, texto, portada: 1, abre: 'Mira' (palabra de la voz) | abreEn: s, pliegos: [[4,5],[12,13]] }
// El libro entra cerrado en 3/4, se gira, se abre la tapa (pliego 1) y, si hay pliego 2, pasa una hoja.
const clamp = (x) => Math.max(0, Math.min(1, x));
const suave = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const salida3 = (x) => 1 - Math.pow(1 - clamp(x), 3);
const tramo = (t, a, b) => clamp((t - a) / (b - a));

function libroHTML(e, t, L) {
  const W = Q ? 340 : (e.ancho || 520), H = Math.round(W * 1584 / 1224), G = 26; // página, grosor del bloque
  const A = e._abre;
  const pIn = salida3(tramo(t, 0, 0.55));
  const pAb = suave(tramo(t, A, A + 0.75));
  const p2 = e.pliegos && e.pliegos[1];
  const pHo = p2 ? suave(tramo(t, A + 0.95, A + 1.45)) : 0;
  const idle = tramo(t, 0.5, A);
  const ry = (-32 + 8 * idle) * (1 - pAb), rx = 16 * (1 - pAb) + 4 * pAb, rz = -5 * (1 - pAb);
  const esc_ = (1.28 - 0.28 * pIn) * (1 + 0.05 * tramo(t, A + 0.75, L));
  const sx = -(W / 2) * (1 - pAb), ty = (Q ? -80 : -140) * (1 - pIn);
  const cy = Q ? 600 : (e.centro || 1040);
  const [i1, d1] = e.pliegos[0];
  const brillo = -40 + 180 * tramo(t, 0.55, 1.7);
  const im = (n) => url(pag(n));
  const cara = (n, extra = '') => `<img src="${im(n)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;${extra}">`;
  const lomo = (lado) => `<div style="position:absolute;inset:0;background:linear-gradient(${lado === 'der' ? '90deg' : '270deg'},rgba(0,0,0,.28),rgba(0,0,0,.06) 9%,rgba(0,0,0,0) 16%)"></div>`;
  const cara3 = (x) => `position:absolute;top:0;left:0;width:${W}px;height:${H}px;backface-visibility:hidden;${x}`;
  const bordes = 'background:repeating-linear-gradient(90deg,#f4f1ea 0 2px,#d9d3c6 2px 3px)';
  return `<div class="fondo"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(ellipse 70% 40% at 50% ${cy / ALTO * 100}%,rgba(159,227,214,.28),rgba(0,0,0,0) 70%)"></div>
    <div style="position:absolute;left:60px;right:60px;top:${Q ? 40 : 230}px;text-align:center">
      <div class="chip">${esc(e.chip || 'GUÍA VISUAL')}</div>
      <div class="cond tit" style="font-size:${Q ? 70 : 100}px;margin-top:${Q ? 18 : 30}px">${esc(e.texto || '')}</div></div>
    <div style="position:absolute;left:${540 - 520}px;top:${cy + H / 2 - 10}px;width:1040px;height:120px;opacity:${pIn};
      background:radial-gradient(ellipse 50% 50% at 50% 50%,rgba(0,0,0,.5),rgba(0,0,0,0) 70%)"></div>
    <div style="position:absolute;inset:0;perspective:2400px;perspective-origin:540px ${cy - 200}px">
     <div style="position:absolute;left:540px;top:${cy - H / 2}px;width:0;height:${H}px;transform-style:preserve-3d;opacity:${Math.min(1, pIn * 1.6)};
       transform:translateX(${sx}px) translateY(${ty}px) scale(${esc_}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)">
      <div style="position:absolute;left:-2px;top:-9px;width:${W + 12}px;height:${H + 18}px;background:#0f2a4a;border-radius:2px 12px 12px 2px;transform:translateZ(${-G - 3}px)"></div>
      <div style="position:absolute;left:${W}px;top:0;width:${G}px;height:${H}px;transform-origin:0 0;transform:rotateY(90deg);${bordes}"></div>
      <div style="position:absolute;left:0;top:0;width:${W}px;height:${G}px;transform-origin:0 0;transform:rotateX(-90deg);background:repeating-linear-gradient(0deg,#f4f1ea 0 2px,#d9d3c6 2px 3px)"></div>
      <div style="position:absolute;left:0;top:${H}px;width:${W}px;height:${G}px;transform-origin:0 0;transform:rotateX(-90deg);background:repeating-linear-gradient(0deg,#f4f1ea 0 2px,#d9d3c6 2px 3px)"></div>
      <div style="position:absolute;left:0;top:-9px;width:${G + 6}px;height:${H + 18}px;transform-origin:0 0;transform:translateZ(5px) rotateY(90deg);background:linear-gradient(90deg,#0b2240,#1d4a7a 50%,#0b2240)"></div>
      <div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:#fff">${cara(p2 ? p2[1] : d1)}${lomo('der')}</div>
      ${p2 ? `<div style="position:absolute;left:0;top:0;width:0;height:${H}px;transform-style:preserve-3d;transform:rotateY(${-180 * pHo}deg)">
        <div style="${cara3(`transform:translateZ(1px);background:#fff`)}">${cara(d1)}${lomo('der')}
          <div style="position:absolute;inset:0;background:rgba(0,0,0,${0.35 * Math.sin(Math.PI * pHo)})"></div></div>
        <div style="${cara3(`transform:translateZ(1px) rotateY(180deg);background:#fff`)}">${cara(p2[0])}${lomo('izq')}
          <div style="position:absolute;inset:0;background:rgba(255,255,255,${0.3 * Math.sin(Math.PI * pHo)})"></div></div></div>` : ''}
      <div style="position:absolute;left:0;top:0;width:0;height:${H}px;transform-style:preserve-3d;transform:rotateY(${-180 * pAb}deg)">
        <div style="position:absolute;left:-2px;top:-9px;width:${W + 12}px;height:${H + 18}px;backface-visibility:hidden;transform:translateZ(6px);
          border-radius:2px 12px 12px 2px;overflow:hidden;background:#fff;box-shadow:inset 0 0 0 3px #0f2a4a">
          ${cara(cfg.portadaLibro ?? e.portada ?? 1)}
          <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.35),rgba(255,255,255,.18) 4%,rgba(0,0,0,0) 8%)"></div>
          <div style="position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,0) ${brillo - 12}%,rgba(255,255,255,.45) ${brillo}%,rgba(255,255,255,0) ${brillo + 12}%)"></div>
          <div style="position:absolute;inset:0;background:rgba(0,0,0,${0.3 * Math.sin(Math.PI * pAb)})"></div></div>
        <div style="position:absolute;left:-2px;top:-9px;width:${W + 12}px;height:${H + 18}px;backface-visibility:hidden;transform:translateZ(2px) rotateY(180deg);
          background:#0f2a4a;border-radius:12px 2px 2px 12px"></div>
        <div style="${cara3(`transform:translateZ(1.5px) rotateY(180deg);background:#fff`)}">${cara(i1)}${lomo('izq')}</div>
      </div>
     </div></div>
    <div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
}

function libroCuadros(e, i, L) {
  const d = path.join(tmp, `libro${i}`);
  fs.mkdirSync(d);
  const n = Math.ceil(L * 30) + 2;
  for (let k = 0; k < n; k++) {
    fs.writeFileSync(path.join(d, `f_${String(k).padStart(4, '0')}.html`),
      `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${libroHTML(e, k / 30, L)}</body></html>`);
  }
  // Una sola instancia de Chrome por DevTools (scripts/guias/capturar.js)
  execFileSync('node', [path.join(__dirname, 'capturar.js'), d], { stdio: 'inherit', timeout: 600000, env: { ...process.env, ALTO: String(ALTO) } });
  const faltan = fs.readdirSync(d).filter((f) => /^f_\d+\.html$/.test(f) && !fs.existsSync(path.join(d, f + '.png')));
  if (faltan.length) throw new Error(`Libro: faltan ${faltan.length} cuadros`);
  console.log(`Libro: ${n} cuadros`);
  return { patron: path.join(d, 'f_%04d.html.png'), muestra: path.join(d, `f_${String(Math.round(n * 0.85)).padStart(4, '0')}.html.png`) };
}

// ---------------------------------------------------------------------------- escenas en 1080×1080 (feed)
function cuadrado(e) {
  const marca = `<div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
  if (e.tipo === 'hook') {
    return `<div style="position:absolute;inset:0;background:#fff"></div>
      <img src="${url(img(e.ilustracion || 'portada'))}" style="position:absolute;left:0;top:380px;width:1080px;height:700px;object-fit:cover">
      <div style="position:absolute;left:0;right:0;top:0;height:470px;background:linear-gradient(180deg,#fff 72%,rgba(255,255,255,0))"></div>
      <div style="position:absolute;left:60px;right:60px;top:50px;text-align:center">
        <div class="chip">${esc(e.chip || 'GUÍA VISUAL')}</div>
        <div class="cond" style="color:#13355c;font-size:${e.texto.length > 40 ? 74 : 84}px;line-height:.96;margin-top:22px">${esc(e.texto)}</div></div>`;
  }
  if (e.tipo === 'pagina') {
    return `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:36px;text-align:center"><div class="chip">${esc(e.chip || '')}</div>
      <div class="cond tit" style="margin-top:14px;font-size:${e.texto && e.texto.length > 22 ? 58 : 66}px">${esc(e.texto || '')}</div></div>
      <img class="hoja" src="${url(pag(e.pagina))}" style="top:${e.texto ? 230 : 150}px;width:900px">`;
  }
  if (e.tipo === 'stats') {
    const ilus = (e.ilustraciones || []).map((n) => `<img src="${url(img(n))}" style="width:230px;height:288px;object-fit:cover;border-radius:18px;background:#fff">`).join('');
    return `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:40px;text-align:center">
        <div class="cond" style="color:#fbbf24;font-size:170px;line-height:.9">${esc(e.grande)}</div>
        <div class="cond tit" style="font-size:66px">${esc(e.texto)}</div>
        <div class="sub" style="font-size:36px;margin-top:8px">${esc(e.sub || '')}</div></div>
      <div style="position:absolute;left:0;right:0;top:470px;display:flex;gap:20px;justify-content:center;padding:0 60px">${ilus}</div>${marca}`;
  }
  if (e.tipo === 'detalle') {
    const et = (e.etiquetas || []).map((t) => `<div style="background:${t.c};color:#fff;font-weight:800;font-size:30px;border-radius:12px;padding:8px 18px">${esc(t.t)}</div>`).join('');
    const k = 0.9; // la ventana pasa de 1000 px (vertical) a 900 px
    return `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:40px;text-align:center"><div class="cond tit" style="font-size:62px">${esc(e.texto)}</div></div>
      <div style="position:absolute;left:90px;right:90px;top:160px;height:560px;overflow:hidden;border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.45)">
        <img src="${url(pag(e.pagina))}" style="width:${Math.round((e.zoom || 1450) * k)}px;margin-left:${Math.round((e.x || -220) * k)}px;margin-top:${Math.round((e.y || -520) * k)}px"></div>
      <div style="position:absolute;left:0;right:0;top:745px;display:flex;gap:14px;justify-content:center;flex-wrap:wrap;padding:0 40px">${et}</div>`;
  }
  if (e.tipo === 'cta') {
    return `<div class="fondo"></div>
      <img src="${url(pag(1))}" style="position:absolute;left:70px;top:150px;width:400px;transform:rotate(-4deg);border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.5)">
      <div style="position:absolute;left:500px;right:40px;top:150px;text-align:center">
        ${cfg.antes ? `<div style="color:#9fb3c8;font-size:44px;text-decoration:line-through">${esc(cfg.antes)}</div>` : ''}
        <div class="cond" style="color:#fbbf24;font-size:140px;line-height:1">${esc(cfg.precio)}</div>
        <div class="sub" style="font-size:34px;margin-top:4px">Pago único · PDF al instante</div>
        <div style="margin:30px auto 0;display:inline-flex;align-items:center;gap:14px;background:#25d366;color:#fff;font-weight:800;font-size:36px;border-radius:999px;padding:20px 34px;box-shadow:0 14px 40px rgba(37,211,102,.45)">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.2z"/></svg>
          ${esc(e.boton || 'Escríbenos por WhatsApp')}</div>
        <div class="sub" style="margin-top:24px;font-size:34px">🎁 ${esc(e.texto || 'Te enviamos una muestra gratis')}</div></div>`;
  }
  return '';
}

function escena(e, i) {
  let body = '';
  if (Q && e.tipo !== 'libro') body = cuadrado(e);
  else if (e.tipo === 'hook') {
    body = `<div style="position:absolute;inset:0;background:#fff"></div>
      <img src="${url(img(e.ilustracion || 'portada'))}" style="position:absolute;left:0;top:620px;width:1080px;height:1300px;object-fit:cover">
      <div style="position:absolute;left:0;right:0;top:0;height:740px;background:linear-gradient(180deg,#fff 70%,rgba(255,255,255,0))"></div>
      <div style="position:absolute;left:60px;right:60px;top:250px;text-align:center">
        <div class="chip">${esc(e.chip || 'GUÍA VISUAL')}</div>
        <div class="cond" style="color:#13355c;font-size:104px;line-height:.96;margin-top:34px">${esc(e.texto)}</div></div>`;
  } else if (e.tipo === 'pagina') {
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:240px;text-align:center"><div class="chip">${esc(e.chip || '')}</div>
      <div class="cond tit" style="margin-top:26px;font-size:${e.texto && e.texto.length > 22 ? 78 : 92}px">${esc(e.texto || '')}</div></div>
      <img class="hoja" src="${url(pag(e.pagina))}" style="top:${e.texto ? 600 : 470}px">
      <div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
  } else if (e.tipo === 'stats') {
    const ilus = (e.ilustraciones || []).map((n) => `<img src="${url(img(n))}" style="width:300px;height:375px;object-fit:cover;border-radius:22px;background:#fff">`).join('');
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:250px;text-align:center">
        <div class="cond" style="color:#fbbf24;font-size:230px;line-height:.9">${esc(e.grande)}</div>
        <div class="cond tit" style="font-size:84px">${esc(e.texto)}</div>
        <div class="sub">${esc(e.sub || '')}</div></div>
      <div style="position:absolute;left:0;right:0;top:${(e.top || 1010) + 70}px;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:0 60px">${ilus}</div>
      <div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
  } else if (e.tipo === 'detalle') {
    const et = (e.etiquetas || []).map((t) => `<div style="background:${t.c};color:#fff;font-weight:800;font-size:34px;border-radius:14px;padding:10px 20px;white-space:nowrap">${esc(t.t)}</div>`).join('');
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:240px;text-align:center"><div class="cond tit" style="font-size:84px">${esc(e.texto)}</div></div>
      <div style="position:absolute;left:40px;right:40px;top:${(e.top || 420) + 60}px;height:${(e.alto || 1100) - 60}px;overflow:hidden;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.45)">
        <img src="${url(pag(e.pagina))}" style="width:${e.zoom || 1450}px;margin-left:${e.x || -220}px;margin-top:${e.y || -520}px"></div>
      <div style="position:absolute;left:0;right:0;top:${(e.top || 420) + (e.alto || 1100) + 40}px;display:flex;gap:14px;justify-content:center;flex-wrap:wrap;padding:0 30px">${et}</div>`;
  } else if (e.tipo === 'cta') {
    body = `<div class="fondo"></div>
      <img src="${url(pag(1))}" style="position:absolute;left:50%;transform:translateX(-50%) rotate(-3deg);top:240px;width:560px;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.5)">
      <div style="position:absolute;left:60px;right:60px;top:1000px;text-align:center">
        ${cfg.antes ? `<div style="color:#9fb3c8;font-size:52px;text-decoration:line-through">${esc(cfg.antes)}</div>` : ''}
        <div class="cond" style="color:#fbbf24;font-size:190px;line-height:1">${esc(cfg.precio)}</div>
        <div class="sub" style="font-size:42px;margin-top:6px">Pago único · PDF al instante</div>
        <div style="margin:44px auto 0;display:inline-flex;align-items:center;gap:20px;background:#25d366;color:#fff;font-weight:800;font-size:50px;border-radius:999px;padding:26px 50px;box-shadow:0 14px 40px rgba(37,211,102,.45)">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.2z"/></svg>
          ${esc(e.boton || 'Escríbenos por WhatsApp')}</div>
        <div class="sub" style="margin-top:34px;font-size:46px">🎁 ${esc(e.texto || 'Te enviamos una muestra gratis')}</div></div>`;
  }
  if (e.tipo === 'libro') return libroCuadros(e, i, e.d + T[i]);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;
  const f = path.join(tmp, `e${i}.html`);
  fs.writeFileSync(f, html);
  const out = path.join(tmp, `e${i}.png`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'perfil')}`, '--hide-scrollbars', `--window-size=1080,${ALTO}`,
    '--force-device-scale-factor=1', `--screenshot=${out}`, url(f)], { stdio: 'ignore', timeout: 120000 });
  return out;
}

// ---------------------------------------------------------------------------- tiempos
// Con tiempos.json (scripts/guias/voz.js) cada escena puede empezar en una palabra de la voz: { "desde": "galpón" }
const tiemposF = path.join(dir, 'tiempos.json');
const tiempos = fs.existsSync(tiemposF) ? JSON.parse(fs.readFileSync(tiemposF, 'utf8')) : null;
const norm = (w) => String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]/g, '');
const palabras = tiempos ? tiempos.flatMap((f, k) => f.palabras.map((w) => ({ ...w, frase: k + 1 }))) : [];
const finVoz = tiempos ? tiempos[tiempos.length - 1].fin : 0;
const escenas = cfg.escenas;
if (tiempos) {
  let desdeIdx = 0;
  const ini = escenas.map((e, i) => {
    if (i === 0) return 0;
    if (e.en != null) return e.en;
    if (!e.desde) return null;
    const k = palabras.findIndex((w, j) => j >= desdeIdx && norm(w.p) === norm(e.desde));
    if (k < 0) throw new Error(`No encuentro la palabra "${e.desde}" en la voz`);
    desdeIdx = k + 1;
    return Math.max(0, palabras[k].ini - (e.antes ?? 0.12));
  });
  const fin = finVoz + (cfg.cola ?? 1.6);
  escenas.forEach((e, i) => {
    const sig = ini.slice(i + 1).find((x) => x != null);
    if (ini[i] == null) throw new Error(`La escena ${i + 1} necesita "desde" o "en"`);
    e.d = +((sig ?? fin) - ini[i]).toFixed(3);
    e._ini = ini[i];
  });
}
// Libro: momento (dentro de la escena) en que se abre la tapa
escenas.forEach((e) => {
  if (e.tipo !== 'libro') return;
  const w = e.abre && palabras.find((x) => x.ini >= (e._ini || 0) && norm(x.p) === norm(e.abre));
  e._abre = e.abreEn ?? (w ? w.ini - (e._ini || 0) - 0.05 : 1.6);
});
const transicion = (a, b) => (a.tipo === 'pagina' && b.tipo === 'pagina' ? ['slideleft', 0.22] : b.tipo === 'cta' ? ['zoomin', 0.35] : ['fadeblack', 0.18]);
const T = escenas.map((e, i) => (i < escenas.length - 1 ? transicion(e, escenas[i + 1])[1] : 0));

const pngs = escenas.map(escena);
const total = escenas.reduce((n, e) => n + e.d, 0);

// ---------------------------------------------------------------------------- subtítulos palabra por palabra
// Bloques de hasta 3 palabras; la palabra que suena va en amarillo y entra con un pequeño "pop".
// Se escriben todos los HTML y luego se capturan de una vez (capturar.js, fondo transparente)
const dirSubs = path.join(tmp, 'subs');
let nCap = 0;
function capturar(html) {
  fs.mkdirSync(dirSubs, { recursive: true });
  const f = path.join(dirSubs, `f_${String(nCap++).padStart(4, '0')}.html`);
  fs.writeFileSync(f, html);
  return f + '.png';
}
function subtitulo(bloque, activa, escala) {
  const ws = bloque.map((w, i) => `<span style="color:${i === activa ? '#fbbf24' : '#fff'};display:inline-block;transform:scale(${i === activa ? escala : 1});margin:0 18px">${esc(w.p.replace(/[,.:;]$/, ''))}</span>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:1080px;height:${ALTO}px;background:transparent;overflow:hidden}
  .s{position:absolute;left:40px;right:40px;top:${Q ? (cfg.subYCuadrado || 880) : (cfg.subY || 1490)}px;text-align:center;font-family:'Avenir Next Condensed','Avenir Next',sans-serif;font-weight:800;
  font-size:${Q ? 64 : 86}px;line-height:1.05;text-transform:uppercase;letter-spacing:-.5px;
  -webkit-text-stroke:5px #0b1d33;paint-order:stroke fill;text-shadow:0 8px 24px rgba(0,0,0,.55)}
  .s b{display:inline-block;background:rgba(11,29,51,.78);border-radius:28px;padding:14px 22px 18px}</style></head><body><div class="s"><b>${ws}</b></div></body></html>`;
}
let pistaSub = null;
if (tiempos && cfg.subtitulos !== false) {
  const sin = new Set(cfg.sinSubtitulo || []);
  const bloques = [];
  for (const f of tiempos) {
    const ws = palabras.filter((w) => w.frase === tiempos.indexOf(f) + 1);
    if (sin.has(tiempos.indexOf(f) + 1)) continue;
    let b = [];
    ws.forEach((w, i) => {
      b.push(w);
      if (b.length === 3 || /[,.:;?!]$/.test(w.p) || i === ws.length - 1) { bloques.push(b); b = []; }
    });
  }
  const vacio = capturar('<!DOCTYPE html><html><body style="margin:0;background:transparent"></body></html>');
  const lista = [];
  let t = 0, n = 0;
  const POP = 0.09;
  // En la escena final (precio y botón) no van subtítulos: el texto ya está en pantalla
  const iniCta = (escenas.find((e) => e.tipo === 'cta') || {})._ini ?? Infinity;
  for (const b of bloques) {
    if (b[0].ini >= iniCta - 0.2) continue;
    if (b[0].ini > t + 0.01) { lista.push([vacio, b[0].ini - t]); t = b[0].ini; }
    b.forEach((w, i) => {
      const finW = i < b.length - 1 ? b[i + 1].ini : w.fin;
      const d = Math.max(0.05, finW - t);
      const pop = (n++, capturar(subtitulo(b, i, 1.14)));
      const fijo = (n++, capturar(subtitulo(b, i, 1)));
      lista.push([pop, Math.min(POP, d / 2)], [fijo, d - Math.min(POP, d / 2)]);
      t = finW;
    });
  }
  if (total > t) lista.push([vacio, total - t]);
  execFileSync('node', [path.join(__dirname, 'capturar.js'), dirSubs], { stdio: 'ignore', timeout: 600000, env: { ...process.env, TRANSPARENTE: '1', ALTO: String(ALTO) } });
  const txt = lista.map(([f, d]) => `file '${f}'\nduration ${d.toFixed(3)}`).join('\n') + `\nfile '${lista[lista.length - 1][0]}'\n`;
  fs.writeFileSync(path.join(tmp, 'subs.txt'), txt);
  pistaSub = path.join(tmp, 'subs.mov');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'subs.txt'), '-vf', 'fps=30,format=rgba',
    '-c:v', 'png', '-t', total.toFixed(3), pistaSub]);
  console.log(`Subtítulos: ${bloques.length} bloques, ${n} imágenes`);
}

// ---------------------------------------------------------------------------- efecto de sonido de paso de hoja
const whoosh = path.join(tmp, 'whoosh.wav');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=0.38:amplitude=0.9:sample_rate=44100',
  '-af', 'highpass=f=700,lowpass=f=5200,afade=t=in:d=0.12,afade=t=out:st=0.16:d=0.22,volume=0.55', '-ac', '2', whoosh]);

// ---------------------------------------------------------------------------- video
// Movimiento por escena: punch (entra con zoom y se asienta), rapido (zoom-in marcado), suave (zoom-in leve)
const args = ['-y', '-loglevel', 'error'];
escenas.forEach((e, i) => (e.tipo === 'libro' ? args.push('-framerate', '30', '-t', (e.d + T[i]).toFixed(3), '-i', pngs[i].patron)
  : args.push('-loop', '1', '-t', (e.d + T[i]).toFixed(3), '-i', pngs[i])));
const iVoz = escenas.length;
args.push('-i', path.join(dir, 'voz_norm.wav'));
const musF = [path.join(dir, cfg.musica || 'musica.mp3'), path.join(sal, 'reel', cfg.musica || 'musica.mp3')].find((f) => fs.existsSync(f));
const iMus = musF ? iVoz + 1 : null;
if (iMus) args.push('-i', musF);
const iWh = iVoz + (iMus ? 2 : 1);
args.push('-i', whoosh);
const iSub = pistaSub ? iWh + 1 : null;
if (pistaSub) args.push('-i', pistaSub);

const f = escenas.map((e, i) => {
  const L = (e.d + T[i]).toFixed(3);
  const mov = e.mov || (e.tipo === 'hook' ? 'punch' : e.tipo === 'pagina' ? 'rapido' : e.tipo === 'cta' ? 'punch' : 'suave');
  const z = e.tipo === 'libro' ? '1' : mov === 'punch' ? `if(lt(t,0.4),1.1-0.1*t/0.4,1+0.035*(t-0.4)/${L})` : mov === 'rapido' ? `1+0.13*t/${L}` : `1+0.06*t/${L}`;
  return `[${i}:v]scale=w='trunc(1080*(${z})/2)*2':h=-2:eval=frame,crop=1080:${ALTO},fps=30,format=yuv420p,setsar=1[v${i}]`;
});
let prev = 'v0', acum = 0;
const cortes = [];
escenas.slice(1).forEach((e, k) => {
  acum += escenas[k].d;
  const [tr, d] = transicion(escenas[k], e);
  f.push(`[${prev}][v${k + 1}]xfade=transition=${tr}:duration=${d}:offset=${acum.toFixed(3)}[x${k + 1}]`);
  prev = `x${k + 1}`;
  cortes.push(acum);
});
if (iSub) { f.push(`[${prev}][${iSub}:v]overlay=0:0:format=auto[vs]`); prev = 'vs'; }
// Audio: voz + música (baja cuando habla la voz) + whoosh en cada corte
f.push(`[${iVoz}:a]aresample=44100,aformat=channel_layouts=stereo,apad,atrim=0:${total.toFixed(3)},asplit=2[voz][vozsc]`);
const mezcla = ['[voz]'];
if (iMus) {
  f.push(`[${iMus}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${total.toFixed(3)},volume=${cfg.volMusica || 0.32}[mus0]`);
  f.push(`[mus0][vozsc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[mus]`);
  mezcla.push('[mus]');
}
const wh = cortes.filter((c, k) => escenas[k + 1].tipo === 'pagina' || escenas[k + 1].tipo === 'cta');
escenas.forEach((e) => { if (e.tipo === 'libro') { wh.push((e._ini || 0) + e._abre + 0.2); if (e.pliegos && e.pliegos[1]) wh.push((e._ini || 0) + e._abre + 1.1); } });
if (wh.length) {
  f.push(`[${iWh}:a]asplit=${wh.length}${wh.map((_, k) => `[w${k}]`).join('')}`);
  wh.forEach((c, k) => { f.push(`[w${k}]adelay=${Math.round((c - 0.12) * 1000)}|${Math.round((c - 0.12) * 1000)}[wd${k}]`); mezcla.push(`[wd${k}]`); });
}
f.push(`${mezcla.join('')}amix=inputs=${mezcla.length}:normalize=0:duration=first,afade=t=out:st=${(total - 0.7).toFixed(3)}:d=0.7,alimiter=limit=0.95[a]`);
const salida = path.join(dir, `reel_${slug}${VAR ? '_' + VAR : ''}${Q ? '_1x1' : ''}.mp4`);
args.push('-filter_complex', f.join(';'), '-map', `[${prev}]`, '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', total.toFixed(3), salida);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
pngs.forEach((p, i) => fs.copyFileSync(p.muestra || p, path.join(dir, `escena_${String(i + 1).padStart(2, '0')}${Q ? '_1x1' : ''}.png`)));
console.log(`Reel: ${salida} (${total.toFixed(1)} s, ${escenas.length} escenas)`);
