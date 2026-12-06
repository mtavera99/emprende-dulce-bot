// Reel vertical (1080×1920) de una guía: hook → portada → hojear fichas → detalle → precio y WhatsApp.
//   node scripts/guias/reel.js <slug>
// Lee guias-privadas/salida/<slug>/reel/reel.json y la voz (voz_norm.wav) de esa carpeta; usa las páginas
// pagina_XX.png ya construidas (construir.js --png …) y las ilustraciones de img/<slug>/.
// reel.json = { escenas: [{ tipo: 'hook'|'pagina'|'stats'|'detalle'|'cta', d: segundos, ... }], marca, precio, antes }
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const slug = process.argv[2];
if (!slug) { console.error('Uso: node scripts/guias/reel.js <slug>'); process.exit(1); }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const raiz = path.join(__dirname, '../../guias-privadas');
const sal = path.join(raiz, 'salida', slug);
const dir = path.join(sal, 'reel');
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8'));
const guia = JSON.parse(fs.readFileSync(path.join(raiz, `${slug}.json`), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
const img = (n) => ['png', 'jpg'].map((e) => path.join(raiz, 'img', slug, `ficha_${n}.${e}`)).find((f) => fs.existsSync(f));
const pag = (n) => path.join(sal, `pagina_${String(n).padStart(2, '0')}.png`);
const url = (f) => `file://${f}`;
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;font-family:'Avenir Next',Arial,sans-serif}
.cond{font-family:'Avenir Next Condensed','Avenir Next',sans-serif;font-weight:800;text-transform:uppercase;letter-spacing:-.5px}
.fondo{position:absolute;inset:0;background:linear-gradient(170deg,#0f2a4a 0%,#13355c 55%,#0f6e63 130%)}
.marca{position:absolute;left:0;right:0;bottom:70px;text-align:center;color:#9fe3d6;font-size:30px;font-weight:600;letter-spacing:1px}
.chip{display:inline-block;background:#fbbf24;color:#13355c;font-weight:800;font-size:38px;border-radius:16px;padding:12px 28px}
.tit{color:#fff;font-size:92px;line-height:.98;text-align:center}
.sub{color:#d8f3ee;font-size:44px;text-align:center;line-height:1.25;margin-top:18px}
.hoja{position:absolute;left:50%;transform:translateX(-50%);width:1000px;border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.45);background:#fff}
`;

function escena(e, i) {
  let body = '';
  if (e.tipo === 'hook') {
    body = `<div style="position:absolute;inset:0;background:#fff"></div>
      <img src="${url(img(e.ilustracion || 'portada'))}" style="position:absolute;left:0;top:520px;width:1080px;height:1350px;object-fit:cover">
      <div style="position:absolute;left:0;right:0;top:0;height:640px;background:linear-gradient(180deg,#fff 70%,rgba(255,255,255,0))"></div>
      <div style="position:absolute;left:60px;right:60px;top:150px;text-align:center">
        <div class="chip">${esc(e.chip || 'GUÍA VISUAL')}</div>
        <div class="cond" style="color:#13355c;font-size:104px;line-height:.96;margin-top:34px">${esc(e.texto)}</div></div>`;
  } else if (e.tipo === 'pagina') {
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:120px;text-align:center"><div class="chip">${esc(e.chip || '')}</div>
      <div class="cond tit" style="margin-top:26px;font-size:${e.texto && e.texto.length > 22 ? 78 : 92}px">${esc(e.texto || '')}</div></div>
      <img class="hoja" src="${url(pag(e.pagina))}" style="top:${e.texto ? 500 : 360}px">
      <div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
  } else if (e.tipo === 'stats') {
    const ilus = (e.ilustraciones || []).map((n) => `<img src="${url(img(n))}" style="width:300px;height:375px;object-fit:cover;border-radius:22px;background:#fff">`).join('');
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:170px;text-align:center">
        <div class="cond" style="color:#fbbf24;font-size:230px;line-height:.9">${esc(e.grande)}</div>
        <div class="cond tit" style="font-size:84px">${esc(e.texto)}</div>
        <div class="sub">${esc(e.sub || '')}</div></div>
      <div style="position:absolute;left:0;right:0;top:${e.top || 1010}px;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:0 60px">${ilus}</div>
      <div class="marca">${esc(cfg.marca || guia.marca || '')}</div>`;
  } else if (e.tipo === 'detalle') {
    const et = (e.etiquetas || []).map((t) => `<div style="background:${t.c};color:#fff;font-weight:800;font-size:40px;border-radius:14px;padding:12px 24px">${esc(t.t)}</div>`).join('');
    body = `<div class="fondo"></div>
      <div style="position:absolute;left:60px;right:60px;top:120px;text-align:center"><div class="cond tit" style="font-size:84px">${esc(e.texto)}</div></div>
      <div style="position:absolute;left:40px;right:40px;top:${e.top || 420}px;height:${e.alto || 1100}px;overflow:hidden;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.45)">
        <img src="${url(pag(e.pagina))}" style="width:${e.zoom || 1450}px;margin-left:${e.x || -220}px;margin-top:${e.y || -520}px"></div>
      <div style="position:absolute;left:0;right:0;top:${(e.top || 420) + (e.alto || 1100) + 50}px;display:flex;gap:18px;justify-content:center;flex-wrap:wrap;padding:0 40px">${et}</div>`;
  } else if (e.tipo === 'cta') {
    body = `<div class="fondo"></div>
      <img src="${url(pag(1))}" style="position:absolute;left:50%;transform:translateX(-50%) rotate(-3deg);top:150px;width:640px;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.5)">
      <div style="position:absolute;left:60px;right:60px;top:1040px;text-align:center">
        ${cfg.antes ? `<div style="color:#9fb3c8;font-size:52px;text-decoration:line-through">${esc(cfg.antes)}</div>` : ''}
        <div class="cond" style="color:#fbbf24;font-size:190px;line-height:1">${esc(cfg.precio)}</div>
        <div class="sub" style="font-size:42px;margin-top:6px">Pago único · PDF al instante</div>
        <div style="margin:44px auto 0;display:inline-flex;align-items:center;gap:20px;background:#25d366;color:#fff;font-weight:800;font-size:50px;border-radius:999px;padding:26px 50px;box-shadow:0 14px 40px rgba(37,211,102,.45)">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.2z"/></svg>
          ${esc(e.boton || 'Escríbenos por WhatsApp')}</div>
        <div class="sub" style="margin-top:34px;font-size:46px">🎁 ${esc(e.texto || 'Te enviamos una muestra gratis')}</div></div>`;
  }
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;
  const f = path.join(tmp, `e${i}.html`);
  fs.writeFileSync(f, html);
  const out = path.join(tmp, `e${i}.png`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'perfil')}`, '--hide-scrollbars', '--window-size=1080,1920',
    '--force-device-scale-factor=1', `--screenshot=${out}`, url(f)], { stdio: 'ignore', timeout: 120000 });
  return out;
}

const T = 0.35; // transición
const esc_ = cfg.escenas;
const pngs = esc_.map(escena);
const args = ['-y', '-loglevel', 'error'];
esc_.forEach((e, i) => {
  const L = e.d + (i < esc_.length - 1 ? T : 0);
  args.push('-loop', '1', '-t', L.toFixed(3), '-i', pngs[i]);
});
args.push('-i', path.join(dir, cfg.voz || 'voz_norm.wav'));
// Zoom lento en cada escena (sin saltos: escala por cuadro y recorte al centro)
const f = esc_.map((e, i) => {
  const L = e.d + (i < esc_.length - 1 ? T : 0);
  const z = e.tipo === 'cta' ? 0.03 : 0.06;
  return `[${i}:v]scale=w='trunc(1080*(1+${z}*t/${L.toFixed(3)})/2)*2':h=-2:eval=frame,crop=1080:1920,fps=30,format=yuv420p,setsar=1[v${i}]`;
});
let prev = 'v0', acum = 0;
esc_.slice(1).forEach((e, k) => {
  acum += esc_[k].d;
  const tr = esc_[k + 1].tipo === 'pagina' && esc_[k].tipo === 'pagina' ? 'slideleft' : 'fade';
  f.push(`[${prev}][v${k + 1}]xfade=transition=${tr}:duration=${T}:offset=${acum.toFixed(3)}[x${k + 1}]`);
  prev = `x${k + 1}`;
});
const total = esc_.reduce((n, e) => n + e.d, 0);
f.push(`[${esc_.length}:a]apad,atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 0.6).toFixed(3)}:d=0.6[a]`);
const salida = path.join(dir, `reel_${slug}.mp4`);
args.push('-filter_complex', f.join(';'), '-map', `[${prev}]`, '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', total.toFixed(3), salida);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
pngs.forEach((p, i) => fs.copyFileSync(p, path.join(dir, `escena_${String(i + 1).padStart(2, '0')}.png`)));
console.log(`Reel: ${salida} (${total.toFixed(1)} s, ${esc_.length} escenas)`);
