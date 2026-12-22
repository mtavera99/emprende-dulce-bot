// 18-dic: un envío que falla por algo pasajero (red, 5xx, límite de velocidad de Meta mientras salen las
// rondas de seguimiento) se reintenta 2 veces (a los 2 s y a los 6 s) antes de darse por perdido.
// Antes la respuesta al cliente se perdía sin dejar rastro.
const errores = [];
function anotarError(tipo, to, detalle) {
  errores.unshift({ at: new Date().toISOString(), tipo, to: String(to || '').slice(-4), detalle: String(detalle || '').slice(0, 300) });
  Object.defineProperty(errores[0], 'tel', { value: String(to || ''), enumerable: false }); // completo solo para el vigilante; no sale en el diagnóstico
  errores.length = Math.min(errores.length, 50);
}
function esPasajero(status, cuerpo) {
  if (status === 429 || status >= 500) return true;
  return /"code":\s*(1|2|4|80007|130429|131000|131016|131056|133004|133005)\b/.test(cuerpo || '');
}
const { fetchReintento } = require('./reintento');
async function fetchConReintento(url, opts, to = '') {
  const pausas = [2000, 6000];
  for (let i = 0; ; i++) {
    let res = null, cuerpo = '', err = null;
    try {
      res = await fetch(url, opts);
      if (res.ok) return res;
      cuerpo = await res.clone().text().catch(() => '');
    } catch (e) { err = e; }
    if (!to) { try { to = JSON.parse(opts.body).to; } catch (e) { /* sin destino */ } }
    const pasajero = err ? true : esPasajero(res.status, cuerpo);
    if (!pasajero || i >= pausas.length) {
      anotarError('envio', to, err ? err.message : `HTTP ${res.status} ${cuerpo}`);
      if (err) throw err;
      return res;
    }
    console.warn(`[WA] Envío a ${to} falló (${err ? err.message : 'HTTP ' + res.status}); reintento ${i + 1} en ${pausas[i] / 1000} s`);
    await new Promise((r) => setTimeout(r, pausas[i]));
  }
}

class WhatsAppService {
  getPhoneNumberId() {
    return process.env.META_PHONE_NUMBER_ID || '';
  }

  getAccessToken() {
    return process.env.META_ACCESS_TOKEN || '';
  }

  getApiUrl() {
    return `https://graph.facebook.com/v21.0/${this.getPhoneNumberId()}/messages`;
  }

  getConfigured() {
    return !!(this.getPhoneNumberId() && this.getAccessToken());
  }

