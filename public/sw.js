const CACHE_NAME = "quran-tajweed-offline-v5";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("quran-tajweed-offline-") && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests (HTML): Network first with no-store so remote deploys update immediately
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const netRes = await fetch(req, { cache: "no-store" });
          if (netRes && netRes.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(req, netRes.clone());
            const basePath = new URL("./", self.registration.scope).href;
            cache.put(basePath, netRes.clone());
          }
          return netRes;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const scopeUrl = new URL("./", self.registration.scope).href;
          const indexUrl = new URL("./index.html", self.registration.scope).href;
          return (
            (await cache.match(req)) ||
            (await cache.match(scopeUrl)) ||
            (await cache.match(indexUrl)) ||
            new Response("Offline", { status: 503, statusText: "Offline" })
          );
        }
      })()
    );
    return;
  }

  // Immutable heavy binary assets & versioned study data chunks: Cache-first
  const isImmutableBinary =
    url.pathname.includes("/assets/fonts/") ||
    url.pathname.includes("/model/") ||
    url.pathname.includes("/ort/") ||
    url.pathname.includes("/assets/data/") ||
    url.pathname.includes("/assets/tilawa/") ||
    url.pathname.includes("/assets/study/");

  if (isImmutableBinary) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        try {
          const netRes = await fetch(req);
          if (netRes && netRes.ok) {
            cache.put(req, netRes.clone());
          }
          return netRes;
        } catch {
          return (
            (await cache.match(req, { ignoreSearch: true })) ||
            new Response("", { status: 503, statusText: "Offline" })
          );
        }
      })()
    );
    return;
  }

  // App JS/CSS bundles & study JSON: Network-first with offline cache fallback
  event.respondWith(
    (async () => {
      try {
        const netRes = await fetch(req, { cache: "no-cache" });
        if (netRes && netRes.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, netRes.clone());
        }
        return netRes;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (
          (await cache.match(req, { ignoreSearch: false })) ||
          (await cache.match(req, { ignoreSearch: true })) ||
          new Response("", { status: 503, statusText: "Offline" })
        );
      }
    })()
  );
});
