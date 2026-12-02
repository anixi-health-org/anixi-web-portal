/**
 * Production-only service worker for the doctor portal app shell.
 * Dev mode skips registration so CRA HMR keeps working.
 */
export function registerServiceWorker(): void {
  if (process.env.NODE_ENV !== 'production') return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${process.env.PUBLIC_URL || ''}/sw.js`).catch((error) => {
      console.warn('[sw] registration failed', error);
    });
  });
}
