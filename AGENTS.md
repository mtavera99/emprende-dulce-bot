# Agentes Operativos — Producto Digital (`lowticket-bot`, repo `emprende-dulce-bot`)

> [!IMPORTANT]
> Nunca subas a Git datos de compradores (nombres, teléfonos, comprobantes), el contenido de `data/` ni secretos (`.env`). Todo archivo versionado debe estar anonimizado.

## Qué es
Bot de WhatsApp (Meta Cloud API) que vende y entrega **productos digitales**: arrancó con packs low ticket (helados/postres, moldes, muebles) y hoy su foco son **kits normativos B2C/B2B en Colombia**, cada uno con su carpeta en `src/<producto>/`, precio y descuento propios (`PRECIO_<X>`, `PRECIO_DESCUENTO_<X>`) e IDs de anuncios Meta registrados:
`sanidad` (Plan de Saneamiento Básico restaurantes), `bioseguridad` (peluquerías, barberías, spa), `odontologia` (Res. 3100 / PGIRASA), `drogueria` (Res. 1403), `turismo` (RNT y sostenibilidad), `fotomultas` (Ley 769), `arriendos` (Ley 820), además de `helados`, `moldes`, `muebles`. Desplegado en **Render** como servicio `emprende-dulce-bot` (`render.yaml`, disco persistente en `/var/data`). Es independiente de BikerPro (`impermeables`).

Flujo: lead de pauta → pitch y datos de pago → el comprador envía comprobante (Nequi/Daviplata/Llave) → validación OCR con IA (`ocrValidator.js`, `paymentVerifier.js`) → acceso personal `/acceso/<token>` → seguimiento automático de quien no paga (`seguimiento.js`).

## Arquitectura (`src/`)
| Archivo | Rol |
| :--- | :--- |
| `server.js` | Express: webhook Meta, panel, APIs, descargas protegidas |
| `conversationFlow.js` | Lógica conversacional / embudo |
| `whatsappService.js`, `audioService.js` | Envío por Meta Cloud API, audios |
| `ocrValidator.js`, `paymentVerifier.js`, `ventas.js` | Validación de comprobantes y ledger de pagos |
| `accesos.js`, `paginaAcceso.js`, `zipLector.js` | Enlaces personales de descarga y páginas del comprador |
| `productCatalog.js`, `planes.js`, `src/<producto>/` | Catálogo multi-producto, planes y contenido/prompt de cada kit |
| `metaCapi.js` | Eventos a Meta Conversions API (InitiateCheckout, Purchase) |
| `panel.js`, `panel-chat.js`, `exportarChats.js` | Panel admin (`/panel?token=...`) y chats |
| `seguimiento.js` | Seguimientos escalonados (prueba gratis → descuento → cierre) y plantillas HSM por producto |
| `store.js` | Persistencia JSON en `DATA_DIR`. Chats y leads se guardan con diario (`disco.js`): `*.json` + `*.json.diario` |
| `panel-estilo.js`, `panel-ui/`, `paises.js`, `avisos.js`, `notaVoz.js` | Estilos y guion del panel, país por prefijo, avisos al celular (Web Push), notas de voz grabadas en el panel |
| `saldo-ia.js` | Control de saldo/consumo de IA |
| `vigilante.js`, `claudeApoyo.js` | Revisa chats cada 20 min con Claude y deja avisos en `/api/vigilante` (no le escribe a clientes) |

Otros: `products/` (contenidos fuente), `public/descargas` y `public/portal` (portal/catálogo), `libros-pdf/`, `build_pdfs.py` / `generate_all_pdfs.py` (generación de PDFs), `scripts/` (utilidades sueltas, muchas de inspección de Kiro/WhatsApp Web: no son parte del bot en producción).

## Rutas principales
- `GET/POST /webhook` — Meta WhatsApp.
- `GET /panel`, `/panel/chat` — panel (requiere `PANEL_TOKEN`).
- `POST /api/pedidos/:id/{aprobar,rechazar,descartar,producto}` — gestión de pedidos.
- `POST /api/chats/:id/{responder,dar-acceso,pausar,extender-prueba}`.
- `GET /api/payment-ledger`, `GET /api/pedidos/csv`, `GET /api/chats/exportar`.
- `GET /acceso/:token`, `/d/:token/:id` — descargas personales; `/portal` — catálogo.

## Comandos
```bash
npm install
npm run dev     # node --watch src/server.js (local, datos en ./data)
npm start       # producción
node test_bot.js
```
Despliegue: push a `main` en GitHub → Render redeploya.

## Variables de entorno (solo `.env` local o Render, nunca en Git)
- Núcleo: `PORT`, `DATA_DIR`, `RENDER_EXTERNAL_URL`, `PANEL_TOKEN`, `PAYMENT_WEBHOOK_KEY`.
- WhatsApp/Meta: `BOT_WHATSAPP`, `META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, `META_VERIFY_TOKEN`, `META_TEMPLATE_LANG`, `META_TEMPLATE_REMARKETING`, `META_CAPI_TOKEN`, `META_PIXEL_ID`, `META_TEST_EVENT_CODE`.
- IA: `GEMINI_API_KEY`, `GEMINI_AUDIO_API_KEY`, `GEMINI_MODEL`, `GEMINI_AUDIO_MODEL`, `GEMINI_BASE_URL`, `AI_API_KEY`/`IA_API_KEY`, `OPENAI_API_KEY` (opcional).
- Cobro: `NEQUI_NUMERO`, `NEQUI_TITULAR`, `DAVIPLATA_NUMERO`, `LLAVE_NUMERO`.
- Producto: `PRODUCTO_POR_DEFECTO`, `PRECIO_<PRODUCTO>`, `PRECIO_DESCUENTO_<PRODUCTO>`, `GOOGLE_DRIVE_LINK*`, `MOLDES_*`, `PRUEBA_MINUTOS`, `UPSELL_MINUTOS`, `SEGUIMIENTO_ACTIVO`, `SILENCIO_DESDE`/`SILENCIO_HASTA`.
- `.env.example` está desactualizado frente a esta lista.

## Reglas
- No mezclar con BikerPro ni con la línea de WhatsApp de BikerPro.
- Antes de relevar trabajo a otra cuenta/agente, actualizar `ESTADO_OPERATIVO.md` (sin PII ni secretos) y hacer `git push`.
