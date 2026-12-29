# Reels orgánicos de Novika (rama aparte, no toca `main`)
`.github/workflows/publicar-reels-novika.yml` (en `main`) corre `cola.js` de esta rama y publica 2 reels al día en IG y FB: 12:00 m. y 6:30 p. m. (Colombia). Si uno falla se reintenta y la lista se corre.
- `cola.json`: fecha, hora, video y texto. `relleno: true` = sale solo si falta un video nuevo. `estado_cola.json`: lo publicado, con su franja.
- Nunca salen dos con menos de 3 horas entre ellos ni uno repetido. Si GitHub se atrasa, el de las 12:00 puede salir hasta las 6:00 p. m. y el segundo sale 3 horas después.
- `media/`: videos, portadas (`_cover.jpg`) y textos (los primeros 60 caracteres de cada texto deben ser únicos). Secreto: `META_NOVIKA_PAGE_TOKEN`.
