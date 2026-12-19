// Publica el reel del día de Novika desde GitHub Actions. Ver README.md. --prueba: revisa todo sin publicar.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const M = path.join(__dirname, "media"), EST = path.join(__dirname, "estado_cola.json"), PUB = process.env.PUB_SIM || path.join(__dirname, "publicar_novika.js");
const PRUEBA = process.argv.includes("--prueba"), PAGE = process.env.META_NOVIKA_PAGE_ID, IG = process.env.META_NOVIKA_IG_ID, TOKEN = (process.env.META_NOVIKA_PAGE_TOKEN || "").trim();
const INTENTOS = 4, ESPERA = Number(process.env.ESPERA_MS || 120000), T0 = Date.now();
const ahora = () => (process.env.SIM ? new Date(new Date(process.env.SIM).getTime() + Date.now() - T0) : new Date());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const limpia = (s) => { s = String(s).split("\n").filter((l) => !/access_token/i.test(l)).join("\n"); return TOKEN ? s.split(TOKEN).join("***") : s; };
const log = (s) => console.log(`[${ahora().toLocaleString("sv-SE")}] ${limpia(s)}`);
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 60);
const texto = (q) => fs.readFileSync(path.join(M, q.caption), "utf8");
// ¿ya está en la red? enlace o null; si no se puede confirmar lanza error (y no se publica)
async function yaEsta(red, cap) {
  if (process.env.PUB_SIM) return null;
  const u = red === "ig" ? `${IG}/media?fields=caption,permalink&limit=20` : `${PAGE}/video_reels?fields=description,id&limit=20`;
  const j = await (await fetch(`https://graph.facebook.com/v21.0/${u}&access_token=${TOKEN}`, { signal: AbortSignal.timeout(30000) })).json();
  if (!Array.isArray(j.data)) throw new Error(`no pude revisar ${red}: ${JSON.stringify(j.error || j).slice(0, 200)}`);
  const m = j.data.find((x) => norm(x.caption || x.description) === norm(cap));
  return m ? m.permalink || `https://www.facebook.com/reel/${m.id}` : null;
}
const corre = (a) => { const r = spawnSync(process.execPath, [PUB, ...a], { encoding: "utf8", timeout: 15 * 60000 }); return { ok: r.status === 0, out: (r.stdout || "") + (r.stderr || "") + (r.error ? r.error.message : "") }; };
async function prueba(cola) {
  let mal = 0;
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) { mal++; log("MAL: falta ffmpeg"); }
  for (const q of cola) try {
    const v = path.join(M, q.video), t = texto(q);
    if (!fs.existsSync(v.replace(".mp4", "_cover.jpg"))) throw new Error("sin portada");
    const r = corre([`--video=${v}`, `--caption-file=${path.join(M, q.caption)}`, "--dry-run"]);
    if (!/DRY RUN OK/.test(r.out)) throw new Error(r.out.slice(-250));
    log(`${q.fecha} OK ${q.video} | publicado: ig=${await yaEsta("ig", t)} fb=${await yaEsta("fb", t)}`);
  } catch (e) { mal++; log(`${q.fecha} MAL ${q.video}: ${e.message}`); }
  try { const s = fs.readFileSync(path.join(M, "caption_sanidad_1.txt"), "utf8"), a = await yaEsta("ig", s), b = await yaEsta("fb", s); if (!a || !b) throw new Error("no detecta Sanidad 1 como publicado"); log(`reconoce lo ya publicado: ${a} ${b}`); } catch (e) { mal++; log("MAL " + e.message); }
  log(mal ? `PRUEBA CON ${mal} ERRORES` : "PRUEBA COMPLETA OK"); process.exitCode = mal ? 1 : 0;
}
async function main() {
  if (!TOKEN) throw new Error("Falta el secreto META_NOVIKA_PAGE_TOKEN en GitHub");
  const cola = JSON.parse(fs.readFileSync(path.join(__dirname, "cola.json"), "utf8"));
  if (PRUEBA) return prueba(cola);
  const est = JSON.parse(fs.readFileSync(EST, "utf8")), guarda = () => fs.writeFileSync(EST, JSON.stringify(est, null, 1) + "\n");
  const hoy = ahora().toLocaleDateString("sv-SE");
  if (Object.values(est).some((e) => e.terminado === hoy)) return log("Ya salió el de hoy.");
  const q = cola.find((x) => x.fecha <= hoy && !(est[x.video] && est[x.video].ig && est[x.video].fb));
  if (!q) return log("Nada para hoy.");
  // GitHub atrasa las corridas: se arranca antes y se espera aquí hasta las 18:00
  const seis = new Date(`${hoy}T18:00:00-05:00`).getTime(), falta = seis - ahora().getTime();
  if (falta > 130 * 60000) return log("Muy temprano.");
  if (ahora().getTime() > seis + 5.5 * 3600000) return log("Muy tarde; sale mañana.");
  if (falta > 0) { log(`Espero ${Math.round(falta / 60000)} min hasta las 6:00 p. m.`); await sleep(falta); }
  const e = (est[q.video] = est[q.video] || {}), cap = texto(q);
  for (const red of ["ig", "fb"]) for (let i = 1; i <= INTENTOS && !e[red]; i++) {
    if (i > 1) await sleep(ESPERA);
    try {
      let link = await yaEsta(red, cap);
      if (!link) { log(`${q.video} → ${red}, intento ${i}`); const r = corre([`--video=${path.join(M, q.video)}`, `--caption-file=${path.join(M, q.caption)}`, `--only=${red}`, "--forzar"]); log(r.out);
        if (r.ok && /PUBLICACIÓN COMPLETA/.test(r.out)) link = (r.out.match(/PUBLICADO: (\S+)/) || [])[1] || "ok"; }
      if (link) { e[red] = link; guarda(); log(`${red} LISTO ${link}`); }
    } catch (x) { log(`${red} ERROR ${x.message}`); }
  }
  if (e.ig && e.fb) e.terminado = hoy; else process.exitCode = 1; // en rojo: GitHub avisa por correo
  guarda();
}
main().catch((e) => { log("ERROR " + e.message); process.exit(1); });
