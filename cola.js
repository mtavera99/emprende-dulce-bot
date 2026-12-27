// Publica los reels de Novika desde GitHub Actions: 2 al día, uno por franja (campo "hora" de cola.json; sin él, 18:30). Ver README.md. --prueba: revisa todo sin publicar.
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
    log(`${q.fecha || "relleno"} OK ${q.video} | publicado: ig=${await yaEsta("ig", t)} fb=${await yaEsta("fb", t)}`);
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
  // Una franja = 1 video. GitHub atrasa las corridas 3-5 h: se arranca muy temprano y se espera aquí hasta la hora.
  const horaDe = (q) => q.hora || "18:30", cuando = (h) => new Date(`${hoy}T${h}:00-05:00`).getTime(), ya = ahora().getTime();
  const franjas = hoy < "2026-12-28" ? ["18:30"] : ["12:00", "18:30"], VENTANA = { "12:00": 3, "18:30": 5 }; // horas de atraso toleradas
  const hechas = Object.values(est).filter((e) => e.terminado === hoy).map((e) => e.franja || "18:30");
  const h = franjas.find((f) => !hechas.includes(f) && ya <= cuando(f) + VENTANA[f] * 3600000);
  if (!h) return log("Ya salieron los de hoy (o se pasó la hora).");
  const falta1 = (x) => !(est[x.video] && est[x.video].ig && est[x.video].fb), lista = cola.filter((x) => !x.relleno && x.fecha <= hoy && falta1(x));
  // relleno: sale solo si no hay video nuevo para la franja
  const q = lista.find((x) => x.fecha < hoy || horaDe(x) <= h) || cola.find((x) => x.relleno && falta1(x));
  if (!q) return log("Nada para esta franja.");
  const ultimo = Math.max(0, ...Object.values(est).map((e) => e.ts || 0)); // nunca dos en menos de 3 h
  const falta = Math.max(cuando(h), ultimo + 3 * 3600000) - ya;
  if (falta > 5.4 * 3600000) return log("Muy temprano.");
  if (falta > 0) { log(`Espero ${Math.round(falta / 60000)} min hasta las ${h}.`); await sleep(process.env.SIM ? 5 : falta); }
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
  if (e.ig && e.fb) { e.terminado = hoy; e.franja = h; e.ts = ahora().getTime(); } else process.exitCode = 1; // en rojo: GitHub avisa por correo
  guarda();
}
main().catch((e) => { log("ERROR " + e.message); process.exit(1); });
