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

## AprendIA en otros países y cuentas para arrancar (26-dic-2026)

Biblioteca de anuncios, búsqueda exacta "aprendia.shop". El total por país es el aproximado que da Meta; puede faltar algún anuncio que no escriba la tienda.

| País | Anuncios activos | Precio publicado | Whop |
| :-- | --: | :-- | :-- |
| México | ~1.600 | MXN 149 (tachado 289) ≈ 25.700 pesos | OXXO, SPEI, tarjeta |
| Perú | ~1.500 | S/ 22,90 (tachado 39) ≈ 22.500 pesos | Yape, tarjeta |
| Venezuela | ~800 | no visto | **bloqueado** |
| Bolivia | ~700 | no visto | sin medios locales |
| Colombia | ~340 | 31.900 pesos | (nosotros cobramos por Nequi) |
| Argentina | ~64 | no visto | MODO, Rapipago |

Total mundial ~5.000. Con la búsqueda exacta no aparecen en Chile, Ecuador, Estados Unidos, España ni Alemania.

- **Precios de México y Perú:** del catálogo público (15-dic; Perú revisado el 26-dic). La página desde Colombia muestra pesos colombianos.
- **Cada país lleva su mezcla:** Perú minería, energía y salud; México peritajes, seguridad, derecho y oficios técnicos; Venezuela técnica y salud; Bolivia trámites y minería. Las de base técnica sí se repiten con edición por país.
- **De las nuestras NO tienen Wok, Arepas ni Jugos en ningún país**, ni en anuncios ni en el catálogo. Mastercam está en el catálogo pero sin anuncios.
- **Sí tienen (todos los países):** DJ ~22 anuncios (Perú 13, México 2), Soldadoras ~13, Bambú y guadua ~5 (México 4), Motores fuera de borda ~5, Apicultura 4 (México 2), Ingeniería Económica 3 o más, Acordeones 3, Electrónica Práctica (México 3, Perú 6 o más). Varias tienen un anuncio nuevo del 21 al 23-dic.

### Nuestras pruebas afuera (5 al 7-dic, cobro en dólares)
~143.000 pesos, 122 chats, **0 ventas**. Moldes México 60.810 (52 chats), Moldes Ecuador 44.064 (37), Calderería 25.976 (29: Perú 1.413 por chat, México 1.048, Ecuador 748, Chile 574), Laboratorio 12.097 (4).
De 126 chats con precio en dólares, 46 respondieron y 19 recibieron el link. Unos 8 pidieron OXXO, Yape, Pichincha, transferencia o un número de cuenta.

### Cuentas por venta (cálculo; 1 dólar = 3.428 pesos, 19,87 MXN, 3,49 soles)
| | México MXN 149 por OXXO | Perú S/ 22,90 por Yape |
| :-- | --: | --: |
| Entra después de la comisión de Whop y 1 % de conversión | ~23.200 pesos | ~20.400 pesos |
| Chat en Calderería (muestra pequeña) | ~1.050 | ~1.400 |
| Cierre necesario para empatar | ~4,5 % | ~7 % |

Falta sumar el costo de retirar a Colombia (Whop no lo publica; mínimo 10 dólares).

### Whop, confirmado el 26-dic
- Los medios locales salen solo si el link está **en la moneda del país** y el cliente está allá. Hoy `src/internacional.js` crea los links en `usd`.
- OXXO, SPEI y Yape no figuran como "requiere habilitación"; PagoEfectivo sí. No dice cuánto tarda en confirmar un pago en OXXO.
- Alternativa: precio en dólares con "adaptive pricing", que muestra moneda local. No está claro que habilite OXXO o Yape.

### Propuesta (sin aprobar)
México primero, con 3 guías a 7.500 pesos diarios y tope de 30.000 cada una (~90.000 en total); Perú después si México vende. Antes: verificación de Whop, link en MXN probado, edición México de cada guía y reels con precio en MXN.

## Productos más fuertes de AprendIA en México y Perú (27-dic-2026)
Biblioteca de anuncios, búsqueda exacta "aprendia.shop", ordenada por impresiones. México: ~1.700 resultados, leídos los primeros 960 (394 guías distintas, 121 con 60 días o más al aire). Perú: ~1.600 resultados, leídos los primeros 180. Meta no muestra ventas ni gasto: el puesto, los días al aire y los anuncios por guía son una pista, no una prueba.
- **México, más vistas (puesto · anuncios · días):** Audiencia inicial y vinculación (1 · 4 · 74), NOM-012 pesos y dimensiones de camiones (2 · 6 · 50), Ejidos y derecho agrario (3 · 6 · 64), Identificación vehicular forense (4 · 5 · 62), Tolerancias geométricas (5 · 2 · 33), Peritaje de tránsito (7 · 4 · 107), Car audio (8 · 2 · 32), Escoltas (10 · 5 · 64), Inyección de plásticos (11 · 3 · 54), Calderas y vapor (12 · 3 · 91), Informe policial IPH (13 · 2 · 107), Baterías de litio (14 · 5 · 52). Reparación de consolas es la de más anuncios (7, puesto 64, 82 días).
- **De las que ya tenemos en Colombia, las que mejor puesto tienen en México:** Baterías de Litio (14), Ventilación Mecánica (15), Electrónica Práctica (25, 88 días), Calderería (31), Contabilidad del Transporte (36). Las tres que lanzamos: Apicultura (313, 95 días), Bambú (683, 71 días) y Wok (no la tienen).
- **Perú, más vistas:** Planta concentradora (1), Calderería (3), Cuyes (4, 90 días), Bambú y guadua (5, 68 días), Transferencias municipales (6), Sensores del auto (7), Redes Cisco (8). Tenemos Calderería, Cuyes y Guadua.

## México: lo que se montó el 26-dic-2026
- **Whop pide verificar la identidad del dueño para activar OXXO, SPEI, Mercado Pago, Yape y demás medios locales, y también para retirar.** Sin eso solo funcionan tarjeta, Apple Pay y Google Pay. **El dueño la completó el 26-dic y se activaron en minutos.**
- `WHOP_METODOS_MX=oxxo,spei` ya está en Render. Si esa variable está vacía, el bot solo ofrece tarjeta y dice con honestidad que OXXO y SPEI no están disponibles.
- Precio: 149 MXN (tachado 289), último seguimiento 119 MXN. El bot cobra en MXN a números +52; el CAPI y el panel usan el valor convertido.
- Probar que Whop cree el link sin escribirle a nadie: `POST /api/guias-link-prueba/<slug>`. Verificado el 26-dic con las 3 guías: "MXN 149". Falta un pago real.
- Cada edición es una guía aparte (`<slug>-mx`, con `pais`, `base` y `mxn` en su JSON) y solo se les muestra a números de México. Se arma con `guias-privadas/herramientas/mexico/armar_mx.js <base> pdf|reel` y la campaña con `campana.js <slug>-mx --paises MX`.

