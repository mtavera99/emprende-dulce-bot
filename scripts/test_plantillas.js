// Prueba local del seguimiento 4 con plantilla HSM: si la plantilla pide "Hola {{1}}", se reintenta con el nombre.
//   node scripts/test_plantillas.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hsm-'));
delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.META_ACCESS_TOKEN; delete process.env.META_CAPI_TOKEN;
process.env.SILENCIO_DESDE = '23'; process.env.SILENCIO_HASTA = '23';
process.env.META_TEMPLATE_LANG = 'es_CO'; process.env.PLANTILLAS_ACTIVAS = '1';
process.env.META_TEMPLATE_REMARKETING_SANIDAD = 'seguimiento_sanidad_2026';
process.env.META_TEMPLATE_REMARKETING_TURISMO = 'seguimiento_turismo_2026';
global.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const R = path.join(__dirname, '../src/');
const wa = require(R + 'whatsappService');
const plantillas = [];
const intentos = [];
let cambio = null; // para simular que en Meta cambian la plantilla
// sanidad pide 1 parámetro; turismo no lleva parámetros
wa.sendTemplate = async (to, name, lang, comps = []) => {
  const n = comps.length ? comps[0].parameters.length : 0;
  const pide = cambio !== null ? cambio : name.includes('sanidad') ? 1 : 0;
  intentos.push(to);
  if (lang !== 'es_CO') throw new Error('Meta Template HTTP 404: (#132001) Template name does not exist in the translation');
  if (n !== pide) throw new Error('Meta Template HTTP 400: (#132000) Number of parameters does not match the expected number of params');
  plantillas.push({ to, name, n, texto: n ? comps[0].parameters[0].text : '' });
  return {};
};
const textos = [];
wa.sendTextMessage = async (to, t) => { textos.push({ to, t }); return {}; };
wa.sendImage = async () => ({}); wa.sendButtons = async () => ({}); wa.sendDocument = async () => ({});
const store = require(R + 'store');
const seg = require(R + 'seguimiento');

let fallos = 0;
const check = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallos++; };

async function paso4(phone, producto, nombre) {
  store.saveLead(phone, { producto, status: 'INTERESADO', step: 'SEGUIMIENTO_3', seguimientosEnviados: 3, ultimoMensajeBot: 0, lastContactAt: Date.now() - 48 * 3600 * 1000 });
  if (nombre) store.actualizarPerfil(phone, { nombre });
  for (const t of ['Hola', '¿Cuánto vale?']) store.agregarMensaje(phone, { from: 'cliente', text: t }); // conversó: sí lleva plantilla
  const orig = store.obtenerCandidatosSeguimiento;
  store.obtenerCandidatosSeguimiento = () => [{ phone, paso: 4, lead: store.getLead(phone) }];
  await seg.ejecutarSeguimientos();
  store.obtenerCandidatosSeguimiento = orig;
}

(async () => {
  await paso4('573001110001', 'sanidad', 'María José Pérez');
  const s = plantillas.find((p) => p.to === '573001110001');
  check(!!s && s.n === 1 && s.texto === 'María', 'sanidad ("Hola {{1}}"): se envía con el primer nombre');
  check(!textos.some((t) => t.to === '573001110001'), 'sanidad: no cae al texto normal (la plantilla salió)');

  await paso4('573001110002', 'sanidad', '');
  const s2 = plantillas.find((p) => p.to === '573001110002');
  check(!!s2 && s2.texto === 'de nuevo', 'sin nombre de perfil: "Hola de nuevo"');

  await paso4('573001110003', 'turismo', 'Ana');
  const t = plantillas.find((p) => p.to === '573001110003');
  check(!!t && t.n === 0, 'turismo (sin variables): se envía sin parámetros');

  const n = (p) => intentos.filter((x) => x === p).length;
  check(n('573001110001') === 2 && n('573001110002') === 1, 'solo el primer envío se rechaza; después va con el nombre de una');
  cambio = 0;
  await paso4('573001110004', 'sanidad', 'Luis');
  await paso4('573001110005', 'sanidad', 'Eva');
  check(n('573001110004') === 2 && n('573001110005') === 1 && plantillas.filter((p) => /000[45]$/.test(p.to) && p.n === 0).length === 2, 'si en Meta le quitan el nombre a la plantilla, se acomoda solo');

  console.log(fallos ? `\n✘ ${fallos} fallo(s)` : '\n✔ Todo bien');
  process.exit(fallos ? 1 : 0);
})();
