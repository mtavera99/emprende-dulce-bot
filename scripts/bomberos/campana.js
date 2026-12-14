// Crea por Marketing API la campaña de WhatsApp del Kit Visita de Bomberos, TODA EN PAUSA:
// 1 campaña, 1 conjunto (Advantage+ CO 22-65, página Novika) y 4 ángulos × 2 formatos (reel 9x16 y 1x1) = 8 anuncios.
//   node scripts/bomberos/campana.js [--presupuesto 15000]
// Reels en guias-privadas/salida/bomberos-ads/reel/<angulo>/ (fuera de Git). Estado en salida/bomberos-ads/campana.json:
// si algo falla, al repetir sigue donde iba. Encender se hace aparte, con aprobación del dueño.
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const V = process.env.META_API_VERSION || 'v23.0';
const CUENTA = process.env.META_AD_ACCOUNT || 'act_1136356202211956'; // Emprende Dulce Ads
const PAGINA = process.env.META_PAGE_ID_NOVIKA || '1394511833743138'; // Novika
const IG = process.env.META_IG_USER_ID_NOVIKA || '17841480865725519';
const SAL = path.join(__dirname, '../../guias-privadas/salida/bomberos-ads');
const IMG = path.join(__dirname, '../../guias-privadas/img/bomberos-ads');
const ANGULOS = { visita: 'Visita', carpeta: 'Carpeta', nombre: 'Nombre', asesor: 'Asesor' };
const OPT_OUT = ['adapt_to_placement', 'add_text_overlay', 'advantage_plus_creative', 'audio', 'description_automation', 'enhance_cta',
  'image_animation', 'image_brightness_and_contrast', 'image_templates', 'image_touchups', 'image_uncrop', 'inline_comment',
  'music_generation', 'product_extensions', 'site_extensions', 'text_generation', 'text_optimizations', 'text_translation',
  'video_auto_crop', 'video_filtering', 'video_highlight', 'video_uncrop', 'video_voiceover', 'translate_voiceover', 'media_type_automation'];

const MENSAJE = `🧯 ¿Te llega la visita de Bomberos a tu negocio? No improvises ni pagues $300.000+ por una carpeta.

Te entregamos tu Plan de Emergencias y Contingencias 2026–2027 con el nombre y NIT de tu negocio: análisis de riesgos, qué hacer en caso de incendio, sismo o fuga de gas, plan de evacuación con croquis, acta de la brigada y planillas de inspección de extintores y botiquín. En PDF y Word editable.

✅ Kit Visita de Bomberos ($49.900): todo con los datos de tu local, listo para imprimir. 🔑 Llave en Mano ($79.900): además planillas con los 12 meses ya fechados, señalización para imprimir, simulacro y cronograma anual.

🎁 Te enviamos GRATIS la lista de chequeo de la visita con el nombre de tu negocio. Toca Enviar mensaje 👇`;
const BIENVENIDA = JSON.stringify({ type: 'VISUAL_EDITOR', version: 2, landing_screen_type: 'welcome_message', media_type: 'text',
  text_format: { customer_action_type: 'autofill_message', message: { autofill_message: { content: '¡Hola! Quiero el plan de emergencias para la visita de Bomberos' }, text: '¡Hola! ¿Cómo podemos ayudarte?' } },
  user_edit: true, surface: 'visual_editor_new', autofill_message_edited: true });

