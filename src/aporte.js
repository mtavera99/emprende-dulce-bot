// Prueba "aporte voluntario" de Moldes (16-dic, aprobada por el dueño).
// Solo aplica a quien llega por un anuncio de la campaña [CO] Moldes APORTE: se le entrega el pack
// completo por Google Drive (nada sale del disco de Render) y luego se le pide un aporte del valor que quiera.
// 17-dic (aprobado por el dueño): también guías relanzadas con aporte (Gallinas, Piscicultura, Docente): se entrega
// la guía completa (enlace + PDF) y se pide el aporte igual. Solo los anuncios de GUIAS activan el modo en guías.

// IDs de anuncio (los que Meta manda en referral.source_id). También se pueden sumar sin redeploy con
// la variable APORTE_MOLDES_IDS="id1,id2".
const IDS = [
  '120250937166110743', // Reel Pack
  '120250937168120743', // Reel Taller
  '120250937169160743', // Estático
]; // campaña 120250937161560743, conjunto 120250937161950743

// Guías con aporte: ID de anuncio → slug. Extra sin redeploy: APORTE_GUIAS="id:slug,id2:slug2"
const GUIAS = {
  '120250949546560743': 'gallinas-ponedoras',   // campaña 120250778253880743
  '120250949546680743': 'piscicultura',         // campaña 120250836239080743
  '120250949547660743': 'metodologia-docente',  // campaña 120250779104610743
};

function guiaDeAnuncio(id) {
  if (!id) return null;
  const extra = Object.fromEntries(String(process.env.APORTE_GUIAS || '').split(/[\s,]+/).filter((x) => x.includes(':')).map((x) => x.split(':')));
  return extra[String(id)] || GUIAS[String(id)] || null;
}

function ids() {
  const extra = String(process.env.APORTE_MOLDES_IDS || '').split(/[\s,]+/).filter(Boolean);
  return new Set([...IDS, ...extra].map(String));
}

function esAnuncio(id) {
  return !!id && ids().has(String(id));
}

// Lead en modo aporte: marcado al llegar por el anuncio, en Moldes y en Colombia
function esAporte(lead, phone = '') {
  if (!lead || !lead.aporte || lead.intl) return false;
  const ok = lead.producto === 'moldes' || (lead.producto === 'guias' && lead.aporteGuia && lead.guia === lead.aporteGuia);
  if (!ok) return false;
  return String(phone || '').replace(/\D/g, '').startsWith('57') || !phone;
}

const SUGERIDOS = [10000, 20000, 30000];
// El Plan Taller Master (colecciones premium) se ofrece a quien ya aportó, por otro aporte libre
const MIN_APORTE = 1000;
const cop = (v) => `$${Number(v).toLocaleString('es-CO').replace(/,/g, '.')}`;

function textoBienvenida() {
  return '¡Hola! 🙌 Te comparto el *Mega Pack +2.000 Moldes y Patrones de Costura en PDF*.\n\n' +
    'Funciona con *aporte voluntario*: primero lo recibes y lo revisas, y si te gusta aportas lo que quieras. Así de simple 💛\n\n' +
    '👇 Aquí lo tienes:';
}

function textoEntrega(link) {
  return `🧵 *Tu Mega Pack de Moldes*\n${link}\n\n` +
    '✓ Más de 2.000 moldes por tallas, listos para imprimir en hoja Carta o A4\n' +
    '✓ Se imprimen y se unen por las marcas (te dejo la imagen de cómo se arma)\n\n' +
    'Si algo no te abre, me escribes y te ayudo 🙌';
}

const esGuia = (lead) => !!(lead && lead.producto === 'guias');

function tituloGuia(lead) {
  try { const g = require('./guias/catalogo').get(lead.guia); return g ? g.titulo : 'la guía'; } catch (e) { return 'la guía'; }
}

function textoBienvenidaGuia(g) {
  return `¡Hola! 🙌 Te comparto la guía *${g.titulo}*${require('./guias/catalogo').tamano(g) ? ` (${require('./guias/catalogo').tamano(g)})` : ''}.\n\n` +
    'Funciona con *aporte voluntario*: primero la recibes y la revisas, y si te gusta aportas lo que quieras. Así de simple 💛';
}

function textoEntregaGuia(g, enlace) {
  return `${g.icono || '📘'} *Tu guía completa*\n${enlace}\n\nTe la mando también en PDF aquí abajo 👇 Se lee en el celular o la puedes imprimir. Si algo no te abre, me escribes y te ayudo 🙌`;
}

function textoPedido(cuentas, lead = null) {
  return '💛 *Aporte voluntario*\n\n' +
    `Si ${esGuia(lead) ? 'la guía' : 'el pack'} te sirve, puedes apoyar el proyecto con el valor que quieras. ` +
    `La mayoría aporta entre *${cop(SUGERIDOS[0])}* y *${cop(SUGERIDOS[2])}*; cualquier valor se agradece.\n\n` +
    `${cuentas}\n\n_Toca el número para copiarlo. También recibimos tarjeta o PSE: escríbeme "tarjeta"._\n\n` +
    'Cuando aportes, mándame la captura y te confirmo 🙏';
}

