// ============================================================================
// 💳 LLAMADAS A CLAUDE PARA TAREAS DE APOYO, CON TOPE DE GASTO (20-dic)
//
// El bot vende con su IA de siempre. Esto es para tareas que no le hablan al cliente (hoy, vigilante.js).
// Anota el gasto del día en DATA_DIR/gasto-claude.json; si se pasa del tope, devuelve `sinPresupuesto` y la tarea
// se salta. Nunca lanza: una falla de Claude acá no puede afectar una venta.
// Tope: VIGILANTE_TOPE_USD_DIA (dólares de los créditos de la API).
// ============================================================================
const fs = require('fs');
const path = require('path');
const store = require('./store');

// US$ por millón de tokens
const PRECIOS = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cache: 0.01 },
  'claude-sonnet-5-6': { in: 2, out: 10, cache: 0.1 },
  'claude-sonnet-5-5': { in: 2, out: 10, cache: 0.1 },
  'claude-opus-5-5': { in: 4, out: 20, cache: 0.2 },
};
const TOPES = { vigilante: 1 };
const archivo = () => path.join(store.getDir(), 'gasto-claude.json');
const hoy = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);

function gastoDeHoy() {
  try {
    const g = JSON.parse(fs.readFileSync(archivo(), 'utf8'));
    if (g && g.dia === hoy()) return g;
  } catch { /* sin archivo todavía */ }
  return { dia: hoy(), por: {}, llamadas: {} };
}
function topeDe(tarea) {
  const crudo = process.env[`${tarea.toUpperCase()}_TOPE_USD_DIA`];
  const v = Number(crudo);
  return crudo && Number.isFinite(v) && v >= 0 ? v : (TOPES[tarea] ?? 1);
}
const hayPresupuesto = (tarea) => (gastoDeHoy().por[tarea] || 0) < topeDe(tarea);

function costoDe(modelo, u = {}) {
  const p = PRECIOS[modelo] || PRECIOS['claude-opus-5-5'];
  return ((u.input_tokens || 0) * p.in + (u.cache_creation_input_tokens || 0) * p.in * 1.25
    + (u.cache_read_input_tokens || 0) * p.cache + (u.output_tokens || 0) * p.out) / 1e6;
}
function anotar(tarea, costo) {
  const g = gastoDeHoy();
  g.por[tarea] = +((g.por[tarea] || 0) + costo).toFixed(5);
  g.llamadas[tarea] = (g.llamadas[tarea] || 0) + 1;
  try { fs.writeFileSync(archivo(), JSON.stringify(g)); } catch (e) { console.error('[CLAUDE APOYO] No pude guardar el gasto:', e.message); }
}

let cliente = null;
function claude() {
  if (!cliente) {
    const Anthropic = require('@anthropic-ai/sdk');
    const Cls = Anthropic.default || Anthropic;
    cliente = new Cls({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60000 });
  }
  return cliente;
}

// Pide un JSON con la forma de `esquema`. Devuelve { datos, costo } o { error }.
async function pedirJSON({ tarea, modelo, sistema, texto, esquema, effort = 'medium', maxTokens = 4000 }) {
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'sin ANTHROPIC_API_KEY' };
  if (!hayPresupuesto(tarea)) return { error: 'tope del día alcanzado', sinPresupuesto: true };
  try {
    const r = await claude().messages.create({
      model: modelo,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      output_config: { effort, format: { type: 'json_schema', schema: esquema } },
      messages: [{ role: 'user', content: texto }],
    });
    const costo = costoDe(modelo, r.usage);
    anotar(tarea, costo);
    if (r.stop_reason !== 'end_turn') return { error: `terminó con ${r.stop_reason}`, costo };
    return { datos: JSON.parse(r.content.filter((b) => b.type === 'text').map((b) => b.text).join('')), costo };
  } catch (e) {
    console.error(`[CLAUDE APOYO] ${tarea} falló: ${e.status || ''} ${e.message}`);
    return { error: e.message };
  }
}

module.exports = { pedirJSON, hayPresupuesto, gastoDeHoy, topeDe, costoDe, hoy };
