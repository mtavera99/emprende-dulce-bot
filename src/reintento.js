// 22-dic: las descargas de Meta (audios y comprobantes) y las llamadas a la IA fallaban por cortes de red de un segundo
// ("fetch failed") y no se repetían. fetch con reintentos cortos ante fallas pasajeras (red, 429, 5xx).
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchReintento(url, opts, pausas = [700, 2000]) {
  for (let i = 0; ; i++) {
    let res = null, err = null;
    try { res = await fetch(url, opts); } catch (e) { err = e; }
    const pasajero = err ? true : res.status === 429 || res.status >= 500;
    if (!pasajero || i >= pausas.length) { if (err) throw err; return res; }
    if (res) { try { await res.arrayBuffer(); } catch (e) { /* se descarta */ } }
    await espera(pausas[i]);
  }
}
module.exports = { fetchReintento };
