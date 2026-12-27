// 27-dic: transferencia SPEI directa a la cuenta mexicana del dueño (CLABE cargada en el panel).
// Lee el comprobante de un banco mexicano y dice qué revisar. NO entrega solo: el pago queda en "Pagos por verificar" y el dueño
// lo aprueba cuando ve la plata en su cuenta.
const { fetchReintento } = require('./reintento');

const soloDigitos = (v) => String(v || '').replace(/\D/g, '');

// 18 dígitos con dígito de control (pesos 3-7-1)
function clabeValida(v) {
  const c = String(v || '').replace(/[\s-]/g, '');
  if (!/^\d{18}$/.test(c)) return false;
  const suma = [...c.slice(0, 17)].reduce((s, d, i) => s + ((Number(d) * [3, 7, 1][i % 3]) % 10), 0);
  return (10 - (suma % 10)) % 10 === Number(c[17]);
}
const BANCOS = { 646: 'STP', 710: 'NVIO', 722: 'Mercado Pago', 723: 'Cuenca', 728: 'Spin by OXXO' };
const bancoDe = (clabe) => BANCOS[soloDigitos(clabe).slice(0, 3)] || '';

const PROMPT = `Eres un auditor de pagos en México (SPEI, BBVA, Banamex, Santander, Banorte, Nu, Mercado Pago, Spin, tickets de OXXO).
Analiza la imagen y responde ÚNICAMENTE un JSON estricto con:
{"es_comprobante": boolean, "tipo": "transferencia" | "ticket_oxxo" | "tarjeta" | "otro", "banco": string, "monto": number, "cuenta_destino": string, "beneficiario": string, "ordenante": string, "referencia": string, "fecha": string, "estado": "exitosa" | "pendiente" | "rechazada" | "no_se_ve"}
Reglas:
1. "es_comprobante": true solo si se ve el comprobante de una transferencia, un depósito o un pago. Una foto cualquiera, un anuncio o la pantalla antes de confirmar el envío: false.
2. "tipo": "ticket_oxxo" si es un recibo de caja o una referencia de OXXO; "tarjeta" si es un pago con tarjeta o en una página de pago.
3. "monto": lo transferido en pesos mexicanos, sin la comisión (149 si dice $149.00).
4. "cuenta_destino": los dígitos visibles de la cuenta, CLABE o tarjeta que RECIBE (si está enmascarada, solo los que se ven). Si no se ve, "".
5. "beneficiario": nombre de quien recibe. "ordenante": nombre de quien envía. Si no se ve, "".
6. "referencia": la clave de rastreo; si no está, el folio o número de operación.
7. "estado": "pendiente" si dice en proceso, programada o por confirmar.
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
function evaluar(j, { precio, clabe, repetida = false }) {
  const monto = Number(j && j.monto) || 0;
  const dest = soloDigitos(j && j.cuenta_destino);
  const avisos = [];
  const corto = monto > 0 && monto < precio - 1;
  // Los comprobantes enmascaran la cuenta: se comparan los últimos dígitos que se vean (3 o más)
  const otraCuenta = dest.length >= 3 && !(dest.length >= 18 ? dest === clabe : clabe.endsWith(dest.slice(-4)));
  const estado = (j && j.estado) || 'no_se_ve';
  if (repetida) avisos.push('⚠️ esa clave de rastreo ya se usó en otra compra');
  if (otraCuenta) avisos.push(`⚠️ la cuenta de destino termina en ${dest.slice(-4)} y la tuya en ${clabe.slice(-4)}`);
  if (corto) avisos.push(`⚠️ el valor es menor al precio ($${precio} MXN)`);
  if (!monto) avisos.push('no se lee el valor');
  if (estado === 'rechazada') avisos.push('⚠️ sale como rechazada');
  if (estado === 'pendiente') avisos.push('sale en proceso o programada');
  return { monto, corto, otraCuenta, estado, avisos };
}

module.exports = { clabeValida, bancoDe, leer, evaluar, soloDigitos };
