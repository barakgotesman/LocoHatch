/* global self, fetch */
/*
 * Minimal service worker. It exists only because Chrome requires a registered service worker
 * with a fetch handler before it treats a site as installable (beforeinstallprompt). It does
 * not cache anything: every request goes to the network exactly as without it, so deploys are
 * never stale and nothing about gameplay or the co-op connection changes.
 *
 * Deliberately not intercepted: non-GET requests and the Socket.IO path. Not calling
 * respondWith lets the browser handle those natively. It is registered in production builds
 * only (see features/install/registerServiceWorker.ts), so Vite dev and HMR never see it.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.url.includes('/socket.io/')) return;
  event.respondWith(fetch(request));
});
