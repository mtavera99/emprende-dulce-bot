// Genera las imágenes que el bot envía por WhatsApp para el Kit Visita de Bomberos
// (public/descargas/muestras/img/bomberos_*.jpg) con un negocio de EJEMPLO.
//   CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/bomberos/build_imagenes.js [carpeta_salida]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { PDF } = require('../../src/sanidad/pdf');
const D = require('../../src/bomberos/documentos');
const { validar } = require('../../src/bomberos/datos');

const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PERFIL = fs.mkdtempSync(path.join(os.tmpdir(), 'bo-perfil-'));
process.on('exit', () => fs.rmSync(PERFIL, { recursive: true, force: true }));
const OUT = process.argv[2] || path.join(__dirname, '../../public/descargas/muestras/img');

let ultimo = null;
const orig = PDF.prototype.buffer;
PDF.prototype.buffer = function () { ultimo = this; return orig.call(this); };
const v = validar({ nombre: 'Restaurante Ejemplo', nit: '900123456-7', direccion: 'Calle 10 # 20-30', ciudad: 'Bogotá', tipo: 'restaurante', responsable: 'Ana María Rojas',
  telefono: '3001234567', extintores: 2, area: 90, trabajadores: 6, aforo: 40, puntoEncuentro: 'Parque frente al local', autoriza: true });
if (!v.ok) throw new Error(JSON.stringify(v.errores));
const paginas = (id) => { D.generar(id, 'pdf', v.datos, 'llave'); return ultimo.paginas; };

function captura(nombre, html, w, h) {
  const f = path.join(os.tmpdir(), `bo_${nombre}.html`);
  fs.writeFileSync(f, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:Helvetica,Arial,sans-serif}</style></head><body>${html}</body></html>`);
  const png = path.join(os.tmpdir(), `bo_${nombre}.png`);
  execFileSync(chrome, ['--headless=new', `--user-data-dir=${PERFIL}`, '--no-first-run', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--screenshot=${png}`, `--window-size=${w},${h}`, `file://${f}`], { stdio: 'ignore', timeout: 60000 });
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', png, '--out', path.join(OUT, nombre)], { stdio: 'ignore' });
  console.log('  ✔', path.join(OUT, nombre));
}
function capturaPng(nombre, html, w, h) {
  const f = path.join(os.tmpdir(), `bo_${nombre}.html`);
  fs.writeFileSync(f, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff}</style></head><body>${html}</body></html>`);
  execFileSync(chrome, ['--headless=new', `--user-data-dir=${PERFIL}`, '--no-first-run', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1.5', `--screenshot=${path.join(OUT, nombre)}`, `--window-size=${w},${h}`, `file://${f}`], { stdio: 'ignore', timeout: 60000 });
  console.log('  ✔', nombre);
}
const hoja = (svg, ancho, giro = 0) => `<div style="width:${ancho}px;box-shadow:0 10px 30px rgba(0,0,0,.45);transform:rotate(${giro}deg);background:#fff">${svg.replace('<svg ', `<svg style="width:${ancho}px;height:auto;display:block" `)}</div>`;

// Páginas para los reels de anuncios (guias-privadas/salida/bomberos-ads/pagina_XX.png, 1224×1584):
//   node scripts/bomberos/build_imagenes.js guias-privadas/salida/bomberos-ads reel
if (process.argv[3] === 'reel') {
  const lista = [['plan', 0], ['plan', 1], ['plan', 2], ['plan', 3], ['checklist', 1], ['extintores', 0], ['botiquin', 0], ['brigada', 1], ['evacuacion', 1], ['senales', 0], ['cronograma', 0], ['simulacro', 1], ['numeros', 0], ['senales', 2]];
  lista.forEach(([id, i], k) => {
    const p = paginas(id)[i];
    const vertical = p.h > p.w;
    const html = vertical ? hoja(p.svg(), 816).replace('box-shadow:0 10px 30px rgba(0,0,0,.45);', '')
      : `<div style="width:816px;height:1056px;background:#fff;display:flex;align-items:center;justify-content:center">${hoja(p.svg(), 776).replace('box-shadow:0 10px 30px rgba(0,0,0,.45);', '')}</div>`;
    capturaPng(`pagina_${String(k + 1).padStart(2, '0')}.png`, html, 816, 1056);
  });
  process.exit(0);
}

// Vista de páginas sueltas para revisar (modo revisión: node build_imagenes.js <carpeta> revisar)
if (process.argv[3] === 'revisar') {
  for (const id of ['plan', 'checklist', 'extintores', 'evacuacion', 'senales', 'brigada', 'cronograma']) {
    const ps = paginas(id);
    ps.slice(0, 4).forEach((p, i) => captura(`rev_${id}_${i + 1}.jpg`, hoja(p.svg(), 700), 700, Math.round(700 * p.h / p.w) + 4));
  }
  process.exit(0);
}

const plan = paginas('plan'), check = paginas('checklist'), ext = paginas('extintores'), sen = paginas('senales'), brig = paginas('brigada'), evac = paginas('evacuacion');
captura('bomberos_1_catalogo.jpg', `<div style="background:linear-gradient(160deg,#7f1d1d,#b91c1c);width:1080px;height:1080px;position:relative;color:#fff">
  <div style="padding:46px 56px 0"><div style="font-size:26px;font-weight:700;color:#fecaca;letter-spacing:2px">VISITA DE BOMBEROS · 2026-2027</div>
  <div style="font-size:62px;font-weight:800;line-height:1.05;margin-top:10px">Plan de Emergencias<br>y Contingencias</div>
  <div style="font-size:28px;margin-top:14px;color:#fee2e2">Con el nombre y NIT de tu negocio, listo para imprimir</div></div>
  <div style="position:absolute;left:50px;top:390px">${hoja(plan[0].svg(), 330, -4)}</div>
  <div style="position:absolute;left:340px;top:420px">${hoja(ext[0].svg(), 420, 2)}</div>
  <div style="position:absolute;left:700px;top:400px">${hoja(sen[0].svg(), 330, 5)}</div>
  <div style="position:absolute;left:0;right:0;bottom:0;background:#fff;color:#7f1d1d;padding:22px 56px;font-size:27px;font-weight:700;display:flex;justify-content:space-between">
    <span>Kit Visita $49.900</span><span>Llave en Mano $79.900</span></div>
  <div style="position:absolute;right:56px;top:350px;font-size:18px;color:#fecaca">Documentos de un negocio de ejemplo</div></div>`, 1080, 1080);
captura('bomberos_2_pack.jpg', `<div style="background:#e2e8f0;width:1080px;height:860px;position:relative">
  <div style="position:absolute;left:40px;top:40px">${hoja(check[1].svg(), 520, -2)}</div>
  <div style="position:absolute;left:520px;top:60px">${hoja(brig[1].svg(), 500, 2)}</div>
  <div style="position:absolute;left:40px;bottom:30px;background:#7f1d1d;color:#fff;padding:14px 22px;border-radius:10px;font-size:24px;font-weight:700">Ejemplo: lista de chequeo, plan, brigada y planillas del negocio</div></div>`, 1080, 860);
