# Diagnóstico del negocio Novika (22-dic-2026)

Pedido por el dueño: "en qué punto del mapa estamos". Datos: ventas del bot, pauta de Meta (cuenta Emprende Dulce Ads, 17-nov a 21-dic), 4.444 chats y Biblioteca de anuncios. Solo pauta: no incluye IA, Render ni tiempo.

## Dónde estamos
- **La pauta ya se recuperó.** Punto más bajo: −844.000 pesos (6-dic). Acumulado al 21-dic: **+114.605** (4,67 M de pauta, 4,78 M vendidos). Meta no cobra IVA aparte: los cobros suman lo mismo que la pauta. Con las imágenes por API de diciembre (~243.000) el total real sigue levemente en rojo.
- Por semana (ventas ÷ pauta): 0,34 → 0,53 → 0,67 → 1,23 → **1,52**. El 21-dic iba en 0,99.
- 8 al 21-dic: 1,40, +1.026.944 pesos. Sin el viernes 18: 1,27. Rango probable (90 %): 1,18 a 1,68.
- **La variación diaria es normal:** con retorno de 1,4 y ~9 ventas al día, 1 de cada 4 días sale en rojo por puro azar, y solo ~2 % de las semanas (simulación con ventas reales, pauta de 230.000).

## De dónde sale la ganancia (8 al 21-dic)
| Grupo | Pauta | Ventas | Retorno |
| :-- | --: | --: | --: |
| Arepas + Wok | 153.311 | 597.300 | 3,90 |
| Sanidad (todas) | 804.100 | 1.351.400 | 1,68 |
| Oficios | 366.044 | 429.600 | 1,17 |
| Profesional | 366.138 | 308.200 | 0,84 |
| Campo | 534.260 | 444.000 | 0,83 |
| Otra comida | 166.568 | 131.600 | 0,79 |

- Sanidad CBO, Comidas Rápidas, Arepas y Wok dejaron 1.036.740; todas las campañas juntas, 843.344 (ventas con anuncio identificado). **El resto, sumado, pierde.**
- **La regla "2 ventas = ganadora" falla.** Después de la 2.ª venta, las campañas distintas de Sanidad, Arepas y Wok gastaron 417.427 y vendieron 315.200 (**0,76**). Sanidad CBO 1,81; Rápidas 1,82; Wok 2,31; Arepas 4,20.
- La regla de apagar a 15.000 sin venta sí sirve: el equilibrio de una guía es ~2,3 % de cierre (640 pesos por chat ÷ 28.000 de venta) y una guía que cierra 6 % solo se apaga por error ~1 de cada 4 veces.

## Dónde se pierden los clientes (8 al 21-dic)
- Guías: 1.842 chats → 55 % responde → 64 % recibe muestra → 24 % recibe cuentas → **4,1 % compra**. Sanidad: 1,7 %.
- **De 527 que recibieron las cuentas y no compraron, 273 no volvieron a escribir.**
- 100 compras: 37 % en la primera hora, mediana 8,5 horas, 65 % había recibido al menos un seguimiento.
- **La 2.ª guía a 19.900 después de comprar: 25 ofertas, 0 ventas.**
- De 176 compradores, 6 compraron más de una vez.
- La página de Facebook Novika dice "pago contraentrega y envíos a toda Colombia", tiene 62 seguidores y 0 opiniones. 43 personas que respondieron y no compraron hablaron de físico, impreso, envío o contraentrega.

## AprendIA hoy
- 827 guías en su tienda; la búsqueda "aprendia" pasó de ~5.500 (5-dic) a ~7.300 anuncios activos en todos los países. Mismo precio: 31.900.
- Colombia: 317 anuncios de la red leídos, 108 guías. Del 17 al 22-dic lanzó 28 guías con 130 anuncios (~4 a 5 por guía).
- **Sus guías también se agotan:** los anuncios de octubre pasaron de 75 (14-dic) a 19 (22-dic). Wok y Arepas ya no aparecen en ningún país. Una guía suya dura ~2 meses; no se sabe si los apagó por bajo rendimiento o por la temporada.
- Por eso la fábrica no es una etapa: es permanente.

