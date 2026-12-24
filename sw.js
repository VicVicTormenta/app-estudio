// Sube VERSION en cada cambio para que los dispositivos descarguen la app nueva.
const VERSION = 'app-estudio-v1';
const FICHEROS = ['./', 'index.html', 'estilo.css', 'formula.js', 'envio.js', 'app.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];
importScripts('envio.js');

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(VERSION);
  await c.addAll(FICHEROS.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-estudio-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const r = await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    return r || fetch(e.request);
  })());
});

// Android lo dispara al volver la conexión, aunque la app esté cerrada.
self.addEventListener('sync', e => {
  if (e.tag !== 'enviar') return;
  e.waitUntil(Envio.enviar('segundo plano').then(async () => {
    for (const c of await self.clients.matchAll()) c.postMessage('enviado');
  }));
});
