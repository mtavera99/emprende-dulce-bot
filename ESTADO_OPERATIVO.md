# Estado Operativo — Producto Digital (`lowticket-bot`)

**Última actualización:** 2026-12-14 tarde (COT) — Claude Code (Kit Visita de Bomberos + fábrica de guías)
**Último commit de código en `main`:** reel cuadrado + zona segura (`scripts/guias/reel.js`).

## Estado
- Bot en producción en Render (`emprende-dulce-bot`), entrega por enlace personal `/acceso/<token>`.
- Foco: kits normativos (Sanidad, Bioseguridad, Odontología, Droguerías, Turismo RNT, Fotomultas, Arrendadores); Helados/Moldes/Muebles siguen en el bot pero sin pauta.
- Meta CAPI enviando `InitiateCheckout` y `Purchase` (dataset 1620320046038812). Calidad de coincidencia de Purchase era 0/10: desde `5dfebf6` se manda `external_id` y, si está `META_WABA_ID`, el ID de la cuenta de WhatsApp Business.

## Números (10-nov a 3-dic 2026)
- Pauta Meta: ~$1.561.780. Ventas verificadas: $884.600 (71). ROAS 0,57.
- Por producto: Moldes 0,55 · Sanidad 0,72 · Muebles 0,35 · **Turismo 1,86** · Bioseguridad/Odontología/Droguería 0 ventas.
- Fuga principal: de quienes reciben datos de pago solo ~32 % manda comprobante; la mitad no responde al primer mensaje.

## Cambios del 2026-12-04 (noche)
**Campañas (cuenta Emprende Dulce Ads, act 1136356202211956):**
- Pausadas: VENTAS CAPI Kit RNT (optimizaba "compra en sitio web"), Bioseguridad Odontología, Droguerías.
- Presupuestos: Sanidad $40k → $25k/día; Fotomultas y Arrendadores $30k → $15k/día.
- Reactivada: Venta WA Kit RNT a $20k/día (la única con ROAS > 1).
- Gasto diario activo: ~$190k → ~$75k.
- Regla de corte acordada: Fotomultas/Arrendadores se apagan si llegan a ~$60k gastados sin una venta.

**Bot (kits, `src/kits.js`):**
- Primer mensaje corto sin precios + botones "Sí, la quiero" / "Ver precios".
- Muestra generada en el chat (nombre + NIT, o cédula+placa / cédula+dirección) y enviada en PDF; enlace temporal `/mc/<token>` (6 h, en memoria).
- Seguimientos sin descuento hasta las 18 h; rescate de 15 min propio de cada kit.
- Link de pago opcional: `LINK_PAGO_<PRODUCTO>[_<PLAN>]` o `LINK_PAGO`.
- Prueba: `node scripts/test_kits.js` (35 comprobaciones).

## Cambios del 2026-12-05
- **Moldes internacional (`src/internacional.js`):** números de México, Ecuador y resto de LatAm reciben oferta en USD (Completo US$9.99 / Básico US$4.99, descuento a US$6.99 solo en el último seguimiento), link de pago de Whop creado por API y entrega automática por webhook `POST /webhooks/whop` (firma verificada). CAPI reporta en USD y con el país del número. Prueba: `node scripts/test_internacional.js` (42 comprobaciones).
- **Sin Whop configurado** el bot responde "en un momento te envío tu link" y marca el chat para atención manual.
- Guía de activación y campañas MX/EC: `docs/CAMPANAS_INTL_MOLDES.md`.
- **Whop configurado:** negocio renombrado a Novika, producto "Patrones de Costura PDF" (`prod_JZIawHrFZQz05`), webhook a `/webhooks/whop` activo, 4 variables WHOP_* en Render. Probado: el bot genera links de US$9.99 / 4.99 / 6.99.
- **Campañas MX/EC ENCENDIDAS el 5-dic** (por pedido del dueño, antes del KYC de Whop): `[MX] Moldes USD - WA` (120250769614990743, $20.000/día) y `[EC] Moldes USD - WA` (120250769615750743, $15.000/día). Un anuncio estático cada una con imagen corregida a "Pago único: US$9.99" (copia local en `creatives/moldes_intl/`, carpeta fuera de Git). IDs agregados a `metaIds` de moldes.
- 5-dic: se sumaron 2 piezas por país (3 en total): video 2 reeditado (letrero cubierto con US$9.99 y cortado en 31 s, antes de que la voz diga el precio en pesos) y estático "Muestra GRATIS por WhatsApp". Si el primer mensaje pide la muestra, el bot la envía de una.
- Los videos "Master Moldes" originales **no sirven** fuera de Colombia: llevan "$10.000 PESOS" en pantalla y uno muestra la caja "AZ creativo" (marca de un competidor; no reusarlo en ningún país).
- `META_WABA_ID` ya está en Render.