  async sendTextMessage(to, text) {
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación envío texto a ${to} (sin META_ACCESS_TOKEN): ${text.slice(0, 80)}...`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }

    try {
      const res = await fetchConReintento(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: String(to).replace(/\D/g, ''),
          type: 'text',
          text: { body: text, preview_url: true }
        })
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Meta HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      return await res.json();
    } catch (error) {
      console.error(`[WA ERROR] No se pudo enviar texto a ${to}:`, error.message);
      throw error;
    }
  }

  async sendTemplate(to, templateName, languageCode = 'es', components = []) {
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación envío template ${templateName} a ${to}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }

    try {
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(to).replace(/\D/g, ''),
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode }
        }
      };
      if (components && components.length > 0) {
        payload.template.components = components;
      }

      const res = await fetchConReintento(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Meta Template HTTP ${res.status}: ${errText.slice(0, 250)}`);
      }
      return await res.json();
    } catch (error) {
      console.error(`[WA ERROR] No se pudo enviar template ${templateName} a ${to}:`, error.message);
      throw error;
    }
  }

  async sendImage(to, imageUrl, caption = '') {
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación envío imagen a ${to}: ${imageUrl}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }

    try {
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(to).replace(/\D/g, ''),
        type: 'image',
        image: { link: imageUrl }
      };
      if (caption) payload.image.caption = caption;

      const res = await fetchConReintento(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Meta HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      return await res.json();
    } catch (error) {
      console.error(`[WA ERROR] No se pudo enviar imagen a ${to}:`, error.message);
      throw error;
    }
  }

  // 21-dic: nota de voz grabada por el dueño (OGG/Opus, como las de WhatsApp)
  async sendAudio(to, audioUrl) {
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación envío audio a ${to}: ${audioUrl}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }
    const payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(to).replace(/\D/g, ''), type: 'audio', audio: { link: audioUrl } };
    const res = await fetchConReintento(this.getApiUrl(), {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${this.getAccessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Meta HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }
    return await res.json();
  }

  async sendDocument(to, documentUrl, filename, caption = '') {
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación envío documento a ${to}: ${filename}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }

    try {
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(to).replace(/\D/g, ''),
        type: 'document',
        document: {
          link: documentUrl,
          filename: filename
        }
      };
      if (caption) payload.document.caption = caption;

      const res = await fetchConReintento(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Meta HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      return await res.json();
    } catch (error) {
      console.error(`[WA ERROR] No se pudo enviar documento a ${to}:`, error.message);
      throw error;
    }
  }

  async sendButtons(to, bodyText, buttons = []) {
    // Si Meta no acepta los botones se manda el texto; se agregan las opciones para responder con el número
    const conOpciones = /responde \*?1\*?/i.test(bodyText) || !buttons.length ? bodyText
      : `${bodyText}\n\n${buttons.slice(0, 3).map((b, i) => `*${i + 1}* ${b.title}`).join('   ')}\n_Responde con el número de la opción._`;
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación botones a ${to}: ${buttons.map(b => b.title).join(', ')}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }

    try {
      const formattedButtons = buttons.slice(0, 3).map((b, idx) => ({
        type: 'reply',
        reply: {
          id: b.id || `btn_${idx}_${Date.now()}`,
          title: b.title.slice(0, 20)
        }
      }));

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(to).replace(/\D/g, ''),
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: bodyText },
          action: { buttons: formattedButtons }
        }
      };

      const res = await fetchConReintento(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        return await this.sendTextMessage(to, conOpciones);
      }
      return await res.json();
    } catch (error) {
      return await this.sendTextMessage(to, conOpciones);
    }
  }

  // 16-dic: lista de opciones de un toque (máx. 10 filas). Si Meta la rechaza, va como texto numerado.
  async sendList(to, bodyText, buttonText, rows = []) {
    const filas = rows.slice(0, 10);
    const comoTexto = `${bodyText}\n\n${filas.map((r, i) => `*${i + 1}* ${r.title}`).join('\n')}\n_Responde con el número o escríbeme el tema._`;
    if (!this.getConfigured()) {
      console.warn(`[WA DEV] Simulación lista a ${to}: ${filas.map(r => r.title).join(', ')}`);
      return { messages: [{ id: `wamid.sim_${Date.now()}` }] };
    }
    try {
      const payload = {
        messaging_product: 'whatsapp', recipient_type: 'individual', to: String(to).replace(/\D/g, ''), type: 'interactive',
        interactive: {
          type: 'list', body: { text: bodyText },
          action: { button: String(buttonText).slice(0, 20), sections: [{ title: 'Opciones', rows: filas.map(r => ({ id: r.id, title: r.title.slice(0, 24), ...(r.description ? { description: r.description.slice(0, 72) } : {}) })) }] }
        }
      };
      const res = await fetchConReintento(this.getApiUrl(), { method: 'POST', headers: { 'Authorization': `Bearer ${this.getAccessToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) { console.warn('[WA] Lista rechazada:', (await res.text()).slice(0, 200)); return await this.sendTextMessage(to, comoTexto); }
      return await res.json();
    } catch (e) { return await this.sendTextMessage(to, comoTexto); }
  }

  async markAsRead(messageId) {
    if (!this.getConfigured() || !messageId) return;
    try {
      await fetch(this.getApiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          status: 'read',
          message_id: messageId
        })
      });
    } catch (e) {}
  }

  async downloadMedia(mediaId) {
    if (!this.getConfigured()) {
      throw new Error('Falta META_ACCESS_TOKEN para descargar medios de WhatsApp');
    }

    try {
      const mediaInfoUrl = `https://graph.facebook.com/v21.0/${mediaId}`;
      const infoRes = await fetchReintento(mediaInfoUrl, {
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'User-Agent': 'curl/7.64.1'
        }
      });
      if (!infoRes.ok) throw new Error(`Meta Media Info Error ${infoRes.status}`);
      const infoData = await infoRes.json();
      const downloadUrl = infoData.url;
      const mimeType = infoData.mime_type;

      const fileRes = await fetchReintento(downloadUrl, {
        headers: {
          'Authorization': `Bearer ${this.getAccessToken()}`,
          'User-Agent': 'curl/7.64.1'
        }
      });
      if (!fileRes.ok) throw new Error(`Meta Media Download Error ${fileRes.status}`);
      const arrayBuf = await fileRes.arrayBuffer();

      return {
        buffer: Buffer.from(arrayBuf),
        mimeType
      };
    } catch (error) {
      console.error(`[MEDIA ERROR] Error descargando mediaId ${mediaId}:`, error.message);
      throw error;
    }
  }
}

module.exports = new WhatsAppService();
module.exports.errores = errores;
module.exports.anotarError = anotarError;
