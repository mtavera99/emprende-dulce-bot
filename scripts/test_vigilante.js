// Vigilante: qué chats marca, qué manda a Claude y qué guarda. Sin APIs reales ni mensajes a clientes.
//   node scripts/test_vigilante.js
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vigi-'));
process.env.ANTHROPIC_API_KEY = 'sk-ant-prueba';
for (const k of ['META_ACCESS_TOKEN', 'VIGILANTE_ACTIVO', 'VIGILANTE_HORAS', 'VIGILANTE_TOPE_USD_DIA', 'VIGILANTE_MAX_CASOS']) delete process.env[k];
let modo = 'ok', pedidos = [];
class FalsoAnthropic {
  constructor() { this.messages = { create: async (req) => {
    pedidos.push(req);
    if (modo === 'falla') throw new Error('credit balance too low');
    return { stop_reason: modo === 'corte' ? 'max_tokens' : 'end_turn', usage: { input_tokens: 2000, output_tokens: 500 },
      content: [{ type: 'text', text: JSON.stringify({ importante: true, causa: 'pago', que_paso: 'Pagó y espera', que_hacer: 'Aprobar', mensaje_para_cliente: 'Ya lo reviso', mejora_bot: 'Avisar antes' }) }] };
  } }; }
}
const ruta = require.resolve('@anthropic-ai/sdk');
require.cache[ruta] = { id: ruta, filename: ruta, loaded: true, exports: FalsoAnthropic };
global.fetch = async () => { throw new Error('la prueba no debe salir a internet'); };
const v = require('../src/vigilante'), store = require('../src/store'), wa = require('../src/whatsappService'), apoyo = require('../src/claudeApoyo');
let ok = 0, mal = 0;
const c = (n, x, d) => { if (x) ok++; else { mal++; console.log('❌', n, d === undefined ? '' : JSON.stringify(d)); } };
const MIN = 60e3, H = 3600e3, ahora = Date.now();
const chat = (...ms) => ({ messages: ms.map(([from, hace, text, type]) => ({ from, text, type: type || 'text', timestamp: ahora - hace * MIN })) });
const CUENTAS = 'Son $31.900. Nequi: 300 000 0000 a nombre de MAN*** TAV***';
const motivos = (conv, lead = {}, peds = [], extra = {}) => {
  const r = v.detectar({ convs: { a: conv }, leads: { a: lead }, pedidos: peds.map((p) => ({ phone: 'a', ...p })), ahora, ...extra });
  return r.length ? r[0].motivos : [];
};
const tiene = (n, m, r) => c(n, r.includes(m), r), nada = (n, r) => c(n, r.length === 0, r);

