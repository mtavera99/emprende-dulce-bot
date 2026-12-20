# Fábrica de guías PDF

Produce guías por tandas, de punta a punta y sin trabajo manual, a partir de una lista de temas.
Por cada tema sale: contenido (60 páginas, 49 fichas) escrito por IA, ilustraciones, PDF + muestra + portada,
`info.json` con palabras clave, reel vertical y 1x1 con voz, la guía subida a Render y, si se pide, la campaña
de WhatsApp creada **EN PAUSA**.

Método (decisión del dueño, 15-dic): ~10 guías nuevas por día, agrupadas por nicho (guías hermanas), prueba por etapas
a $7.500/día (ver "Regla de prueba"),
revisión diaria para apagar y escalar. **Encender las campañas lo decide el dueño**: la fábrica nunca enciende nada.

## Uso

```bash
node scripts/guias/fabrica.js guias-privadas/fabrica/lotes/<lote>.json            # sin campañas
node scripts/guias/fabrica.js guias-privadas/fabrica/lotes/<lote>.json --campanas # + campaña EN PAUSA por guía
```

Opciones:

| Opción | Qué hace |
| :-- | :-- |
| `--campanas` | Crea la campaña de cada guía (también con `"campanas": true` en el lote). Siempre EN PAUSA. |
| `--solo slug1,slug2` | Solo esas guías del lote. |
| `--hasta <paso>` | Para después de ese paso (p. ej. `--hasta construir` para revisar los PDF antes de subir). |
| `--rehacer <paso>[,paso]` | Rehace esos pasos aunque estén hechos (con `--solo` para una guía). |
| `--sin-subir` | No sube a Render ni crea campañas. |
| `--hilos N` | Guías en paralelo (2 por defecto). |

**Reanudar:** si algo falla, se repite el mismo comando y sigue donde iba. El estado vive en
`guias-privadas/fabrica/<lote>/estado.json`; el contenido parcial (temario y unidades) en `guias-privadas/partes/<slug>/`;
las ilustraciones ya hechas no se repiten; la voz se reusa si las frases no cambiaron; la campaña guarda cada ID creado
en `salida/<slug>/campana.json` y no duplica nada.

**Informe:** `guias-privadas/fabrica/<lote>/informe.md` (qué salió, qué falló, tiempos, costo aproximado de IA y avisos
de calidad) y un log por guía en `guias-privadas/fabrica/<lote>/logs/<slug>.log`.

## Lote

Ejemplo en `scripts/guias/lote.ejemplo.json`. Los lotes reales van en `guias-privadas/fabrica/lotes/` (fuera de Git).

```json
{
  "lote": "t1-ene",            // nombre de la tanda (carpeta del informe)
  "pais": "Colombia", "precio": 31900, "precioDescuento": 24900,
  "presupuesto": 7500,          // $/día de cada conjunto (COP)
  "nicho": "comida",            // banco de imágenes: comida, agro, construccion, taller, oficina, salud (también por tema)
  "modelo": "gemini-3.8-flash", // modelo de texto (opcional; por defecto gemini-3.1-pro-preview)
  "voz": "local",               // opcional: voz del Mac (Paulina) en vez de Gemini TTS
  "texto": "claude",            // el contenido lo escriben agentes de Claude (ver abajo); sin esto, Gemini por API
  "paises": ["CO"],             // segmentación de la campaña
  "campanas": false, "hilos": 2,
  "temas": [
    { "titulo": "Presupuestos de obra y APU", "publico": "maestros de obra y contratistas",
      "slug": "presupuestos-obra", "precio": 31900, "pais": "Colombia", "usd": 7.99 }
  ]
}
```

En cada tema solo `titulo` es obligatorio; el resto toma el valor del lote. `slug` sale del título si no se da.
`usd` activa el cobro en dólares por Whop (guías para fuera de Colombia). `nicho` es obligatorio (lote o tema).

## Pasos