## Qué hacen los que facturan (cifras declaradas por ellos, sin auditar)
- **Kevin Usuga (Colombia, WhatsApp):** 1.748 compras en un día con más de 11 millones de pauta, retorno ~1,6. Concentra: pocas ofertas, una campaña duplicada 5 veces y 5-10 anuncios nuevos cada 2 días. Entrega primero y cobra después a precio fijo; dice cerrar 25-30 %. Más de 2 meses para llegar. https://www.youtube.com/watch?v=f3gORq3OR0Y
- **Charles Barrox (Brasil, WhatsApp):** un mes a 1,61 con una sola oferta. https://www.youtube.com/watch?v=FUZogrECAVM
- **Tiago Amorim (Brasil):** escala con retorno > 1,6 sostenido 3 días y 4+ ventas; declara 2,78 y 42 % de margen. https://full-receba.efeito.me/
- **Junior Fonseca (Brasil):** valida ~3 de cada 10 ofertas; duran entre 1 mes y 1 año. https://www.youtube.com/watch?v=L68Sky7xS8c
- **Complemento antes de pagar:** Hotmart dice que lo acepta 1 de cada 5 (https://hotmart.com/pt-br/blog/order-bump-da-hotmart). Es de página de pago, no de WhatsApp.
- **Meta:** un conjunto aprende con ~50 resultados por semana (https://www.facebook.com/business/help/112167992830700). Optimizando por conversaciones las guías llegan; por compras, no.
- No se encontró ningún caso auditado de 10.000-100.000 dólares al mes solo con PDFs baratos. El caso más grande gana sobre todo con productos más caros después.

## Conclusión
Modelo validado, no estable. Falta: retorno ≥ 1,6 durante 4 semanas seguidas y que no dependa de 3 productos.

## Plan propuesto (falta aprobación del dueño, nada aplicado)
1. **Regla de ganadora:** 3+ ventas y retorno ≥ 1,5 contando desde la 2.ª venta. Con 2 ventas se queda en 7.500. Bajarían a 7.500: Motores, DJ, Mastercam, Ingeniería Económica y Apicultura (libera 12.500/día).
2. **Concentrar en lo que gana:** Arepas primero, con 5 reels distintos en una campaña aparte usando esos 12.500; después Sanidad y Wok. El total no sube.
3. **Complemento antes de pagar** (una sola transferencia) en lugar de la 2.ª guía después de comprar.
4. **Página Novika:** quitar "pago contraentrega y envíos" y presentarla como guías y kits digitales.
5. **Más kits con el nombre del negocio** (50.000-80.000) para el mismo comprador de Sanidad.
6. **Congelar el bot una semana** salvo fallas, para poder medir. Decidir por semana, no por día.
7. **Después:** prueba controlada de "recibe primero, paga después" a precio fijo en una sola guía (no es lo mismo que el aporte voluntario, que no funcionó en Moldes, Gallinas ni Docente).
8. **Riesgo:** un solo número (calidad amarilla), una página y una cuenta publicitaria.

Puertas: 4 semanas ≥ 1,6 → subir Colombia 20-30 % por semana; Colombia estable a ~500.000/día → México con 2-3 productos ganadores.

## ¿Por qué arrancan vendiendo y después se caen? (22-dic, 5:20 a. m.)
Guías [CO] desde el 8-dic que siguieron 6 o más días:

| Días de vida | Retorno | Costo por chat | Clics (CTR) | Compran de cada 100 chats |
| :-- | --: | --: | --: | --: |
| 1-2 | 3,38 | 484 | 2,04 | 5,9 |
| 3-4 | 2,73 | 706 | 1,50 | 7,4 |
| 5-7 | 0,91 | 649 | 1,53 | 2,1 |
| 8 o más | 0,69 | 669 | 1,41 | 3,1 |

- **Parte es ilusión:** se dejan prendidas las que tuvieron suerte al inicio. Simulación con guías idénticas (3 % de cierre fijo): las que parecen ganadoras rinden 2,09 los días 1-4 y 1,17 después, sin que nada haya cambiado.
- **Parte es real:** la caída nuestra es mayor que la del azar. No es cansancio del anuncio (desde el día 3 el costo por chat y los clics casi no cambian): baja el cierre. Hipótesis sin probar: optimizando por conversaciones, Meta agota primero a los más interesados y después trae gente que conversa pero no compra.
- Los últimos días pueden subir algo: hay quien paga 1-2 días después.
- **Sanidad:** la CBO sigue activa (427.931 gastados, 812.900 vendidos; ventas el 18, 19 y 20-dic). Comidas Rápidas no vende desde el 17.
- **AprendIA (biblioteca de Meta, Colombia, orden por impresiones, 144 anuncios leídos):** a las guías que siguen vivas les suman anuncios nuevos cada 1-3 semanas y dejan el viejo. Soldadoras: 15, 16 y 29-oct y 12-nov. Pulpas: 4, 9 y 26-nov. RAS: 5 y 24-nov. La biblioteca no muestra presupuesto ni ventas: que gasten poco por guía es posible, no comprobado. No pautan en España, donde sí se vería el alcance.
- Ventas por cada guía para el modelo de 30 campañas a 7.500 (venta media 27.153): 15 ganadoras a 0,55 ventas/día empatan; a 0,83/día dan 1,5. Entre ventas se gastan ~13.000 de mediana y 9 de cada 10 llegan antes de ~25.000.
