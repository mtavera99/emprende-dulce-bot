// 27-dic: transferencia SPEI directa a la cuenta mexicana del dueño (CLABE cargada en el panel).
// Lee el comprobante de un banco mexicano. Si el destino y el valor cuadran, el bot entrega solo (igual que en Colombia, decisión del
// dueño); si algo no cuadra, queda en "Pagos por verificar".
// 28-dic (dueño): en SPEI el nombre del beneficiario lo escribe quien paga ("guia bambu", "libros"): si se ven los últimos 4 números de
// la cuenta y son los nuestros, el nombre no importa. Sin la cuenta a la vista, el nombre sí tiene que cuadrar.
const { fetchReintento } = require('./reintento');

const soloDigitos = (v) => String(v || '').replace(/\D/g, '');

// 18 dígitos con dígito de control (pesos 3-7-1)
function clabeValida(v) {
  const c = String(v || '').replace(/[\s-]/g, '');
  if (!/^\d{18}$/.test(c)) return false;
  const suma = [...c.slice(0, 17)].reduce((s, d, i) => s + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0);
  return (10 - (suma % 10)) % 10 === Number(c[17]);
}
// Lo que se pega en el panel puede traer texto ("CLABE: 6461 8…"): se queda con los 18 números. Si no hay una CLABE válida, devuelve lo que haya
function sacarClabe(v) {
  const t = String(v || '').normalize('NFKC');
  const ok = (t.match(/\d(?:[\s.-]*\d){17}(?!\d)/g) || []).map(soloDigitos).find(clabeValida);
  return ok || soloDigitos(t) || t.trim();
}
const BANCOS = { 646: 'STP', 710: 'NVIO', 722: 'Mercado Pago', 723: 'Cuenca', 728: 'Spin by OXXO' };
const bancoDe = (clabe) => BANCOS[soloDigitos(clabe).slice(0, 3)] || '';

const palabras = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(Boolean);
// "Manuel Tavera" → "MAN*** TAV***": así se le muestra al cliente, para que el nombre completo no sirva para armar comprobantes falsos
const taparTitular = (v) => String(v || '').trim().split(/\s+/).filter(Boolean).map((p) => p.slice(0, 3).toUpperCase() + '***').join(' ');
// ¿El beneficiario del comprobante es el titular? Vale completo, con segundo nombre, tapado ("MAN*** TAV***", "M*** T***") o "Man Tav".
// En SPEI ese nombre lo escribe quien paga. null = el comprobante no lo muestra
function titularCuadra(beneficiario, titular) {
  const b = palabras(beneficiario), t = palabras(titular);
  if (!b.length || !t.length) return null;
  const hallados = t.filter((x) => b.some((y) => x.startsWith(y))).length;
  return hallados >= Math.min(b.length, t.length, 2);
}

const PROMPT = `Eres un auditor de pagos en México (SPEI, BBVA, Banamex, Santander, Banorte, Nu, Mercado Pago, Spin, tickets de OXXO).
Analiza la imagen y responde ÚNICAMENTE un JSON estricto con:
{"es_comprobante": boolean, "tipo": "transferencia" | "ticket_oxxo" | "tarjeta" | "otro", "banco": string, "monto": number, "cuenta_destino": string, "beneficiario": string, "ordenante": string, "referencia": string, "fecha": string, "estado": "exitosa" | "pendiente" | "rechazada" | "no_se_ve", "solo_comision": boolean}
Reglas:
1. "es_comprobante": true solo si se ve el comprobante de una transferencia, un depósito o un pago. Una foto cualquiera, un anuncio o la pantalla antes de confirmar el envío: false.
2. "tipo": "ticket_oxxo" si es un recibo de caja o una referencia de OXXO; "tarjeta" si es un pago con tarjeta o en una página de pago.
3. "monto": lo transferido en pesos mexicanos, sin la comisión (149 si dice $149.00). En un ticket de caja, "Efectivo", "Pago" y "Cambio" son el billete que entregó y la vuelta: nunca son el monto; usa el valor del depósito o servicio pagado, o el Total.
4. "cuenta_destino": los dígitos visibles de la cuenta, CLABE o tarjeta que RECIBE (si está enmascarada, solo los que se ven). Si no se ve, "".
5. "beneficiario": nombre de quien recibe. "ordenante": nombre de quien envía. Si no se ve, "".
6. "referencia": la clave de rastreo; si no está, el folio o número de operación.
7. "estado": "pendiente" si dice en proceso, programada o por confirmar. En un ticket_oxxo: "exitosa" solo si es el recibo de la caja con el pago ya hecho (dice pagada, trae hora y cajero o folio); "pendiente" si es apenas la referencia o el código de barras para ir a pagar.
8. "solo_comision": true si en el ticket_oxxo lo único cobrado es una comisión (el Total es la comisión) y no aparece el depósito o servicio pagado. En los demás casos, false.
No inventes nada.`;