| Paso | Script | Resultado |
| :-- | :-- | :-- |
| contenido | `contenido.js` | `guias-privadas/<slug>.json`, `img/<slug>/escenas.json`, `salida/<slug>/anuncio.json` |
| ilustrar | `banco.js` | ~15 imágenes del banco del nicho; la portada se hace a mano en Gemini web (ver abajo) |
| construir | `construir.js` | PDF, muestra (3 fichas) y PNG de las páginas que usa el reel |
| reel | `reel_auto.js`, `voz.js`, `reel.js` | `salida/<slug>/reel/reel_<slug>.mp4` y `_1x1.mp4` |
| subir | `subir.js` | info.json, guia.pdf, muestra.pdf y portada.jpg en Render (verificado con `GET /api/guias`) |
| campana | `campana.js` | campaña + conjunto + 2 anuncios (9x16 y 1x1) EN PAUSA; IDs en `metaIds` de la guía |
| info | `subir.js --solo-info` | info.json en Render con los IDs de anuncio (el bot reconoce la guía por el anuncio) |

Cada script se puede correr suelto (ver la cabecera de cada archivo).

### Contenido escrito por Claude (`"texto": "claude"`, método del 15-dic)
- El dueño prefiere que el texto lo escriba Claude (mejor redacción, sin pagar API aparte: sale del plan de Claude).
- Por cada guía, la sesión de Claude Code lanza un agente con el encargo de `scripts/guias/claude_brief.js`:
  `claude_brief.js <slug> --tema "..." --publico "..."` imprime el encargo del temario (mismo prompt y formato que
  usaba Gemini); con `--unidad N`, el de cada unidad; con `--revisar --nicho x`, arma la guía y pasa `calidad.js`.
  El agente escribe `guias-privadas/partes/<slug>/temario.json` y `u1.json` … `u7.json` hasta que la revisión dé 0 errores.
- Con `"texto": "claude"` la fábrica no llama a ninguna API de texto: si falta una parte o no pasa el control, el paso
  `contenido` falla y dice cuál.
- Medido el 15-dic: ~8-10 min por guía con 5 agentes a la vez, todas con 0 errores al primer intento de revisión.

### Contenido por IA (Gemini) y control de calidad
- Modelo: `gemini-3.1-pro-preview` (cambiar con `GEMINI_GUIAS_MODEL`) contra la API de Google con `GEMINI_API_KEY`
  (el proxy de `GEMINI_BASE_URL` no sirve para esto).
- Primero el temario (7 unidades × 7 fichas, palabras clave, texto del anuncio, escenas de portada y unidades); después
  cada unidad (3 en paralelo), con la lista de fichas de las otras unidades para no repetir.
- `calidad.js` revisa: 7×7 fichas, ningún campo vacío, largos que caben en una página (calibrados con las guías que ya
  se venden), diagrama de 3-4 cajas, tablas bien formadas, texto de relleno, fichas repetidas (títulos o contenido
  parecidos, pasos copiados) y palabras clave que atrapen mensajes genéricos ("hola", "precio", "plan de saneamiento"…).
  Una unidad que falla se pide de nuevo con la lista de problemas (hasta 3 veces); si dos unidades se repiten, se rehace
  la segunda. Si al final quedan errores, el paso falla y no se sube nada.
- Revisar suelto: `node scripts/guias/calidad.js <slug>`.

### Imágenes: banco por nicho, sin API (regla del dueño, 14-15 dic)
- Nada de imágenes por la API de Gemini: costaron ~COP 243.000 del 1 al 14-dic y dejaron sin saldo la clave.
- Llevan imagen: portada, apertura de las 7 unidades y la primera ficha de cada unidad (las páginas del reel y del libro
  animado). Las demás fichas van con el diagrama hecho por código.
- `banco.js indexar` arma `guias-privadas/banco/indice.json` con las ilustraciones de las guías ya hechas (~1.100) y las
  que se agreguen, por nicho. `banco.js asignar <slug>` elige para cada escena la imagen del nicho que más se parece por
  texto, sin repetir en la guía y prefiriendo las menos usadas. Una imagen que muestra un animal, producto o máquina
  concreto (gallinas, peces, motos, arroz…) solo se usa en guías que hablan de eso; las genéricas (oficina, bodega,
  cuentas) sirven a todas. Lo que no encuentra queda sin imagen.
