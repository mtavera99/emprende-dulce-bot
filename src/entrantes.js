// 27-dic: mensajes que se perdían cuando el bot se reiniciaba (cada publicación en Render lo apaga y lo prende).
// Meta ya había recibido el "OK", así que no los volvía a mandar y el cliente quedaba sin respuesta.
//  1. Cada mensaje queda anotado en entrantes.json mientras se atiende y se borra al terminar.
//  2. Al apagarse (SIGTERM), el bot deja de recibir y espera hasta 25 s a que terminen las respuestas en curso.
//  3. Al prender, atiende lo que quedó anotado y sin respuesta (últimos 30 min, máximo 2 intentos por mensaje).
const fs = require('fs');
const path = require('path');
const store = require('./store');

const ARCHIVO = path.join(store.getDir(), 'entrantes.json');
const MAX_MIN = 30;
const ESPERA_CIERRE = 25000;

let lista = [];
try { if (fs.existsSync(ARCHIVO)) lista = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')) || []; } catch (e) { console.warn('[ENTRANTES] No se leyó el archivo:', e.message); }
if (!Array.isArray(lista)) lista = [];
const deAntes = lista.slice(); // lo que dejó sin terminar el proceso anterior

function guardar() {
  try {
    fs.writeFileSync(`${ARCHIVO}.tmp`, JSON.stringify(lista));
    fs.renameSync(`${ARCHIVO}.tmp`, ARCHIVO);
  } catch (e) { console.warn('[ENTRANTES] No se guardó:', e.message); }
}

// Meta a veces entrega el mismo mensaje dos veces: el segundo no se atiende
const vistos = new Set(lista.map((x) => x.id));
function repetido(id) {
  if (!id) return false;
  if (vistos.has(id)) return true;
  vistos.add(id);
  if (vistos.size > 2000) vistos.delete(vistos.values().next().value);
  return false;
}

// Anota el mensaje, lo atiende y lo borra al terminar (aunque falle: las fallas ya las maneja _respaldoError)
async function atender(flow, phone, message, ficha = null) {
  const f = ficha || { id: message.id || `${phone}-${Date.now()}`, phone, message, at: Date.now(), intentos: 0 };
  f.intentos += 1;
  if (!lista.includes(f)) lista.push(f);
  guardar();
  try { return await flow.handleIncomingMessage(phone, message); }
  finally { lista = lista.filter((x) => x !== f); guardar(); }
}

// Cómo quedó ese mensaje en el chat: el texto que guarda el bot según el tipo
function coincide(m, message) {
  if (message.type === 'text') return m.type === 'text' && m.text === (message.text?.body || '').trim();
  if (message.type === 'interactive') return m.type === 'button' && m.text === `🔘 ${message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || ''}`;
  if (message.type === 'voice') return m.type === 'audio';
  if (message.type === 'document') return m.type === 'image' || m.type === 'document';
  return m.type === message.type;
}

// ¿Se atiende de nuevo? 'si' | 'respondido' | 'viejo' | 'intentos' | 'pago' (el pedido ya se creó: lo mira una persona)
function decidir(f, ahora = Date.now()) {
  if (!f || !f.phone || !f.message) return 'viejo';
  if (ahora - f.at > MAX_MIN * 60000) return 'viejo';
  if (f.intentos >= 2) return 'intentos';
  const msgs = (store.obtenerConversacion(f.phone) || {}).messages || [];
  const i = msgs.findIndex((m) => m.from === 'cliente' && (m.timestamp || 0) >= f.at && coincide(m, f.message));
  if (i < 0) return 'si'; // no alcanzó ni a guardarse
  if (msgs.slice(i + 1).some((m) => m.from !== 'cliente')) return 'respondido';
  if (['image', 'document'].includes(f.message.type) && store.pedidosDeTelefono(f.phone).some((p) => Math.max(p.createdAt || 0, p.updatedAt || 0) >= f.at)) return 'pago';
  return 'si';
}

// Quita del chat la copia sin responder para que no salga dos veces al atenderlo de nuevo
function quitarCopia(f) {
  const conv = store.obtenerConversacion(f.phone);
  const i = (conv.messages || []).findIndex((m) => m.from === 'cliente' && (m.timestamp || 0) >= f.at && coincide(m, f.message));
  if (i >= 0) conv.messages.splice(i, 1);
}

async function recuperar(flow) {
  const pendientes = deAntes.splice(0);
  if (!pendientes.length) return { atendidos: 0, total: 0 };
  // Primero se decide todo y después se contesta: la respuesta a uno no puede hacer ver a otro como respondido
  const plan = pendientes.map((f) => [f, decidir(f)]);
  for (const [f, d] of plan) {
    if (d === 'si') { quitarCopia(f); continue; }
    lista = lista.filter((x) => x !== f);
    if (d === 'pago' || d === 'intentos') { store.marcarAtendido(f.phone, false); store.saveLead(f.phone, { pidePersona: Date.now() }); }
  }
  guardar();
  const si = plan.filter(([, d]) => d === 'si');
  console.log(`[ENTRANTES] Quedaron ${plan.length} mensajes del reinicio: ${si.length} por contestar (${plan.map(([, d]) => d).join(', ')})`);
  // Por número van en orden (los encola handleIncomingMessage); entre números, a la vez
  await Promise.all(si.map(([f]) => atender(flow, f.phone, f.message, f).catch((e) => console.error('[ENTRANTES]', e.message))));
  return { atendidos: si.length, total: plan.length };
}

// Al apagarse: no recibe más y espera a que terminen las respuestas en curso
function alCerrar(server, salir = (c) => process.exit(c), espera = ESPERA_CIERRE) {
  let cerrando = false;
  return async () => {
    if (cerrando) return;
    cerrando = true;
    const n = lista.length;
    console.log(`[ENTRANTES] El bot se va a apagar: espera ${n} mensaje(s) en curso`);
    try { server.close(); } catch (e) { /* ya cerrado */ }
    const fin = Date.now() + espera;
    while (lista.length && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
    console.log(`[ENTRANTES] Apagado${lista.length ? `; quedan ${lista.length} para cuando vuelva` : ' sin pendientes'}`);
    salir(0);
  };
}

module.exports = { atender, repetido, recuperar, alCerrar, decidir, enCurso: () => lista.length };
