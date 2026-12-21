// Prueba local del tope diario de descargas por enlace (/d/:token/:id).
//   node scripts/test_tope_descargas.js
// Usa una carpeta de datos temporal; no toca data/ ni el disco de Render.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tope-'));
process.env.PORT = String(39000 + Math.floor(Math.random() * 1000));
process.env.DESCARGA_TOPE_DIA_MB = '3.5';
process.env.DESCARGA_TOPE_ARCHIVO_DIA = '3';
process.env.SEGUIMIENTO_ACTIVO = 'false';
for (const k of ['GEMINI_API_KEY', 'GEMINI_AUDIO_API_KEY', 'OPENAI_API_KEY', 'META_ACCESS_TOKEN', 'META_CAPI_TOKEN', 'META_PHONE_NUMBER_ID']) delete process.env[k];

const G = path.join(process.env.DATA_DIR, 'guias', 'guia-prueba');
fs.mkdirSync(G, { recursive: true });
fs.writeFileSync(path.join(G, 'info.json'), JSON.stringify({ titulo: 'Guía de prueba', precio: 31900, keywords: 'guia de prueba' }));
fs.writeFileSync(path.join(G, 'guia.pdf'), Buffer.alloc(1.2e6, 1));
fs.writeFileSync(path.join(G, 'muestra.pdf'), Buffer.alloc(1e5, 2));

const R = path.join(__dirname, '../src/');
require(R + 'server');
const accesos = require(R + 'accesos');

let fallas = 0, total = 0;
function ok(c, msg) { total++; if (c) console.log('  ✅', msg); else { fallas++; console.log('  ❌', msg); } }
function get(ruta, headers = {}) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: process.env.PORT, path: ruta, headers }, (r) => {
      let n = 0, cuerpo = '';
      r.on('data', (c) => { n += c.length; if (cuerpo.length < 4000) cuerpo += c.toString('latin1'); });
      r.on('end', () => setTimeout(() => res({ status: r.statusCode, n, cuerpo }), 30));
    }).on('error', rej);
  });
}

(async () => {
  await new Promise((r) => setTimeout(r, 300));
  const a = accesos.crear('570000000001', 'guias', 'completo', { guia: 'guia-prueba' });
  const b = accesos.crear('570000000002', 'guias', 'completo', { guia: 'guia-prueba' });

  console.log('Tope de bytes (3,5 MB al día)');
  let r = await get(`/d/${a.token}/guia`);
  ok(r.status === 200 && r.n === 1.2e6, `1ª descarga completa (${r.status}, ${r.n} bytes)`);
  r = await get(`/d/${a.token}/guia`, { Range: 'bytes=600000-' });
  ok(r.status === 206, `reanudar con Range (${r.status})`);
  const pasan10min = (t) => { accesos.estado(t).acceso.dia.ultima = {}; };
  pasan10min(a.token);
  r = await get(`/d/${a.token}/guia`);
  ok(r.status === 200, `2ª descarga (${r.status})`);
  const est = accesos.estado(a.token).acceso;
  ok(est.bytes >= 2.95e6 && est.bytes < 3.1e6, `bytes reales registrados ≈ ${(est.bytes / 1e6).toFixed(2)} MB (la reanudación cuenta solo lo que salió)`);
  ok(est.dia.archivos.guia === 2, `la reanudación no cuenta como otra vez (${est.dia.archivos.guia})`);
  r = await get(`/d/${a.token}/guia`);
  ok(r.status === 429 && /límite de descargas de hoy/.test(Buffer.from(r.cuerpo, 'latin1').toString('utf8')), `3ª descarga frenada por bytes con página amable (${r.status})`);
  ok(accesos.estado(a.token).ok, 'el enlace sigue activo');

  console.log('Tope por archivo (3 veces al día)');
  for (let i = 1; i <= 3; i++) { pasan10min(a.token); r = await get(`/d/${a.token}/muestra`); ok(r.status === 200, `muestra ${i}ª vez (${r.status})`); }
  r = await get(`/d/${a.token}/muestra`);
  ok(r.status === 200 && accesos.estado(a.token).acceso.dia.archivos.muestra === 3, `el visor del celular repite antes de 10 min: no cuenta otra vez (${r.status})`);
  pasan10min(a.token);
  r = await get(`/d/${a.token}/muestra`);
  ok(r.status === 429, `muestra 4ª vez frenada (${r.status})`);

  console.log('Otro enlace no se ve afectado');
  r = await get(`/d/${b.token}/muestra`);
  ok(r.status === 200, `descarga en otro enlace (${r.status})`);

  console.log('Al día siguiente se reinicia');
  const sig = accesos.estado(a.token).acceso;
  sig.dia.fecha = '2000-01-01';
  r = await get(`/d/${a.token}/guia`);
  ok(r.status === 200, `descarga al día siguiente (${r.status})`);
  ok(accesos.estado(a.token).acceso.descargas === 8, `contador de descargas (${accesos.estado(a.token).acceso.descargas})`);

  console.log('Google Drive solo en el tope de un acceso pagado');
  const pa = require(R + 'paginaAcceso');
  const store = require(R + 'store');
  const driveMoldes = store.driveDe('moldes');
  const tieneDrive = (html) => /drive\.google\.com/.test(html);
  ok(!tieneDrive(r.cuerpo) && !pa.driveTope(a), 'guía: sin Drive (vuelve mañana)');
  const m = accesos.crear('570000000003', 'moldes', 'completo');
  const mp = accesos.crear('570000000004', 'moldes', 'prueba');
  ok(!driveMoldes || (tieneDrive(pa.paginaTope('bytes', m)) && pa.driveTope(m) === driveMoldes), 'moldes pagado: la página del tope trae Drive');
  ok(!tieneDrive(pa.paginaTope('bytes', mp)), 'moldes en prueba: sin Drive');
  ok(!tieneDrive(pa.paginaTope('bytes')), 'sin acceso: sin Drive');
  ok(!tieneDrive(pa.paginaTope('bytes', { ...m, activo: false })), 'acceso desactivado: sin Drive');
  ok(!tieneDrive(pa.paginaTope('bytes', accesos.crear('570000000005', 'sanidad', 'completo'))), 'kit sanidad: sin Drive');

  console.log(`\n${total - fallas}/${total} comprobaciones OK`);
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
