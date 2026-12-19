#!/usr/bin/env node
/**
 * Publicador de Reels — NOVIKA (copia adaptada de impermeables/reels/publicar_reel.js; fuera de Git)
 * ============================================================================
 * Sube el archivo .mp4 directo desde local usando la API oficial de Meta
 * (Resumable Upload vía rupload.facebook.com, sin necesidad de hosting externo).
 *
 * Uso:
 *   node publicar_reel.js --check
 *   node publicar_reel.js --video=renders/reel.mp4 --caption="Texto..."
 *   node publicar_reel.js --video=renders/reel.mp4 --caption-file=caption.txt [--only=ig|fb] [--dry-run]
 *
 * Requisitos en .env:
 *   META_PUBLISH_TOKEN (o META_ADS_TOKEN) con permisos:
 *     - pages_show_list, pages_read_engagement, pages_manage_posts
 *     - instagram_basic, instagram_content_publish
 */
const fs = require("fs");
const path = require("path");

const GRAPH_VER = "v21.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VER}`;
const BASE = __dirname;
const ENV_PATH = path.resolve(BASE, "..", "..", ".env"); // .env de lowticket-bot
const HISTORIAL_PATH = path.join(BASE, "historial_publicaciones.json");
const TARGET_PAGE_NAME = "Novika";

function readEnv(name) {
  if (process.env[name]) return process.env[name].trim();
  if (!fs.existsSync(ENV_PATH)) return "";
  const m = fs.readFileSync(ENV_PATH, "utf8").match(new RegExp(`^${name}=(.+)$`, "m"));
  return m ? m[1].trim() : "";
}

function parseArgs(argv) {
  const args = {};
  for (const a of argv.slice(2)) {
    if (a.startsWith("--")) {
      const idx = a.indexOf("=");
      if (idx === -1) args[a.slice(2)] = true;
      else args[a.slice(2, idx)] = a.slice(idx + 1);
    }
  }
  return args;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function graphJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  if (!res.ok || json.error) {
    const msg = json.error ? `${json.error.message} (code ${json.error.code})` : text.slice(0, 300);
    throw new Error(`Meta Graph API error: ${msg}`);
  }
  return json;
}

async function resolveContext(token) {
  const pageId = readEnv("META_NOVIKA_PAGE_ID"), igId = readEnv("META_NOVIKA_IG_ID");
  const page = await graphJson(`${GRAPH_BASE}/${pageId}?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(token)}`);
  page.access_token = token;
  let ig = page.instagram_business_account || null;
  if (ig && igId && ig.id !== igId) throw new Error(`La cuenta IG vinculada (${ig.id}) no es META_NOVIKA_IG_ID`);
  let granted = [], missing = [];
  try {
    const dbg = await graphJson(`${GRAPH_BASE}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`);
    granted = (dbg.data && dbg.data.scopes) || [];
    missing = ["pages_manage_posts", "instagram_basic", "instagram_content_publish"].filter((p) => !granted.includes(p));
    page._tokenInfo = { type: dbg.data && dbg.data.type, valid: dbg.data && dbg.data.is_valid, expires: dbg.data && dbg.data.expires_at };
  } catch (e) { page._tokenInfo = { aviso: "debug_token no disponible: " + e.message.slice(0, 80) }; }
  return { granted, missing, page, ig };
}

// Portada: se sube como foto NO publicada a la página FB para obtener una URL pública (fbcdn) que IG acepta como cover_url
async function uploadCoverForUrl({ pageId, pageToken, coverPath }) {
  const fd = new FormData();
  fd.append("source", new Blob([fs.readFileSync(coverPath)], { type: "image/jpeg" }), path.basename(coverPath));
  fd.append("published", "false");
  fd.append("access_token", pageToken);
  const up = await graphJson(`${GRAPH_BASE}/${pageId}/photos`, { method: "POST", body: fd });
  const info = await graphJson(`${GRAPH_BASE}/${up.id}?fields=images&access_token=${encodeURIComponent(pageToken)}`);
  const imgs = (info.images || []).sort((a, b) => b.width - a.width);
  return imgs.length ? imgs[0].source : null;
}

