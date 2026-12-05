# Estado Operativo — Producto Digital (`lowticket-bot`)

**Última actualización:** 2026-12-04 (noche, COT) — Claude Code
**Último commit de código en `main`:** `5dfebf6` (embudo nuevo de kits: muestra en el chat, sin descuento temprano, CAPI con más datos).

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

## Pendientes
1. **Render:** definir `META_WABA_ID` (WABA del número del bot; la WABA "NOVIKA | Tienda Online" del portfolio está inhabilitada y no es la del bot).
2. **Link de pago:** crear link en Wompi/Bold/Mercado Pago y ponerlo en `LINK_PAGO_SANIDAD` (y demás). El OCR está hecho para Nequi/Daviplata: un comprobante de pasarela puede quedar en revisión manual.
3. Revisar en 48-72 h: conversaciones → muestra en chat → pago por kit (export `/api/chats/exportar`).
4. Turismo: relanzar fuerte del 26-dic al 31-mar (renovación RNT) con creativos "Renueva tu RNT 2027".
5. `scripts/test_sanidad.js` y `test_embudo.js`/`test_planes.js` tienen pruebas desactualizadas (flujo viejo de sanidad y seguimientos del 2-dic).
6. **Seguridad:** revocar en GitHub el token que estaba incrustado en el remoto de la copia vieja (`Desktop/Trabajos/lowticket-bot`).
7. `PAYMENT_WEBHOOK_KEY` y `WHATSAPP_VERIFY_TOKEN` tienen valor por defecto en el código: confirmar valores propios en Render.
8. `render.yaml` no lista las variables nuevas (CAPI, Gemini audio, precios, LINK_PAGO, META_WABA_ID).
9. Audio: hubo un "Error al descargar/procesar audio" en arriendos (revisar `audioService.js`).
10. Limpiar `scripts/` de utilidades de inspección que no son parte del bot.
