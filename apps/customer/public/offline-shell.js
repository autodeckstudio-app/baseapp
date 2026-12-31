// Opens the app without internet. Pages always come from the network first; the kept copy is used only
// when the network fails, so nobody is held on an old version. Build files carry a hash in their name
// and never change, so a kept one is always right. Data is not kept here: the app keeps its own.
const SHELL = "autodeck-shell-v1";
const FILES = "autodeck-files-v1";
const MAX_FILES = 160;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.add(new Request("/", { cache: "reload" }))).catch(() => undefined));
  // First install may claim this app. Updates wait for current windows to close
  // so an active booking never changes worker versions mid-session.
  if (!self.registration.active) e.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

async function page(request) {
  try {
    const res = await fetch(request);
    const html = (res.headers.get("content-type") || "").includes("text/html");
    if (res.ok && html && !res.redirected) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put("/", copy)).catch(() => undefined); }
    return res;
  } catch (err) {
    const kept = await caches.match("/", { cacheName: SHELL });
    if (kept) return kept;
    throw err;
  }
}
async function file(request) {
  // Cache Storage is optional. Storage denial must never break an online launch.
  let cache, kept;
  try {
    cache = await caches.open(FILES);
    kept = await cache.match(request);
  } catch {
    return fetch(request);
  }
  if (kept) return kept;
  const res = await fetch(request);
  // A missing build file can be answered with a page. Never keep that under a script's name.
  if (res.status === 200 && !res.redirected && !(res.headers.get("content-type") || "").includes("text/html")) {
    try {
      await cache.put(request, res.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((k) => cache.delete(k)));
    } catch { /* Quota limits or eviction cannot invalidate a good network response. */ }
  }
  return res;
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/__/")) return;
  if (e.request.mode === "navigate") e.respondWith(page(e.request));
  else if (/^\/(_expo\/static|assets|fonts)\//.test(url.pathname) && !e.request.headers.has("range")) e.respondWith(file(e.request));
});
