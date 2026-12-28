// 27-dic (pedido del dueño): notas de voz grabadas desde el panel, para clientes que no pueden leer o escribir.
// Chrome graba en WebM y WhatsApp solo acepta Ogg: el audio (Opus) es el mismo, aquí se cambia el envoltorio sin volver a
// comprimir. El iPhone puede grabar en MP4, que WhatsApp recibe como archivo de audio normal.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('./store');

// --- WebM → Ogg --------------------------------------------------------------
// Elementos que solo agrupan a otros: se entra en ellos. El resto se lee o se salta por su tamaño.
const GRUPOS = new Set(['18538067', '1f43b675', '1654ae6b', 'ae', 'a0']);

function paquetesWebm(b) {
  let i = 0;
  let cabeza = null;
  const paquetes = [];
  while (i < b.length) {
    const largoId = Math.clz32(b[i]) - 23;
    if (largoId < 1 || largoId > 4) break;
    const id = b.toString('hex', i, i + largoId);
    i += largoId;
    if (i >= b.length) break;
    const largoT = Math.clz32(b[i]) - 23;
    if (largoT < 1 || largoT > 8 || i + largoT > b.length) break;
    let tam = b[i] & (0xff >> largoT);
    let sinFin = tam === (0xff >> largoT);
    for (let k = 1; k < largoT; k++) { tam = tam * 256 + b[i + k]; if (b[i + k] !== 0xff) sinFin = false; }
    i += largoT;
    if (GRUPOS.has(id)) continue;
    if (sinFin) break;
    const fin = Math.min(i + tam, b.length);
    if (id === '63a2') cabeza = b.subarray(i, fin); // CodecPrivate = OpusHead
    if (id === 'a3' || id === 'a1') {
      const pista = Math.clz32(b[i]) - 23;
      if (((b[i + pista + 2] >> 1) & 3) === 0 && i + pista + 3 < fin && i + tam <= b.length) paquetes.push(b.subarray(i + pista + 3, fin));
    }
    i = fin;
  }
  return { cabeza, paquetes };
}

// Duración de un paquete Opus en muestras de 48 kHz
function muestras(p) {
  const c = p[0] >> 3;
  const cuadro = c < 12 ? [480, 960, 1920, 2880][c % 4] : c < 16 ? [480, 960][c % 2] : [120, 240, 480, 960][c % 4];
  const n = (p[0] & 3) === 0 ? 1 : (p[0] & 3) < 3 ? 2 : (p[1] || 0) & 63;
  return cuadro * n;
}

const CRC = Array.from({ length: 256 }, (_, n) => { let r = n << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
function crc(b) { let r = 0; for (const x of b) r = ((r << 8) ^ CRC[((r >>> 24) ^ x) & 255]) >>> 0; return r; }

function webmAOgg(b) {
  const { cabeza, paquetes } = paquetesWebm(b);
  if (!cabeza || cabeza.toString('latin1', 0, 8) !== 'OpusHead' || !paquetes.length) throw new Error('la grabación no se pudo leer');
  const serie = crypto.randomBytes(4).readUInt32LE();
  const salida = [];
  let num = 0;
  const pagina = (pqs, granulo, tipo) => {
    const seg = [];
    for (const p of pqs) { let n = p.length; while (n >= 255) { seg.push(255); n -= 255; } seg.push(n); }
    const h = Buffer.alloc(27 + seg.length);
    h.write('OggS', 0, 'latin1'); h[5] = tipo; h.writeBigUInt64LE(BigInt(granulo), 6); h.writeUInt32LE(serie, 14); h.writeUInt32LE(num++, 18); h[26] = seg.length;
    Buffer.from(seg).copy(h, 27);
    const pg = Buffer.concat([h, ...pqs]);
    pg.writeUInt32LE(crc(pg), 22);
    salida.push(pg);
  };
  const marca = Buffer.from('novika');
  const tags = Buffer.concat([Buffer.from('OpusTags'), Buffer.from([marca.length, 0, 0, 0]), marca, Buffer.alloc(4)]);
  pagina([cabeza], 0, 2);
  pagina([tags], 0, 0);
  let total = 0, lote = [], segs = 0;
  paquetes.forEach((p, i) => {
    const s = Math.floor(p.length / 255) + 1;
    if (segs + s > 255 || lote.length >= 50) { pagina(lote, total, 0); lote = []; segs = 0; }
    lote.push(p); segs += s; total += muestras(p);
    if (i === paquetes.length - 1) pagina(lote, total, 4);
  });
  return { ogg: Buffer.concat(salida), segundos: total / 48000 };
}

// Deja la grabación lista para WhatsApp: { buffer, ext, segundos }
function preparar(b) {
  if (!Buffer.isBuffer(b) || b.length < 600) throw new Error('la grabación quedó vacía');
  if (b.toString('latin1', 0, 4) === 'OggS') return { buffer: b, ext: 'ogg' };
  if (b.readUInt32BE(0) === 0x1a45dfa3) { const r = webmAOgg(b); return { buffer: r.ogg, ext: 'ogg', segundos: r.segundos }; }
  if (b.toString('latin1', 4, 8) === 'ftyp') return { buffer: b, ext: 'm4a' };
  throw new Error('formato de audio no reconocido');
}

// --- Envío -------------------------------------------------------------------
// WhatsApp baja el audio de un enlace: uno al azar que deja de servir a la hora
const enlaces = new Map();
function enlace(archivo, ext) {
  const t = crypto.randomBytes(18).toString('base64url');
  enlaces.set(t, { archivo, hasta: Date.now() + 3600e3 });
  for (const [k, v] of enlaces) if (v.hasta < Date.now()) enlaces.delete(k);
  return `${require('./ventas').host()}/voz/${t}.${ext}`;
}
function archivoDe(t) { const e = enlaces.get(String(t)); return e && e.hasta > Date.now() ? e.archivo : null; }

async function enviar(wa, phone, grabacion) {
  const conv = store.todasLasConversaciones()[phone];
  if (!conv) throw new Error('ese chat no existe');
  if (Date.now() - store.ultimoDelCliente(conv) > 24 * 3600e3) throw new Error('pasaron más de 24 horas desde su último mensaje y WhatsApp ya no deja escribirle');
  const a = preparar(grabacion);
  const nombre = `${String(phone).replace(/\D/g, '')}_${Date.now()}.${a.ext}`;
  const archivo = path.join(store.dataDir(), 'media', nombre);
  fs.writeFileSync(archivo, a.buffer);
  await wa.sendAudio(phone, enlace(archivo, a.ext));
  const seg = a.segundos ? ` ${Math.floor(a.segundos / 60)}:${String(Math.round(a.segundos % 60)).padStart(2, '0')}` : '';
  store.agregarMensaje(phone, { from: 'operador', text: `🎙️ [Nota de voz${seg}]`, type: 'audio', mediaUrl: `/panel/media/${nombre}` });
  // Igual que al responder por escrito: el chat queda en manos de la persona
  store.setPaused(phone, true);
  store.marcarAtendido(phone, true);
  if ((store.getLead(phone) || {}).pidePersona) store.saveLead(phone, { pidePersona: null });
  return { segundos: a.segundos || null };
}

module.exports = { webmAOgg, preparar, enviar, archivoDe };
