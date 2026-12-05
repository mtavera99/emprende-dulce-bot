// ============================================================================
// Meta Conversions API (CAPI) — Envío automático de eventos Purchase (Compra)
// ----------------------------------------------------------------------------
// Variables de entorno en Render:
//   META_PIXEL_ID      (ej. 1620320046038812)
//   META_CAPI_TOKEN    (Token de Meta con permiso ads_management / CAPI)
//   META_TEST_EVENT_CODE (opcional, solo para depurar en Eventos de Meta)
//   META_WABA_ID       (ID de la cuenta de WhatsApp Business: Meta lo pide para atribuir
//                       eventos business_messaging de anuncios Click-to-WhatsApp)
// ============================================================================
const crypto = require('crypto');

const API_VERSION = 'v22.0';
const DEFAULT_PIXEL_ID = '1620320046038812';

function sha256(val) {
  return crypto.createHash('sha256').update(String(val || '').trim().toLowerCase()).digest('hex');
}

// País del número (México, Ecuador...) o Colombia por defecto
function paisDe(cleanPhone) {
  try {
    const p = require('./internacional').pais(cleanPhone);
    return p ? p.codigo.toLowerCase() : 'co';
  } catch (_) { return 'co'; }
}

// Datos del cliente para que Meta empareje el evento con quien hizo clic en el anuncio.
// Sin ctwa_clid + whatsapp_business_account_id la calidad de coincidencia de Purchase queda en 0/10.
function datosUsuario(cleanPhone, ctwaClid) {
  const userData = {
    ph: [sha256(cleanPhone)],
    external_id: [sha256(cleanPhone)],
    country: [sha256(paisDe(cleanPhone))]
  };
  if (ctwaClid) {
    userData.ctwa_clid = String(ctwaClid);
    const waba = (process.env.META_WABA_ID || '').trim();
    if (waba) userData.whatsapp_business_account_id = waba;
  }
  return userData;
}

function getConfig() {
  const pixelId = (process.env.META_PIXEL_ID || DEFAULT_PIXEL_ID).trim();
  const token = (process.env.META_CAPI_TOKEN || '').trim();
  const testCode = (process.env.META_TEST_EVENT_CODE || '').trim();
  return { pixelId, token, testCode, enabled: Boolean(pixelId && token) };
}

/**
 * Envía un evento Purchase a Meta CAPI cuando se confirma/entrega un pedido.
 * Nunca lanza excepciones para no afectar la entrega por WhatsApp.
 */
async function sendPurchase({ phone, pedido, lead, producto }) {
  const cfg = getConfig();
  if (!cfg.enabled) return { ok: false, skipped: true, reason: 'META_CAPI_TOKEN no configurado' };

  try {
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    // Ventas en dólares (Whop): se reporta el valor real en USD
    const enUsd = !!(pedido && pedido.moneda === 'USD' && Number(pedido.montoUsd) > 0);
    const value = enUsd ? Number(pedido.montoUsd) : (Number(pedido && pedido.amount) || 0);
    const currency = enUsd ? 'USD' : 'COP';
    if (!cleanPhone || value <= 0) return { ok: false, skipped: true, reason: 'Datos incompletos' };

    const ref = (lead && lead.referral) || {};
    const ctwaClid = (lead && lead.ctwaClid) || ref.ctwa_clid || (pedido && pedido.origen && pedido.origen.ctwaClid) || null;
    const prodId = producto || (pedido && pedido.producto) || (lead && lead.producto) || 'moldes';
    const eventId = `purchase_${(pedido && pedido.id) || `${cleanPhone}_${Date.now()}`}`;

    const userData = datosUsuario(cleanPhone, ctwaClid);

    const event = {
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId,
      action_source: ctwaClid ? 'business_messaging' : 'other',
      user_data: userData,
      custom_data: {
        currency,
        value,
        content_name: prodId,
        content_ids: [prodId],
        content_type: 'product'
      }
    };
    if (ctwaClid) event.messaging_channel = 'whatsapp';

    const payload = { data: [event] };
    if (cfg.testCode) payload.test_event_code = cfg.testCode;

    const url = `https://graph.facebook.com/${API_VERSION}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.token)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[META CAPI ERROR] HTTP ${res.status}:`, JSON.stringify(body).slice(0, 250));
      return { ok: false, status: res.status, error: body };
    }
    console.log(`[META CAPI] ✅ Purchase enviado (${value} ${currency}, ${prodId}, ctwa=${ctwaClid ? 'sí' : 'no'}, events_received=${body.events_received})`);
    return { ok: true, events_received: body.events_received, fbtrace_id: body.fbtrace_id };
  } catch (err) {
    console.error('[META CAPI ERROR]:', err.message);
    return { ok: false, error: err.message };
  }
}

/**
 * Envía un evento InitiateCheckout a Meta CAPI cuando el cliente pide los datos de pago.
 * Nunca lanza excepciones para no afectar el flujo de WhatsApp.
 */
async function sendInitiateCheckout({ phone, value, lead, producto, currency = 'COP' }) {
  const cfg = getConfig();
  if (!cfg.enabled) return { ok: false, skipped: true, reason: 'META_CAPI_TOKEN no configurado' };

  try {
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    const val = Number(value) || 0;
    if (!cleanPhone || val <= 0) return { ok: false, skipped: true, reason: 'Datos incompletos' };

    const ref = (lead && lead.referral) || {};
    const ctwaClid = (lead && lead.ctwaClid) || ref.ctwa_clid || null;
    const prodId = producto || (lead && lead.producto) || 'moldes';
    const eventId = `ic_${prodId}_${cleanPhone}_${Math.floor(Date.now() / (6 * 3600 * 1000))}`;

    const userData = datosUsuario(cleanPhone, ctwaClid);

    const event = {
      event_name: 'InitiateCheckout',
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId,
      action_source: ctwaClid ? 'business_messaging' : 'other',
      user_data: userData,
      custom_data: {
        currency,
        value: val,
        content_name: prodId,
        content_ids: [prodId],
        content_type: 'product'
      }
    };
    if (ctwaClid) event.messaging_channel = 'whatsapp';

    const payload = { data: [event] };
    if (cfg.testCode) payload.test_event_code = cfg.testCode;

    const url = `https://graph.facebook.com/${API_VERSION}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.token)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[META CAPI IC ERROR] HTTP ${res.status}:`, JSON.stringify(body).slice(0, 250));
      return { ok: false, status: res.status, error: body };
    }
    console.log(`[META CAPI] ✅ InitiateCheckout enviado (${val} ${currency}, ${prodId}, ctwa=${ctwaClid ? 'sí' : 'no'})`);
    return { ok: true, events_received: body.events_received };
  } catch (err) {
    console.error('[META CAPI IC ERROR]:', err.message);
    return { ok: false, error: err.message };
  }
}

module.exports = { sendPurchase, sendInitiateCheckout, getConfig, sha256, datosUsuario };