// null = no se pudo leer
async function leer(buffer, mimeType = 'image/jpeg') {
  if (!buffer || !buffer.length) return null;
  const G = 'https://generativelanguage.googleapis.com';
  const intentos = [
    [process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL || 'gemini-3.8-flash', process.env.GEMINI_BASE_URL || G],
    [process.env.GEMINI_AUDIO_API_KEY, process.env.GEMINI_AUDIO_MODEL || 'gemini-3.8-flash', G]
  ].filter(([k]) => k);
  for (const [key, model, base] of intentos) {
    try {
      const res = await fetchReintento(`${base.replace(/\/$/, '')}/v1beta/models/${model.trim()}:generateContent?key=${key.trim()}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType, data: buffer.toString('base64') } }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 }
        })
      });
      if (!res.ok) { console.error(`[SPEI] Lectura del comprobante: HTTP ${res.status}`); continue; }
      const data = await res.json();
      const t = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      const j = JSON.parse(t.replace(/^\s*```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
      if (j && typeof j.es_comprobante === 'boolean') return j;
    } catch (e) { console.error('[SPEI] No se pudo leer el comprobante:', e.message); }
  }
  return null;
}

// Qué hay que mirar antes de aprobar. avisos: lo que no cuadra (lista vacía = todo coincide en la imagen)
function evaluar(j, { precio, clabe, titular = '', repetida = false }) {
  const monto = Number(j && j.monto) || 0;
  const dest = soloDigitos(j && j.cuenta_destino);
  const avisos = [];
  const corto = monto > 0 && monto < precio - 1;
  // Los comprobantes enmascaran la cuenta: se comparan los últimos dígitos que se vean (3 o más)
  const otraCuenta = dest.length >= 3 && !(dest.length >= 18 ? dest === clabe : clabe.endsWith(dest.slice(-4)));
  const estado = (j && j.estado) || 'no_se_ve';
  const nombre = titularCuadra(j && j.beneficiario, titular);
  const cuentaCuadra = dest.length >= 4 && !otraCuenta;
  const otroTitular = nombre === false && !cuentaCuadra;
  if (repetida) avisos.push('⚠️ esa clave de rastreo ya se usó en otra compra');
  if (otraCuenta) avisos.push(`⚠️ la cuenta de destino termina en ${dest.slice(-4)} y la tuya en ${clabe.slice(-4)}`);
  if (otroTitular) avisos.push(`⚠️ el beneficiario (${String(j.beneficiario).slice(0, 60)}) no es el titular de tu cuenta`);
  if (nombre === null && dest.length < 3) avisos.push('no se ve a quién se le envió');
  if (corto) avisos.push(`⚠️ el valor es menor al precio ($${precio} MXN)`);
  if (!monto) avisos.push('no se lee el valor');
  if (estado === 'rechazada') avisos.push('⚠️ sale como rechazada');
  if (estado === 'pendiente') avisos.push('sale en proceso o programada');
  return { monto, corto, otraCuenta, otroTitular, cuentaCuadra, estado, avisos };
}

module.exports = { sacarClabe, taparTitular, titularCuadra, clabeValida, bancoDe, leer, evaluar, soloDigitos };
