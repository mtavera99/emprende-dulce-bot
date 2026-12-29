// Crea por Marketing API la campaña de WhatsApp de una guía, TODA EN PAUSA (campaña, conjunto y anuncios).
// Encenderla lo decide el dueño en Ads Manager: este script nunca manda status ACTIVE.
//   node scripts/guias/campana.js <slug> [--presupuesto 7500] [--paises CO] [--edad 22-65]
// Esquema (igual que Pollos / Motos Eléctricas): Interacción → WhatsApp, conversaciones, Advantage+ 22-65, página Novika,
// 2 anuncios: reel vertical (9x16) y reel cuadrado (1x1), y un 3.º estático si existe salida/<slug>/estatico_1x1.jpg
//   (para una campaña que ya existe: node scripts/guias/campana.js <slug> --estatico). Token: META_ADS_TOKEN del .env (app Bot Novika).
// Cada paso queda en salida/<slug>/campana.json: si algo falla, al repetir sigue donde iba.
// Al final escribe los IDs de los anuncios en metaIds de guias-privadas/<slug>.json (luego: subir.js <slug> --solo-info).
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const V = process.env.META_API_VERSION || 'v23.0';
const CUENTA = process.env.META_AD_ACCOUNT || 'act_1136356202211956'; // Emprende Dulce Ads
const PAGINA = process.env.META_PAGE_ID_NOVIKA || '1394511833743138'; // Novika
const IG = process.env.META_IG_USER_ID_NOVIKA || '17841480865725519';
const RAIZ = path.join(__dirname, '../../guias-privadas');
// Funciones de "mejora automática" de Meta que se apagan (una por una: standard_enhancements ya no se acepta)
const OPT_OUT = ['adapt_to_placement', 'add_text_overlay', 'advantage_plus_creative', 'audio', 'description_automation', 'enhance_cta',
  'image_animation', 'image_brightness_and_contrast', 'image_templates', 'image_touchups', 'image_uncrop', 'inline_comment',
  'music_generation', 'product_extensions', 'site_extensions', 'text_generation', 'text_optimizations', 'text_translation',
  'video_auto_crop', 'video_filtering', 'video_highlight', 'video_uncrop', 'video_voiceover', 'translate_voiceover', 'media_type_automation'];

