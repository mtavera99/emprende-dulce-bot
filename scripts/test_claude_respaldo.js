// Chat con Claude (AI_PROVIDER=claude) y respaldo con Gemini. Sin APIs reales.
//   node scripts/test_claude_respaldo.js
process.env.AI_PROVIDER = 'claude';
process.env.ANTHROPIC_API_KEY = 'sk-ant-prueba';
process.env.GEMINI_API_KEY = 'gemini-prueba';
let ok = 0, mal = 0;
const chequear = (n, x, d) => (x ? (console.log(`✅ ${n}`), ok++) : (console.log(`🔴 ${n}${d ? ' · ' + d : ''}`), mal++));
let salida = 'Sofía: Hola desde Claude 😊', modo = 'ok', ultima = null, gemini = 0;
class FalsoAnthropic {
  constructor() { this.messages = { create: async (req) => {
    ultima = req;
    if (modo === 'falla') { const e = new Error('credit balance too low'); e.status = 400; throw e; }
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: salida }], usage: {} };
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
  // 22-dic: la nota interna de la IA no le llega al cliente
  modo = 'ok'; const V = require('../src/ventas');
  salida = 'El cliente ya vio las cuentas y ahora repite que quiere más información. Lo mejor es retomar con calidez.\n<mensaje>¡Hola de nuevo! 🙌 ¿Qué te gustaría saber?</mensaje>';
  await flow._responderConGemini(tel, 'Quiero más información', flow.getSettings(), 'helados');
  chequear('solo llega lo que va entre etiquetas', dichos.at(-1) === '¡Hola de nuevo! 🙌 ¿Qué te gustaría saber?', dichos.at(-1));
  salida = 'El cliente dijo "No" dos veces, así que respeto su decisión sin presionar.\n\n¡Listo! Quedo pendiente 🙌';
  await flow._responderConGemini(tel, 'No', flow.getSettings(), 'helados');
  chequear('quita la nota aunque no haya etiquetas', dichos.at(-1) === '¡Listo! Quedo pendiente 🙌', dichos.at(-1));
  salida = 'El cliente dijo "No" dos veces, así que respeto su decisión sin presionar. Respuesta breve, cálida.';
  await flow._responderConGemini(tel, 'No', flow.getSettings(), 'helados');
  chequear('si solo hay nota, responde Gemini', dichos.at(-1).includes('Gemini'), dichos.at(-1));
  chequear('un ejemplo de venta no se toma como nota', /paga \$10\.000/.test(V.soloMensaje('El cliente paga $10.000 por plato y a ti te cuesta $5.000.')));
  process.env.CLAUDE_PORCENTAJE = '50';
  const g = Array.from({ length: 1000 }, (_, i) => V.atiendeClaude('573' + String(1000000 + i * 37).padStart(9, '0')));
  chequear('con 50, la mitad de los chats va a Claude', Math.abs(g.filter(Boolean).length - 500) < 60, g.filter(Boolean).length);
  salida = 'Hola desde Claude 😊'; await flow._responderConGemini('573000000912', '¿Trae fotos?', flow.getSettings(), 'helados');
  chequear('el otro grupo sigue con Gemini', dichos.at(-1).includes('Gemini'), dichos.at(-1));
  console.log(`\n${ok} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
