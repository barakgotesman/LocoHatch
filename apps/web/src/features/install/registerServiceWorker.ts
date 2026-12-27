/**
 * Registers the pass-through service worker (public/sw.js) so Chrome treats the site as
 * installable. Production builds only: in dev a worker would sit between Vite's HMR and the page.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // After load, so it never competes with the first paint on a slow connection.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Not installable then, which only hides the install button; the game is unaffected.
    });
  });
}