- **Portada:** siempre nueva, a mano en gemini.google.com (cuenta del dueño). El paso `ilustrar` se detiene en esa guía
  hasta que esté:
  `node scripts/guias/banco.js faltan <slug>` da el prompt; se genera, se descarga, se revisa que no tenga marca de agua
  (si la tiene, se recorta) y se pone con `node scripts/guias/banco.js poner <slug> portada <archivo>` (queda también en
  el banco del nicho). Después se repite el comando de la fábrica y sigue.
- Si se llega al límite diario de Gemini web, se para y se sigue al otro día. No volver a la API.
- **Revisar a ojo lo que asignó el banco** antes de construir (hoja de contacto): el nicho "taller" mezcla aires,
  motos, calderas y frenos, y "oficina" son casi todas escenas de conjuntos residenciales (de Propiedad Horizontal).
  Para temas sin imágenes parecidas en el banco (DJ, motores fuera de borda, informática) se quitan las del banco y
  se hacen en Gemini web la portada y las 7 aperturas (`u1`…`u7`) con el prompt de `escenas.json`.
- **Descargar de Gemini:** Chrome bloquea las descargas automáticas después de unas 8 seguidas. Entonces se usa
  "Copiar" en el menú de la imagen y se guarda el portapapeles con `osascript` (`the clipboard as «class PNGf»`).

### Reel
`reel_auto.js` arma el guion igual que los reels al aire: libro 3D con el gancho → "60 páginas ilustradas" →
5 unidades (de la 2 a la 6) → detalle de una ficha → precio y "Escríbenos por WhatsApp". Con imágenes del banco dice
"60 páginas a color" en vez de "ilustradas". Voz Gemini TTS (sin ElevenLabs; `"voz": "local"` para la del Mac), música de los reels anteriores (`FABRICA_MUSICA` para otra), subtítulos palabra a palabra.

### Campaña (siempre EN PAUSA)
- Token `META_ADS_TOKEN` del `.env` (app Bot Novika; vence el 8-feb-2027).
- Cuenta Emprende Dulce Ads, objetivo Interacción → WhatsApp (conversaciones), conjunto Advantage+ 22-65 en `paises`,
  página Novika + Instagram, presupuesto del lote ($7.500/día por defecto) en el conjunto.
- 2 anuncios: reel vertical y reel 1x1, miniatura = portada del PDF, texto armado con el gancho, el problema y las
  5 viñetas del temario, precio y "MUESTRA GRATIS".
- 3.er anuncio **estático** si existe `salida/<slug>/estatico_1x1.jpg` (y `estatico_9x16.jpg` para Stories/Reels,
  con personalización por ubicación). Para una campaña que ya existe: `node scripts/guias/campana.js <slug> --estatico`
  y luego `subir.js <slug> --solo-info` (antes comparar que el `metaIds` local tenga todos los de Render).
- El estático se hace en gemini.google.com (cuenta del dueño, nunca API): se adjuntan la portada y 2 fichas
  (`pagina_01/13/29.png`) y se pide una foto realista de la guía impresa sobre una mesa con el tema real, titular corto
  arriba, sello rojo "49 fichas a color" y "Novika" abajo a la derecha; luego "la misma escena en 9:16" con franjas
  libres arriba (13 %) y abajo (20 %). Revisar el texto de la imagen (Gemini a veces pone 50 en vez de 49).
- `campana.js` bloquea cualquier `status: ACTIVE` antes de llamar a Meta.
- Nombre: `[CO] Guía <corto> - WA`. Encender: Ads Manager (campaña, conjunto y anuncios están en pausa).

## Costo y tiempo (aprox.)
- IA por guía: texto ~US$1 (Gemini Pro, con "pensamiento"), 57 ilustraciones ~US$2,3 (US$0,04 c/u), voz centavos.
  Ajustar precios con `PRECIO_IA_ENTRADA`, `PRECIO_IA_SALIDA` (US$ por millón de tokens), `PRECIO_IA_IMAGEN`.
