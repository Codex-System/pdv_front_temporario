// Service worker mínimo e seguro, igual para PDV e Estoque/Dashboard (copie para public/sw.js).
// REGRA: guarda só os arquivos do próprio app. NUNCA guarda API, autenticação nem qualquer POST.
// Versão inicial: somente online (o app é instalável e abre rápido; dados e vendas sempre vão ao servidor).
const CACHE = "app-shell-v1"; // mude o número para forçar a atualização do cache
const SHELL = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Fora do escopo do cache: outros métodos, outras origens e toda a API vão direto para a rede.
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;

  if (req.mode === "navigate") {
    // Páginas: rede primeiro; sem rede, mostra o app salvo.
    event.respondWith(fetch(req).catch(() => caches.match("/")));
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    // Arquivos do build (o nome muda a cada versão): cache primeiro.
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
  }
});
