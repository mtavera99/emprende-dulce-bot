class OCRValidator {
  /**
   * Valida un comprobante de pago usando modelos de visión (OpenAI GPT-4o-mini o Gemini)
   * @param {Buffer} imageBuffer - Buffer de la imagen descargada de WhatsApp
   * @param {Object} expected - Datos esperados { minAmount: 10000, recipientKeyword: "Santiago" }
   */
  async validateReceipt(imageBuffer, expected = { minAmount: 10000, recipientKeyword: "" }) {
    if (!imageBuffer || !imageBuffer.length) {
      return { isValid: false, reason: "Imagen vacía o no recibida" };
    }

    const base64Image = imageBuffer.toString('base64');

    // Detección automática de llaves de IA (Gemini, GEMINI_AUDIO_API_KEY, OpenAI o IA_API_KEY unificada)
    const geminiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_AUDIO_API_KEY || (process.env.IA_API_KEY && process.env.IA_API_KEY.startsWith('AIza') ? process.env.IA_API_KEY : (!process.env.OPENAI_API_KEY && process.env.IA_API_KEY && !process.env.IA_API_KEY.startsWith('sk-') ? process.env.IA_API_KEY : null));
    const openaiKey = process.env.OPENAI_API_KEY || (process.env.IA_API_KEY && process.env.IA_API_KEY.startsWith('sk-') ? process.env.IA_API_KEY : null);

    // Opción 1: Google Gemini Flash (con respaldo automático a GEMINI_AUDIO_API_KEY directo contra Google)
    if (geminiKey) {
      const r = await this._validateWithGemini(base64Image, expected, geminiKey);
      const audioKey = (process.env.GEMINI_AUDIO_API_KEY || '').trim();
      if (!r.isValid && audioKey && audioKey !== geminiKey) {
        return await this._validateWithGemini(base64Image, expected, audioKey, {
          baseUrl: 'https://generativelanguage.googleapis.com',
          model: (process.env.GEMINI_AUDIO_MODEL || 'gemini-3.8-flash').trim()
        });
      }
      if (!r.isValid && openaiKey && !/pdf/.test(expected.mimeType || '')) return await this._validateWithOpenAI(base64Image, expected, openaiKey);
      return r;
    }

    // Opción 2: OpenAI GPT-4o-mini
    if (openaiKey) {
      return await this._validateWithOpenAI(base64Image, expected, openaiKey);
    }

    // Modo de desarrollo / fallback
    console.warn("[OCR WARNING] No se configuró GEMINI_API_KEY, OPENAI_API_KEY ni IA_API_KEY. Modo simulación activo.");
    return {
      isValid: true,
      amount: expected.minAmount || 10000,
      bank: "nequi_simulado",
      reference: "SIM-" + Date.now().toString().slice(-6),
      reason: "Simulación de desarrollo aprobada automáticamente"
    };
  }

  async _validateWithGemini(base64Image, expected, apiKey, opts = {}) {
    try {
      const key = (apiKey || process.env.GEMINI_API_KEY || '').trim();
      const model = (opts.model || process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
      const baseUrl = (opts.baseUrl || process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
      const url = `${baseUrl}/v1beta/models/${model}:generateContent?key=${key}`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Eres un auditor forense de transferencias bancarias en Colombia (Nequi, Daviplata, Bancolombia, Bre-B, Transfiya).
Analiza esta imagen y responde ÚNICAMENTE un JSON estricto con:
{
  "es_comprobante": boolean,
  "banco": "nequi" | "daviplata" | "bancolombia" | "bre_b" | "otro",
  "monto": number,
  "destinatario": string,
  "titular_coincide": boolean,
  "referencia": string,
  "fecha": string,
  "exitoso": boolean,
  "titulo_anuncio": string,
  "datos_negocio": {"nombre": string, "nit": string, "direccion": string}
}
Reglas:
1. "es_comprobante": true si es una captura de pantalla legítima de comprobante de transferencia bancaria, false si es una foto no relacionada, meme, selfie o captura irrelevante.
2. "monto": extrae el número entero transferido (ej: 7000 si dice $7.000, 10000 si dice $10.000).
3. "destinatario": extrae el nombre o número que aparece como destino de la transferencia. En Colombia comúnmente aparece enmascarado con asteriscos (ej: "MAN*** TAV***", "M*** T***", "MANUEL TAVERA", "M. TAVERA" o el número 3058742138 / 3105652478).
4. "titular_coincide": true si el destinatario mostrado corresponde al titular esperado ("Manuel Tavera" o variantes enmascaradas como MAN***, TAV***, Manuel, Tavera, M*** T*** o los teléfonos 3058742138 / 3105652478). Si el comprobante claramente muestra que fue transferido a otra persona o empresa completamente distinta, pon false.
5. "referencia": extrae el código alfanumérico o número de comprobante/aprobación (ej: M1234567, 839201).
6. "exitoso": true si la transferencia fue exitosa/enviada/aprobada.
7. "titulo_anuncio": si la imagen es la captura de un anuncio o publicación de un producto, copia tal cual el título del producto que se ve (ej: "Guía Visual: Jugos Naturales"). Si no es un anuncio, "".
8. "datos_negocio": solo si NO es un comprobante de pago ni un anuncio, y la imagen muestra los datos de un negocio (tarjeta de presentación, aviso, sello, RUT, cámara de comercio, factura propia), copia tal cual el nombre, el NIT y la dirección que se leen. Lo que no se vea, "". No inventes nada.`
                },
                // Nombres oficiales de la API (camelCase): con "inline_data" algunos intermediarios descartan la imagen
                { inlineData: { mimeType: expected.mimeType || "image/jpeg", data: base64Image } }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.0
          }
        })
      });

      if (!res.ok) {
        const err = await res.text().catch(() => "");
        return { isValid: false, reason: `Gemini ${res.status}: ${err.slice(0, 150)}` };
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return { isValid: false, reason: "Gemini no devolvió texto de análisis" };
      }
      let cleaned = text.trim();
      if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      }
      let parsed = {};
      try {
        parsed = JSON.parse(cleaned);
      } catch (parseErr) {
        console.error("[OCR GEMINI PARSE ERROR]", parseErr.message, "Raw text:", text);
        return { isValid: false, reason: "Error decodificando respuesta de Gemini: " + parseErr.message };
      }
      console.log("[OCR GEMINI RESULT]", parsed);

      const minAmount = expected.minAmount || 7000;
      const amountOk = (Number(parsed.monto) || 0) >= minAmount;
      const titularOk = parsed.titular_coincide !== false;
      const isValid = Boolean(parsed.es_comprobante) && amountOk && (parsed.exitoso !== false) && titularOk;

      let reason = "Comprobante verificado con éxito por Gemini";
      if (!parsed.es_comprobante) reason = "La imagen no corresponde a un comprobante bancario";
      else if (!amountOk) reason = `Monto ($${parsed.monto}) inferior al valor de la oferta ($${minAmount})`;
      else if (parsed.exitoso === false) reason = "La transacción figura como rechazada o fallida";
      else if (!titularOk) reason = `El destinatario (${parsed.destinatario || 'desconocido'}) no coincide con el titular de la cuenta (Manuel Tavera)`;

      return {
        isValid,
        amount: Number(parsed.monto) || 0,
        bank: parsed.banco || "nequi",
        recipient: parsed.destinatario || "",
        reference: parsed.referencia || "",
        date: parsed.fecha || "",
        titularValido: titularOk,
        esComprobante: Boolean(parsed.es_comprobante),
        tituloAnuncio: String(parsed.titulo_anuncio || '').slice(0, 160),
        datosNegocio: !parsed.es_comprobante && !parsed.titulo_anuncio && parsed.datos_negocio && typeof parsed.datos_negocio === 'object'
          ? { nombre: String(parsed.datos_negocio.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 80), nit: String(parsed.datos_negocio.nit || '').trim().slice(0, 25) } : null,
        reason
      };
    } catch (error) {
      console.error("[OCR ERROR Gemini]:", error.message);
      return { isValid: false, reason: "Error procesando con Gemini API: " + error.message };
    }
  }

  async _validateWithOpenAI(base64Image, expected, apiKey) {
    try {
      const key = apiKey || process.env.OPENAI_API_KEY;
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `Eres un auditor forense de transferencias bancarias en Colombia (Nequi, Daviplata, Bancolombia, Bre-B). Devuelve un JSON: {"es_comprobante": boolean, "banco": string, "monto": number, "destinatario": string, "referencia": string, "fecha": string, "exitoso": boolean}`
            },
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Analiza este comprobante de pago de Colombia y extrae los datos.' },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
              ]
            }
          ],
          max_tokens: 300,
          temperature: 0.0
        })
      });

      if (!res.ok) {
        return { isValid: false, reason: `OpenAI HTTP ${res.status}` };
      }

      const data = await res.json();
      const parsed = JSON.parse(data.choices[0].message.content);
      const minAmount = expected.minAmount || 7000;
      const amountOk = (Number(parsed.monto) || 0) >= minAmount;
      const isValid = Boolean(parsed.es_comprobante) && amountOk && (parsed.exitoso !== false);

      return {
        isValid,
        amount: Number(parsed.monto) || 0,
        bank: parsed.banco || "nequi",
        recipient: parsed.destinatario || "",
        reference: parsed.referencia || "",
        date: parsed.fecha || "",
        esComprobante: Boolean(parsed.es_comprobante),
        reason: isValid ? "Comprobante verificado con éxito por OpenAI" : "Monto inferior o no es comprobante"
      };
    } catch (error) {
      console.error("[OCR ERROR OpenAI]:", error.message);
      return { isValid: false, reason: "Error procesando con OpenAI: " + error.message };
    }
  }
}

module.exports = new OCRValidator();
