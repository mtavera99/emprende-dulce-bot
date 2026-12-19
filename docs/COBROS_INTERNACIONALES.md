# Cobros en otros países (investigado el 19-dic-2026)

**Decisión del dueño (19-dic): por ahora se escala Colombia. Esto se usa cuando se arranque con otro país.**
Las tarifas pueden cambiar: volver a confirmarlas antes de construir.

## Problema que hay que resolver
En las pruebas fuera de Colombia, los clientes querían pagar por medios locales (Yape, OXXO, depósito a Pichincha) y se perdían.
Causa probable encontrada: el bot crea el link de Whop en dólares (`currency: 'usd'` en `src/internacional.js`). Whop solo muestra los
medios locales si el cobro va en la moneda del país y el cliente está ahí. En dólares queda básicamente tarjeta o PayPal.

## Con qué cobrar en cada país
| País | Plataforma | Medios | Comisión por venta |
| :-- | :-- | :-- | :-- |
| México | Whop, cobro en MXN | SPEI 2,9 % · OXXO 4,9 % (tope MX$10.000) · tarjeta 2,9 % | + US$0,30 |
| Perú | Whop, cobro en PEN | Yape 3,9 % · tarjeta 4,9 % · PagoEfectivo 3,9 % (Whop debe habilitarlo) | + US$0,30 |
| Estados Unidos | Whop, USD | Tarjeta 2,7 % · Cash App 2,7 % · PayPal 2,9 % | + US$0,30 |
| Ecuador | LeonaPay, USD | Transferencia, efectivo | No publicada: preguntar |
| Venezuela | LeonaPay, VES | Pago Móvil, transferencia | No publicada: preguntar |

- Whop: posible recargo de 1 % por conversión de moneda y 1,5 % por tarjeta internacional. **Venezuela está bloqueada** (compradores y vendedores). Ecuador no aparece con medios locales.
- Otra opción sin verificar a fondo: dLocal Go (lista de 2024: México US$0,20 + 2,5-3 %; Ecuador tarjeta 7,99 %, efectivo US$0,99 + 4,99 %).

## LeonaPay (leonapay.com.br)
- Pasarela separada del bot Leona Flow: registro propio, cobra por transacción, API con webhooks firmados y ambiente de pruebas. No menciona que haya que pagar el bot.
- El registro admite extranjeros y sigue en español. Pide verificación de identidad; sus términos hablan de representar una empresa.
- Tarifas publicadas: México SPEI 4,99 % + MX$5 · Colombia Bre-B 7,5 % + 2.000 pesos · Brasil Pix 1,5 %.
- Retiro aparte: Colombia 4,5 % + 2.000 pesos por retiro; México a USDT 3 % de cambio + 3 % de retiro.
- En Colombia no conviene: se queda con cerca del 18 % de una guía de 31.900 pesos.
- La opera una empresa pequeña de Brasil (An Solucoes Digitais LTDA), que aclara que no es un banco. No se encontraron reseñas independientes: probar con montos pequeños.

## Leona Flow (el bot)
127 reales al mes (~76.500 pesos) con un número. No aporta nada que nuestro bot no tenga. La conexión por QR usa un WhatsApp normal
sin API oficial, con riesgo alto de bloqueo según su propia página: no usarla.

## Pendiente antes de arrancar
1. Dueño: terminar la verificación (KYC) y el método de retiro en Whop; confirmar ahí cuánto cuesta retirar a Colombia.
2. Dueño: preguntar a LeonaPay si acepta persona natural de Colombia y las tarifas de Ecuador y Venezuela.
3. Bot: cobrar en MXN y PEN en Whop, con mensajes que nombren OXXO, SPEI y Yape; probar que esos medios aparezcan en el link.
4. Orden propuesto: México y Perú → Estados Unidos → Ecuador y Venezuela.

## Fuentes
- https://docs.whop.com/payments-and-billing/local-payment-methods
- https://docs.whop.com/payments-and-billing/fees/regional-fees
- https://docs.whop.com/trust-and-safety/trust-safety-overview/sanctioned-countries
- https://leonapay.com.br/taxas · https://docs.leonapay.com.br/docs · https://legal.leonapay.com.br/
- https://leonaflow.com/pt-BR/planos/ · https://leonaflow.com/pt-BR/api-oficial-vs-nao-oficial/
- https://dlocalgo.com/wp-content/uploads/2024/09/pricinglist.pdf