function token() {
  const t = process.env.META_ADS_TOKEN;
  if (!t) throw new Error('Falta META_ADS_TOKEN en .env (ver ESTADO_OPERATIVO.md, nota de Marketing API)');
  return t;
}
// Seguro: nada de lo que se crea aquí puede salir encendido
function sinEncender(campos) {
  const s = JSON.stringify(campos);
  if (/"status":"(ACTIVE|active)"|"ACTIVE"/.test(s)) throw new Error('campana.js no enciende nada: status ACTIVE bloqueado');
}
async function graph(metodo, ruta, campos = {}, host = 'graph.facebook.com') {
  sinEncender(campos);
  let body;
  if (metodo === 'POST') {
    if (Object.values(campos).some((v) => v instanceof Blob)) {
      body = new FormData();
      for (const [k, v] of Object.entries(campos)) v instanceof Blob ? body.append(k, v, campos._nombre || 'archivo') : k !== '_nombre' && body.append(k, typeof v === 'string' ? v : JSON.stringify(v));
    } else body = new URLSearchParams(Object.entries(campos).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  }
  const q = metodo === 'GET' && Object.keys(campos).length ? '?' + new URLSearchParams(campos) : '';
  const r = await fetch(`https://${host}/${V}/${ruta}${q}`, { method: metodo, headers: { Authorization: `OAuth ${token()}` }, body, signal: AbortSignal.timeout(600000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = j.error || {};
    throw new Error(`Meta ${ruta}: ${e.message || r.status}${e.error_user_msg ? ' — ' + e.error_user_msg : ''} (code ${e.code || '?'}/${e.error_subcode || '-'})`);
  }
  return j;
}

const pesos = (n) => '$' + Number(n).toLocaleString('es-CO').replace(/,/g, '.');
function textoAnuncio(guia, an, paginas) {
  const precio = guia.mxn ? `$${guia.mxn} MXN` : guia.pen ? `S/ ${Number(guia.pen).toFixed(2)}` : guia.usd ? `US$${guia.usd}` : pesos(guia.precio || 31900);
  return `${guia.icono || '📘'} ${an.gancho}

${an.problema} Te presentamos la ${/^gu[ií]a/i.test(guia.titulo) ? '' : 'guía '}${guia.titulo}: ${paginas} páginas ${guia.fabrica && guia.fabrica.imagenes === 'banco' ? 'a color' : 'ilustradas'}, paso a paso.

📘 Incluye:
${(an.incluye || []).map((x) => `✔️ ${x}`).join('\n')}

Cada ficha te dice qué hacer, el dato clave y el error común que debes evitar.

💵 Pago único de ${precio}${guia.mxn || guia.pen || guia.usd ? '' : ' por Nequi, Daviplata o Llave'}. La recibes al instante en PDF por WhatsApp.

👇 Escríbenos y te enviamos una MUESTRA GRATIS antes de comprar.`;
}

async function esperarVideo(id, log) {
  for (let i = 0; i < 60; i++) {
    const j = await graph('GET', id, { fields: 'status' });
    const st = j.status && j.status.video_status;
    if (st === 'ready') return;
    if (st === 'error') throw new Error(`Meta no pudo procesar el video ${id}`);
    if (i % 6 === 0) log(`    video ${id}: ${st || 'procesando'}…`);
    await new Promise((r) => setTimeout(r, 10000));
  }
  throw new Error(`el video ${id} no quedó listo en 10 min`);
}

async function crearCampana(slug, { presupuesto = 7500, paises = ['CO'], edad = [22, 65], log = console.log } = {}) {
  const fGuia = path.join(RAIZ, `${slug}.json`);
  const guia = JSON.parse(fs.readFileSync(fGuia, 'utf8'));
  const sal = path.join(RAIZ, 'salida', slug);
  const an = JSON.parse(fs.readFileSync(path.join(sal, 'anuncio.json'), 'utf8'));
  const fEst = path.join(sal, 'campana.json');
  const est = fs.existsSync(fEst) ? JSON.parse(fs.readFileSync(fEst, 'utf8')) : {};
  const anotar = (k, v) => { est[k] = v; fs.writeFileSync(fEst, JSON.stringify(est, null, 1)); };
  const pre = `[${paises.join('/')}]`;
  const nFichas = guia.unidades.reduce((n, u) => n + u.fichas.length, 0);
  const paginas = nFichas + guia.unidades.length + 4;

  // 1. Miniatura: la portada del PDF
  if (!est.imagen) {
    const jpg = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'camp-')), 'portada.jpg');
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1200', path.join(sal, 'pagina_01.png'), '--out', jpg], { stdio: 'ignore' });
    const j = await graph('POST', `${CUENTA}/adimages`, { filename: new Blob([fs.readFileSync(jpg)], { type: 'image/jpeg' }), _nombre: `portada_${slug}.jpg` });
    anotar('imagen', Object.values(j.images)[0].hash);
    log('    miniatura subida');
  }
  // 2. Videos
  const videos = { '9x16': path.join(sal, 'reel', `reel_${slug}.mp4`), '1x1': path.join(sal, 'reel', `reel_${slug}_1x1.mp4`) };
  est.videos = est.videos || {};
  for (const [fmt, f] of Object.entries(videos)) {
    if (est.videos[fmt]) continue;
    if (!fs.existsSync(f)) throw new Error(`falta el reel ${path.basename(f)}`);
    const j = await graph('POST', `${CUENTA}/advideos`, { source: new Blob([fs.readFileSync(f)], { type: 'video/mp4' }), _nombre: path.basename(f), name: `Reel ${guia.corto} ${fmt}` }, 'graph-video.facebook.com');
    est.videos[fmt] = j.id; anotar('videos', est.videos);
    log(`    video ${fmt} subido (${j.id})`);
  }
  for (const id of Object.values(est.videos)) await esperarVideo(id, log);
  // 3. Campaña (presupuesto en el conjunto)
  if (!est.campana) {
    const j = await graph('POST', `${CUENTA}/campaigns`, { name: `${pre} Guía ${guia.corto} - WA`, objective: 'OUTCOME_ENGAGEMENT', status: 'PAUSED',
      special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false });
    anotar('campana', j.id);
    log(`    campaña creada EN PAUSA (${j.id})`);
  }
  // 4. Conjunto
  if (!est.conjunto) {
    const j = await graph('POST', `${CUENTA}/adsets`, {
      name: `${pre} ${guia.corto} - Advantage+ ${edad[0]}-${edad[1]}`, campaign_id: est.campana, status: 'PAUSED',
      daily_budget: String(presupuesto), billing_event: 'IMPRESSIONS', optimization_goal: 'CONVERSATIONS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      destination_type: 'WHATSAPP', promoted_object: { page_id: PAGINA },
      targeting: { age_min: edad[0], age_max: edad[1], geo_locations: { countries: paises, location_types: ['home', 'recent'] }, targeting_automation: { advantage_audience: 1 } },
    });
    anotar('conjunto', j.id);
    log(`    conjunto creado EN PAUSA a ${pesos(presupuesto)}/día (${j.id})`);
  }
  // 5. Creativos y anuncios
  const mensaje = textoAnuncio(guia, an, paginas);
  est.creativos = est.creativos || {}; est.anuncios = est.anuncios || {};
  for (const fmt of Object.keys(videos)) {
    if (!est.creativos[fmt]) {
      const j = await graph('POST', `${CUENTA}/adcreatives`, {
        name: `Reel ${guia.corto} ${fmt} (fábrica)`,
        object_story_spec: { page_id: PAGINA, instagram_user_id: IG, video_data: {
          video_id: est.videos[fmt], image_hash: est.imagen, title: `${guia.icono || '📘'} Guía Visual: ${guia.corto}`, message: mensaje,
          link_description: `${paginas} páginas ${guia.fabrica && guia.fabrica.imagenes === 'banco' ? 'a color' : 'ilustradas'} · Muestra gratis por WhatsApp`,
          call_to_action: { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP', link: 'https://api.whatsapp.com/send' } } } },
        degrees_of_freedom_spec: { creative_features_spec: Object.fromEntries(OPT_OUT.map((k) => [k, { enroll_status: 'OPT_OUT' }])) },
      });
      est.creativos[fmt] = j.id; anotar('creativos', est.creativos);
    }
    if (!est.anuncios[fmt]) {
      const j = await graph('POST', `${CUENTA}/ads`, { name: `${pre} Reel ${guia.corto} ${fmt}`, adset_id: est.conjunto, creative: { creative_id: est.creativos[fmt] }, status: 'PAUSED' });
      est.anuncios[fmt] = j.id; anotar('anuncios', est.anuncios);
      log(`    anuncio ${fmt} creado EN PAUSA (${j.id})`);
    }
  }
  // 6. Estático (si ya está hecho en Gemini web): tercer anuncio del mismo conjunto
  await anuncioEstatico(slug, { guia, an, est, anotar, paginas, pre, log });
  // 7. IDs en la guía (el bot reconoce la guía por el ID del anuncio)
  const ids = Object.values(est.anuncios).map(String);
  guia.metaIds = [...new Set([...(guia.metaIds || []).map(String), ...ids])];
  guia.campana = { campana: est.campana, conjunto: est.conjunto, anuncios: est.anuncios, presupuesto, estado: 'PAUSADA' };
  fs.writeFileSync(fGuia, JSON.stringify(guia, null, 1));
  return est;
}

// Anuncio estático: foto de la guía impresa sobre la mesa (hecha en Gemini web, nunca por API).
// Archivos: salida/<slug>/estatico_1x1.jpg (obligatorio) y estatico_9x16.jpg (opcional, para Stories/Reels).
// Con los dos se usa personalización por ubicación (asset_feed_spec); con uno solo, link_data normal.
const ESTATICOS = { '1x1': 'estatico_1x1.jpg', '9x16': 'estatico_9x16.jpg' };
async function anuncioEstatico(slug, { guia, an, est, anotar, paginas, pre, log }) {
  const sal = path.join(RAIZ, 'salida', slug);
  const fx = Object.fromEntries(Object.entries(ESTATICOS).map(([k, f]) => [k, path.join(sal, f)]).filter(([, f]) => fs.existsSync(f)));
  if (!fx['1x1'] || (est.anuncios && est.anuncios.estatico)) return;
  est.imgEstatico = est.imgEstatico || {};
  for (const [fmt, f] of Object.entries(fx)) {
    if (est.imgEstatico[fmt]) continue;
    const j = await graph('POST', `${CUENTA}/adimages`, { filename: new Blob([fs.readFileSync(f)], { type: 'image/jpeg' }), _nombre: `estatico_${slug}_${fmt}.jpg` });
    est.imgEstatico[fmt] = Object.values(j.images)[0].hash; anotar('imgEstatico', est.imgEstatico);
    log(`    estático ${fmt} subido`);
  }
  const mensaje = textoAnuncio(guia, an, paginas);
  const titulo = `${guia.icono || '📘'} Guía Visual: ${guia.corto}`;
  const desc = `${paginas} páginas ${guia.fabrica && guia.fabrica.imagenes === 'banco' ? 'a color' : 'ilustradas'} · Muestra gratis por WhatsApp`;
  const wa = 'https://api.whatsapp.com/send';
  const sinMejoras = { creative_features_spec: Object.fromEntries(OPT_OUT.map((k) => [k, { enroll_status: 'OPT_OUT' }])) };
  est.creativos = est.creativos || {}; est.anuncios = est.anuncios || {};
  if (!est.creativos.estatico) {
    let cuerpo;
    if (est.imgEstatico['9x16']) {
      cuerpo = {
        object_story_spec: { page_id: PAGINA, instagram_user_id: IG },
        asset_feed_spec: {
          images: [{ hash: est.imgEstatico['1x1'], adlabels: [{ name: 'cuadrado' }] }, { hash: est.imgEstatico['9x16'], adlabels: [{ name: 'vertical' }] }],
          bodies: [{ text: mensaje }], titles: [{ text: titulo }], descriptions: [{ text: desc }],
          link_urls: [{ website_url: wa }], call_to_action_types: ['WHATSAPP_MESSAGE'], ad_formats: ['SINGLE_IMAGE'],
          asset_customization_rules: [
            { customization_spec: { publisher_platforms: ['facebook', 'instagram', 'messenger'], facebook_positions: ['story', 'facebook_reels'], instagram_positions: ['story', 'reels'], messenger_positions: ['story'] }, image_label: { name: 'vertical' }, priority: 1 },
            { customization_spec: { publisher_platforms: ['facebook', 'instagram', 'audience_network', 'messenger'] }, image_label: { name: 'cuadrado' }, priority: 2 },
          ],
        },
      };
    } else {
      cuerpo = { object_story_spec: { page_id: PAGINA, instagram_user_id: IG, link_data: {
        image_hash: est.imgEstatico['1x1'], link: wa, message: mensaje, name: titulo, description: desc,
        call_to_action: { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP', link: wa } } } } };
    }
    const j = await graph('POST', `${CUENTA}/adcreatives`, { name: `Estático ${guia.corto} (fábrica)`, ...cuerpo, degrees_of_freedom_spec: sinMejoras });
    est.creativos.estatico = j.id; anotar('creativos', est.creativos);
  }
  const j = await graph('POST', `${CUENTA}/ads`, { name: `${pre} Estático ${guia.corto}`, adset_id: est.conjunto, creative: { creative_id: est.creativos.estatico }, status: 'PAUSED' });
  est.anuncios.estatico = j.id; anotar('anuncios', est.anuncios);
  log(`    anuncio estático creado EN PAUSA (${j.id})`);
}

// Solo el estático, para una guía cuya campaña ya existe (salida/<slug>/campana.json)
async function soloEstatico(slug, { log = console.log } = {}) {
  const fGuia = path.join(RAIZ, `${slug}.json`);
  const guia = JSON.parse(fs.readFileSync(fGuia, 'utf8'));
  const sal = path.join(RAIZ, 'salida', slug);
  const an = JSON.parse(fs.readFileSync(path.join(sal, 'anuncio.json'), 'utf8'));
  const fEst = path.join(sal, 'campana.json');
  if (!fs.existsSync(fEst)) throw new Error(`${slug}: no hay campana.json (crear primero la campaña)`);
  const est = JSON.parse(fs.readFileSync(fEst, 'utf8'));
  if (!est.conjunto) throw new Error(`${slug}: campana.json sin conjunto`);
  const anotar = (k, v) => { est[k] = v; fs.writeFileSync(fEst, JSON.stringify(est, null, 1)); };
  const paginas = guia.unidades.reduce((n, u) => n + u.fichas.length, 0) + guia.unidades.length + 4;
  const pre = `[${(est.paises || ['CO']).join('/')}]`;
  await anuncioEstatico(slug, { guia, an, est, anotar, paginas, pre, log });
  const ids = Object.values(est.anuncios || {}).map(String);
  guia.metaIds = [...new Set([...(guia.metaIds || []).map(String), ...ids])];
  if (guia.campana) guia.campana.anuncios = est.anuncios;
  fs.writeFileSync(fGuia, JSON.stringify(guia, null, 1));
  return est;
}

module.exports = { crearCampana, textoAnuncio, soloEstatico };

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
  const slug = process.argv[2];
  if (!slug) { console.error('Uso: node scripts/guias/campana.js <slug> [--presupuesto 7500] [--paises CO] | <slug> --estatico'); process.exit(1); }
  if (process.argv.includes('--estatico')) {
    soloEstatico(slug).then((e) => console.log('Listo (EN PAUSA):', JSON.stringify(e.anuncios))).catch((e) => { console.error('Error:', e.message); process.exit(1); });
    return;
  }
  crearCampana(slug, { presupuesto: Number(arg('presupuesto', 7500)), paises: arg('paises', 'CO').split(','), edad: arg('edad', '22-65').split('-').map(Number) })
    .then((e) => console.log('Listo (todo EN PAUSA):', JSON.stringify(e)))
    .catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
