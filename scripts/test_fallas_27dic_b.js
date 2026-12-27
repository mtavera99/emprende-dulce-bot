// 27-dic (tarde): mensajes reales que recibían las cuentas o la muestra sin pedirlas. Uso: node scripts/test_fallas_27dic_b.js
const v = require('../src/ventas');
let mal = 0, n = 0;
const ok = (c, t) => { n++; if (!c) { mal++; console.log('FALLA:', t); } };
for (const t of ['Lo k pasa es k estoy donde no hay como enviar plata', 'Por aca no hay como transferir', 'estoy en una vereda y aqui no hay transferencia', 'no tengo como pagar ahorita']) {
  ok(v.esPagoPospuesto(t), `paga después: ${t}`); ok(!v.esPedidoPago(t), `no pide cuentas: ${t}`);
}
for (const t of ['Muchas gracias estaba esperando un dinero y no llegó', 'no me ha llegado el pago', 'la plata no me entró']) {
  ok(!v.esNoLlego(t), `no es la muestra: ${t}`); ok(v.esPagoPospuesto(t), `paga después: ${t}`);
}
for (const t of ['no me llegó', 'no me ha llegado nada', 'No llego la muestra', 'pagué y no me ha llegado']) ok(v.esNoLlego(t), `sí es la muestra: ${t}`);
for (const t of ['Vale voy a mirar si descarga', 'ok déjame ver', 'listo ya la reviso', 'Bueno voy a revisarla']) ok(!v.aceptaDatosPago(t), `no acepta datos: ${t}`);
for (const t of ['Si', 'Dale', 'ok', 'listo pásame los datos', 'vale', 'por favor', 'o cómo', 'ya voy a pagar']) ok(v.aceptaDatosPago(t), `sí acepta datos: ${t}`);
for (const t of ['dónde consigno', 'cómo hago para pagar', 'a qué número envío la plata', 'quiero comprar', 'pásame el nequi']) ok(v.esPedidoPago(t), `sí pide cuentas: ${t}`);
ok(v.noEsMomentoDeCuentas('En las diez planillas me dan los datos que debo llenar en el plan personalizado.'), 'pregunta por el contenido de las planillas');
ok(!v.noEsMomentoDeCuentas('dame los datos para pagar el plan personalizado'), 'sí pide los datos de pago');
console.log(mal ? `${mal} de ${n} fallaron` : `${n} comprobaciones bien`); process.exit(mal ? 1 : 0);
