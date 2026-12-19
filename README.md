# Reels orgánicos de Novika (rama aparte, no toca `main`)
`.github/workflows/publicar-reels-novika.yml` (en `main`) corre `cola.js` de esta rama todos los días y publica a las 6:00 p. m. (Colombia) el reel de `cola.json` en IG y FB. 1 por día; si falla reintenta y, si un día no sale, la lista se corre.
- `cola.json`: fecha, video y texto. Solo van videos aprobados por el dueño. `estado_cola.json`: lo publicado.
- `media/`: videos, portadas (`_cover.jpg`) y textos. Secreto del repositorio: `META_NOVIKA_PAGE_TOKEN`.
