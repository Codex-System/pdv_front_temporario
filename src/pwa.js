// Registra o service worker (copie para src/pwa.js e chame em main.jsx). Só em produção (npm run build).
export function registerServiceWorker() {
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}
