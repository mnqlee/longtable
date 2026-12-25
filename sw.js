// The Long Table has moved to its own address. This file replaces the old app's helper at the old address:
// it removes the copy of the app that the browser kept, then removes itself.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys()
    .then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf("longtable-") === 0; }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.registration.unregister(); })
    .then(function () { return self.clients.matchAll({ type: "window" }); })
    .then(function (list) { list.forEach(function (c) { try { c.navigate(c.url); } catch (e) { /* it will show the new page the next time it is opened */ } }); }));
});
