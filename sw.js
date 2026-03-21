// ═══════════════════════════════════════════════════════════
// MARINO — sw.js (Service Worker)
// Permite que la app funcione offline como PWA.
// Cachea los archivos principales al instalar y los sirve
// desde caché cuando no hay conexión a internet.
// Se registra automáticamente desde index.html.
// ═══════════════════════════════════════════════════════════

// Versión del caché — ACTUALIZAR este número al publicar
// cambios importantes para que los usuarios reciban la versión nueva
const CACHE_NAME = 'marino-v1';

// Archivos que se guardan en caché para uso offline
const ASSETS = [
  '/',
  '/index.html',
  '/restaurante.html',
  '/barber.html',
  '/styles.css',
  '/script-restaurante.js',
  '/script-barber.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// ── INSTALL: se ejecuta una sola vez al registrar el SW ────
// Abre el caché y guarda todos los archivos de ASSETS
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS).catch(() => {
        // Ignora errores de assets que aún no existen (ej: iconos pendientes)
      });
    })
  );
  self.skipWaiting(); // Activa el SW inmediatamente sin esperar
});

// ── ACTIVATE: limpia cachés de versiones anteriores ────────
// Elimina cachés viejos para liberar espacio del navegador
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim(); // Toma control de todas las pestañas abiertas
});

// ── FETCH: intercepta peticiones de red ────────────────────
// Estrategia: Network First → si falla, usa caché guardado
self.addEventListener('fetch', event => {
  // No interceptar peticiones a Firebase ni a APIs externas
  // (necesitan conexión real para funcionar correctamente)
  if (
    event.request.url.includes('firebase') ||
    event.request.url.includes('gstatic') ||
    event.request.url.includes('googleapis')
  ) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Guardar una copia fresca en caché para uso futuro offline
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      })
      .catch(() => {
        // Sin internet: servir desde caché, o index.html como fallback
        return caches.match(event.request).then(cached => {
          return cached || caches.match('/index.html');
        });
      })
  );
});
