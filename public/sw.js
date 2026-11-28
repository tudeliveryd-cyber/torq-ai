/* TORQ AI — service worker.
 * Faz uma única coisa: mostrar a página "sem conexão" quando o aparelho está sem internet.
 * Com internet, não intercepta nada: páginas, scripts, estilos e imagens são carregados
 * direto pelo navegador. Nunca guarda páginas com dados do usuário nem respostas da API. */
const VERSION = "torq-v4";
const OFFLINE = "/offline.html";
/* Arquivos da página offline (logo oficial e ícones do aplicativo). */
const PRECACHE = [OFFLINE, "/brand/v2/torq-ai-v2-horizontal.png", "/icons/v2/icon-192.png", "/icons/v2/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // Aparelho com internet: deixa o navegador trabalhar sozinho
  if (!self.navigator || self.navigator.onLine !== false) return;
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Sem internet: a navegação mostra a página offline
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  // Sem internet: arquivos da página offline vêm da cópia guardada
  if (url.origin === self.location.origin && PRECACHE.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((hit) => hit || fetch(req)));
  }
});
