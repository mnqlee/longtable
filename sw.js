// The Long Table: keeps the app's own files on the phone so it opens with a weak signal or none.
// It asks the network first, so a new version always wins when there is a connection, and falls back to the kept copy.
// It never touches the server's answers, photos or anything from another address.
const CACHE = "longtable-shell-v3";
const SHELL = ["./", "index.html", "config.js", "world.js", "places.js", "core.js", "strings.js", "strings-ja.js", "api.js", "app.js",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable.png", "apple-touch-icon.png",
  "young-serif-400.woff2", "atkinson-400.woff2", "atkinson-700.woff2", "fonts-license.txt"];
const WAIT_MS = 2500;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("longtable-shell-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(freshOrKept(event, req));
});

async function kept(req) {
  const cache = await caches.open(CACHE);
  return (await cache.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? await cache.match("./") : undefined);
}
async function freshOrKept(event, req) {
  const fromNetwork = fetch(req, { cache: "no-store" }).then(async (res) => {
    if (res && res.ok && res.type === "basic") { const cache = await caches.open(CACHE); await cache.put(req, res.clone()); }
    return res;
  });
  event.waitUntil(fromNetwork.catch(() => undefined));     // a slow answer still refreshes the kept copy
  const slow = new Promise((resolve) => setTimeout(() => resolve("slow"), WAIT_MS));
  try {
    const first = await Promise.race([fromNetwork, slow]);
    if (first !== "slow") return first;
    return (await kept(req)) || fromNetwork;
  } catch (e) {
    const copy = await kept(req);
    if (copy) return copy;
    throw e;
  }
}

// ---------- notifications ----------
// The server sends nothing with a notification, and anything that did come with one is ignored.
// The words shown are the app's own, handed over by the page in the language of this device.
const WORDS = "longtable-words";
self.addEventListener("message", (event) => {
  const d = event.data;
  if (!d || d.type !== "words" || typeof d.title !== "string" || typeof d.body !== "string") return;
  event.waitUntil(caches.open(WORDS).then((c) => c.put("words", new Response(JSON.stringify({ title: d.title.slice(0, 80), body: d.body.slice(0, 160) })))));
});
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let words = { title: "The Long Table", body: "Something is waiting at your table." };
    try {
      const hit = await (await caches.open(WORDS)).match("words");
      const kept = hit ? await hit.json() : null;
      if (kept && typeof kept.title === "string" && typeof kept.body === "string") words = kept;
    } catch (e) { /* the English words will do */ }
    await self.registration.showNotification(words.title, { body: words.body, tag: "longtable", icon: "icon-192.png", badge: "icon-192.png" });
  })());
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
    return self.clients.openWindow(self.registration.scope + "#tonight");
  })());
});
