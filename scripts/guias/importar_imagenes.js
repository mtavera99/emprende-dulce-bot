// Mueve las ilustraciones descargadas de Gemini (~/Downloads/Gemini_Generated_Image_*) a guias-privadas/img/<slug>/
//   node scripts/guias/importar_imagenes.js <slug> <desde ISO> <n1,n2,n3...>
// Las descargas se ordenan por hora y se asignan, en ese orden, a las fichas indicadas.
const fs = require('fs');
const os = require('os');
const path = require('path');

const [slug, desde, lista] = process.argv.slice(2);
if (!slug || !desde || !lista) { console.error('Uso: node scripts/guias/importar_imagenes.js <slug> <desde ISO> <n1,n2,...>'); process.exit(1); }
const dl = path.join(os.homedir(), 'Downloads');
const t0 = new Date(desde).getTime();
const archivos = fs.readdirSync(dl)
  .filter((f) => /^Gemini_Generated_Image_.*\.(png|jpe?g|webp)$/i.test(f))
  .map((f) => ({ f, t: fs.statSync(path.join(dl, f)).mtimeMs }))
  .filter((x) => x.t >= t0)
  .sort((a, b) => a.t - b.t);
const nums = lista.split(',').map(Number);
const dest = path.join(__dirname, '../../guias-privadas/img', slug);
fs.mkdirSync(dest, { recursive: true });
nums.forEach((n, i) => {
  const a = archivos[i];
  if (!a) return console.log(`ficha ${n}: sin archivo`);
  const ext = path.extname(a.f).toLowerCase().replace('jpeg', 'jpg');
  fs.renameSync(path.join(dl, a.f), path.join(dest, `ficha_${n}${ext}`));
  console.log(`ficha ${n} ← ${a.f}`);
});
if (archivos.length > nums.length) console.log(`Sobran ${archivos.length - nums.length} archivos sin asignar.`);