## México: Baterías de Litio, Electrónica Práctica y DJ (27 y 28-dic-2026)
**Baterías y Electrónica ENCENDIDAS el 28-dic ~1:10 p. m. (aprobado por el dueño)**, tope de 30.000 pesos sin venta.
Aprobado por el dueño: prepararlas y dejarlas en pausa. Edición México (127 V, 911, NOM-001-SEDE, NOM-161, Ley Federal de Protección al Consumidor art. 59, 60, 77 y 81), 60 páginas, 149 MXN, subidas a Render y link de Whop probado.
| Guía (slug) | Campaña | Conjunto ($7.500/día) | Anuncios 9x16 / 1x1 |
| :-- | :-- | :-- | :-- |
| Baterías de Litio (`baterias-litio-mx`) | 120251057580510743 | 120251057580680743 | 120251057580870743 / 120251057580920743 |
| Electrónica Práctica (`electronica-practica-mx`) | 120251057580460743 | 120251057580550743 | 120251057580840743 / 120251057580900743 |
| DJ desde Cero (`dj-desde-cero-mx`), ENCENDIDA el 28-dic ~1:35 p. m. | 120251073039910743 | 120251073040080743 | 120251073040660743 / 120251073041650743 |

Antes de escalar: los cobros de ejemplo de Baterías son estimados (diagnóstico, cambio de BMS, mano de obra) y armar un pack nuevo con celdas sueltas (~6.100 MXN) sale más caro que una batería ya armada (~3.500); la guía lo dice. Encenderlas lo aprueba el dueño.

### Guías hechas solo para México (tanda `mx1-28dic`, pedida por el dueño el 28-dic)
Temas que AprendIA sostiene arriba en México y que no tenemos. Puesto por vistas, días al aire y anuncios de ellos, lectura del 28-dic: NOM-012 pesos y dimensiones (2, 52, 6), Ejidos y derecho agrario (3, 66, 7), Identificación vehicular (4, 64, 5), Calderas y vapor (10, 93, 4), Transformadores (16, 90, 4) y Consolas (55, 84, 7). Las hace la fábrica con contenido propio y normas verificadas; quedan EN PAUSA y encenderlas lo aprueba el dueño. Siguen en la lista: Audiencia inicial, car audio, inyección de plásticos, escoltas e IPH. El puesto y los días no son ventas.

## AprendIA: ¿WhatsApp o página en los otros países? (27-dic-2026)
- **WhatsApp en todos.** Biblioteca de anuncios, búsqueda "aprendia.shop": México 210 anuncios leídos de ~1.800, Perú 30 de ~1.600, Venezuela 30 de ~930, Bolivia 30 de ~810. Los 300 tienen el botón "Enviar mensaje de WhatsApp" al mismo número de EE. UU. que usan en Colombia. En EE. UU., España y Alemania no se vieron anuncios suyos en la muestra leída.
- **La página es secundaria:** el texto del anuncio trae el enlace, pero 9 de 14 enlaces de anuncios de México probados daban "Página no encontrada".
- Cuando abre, la página ofrece "Pagar online" (Stripe), PayPal y "Prefiero WhatsApp". No se vio Whop, OXXO, SPEI ni Yape; Stripe muestra sus medios en el paso siguiente, que no se abrió (y desde Colombia podría mostrar otros).

### Compra de prueba por WhatsApp (27-dic, 1:00 a 1:08 p. m., pedida por el dueño, sin pagar)
Se les escribió desde el WhatsApp de BikerPro (número de Colombia).
- **Contesta un bot en menos de un minuto.** Orden: resumen de la guía, página de muestra en imagen, ficha con el precio tachado (61.900 → 31.900 pesos) y botón "Sí, la quiero", y luego los medios de pago con pasos. Mandó los medios aunque ya había dicho "te va a atender una persona".
- **El país sale del número que escribe:** a un número de Colombia le dijo que no tiene la guía de Ejidos (que anuncia en México) ni la edición México de Estructuras.
- **Medios en Colombia:** QR y cuenta para Nequi, Bancolombia, Bre-B, PayPal y tarjeta. La tarjeta va a la página de la guía con el país y el chat en el enlace, "conserva la oferta 7 días".
- **Afuera (lo dijo su bot):** desde un número de Colombia ofrece PayPal o tarjeta; si la persona escribe desde un WhatsApp de México o Perú, "le damos cuentas locales en su moneda (SPEI/OXXO en México, Yape/Plin en Perú)". No se vieron esas cuentas: haría falta escribir desde un número de allá.
- **Anuncios a página:** ninguno. Perú 1.350 leídos de ~1.600, todos con botón de WhatsApp; con los de México, Venezuela, Bolivia van 1.620.
- **Para nosotros:** ellos dan una cuenta en el chat; nosotros mandamos un enlace de Whop donde hay que llenar correo, nombre y dirección. Es la diferencia más clara. Falta averiguar cómo recibir SPEI/OXXO y Yape sin vivir allá.

## Recibir transferencias de México con cuenta propia (27-dic-2026)
Pedido del dueño: cobrar en el chat, como AprendIA, sin que el cliente llene el formulario de Whop.
- **Mejor opción encontrada: Littio** (app colombiana, Selenio S.A.S.). Da una CLABE mexicana de 18 dígitos fija; se activa en menos de 24 horas, recibe SPEI de cualquier banco mexicano en minutos y se pasa a Nequi, Bancolombia o Bre-B. Entre 50 y 15.000 MXN por transferencia.
  - Costo: la ayuda dice 3 MXN por transacción; su página dice que recibir por SPEI es gratis. Con 149 MXN llegan ~146 (Whop: ~139 por SPEI).
  - **Riesgo:** sus términos no dejan usar la cuenta "como medio de recaudo de pagos de múltiples terceros, salvo que el origen esté justificado y soportado ante Littio", y pueden congelarla. También prohíben infoproductos de inversión o trading (no es nuestro caso). **Antes de darla a clientes: preguntarles por escrito si aceptan ventas de guías digitales y qué soporte piden.** No está vigilada por la Superfinanciera y el saldo se maneja en activos digitales: no dejar plata ahí.
  - **27-dic: el dueño ya tenía Littio, activó la cuenta de México y confirmó que puede recibir varios pagos.** El bot ya la ofrece cuando la CLABE está en el panel (ver `ESTADO_OPERATIVO.md`).
  - No es OXXO: no se encontró que OXXO reciba depósitos a una CLABE (piden tarjeta de 16 dígitos). OXXO y tarjeta siguen por Whop.
- **Whop sin formulario:** su API pública no muestra cómo generar la referencia de OXXO o la CLABE desde el bot, ni cómo mandar el enlace con los datos llenos. No está descartado del todo.
- **Descartadas o sin confirmar:** PayPal OxxoPay (vendedores solo de AU, CA, MX y US); Wise y Global66 (no se confirmó CLABE para residentes en Colombia); Mercado Pago México y bancos (suelen pedir CURP o residencia); dLocal Go (contradicción sobre persona natural).
- **Perú:** desde febrero de 2026 Yape manda plata directo a Nequi en Colombia, en minutos (hasta S/ 3.000 por envío; quien paga necesita Yape con DNI). Falta la comisión, el tipo de cambio y el mínimo.
- AprendIA, al pedirle la cuenta para pagar por transferencia desde México, respondió "te va a atender una persona"; al cierre de esta nota no había mandado la cuenta.
- Fuentes: https://intercom.help/littio/es/articles/16809508-cuenta-mxn-clabe-spei · https://littio.co/terms-and-conditions · https://littio.co/en/global-account · https://developer.paypal.com/oxxopay · https://gestion.pe/tu-dinero/yape-habilita-envio-de-dinero-a-nequi-en-colombia-los-pasos-a-seguir-noticia/