async function setFacebookThumbnail({ videoId, pageToken, coverPath }) {
  const fd = new FormData();
  fd.append("source", new Blob([fs.readFileSync(coverPath)], { type: "image/jpeg" }), path.basename(coverPath));
  fd.append("is_preferred", "true");
  fd.append("access_token", pageToken);
  return graphJson(`${GRAPH_BASE}/${videoId}/thumbnails`, { method: "POST", body: fd });
}

async function publishInstagramReel({ igId, token, videoPath, caption, coverUrl, thumbOffset }) {
  const stat = fs.statSync(videoPath);
  const fileBuf = fs.readFileSync(videoPath);

  // rupload de IG devuelve ProcessingFailedError al azar (el mismo archivo pasa en otro intento):
  // se reintenta con un contenedor nuevo cada vez.
  const MAX_TRIES = 8;
  let containerId;
  for (let attempt = 1; ; attempt++) {
    console.log(`  [IG] 1/3 Creando contenedor resumable de Reel... (intento ${attempt}/${MAX_TRIES})`);
    const createParams = new URLSearchParams({
      media_type: "REELS",
      upload_type: "resumable",
      caption,
      share_to_feed: "true",
      access_token: token,
    });
    if (coverUrl) createParams.set("cover_url", coverUrl);
    else if (thumbOffset !== undefined) createParams.set("thumb_offset", String(thumbOffset));
    let container;
    try {
      container = await graphJson(`${GRAPH_BASE}/${igId}/media`, { method: "POST", body: createParams });
    } catch (e) {
      if (attempt >= MAX_TRIES) throw e;
      console.log(`  [IG] ⚠️ creando contenedor: ${e.message} — reintentando en 5 s...`);
      await sleep(5000);
      continue;
    }
    containerId = container.id;
    const uploadUri = container.uri || `https://rupload.facebook.com/ig-api-upload/${GRAPH_VER}/${containerId}`;

    console.log(`  [IG] 2/3 Subiendo MP4 (${(stat.size / (1024 * 1024)).toFixed(2)} MB) a rupload en bloques de 512 KB...`);
    const CHUNK = 512 * 1024;
    let upOk = true;
    let upStatus = 0;
    let upTxt = "";
    try {
      for (let off = 0; off < fileBuf.length; off += CHUNK) {
        const slice = fileBuf.subarray(off, Math.min(off + CHUNK, fileBuf.length));
        const upRes = await fetch(uploadUri, {
          method: "POST",
          headers: {
            Authorization: `OAuth ${token}`,
            offset: String(off),
            file_size: String(stat.size),
          },
          body: slice,
        });
        upStatus = upRes.status;
        upTxt = await upRes.text();
        if (!upRes.ok && upRes.status !== 206) {
          upOk = false;
          break;
        }
      }
    } catch (e) {
      upOk = false;
      upTxt = e.message;
    }
    if (upOk) break;
    const msg = `IG rupload ${upStatus ? "HTTP " + upStatus : "red"}: ${String(upTxt).slice(0, 200)}`;
    if (attempt >= MAX_TRIES) throw new Error(msg);
    console.log(`  [IG] ⚠️ ${msg} — reintentando en 5 s...`);
    await sleep(5000);
  }

  console.log("  [IG] Esperando procesamiento de video en Instagram...");
  let ready = false;
  for (let i = 0; i < 40; i++) {
    await sleep(3000);
    const st = await graphJson(
      `${GRAPH_BASE}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    );
    if (st.status_code === "FINISHED") {
      ready = true;
      break;
    }
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
      throw new Error(`IG contenedor falló: ${JSON.stringify(st)}`);
    }
  }
  if (!ready) throw new Error("IG timeout esperando procesamiento del Reel (120s)");

  console.log("  [IG] 3/3 Publicando Reel en Instagram...");
  const pubParams = new URLSearchParams({
    creation_id: containerId,
    access_token: token,
  });
  const pub = await graphJson(`${GRAPH_BASE}/${igId}/media_publish`, {
    method: "POST",
    body: pubParams,
  });

  let permalink = null;
  try {
    const info = await graphJson(
      `${GRAPH_BASE}/${pub.id}?fields=permalink&access_token=${encodeURIComponent(token)}`
    );
    permalink = info.permalink || null;
  } catch {
    // opcional
  }
  return { id: pub.id, permalink };
}

async function publishFacebookReel({ pageId, pageToken, videoPath, caption, coverPath }) {
  const stat = fs.statSync(videoPath);
  const fileBuf = fs.readFileSync(videoPath);

  console.log("  [FB] 1/3 Iniciando sesión de Facebook Reel...");
  const startParams = new URLSearchParams({
    upload_phase: "start",
    access_token: pageToken,
  });
  const start = await graphJson(`${GRAPH_BASE}/${pageId}/video_reels`, {
    method: "POST",
    body: startParams,
  });
  const videoId = start.video_id;
  const uploadUrl = start.upload_url || `https://rupload.facebook.com/video-upload/${GRAPH_VER}/${videoId}`;

  console.log(`  [FB] 2/3 Subiendo MP4 (${(stat.size / (1024 * 1024)).toFixed(2)} MB) a Facebook...`);
  const upRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `OAuth ${pageToken}`,
      offset: "0",
      file_size: String(stat.size),
      "Content-Type": "application/octet-stream",
    },
    body: fileBuf,
  });
  const upTxt = await upRes.text();
  if (!upRes.ok) throw new Error(`FB rupload HTTP ${upRes.status}: ${upTxt.slice(0, 300)}`);

  console.log("  [FB] 3/3 Finalizando y publicando Reel en Facebook...");
  const finParams = new URLSearchParams({
    upload_phase: "finish",
    video_id: videoId,
    video_state: "PUBLISHED",
    description: caption,
    access_token: pageToken,
  });
  const fin = await graphJson(`${GRAPH_BASE}/${pageId}/video_reels`, {
    method: "POST",
    body: finParams,
  });

  if (coverPath) {
    try {
      await sleep(8000);
      await setFacebookThumbnail({ videoId, pageToken, coverPath });
      console.log("  [FB] Portada aplicada ✅");
    } catch (e) {
      console.log("  [FB] ⚠️ No se pudo aplicar la portada:", e.message.slice(0, 160));
    }
  }
  return {
    id: videoId,
    success: fin.success !== false,
    permalink: `https://www.facebook.com/reel/${videoId}`,
  };
}