- Medido en la tanda de prueba del 14-dic (3 guías, 2 a la vez): contenido ~7,5 min, ilustraciones ~7 min (6 hilos),
  PDF 1,5-4 min, reels ~11-14 min (vertical + 1x1, lo más lento), subir ~10 s, campaña ~40 s. Unas 3 guías en ~40 min;
  una tanda de 15 guías, ~3-4 h. IA ~US$3,3 por guía (~US$1 texto, ~US$2,3 ilustraciones).

## Regla de prueba (plan cerrado por el dueño el 15-dic; reemplaza la de $10.000/día del 14-dic)
- Presupuesto: **$7.500/día por guía**. La fábrica hace ~10 guías nuevas por día; las campañas se crean EN PAUSA y se encienden con aprobación.
- **~$7.500 gastados:** si el costo por chat pasa de $1.200 → apagar.
- **~$15.000:** 0 ventas y nadie pidió datos de pago → apagar. Si alguien pidió datos de pago → seguir hasta ~$22.000.
  Con 1 venta → cosecha a $7.500/día. Con 2 o más → cosecha a $10.000/día y hacerle 2-3 reels nuevos.
- Cuando el cierre baja de ~3 % → mantenimiento a $5.000/día en vez de apagarla.
- No se escala una guía subiéndole plata (el grupo de compradores se agota en 2-4 días): se escala sumando guías
  hermanas del mismo nicho. Diagnóstico en `docs/DIAGNOSTICO_CAIDA_CAMPANAS.md`.

## Presupuesto progresivo con cupos de prueba fijos (19-dic, aprobado por el dueño)
- **Cupos de prueba fijos: 6 guías a $7.500/día ($45.000).** No se achican cuando aparecen ganadoras: entran ~3 guías nuevas por día, el ritmo de la fábrica (una tanda de 10 cada ~3 días).
- **Ganadora** (2+ ventas): pasa a $10.000/día y el presupuesto total sube lo que ella necesita, para que los cupos de prueba sigan siendo 6. Si en 3 días no recupera lo gastado, vuelve a $7.500 o se apaga y libera su presupuesto.
- **Frenos:** solo se sube si en los últimos 7 días las ventas fueron ≥ 1,5 veces la pauta (equivale a pauta ≤ ~65 % de las ventas diarias promedio). Si baja de 1,2, se regresa un escalón.
- Por qué (datos 14-19 dic, ~30 guías probadas): ~7 % estrellas (Wok, Arepas: ~$230.000 en 6 días cada una), ~20 % con 2 ventas, ~23 % con 1, ~50 % sin venta; una prueba cuesta ~$12.000 y una ganadora sale por ~$45.000 de pruebas. Las ganadoras se cansan en 1-2 semanas (Aire en 4 días), así que llenar el tope solo con ganadoras y relanzar después deja sin relevo. Revisar la regla hacia el 2-ene.

## Cálculo de cuántas guías probar (16-dic, modelo AprendIA)
Variables (con nuestros datos al 16-dic; se actualizan cada semana con el panel):
- `T` = guías nuevas que se prenden por día (AprendIA en Colombia: ~5/día).
- `c` = costo medio de una prueba hasta apagarla o declararla ganadora: **~$18.000**.
- `p` = fracción que queda ganadora (vende y aguanta 3+ semanas): **~14 %** (AprendIA ~1 de 7; nosotros 3 de 19).
- `g` = lo que deja una ganadora por día: a $8.500/día de pauta y CPA ~$12.000 vende ~0,7/día ($22.000) → **~$13.500/día**.
- `L` = días que dura una ganadora sin tocarla (desconocido para nosotros; las de AprendIA llevan 60+ días).

Fórmulas:
- Ganadoras vivas en régimen: `W = T × p × L`.
- Ganancia diaria: `T × (p × L × g − c)`.
- **Punto de equilibrio:** `L > c / (p × g)` = 18.000 / (0,14 × 13.500) ≈ **10 días**. Si una ganadora típica dura más de 10 días sin tocarla, probar siempre deja plata; el número de pruebas `T` no cambia el equilibrio, solo la velocidad y el tamaño (y la plata que hay que poner al comienzo).
- Plata que hay que poner al arrancar: el saldo baja los primeros ~10 días y vuelve a cero hacia el día ~19. Con `T = 5`, el punto más bajo es ~**$430.000**.
- Pauta diaria: pruebas ≈ `T × $7.500 × ~2,5 días` (con T = 5, ~$94.000) + ganadoras `W × $8.500`.