## Estados Unidos (investigado el 27-dic-2026; nada encendido)
**AprendIA no está en Estados Unidos.** Biblioteca de anuncios de Meta, 27-dic:
- Su tienda `aprendia.shop` sale en ~5.600 anuncios activos en el mundo y en **0** en EE. UU. Tres de sus páginas grandes también dan 0 allá (una de ellas tiene ~300 en México) y su frase fija "70 páginas, 50 fichas" da 0.
- Su WhatsApp empieza por +1 213 (EE. UU.), pero le vende a Latinoamérica.

**Sí hay otros vendiendo guías en español que se ven allá:** "guía visual" ~710 anuncios, "en PDF" ~2.500, "fichas ilustradas" ~87.
- Muchos parecen campañas para todos los países a la vez (textos de Argentina y Brasil, "opciones de pago en tu país"): no prueba que le estén vendiendo a EE. UU.
- De 200 leídos con "en PDF", 165 arrancaron en noviembre y diciembre y solo ~16 van a WhatsApp; el resto, a página con pago por tarjeta o Hotmart.
- Precios vistos: US$4,90, US$9,90, US$10 (manual de comandos eléctricos de 300 páginas, por WhatsApp), US$12 (VRF/VRV, por WhatsApp), US$20.
- Temas: psicología, electricidad, aire acondicionado, música, cosmetología, seguridad privada, costura, Biblia.

**Mercado:** 68 millones de hispanos (2024), 22,7 millones nacidos afuera; 56 % de los adultos hispanos usa WhatsApp y 70 % Facebook (Pew, 2026).
**Costo:** el CPM de EE. UU. está entre US$10 y US$25 según la fuente, contra ~US$2 nuestro en Colombia: entre 5 y 10 veces más. Sin dato específico para hispanos. Estimado propio, sin probar: chat de 3.000 a 6.000 pesos; a US$9,99 habría que cerrar entre 9 y 18 de cada 100 chats (Colombia cierra ~3).

**Cuenta Littio de EE. UU.:** sirve para recibir ACH y wire, no para cobrarle al cliente de una guía.
- US$2,99 por cada pago recibido (30 % de una venta de US$9,99) y de 1 a 3 días hábiles. Zelle no aparece en su ayuda.
- Recibe de terceros hasta US$4.000 cada 24 horas. Lead Bank, a nombre del titular de Littio.
- Uso razonable: pasar a Littio, en un solo envío, lo que se junte en PayPal o Whop.
- Cobro al cliente: PayPal y Whop (tarjeta, Cash App); los dos ya están en el bot.

**WhatsApp:** Meta no entrega plantillas de marketing a números de EE. UU.; no nos afecta porque no usamos plantillas y todo va dentro de las 24 horas.

**Propuesta:** todavía no. Orden: Colombia → México (falta la primera venta) → EE. UU. con una sola guía a US$14,99 o más, por PayPal o tarjeta y con tope. Candidatas: Instalaciones Eléctricas y Aire Acondicionado, con edición propia (norma NEC, 120/240 V, precios en dólares).

## Perú (investigado el 29-dic-2026, pedido del dueño; nada encendido)
**AprendIA hoy:** México ~1.700 anuncios activos, **Perú ~1.500 (segundo)**, Venezuela ~830, Bolivia ~700, Colombia ~530. Conteo aproximado de Meta, búsqueda exacta "aprendia.shop".
Perú: leídos 1.230, todos con botón de WhatsApp; 311 guías, 109 con 60 días o más al aire; 580 de los 1.230 anuncios arrancaron en los últimos 30 días.

| Puesto por vistas | Guía | Anuncios | Días | ¿La tenemos? |
| --: | :-- | --: | --: | :-- |
| 1 | Planta concentradora (minería) | 8 | 91 | no |
| 2 | Calderería y trazado | 1 | 35 | sí |
| 4 | Crianza de cuyes | 3 | 92 | sí |
| 5 | Bambú y guadua | 1 | 70 | sí |
| 6 | Transferencias municipales | 3 | 84 | no |
| 7 | Sensores del auto | 4 | 46 | no |
| 8 | Redes Cisco | 4 | 50 | no |
| 9 | Redes aéreas de media y baja tensión | 5 | 69 | no |
| 10 | Pruebas metalúrgicas y lixiviación | 10 | 89 | no |
| 12 | Lean construction | 10 | 90 | no |
| 13 | Geomecánica | 7 | 84 | no |

**29-dic, 7:39 p. m. (segunda lectura, ~1.600 anuncios, leídos 870, 288 guías):** siguen arriba Planta concentradora (1 · 91 días · 8 anuncios), Transferencias municipales (5 · 84 · 3) y Lean construction (11 · 90 · 9). El dueño pidió esas tres: tanda `pe1-29dic` encargada a la fábrica, EN PAUSA al terminar. "Transferencias" es sobre canon, FONCOMUN y presupuesto, no sobre el cambio de alcaldes. Las siguientes candidatas: Pruebas metalúrgicas (9 · 89 · 10) y Geomecánica (12 · 84 · 7).

También tenemos: Contabilidad del transporte (26), Ventilación mecánica (32, 75 días), Identificación vehicular (43, edición México), Forestal (95), Diseño vial (96), Ingeniería económica (110), Seguridad privada (150), Calderas (204, 98 días, edición México) y DJ (244, 91 días). El puesto y los días no son ventas.

