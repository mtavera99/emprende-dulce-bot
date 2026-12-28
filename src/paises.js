// 27-dic: país de cada chat, venta y anuncio, para el panel.
// Chats y ventas: por el prefijo del número. Pauta: por la edición de la guía o la marca de la campaña ([MX], [CO], [LATAM]…).
const { PAISES } = require('./internacional');

const CO = { codigo: 'CO', nombre: 'Colombia', bandera: '🇨🇴' };
const OTRO = { codigo: 'XX', nombre: 'Otros países', bandera: '🌎' };
const POR_CODIGO = { CO, XX: OTRO };
for (const p of Object.values(PAISES)) POR_CODIGO[p.codigo] = { codigo: p.codigo, nombre: p.nombre, bandera: p.bandera };
const PREFIJOS = Object.keys(PAISES).sort((a, b) => b.length - a.length);

function porCodigo(c) { return POR_CODIGO[c] || OTRO; }

function deTelefono(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('57') || d.length <= 10) return CO;
  const pre = PREFIJOS.find((p) => d.startsWith(p));
  return pre ? POR_CODIGO[PAISES[pre].codigo] : OTRO;
}

// f: fila de gasto de Meta; guia: ficha de la guía del anuncio (o null)
function dePauta(f, guia) {
  const m = /\[([A-Z]{2,5})\]/.exec(String((f && f.campaign_name) || '').toUpperCase());
  const marca = m && ({ COL: 'CO', EEUU: 'US', USA: 'US', LATAM: 'XX' }[m[1]] || m[1]);
  if (marca && POR_CODIGO[marca]) return POR_CODIGO[marca];
  if (guia && guia.pais && POR_CODIGO[guia.pais]) return POR_CODIGO[guia.pais];
  if (guia && /-mx$/.test(guia.slug || '')) return POR_CODIGO.MX;
  return CO;
}

module.exports = { deTelefono, dePauta, porCodigo, CO, OTRO };