function appendHistory(entry) {
  let arr = [];
  if (fs.existsSync(HISTORIAL_PATH)) {
    try {
      arr = JSON.parse(fs.readFileSync(HISTORIAL_PATH, "utf8"));
    } catch {
      arr = [];
    }
  }
  arr.push(entry);
  fs.writeFileSync(HISTORIAL_PATH, JSON.stringify(arr, null, 2));
}

async function main() {
  const args = parseArgs(process.argv);
  const token = readEnv("META_NOVIKA_PAGE_TOKEN");
  if (!token) {
    console.error("ERROR: Falta META_NOVIKA_PAGE_TOKEN en el .env de lowticket-bot");
    process.exit(1);
  }

  const ctx = await resolveContext(token);

  if (args.check) {
    console.log("=== VERIFICACIÓN META PUBLISHING (NOVIKA) ===");
    console.log("Token usado: META_NOVIKA_PAGE_TOKEN", JSON.stringify(ctx.page._tokenInfo));
    console.log("Página FB:", ctx.page ? `${ctx.page.name} (${ctx.page.id})` : "NO ENCONTRADA");
    console.log(
      "Instagram Business:",
      ctx.ig ? `@${ctx.ig.username || "?"} (${ctx.ig.id})` : "NO DETECTADO (requiere permiso instagram_basic y cuenta IG vinculada a la página FB)"
    );
    console.log("Permisos faltantes:", ctx.missing.length ? ctx.missing.join(", ") : "NINGUNO ✅");
    process.exit(ctx.missing.length || !ctx.page ? 2 : 0);
  }

  const videoPath = args.video ? path.resolve(args.video) : "";
  if (!videoPath || !fs.existsSync(videoPath)) {
    console.error("ERROR: Especifica --video=/ruta/al/reel.mp4 válido");
    process.exit(1);
  }
  let caption = args.caption || "";
  if (args["caption-file"]) {
    caption = fs.readFileSync(path.resolve(args["caption-file"]), "utf8").trim();
  }
  if (!caption) {
    console.error("ERROR: Especifica --caption=\"...\" o --caption-file=archivo.txt");
    process.exit(1);
  }

  if (ctx.missing.length) {
    console.error("ERROR: Faltan permisos en el token de Meta:", ctx.missing.join(", "));
    process.exit(2);
  }
  if (!ctx.page) {
    console.error(`ERROR: No se encontró la página "${TARGET_PAGE_NAME}" en el token.`);
    process.exit(2);
  }

  const doIG = !args.only || args.only === "ig";
  const doFB = !args.only || args.only === "fb";

  if (doIG && !ctx.ig) {
    console.error("ERROR: La página de Facebook Novika no reporta una cuenta de Instagram Business vinculada.");
    process.exit(2);
  }

  if (args["dry-run"]) {
    console.log("DRY RUN OK ✅", {
      video: videoPath,
      mb: (fs.statSync(videoPath).size / (1024 * 1024)).toFixed(2),
      page: `${ctx.page.name} (${ctx.page.id})`,
      ig: ctx.ig ? `@${ctx.ig.username} (${ctx.ig.id})` : null,
      targets: { ig: doIG, fb: doFB },
      captionPreview: caption.slice(0, 120) + "...",
    });
    return;
  }

  if (fs.existsSync(HISTORIAL_PATH) && !args.forzar) {
    const prev = JSON.parse(fs.readFileSync(HISTORIAL_PATH, "utf8")).find((h) => h.video === path.basename(videoPath));
    if (prev) { console.error("YA PUBLICADO (no se repite):", JSON.stringify({ ig: prev.instagram, fb: prev.facebook })); process.exit(3); }
  }
  const result = {
    published_at: new Date().toISOString(),
    video: path.basename(videoPath),
    caption_preview: caption.slice(0, 120),
    instagram: null,
    facebook: null,
  };

  // Portada diseñada: --cover=ruta.jpg o, si existe, <video>_cover.jpg junto al MP4
  let coverPath = args.cover ? path.resolve(args.cover) : videoPath.replace(/(_ig)?\.mp4$/i, "") + "_cover.jpg";
  if (!fs.existsSync(coverPath)) coverPath = null;
  let coverUrl = null;
  if (coverPath && doIG) {
    try {
      coverUrl = await uploadCoverForUrl({ pageId: ctx.page.id, pageToken: ctx.page.access_token, coverPath });
      console.log("  [IG] Portada lista para cover_url ✅");
    } catch (e) {
      console.log("  [IG] ⚠️ Portada por URL falló, se usa thumb_offset:", e.message.slice(0, 160));
    }
  }
  result.cover = coverPath ? path.basename(coverPath) : null;

  if (doIG) {
    // IG rechaza (ProcessingFailedError) el MP4 de 24 fps del render: se recodifica a su formato estándar
    const igVideoPath = videoPath.replace(/\.mp4$/i, "") + "_ig.mp4";
    if (!/_ig\.mp4$/i.test(videoPath)) {
      console.log("  [IG] Recodificando a formato Instagram (30 fps, H.264 high, AAC 48 kHz)...");
      require("child_process").execFileSync("ffmpeg", [
        "-y", "-loglevel", "error", "-i", videoPath,
        "-c:v", "libx264", "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p", "-r", "30",
        "-b:v", "6M", "-maxrate", "8M", "-bufsize", "12M",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "128k", "-movflags", "+faststart", igVideoPath,
      ]);
    }
    result.instagram = await publishInstagramReel({
      igId: ctx.ig.id,
      token,
      videoPath: /_ig\.mp4$/i.test(videoPath) ? videoPath : igVideoPath,
      caption,
      coverUrl,
      thumbOffset: args["thumb-offset"] !== undefined ? Number(args["thumb-offset"]) : (coverPath ? 900 : undefined),
    });
    console.log("  [IG] ✅ PUBLICADO:", result.instagram.permalink || result.instagram.id);
  }

  if (doFB) {
    result.facebook = await publishFacebookReel({
      pageId: ctx.page.id,
      pageToken: ctx.page.access_token,
      videoPath,
      caption,
      coverPath,
    });
    console.log("  [FB] ✅ PUBLICADO:", result.facebook.permalink);
  }

  appendHistory(result);
  console.log("PUBLICACIÓN COMPLETA ✅ Registrado en historial_publicaciones.json");
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
