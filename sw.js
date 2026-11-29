const CACHE = "maze-chase-v26";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=26",
  "./game.js?v=26",
  "./nigawa-maze.json?v=26",
  "./manifest.json?v=26",
  "./icon.png?v=26",
  "./icon-192.png?v=26",
  "./icon-512.png?v=26",
  "./apple-touch-icon.png?v=26",
  "./horse.png?v=26",
  "./creature.png?v=26"
];

function isNetworkFirst(req) {
  if (req.mode === "navigate") return true;
  const dest = req.destination;
  if (dest === "document" || dest === "script" || dest === "style" || dest === "manifest") return true;
  try {
    const path = new URL(req.url).pathname;
    return /\.(html|js|css|json)$/.test(path) || path.endsWith("/");
  } catch (e) {
    return false;
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()).catch((err) => {
      console.error("sw install failed", String(err));
      throw err;
    })
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const hadOld = keys.some((k) => k !== CACHE);
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    // 古いキャッシュがあったときだけ、旧ページを読み直す（初回インストールではやらない）
    if (hadOld) {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      await Promise.all(windows.map((c) => {
        if (typeof c.navigate === "function") return c.navigate(c.url);
        return Promise.resolve();
      }));
    }
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (isNetworkFirst(req)) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
