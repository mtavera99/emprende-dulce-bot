// Recibe los avisos del bot aunque el panel esté cerrado. No guarda páginas ni conoce el token.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const paginas = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { /* aviso sin datos */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.titulo || 'Novika', { body: d.texto || '', icon: '/panel-icono-192.png?v=2', badge: '/panel-icono-192.png?v=2', tag: d.etiqueta || undefined, renotify: !!d.etiqueta, data: { url: d.url || '/panel' }, lang: 'es' }),
    paginas().then((l) => l.forEach((c) => c.postMessage({ refrescar: true })))
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/panel';
  e.waitUntil(paginas().then((l) => {
    const c = l.find((x) => new URL(x.url).pathname === '/panel');
    if (!c) return self.clients.openWindow(url);
    c.postMessage({ ir: url });
    return c.focus();
  }));
});