(async () => {
  // Pagos
  tiene('comprobante en revisión', 'comprobante_sin_validar', motivos(chat(['cliente', 20, '📷 [Comprobante enviado]'], ['bot', 19, 'Recibí tu comprobante 🙌']), {}, [{ status: 'PENDIENTE', createdAt: ahora - 19 * MIN }]));
  nada('comprobante recién llegado', motivos(chat(['cliente', 3, '📷 [Comprobante enviado]'], ['bot', 2, 'Recibí tu comprobante 🙌']), {}, [{ status: 'PENDIENTE', createdAt: ahora - 2 * MIN }]));
  tiene('aprobado sin entrega', 'pago_sin_entrega', motivos(chat(['cliente', 20, '📷 [Comprobante enviado]'], ['bot', 19, 'Recibí tu imagen']), {}, [{ status: 'VERIFICADO', createdAt: ahora - 19 * MIN, verifiedAt: ahora - 19 * MIN }]));
  nada('aprobado y entregado', motivos(chat(['cliente', 20, '📷 [Comprobante enviado]'], ['bot', 18, 'Tu enlace personal: https://x.co/acceso/abc123']), {}, [{ status: 'VERIFICADO', createdAt: ahora - 19 * MIN, verifiedAt: ahora - 19 * MIN }]));
  tiene('repetido', 'comprobante_rechazado', motivos(chat(['bot', 20, 'Aviso']), {}, [{ status: 'RECHAZADO', createdAt: ahora - 20 * MIN }]));
  nada('lo rechazó el dueño', motivos(chat(['bot', 20, 'Aviso']), {}, [{ status: 'RECHAZADO', createdAt: ahora - 20 * MIN, rejectedAt: ahora - 9 * MIN }]));
  tiene('dice que pagó', 'dice_que_pago', motivos(chat(['bot', 60, CUENTAS], ['cliente', 30, 'Ya hice el pago'], ['bot', 29, 'Envíame la captura 🙌'])));
  // Quiere comprar
  tiene('pide cuentas y no llegan', 'quiere_pagar_sin_datos', motivos(chat(['cliente', 30, 'A qué número consigno'], ['bot', 29, 'Claro que sí 🙌'])));
  nada('pide cuentas y llegan', motivos(chat(['cliente', 30, 'A qué número consigno'], ['bot', 29, CUENTAS])));
  tiene('precio sin respuesta', 'precio_sin_respuesta', motivos(chat(['cliente', 30, '¿Cuánto vale?'], ['bot', 29, 'Es una guía muy completa'])));
  nada('precio respondido', motivos(chat(['cliente', 30, '¿Cuánto vale?'], ['bot', 29, 'Vale $31.900'])));
  tiene('se enfrió', 'se_enfrio', motivos(chat(['bot', 300, CUENTAS], ['cliente', 290, 'Y eso trae recetas de postres?'], ['bot', 289, 'Trae 49 fichas'])));
  nada('dijo que no', motivos(chat(['bot', 300, CUENTAS], ['cliente', 290, 'No gracias'], ['bot', 289, 'Listo'])));
  nada('prometió pagar después', motivos(chat(['bot', 300, CUENTAS], ['cliente', 290, 'Mañana le consigno'], ['bot', 289, 'Listo'])));
  // Sin respuesta
  tiene('sin respuesta', 'cliente_sin_respuesta', motivos(chat(['bot', 60, 'Hola'], ['cliente', 15, 'Trae lista de proveedores?'])));
  nada('solo "ok gracias"', motivos(chat(['bot', 60, 'Hola'], ['cliente', 15, 'Ok gracias'])));
  nada('sticker', motivos(chat(['bot', 60, 'Hola'], ['cliente', 15, '📎 [Archivo tipo sticker recibido]'])));
  tiene('en pausa', 'pausado_sin_atender', motivos({ ...chat(['bot', 90, 'Hola'], ['cliente', 60, 'Me arma el combo?']), pausado: true }));
  nada('pidió no más mensajes', motivos(chat(['bot', 60, 'Hola'], ['cliente', 15, 'Trae proveedores?']), { optOut: true }));
  tiene('espera persona', 'espera_persona', motivos(chat(['cliente', 100, 'Quiero un asesor'], ['bot', 99, 'Una persona te escribe']), { pidePersona: ahora - 99 * MIN }));
  // Fallas del bot
  tiene('frase de falla', 'frase_de_falla', motivos(chat(['cliente', 30, 'Hola'], ['bot', 29, 'Déjame confirmarte eso y te respondo en un momento 🙌'])));
  tiene('razonamiento interno', 'bot_raro', motivos(chat(['cliente', 30, 'Hola'], ['bot', 29, 'El cliente pregunta por otro tema, según las reglas debo ofrecer la muestra.'])));
  nada('respuesta normal', motivos(chat(['cliente', 30, 'Hola'], ['bot', 29, 'Cuando tengas un cliente nuevo, la guía te enseña a cotizarle 🙌'])));
  tiene('promesa sin archivo', 'promesa_sin_archivo', motivos(chat(['cliente', 30, 'Muestra'], ['bot', 29, 'Ya te dejo la muestra por este chat 🙌'])));
  nada('promesa con archivo', motivos(chat(['cliente', 30, 'Muestra'], ['bot', 29, 'Ya te dejo la muestra por este chat 🙌'], ['bot', 29, '📄 [Documento] Muestra'])));
  const base = chat(['cliente', 30, 'Hola'], ['bot', 29, 'Hola 🙌']);
  tiene('entrega fallida', 'error_tecnico', motivos(base, {}, [], { entregas: [{ status: 'failed', recipientId: 'a', timestamp: ahora - 29 * MIN, errors: [{ code: 131000 }] }] }));
  nada('tope de mercadeo de Meta', motivos(base, {}, [], { entregas: [{ status: 'failed', recipientId: 'a', timestamp: ahora - 29 * MIN, errors: [{ code: 131049 }] }] }));
  wa.anotarError('flujo', 'a', 'x');
  tiene('error del flujo', 'error_tecnico', motivos(base, {}, [], { errores: wa.errores }));
  c('el diagnóstico no muestra el teléfono', !('tel' in JSON.parse(JSON.stringify(wa.errores[0]))));
  nada('chat viejo', motivos(chat(['bot', 3000, 'Hola'], ['cliente', 2000, 'Trae proveedores?'])));
  const orden = v.detectar({ convs: { a: chat(['bot', 60, 'Hola'], ['cliente', 15, 'Trae proveedores?']), b: chat(['cliente', 40, 'x1']) }, pedidos: [{ phone: 'b', status: 'PENDIENTE', createdAt: ahora - 30 * MIN }], ahora });
  c('primero lo de pagos', orden[0].tel === 'b', orden);

  // Vuelta completa
  const tel = '573001112233';
  store.agregarMensaje(tel, { from: 'bot', text: 'Hola', timestamp: ahora - 60 * MIN });
  store.agregarMensaje(tel, { from: 'cliente', text: 'Mi número es 3009998877 y mi correo ana@correo.com, trae proveedores?', timestamp: ahora - 15 * MIN });
  const antes = JSON.stringify([store.getLead(tel), store.todasLasConversaciones()]);
  modo = 'falla';
  let r = await v.vuelta();
  c('si Claude falla, no se pierde el caso', r.revisados === 0 && r.error && v.resumen().alertas.length === 0, r);
  modo = 'ok'; pedidos = [];
  r = await v.vuelta();
  c('revisa y guarda', r.revisados === 1 && v.resumen().alertas.length === 1 && v.resumen().mejoras.length === 1, r);
  const env = JSON.stringify(pedidos[0]);
  c('a Claude no van teléfonos ni correos', !/3009998877|573001112233|ana@correo/.test(env));
  c('modelo y formato', pedidos[0].model === 'claude-opus-5-5' && pedidos[0].output_config.format.type === 'json_schema' && pedidos[0].output_config.effort === 'medium');
  c('no toca chats ni leads', JSON.stringify([store.getLead(tel), store.todasLasConversaciones()]) === antes);
  r = await v.vuelta();
  c('no repite lo visto', r.marcados === 0 && pedidos.length === 1, r);
  c('gasto anotado', Math.abs(v.resumen().gastoHoyUsd - 0.018) < 1e-6, v.resumen().gastoHoyUsd);
  c('"desde" trae solo lo nuevo', v.resumen(Date.now() + 1000).alertas.length === 0);
  process.env.VIGILANTE_TOPE_USD_DIA = '0.01';
  store.agregarMensaje(tel, { from: 'cliente', text: 'Y sirve para un local pequeño?', timestamp: ahora - 10 * MIN });
  r = await v.vuelta();
  c('con el tope no gasta', pedidos.length === 1 && /tope/.test(r.error), r);
  process.env.VIGILANTE_TOPE_USD_DIA = '5';
  r = await v.vuelta();
  c('al subir el tope lo revisa', r.revisados === 1, r);
  for (let i = 0; i < 12; i++) { const t = `5730011100${10 + i}`; store.agregarMensaje(t, { from: 'bot', text: CUENTAS, timestamp: ahora - 5 * H }); store.agregarMensaje(t, { from: 'cliente', text: 'Trae recetas de postres?', timestamp: ahora - 4 * H }); store.agregarMensaje(t, { from: 'bot', text: 'Sí', timestamp: ahora - 4 * H + 1 }); }
  await v.vuelta(); await v.vuelta(); await v.vuelta();
  c('máximo 8 enfriados al día', v.resumen().dias[apoyo.hoy()].enfriados === 8, v.resumen().dias);
  c('horario', v.enHorario(Date.UTC(2026, 0, 1, 15)) && !v.enHorario(Date.UTC(2026, 0, 1, 8)));
  console.log(`${ok} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