function token() {
  const t = process.env.META_ADS_TOKEN;
  if (!t) throw new Error('Falta META_ADS_TOKEN en .env');
  return t;
}
async function graph(metodo, ruta, campos = {}, host = 'graph.facebook.com') {
  if (/"ACTIVE"/.test(JSON.stringify(campos))) throw new Error('este script no enciende nada');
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
async function esperarVideo(id) {
  for (let i = 0; i < 60; i++) {
    const j = await graph('GET', id, { fields: 'status' });
    const st = j.status && j.status.video_status;
    if (st === 'ready') return;
    if (st === 'error') throw new Error(`Meta no pudo procesar el video ${id}`);
    await new Promise((r) => setTimeout(r, 10000));
  }
  throw new Error(`el video ${id} no quedó listo en 10 min`);
}

(async () => {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };
  const presupuesto = Number(arg('presupuesto', 15000));
  const fEst = path.join(SAL, 'campana.json');
  const est = fs.existsSync(fEst) ? JSON.parse(fs.readFileSync(fEst, 'utf8')) : {};
  const anotar = () => fs.writeFileSync(fEst, JSON.stringify(est, null, 1));
  est.imagenes = est.imagenes || {}; est.videos = est.videos || {}; est.creativos = est.creativos || {}; est.anuncios = est.anuncios || {};

  for (const a of Object.keys(ANGULOS)) {
    if (!est.imagenes[a]) {
      const jpg = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bo-camp-')), `${a}.jpg`);
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1200', path.join(IMG, `ficha_${a}.jpg`), '--out', jpg], { stdio: 'ignore' });
      const j = await graph('POST', `${CUENTA}/adimages`, { filename: new Blob([fs.readFileSync(jpg)], { type: 'image/jpeg' }), _nombre: `bomberos_${a}.jpg` });
      est.imagenes[a] = Object.values(j.images)[0].hash; anotar();
    }
    for (const fmt of ['9x16', '1x1']) {
      const k = `${a}_${fmt}`;
      if (est.videos[k]) continue;
      const f = path.join(SAL, 'reel', a, `reel_bomberos-ads_${a}${fmt === '1x1' ? '_1x1' : ''}.mp4`);
      if (!fs.existsSync(f)) throw new Error(`falta ${f}`);
      const j = await graph('POST', `${CUENTA}/advideos`, { source: new Blob([fs.readFileSync(f)], { type: 'video/mp4' }), _nombre: path.basename(f), name: `Bomberos ${ANGULOS[a]} ${fmt}` }, 'graph-video.facebook.com');
      est.videos[k] = j.id; anotar();
      console.log(`  video ${k} subido (${j.id})`);
    }
  }
  for (const id of Object.values(est.videos)) await esperarVideo(id);
  console.log('  videos listos');

  if (!est.campana) {
    const j = await graph('POST', `${CUENTA}/campaigns`, { name: '[CO] Kit Visita de Bomberos - WA', objective: 'OUTCOME_ENGAGEMENT', status: 'PAUSED',
      special_ad_categories: [], buying_type: 'AUCTION', is_adset_budget_sharing_enabled: false });
    est.campana = j.id; anotar();
    console.log(`  campaña EN PAUSA (${j.id})`);
  }
  if (!est.conjunto) {
    const j = await graph('POST', `${CUENTA}/adsets`, {
      name: '[CO] Bomberos - Advantage+ 22-65', campaign_id: est.campana, status: 'PAUSED',
      daily_budget: String(presupuesto), billing_event: 'IMPRESSIONS', optimization_goal: 'CONVERSATIONS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      destination_type: 'WHATSAPP', promoted_object: { page_id: PAGINA },
      targeting: { age_min: 22, age_max: 65, geo_locations: { countries: ['CO'], location_types: ['home', 'recent'] }, targeting_automation: { advantage_audience: 1 } },
    });
    est.conjunto = j.id; anotar();
    console.log(`  conjunto EN PAUSA a $${presupuesto}/día (${j.id})`);
  }
  for (const a of Object.keys(ANGULOS)) {
    for (const fmt of ['9x16', '1x1']) {
      const k = `${a}_${fmt}`;
      if (!est.creativos[k]) {
        const j = await graph('POST', `${CUENTA}/adcreatives`, {
          name: `Bomberos ${ANGULOS[a]} ${fmt}`,
          object_story_spec: { page_id: PAGINA, instagram_user_id: IG, video_data: {
            video_id: est.videos[k], image_hash: est.imagenes[a], title: 'Plan de Emergencias 2026–2027 · Visita de Bomberos', message: MENSAJE,
            link_description: 'Entrega inmediata en PDF y Word', page_welcome_message: BIENVENIDA,
            call_to_action: { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP', link: 'https://api.whatsapp.com/send' } } } },
          degrees_of_freedom_spec: { creative_features_spec: Object.fromEntries(OPT_OUT.map((x) => [x, { enroll_status: 'OPT_OUT' }])) },
        });
        est.creativos[k] = j.id; anotar();
      }
      if (!est.anuncios[k]) {
        const j = await graph('POST', `${CUENTA}/ads`, { name: `[CO] Bomberos - ${ANGULOS[a]} ${fmt}`, adset_id: est.conjunto, creative: { creative_id: est.creativos[k] }, status: 'PAUSED' });
        est.anuncios[k] = j.id; anotar();
        console.log(`  anuncio ${k} EN PAUSA (${j.id})`);
      }
    }
  }
  console.log('IDs:', JSON.stringify([est.campana, est.conjunto, ...Object.values(est.anuncios)]));
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
