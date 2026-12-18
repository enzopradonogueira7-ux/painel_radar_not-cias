// Guarda o app para abrir offline. Dados (feed, mercado, agenda) vêm da rede primeiro e caem na cópia salva sem conexão.
const CACHE = "radar-v5";
const SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Sempre confere com o servidor (ignora o cache de 10 min do navegador), para uma versão nova chegar na hora.
const fresh = (req) => fetch(req.url, { cache: "no-cache", credentials: "same-origin" });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith(".json")) {
    const key = url.pathname;
    e.respondWith(fresh(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
      return r;
    }).catch(() => caches.match(key)));
    return;
  }
  // app: rede primeiro (para pegar versões novas), cópia salva se offline
  e.respondWith(fresh(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
