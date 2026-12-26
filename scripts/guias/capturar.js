// Captura rápida de muchos HTML a PNG (1080×1920) con una sola instancia de Chrome por DevTools.
//   node scripts/guias/capturar.js <carpeta>   → cada f_XXXX.html queda como f_XXXX.html.png
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const dir = process.argv[2];
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = Number(process.env.ANCHO || 1080), H = Number(process.env.ALTO || 1920);
const archivos = fs.readdirSync(dir).filter((f) => /^f_\d+\.html$/.test(f)).sort();

(async () => {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
  const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${perfil}`, '--remote-debugging-port=0',
    '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    const to = setTimeout(() => rej(new Error('Chrome no abrió DevTools')), 30000);
    ch.stderr.on('data', (d) => { buf += d; const m = buf.match(/ws:\/\/[^\s]+/); if (m) { clearTimeout(to); res(m[0]); } });
  });
  const port = new URL(wsUrl).port;
  const pagina = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pend = new Map();
  const eventos = [];
  ws.addEventListener('message', (m) => {
    const j = JSON.parse(m.data);
    if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } else if (j.method) eventos.forEach((f) => f(j));
  });
  const cmd = (method, params = {}) => new Promise((r) => { const k = ++id; pend.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
  await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  if (process.env.TRANSPARENTE) await cmd('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const f of archivos) {
    const cargada = new Promise((r) => { const fn = (j) => { if (j.method === 'Page.loadEventFired') { eventos.splice(eventos.indexOf(fn), 1); r(); } }; eventos.push(fn); });
    await cmd('Page.navigate', { url: `file://${path.join(dir, f)}` });
    await cargada;
    const r = await cmd('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
    if (!r.result) throw new Error(`Captura falló en ${f}: ${JSON.stringify(r.error)}`);
    fs.writeFileSync(path.join(dir, `${f}.png`), Buffer.from(r.result.data, 'base64'));
  }
  ws.close();
  // Si Chrome ya se cerró solo, el evento 'exit' no vuelve a llegar: no quedarse esperando
  if (ch.exitCode === null && ch.signalCode === null) await new Promise((r) => { ch.once('exit', r); ch.kill(); setTimeout(r, 10000); });
  try { fs.rmSync(perfil, { recursive: true, force: true }); } catch { /* Chrome puede tardar en soltar el perfil */ }
  console.log(`${archivos.length} capturas`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
