const SHELL = "album-shell-v3";
const COINS = "album-coins-v1";
const OFFLINE = "album-coins-offline-v1";
const COIN_CAP = 400;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("album-shell-") && key !== SHELL)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/__grok/")) return;
  if (url.pathname === "/sw.js") return;
  // I moduli di sviluppo non vanno mai messi in cache, altrimenti l'anteprima resta ferma.
  if (
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/node_modules/") ||
    url.pathname.startsWith("/__vite")
  ) {
    return;
  }
  if (url.pathname.startsWith("/coins/") && url.pathname.endsWith(".webp")) {
    event.respondWith(coinResponse(event));
    return;
  }
  if (
    request.mode === "navigate" ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname === "/favicon.svg"
  ) {
    event.respondWith(networkFirst(request));
  }
});

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const home = await cache.match("/");
      if (home) return home;
    }
    return new Response("Sei offline.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function coinResponse(event) {
  const request = event.request;
  const offline = await caches.open(OFFLINE);
  const pinned = await offline.match(request);
  const nav = await caches.open(COINS);
  const cached = pinned || (await nav.match(request));
  if (cached) {
    event.waitUntil(updateNav(request, nav));
    return bare(cached);
  }
  // Prima volta che si vede questa moneta: con la rete del telefono e decine di immagini insieme un secondo e mezzo
  // non basta, e l'immagine restava una sigla. Si aspetta quanto serve davvero.
  const response = await fromNetwork(request, 15000);
  if (!response?.ok) return new Response("", { status: 504, statusText: "offline" });
  await storeNav(nav, request, response.clone());
  return response;
}

async function fromNetwork(request, waitMs = 4000) {
  if (self.navigator.onLine === false) return null;
  let timer;
  try {
    return await Promise.race([
      fetch(request, { cache: "no-store" }),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), waitMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function bare(response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function updateNav(request, nav) {
  const had = await nav.match(request);
  const response = await fromNetwork(request);
  if (!response?.ok) return;
  // Una potatura avvenuta mentre la rete rispondeva non va annullata.
  if (had && !(await nav.match(request))) return;
  try {
    await nav.put(request, response);
    await trimCoins(nav);
  } catch {
    /* senza rete resta la copia già in cache */
  }
}

async function storeNav(nav, request, response) {
  await nav.put(request, response);
  await trimCoins(nav);
}

async function trimCoins(cache) {
  const keys = await cache.keys();
  const extra = keys.length - COIN_CAP;
  for (let i = 0; i < extra; i += 1) await cache.delete(keys[i]);
}