function textoRecordatorio(paso, cuentas, lead = null) {
  if (esGuia(lead)) {
    if (paso === 2) return `¿Pudiste abrir la guía *${tituloGuia(lead)}*? 📘 Si no te descarga o tienes alguna duda del contenido, me cuentas y te ayudo.\n\nY si te gustó, tu aporte voluntario (el valor que quieras) nos ayuda a seguir haciendo guías nuevas 💛\n\n${cuentas}`;
    return `Último mensajito para no molestarte 🙏 Espero que la guía te esté sirviendo.\n\nSi quieres apoyar con un aporte voluntario, cualquier valor se agradece de corazón 💛\n\n${cuentas}\n\nMe mandas la captura y te confirmo.`;
  }
  if (paso === 2) {
    return '¿Pudiste abrir los moldes? 🧵 Si alguno no te descarga o no sabes cómo imprimirlo, me cuentas y te ayudo.\n\n' +
      `Y si el pack te gustó, tu aporte voluntario (el valor que quieras) nos ayuda a seguir subiendo moldes nuevos 💛\n\n${cuentas}`;
  }
  return 'Último mensajito para no molestarte 🙏 Espero que los moldes te estén sirviendo.\n\n' +
    `Si quieres apoyar con un aporte voluntario, cualquier valor se agradece de corazón 💛\n\n${cuentas}\n\nMe mandas la captura y te confirmo.`;
}

// Lo que trae el Master además del pack (texto corto armado con planes.js)
function resumenMaster() {
  try {
    const planes = require('./planes');
    if (!planes.activo('master')) return '';
    const info = planes.info('master'), base = planes.info('basico');
    const extra = info.moldes - base.moldes;
    const que = planes.lista(planes.incluye('master', true));
    return `+${extra.toLocaleString('es-CO').replace(/,/g, '.')} moldes premium${que ? ` (${que})` : ''}`;
  } catch (e) { return ''; }
}

function textoOfertaMaster() {
  return `🎁 *Solo para quienes aportan*\n\n¿Quieres más moldes? Tengo el *Plan Taller Master*: ${resumenMaster()}.\n\nTambién va por *aporte voluntario*: el valor que quieras. ¿Te lo paso?`;
}

function textoCuentasMaster(cuentas) {
  return `¡De una! 👑 El *Plan Taller Master* va con otro *aporte voluntario*, del valor que quieras.\n\n${cuentas}\n\n_Toca el número para copiarlo._\n\nEnvíame la captura y te llega tu enlace con todo el Master 🧵`;
}

function textoEntregaMaster(link, monto) {
  return `¡Gracias de nuevo${monto ? ` por tu aporte de *${cop(monto)}*` : ''}! 💛\n\n👑 *Tu Plan Taller Master*\n${link}\n\n${resumenMaster()}.\n\nSe imprimen igual que los otros, en Carta o A4. Cualquier duda me escribes 🧵`;
}

function textoGracias(monto, lead = null) {
  if (esGuia(lead)) return `¡Muchas gracias por tu aporte${monto ? ` de *${cop(monto)}*` : ''}! 💛 Nos ayuda muchísimo.\n\nTu guía es tuya para siempre. Si tienes dudas del contenido, escríbeme cuando quieras 📘`;
  return `¡Muchas gracias por tu aporte${monto ? ` de *${cop(monto)}*` : ''}! 💛 Nos ayuda muchísimo.\n\n` +
    'Tu pack de moldes es tuyo para siempre. Si necesitas ayuda para imprimir o buscar un modelo, escríbeme cuando quieras 🧵';
}

// Reglas para la IA cuando el lead está en modo aporte
function reglasIA(cuentasDadas, lead = null) {
  if (esGuia(lead)) {
    return `- ESTE CLIENTE YA RECIBIÓ LA GUÍA COMPLETA GRATIS (${tituloGuia(lead)}), con enlace y PDF en este chat (modo aporte voluntario). No tiene precio: no menciones $31.900 ni ningún precio fijo, ni descuentos.
- Si pregunta cuánto cuesta o cuánto debe pagar: es aporte voluntario, el valor que quiera; la mayoría aporta entre $10.000 y $30.000 y cualquier valor se agradece.
- Si quiere aportar o pide las cuentas, responde SOLO con la palabra [ENVIAR_CUENTAS].${cuentasDadas ? ' (Ya se le enviaron las cuentas arriba; igual puedes usar [ENVIAR_CUENTAS] si las vuelve a pedir.)' : ''}
- Si no puede abrir el enlace o el PDF, dile que escriba «enlace» y se lo reenvío. Responde con gusto las dudas del contenido de la guía.
- Nunca presiones ni hagas sentir culpa por no aportar.`;
  }
  return `- ESTE CLIENTE YA RECIBIÓ EL PACK COMPLETO GRATIS por Google Drive (modo aporte voluntario). No tiene precio: no menciones $10.000 ni ningún precio fijo, ni planes, ni descuentos.
- Si pregunta cuánto cuesta o cuánto debe pagar: es aporte voluntario, el valor que quiera; la mayoría aporta entre $10.000 y $30.000 y cualquier valor se agradece.
- Si quiere aportar o pide las cuentas, responde SOLO con la palabra [ENVIAR_CUENTAS].${cuentasDadas ? ' (Ya se le enviaron las cuentas arriba; igual puedes usar [ENVIAR_CUENTAS] si las vuelve a pedir.)' : ''}
- Si no puede abrir el enlace o no sabe imprimir, ayúdalo (se imprime en Carta o A4 y se une por las marcas).
- Nunca presiones ni hagas sentir culpa por no aportar.
- Si pregunta por más moldes, tallas grandes, licra o corsetería: existe el Plan Taller Master (${resumenMaster() || 'colecciones premium'}). Se ofrece a quien ya hizo su aporte, por otro aporte voluntario del valor que quiera. Si lo quiere, que escriba «master».`;
}

module.exports = { guiaDeAnuncio, textoBienvenidaGuia, textoEntregaGuia, textoEntregaMaster, MIN_APORTE, resumenMaster, textoOfertaMaster, textoCuentasMaster, ids, esAnuncio, esAporte, textoBienvenida, textoEntrega, textoPedido, textoRecordatorio, textoGracias, reglasIA, SUGERIDOS };
