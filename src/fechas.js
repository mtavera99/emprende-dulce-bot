// 26-dic: crear el formato de fecha en cada mensaje (toLocaleString con zona horaria) dejaba el servidor congelado ~16 s al
// exportar los chats, y en ese rato fallaban los envíos a WhatsApp y la lectura de Meta. Aquí el formato se crea una sola vez.
const TZ = 'America/Bogota';
const memo = {};
const fmt = (loc, op) => { const k = loc + JSON.stringify(op); return memo[k] || (memo[k] = new Intl.DateTimeFormat(loc, { timeZone: TZ, ...op })); };
const valida = (ms) => !Number.isNaN(new Date(ms).getTime());
// "26/12, 7:20 p. m."
const corta = (ms) => (valida(ms) ? fmt('es-CO', { day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)) : 'Invalid Date');
// "26/12/2026" (solo para comparar días)
const dia = (ms) => (valida(ms) ? fmt('es-CO', { year: 'numeric', month: 'numeric', day: 'numeric' }).format(new Date(ms)) : 'Invalid Date');
module.exports = { corta, dia };
