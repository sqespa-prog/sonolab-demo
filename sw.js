// Сервис-воркер SonoLab (круг 16). Версия подставляется при сборке (vite.config.ts, плагин sonolab-sw).
// 1) Модели и код (models/, assets/) после первой удачной загрузки берутся из кэша браузера — повторное открытие
//    сайта не качает ~30 МБ заново и не зависит от связи.
// 2) Страница (index.html) — сначала из сети (чтобы получить новую версию), при обрыве — из кэша.
// 3) Любой запрос к своему сайту при обрыве соединения повторяется (до 5 раз): у части пользователей связь
//    с GitHub Pages сбрасывается на каждом 2–3-м соединении.
// Новая сборка = новая версия: старый кэш удаляется, модели один раз скачиваются заново.
const VERSION = "mxxr4le1";
const CACHE = "sonolab-" + VERSION;
const CACHED = /\/(models|assets)\//;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("sonolab-") && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

async function fetchRetry(req, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(req);
      if (r.status >= 502 && r.status <= 504 && i < tries) throw new Error("HTTP " + r.status);
      return r;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((ok) => setTimeout(ok, Math.min(3000, 300 * 3 ** (i - 1))));
    }
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  const doc = req.mode === "navigate";
  const cacheable = doc || CACHED.test(u.pathname);
  e.respondWith(
    (async () => {
      if (!cacheable) return fetchRetry(req);
      const cache = await caches.open(CACHE);
      const key = u.origin + u.pathname + (doc ? "" : u.search);
      if (!doc) {
        const hit = await cache.match(key);
        if (hit) return hit;
      }
      try {
        const r = await fetchRetry(req);
        if (r.ok && r.type === "basic") cache.put(key, r.clone()).catch(() => {});
        return r;
      } catch (err) {
        const hit = await cache.match(key);
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});