**Cobro:**
- **Whop con Yape en soles:** confirmado en su documentación (3,9 % + US$0,30, desde S/ 1, pago inmediato, saldo disponible a los 7 días). Solo se ve desde Perú. Plin no aparece. Sin probar: las pantallas y si pide DNI. De S/ 22,90 quedan ~20.200 pesos.
- **Yape directo a Nequi:** existe (mínimo S/ 10, máximo S/ 3.000 por envío, comisión sin publicar, plazo de hasta 72 horas hábiles). Está pensado para remesas a familiares; no se confirmó que sirva para ventas.
- **Cuenta en soles tipo CLABE:** sin confirmar. Por revisar: si la app de Global66 en Colombia da un CCI o celular en Soles. Prex, Yape con pasaporte y Wise no sirven; Littio no muestra soles.
- **Hotmart con Yape:** 9,9 % + US$1 (~16.700 pesos netos). Última opción.
- **Impuesto:** SUNAT pide a vendedores de afuera de servicios y descargas digitales inscribirse y declarar el IGV del 18 %. Falta saber si Whop lo asume: consultar a un contador.
- **Cómo cobra AprendIA en Perú (su sitio público, 29-dic):** precio tachado S/ 39,00 y venta a **S/ 19,90 o S/ 22,90** según la guía (muestra de ~52: 18 a 19,90 y 23 a 22,90; Cuyes está a 19,90). La página ofrece "Pagar online" (Stripe), "Pagar con PayPal" o "Prefiero WhatsApp". Por WhatsApp su bot dijo el 27-dic que a números de Perú les da cuentas de Yape y Plin; esas cuentas no se han visto (habría que escribir desde un número peruano).
- **Por WhatsApp (mensaje de pago visto por el dueño el 29-dic):** Yape y Plin a un celular peruano, cuentas BCP, Interbank y Scotiabank y CCI, todo a nombre de una persona en Perú; además PayPal en dólares. El cliente manda la captura. Guadua a S/ 19,90. No copiar esos números.
- **¿Se puede abrir cuenta en soles con pasaporte colombiano? (revisado el 29-dic). A distancia no se encontró ninguna.** El dueño tiene pasaporte y una dirección en Perú.
  - **Norma:** desde el 16-jun-2025 la cuenta básica acepta pasaporte y no exige residencia ([Res. SBS 00908-2025](https://busquedas.elperuano.pe/dispositivo/NL/2379128-1)); cada banco decide cómo la aplica. Topes según una sola fuente, sin confirmar: S/ 3.300 por operación, S/ 10.450 de saldo y S/ 15.400 al mes.
  - **Scotiabank:** por internet solo peruanos ([ahorros](https://www.scotiabank.com.pe/Personas/ahorros/default)). Con solo pasaporte hay que ir a la agencia ([blog](https://www.scotiabank.com.pe/blog/ahorros/cuenta-digital/como-gestionar-una-cuenta-digital)). En la cuenta en euros aceptan pasaporte con sello o carta de Migraciones y recibo de agua o luz; para soles la página pide carné. Es la mejor opción si viaja.
  - **Interbank:** la Cuenta Simple pide DNI y un celular en Perú ([página](https://interbank.pe/cuentas/cuentas-ahorro/cuenta-simple)). No dice que abra con pasaporte.
  - **Apps que dan CCI y reciben de Yape y Plin:** Takenos solo para usuarios de Perú ([ayuda](https://help.takenos.com/en/articles/12768542-como-puedo-recibir-soles-en-peru)); BNKA pide DNI peruano para soles ([ayuda](https://bnka.com/es/faqs/registro-y-verificacion)). Global66 Perú, DNI o carné. Jet Cash acepta pasaporte, pero solo de extranjeros residentes en Perú ([afiliación](https://www.jetcash.pe/preguntas-frecuentes/sobre-la-afiliacion/)). Una [nota de prensa](https://www.revistaeconomia.com/bnka-la-primera-billetera-virtual-para-migrantes-inicia-operaciones-en-peru/) dice que BNKA registra con pasaporte: se contradice con su ayuda, habría que preguntarles.
- **30-dic: el botón de Yape no lo usa nadie.** De 5 clientes reales con el link, 0 tocaron el botón y 3 pidieron el número y el nombre. Salidas: (1) número de Yape de una persona de confianza en Perú, como AprendIA: la cuenta personal cobra sin comisión y recibe hasta ~S/ 27.500 al mes según [Kom](https://kom.pe/yape-para-negocios-cobrar-con-qr-en-tu-local-limites-y-costos/) (dato de una sola fuente); (2) código de PagoEfectivo, que se pagaría dentro de Yape en "Yapear servicios" o con el QR ([Paysafe](https://developer.paysafe.com/en/api-docs/payments-api/add-payment-methods/pagoefectivo/about-pagoefectivo/), dueña de PagoEfectivo, nombra Yape, Plin, bancos y agentes). **Probado el 30-dic en Whop:** el medio existe en su API (`pago_efectivo`) y en su tabla de tarifas (3,9 % + US$0,30), pero no en su lista de medios por país, y en nuestra cuenta no carga (Yape sí, con la misma prueba). El soporte de Whop (asistente de IA, 30-dic) contestó que no se puede activar y que no tienen ningún medio con código para Perú: **descartado con Whop**.
- **Número de Yape propio (búsqueda a fondo, 30-dic noche):**
  - **Whop (soporte):** no da número de Yape o Plin, CCI, código ni QR para Perú.
  - **Medios activos en Whop que sirven en Perú (panel, 30-dic):** Yape, tarjeta (también a 3, 6 y 12 meses), Apple Pay, Google Pay y cripto. Los 53 activos no incluyen PagoEfectivo ni Plin; PagoEfectivo sigue en la página de tarifas de Whop, pero ya no en su tabla de medios. Localpayment: consulta enviada el 30-dic, falta la respuesta. dLocal Go: el dueño crea la cuenta.
  - **dLocal Go, cuenta creada por el dueño el 30-dic (panel revisado):** 32 medios para Perú. Yape, bancos (BCP, Interbank, BBVA, Scotiabank) y tarjetas a 2,99 %; PagoEfectivo, Tambo+, KasNet y Western Union a 2,99 % + US$0,99. La plata queda para retirar en 3 días (efectivo y transferencia) o 7 (tarjeta). Hasta US$3.000 sin documentos, pero retirar exige documentos y cuenta bancaria.
    - No da un número de Yape. Lo útil es el código de PagoEfectivo: según un comprobante de Falabella, en Yape se paga por "Yapear servicios" > PagoEfectivo > código. Falta probarlo y ver si el bot puede sacar el código (la API solo documenta un link a su página, que vence en 24 h).
    - El formulario pide un sitio web terminado, con términos, políticas de envío y reembolso, y nombre del negocio o correo visibles; no aceptan redes sociales. Página publicada el 30-dic (aprobada por el dueño): https://mtavera99.github.io/novika-guias/ (repo `novika-guias`, carpeta local `~/Projects/novika-guias`; se regenera con `generador/hacer.py`). Muestra el correo del dueño. Los precios están escritos ahí: si cambian en el bot, hay que cambiarlos también. Falta que dLocal Go la acepte.
    - **Prueba del 30-dic (~11:15 p. m.):** ya deja cobrar hasta US$3.000. Un link de prueba para Perú por S/ 22,90 (nadie lo recibió) **solo muestra Tarjeta**: ni Yape ni PagoEfectivo, aunque en el panel los dos salen activos. No es por el monto (mínimo S/ 5 en PagoEfectivo). Se repitió con Perú S/ 60 y México 149 pesos mexicanos (tampoco sale OXXO): **parece un bloqueo de toda la cuenta**, aunque su ayuda dice que [todos los métodos vienen activados](https://helpcenter.dlocalgo.com/es/articles/7339039-que-metodos-de-pago-ofrezco-al-cobrar-con-un-link-de-pago). Causa sin confirmar (¿falta el paso 2 o lo activan ellos?); la conexión por API también sigue cerrada. Se preguntó al soporte por el chat del panel: por qué no salen, si hace falta el paso 2 y si el código CIP (o un QR o CCI) se puede sacar por API para mandarlo por WhatsApp. Paso 2, solo el dueño: documento de identidad, constancia de domicilio y cuenta bancaria. Ese paso también hace falta para retirar.
    - dLocal (la empresa grande, no Go) documenta el código CIP directo y [LigoPay](https://docs.dlocal.com/docs/peru.md): un QR y un número de cuenta (CCI) por venta que sirve con Yape y Plin. No se sabe si Go lo ofrece.
  - **No hace falta que sea Yape:** desde Yape se puede mandar a un número de otra billetera, eligiéndola como destino (por ejemplo [Dale](https://support.bnka.com/hc/es/articles/23635781238301-Dep%C3%B3sito-en-soles)). Pero todas piden documento peruano: [BNKA](https://support.bnka.com/hc/es/articles/23635710415261-Apertura-de-billetera-en-soles) DNI; [Lemon](https://lemon.me/en/peru-terms/t%C3%A9rminos-y-condiciones-billetera-electr%C3%B3nica) DNI o carné de extranjería; [Takenos](https://help.takenos.com/en/articles/12768542-como-puedo-recibir-soles-en-peru) solo usuarios de Perú y desde cuentas propias.
  - **Camino para tenerlo a nombre del dueño:** cuenta de ahorros del BCP en una agencia en Perú. El [BCP](https://www.viabcp.com/cuentas/cuenta-ahorro/cuenta-digital-bcp) dice que sin carné sirve el pasaporte con carta de un Funcionario de Negocios del banco; otras páginas suyas piden carné. Con la tarjeta de débito BCP, [Yape acepta pasaporte](https://www.yape.com.pe/preguntas-frecuentes). Confirmar con el BCP antes de viajar.
  - **Localpayment:** cuenta [CCI](https://docs.localpayment.com/docs/create-a-virtual-account) por API a nombre de Localpayment, acepta residentes de afuera; precio por cotización y alta de empresa. No da número de celular; sin confirmar si desde Yape se puede enviar a un CCI.
- **dLocal Go (30-dic): la mejor opción para tener PagoEfectivo.** Admite negocios registrados en [Colombia](https://helpcenter.dlocalgo.com/es/articles/7240022-donde-tiene-que-estar-registrada-mi-empresa-si-quiero-abrir-una-cuenta-de-dlocal-go), cobra en [Perú con medios locales](https://helpcenter.dlocalgo.com/es/articles/7229140-en-que-paises-puedo-vender-con-dlocal-go), tiene cuentas de [persona física](https://helpcenter.dlocalgo.com/es/articles/7846655-si-configure-mi-cuenta-de-dlocal-go-como-persona-juridica-puedo-retirar-mi-dinero-a-una-cuenta-bancaria-de-persona-fisica) y paga en la moneda del país de la cuenta. Tiene API y links. **Sin confirmar:** que PagoEfectivo venga activo en Go, la tarifa (un blog dice US$0,99 + 2,99 % en efectivo) y los documentos. KunfuPay ofrece Yape, pero no publica tarifa ni retiro a Colombia; Rebill todavía no opera en Perú.
- **31-dic: dLocal Go y búsqueda de otros procesadores para Perú.**
  - **dLocal Go:** el dueño envió los documentos del paso 2 el 31-dic (pantalla "Tu información fue enviada"); el panel seguía en 75 % sin decir "en revisión". Se abrió Conexiones > API. El link de prueba aún muestra solo tarjeta. Se preguntó al soporte si los recibieron y si con eso salen Yape y PagoEfectivo.
  - **[Grou Pay](https://grou.com/precios)** (anuncio que vio el dueño; de los fundadores de smartBeemo): 6,9 % + US$0,50, sin mensualidad. En Perú muestra [Yape y PagoEfectivo](https://help.grou.com/a/checkout-moneda-local). Acepta persona natural con NIT. Saldo a los 15 días, [retiro mínimo US$50](https://help.grou.com/a/pagos-retiros) y [US$3,50 a 8,50 por retiro](https://help.grou.com/a/costo-de-los-retiros). **Problema:** solo permite [ciertas categorías](https://help.grou.com/a/categorias) (gastronomía, energía solar, legal, audiovisual…) y no están calderería, cuyes, bambú ni minería; fuera de la lista pueden retener el saldo. Es un link, no un número.
  - **Hotmart:** [Yape y PagoEfectivo en Perú](https://help.hotmart.com/es/article/25648853025037/); 9,9 % + US$1 (otra versión de su página dice US$0,50). La más cara para S/ 22,90.
  - **[KunfuPay](https://kunfupay.com/faq):** Yape, retiro a banco local; comisión solo por cotización, dice que el primer mes es gratis.
  - **Dan el código CIP por API (sirve para mandarlo en el chat):** [EBANX](https://docs.ebanx.com/docs/pay-in/processing/payment-methods/country-specific/peru/pago-efectivo) (`payment.cip_code`; cobra desde afuera, no publica requisitos ni tarifa), PayU/Rapyd ([Perú 3,40 % + S/ 0,69, mínimo S/ 2,90 en PagoEfectivo](https://www.rapyd.net/products/pricing-latam/); parece pedir cuenta por país) y [Paymentwall](https://docs.paymentwall.com/payment-method/pagoefectivoperu). Falta saber si aceptan persona natural de Colombia.
  - **Whop:** se repitió la prueba y `pago_efectivo` sigue sin cargar en nuestra cuenta (Yape sí). Rebill: Perú todavía no.
  - De S/ 22,90 (~US$6,54) quedan, sin retiro: dLocal Go con Yape ~US$6,34 y con PagoEfectivo ~5,35; Whop con Yape ~5,99; Grou ~5,59; Hotmart ~4,89.
- **31-dic (madrugada): búsqueda a fondo, ~70 empresas de Brasil, Colombia, Perú y la región (solo páginas públicas).** Ninguna publica las tres cosas juntas: aceptar persona natural de Colombia, dar QR o código por API y costar menos que Whop.
  - **Consultas enviadas desde el Gmail del dueño (con su sí):** KunfuPay (info@) y EBANX (sales.engineering@; su formulario no acepta Gmail). Localpayment respondió el 30-dic: ofrece agendar una llamada con su comercial.
  - **[Pagsmile](https://docs.pagsmile.com/reference/payin/submit-a-payin/peru/qrcode) (Brasil):** la que mejor calza para mandar algo por el chat. La API devuelve el QR interoperable (Yape, Plin y bancos; se paga subiendo la captura en la app) y también el [código CIP de PagoEfectivo](https://docs.pagsmile.com/reference/payin/submit-a-payin/peru/pagoefectivo). El QR pide nombre, DNI y correo del comprador; el CIP solo correo. No publica tarifa ni si acepta persona natural.
  - **[Xtreed](https://xtreed.com/preguntas-frecuentes/):** registro abierto, sin mensualidad, 6,99 % + US$0,50; Yape, PagoEfectivo y SafetyPay en soles. Libera a los 7 días, retiro gratis desde US$50 a banco local. Dice que se vende antes de aprobar documentos. Es solo un link de pago. Sin reseñas independientes; Stripe es su procesador.
  - **[Payválida](https://payvalida.com/empresas/tarifas/) (Colombia):** Yape y QR en Perú; S/ 2,75 + impuesto por pago hasta S/ 100 (tarifa de efectivo). Sin confirmar si un comercio de Colombia cobra en Perú.
  - **31-dic 1:10 a. m., consultas enviadas (con el sí del dueño):** Pagsmile (support@; sin rebote) y Payválida (info@ solo da respuesta automática; se reenvió a admin.co@, sin rebote). **Xtreed no se pudo contactar:** el correo que publica rebota ("User unknown") y su formulario de contacto es un dibujo, no tiene campos. Solo queda su WhatsApp. Mala señal: no abrir cuenta ahí sin aclararlo.
  - **[Koywe](https://www.koywe.com/es/products/payments) (Chile):** cobro por Ligo; su página de Perú habla de RUC y no publica comisión.
  - Con la tecnología pero de venta corporativa: D24, Bamboo, Floid, PayRetailers, Mesa de Pagos, Nuvei.
  - **Descartadas:** LeonaPay (sin Perú ni Yape), Greenn (CPF), Kiwify y Monetizze (en Perú solo tarjeta), Perfect Pay, Cakto, Eduzz, Ticto, Hubla (sin Yape), Culqi, Izipay, Niubiz, Mercado Pago, Flow, PayU (piden RUC, documento o cuenta peruana), Bold, Wompi, ePayco, Cobre (no cobran en Perú).
  - **Impuesto por revisar con un contador:** desde diciembre de 2024 Perú cobra [18 % de IGV a servicios digitales vendidos desde afuera](https://www.ey.com/es_pe/technical/tax-alert/ley-igv-servicios-digitales) a personas naturales. Preguntar si la plataforma lo recauda.
- **31-dic: respuestas. dLocal Go quedó ACTIVADA** (soporte, 8:17 a. m.). El link de prueba de S/ 22,90 ya muestra tarjeta, efectivo, transferencia y **Yape**. En efectivo está **PagoEfectivo** (da un código CIP), KasNet, Tambo+, Western Union y otros.
  - Yape y PagoEfectivo piden nombre, apellido, DNI o RUC y correo antes de pagar. Según su documentación, los datos que se manden al crear el pago ya no los pide la página: el bot podría pedir nombre y DNI y mandar el resto.
  - **PagoEfectivo da un código de 9 dígitos y un QR que se paga con Yape o Plin** (lo vio el dueño el 31-dic a las 11 a. m.; vence a los 15 días). El QR se leyó y trae el valor exacto y a PagoEfectivo como comercio. Cuesta 2,99 % + US$0,99 (~US$1,19 por guía, ~18 %); Yape directo, 2,99 % (~US$0,20).
  - **Primera prueba con un cliente (31-dic, 11:08 a. m.):** a un cliente de Calderería que pidió tres veces el número de Yape se le mandó en el chat la imagen con ese QR y el código (entregada). El cobro se creó a mano: si paga, hay que confirmarlo en dLocal y entregar desde el panel. A mano: `guias-privadas/herramientas/operacion/imagen.js`.
  - Para mandar el QR solo desde el bot haría falta que dLocal dé el código por API: la página pide nombre, DNI y correo, y tiene protección contra robots. No usar datos de otra persona ni el mismo documento para todos los clientes.
  - Su API no entrega el código ni un número directo: el cliente paga en la página de dLocal. Sin probar: la pantalla que sale después de confirmar y un pago real. Avisan por correo que el checkout se usa solo en el sitio aprobado: confirmar que se puede mandar el link por WhatsApp.
  - Los documentos seguían "en revisión, menos de 48 horas hábiles" (1:55 a. m.): confirmar que ya se puede retirar.
  - **KunfuPay (sí sirve, plan B):** acepta persona natural de Colombia, Yape (QR) y PagoEfectivo (CIP) en su página, con API de links y webhook. Comisión habitual 7,5 % más el costo del medio; retiro 2,80 (USD o EUR) + 1 %, por Bre-B. En cuentas nuevas liquida cada 15 días y retiene 25 % por 28 días. No tiene Plin ni entrega el código por API.
  - **Localpayment:** cuentas CCI en soles por cliente (transferencia); no confirma Yape. Responde a más tardar el 4-ene si acepta persona natural y las tarifas. Pide volumen mensual y si se integra por API o por links.
  - Sin respuesta todavía: Pagsmile, Payválida y EBANX.
- **1-ene tarde, procesadores que entregan el QR de Perú por API (para mandarlo por el chat):**
  - **Localpayment:** su documentación sí tiene [QR de Perú](https://docs.localpayment.com/docs/qr-peru.md) que se paga con Yape, Plin o cualquier banco (devuelve el texto del QR; la imagen se dibuja) y [QR de Bolivia](https://docs.localpayment.com/docs/qr-bolivia.md) (devuelve la imagen). Pide nombre, documento y correo del comprador. Pide documentos de empresa; no publica si acepta persona natural. El alta empieza en su [formulario](https://www.localpayment.com/es/onboarding/), que pide el número de registro: lo escribe el dueño.
  - **Pagsmile:** no tiene registro abierto. Formulario de contacto enviado el 1-ene con el sí del dueño; la página se cerró sin mostrar confirmación.
  - **[TumiPay](https://docs.v2.topup.com.co/docs/pe/payin) (Colombia), corrige lo anotado el 31-dic:** sí cobra en Perú. Devuelve la imagen del QR, hasta S/ 500; no nombra Yape ni Plin. Pide documento, celular, correo y nombre.
  - **[ProntoPaga](https://docs.prontopaga.com/docs/payins-peru-qr) (Chile):** QR con Yape y Plin, pero el cliente escribe el monto a mano.
  - **[Payelu](https://www.payelu.com/):** QR de Perú y Bolivia, paga en cripto y habla de retiro mínimo de 10.000. **[Payop](https://www.payop.com/faq-category/account-verification):** PagoEfectivo, acepta comerciante individual con documento oficial.
  - Ninguno publica si basta el RUT de persona natural ni la tarifa.
- **Yape → Nequi en Colombia (lo encontró el dueño el 1-ene): existe y está en la ayuda oficial de Yape.** Falta verlo con un pago real.
  - **Cómo:** en Yape, Remesas → Quiero yapear → Colombia → billetera digital → Nequi o DaviPlata ([pasos](https://www.yape.com.pe/preguntas-frecuentes/remesas/que-es-remesas-al-exterior)). Pide nombres, apellidos, celular y departamento de quien recibe; en esas pantallas el cliente no escribe su DNI ni sale a otra página. Lo anuncia "en minutos"; el comprobante de ejemplo dice "En proceso" y máximo 3 días hábiles. Sirve con Yape BCP y Yape con DNI.
  - **Comisión:** S/ 10 por envío hasta S/ 300, la paga el cliente ([tabla](https://www.yape.com.pe/preguntas-frecuentes/remesas/cuales-son-las-comisiones-o-tasas-asociadas-con-remesas-al-exterior)). Una guía de S/ 22,90 le costaría S/ 32,90. También S/ 10 a México y Estados Unidos; S/ 0 a Bolivia.
  - **Dudas:** un sitio poco conocido dijo en agosto de 2026 que lo habían suspendido; la ayuda oficial lo muestra disponible el 1-ene-2027. No se encontró si permite pagos de ventas o solo envíos personales. Nequi recibe hasta [US$2.700 al mes](https://www.nequi.com.co/personas/moneda-extranjera/remesas) en remesas con depósito de bajo monto.
- **Cuenta peruana o Yape a nombre del dueño desde Colombia (revisado a fondo el 1-ene, pedido del dueño): a distancia y solo con pasaporte no se encontró ninguna.**
  - **Yape:** con carné o pasaporte exige [tarjeta débito BCP](https://www.yape.com.pe/preguntas-frecuentes/crear-tu-cuenta-yape/como-me-registro-a-yape-con-carne-de-extranjer%C3%ADa-o-pasaporte); el Yape solo con documento es para DNI peruano; desde el 1-ene-2027 [ya no se crean con tarjetas de otros bancos](https://www.yape.com.pe/preguntas-frecuentes/crear-tu-cuenta-yape/puedo-crear-una-cuenta-yape-con-la-tarjeta-de-otro-banco-o-caja).
  - **Global66:** Perú pide [DNI o carné de extranjería](https://ayuda.global66.com/docs/cuenta-global-personas/revision-del-documento-de-identidad/) (el dueño intentó con pasaporte y no lo dejó). Desde Colombia, sus [datos para recibir](https://www.global66.com/co/iban/) son en dólares y euros; no se vio soles.
  - **Panda:** [pide DNI](https://www.panda.com.pe/). Ligo, Bim, Prex, Agora y el registro de Lemon no abrieron; sin confirmar.
  - **Localpayment, la única vía a distancia que aparece:** [cuentas CCI](https://docs.localpayment.com/docs/create-a-virtual-account) abiertas a residentes extranjeros, y en Perú acepta [DNI, CE, RUC y pasaporte](https://docs.localpayment.com/docs/peru). La cuenta queda a nombre de Localpayment y el pago avisa solo. No dice que se pueda pagar desde Yape a esa CCI (para Yape documenta el QR, que pide documento del cliente). Sin tarifa. Depende de que aprueben la cuenta.
  - **Viajando:** cuenta básica en una agencia con pasaporte (la ley lo permite desde jun-2025, pero ningún banco grande publica cómo y algunos empleados la niegan, según [Rio Times](https://www.riotimesonline.com/banking-peru-foreigners-2026/); tope 2027 de S/ 15.960 al mes). Con carné de extranjería se abre todo (BCP, Yape, Global66): hay un [trámite por Mercosur](https://www.gob.pe/12927-cambiar-calidad-migratoria-residente-cambiar-a-calidad-migratoria-por-acuerdos-mercosur), S/ 161,40 y hasta 30 días hábiles, personal y residiendo en Perú (leído en el resumen del buscador; la página no abrió).
- **¿Yape propio con pasaporte, número peruano y una tarjeta de una app tipo Littio? (30-dic): no sirve así.** Con pasaporte o carné, Yape exige tarjeta de débito **BCP** ([ayuda de Yape](https://www.yape.com.pe/preguntas-frecuentes/crear-tu-cuenta-yape/como-me-registro-a-yape-con-carne-de-extranjer%C3%ADa-o-pasaporte)); no vale la de otra app. El BCP pide a extranjeros carné de extranjería o de identidad más pasaporte, en agencia ([Cuenta Ilimitada](https://www.viabcp.com/cuentas/cuenta-ahorro/cuenta-ilimitada-bcp), leído en el buscador; la página no abrió). BNKA pide DNI para soles, Prex y Jet Cash piden residencia, ARQ (antes DolarApp) no aparece habilitada en Perú (una reseña). Sin leer: Ligo, Lemon, Bim y Global66 (no abrieron). Comprar o alquilar el Yape de otra persona: descartado, la plata queda a nombre ajeno y es la forma típica de las cuentas de fraude; el [D. Leg. 1744](https://elperuano.pe/noticia/308625-prestar-tu-cuenta-bancaria-para-recibir-dinero-de-extorsiones-puede-llevarte-a-prision-conoce-el-d-leg-1744) castiga prestarlas para extorsión.
- **Yape con un botón (`src/yapePagina.js`, PUBLICADO el 29-dic, aprobado por el dueño):** `/yp/<token>`; el cliente toca el botón, sale "Abrir Yape" y aprueba en su app. No llena correo ni dirección. Probado en producción: Whop creó el pago y abrió Yape. **Solo sirve desde el celular que tiene la app** (en computador da error). Falta un pago real. Usa el mismo correo del panel que OXXO. Ver `GET /api/yape-pagos`; prueba sin cliente `POST /api/yape-prueba?guia=&pen=`; `node scripts/test_peru.js` (41 comprobaciones).
- **Nuestro cobro (publicado el 29-dic):** S/ 22,90, tachado 39, último seguimiento 17,90, todo por el link de Whop en soles.
- Fuentes: https://docs.whop.com/payments-and-billing/local-payment-methods.md · https://docs.whop.com/payments-and-billing/fees/regional-fees.md · https://www.yape.com.pe/terminos-y-condiciones/yape-persona · https://orientacion.sunat.gob.pe/igv-servicios-digitales

## Qué país sigue, Estados Unidos y Europa (30-dic-2026, pedido del dueño; nada encendido)
**AprendIA hoy** (Biblioteca de anuncios, búsqueda exacta "aprendia.shop"): México ~1.800, Perú ~1.600, **Venezuela ~810, Bolivia ~760**, Colombia ~570. Mundo ~5.600: esos 5 países suman casi todo. **0 anuncios** en Estados Unidos, España, Italia, Argentina, Chile, Ecuador y Guatemala (podría anunciar con otro dominio; no se encontró).
- **Venezuela y Bolivia:** el problema es cobrar. Whop bloquea Venezuela y no tiene medios de Bolivia; el QR boliviano sale de una cuenta en un banco de allá.
- **España, otros sí venden:** "guía visual" ~1.900 anuncios (EE. UU. ~700). Muchos apuntan a varios países a la vez. Uno dirigido solo a España ("Psicología en Mapas", 220 fichas en PDF) lleva desde el 26-oct y alcanzó 51.890 personas; lo vende a ~US$17 en página, con tarjeta. No se ven sus ventas.
- **Littio Europa:** IBAN, 2,99 euros por pago, 1 a 3 días hábiles, y **no acepta transferencias de terceros** ([ayuda](https://intercom.help/littio/es/articles/10552281-como-solicito-los-datos-de-mi-cuenta-europa)). No sirve para cobrarle a clientes. La de EE. UU. cobra US$2,99 por pago.
- **Whop en España:** tarjeta, transferencia europea (1 % + US$0,30) y PayPal; no aparece Bizum. Chile: Webpay 4,9 % + US$0,30. Argentina: MODO y Rapipago. Ecuador: solo globales.
- **IVA:** a consumidores de la UE se les cobra desde la primera venta (España 21 %). Falta confirmar si Whop lo declara por nosotros.
- **Costo real nuestro en diciembre (CPM / chat):** Colombia 7.241 / 674, México 7.371 / 531, Perú 7.249 / 777, Ecuador 8.329 / 1.108, Chile 12.478 / 632 (9 chats).

| Estimado, sin probar | CPM publicado | Chat | Precio | Cierre para empatar |
| :-- | --: | --: | --: | --: |
| España | US$5,5-8 | 1.800-2.600 | US$17 | 4-6 % (con el IVA descontado) |
| EE. UU. en español | US$16-21 | 5.100-6.700 | US$24,99 | 6-8 % |

Colombia cierra ~3 % y México ~5 %. CPM: [Adligator](https://adligator.com/blog/meta-ads-cpm-by-country-benchmarks). Leer una prueba de ~30 chats costaría ~65.000 pesos en España y ~180.000 en EE. UU.
**Propuesta:** Perú primero; después una prueba pequeña en España antes que en EE. UU., con edición propia. Bolivia y Venezuela solo si aparece cómo cobrar.
- **Tarjeta en Perú, Whop contra dLocal (formularios vistos el 31-dic):** dLocal cobra 2,99 % y pide nombre, apellido, DNI y correo; Whop cobra 4,9 % + US$0,30 y pide correo, nombre, dirección, ciudad, código postal y provincia (sin DNI; también muestra Google Pay y Apple Pay). Queda dLocal: es más barato y pide menos campos. La tarjeta por Whop, sin DNI, sigue en el "Paga por aquí" de la página del botón de Yape. En S/ 22,90: tarjeta o banco por dLocal ~670 pesos, tarjeta por Whop ~2.130, QR de PagoEfectivo ~4.070.

## Venezuela y Bolivia (31-dic-2026, pedido del dueño; nada encendido)
**AprendIA hoy** (búsqueda exacta "aprendia.shop", conteo aproximado de Meta): México ~1.600, Perú ~1.500, **Venezuela ~710** (~810 ayer), **Bolivia ~680** (~760 ayer), Colombia ~510; mundo ~5.000. 0 en Ecuador, Chile, Guatemala, República Dominicana y Costa Rica (con ese dominio).
- **1-ene ~11:45 p. m.** (misma búsqueda): México ~1.700, Perú ~1.400, Bolivia ~770, Venezuela ~660, Colombia ~660; mundo ~5.100. Argentina en 0 (tenía ~64 el 26-dic), España en 0; Ecuador, Chile y Estados Unidos tampoco muestran anuncios.
- **Venezuela, más vistas** (420 anuncios leídos, 155 guías, casi todas "Edición Venezuela"): inyección diésel, tarjetas inverter, osciloscopio automotriz (72 días), ventilación mecánica (51), contabilidad del transporte, estudio de seguridad física (51), escolta (51), electrónica práctica (56), ergonomía REBA/RULA (48). Solo 3 de las leídas llevan más de 60 días: allá son más nuevos que en Perú o México. Ya tenemos ventilación, contabilidad del transporte, estudio de seguridad, electrónica y ergonomía en edición Colombia; falta edición Venezuela.
- **Bolivia, más vistas** (180 leídos): almacén de medicamentos, eco MSK (82), saneamiento de tierras INRA (62), planta concentradora (65), contabilidad del transporte (66), ventilación mecánica (78).
- **Público de 22-65 años en Meta:** Venezuela 16-19 millones, Bolivia 7-8, Perú 23-27, Colombia 36-42.
- **Costo de la pauta en Venezuela:** sin dato propio. Solo una [guía de dropshipping](https://stockeado.co/blog/dropshipping-venezuela-guia-2026) habla de US$0,50-2 por mil impresiones, sin fuente. Lo nuestro en diciembre: Colombia 7.080 pesos, México 7.053, Perú 6.022.
- **Cobro en Venezuela:** Whop la bloquea y dLocal Go [no la cubre](https://helpcenter.dlocalgo.com/en/articles/7229140-in-which-countries-can-i-sell-with-dlocal-go). Queda Pago Móvil o transferencia a la cuenta de un tercero (el dueño la está consiguiendo). El comprador necesita teléfono, cédula y banco del titular, así que esos datos le llegan a cada cliente: el titular tiene que aceptarlo. Se verificaría por captura, como en México.
- **Cambio:** el bolívar pasó de 301 a ~950 por dólar en 2026 ([Efecto Cocuyo](https://efectococuyo.com/economia/dolar-bcv-supera-los-bs-950-a-dos-dias-de-finalizar-2026-y-acumula-un-alza-de-mas-de-218/)); al convertir en Binance la brecha es ~16 % ([Criptotendencias](https://www.criptotendencias.com/stablecoins/dolar-binance-hoy-venezuela-29-diciembre-2026/)). Con precio de US$5 a tasa oficial quedan ~14.800 pesos; con US$6,50, ~19.200. A 500 pesos por chat, empata con ~3,4 % y ~2,6 % de cierre (cálculo, sin otras comisiones).
- **Bolivia:** dLocal Go sí la cubre y dLocal tiene [QR boliviano](https://www.dlocal.com/payment-method/vpay-payment/); falta confirmar que esté activo en Go y si pide documento.
- **Cobro en Bolivia, plataforma por plataforma (1-ene-2027, pedido del dueño; nada conectado ni probado con un pago):**
  - **QR de una cuenta boliviana de alguien de confianza:** lo más fácil para el cliente (no da datos, paga con la app de cualquier banco) y sin comisión de plataforma. Según el [Banco Central de Bolivia](https://www.bcb.gob.bo/webdocs/sistema_pagos/REQUERIMIENTOS%20OPERATIVOS%20M%C3%8DNIMOS%20DE%20SEGURIDAD%20PARA%20INSTRUMENTOS%20Y%20CANALES%20ELECTR%C3%93NICOS%20DE%20PAGO%202026.pdf) (leído en el resumen de la búsqueda), el QR de cobro puede durar hasta un año, el monto es opcional y muestra el nombre y la cuenta del titular. Se verificaría por captura. Falta la cuenta y cómo traer la plata.
  - **KunfuPay:** en la página de pago de otro vendedor, con país Bolivia, un mismo botón muestra tarjeta, QR y Google Pay, en bolivianos, y solo exige correo (el teléfono sale opcional). No se vio la pantalla siguiente, así que falta confirmar que de verdad salga el QR. Tienda en revisión.
  - **Localpayment:** [QR de Bolivia](https://docs.localpayment.com/es/docs/qr-bolivia.md), devuelve la imagen para mandarla en el chat y avisa el pago. Su [API](https://docs.localpayment.com/reference/payins.md) pide nombre, documento, correo y teléfono. Cuenta en revisión; tarifa sin publicar.
  - **dLocal Go:** [cubre Bolivia](https://helpcenter.dlocalgo.com/es/articles/7229140-en-que-paises-puedo-vender-con-dlocal-go); su [lista de precios](https://www.dlocalgo.com/pricinglist) de abril de 2023 solo trae transferencia (Banco Nacional de Bolivia) al 2,99 % más impuesto local, y tarjetas "próximamente". El [QR con imagen](https://docs.dlocal.com/docs/bolivia) está documentado en el dLocal grande, con documento obligatorio; en Go sin confirmar.
  - **dLocal Go, visto dentro de la cuenta el 2-ene:** QR de Bolivia ACTIVO (2,99 %), débito 1,99 %, crédito 2,99 %, Banco de Crédito de Bolivia 2,99 %, Pago al Paso 3,99 %; Banco Nacional apagado (sin impuestos). Página de pago real con un cobro de prueba de 80 bolivianos (US$6,05 antes de comisión): para el QR pide nombre, apellido, documento (**solo CI o NIT**) y correo. Un QR por cobro, no uno fijo. Falta ver la pantalla del QR. El panel de dLocal cierra la sesión si se recarga la página: moverse por el menú.
  - **AprendIA en Bolivia (captura del dueño, 2-ene):** un QR fijo de una cuenta personal del Banco Bisa, que sirve con la app de cualquier banco, el cliente manda la captura; PayPal de segunda opción.
  - **Whop:** [nada de Bolivia](https://docs.whop.com/payments-and-billing/local-payment-methods.md).
- **Precio de AprendIA en Venezuela (captura de su chat que mandó el dueño, 31-dic):** Bs 5.229, tachado Bs 8.905 = US$5,50 y US$9,37 a la tasa oficial de 950,65. Cobra por Pago Móvil (paga, manda la captura, recibe el PDF) y también muestra PayPal. **El dueño decidió manejar el mismo:** US$5,50, tachado US$9,37; último seguimiento US$4,30 (misma proporción que en Perú). Quedan ~16.200 pesos después del cambio en Binance; a 500 pesos por chat empata con ~3,1 % de cierre. Usan una imagen de confianza con los 3 pasos: la nuestra solo con cifras reales de Novika.
