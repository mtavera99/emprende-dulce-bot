// 21-dic: notas de voz grabadas por el dueño, que el bot manda en momentos clave.
// Se guardan en el disco (DATA_DIR/audios/<clave>.ogg) y Meta las baja de /audios/<clave>.ogg.
// Mitad y mitad por el penúltimo dígito del número (la prueba de la muestra usa el último), para medir si suben las ventas.
// Excepción: el audio de la muestra (muestra_envio) le llega a todos, justo después de la muestra.
const fs = require('fs');
const path = require('path');
const store = require('./store');
const ventas = require('./ventas');

const CLAVES = {
  desconfianza: 'Cliente que desconfía ("¿y si me roban?")',
  cuentas: 'Recibió las cuentas y no respondió (seguimiento 1)',
  muestra: 'Recibió la muestra y no respondió (seguimiento 1)',
  muestra_envio: 'Justo después de mandarle la muestra (a todos)'
};
// Estas claves le llegan a todos (no solo a la mitad de la prueba)
const PARA_TODOS = new Set(['muestra_envio']);

function dir() {
  const d = path.join(store.dataDir(), 'audios');
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  return d;
}
const valida = (clave) => Object.prototype.hasOwnProperty.call(CLAVES, clave);
const ruta = (clave) => (valida(clave) ? path.join(dir(), `${clave}.ogg`) : null);
const existe = (clave) => { const r = ruta(clave); return !!r && fs.existsSync(r); };
const url = (clave) => `${ventas.host()}/audios/${clave}.ogg`;

function guardar(clave, buffer) {
  if (!valida(clave)) throw new Error(`clave inválida (usa: ${Object.keys(CLAVES).join(', ')})`);
  if (!Buffer.isBuffer(buffer) || buffer.length < 1000) throw new Error('audio vacío');
  fs.writeFileSync(ruta(clave), buffer);
  return { clave, bytes: buffer.length, url: url(clave) };
}
function borrar(clave) { const r = ruta(clave); if (r && fs.existsSync(r)) fs.unlinkSync(r); }

function lista() {
  return Object.entries(CLAVES).map(([clave, uso]) => ({ clave, uso, cargado: existe(clave), url: existe(clave) ? url(clave) : null }));
}

// Grupo fijo por número: penúltimo dígito par = recibe el audio
function grupo(phone) {
  const d = Number(String(phone || '').replace(/\D/g, '').slice(-2, -1));
  return Number.isFinite(d) && d % 2 === 0 ? 'audio' : 'sin_audio';
}

// Manda el audio una sola vez por cliente y por clave. Devuelve true si salió.
async function enviar(waService, phone, clave) {
  if (process.env.AUDIOS_DUENO_ACTIVO === '0' || !existe(clave)) return false;
  const lead = store.getLead(phone) || {};
  if (lead.intl || (!PARA_TODOS.has(clave) && grupo(phone) !== 'audio')) return false;
  if ((lead.audiosDueno || {})[clave]) return false;
  try {
    await waService.sendAudio(phone, url(clave));
    store.agregarMensaje(phone, { from: 'bot', text: `🎙️ [Audio del dueño: ${clave}]`, type: 'audio' });
    store.saveLead(phone, { audiosDueno: { ...(lead.audiosDueno || {}), [clave]: Date.now() } });
    return true;
  } catch (e) {
    console.error(`[AUDIO DUEÑO] No salió ${clave} a +${phone}:`, e.message);
    return false;
  }
}

module.exports = { CLAVES, valida, ruta, existe, url, guardar, borrar, lista, grupo, enviar };
