# Moldes internacional (México / Ecuador) — guía de activación y campañas

El bot ya atiende en dólares a los números de México (+52), Ecuador (+593) y demás países de LatAm (`src/internacional.js`, commit `c27539c`). Mientras Whop no esté configurado, a esos leads el bot les dice "en un momento te envío tu link" y los marca para atención manual. **No se activa pauta hasta terminar el paso 1.**

## 1. Whop (lo hace el dueño de la cuenta)
1. Renombrar el negocio de Whop (hoy se llama "Github") con la marca de venta, completar verificación (KYC) y método de retiro.
2. Crear el producto **"Patrones de Costura PDF"** (pago único). Copiar su `prod_...`.
3. Desarrollador → crear **API key** con permisos de checkout y pagos.
4. Desarrollador → **Webhook** a `https://emprende-dulce-bot.onrender.com/webhooks/whop`, evento `payment.succeeded`, versión v1. Copiar el secreto `ws_...`.
5. En Render (`emprende-dulce-bot`) → Environment:
   - `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET` (los valores de los pasos 3 y 4)
   - `WHOP_ACCOUNT_ID` = el `biz_...` de la URL del panel de Whop
   - `WHOP_PRODUCT_ID` = el `prod_...` del paso 2
6. Prueba: escribir al bot desde un número de México/Ecuador (o pedirle a alguien), elegir plan, pagar con el link y confirmar que llega el acceso y que el pedido sale VERIFICADO (WHOP) en el panel.

## 2. Oferta y escalera (ya en el bot)
| Paso | Qué ve el cliente |
| :--- | :--- |
| Pitch | 👑 Completo US$9.99 (5.258 moldes, tallas grandes, licra, corsetería, bono) · Básico US$4.99 (2.420 moldes) · 🎁 Muestra gratis |
| Pago | Link de Whop (tarjeta, PayPal, Apple/Google Pay). En México se muestra ≈ MXN |
| Seguimientos | Sin descuento hasta el último (≈18 h): Completo a US$6.99 |
| Entrega | Automática al llegar el webhook, sin OCR ni aprobación manual |

Precios por variables: `INTL_PRECIO_BASICO`, `INTL_PRECIO_COMPLETO`, `INTL_PRECIO_COMPLETO_DESCUENTO`.

**Competencia (Biblioteca de anuncios, dic-2026):** MX ~580 anuncios de "patrones pdf", precios 25–279 MXN; EC 2,99–25 USD. Vender más barato que otro no es lo que decide: decide el valor percibido (cantidad, tallas, muestra gratis) y la confianza.

## 3. Campañas (cuenta Emprende Dulce Ads)
Crear **una campaña por país**, objetivo **Interacción → Mensajes (WhatsApp)**, presupuesto de campaña.

| | México | Ecuador |
| :--- | :--- | :--- |
| Nombre | `[MX] Moldes USD - WA` | `[EC] Moldes USD - WA` |
| Presupuesto | $20.000 COP/día | $15.000 COP/día |
| Ubicación | México (todo el país) | Ecuador (todo el país) |
| Público | Mujeres 25-55, intereses Costura / Modistería / Diseño de modas (el conjunto C4-INT fue el de más conversaciones en Colombia: 131) | igual |
| Horario | 24 h (sin apagar de noche) | 24 h |
| Palabra clave | "patrones" (en México casi no se dice "moldes") | "moldes" y "patrones" |

**Regla fija antes de prender:** 7 días sin tocar. Se apaga el país que llegue a ~$60.000 COP gastados sin una venta. Se escala +20 % cada 3 días el que tenga ROAS > 1,5.

### Creativos
- Reusar los ganadores de Colombia: **Video Master Moldes 2000 subtitulado 35 s** y el **estático Master Moldes 2000** (los de más conversaciones), y los "Creativo neon".
- **Ninguno debe mostrar "$10.000" ni pesos colombianos.** Si la imagen trae el precio, hacer versión sin precio (o con "US$9.99").
- Mensaje de bienvenida del anuncio: "¡Hola! Quiero los patrones 👗" (el bot detecta el país por el número, no por el texto).

### Texto principal (México)
> +5.000 patrones de costura en PDF listos para imprimir 🧵
> Blusas, vestidos, pantalones, licra, tallas grandes y corsetería, con todas las tallas.
> Los recibes al instante en tu WhatsApp. Pago único en dólares, con tarjeta o PayPal.
> 👉 Escríbenos y te mandamos una muestra GRATIS antes de comprar.

### Texto principal (Ecuador)
> 5.258 moldes de costura en PDF por solo US$9.99 🧵
> Ropa de mujer, hombre y niños, licra deportiva, tallas grandes y corsetería.
> Imprime en casa, corta y cose. Entrega inmediata por WhatsApp.
> 👉 Pide tu muestra GRATIS aquí.

Títulos: "Patrones PDF con todas las tallas" · "Muestra gratis por WhatsApp".

## 4. Después de crear las campañas
Agregar los IDs de las campañas nuevas a `metaIds` de `moldes` en `src/productCatalog.js` y hacer deploy.
