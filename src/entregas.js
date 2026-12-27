// 21-dic: evidencia de que sí entregamos. A quien desconfía se le muestran las últimas entregas reales
// del registro de pedidos (producto, hora de pago y en cuánto le llegó), sin nombre ni número del cliente.
const store = require('./store');

const hora = (ms) => new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, ' ').replace('a. m.', 'a. m.').replace('p. m.', 'p. m.');
const diaCO = (ms) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);

function cuando(ms, ahora = Date.now()) {
  const d = diaCO(ms), hoy = diaCO(ahora), ayer = diaCO(ahora - 24 * 3600e3);
  const dia = d === hoy ? 'Hoy' : d === ayer ? 'Ayer' : `${Number(d.slice(8))}-${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(d.slice(5, 7)) - 1]}`;
  return `${dia} ${hora(ms)}`;
}

function nombreDe(p) {
  const guia = p.guia || (p.producto === 'guias' ? (store.getLead(p.phone) || {}).guia : null);
  if (p.producto === 'guias' && !guia) return ''; // sin saber cuál guía no se muestra
  try {
    const n = require('./cambioProducto').nombre(p.producto, guia) || '';
    return n.replace(/^(la |el )/, '').replace(/^gu[ií]a /, 'Guía ').replace(/^./, (c) => c.toUpperCase());
  } catch (e) { return ''; }
}

// Últimas n entregas reales (sin aportes voluntarios ni montos menores a 10.000)
function recientes(n = 4) {
  return store.todosLosPedidos()
    .filter((p) => (p.status === 'VERIFICADO' || p.status === 'ENTREGADO') && p.verifiedAt && p.paymentMethod !== 'OXXO' && !p.aporte && (Number(p.amount) || 0) >= 10000)
    .sort((a, b) => b.verifiedAt - a.verifiedAt)
    .map((p) => ({ nombre: nombreDe(p), at: p.verifiedAt, min: p.createdAt ? Math.max(1, Math.round((p.verifiedAt - p.createdAt) / 60e3)) : null }))
    .filter((x) => x.nombre)
    .slice(0, n);
}

function texto(n = 4, ahora = Date.now()) {
  const rs = recientes(n);
  if (rs.length < 2) return '';
  return '📦 *Últimas entregas* (de nuestro sistema, sin datos de los clientes):\n' +
    rs.map((x) => `• ${cuando(x.at, ahora)} · ${x.nombre} ✅ ${x.min && x.min <= 5 ? 'le llegó en 1 minuto' : 'entregada'}`).join('\n');
}

module.exports = { recientes, texto, cuando };
