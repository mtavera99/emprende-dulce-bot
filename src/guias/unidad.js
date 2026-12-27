// 27-dic (aprobado por el dueño): a quien no quiere pagar por adelantado se le manda gratis UNA unidad completa de la guía, una sola vez,
// y paga por el resto. En 30 días ~33 personas pusieron esa objeción y ninguna compró. El PDF es <guía>/unidad.pdf (scripts/guias/unidad.py).
// Medir: leads con unidadEnviada que después compraron (GET /api/diagnostico-unidad).
const cat = require('./catalogo');
const INDICE = 2; // unidad 3

function de(lead) {
  const g = lead && lead.guia && cat.get(lead.guia);
  // unidadN: otra unidad escogida a mano para ese cliente (p. ej. pidió ver "los cortes"); su PDF es unidad<N>.pdf
  const n = lead && Number(lead.unidadN), otra = n && g && lead.unidadGuia === g.slug && cat.existe(g.slug, `unidad${n}.pdf`);
  const archivo = otra ? `unidad${n}.pdf` : 'unidad.pdf';
  if (!g || !cat.existe(g.slug, archivo)) return null;
  const unidades = g.unidades || [];
  return { g, archivo, titulo: unidades[otra ? n - 1 : INDICE] || '', resto: Math.max(0, unidades.length - 1) };
}
const nombre = (u) => (u.titulo ? `*${u.titulo}*` : 'esa unidad');
const elResto = (u) => (u.resto ? `las otras ${u.resto} unidades` : 'el resto');

const textoIntro = () => `Tienes razón en cuidarte 🙏 No me pagues todavía: te mando gratis una *unidad completa* de la guía, no solo la muestra. Úsala, y si te sirve, pagas el resto.`;
const textoFinal = (u, monto) => `Ahí tienes la unidad ${nombre(u)} completa 👆 Es tuya, no me debes nada.\n\nLa guía completa trae además ${elResto(u)}, por ${monto}, pago único. Mírala con calma, y cuando quieras el resto me escribes *la quiero* ${u.g.icono || '📘'}`;
const textoYaEnviada = (u, monto, conTarjeta) => `Te entiendo 🙏 Por eso te dejé la unidad ${nombre(u)} completa aquí arriba 👆 Es tuya, no me debes nada.\n\n${elResto(u).replace(/^./, (c) => c.toUpperCase())} sí te ${u.resto ? 'llegan' : 'llega'} cuando pagues los ${monto}, al instante por este chat.${conTarjeta ? ' Si te da más confianza, también puedes pagar con tarjeta: escribe *tarjeta*.' : ''}`;
const textoPregunta = (u, medio) => `¿Pudiste mirar la unidad ${nombre(u)}? ${u.g.icono || '📘'} ¿Te sirvió?\n\nSi quieres ${elResto(u)}, responde *sí* y te paso ${medio}.`;

module.exports = { de, textoIntro, textoFinal, textoYaEnviada, textoPregunta };
