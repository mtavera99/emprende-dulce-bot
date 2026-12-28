// 27-dic: cada mensaje reescribía conversations.json completo (~23 MB) y el bot se quedaba congelado un momento: el panel
// tardaba en abrir y las respuestas salían más lentas. Ahora cada cambio agrega al diario solo ese chat (o ese cliente),
// y el archivo grande se rehace de vez en cuando, por pedazos, sin frenar nada.
//   archivo.json           foto completa
//   archivo.json.diario    cambios desde la foto, una línea por cambio: {"k":"57300…","v":{…}} (gana la última)
//   archivo.json.diario.1  cambios que están entrando a una foto en curso (se borra cuando la foto queda lista)
// Al prender: foto + diario.1 + diario. Si el proceso muere de golpe no se pierde nada de lo ya anotado.
const fs = require('fs');

const MAX_DIARIO = 8 * 1024 * 1024;
const CADA_MS = 10 * 60 * 1000;
const POR_PEDAZO = 150;

function abrir(archivo, datos) {
  const D = `${archivo}.diario`, D1 = `${D}.1`, TMP = `${archivo}.tmp`;
  let bytes = 0, rehaciendo = null, avisado = 0;
  const falla = (que, e) => { if (Date.now() - avisado > 30000) { avisado = Date.now(); console.error(`[DISCO] ${que}:`, e.message); } };

  function aplicar(f) {
    if (!fs.existsSync(f)) return 0;
    let n = 0;
    for (const linea of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!linea) continue;
      try { const { k, v } = JSON.parse(linea); if (k) { datos[k] = v; n += 1; } } catch (e) { /* última línea a medias por un corte */ }
    }
    return n;
  }
  try {
    const n = aplicar(D1) + aplicar(D);
    if (n) console.log(`[DISCO] ${n} cambios del diario recuperados`);
    bytes = fs.existsSync(D) ? fs.statSync(D).size : 0;
    // Un corte pudo dejar la última línea a medias: la siguiente empieza en renglón nuevo
    if (bytes) fs.appendFileSync(D, '\n');
  } catch (e) { falla('No se leyó el diario', e); }

  function guardar(k) {
    if (!k || datos[k] === undefined) return;
    const linea = JSON.stringify({ k, v: datos[k] }) + '\n';
    try { fs.appendFileSync(D, linea); bytes += Buffer.byteLength(linea); } catch (e) { falla('No se pudo guardar', e); }
    if (bytes > MAX_DIARIO) rehacer();
  }

  function rotar() {
    if (!fs.existsSync(D)) return;
    if (fs.existsSync(D1)) { fs.appendFileSync(D1, fs.readFileSync(D)); fs.unlinkSync(D); } else fs.renameSync(D, D1);
    bytes = 0;
  }

  // Foto nueva por pedazos: entre uno y otro el bot sigue atendiendo
  function rehacer() {
    if (rehaciendo) return rehaciendo;
    rehaciendo = (async () => {
      let fh = null;
      try {
        rotar();
        fh = await fs.promises.open(TMP, 'w');
        const claves = Object.keys(datos);
        await fh.write('{');
        for (let i = 0; i < claves.length; i += POR_PEDAZO) {
          const partes = [];
          for (const k of claves.slice(i, i + POR_PEDAZO)) if (datos[k] !== undefined) partes.push(`${JSON.stringify(k)}:${JSON.stringify(datos[k])}`);
          if (partes.length) await fh.write((i ? ',\n' : '\n') + partes.join(',\n'));
          await new Promise((r) => setImmediate(r));
        }
        await fh.write('\n}');
        await fh.sync();
        await fh.close(); fh = null;
        await fs.promises.rename(TMP, archivo);
        await fs.promises.unlink(D1).catch(() => {});
      } catch (e) {
        falla('No se pudo rehacer el archivo (los cambios siguen en el diario)', e);
        if (fh) await fh.close().catch(() => {});
      } finally { rehaciendo = null; }
    })();
    return rehaciendo;
  }

  // Al apagarse: todo queda en la foto (si algo falla, el diario sigue ahí)
  function cerrar() {
    if (!bytes && !fs.existsSync(D1)) return;
    try {
      const tmp = `${archivo}.fin.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(datos));
      fs.renameSync(tmp, archivo);
      for (const f of [D1, D]) if (fs.existsSync(f)) fs.unlinkSync(f);
      bytes = 0;
    } catch (e) { if (e.code !== 'ENOENT') falla('No se guardó al apagar (los cambios siguen en el diario)', e); }
  }

  const t = setInterval(() => { if (bytes) rehacer(); }, CADA_MS);
  if (t.unref) t.unref();
  process.on('exit', cerrar);
  return { guardar, rehacer, cerrar };
}

module.exports = { abrir };
