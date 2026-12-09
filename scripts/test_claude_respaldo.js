// Chat con Claude (AI_PROVIDER=claude) y respaldo con Gemini. Sin APIs reales.
//   node scripts/test_claude_respaldo.js
process.env.AI_PROVIDER = 'claude';
process.env.ANTHROPIC_API_KEY = 'sk-ant-prueba';
process.env.GEMINI_API_KEY = 'gemini-prueba';
let ok = 0, mal = 0;
const chequear = (n, x, d) => (x ? (console.log(`✅ ${n}`), ok++) : (console.log(`🔴 ${n}${d ? ' · ' + d : ''}`), mal++));
let modo = 'ok', ultima = null, gemini = 0;
class FalsoAnthropic {
  constructor() { this.messages = { create: async (req) => {
    ultima = req;
    if (modo === 'falla') { const e = new Error('credit balance too low'); e.status = 400; throw e; }
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Sofía: Hola desde Claude 😊' }], usage: {} };
  } }; }
}
const ruta = require.resolve('@anthropic-ai/sdk');
require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: FalsoAnthropic };
global.fetch = async (url) => { if (String(url).includes('generateContent')) gemini++;
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Hola desde Gemini 😊' }] }, finishReason: 'STOP' }] }) }; };
const flow = require('../src/conversationFlow');
const dichos = [];
flow.decir = async (phone, t) => { dichos.push(t); return t; };
(async () => {
  const tel = '570000000001';
  await flow._responderConGemini(tel, '¿Cuántas recetas trae?', flow.getSettings(), 'helados');
  chequear('responde Claude', dichos.at(-1) && dichos.at(-1).includes('Claude'), dichos.at(-1));
  chequear('no llama a Gemini', gemini === 0);
  chequear('quita el prefijo "Sofía:"', !/^Sof/.test(dichos.at(-1)));
  chequear('sistema con caché', ultima.system[0].cache_control?.type === 'ephemeral');
  chequear('la conversación va en el mensaje, no en el sistema', !ultima.system[0].text.includes('Conversación reciente:') && ultima.messages[0].content.includes('¿Cuántas recetas trae?'));
  modo = 'falla';
  await flow._responderConGemini(tel, '¿Y cuánto vale?', flow.getSettings(), 'helados');
  chequear('si Claude falla, responde Gemini', dichos.at(-1) && dichos.at(-1).includes('Gemini'), dichos.at(-1));
  console.log(`\n${ok} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