Reglas para seguir en positivo:
1. **`T` fijo** (5/día) mientras el tope lo permita; se sube cuando las ganadoras pagan las pruebas (ganancia de 7 días > gasto de pruebas de 7 días).
2. Medir cada semana `p` y `L`. Si `p × L` baja de ~1,4 (p. ej. 14 % y 10 días), **bajar `T`**, no subirlo: el problema está en el tema, el anuncio o el cierre.
3. **Ganadora = quieta:** se deja a $7.500-8.500/día sin tocar anuncios ni presupuesto (así duran las de AprendIA). Para crecer se agregan guías, no plata a una guía.
4. Cada guía sale con 3 piezas: reel 9x16, reel 1x1 y **un estático** estilo "guía impresa sobre la mesa" (hecho en Gemini web).

## Reglas
- El contenido de las guías, los lotes, informes y logs viven en `guias-privadas/` (fuera de Git: el repo es público).
- Al subir, la guía queda activa en el bot (`activa: true`) y se vende por sus palabras clave aunque la campaña esté en pausa.
- Revisar en el informe los avisos de calidad. El contenido lo escribe la IA: normas y cifras pueden tener errores;
  cada guía lleva el aviso de "material educativo independiente".
- Para retirar una guía: subir a mano su `info.json` con `"activa": false` (`POST /api/guias/<slug>/info.json`).

## Ilustrar una guía completa en Gemini web (19-dic)
- Pedir **4 escenas por imagen**: "una sola imagen vertical 4:5 dividida en cuadrícula 2×2, separadas por franjas blancas anchas, sin texto". Todo en el mismo chat para que el estilo salga parejo. Cada una queda de ~800×1.030 px, suficiente para el PDF. 14 pedidos cubren 49 fichas y 7 aperturas.
- Las escenas ya están en `guias-privadas/img/<slug>/escenas.json`.
- Descargar con clic normal, una por una: varias descargas seguidas por script las bloquea Chrome (se arregla recargando la página).
- **Varias guías de una vez (20-dic, 5 guías en una noche):** los pedidos de cada guía se arman juntos desde `escenas.json` (solo lo que falta) y un script en la página los manda uno tras otro, un chat por guía, esperando a que Gemini termine. La pestaña debe quedar al frente: en segundo plano se frena. Copia de los scripts (armar, recortar, poner, construir, subir) en `guias-privadas/herramientas/ilustrar-web/` (fuera de Git; las rutas apuntan a la carpeta temporal, ajustarlas antes de usarlos).
- **Límites de Gemini web (plan Pro, visto el 20-dic):** hay un límite por franja de unas horas y otro semanal (⚙ → Límites de uso). Esa noche la franja se llenó con ~103 imágenes en esta ronda (antes, la misma noche, iban otras ~68) y el semanal iba en 9 %. El aviso dice "en cuanto se restablezca tu límite": ahí se para.
- **No saturar el Mac (8 GB):** una sola guía armándose a la vez, una pestaña generando y otra descargando; al terminar de bajar, dejar la pestaña en blanco. Las descargas van con clics normales: si se lanzan por script, Chrome las bloquea en esa pestaña hasta recargarla.
- Contar las descargas antes de recortar: a veces una falla sin avisar. Quitar también el borde claro que Gemini deja alrededor de algunas escenas.
- Mirar las 60 páginas antes de subir: las imágenes que venían del banco a veces no corresponden al tema (en Apicultura había una finca con obra y una bodega de cajas) y se cambian.
- Recortar por las franjas blancas, `banco.js poner <slug> <clave> <archivo>`, `construir.js <slug>` y `subir.js <slug> --meta <ids que ya tiene en Render>`.
