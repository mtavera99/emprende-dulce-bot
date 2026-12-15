# Fábrica de guías PDF

Produce guías por tandas, de punta a punta y sin trabajo manual, a partir de una lista de temas.
Por cada tema sale: contenido (60 páginas, 49 fichas) escrito por IA, ilustraciones, PDF + muestra + portada,
`info.json` con palabras clave, reel vertical y 1x1 con voz, la guía subida a Render y, si se pide, la campaña
de WhatsApp creada **EN PAUSA**.

Método (decisión del dueño, 14-dic): tandas de 10-20 guías, prueba por etapas a $10.000/día (ver "Regla de prueba"),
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
| `--hilos-img N` | Ilustraciones en paralelo por guía (4). |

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
  "presupuesto": 5000,          // $/día de cada conjunto (COP)
  "paises": ["CO"],             // segmentación de la campaña
  "campanas": false, "hilos": 2,
  "temas": [
    { "titulo": "Presupuestos de obra y APU", "publico": "maestros de obra y contratistas",
      "slug": "presupuestos-obra", "precio": 31900, "pais": "Colombia", "usd": 7.99 }
  ]
}
```

En cada tema solo `titulo` es obligatorio; el resto toma el valor del lote. `slug` sale del título si no se da.
`usd` activa el cobro en dólares por Whop (guías para fuera de Colombia).

## Pasos

| Paso | Script | Resultado |
| :-- | :-- | :-- |
| contenido | `contenido.js` | `guias-privadas/<slug>.json`, `img/<slug>/escenas.json`, `salida/<slug>/anuncio.json` |
| ilustrar | `ilustrar.js` | `img/<slug>/ficha_{portada,u1..u7,1..49}.png` (Gemini imagen) |
| construir | `construir.js` | PDF, muestra (3 fichas) y PNG de las páginas que usa el reel |
| reel | `reel_auto.js`, `voz.js`, `reel.js` | `salida/<slug>/reel/reel_<slug>.mp4` y `_1x1.mp4` |
| subir | `subir.js` | info.json, guia.pdf, muestra.pdf y portada.jpg en Render (verificado con `GET /api/guias`) |
| campana | `campana.js` | campaña + conjunto + 2 anuncios (9x16 y 1x1) EN PAUSA; IDs en `metaIds` de la guía |
| info | `subir.js --solo-info` | info.json en Render con los IDs de anuncio (el bot reconoce la guía por el anuncio) |

Cada script se puede correr suelto (ver la cabecera de cada archivo).

### Contenido por IA y control de calidad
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

### Reel
`reel_auto.js` arma el guion igual que los reels al aire: libro 3D con el gancho → "60 páginas ilustradas" →
5 unidades (de la 2 a la 6) → detalle de una ficha → precio y "Escríbenos por WhatsApp". Voz Gemini TTS (sin
ElevenLabs), música de los reels anteriores (`FABRICA_MUSICA` para otra), subtítulos palabra a palabra.

### Campaña (siempre EN PAUSA)
- Token `META_ADS_TOKEN` del `.env` (app Bot Novika; vence el 8-feb-2027).
- Cuenta Emprende Dulce Ads, objetivo Interacción → WhatsApp (conversaciones), conjunto Advantage+ 22-65 en `paises`,
  página Novika + Instagram, presupuesto del lote ($10.000/día por defecto) en el conjunto.
- 2 anuncios: reel vertical y reel 1x1, miniatura = portada del PDF, texto armado con el gancho, el problema y las
  5 viñetas del temario, precio y "MUESTRA GRATIS".
- `campana.js` bloquea cualquier `status: ACTIVE` antes de llamar a Meta.
- Nombre: `[CO] Guía <corto> - WA`. Encender: Ads Manager (campaña, conjunto y anuncios están en pausa).

## Costo y tiempo (aprox.)
- IA por guía: texto ~US$1 (Gemini Pro, con "pensamiento"), 57 ilustraciones ~US$2,3 (US$0,04 c/u), voz centavos.
  Ajustar precios con `PRECIO_IA_ENTRADA`, `PRECIO_IA_SALIDA` (US$ por millón de tokens), `PRECIO_IA_IMAGEN`.
- Medido en la tanda de prueba del 14-dic (3 guías, 2 a la vez): contenido ~7,5 min, ilustraciones ~7 min (6 hilos),
  PDF 1,5-4 min, reels ~11-14 min (vertical + 1x1, lo más lento), subir ~10 s, campaña ~40 s. Unas 3 guías en ~40 min;
  una tanda de 15 guías, ~3-4 h. IA ~US$3,3 por guía (~US$1 texto, ~US$2,3 ilustraciones).

## Regla de prueba (aprobada por el dueño el 14-dic noche; reemplaza $5.000/día con corte en ~$15.000)
- Presupuesto: **$10.000/día por guía**, máximo **~5 guías en prueba a la vez** (~$50.000/día). Cuando una se apaga, entra la siguiente en espera.
- **Etapa 1 (~$8.000 gastados):** si el costo por conversación pasa de ~$1.200, el anuncio no engancha → apagar o cambiar el reel.
- **Etapa 2 (~$15.000):** si ningún chat pidió precio o datos de pago (InitiateCheckout = 0) → apagar.
- **Etapa 3 (~$30.000):** 0 ventas → apagar; 1 venta → seguir hasta ~$45.000; 2 o más → escalar a $15.000–20.000/día y hacerle 2–3 reels más.
- Por qué: las guías cierran ~2,4 % de los chats (las buenas ~4 %, Piscicultura 4/97). A ~$650/conv, $15.000 son ~23 chats y una guía buena tiene ~40 % de probabilidad de no vender ninguna; con $30.000 baja a ~15 %. Cortar a 1,5–2x el costo por venta objetivo (~$20.000 para una guía de $31.900).

## Reglas
- El contenido de las guías, los lotes, informes y logs viven en `guias-privadas/` (fuera de Git: el repo es público).
- Al subir, la guía queda activa en el bot (`activa: true`) y se vende por sus palabras clave aunque la campaña esté en pausa.
- Revisar en el informe los avisos de calidad. El contenido lo escribe la IA: normas y cifras pueden tener errores;
  cada guía lleva el aviso de "material educativo independiente".
- Para retirar una guía: subir a mano su `info.json` con `"activa": false` (`POST /api/guias/<slug>/info.json`).