## Incidente 2-dic → 5-dic
- Desde el **2-dic ~14:00 COT** faltaba `META_PHONE_NUMBER_ID` en Render: el bot recibía mensajes pero **no enviaba nada** (logs "[WA DEV] Simulación envío…"). Causa del origen desconocida (no aparece en eventos de Render).
- **Arreglado el 5-dic 11:00 COT:** se cargaron `META_PHONE_NUMBER_ID` y `BOT_WHATSAPP`; verificado con entregas reales (sent/delivered/read) a leads de MX y EC.
- **Recuperación enviada el 5-dic ~11:50 COT** (`src/recuperacion.js`, `/api/recuperacion`): 112 leads de la ventana (28 texto de disculpa, ~84 plantilla HSM del producto con descuento guardado), 0 fallidos; nadie había pagado en la ventana. Cada lead queda marcado `recuperacion5dic` (no se repite). Medir respuestas y ventas de este grupo en 48 h.
- Si las ventas caen a cero de golpe, revisar primero en los logs si aparece "Simulación envío".
- Aparte: desde el 30-nov las plantillas HSM de seguimiento fallan con "Template name does not exist" (#132001) — revisar los nombres en `META_TEMPLATE_REMARKETING_*`.

## Guías PDF (modelo nuevo, 5-dic noche)
- Arriendos y Fotomultas **pausadas** el 5-dic. Piloto del modelo "una guía PDF por anuncio" (estudio en `docs/ESTUDIO_GUIAS_PDF.md`).
- Primera guía: **Gallinas Ponedoras** (60 páginas, 49 fichas, 57 ilustraciones de Gemini). Contenido escrito por Claude. **Subida a Render el 5-dic** (slug `gallinas-ponedoras`, $31.900).
- Campaña creada **EN PAUSA** (5-dic): `[CO] Guía Gallinas Ponedoras - WA` (120250778253880743), conjunto Colombia 25-65 Advantage+ a $20.000/día (120250778254110743), anuncio reel v3 (120250778254760743). IDs ya cargados en `info.json` de la guía. Falta que el dueño apruebe prenderla. Regla: se apaga si gasta ~$60.000 sin venta.
- Reel: `scripts/guias/voz.js` (voz Gemini TTS por frases + tiempos), `scripts/guias/reel.js` (escenas, libro 3D de apertura, subtítulos palabra a palabra, música Lyria con ducking, whoosh), `scripts/guias/capturar.js` (capturas rápidas por DevTools). Config por guía en `guias-privadas/salida/<slug>/reel/reel.json`.
- **El contenido de las guías no va en Git** (repo público): `guias-privadas/` está en `.gitignore`. En producción viven en el disco de Render (`/var/data/guias/<slug>/`).
- Motor: `src/guias/html.js` (plantilla), `scripts/guias/construir.js` (PDF + PNG), `scripts/guias/ilustrar.js` (ilustraciones por API de Gemini), `scripts/guias/subir.js` (sube a Render con el token del panel).
- Bot: producto `guias`; el lead guarda `lead.guia` (detectada por ID de anuncio en `info.json` o por palabras clave). Presentación con portada + botones, muestra PDF, pago normal con OCR, entrega con enlace + PDF en el chat. Prueba: `node scripts/test_guias.js` (21 comprobaciones).
- Endpoints: `POST /api/guias/:slug/:archivo` y `GET /api/guias` (panel), `GET /guias/:slug/{portada.jpg,muestra.pdf}` (públicos).
### Estado de pauta de guías (6-dic)
- **ACTIVAS en Colombia a $15.000/día** (6-dic, aprobado por el dueño): Gallinas, Propiedad Horizontal, Metodología Docente (~$45.000/día).
- **Laboratorio Clínico y Calderería pasadas a [LATAM] México, Perú, Ecuador y Chile**, precio US$7.99 (último seguimiento US$5.99) cobrado por Whop; campañas ACTIVAS desde el 6-dic a $15.000/día cada una (cobro de guías en dólares desplegado; `usd` en `info.json`). Reels con "US$7.99".
- **Apagadas el 6-dic noche (aprobado por el dueño):** [LATAM] Laboratorio Clínico ($11.602, 4 conversaciones, $2.901 c/u, 0 ventas) y [CO] Propiedad Horizontal ($11.768, 4 conversaciones, $2.942 c/u, 0 ventas). Siguen Calderería LATAM ($746/conv), Docente ($818/conv, 1 venta) y Gallinas ($659/conv, 1 venta).
- **Apagada el 6-dic noche (aprobado):** [COL] Venta WA Kit RNT Airbnb (120250717565900743): 3–6 dic gastó $61.054, ~8 conversaciones a $7.632, 0 ventas (las 2 de diciembre fueron el 2-dic). Relanzar el 26-dic con creativos "Renueva tu RNT 2027".
- Vigilar: [MX] Moldes USD ($42.989) y [EC] ($34.906) sin ninguna venta en USD al 6-dic; regla de ~$60.000 por país sin venta → México la alcanza el 7-dic.
- **Apagadas el 7-dic mediodía (aprobado por el dueño):** [MX] Moldes USD (120250769614990743) y [EC] Moldes USD (120250769615750743). 0 ventas en USD desde el 5-dic; el 7-dic eran 21 de 91 conversaciones nuevas y 16 de esas 21 no respondieron.
- Revisión del 7-dic (11:50 a. m.): bot sano (0 fallas de entrega). Ventas del día: Sanidad Llave en Mano $79.900 + Docente $24.900. Arreglado: en guías, la IA describía la muestra como "5 recetas de Postres en Vaso" (`descripcionMuestra` sin caso `guias`).
- Pendiente menor en kits: si el cliente pregunta algo mientras el bot espera nombre+NIT para la muestra, responde "No alcancé a leer bien los datos"; además tomó "Ok" como nombre del negocio.
- Whop: producto "Guías Visuales PDF" (`prod_aeaoWF5r1d00J`) creado el 6-dic y cargado en Render como `WHOP_PRODUCT_ID_GUIAS`. Link de pago de guía aún sin probar con un lead real. KYC pendiente.
- Saldo pendiente de la cuenta publicitaria al 6-dic: ~$92.000.

### 4 guías nuevas (5-dic noche) — todas Colombia, $31.900, campañas EN PAUSA a $10.000/día
| Guía (slug) | Campaña | Conjunto | Anuncio |
| :-- | :-- | :-- | :-- |
| Propiedad Horizontal (`propiedad-horizontal`) | 120250779027940743 | 120250779028120743 | 120250779028720743 |
| Laboratorio Clínico (`laboratorio-clinico`) | 120250779030150743 | 120250779030190743 | 120250779030570743 |
| Metodología Docente (`metodologia-docente`) | 120250779104610743 | 120250779104970743 | 120250779106130743 |
| Calderería (`caldereria`) | 120250779114670743 | 120250779114930743 | 120250779115410743 |
- Las 4 subidas a Render con sus IDs en `info.json`. Gallinas sigue en pausa a $20.000/día (propuesta: bajarla a $10.000).
- Regla propuesta: se apaga la guía que gaste ~$40.000 sin venta. **Falta que el dueño apruebe el presupuesto y la activación.**
- Perú/México más adelante: requiere cobro en USD de las guías por Whop (KYC pendiente).
- **Formatos:** cada anuncio usa el reel cuadrado (`reel.js <slug> --cuadrado`, 1080×1080) en feeds y el vertical en Stories/Reels (personalización por ubicación con `asset_feed_spec`). El vertical deja lo importante entre y≈250 y y≈1450.
- `reel.js` borra su carpeta temporal al terminar (antes la dejaba y llenó el disco el 5-dic).
- Ojo: los packs viejos (moldes, helados, muebles) tienen sus archivos pagos en `public/descargas`, que está en Git público: cualquiera puede bajarlos desde GitHub.

## Productos nuevos (7-dic tarde) — listos, SIN campaña
Elegidos por el dueño a partir del ranking de la competencia (`docs/ESTUDIO_GUIAS_PDF.md`).
- **Kit Asamblea de Propiedad Horizontal** (producto `asambleas`, `src/asambleas/`, Ley 675 de 2001). Kit Asamblea $49.900 (desc. $34.900) / Administración Total $79.900 (desc. $59.900); variables `PRECIO_ASAMBLEAS[_LLAVE]`, `PRECIO_DESCUENTO_ASAMBLEAS[_LLAVE]`. 12 documentos PDF + Word. Muestra en el chat: nombre del conjunto + NIT → Convocatoria en PDF. Rutas `/prueba-asambleas`, `/acceso/:token/datos-as`, `/as/:token/...`. Palabras clave: asamblea, propiedad horizontal, copropiedad, Ley 675, quórum. `metaIds` vacío (agregar al crear la campaña). Prueba: `node scripts/test_asambleas.js`. Temporada fuerte: enero a marzo (asambleas ordinarias).
  - Ojo: la guía `propiedad-horizontal` (campaña apagada) y este kit comparten tema; un texto "propiedad horizontal" sin anuncio va al kit.
- **Guía Ventilación Mecánica para Enfermería** (`ventilacion-mecanica`) y **Guía Frenos de Aire en Camiones y Buses** (`frenos-de-aire`): 60 páginas, 49 fichas cada una, $31.900. **Subidas a Render el 7-dic** (sin anuncios). Reels vertical + 1x1 en `guias-privadas/salida/<slug>/` (fuera de Git).
- Propuesta (falta aprobación del dueño): una campaña WA por producto en Colombia a $10.000–15.000/día; se apaga la que gaste ~$40.000 sin venta. El kit de asambleas conviene lanzarlo ya para llegar a enero.
- Commit `09ddb15` local, **sin push** (requiere aprobación).

## Campañas nuevas y diagnóstico (7-dic noche)
- **Antigravity** montó y ACTIVÓ: [CO] Guía Frenos de Aire - WA (campaña 120250803315190743, conjunto 120250803315550743, anuncio 120250803319930743) y [CO] Guía Ventilación Mecánica - WA (120250803304770743 / 120250803304940743 / 120250803309610743), $15.000/día cada una, página Novika, reel 1x1+9x16, texto correcto. IDs cargados en el `info.json` de cada guía en Render.
- **[CO] Kit Asamblea PH - WA** creada apagada y **ENCENDIDA el 7-dic noche (aprobado por el dueño)**, $15.000/día; regla: se apaga si gasta ~$40.000 sin venta. Datos: (120250802964860743 / conjunto 120250802964920743 / anuncio 120250802964890743): imagen `asambleas_1_catalogo.jpg`, $15.000/día al prender. IDs en `metaIds` de `asambleas`.
- Quedan 2 borradores sobrantes en Ads Manager (copia de Ventilación y una copia de Docente): descartarlos con aprobación del dueño.
- **4–7 dic:** gasto ~$522.000 vs ventas $316.300. La pérdida viene sobre todo de lo que ya se apagó (Moldes MX/EC ~$104.000, Arriendos+Fotomultas ~$59.000, RNT ~$64.000, Lab. Clínico/PH ~$24.000, todos sin venta).
- Por producto (4–7 dic): **Sanidad** ~$141.000 gastado vs $214.600 vendido (ROAS ~1,5, lo único rentable); Docente ~$57.000 vs $56.800 (empate); Gallinas ~$25.000 vs $31.900; **Calderería LATAM ~$25.000, 28 conversaciones, 0 ventas**.
- Calderería: los clientes de Perú/Ecuador piden Yape o depósito al Pichincha; solo hay pago con tarjeta por Whop → **APAGADA el 7-dic noche (aprobado por el dueño)**, campaña 120250779114670743. Activas quedan: Sanidad (original + CBO), Docente (original + CBO), Gallinas, Frenos de Aire y Ventilación Mecánica.
- 7-dic: 2 ventas ($104.800) antes del mediodía, 0 fallas de entrega en WhatsApp.
- **8-dic tarde (arreglo enrutamiento kits):** `PIDE.helados` ya no coincide con *"heladería"* ni *"repostería"*, y `detectarProducto` bloquea cambios de producto por palabras del texto mientras un kit espera datos de la muestra (`ESPERA_DATOS_MUESTRA`) o cuando `productoFijado` está activo; corregidos y rescatados en vivo los 2 leads de Sanidad afectados.
- **8-dic noche (aprobado por el dueño):** apagada **`[CO] Docente CBO 1-1-5 - WA`** (`120250787201060743`) tras llegar a `$43.883` gastados (27 conversaciones, `$1.625/conv`) con `0 ventas`, mientras `[CO] Guía Metodología Docente - WA` (ABO) sigue activa con `3 ventas` (`$81.800`). Activas quedan 7 campañas (`$120.000/día`): Sanidad (original + CBO 1-1-5), Docente ABO, Gallinas, Kit Asamblea PH (1ra venta hoy de `$79.900`), Frenos de Aire y Ventilación Mecánica.
- **9-dic (aprobado por el dueño), tras evaluar 1–9 dic:** Sanidad CBO 1-1-5 $20.000 → **$30.000/día** (ROAS ~5, $460/conv); Sanidad original (120250671073870743) $25.000 → **$10.000/día** (ROAS ~0,67, frecuencia 2,07); Kit Asamblea (conjunto 120250802964920743) $15.000 → **$20.000/día** (ROAS 3 con 1 venta); **apagada [CO] Guía Ventilación Mecánica** (CTR 0,73 %, $2.458/conv, 0 ventas: falla el anuncio). Sin cambios: Docente ABO, Gallinas (corte ~$70.000 sin otra venta) y Frenos (corte ~$40.000; falla el cierre, 8 de 15 no responden). Activas 6 campañas, ~$105.000/día. Pendiente manual del dueño: seguir los 2 pagos pendientes de Frenos y un lead B2B (capacitador de empresas de transporte).

## 4 guías nuevas (9-dic noche) — ACTIVAS en Colombia a $15.000/día cada una
Aprobadas por el dueño ("arranca con las 4 guías y las 4 campañas"). 60 páginas, 49 fichas, $31.900 (desc. $24.900). Subidas a Render con sus IDs en `info.json`. Campañas copiadas de Frenos de Aire (Interacción → WhatsApp, Advantage+ 22-65, página Novika), reel 9x16 + 1x1 como contenido flexible.
| Guía (slug) | Campaña | Conjunto | Anuncio |
| :-- | :-- | :-- | :-- |
| Mecánica de Motos y Motocarros (`mecanica-motos`) | 120250836239050743 | 120250836239130743 | 120250836239090743 |
| Pollos de Engorde (`pollos-engorde`) | 120250836239060743 | 120250836239140743 | 120250836239100743 |
| Raciones para Animales de Granja (`raciones-animales`) | 120250836239070743 | 120250836239150743 | 120250836239110743 |
| Piscicultura de Tilapia y Cachama (`piscicultura`) | 120250836239080743 | 120250836239160743 | 120250836239120743 |
- Arrancaron a $12.000/día; el mismo 9-dic noche se subieron a **$15.000/día** (aprobado por el dueño). Regla: se apaga la que gaste ~$40.000 sin venta. Gasto diario activo sube ~$60.000.
- 9-dic noche: Meta frenó la publicación por saldo pendiente (cobro rechazado a la Visa); el dueño pagó y se destrabó.
- Reels de estas 4 guías con voz local de macOS (`VOZ_LOCAL=Paulina`). Desde el 9-dic noche la clave de Gemini del `.env` vuelve a responder (voz e imágenes). ElevenLabs sigue sin cuota: como `voz.js` usa ElevenLabs primero si hay `ELEVENLABS_API_KEY`, correrlo con `env -u ELEVENLABS_API_KEY` para forzar Gemini.
- Kits: si el cliente manda solo el nombre del negocio, el bot pide solo el NIT (o "sin NIT" para armar la muestra sin él); "Me gustaría"/"Ok" ya no se toman como nombre.
- Kit SG-SST: en pausa por decisión del dueño (muy demorado). Buscar productos más rápidos de armar.
- **[CO] Gallinas CBO 1-1-5 - WA ACTIVA desde el 9-dic noche (aprobado por el dueño):** campaña 120250837048280743, conjunto 120250837048300743, CBO $20.000/día. 4 anuncios: original v3 libro (120250837048290743) + Costos (120250837066470743), Postura (120250837066480743) y Campesino (120250837066490743), cada uno reel 1x1+9x16 con voz de Gemini y el mismo texto. La ABO de Gallinas sigue igual. IDs cargados en el `info.json` de Render (9 IDs).
- **10-dic madrugada (aprobado por el dueño): apagada [CO] Guía Frenos de Aire - WA** (120250803315190743): $37.462 gastados, 37 conversaciones ($1.498 c/u), 0 ventas.
- **Balance 1–10 dic:** pauta $1.243.700 vs ventas $1.053.500 (ROAS 0,85). Por producto: Asamblea 2,05 · Sanidad 1,57 · Gallinas 1,48 · Muebles 1,08 · Turismo 0,91 · Docente 0,78 · Moldes 0,45 (MX/EC $104.874 sin venta). ~$350.000 se fueron en campañas ya apagadas sin venta. Desde el 8-dic las ventas diarias superan el gasto (9-dic: $261.600 vs ~$151.000).
- Guías nuevas al 10-dic: Piscicultura $683/conv (bien), Pollos $1.696, Raciones $1.788, Motos $2.221; evaluar el 12-dic con el corte de ~$40.000.
- **10-dic tarde:** publicados 4 reels nuevos en Kit Asamblea (Plazo, Nombre, Quórum, Cartera; IDs en `metaIds` de `asambleas`, cambio local sin commit). Guía nueva **Reparación de Scooters, Bicicletas y Motos Eléctricas** (`electricos`, $31.900) subida a Render; reel vertical listo, falta el 1x1 y la campaña. Anuncio "[CO] Sanidad - Ruleta 1x1+9x16" (120250854440410743) a medio armar como borrador en Sanidad CBO.
- **10-dic noche (aprobado por el dueño):** apagadas **[CO] Guía Mecánica de Motos** (120250836239050743, ~2 días sin venta) y **[CO] Guía Metodología Docente original** (120250779104610743, $2.675/conv hoy). Pollos sigue (evaluar 12-dic); Asamblea se espera porque se le acaban de sumar reels. Ventas 10-dic: $105.800 (Sanidad, Raciones, Piscicultura) vs ~$137.000 de pauta.
- **10-dic noche (aprobado por el dueño), creado todo por Marketing API:** publicado el anuncio **[CO] Sanidad - Ruleta 1x1+9x16** (120250854440410743, solo los 2 videos de ruleta; ID en `metaIds` de sanidad). **[CO] Guía Motos Eléctricas - WA ACTIVA** a $15.000/día: campaña 120250855341310743, conjunto 120250855341890743 (CO, Advantage+ 22-65), anuncio 120250855343560743 (reel vertical, mismo esquema que Pollos). IDs cargados en el `info.json` de Render. Regla: se apaga si gasta ~$40.000 sin venta. Pollos al 10-dic: $18.962, 23 conversaciones ($824 c/u), 0 ventas; se evalúa el 12-dic.
- API: `copies` con deep_copy falla (máx. 3 objetos); crear campaña con `is_adset_budget_sharing_enabled=false`, conjunto sin `attribution_spec` (solo admite 1 día) y creativo sin `standard_enhancements` (listar funciones una por una en OPT_OUT). Python del sistema no tiene certificados SSL: usar curl.
- Marketing API: el `META_ACCESS_TOKEN` del `.env` es solo de WhatsApp (#10 al leer campañas). El token de anuncios se saca en Graph API Explorer (developers.facebook.com/tools/explorer) con la app **Bot Novika** (no BikerPro Bot) y queda en `.env` local como `META_ADS_TOKEN` (ads_management, ads_read, business_management). **Token largo cargado el 10-dic, vence el 8-feb-2027** (renovar antes). El de corta duración vence en ~1 h; para 60 días: "Abrir en la herramienta de tokens" → "Ampliar token de acceso" (pide la contraseña del dueño). Por Business Settings pide un código a un celular que el dueño no tiene a mano.
- **11-dic:** los IDs de los 4 reels de Asamblea y del anuncio Ruleta estaban solo en local; un lead de un reel de Asamblea se vendió como guía PH a $31.900. Subidos a `main` el 11-dic. Ventas 11-dic a las 11:40: $198.600 (Sanidad x2, Piscicultura x2, 1ra de Pollos, guía PH) vs $64.003 de pauta. 10-dic cerró $105.800 vs $165.901.
- **11-dic mediodía (aprobado por el dueño): apagada Sanidad original** (120250671073870743): sin venta desde el 7-dic, ~$2.000/conv; todas las ventas de Sanidad entran por la CBO. **Apagada también Gallinas CBO** (120250837048280743): $36.365, 68 conv, 0 ventas; las 3 de Gallinas son de la ABO, que sigue.
- **12-dic tarde (aprobado por el dueño): apagada [CO] Guía Raciones** (120250836239070743): $44.671, 34 conv ($1.314 c/u), 1 venta ($31.900 el 10-dic). Siguen Pollos (corte ~$55.000), Motos Eléctricas (corte ~$40.000), Piscicultura, Gallinas ABO, Sanidad CBO y Asamblea (evaluar el lunes 14-dic).
- **12-dic noche (pedido del dueño): Sanidad por sector, 3 campañas ACTIVAS a $15.000/día cada una** (+$45.000/día). Mismo kit y precios de Sanidad ($49.900 / $79.900); el lead guarda `sector` (por ID de anuncio en `ANUNCIOS_SECTOR` de `src/kits.js`, o por palabras del titular/mensaje) y el gancho, el ejemplo y el formulario del comprador hablan de su negocio. Prueba: `node scripts/test_sanidad_sectores.js`. Elegidas por la investigación del 12-dic: en los chats de Sanidad las panaderías cerraron 4 de 9 y comidas rápidas 3 de 9 (restaurantes 7 de 25).
  | Campaña | Campaña ID | Conjunto | Anuncios (9x16 / 1x1) |
  | :-- | :-- | :-- | :-- |
  | [CO] Sanidad Panaderías - WA | 120250879091530743 | 120250879092090743 | 120250879094130743 / 120250879095270743 |
  | [CO] Sanidad Carnicerías - WA | 120250879095420743 | 120250879095470743 | 120250879096760743 / 120250879098180743 |
  | [CO] Sanidad Comidas Rápidas - WA | 120250879104750743 | 120250879104800743 | 120250879106220743 / 120250879107480743 |
  Cada conjunto tiene 4 ángulos × 2 formatos (8 anuncios): Visita, Carpeta, Nombre y Asesor; IDs en `ANUNCIOS_SECTOR` y `metaIds` de sanidad.
  Conjuntos Advantage+ CO 22-65, página Novika, reel "Visita" por sector (`guias-privadas/salida/sanidad-ads/reel/{panaderia,carnes,rapidas}/`, fuera de Git). Regla propuesta: se apaga la que gaste ~$40.000 sin venta. Siguiente en la lista: kit Plan de Emergencias (visita de Bomberos), primero con anuncio de prueba.
- **12-dic noche (aprobado por el dueño): Sanidad CBO 1-1-5 $30.000 → $40.000/día** (6–12 dic: ~$157.000 de gasto vs $688.000 vendidos en Sanidad, ~$430/conv, frecuencia 1,1). Plan: +30 % cada 2-3 días si el costo por conversación se mantiene (siguiente paso $52.000).
- **12-dic noche (aprobado por el dueño):** Kit Asamblea (conjunto 120250802964920743) $20.000 → **$10.000/día** ($93.625 gastados, ~$2.035/conv, sin venta desde el 11-dic; se espera a enero). **Apagada [CO] Guía Motos Eléctricas** (120250855341310743): $29.294, 27 conv ($1.085 c/u), 0 ventas. Sectores Sanidad día 1: Panaderías $342/conv, Carnicerías $380, Comidas Rápidas $794.
- **13-dic tarde (aprobado por el dueño): apagada [CO] Guía Pollos de Engorde** (120250836239060743): $56.797, 76 conv, 1 venta ($25.000); pasó el corte de ~$55.000. Ese día Sanidad Carnicerías hizo su 1ra venta ($79.900) con ~$17.000 gastados ($275/conv).
- **13-dic tarde (aprobado por el dueño): apagada [CO] Kit Asamblea PH** (120250802964860743): $101.668, 48 conv ($2.118 c/u), 2 ventas ($111.800) y ninguna desde el 11-dic. **Relanzar a comienzos de enero** (convocatorias de asambleas ordinarias de marzo-abril); conjunto y anuncios quedan listos.
- **13-dic noche (aprobado por el dueño): muestra de Sanidad con solo el nombre del negocio.** El 13-dic, 12 de 20 que pidieron la muestra no mandaron nombre + NIT. Ahora el bot pide solo el nombre (`soloNombre` en `INFO.sanidad` de `src/kits.js`) y la planilla sale con el NIT en blanco; el NIT se pide después del pago (captura de 12 preguntas). Si mandan nombre + NIT, sale con NIT como antes. Además un correo ya no se toma como nombre del negocio. Medir el 14-15 dic: % de "Sí, la quiero" que reciben la muestra.
- **14-dic mediodía (aprobado por el dueño):** apagada **[CO] Guía Gallinas Ponedoras** (120250778253880743): 7 días $107.708 vs ~$60.000 vendidos (ROAS ~0,55), última venta completa el 9-dic. **Sanidad Comidas Rápidas** (conjunto 120250879104800743) $15.000 → **$20.000/día**: ~$26.000 gastados y 3-4 ventas (~$169.000). Semana 7–13 dic: pauta $1.040.561 vs ventas $1.171.300 (ROAS 1,13). Muestra con solo el nombre: 14 de 23 la reciben (61 %, antes 40 %). Sanidad CBO se queda en $40.000 ($/conv subió de ~$430 a ~$580); revisar el miércoles 16-dic.
- **14-dic tarde (aprobado por el dueño): atribución de compras.** En 30 días Meta no atribuía ninguna compra a los anuncios. El 97 % de los leads trae `ctwa_clid` (diagnóstico en `GET /api/diagnostico-ctwa`), pero el dataset 1620320046038812 es un píxel web sin página ni WhatsApp vinculados. Se aceptaron las Condiciones de herramientas empresariales y se creó en "Emprende Dulce Ads" el dataset de mensajes **"Novika - Chats WhatsApp" (1504528468309776)**, vinculado a la página Novika. `src/metaCapi.js` manda además cada InitiateCheckout/Purchase con `ctwa_clid` a ese dataset (`META_DATASET_CHATS`, token `META_CAPI_TOKEN_CHATS` o `META_CAPI_TOKEN`); el resultado queda en el diagnóstico (`capi.ultimosEnvios`). La WABA está en el portafolio "Emprende Dulce". Revisar en 2-3 días si las campañas muestran compras; después evaluar campaña de Ventas de Sanidad.
- **14-dic noche (aprobado por el dueño): Sanidad Comidas Rápidas** (conjunto 120250879104800743) $20.000 → **$26.000/día**: ~$39.000 gastados y 4 ventas ($248.900, ROAS ~6). **Carnicerías NO se escala**: chats baratos (~$260/conv) pero 1 venta en 149 chats; sigue en $15.000. Escalar por ventas, no por costo por chat.
- **14-dic noche: arreglado el envío al dataset de chats** (`c2ae052`): exige `page_id` de Novika en `user_data` (el dataset está vinculado a la página, no a la WABA); antes Meta rechazaba todo con "Invalid parameter". Primer InitiateCheckout aceptado a las 21:44 COT. Pendiente: ver "Compras" atribuidas en Ads Manager y luego armar campaña de Ventas de Sanidad.
- **14-dic noche (aprobado por el dueño): arreglo Bomberos (`a5bd015`, en Render 23:53 COT).** El saludo del anuncio ("…para la visita de Bomberos") elegía el plan de $49.900 y el bot mandaba las cuentas sin gancho ni muestra: les pasó a los 7 leads de la campaña hasta ese momento (por eso ~$750/conv sin respuesta). Además, repetir "quiero el plan…" en el gancho de un kit ya manda la muestra (antes las cuentas) y "Aún no le tengo nombre" ya no se toma como nombre. A 6 de esos leads se les escribió desde el panel ofreciendo la lista de chequeo gratis ("responde *Muestra*"), bot reactivado. Medir Bomberos desde el 15-dic.
- 14-dic noche: 5 chats que se quedaron sin respuesta por la falla de la IA (18:00-20:20) recibieron mensaje de rescate desde el panel. Pendiente del dueño: la compradora de la guía de Arepas dice que no trae pesos exactos para la masa (el bot prometió que alguien del equipo le escribe).
- **15-dic mediodía (aprobado por el dueño): Sanidad CBO 1-1-5** (120250787656660743) $40.000 → **$30.000/día**. Por ID de anuncio: 8 ventas del 8 al 11-dic, solo 2 del 12 al 15-dic ($129.900 vs $137.883 gastados) con los chats estables (~60/día); el cierre cayó de ~3-4 % a <1 % desde que arrancaron las campañas por sector. Ese día: Wok 2 ventas con ~$5.200 (candidata a escalar al llegar a ~$15.000), Aire Inverter 1; Piscicultura $49.825 desde el 12-dic con 1 venta (evaluar).
- **15-dic mediodía (aprobado por el dueño): Guía Wok escalada**, conjunto 120250902176440743 de $10.000 → **$15.000/día** (2 ventas con ~$5.200). Se le pidieron 2-3 reels nuevos a la sesión de la fábrica, para el mismo conjunto. Revisar el jueves 17-dic: si vuelve a vender, a $20.000; si no vende nada al llegar a ~$30.000 en total, regresa a $10.000.
- **15-dic tarde (aprobado por el dueño): apagada [CO] Guía Piscicultura** (120250836239080743): total $90.571, 124 conv, 4 ventas ($112.700, la última el 12-dic); del 12 al 15-dic ~$58.000 con 1 venta y $1.735/conv el 15-dic.
- **15-dic tarde: arreglo "la IA promete la muestra y no llega"** (commit `6cb017e`, local, sin push): `iaDiceQueEnvio` en `src/ventas.js` ahora reconoce "ya mismo (el sistema) te comparte la muestra" y el bot manda el PDF real. Pasó en 6 chats desde el 1-dic; el de hoy es un lead de Arepas que sigue sin muestra.
- **15-dic tarde: arreglo muestra de kits prometida por la IA** (`cf31d0d`, en Render 17:26 COT). "Generame una planilla gratis" ya pide la muestra; si la IA pide el nombre del negocio, el chat queda en `ESPERA_DATOS_MUESTRA`; si la IA dice "ya te estoy generando la planilla", el flujo la genera (`iaGeneraMuestraKit`, `pareceNombreNegocio` en `src/ventas.js`); "La primera opción me parece perfecta" ya no se toma como nombre. 3 leads de Sanidad sin planilla recibieron mensaje de rescate ("responde *Muestra*").
- El despliegue de `cf31d0d` se colgó 18 min en "Cloning" en Render: se canceló y se relanzó con Manual Deploy → Deploy latest commit (tardó 2 min). Si un deploy pasa de ~5 min, revisar el panel de Render.
- **15-dic noche (aprobado por el dueño): Bloques y Prefabricados ENCENDIDA** (campaña 120250902442440743, conjunto 120250902442600743 a $10.000/día, 2 anuncios activos) en el cupo que dejó Wok al pasar a escalar. En prueba: Aire, Arepas, Cerdos, Presupuestos y Bloques; Wok escalando; Audio en espera.
- 15-dic noche: la clave de Gemini del `.env` responde de nuevo (200 con `gemini-3.1-pro-preview`; ya no da 402). Ojo: `GEMINI_MODEL` del `.env` local apunta a `gemini-3.1-flash`, que da 404; los scripts que usen esa variable fallan (el bot en Render no está afectado).
- **15-dic noche (aprobado por el dueño): chats sin dato del anuncio ya no caen en Moldes.** Si Meta no manda el `referral` y el texto es genérico ("¡Hola! Quiero más información"), el bot pregunta qué anuncio vio (máx. 2 veces; `esperaProducto`, sin seguimientos mientras tanto) y con la respuesta elige el producto. Si no aclara, el chat queda en pausa para atención manual (`productoSinAclarar`). Desde el 8-dic ~50 chats así recibieron Moldes por defecto.
- **15-dic noche (aprobado por el dueño): Sanidad de ~$106.000 a ~$48.000/día** tras el diagnóstico `docs/DIAGNOSTICO_CAIDA_CAMPANAS.md` (más gasto traía más chats pero las mismas 2-3 ventas/día): CBO 1-1-5 $30.000 → $20.000, Comidas Rápidas $26.000 → $12.000, Panaderías $15.000 → $8.000, Carnicerías $15.000 → $8.000. Nuevo método acordado: volumen de guías a presupuesto bajo, ciclo prueba → cosecha → mantenimiento, medir por cierre (ventas/chats) y no por costo por chat.
- **15-dic noche (dueño): fábrica a ~10 guías por día** (encargo a la sesión de la fábrica): 8-10 imágenes por guía en Gemini web con banco por nicho reusable, campañas EN PAUSA a **$7.500/día**. Tope total de pauta ~$180.000/día = Sanidad ~$48.000 + Bomberos ~$15.000 + ~$117.000 para guías (~15 prendidas a la vez, ~7 nuevas por día). Regla de prueba: a ~$7.500 apagar si el chat pasa de $1.200; a ~$15.000 apagar con 0 ventas y 0 pedidos de datos de pago (si alguien los pidió, seguir hasta ~$22.000); 1 venta → cosecha a $7.500; 2+ → $10.000 y 2-3 reels; cierre < ~3 % → mantenimiento a $5.000. Base: costo por chat de guías ~$600, equilibrio con cierre ≥ 2,1 %, las guías buenas venden en sus primeros ~$15.000-20.000. Cada encendido se confirma con el dueño.
- **16-dic madrugada: 2 arreglos en Render.** (1) `a1ee06f`: los 6 anuncios de Sanidad CBO nombran "panaderías" en su texto y desde el 12-dic el bot les decía "para tu panadería" a todos (237 chats sin panadería, 1 compra); ahora con anuncio general el sector sale solo de lo que escribe el cliente y a los mal marcados se les corrige. Puede explicar parte de la caída de cierre de la CBO desde el 12-dic. (2) `dadb0e8`: si Meta rechaza un PDF, el bot reintenta a los 3 s y luego manda el enlace; la muestra de guía solo queda "enviada" si salió (pasó con un lead de Porcicultura el 16-dic 2:45 a. m.).
- Rescate programado para el 16-dic 8:00 a. m.: mensaje de disculpa a los ~74 chats de Sanidad afectados que siguen en la ventana de 24 h, más la muestra de Porcicultura al lead que no la recibió. Los de más de 24 h no se tocan: 138 de 160 ya recibieron la plantilla de seguimiento.
- **16-dic madrugada (aprobado por el dueño): compras a Meta y campaña de Ventas de Sanidad.** Endpoint nuevo `POST /api/capi/reenviar-compras?desde=&hasta=&seco=1` (`5ec8947`): reenvió al dataset de chats las 16 compras del 10 al 13-dic ($641.000; Meta las recibió). El dataset 1504528468309776 se compartió con la cuenta publicitaria (antes solo veía el píxel viejo). Campaña **[CO] Sanidad VENTAS compras - WA** (120250926930690743, Ventas → WhatsApp, optimiza Compra del dataset de chats), conjunto 120250926931060743 a **$15.000/día adicionales** (las otras de Sanidad no se tocan), anuncios Visita 120250926937340743, Carpeta 120250926937790743, Anuncio 1 120250926938230743 (mismos creativos de la CBO). IDs en `metaIds` de sanidad. Comparar 5-7 días contra la CBO de chats por ventas/gasto. **Cambio a las ~4:30 a. m.:** ese conjunto optimizaba "conversiones" con dataset; se pausó y se creó el conjunto **Sanidad compras mensajeria CO 22-65** (120250927309860743, `MESSAGING_PURCHASE_CONVERSION` = "maximizar compras por mensajería", igual que las CAPI Nativo de BikerPro), $15.000/día, anuncios Visita 120250927314400743, Carpeta 120250927315650743, Anuncio 1 120250927316410743.
- **16-dic (aprobado por el dueño): prueba mitad y mitad "muestra sin esperar"** (grupo fijo por número: último dígito par = prueba, `ventas.grupoPrueba`). Base del análisis: quien recibe la muestra compra 8-10 %; quien no, ~0-1 %, y solo 15 % (Sanidad) / 36 % (guías) la recibían. (1) Guías sin páginas de muestra: al grupo prueba le llega el PDF de muestra en el primer mensaje (`abMuestra`). (2) Kits con muestra por nombre (Sanidad, Bomberos): si a los 15 min no mandó el nombre, recibe un ejemplo con "Tu Negocio" (`abNombre`, en `seguimiento.js`). (3) "Ver precios" sin muestra: se le pregunta solo el nombre del negocio (`abPrecios`). Medir en ~1 semana cierre por grupo. Link de Bold (monto abierto, tarjeta/PSE, aparece como "Carbonata") por defecto en `ventas.linkPago`; el mensaje de pago solo avisa "también recibimos tarjeta o PSE" y el link (con el valor exacto) sale cuando el cliente pide tarjeta/PSE (`esPedidoTarjeta`). Horarios: con datos 4-15 dic, la franja 21:00-4:30 tiene el mejor retorno (1,97, chats a ~$603, muchos pagan a la mañana siguiente) y la de 14-18 h el peor (0,72): no apagar de noche; repetir el cruce en ~2 semanas. Textos de confianza sin cifras inventadas (decisión: no publicar números falsos); "envíame ejemplos" activa la respuesta de confianza. Garantía de devolución: descartada por el dueño.
- **16-dic tarde: arreglo "sí" a la muestra** (`6c791a6`, en Render ~14:30 COT). En Sanidad/Bomberos, un "si por favor gracias" o "Sí claro" escrito al gancho mandaba las cuentas en vez de pedir el nombre (6 de 11 el 15-dic); en guías, "Si" al seguimiento 2 ("¿Te envío gratis unas páginas?") mandaba las cuentas con descuento. Ahora ambos mandan la muestra. Sanidad 12–16 dic: ~700 chats y 8 ventas (1,1 %), solo 15 % recibía la muestra.
- **16-dic tarde (aprobado por el dueño): apagadas [CO] Guía Porcicultura** (120250901132350743: $18.421, 27 conv, 0 ventas) **y [CO] Guía Presupuestos y APU** (120250901041230743: $18.213, 22 conv, 0 ventas). Venden: Wok (3), Arepas (2), Aire Inverter (2) y Apicultura (1 venta con $5.400 el primer día). Bomberos ($35.500, 12 con datos de pago, 0 ventas) se evalúa el 17-dic con el corte de ~$40.000.
- **16-dic tarde (aprobado por el dueño): encendidas [CO] Guía Cría de Cuyes** (120250924281920743) **y [CO] Guía Salsas y Ajíes** (120250924092170743) a $7.500/día con el cupo de Porcicultura y Presupuestos (campaña, conjunto y 2 anuncios activados; anuncios en revisión al encender). Total ~$193.000/día con Sanidad compras. En pausa en espera: Jugos, Cafetería, Lombricultura, Hidroponía y Reparación de Audio.
- **16-dic tarde: chats sin anuncio** (`25dcc6b`, `6e07c40`, en Render ~16:30 COT). Al preguntar "¿qué anuncio viste?", respuestas cortas como "Arepas", "Wok", "cerdos" o "pizza" no se reconocían (las keywords de las guías son muy específicas) y el chat quedaba en pausa; ahora se comparan con el título y el slug de cada guía (`porNombre` en `src/guias/catalogo.js`). Nuevo en el panel: `POST /api/chats/:id/producto?producto=guias&guia=<slug>&enviar=1` asigna la guía y manda la presentación normal. Así se rescató el lead de Arepas que esperaba desde el 15-dic 22:10. Ruteo revisado el 15-16 dic: 450 de 451 chats con anuncio recibieron su producto.
- Si `reel.js --cuadrado` falla con Chrome "status 2", matar los Chrome headless colgados (`pkill -f headless=new`) y reintentar.
- En Ads Manager quedan 6 borradores viejos en "Revisar y publicar": no publicarlos.

## Regla de imágenes (14-dic noche, decisión del dueño)
- **Las imágenes de guías, PDFs, portadas y creativos ya NO se generan con la API de Gemini (Nano Banana).** Se hacen en Chrome, en gemini.google.com con la cuenta del dueño (suscripción Google AI), y luego se descargan, recortan y ajustan con el flujo de siempre.
- Motivo: del 1 al 14-dic las imágenes por API costaron ~COP 243.000 (58 % del gasto de Gemini) y dejaron sin saldo la clave compartida con el bot de BikerPro.
- Solo las imágenes necesarias; revisar que no quede marca de agua visible. Si se llega al límite diario, se sigue al otro día, sin volver a la API.
- La API de Gemini sigue sirviendo para texto y OCR.
- **Scripts por cambiar (no modificados, falta confirmación):** `scripts/guias/ilustrar.js` (ilustraciones por API) y `scripts/guias/fabrica.js` (paso "ilustrar" de la fábrica, que lo llama). Hasta que se cambien, la fábrica no debe correr el paso de ilustraciones por API.

## Kit Visita de Bomberos (14-dic) — producto `bomberos`, aprobado por el dueño
- Plan de Emergencias y Contingencias 2026-2027 (`src/bomberos/`, mismo patrón que asambleas). **Kit Visita de Bomberos $49.900** (desc. $34.900, solo formatos con los datos del negocio) / **Llave en Mano $79.900** (desc. $59.900, además planillas con 12 meses fechados, señalización, simulacro, capacitación, cronograma, locativa y gas). Variables `PRECIO_BOMBEROS[_LLAVE]`, `PRECIO_DESCUENTO_BOMBEROS[_LLAVE]`. 13 documentos PDF + Word.
- Muestra en el chat con **solo el nombre del negocio**: Lista de Chequeo para la Visita de Bomberos (PDF). Rutas `/prueba-bomberos`, `/acceso/:token/datos-bo`, `/bo/:token/...`. Prueba: `node scripts/test_bomberos.js` (32 comprobaciones).
- **Regla de mensajes (del dueño):** nunca decir que emitimos el certificado/concepto de Bomberos ni que lo garantizamos, y tampoco decir "no damos el certificado" en anuncios. Ángulos: "¿te llega la visita de Bomberos?", "ten todo listo", "¿estás listo para la visita?". Si el cliente pregunta, la IA explica con naturalidad que la visita y el concepto los hace Bomberos y el kit deja lista la documentación.
- **Campaña `[CO] Kit Visita de Bomberos - WA` ACTIVA desde el 14-dic ~15:40 COT** (Interacción → WhatsApp, Advantage+ CO 22-65, página Novika, $15.000/día): campaña 120250901162320743, conjunto 120250901162850743, 8 anuncios (Visita, Carpeta, Nombre, Asesor × 9x16/1x1): 120250901163360743, 120250901164700743, 120250901165610743, 120250901166680743, 120250901167170743, 120250901167790743, 120250901168180743, 120250901168270743. IDs en `metaIds` de bomberos. Creada con `node scripts/bomberos/campana.js` (todo en pausa; se enciende aparte). Regla: se apaga si gasta ~$40.000 sin venta.
- Reels (voz Gemini, `reel.js --variante`) y escenas en `guias-privadas/salida/bomberos-ads/` (fuera de Git); páginas para reels e imágenes de catálogo con `scripts/bomberos/build_imagenes.js`.

## Fábrica de guías (14-dic) — `scripts/guias/fabrica.js`
- Método decidido por el dueño: tandas de 10-20 guías hechas por IA, revisión diaria para apagar/escalar, guías por debajo del 15 % de la pauta.
- **Regla de prueba nueva (aprobada por el dueño el 14-dic noche; reemplaza $5.000/día con corte en ~$15.000):**
  - Presupuesto: **$10.000/día por guía**, máximo **~5 guías en prueba a la vez** (~$50.000/día). Cuando una se apaga, entra la siguiente en espera.
  - **Etapa 1 (~$8.000 gastados):** si el costo por conversación pasa de ~$1.200, el anuncio no engancha → apagar o cambiar el reel.
  - **Etapa 2 (~$15.000):** si ningún chat pidió precio o datos de pago (InitiateCheckout = 0) → apagar.
  - **Etapa 3 (~$30.000):** 0 ventas → apagar; 1 venta → seguir hasta ~$45.000; 2 o más → escalar a $15.000–20.000/día y hacerle 2–3 reels más.
  - Por qué: las guías cierran ~2,4 % de los chats (las buenas ~4 %, Piscicultura 4/97). A ~$650/conv, $15.000 son ~23 chats y una guía buena tiene ~40 % de probabilidad de no vender ninguna; con $30.000 baja a ~15 %. Cortar a 1,5–2x el costo por venta objetivo (~$20.000 para una guía de $31.900).
- `node scripts/guias/fabrica.js guias-privadas/fabrica/lotes/<lote>.json [--campanas]`: contenido IA (7×7 fichas, `contenido.js` + control de calidad `calidad.js`) → ilustraciones → PDF/muestra/portada → reel vertical y 1x1 con voz (`reel_auto.js` arma el guion solo) → subida a Render (verificada) → campaña WA **EN PAUSA** por Marketing API (`campana.js`, $10.000/día, Advantage+ 22-65, página Novika, 2 anuncios 9x16/1x1) → `info.json` con los IDs. Reanudable; informe en `guias-privadas/fabrica/<lote>/informe.md`. Uso completo: `docs/FABRICA_GUIAS.md`.
- Texto: `gemini-3.1-pro-preview` directo a la API de Google con `GEMINI_API_KEY` (el proxy de `GEMINI_BASE_URL` responde 401).
- **Tanda de prueba `prueba-14dic` (3 guías, 3/3 completas, ~38 min con 2 a la vez, ~US$3,3 de IA por guía: ~US$1 texto + ~US$2,3 en 57 ilustraciones):**
  | Guía (slug) | Campaña (EN PAUSA) | Conjunto | Anuncios 9x16 / 1x1 |
  | :-- | :-- | :-- | :-- |
  | Aire Acondicionado Inverter (`aire-inverter`) | 120250900925440743 | 120250900925560743 | 120250900925900743 / 120250900926020743 |
  | Presupuestos de Obra y APU (`presupuestos-obra`) | 120250901041230743 | 120250901041610743 | 120250901042170743 / 120250901043070743 |
  | Cría y Engorde de Cerdos (`cerdos-engorde`) | 120250901132350743 | 120250901132430743 | 120250901132650743 / 120250901132770743 |
  Las 3 guías están subidas a Render ($31.900, activas) con los IDs en `info.json`. **Las 3 campañas se ENCENDIERON el 14-dic tarde (aprobado por el dueño), $5.000/día cada una (+$15.000/día).** Anuncios en revisión de Meta al encender. Regla: se apaga la que llegue a ~$15.000 sin venta. Plan del dueño: llegar a ~10 guías de prueba a $5.000/día (~$50.000/día).
- **Tanda `t1-14dic` (14-dic noche, temas elegidos con la Biblioteca de anuncios: guías de AprendIA activas en Colombia desde octubre; ver `docs/ESTUDIO_GUIAS_PDF.md`).** 4 de 7 completas, subidas a Render; **campañas ENCENDIDAS el 14-dic noche (aprobado por el dueño)** a $5.000/día cada una (+$20.000/día). Regla: se apaga la que llegue a ~$15.000 sin venta:
  | Guía (slug) | Campaña | Conjunto | Anuncios 9x16 / 1x1 |
  | :-- | :-- | :-- | :-- |
  | Wok y comida oriental (`comida-wok`) | 120250902176360743 | 120250902176440743 | 120250902177080743 / 120250902177360743 |
  | Arepas y masas (`arepas-negocio`) | 120250902184800743 | 120250902185030743 | 120250902185690743 / 120250902186350743 |
  | Bloques y prefabricados (`bloques-concreto`) | 120250902442440743 | 120250902442600743 | 120250902442830743 / 120250902442860743 |
  | Reparación de audio (`reparacion-sonido`) | 120250902460230743 | 120250902460330743 | 120250902460700743 / 120250902460940743 |
  Sin terminar: `informatica-basica` (contenido), `contabilidad-pyme` (ilustraciones a medias), `capacidad-laboral` (sin contenido). Causa: **la clave de Gemini se quedó sin saldo prepagado (error 402)**; el dueño debe recargar en AI Studio. Después, repetir `node scripts/guias/fabrica.js guias-privadas/fabrica/lotes/t1-14dic.json` y sigue donde iba. IA gastada en la tanda: ~US$17.
- **14-dic noche, regla aplicada a las 7 guías activas:** quedan 5 a **$10.000/día**: Arepas (1ra venta el 14-dic), Presupuestos y APU (7 conv, ~$350 c/u), Cerdos (4 conv, ~$470), Aire Inverter (3 conv, ~$590) y Wok (recién encendida). **En pausa en espera** (entran cuando se apague una): Bloques y Prefabricados (120250902442440743) y Reparación de Audio (120250902460230743).
- **15-dic (aprobado por el dueño): Wok escalado.** Conjunto 120250902176440743 a $15.000/día (2 ventas, $56.800, con ~$5.200 gastados). 3 reels nuevos hechos solo con páginas e ilustraciones de la guía (sin imágenes por API) y voz local Paulina: **Costos**, **Menú** y **Cocina**. Cada uno con anuncio 9x16 y 1x1, mismo texto y WhatsApp que el original, creados ACTIVOS (en revisión de Meta al crearlos): Costos 120250916753790743 / 120250916756080743, Menú 120250916767610743 / 120250916768280743, Cocina 120250916777420743 / 120250916778310743. Los 8 IDs de Wok están en el `info.json` de Render (verificado). Reels en `guias-privadas/salida/comida-wok/reel/{costos,menu,cocina}/`.
- **Método nuevo de la fábrica (15-dic noche, aprobado por el dueño):** ~10 guías por día agrupadas por nicho, campañas EN PAUSA a $7.500/día (regla de prueba en `docs/FABRICA_GUIAS.md`). **Texto escrito por agentes de Claude** (`"texto": "claude"`, `scripts/guias/claude_brief.js`), sin API. **Imágenes sin API:** ~15 por guía sacadas del banco por nicho (`scripts/guias/banco.js`, ~1.100 ilustraciones de guías anteriores; una imagen con un animal o producto concreto solo va a guías de ese tema), el resto de fichas con diagrama por código; la portada se hace en gemini.google.com con la cuenta del dueño (`/u/2`, Pro) y se pone con `banco.js poner`. Voz Gemini TTS (centavos).
- **Tanda `t2-15dic` (5/5 completas, subidas a Render, campañas ENCENDIDAS el 15-dic noche a $7.500/día (aprobado por el dueño, +$37.500/día)).** IA por API ~US$0,05 en total (solo voz). ~10 min de texto por guía con 5 agentes a la vez + ~28 min de PDF, reels, subida y campaña.
  | Guía (slug) | Campaña | Conjunto | Anuncios 9x16 / 1x1 |
  | :-- | :-- | :-- | :-- |
  | Hamburguesas (`hamburguesas-negocio`) | 120250923241950743 | 120250923242140743 | 120250923243180743 / 120250923244340743 |
  | Comida callejera (`comida-callejera`) | 120250923241150743 | 120250923241420743 | 120250923243090743 / 120250923244430743 |
  | Pizzería (`pizzeria-negocio`) | 120250923247070743 | 120250923247200743 | 120250923247680743 / 120250923248140743 |
  | Conejos (`conejos-carne`) | 120250923414210743 | 120250923415920743 | 120250923416720743 / 120250923417130743 |
  | Codornices (`codornices`) | 120250923424350743 | 120250923424480743 | 120250923425100743 / 120250923425450743 |
- **Tanda `t3-15dic` (16-dic madrugada): 10/10 completas, subidas a Render, campañas EN PAUSA a $7.500/día** (en espera de cupo dentro del tope de ~$180.000/día; hoy hay ~$14.500 libres). IA por API ~US$0,10 (solo voz), 56 min.
  | Guía (slug) | Campaña | Conjunto |
  | :-- | :-- | :-- |
  | Tamales y lechona (`tamales-lechona`) | 120250924018300743 | 120250924018340743 |
  | Corrientazo (`corrientazo`) | 120250924019700743 | 120250924019760743 |
  | Jugos naturales (`jugos-naturales`) | 120250924020200743 | 120250924020380743 |
  | Salsas y ajíes (`salsas-envasadas`) | 120250924092170743 | 120250924092240743 |
  | Cafetería de barrio (`cafeteria-barrio`) | 120250924099430743 | 120250924099560743 |
  | Apicultura (`apicultura`) | 120250924097200743 | 120250924097300743 |
  | Lombricultura (`lombricultura`) | 120250924212710743 | 120250924213030743 |
  | Hidroponía (`hidroponia-casa`) | 120250924238550743 | 120250924238730743 |
  | Engorde de toretes (`ganado-engorde`) | 120250924237280743 | 120250924237380743 |
  | Cuyes (`cuyes`) | 120250924281920743 | 120250924282190743 |
  Los IDs de anuncios están en el `info.json` de cada guía en Render. Conviene revisar a ojo normas y cifras (las fichas marcan los costos como ejemplo).
- **16-dic (aprobado por el dueño):** guías viejas bajadas sin apagar ninguna: Wok $15.000 → $10.000; Arepas, Aire, Porcicultura, Presupuestos y Bloques $10.000 → $7.500 (Porcicultura y Presupuestos siguen hasta ~$22.000 porque alguien pidió datos de pago). Con ese cupo se **encendieron 4 de la tanda t3**: Tamales y Lechona, Corrientazo, Engorde de Toretes y Apicultura ($7.500 c/u). Quedan en pausa en espera: Jugos, Salsas, Cafetería, Lombricultura, Hidroponía y Cuyes. Total de la cuenta: **$178.000/día** (tope ~$180.000), 15 guías activas. Sanidad y Bomberos sin cambios.
- Pendiente: revisar a ojo el contenido de las 3 (normas y cifras escritas por IA). Los textos de anuncio de esta tanda mezclan "usted" y "tú" (ya corregido en el prompt para las siguientes).
- Código de la fábrica: commit `cd6f603`, ya en GitHub (salió en el push de la sesión de Bomberos del 14-dic). No toca el bot en producción: son scripts locales.

## Tope de descargas (6-dic)
- Render cobró ancho de banda extra en diciembre (~11 GB de 5 GB incluidos), casi todo en un pico del 5-dic por la tarde (descargas de moldes).
- Cada enlace `/acceso/<token>` puede bajar como máximo **1 GB al día** y **3 veces el mismo archivo** (`DESCARGA_TOPE_DIA_MB`, `DESCARGA_TOPE_ARCHIVO_DIA`). Al pasarse ve una página amable (429): compradores de moldes y helados reciben su carpeta de Google Drive; muebles (sin Drive cargado), kits y guías ven "vuelve mañana". El enlace no se desactiva.
- El panel muestra los MB servidos por enlace (total y de hoy). Prueba: `node scripts/test_tope_descargas.js` (20 comprobaciones).
- Abierto: las carpetas de Drive de helados y moldes están escritas en `store.js` (repo público). Propuesta sin hacer: mover los ZIP de moldes a Cloudflare R2.

## Arreglos de la tarde (6-dic)
- Moldes USD: "el plan uno", "el de $185" o un mensaje largo pidiendo el Completo ya envían el link de Whop (antes repetía "¿Qué plan prefieres?" a clientas de México listas para pagar).
- Guías: rescate de 15 min propio (sin "Nequi" para clientes del exterior).
- Kits: si el cliente manda el nombre y el NIT en dos mensajes, se juntan y sale la muestra.
- Ventas del 6-dic a las 3 p. m.: Sanidad x2 y la primera guía (Metodología Docente), $116.700.

## Variedad creativa (6-dic noche)
- Reels nuevos con `reel.js --variante`: Docente (domingo, aula, ia, evaluacion) y Sanidad (`sanidad-ads`: visita, nombre, asesor, carpeta), cada uno vertical + 1x1. Archivos en `guias-privadas/salida/` (fuera de Git).
- **[CO] Docente CBO 1-1-5 - WA** (120250787201060743, conjunto 120250787201080743, CBO $20.000/día): 5 anuncios (original que vendió + Domingo, Aula, IA, Evaluación). **ACTIVA desde el 6-dic ~19:30 COT** (aprobado por el dueño).
- **[CO] Sanidad CBO 1-1-5 - WA** (120250787656660743, conjunto 120250787656670743 = copia de S3-INT2 Comidas Rápidas/Cafeterías 25-60, CBO $20.000/día): 5 anuncios (Anuncio 1 sanidad_creativo_1, el mejor de la campaña original, + Visita, Nombre, Asesor, Carpeta). **ACTIVA desde el 6-dic ~19:30 COT** (aprobado por el dueño). Mismo texto y WhatsApp del anuncio original.
- Las campañas actuales de Docente y Sanidad siguen como están; las CBO nuevas corren en paralelo (+$40.000/día). Regla propuesta: revisar a los 3 días y apagar anuncios con ~$15.000 gastados sin conversaciones.
- 6-dic: Meta bloqueó publicar por saldo pendiente (~$129.000, cobro rechazado a la Visa); el dueño cargó $120.000 y se destrabó.
- IDs nuevos registrados (6-dic): Docente en `info.json` de Render (10 IDs) y Sanidad en `metaIds` de `productCatalog.js`.

## Pendientes
0. **Recordatorio (6-dic):** agregar como segundo administrador del portfolio de BikerPro otra cuenta de Facebook propia del dueño, con 2FA (protección de la cuenta publicitaria; sin tocar nada riesgoso).
1. **Whop:** completar KYC y método de retiro (solo el dueño). Después, prender las campañas MX/EC (regla: 7 días sin tocar; se apaga el país que gaste ~$60.000 sin venta). Hacer versiones de video sin precio en pesos.
1b. **Seguridad:** rotar la API key de Render y el token de Meta Ads que se pegaron en el chat del 5-dic; Meta pidió reautenticar la cuenta publicitaria.
2. **Link de pago:** crear link en Wompi/Bold/Mercado Pago y ponerlo en `LINK_PAGO_SANIDAD` (y demás). El OCR está hecho para Nequi/Daviplata: un comprobante de pasarela puede quedar en revisión manual.
3. Revisar en 48-72 h: conversaciones → muestra en chat → pago por kit (export `/api/chats/exportar`).
4. Turismo: relanzar fuerte del 26-dic al 31-mar (renovación RNT) con creativos "Renueva tu RNT 2027".
5. `scripts/test_sanidad.js` y `test_embudo.js`/`test_planes.js` tienen pruebas desactualizadas (flujo viejo de sanidad y seguimientos del 2-dic).
6. **Seguridad:** revocar en GitHub el token que estaba incrustado en el remoto de la copia vieja (`Desktop/Trabajos/lowticket-bot`).
7. `PAYMENT_WEBHOOK_KEY` y `WHATSAPP_VERIFY_TOKEN` tienen valor por defecto en el código: confirmar valores propios en Render.
8. `render.yaml` no lista las variables nuevas (CAPI, Gemini audio, precios, LINK_PAGO, META_WABA_ID).
9. Audio: hubo un "Error al descargar/procesar audio" en arriendos (revisar `audioService.js`).
10. Limpiar `scripts/` de utilidades de inspección que no son parte del bot.
