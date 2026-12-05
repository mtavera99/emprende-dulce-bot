# Estado Operativo — Producto Digital (`lowticket-bot`)

**Última actualización:** 2026-12-04 (noche, COT)
**Último commit de código en `main`:** `8c5c465` (lanza Kit Fotomultas y Kit Arrendadores + IDs de anuncios Meta).

## Estado
- Bot en producción en Render (`emprende-dulce-bot`), entrega por enlace personal `/acceso/<token>`.
- Foco actual: kits normativos (Sanidad, Bioseguridad, Odontología, Droguerías, Turismo RNT, Fotomultas, Arrendadores); siguen activos Helados/Moldes/Muebles.
- Seguimientos escalonados: prueba gratis a los 25 min → descuento a las 2–3 h → normativa a las 6 h → cierre a las 18 h.
- Meta CAPI enviando `InitiateCheckout` y `Purchase`.
- OCR y audio con Gemini, con respaldo automático si falla la clave principal.

## Entorno local
- Repo de trabajo: `/Users/santiagotavera/Projects/lowticket-bot` (fuera de iCloud). La copia en `Desktop/Trabajos/` está obsoleta.
- `.env.example` actualizado (2026-12-04) con todas las variables que lee `src/` (solo nombres).

## Pendientes
1. **Seguridad:** revocar en GitHub el token que estaba incrustado en el remoto de la copia vieja (`Desktop/Trabajos/lowticket-bot`). El clon nuevo en `~/Projects/lowticket-bot` ya usa URL limpia.
2. `PAYMENT_WEBHOOK_KEY` y `WHATSAPP_VERIFY_TOKEN` tienen un valor por defecto escrito en el código: confirmar que en Render estén definidos con valores propios.
3. El `.env` local solo trae las variables base (sin `META_CAPI_TOKEN` ni `GEMINI_AUDIO_API_KEY`); los valores de producción viven en Render.
4. `render.yaml` no lista las variables nuevas (CAPI, Gemini audio, precios por producto); se gestionan desde el panel de Render.
5. Limpiar `scripts/` de utilidades de inspección que no son parte del bot.
