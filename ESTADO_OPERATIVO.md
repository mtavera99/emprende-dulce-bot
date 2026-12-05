# Estado Operativo — Producto Digital (`lowticket-bot`)

**Última actualización:** 2026-12-04 (noche, COT)
**Último commit de código en `main`:** `8c5c465` (lanza Kit Fotomultas y Kit Arrendadores + IDs de anuncios Meta).

## Estado
- Bot en producción en Render (`emprende-dulce-bot`), entrega por enlace personal `/acceso/<token>`.
- Foco actual: kits normativos (Sanidad, Bioseguridad, Odontología, Droguerías, Turismo RNT, Fotomultas, Arrendadores); siguen activos Helados/Moldes/Muebles.
- Seguimientos escalonados: prueba gratis a los 25 min → descuento a las 2–3 h → normativa a las 6 h → cierre a las 18 h.
- Meta CAPI enviando `InitiateCheckout` y `Purchase`.
- OCR y audio con Gemini, con respaldo automático si falla la clave principal.

## Pendientes
1. **Seguridad:** revocar en GitHub el token que estaba incrustado en el remoto de la copia vieja (`Desktop/Trabajos/lowticket-bot`). El clon nuevo en `~/Projects/lowticket-bot` ya usa URL limpia.
2. Actualizar `.env.example` con las variables nuevas (precios por producto, CAPI, Gemini audio).
3. Limpiar `scripts/` de utilidades de inspección que no son parte del bot.
