// Keeps the whole game on the phone, so that it runs with no internet.
const V = "qafoon-my71g4ir", FILES = ["./","./assets/index-DcH2CDwb.js","./assets/dist-Dj_Dpjir.js","./assets/esm-BDncEddg.js","./assets/esm-BngyiU29.js","./assets/esm-BtuUG9t_.js","./assets/web-BRclvTlu.js","./assets/web-Dvb55Yl_.js","./assets/index-ykicLXLr.css","./assets/lahzeh-400-DLQh5XwE.woff2","./assets/lahzeh-500-CjBvKt9n.woff2","./assets/lahzeh-600-6UkKVj67.woff2","./assets/lahzeh-700-OAV8BirA.woff2","./assets/lahzeh-800-BVHEGwsV.woff2","./assets/lahzeh-900-Dp_h80rL.woff2","./assets/table-CGyzxpTu.mp3","./assets/theme-zL-tbrQy.mp3","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./icon-180.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("qafoon-") && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// The cache can vanish (another app on the same address may clear it), so every online start fills it again.
const fill = () => caches.open(V).then(async c => { const have = (await c.keys()).length; if (have < FILES.length) await c.addAll(FILES); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request)));
  if (e.request.mode === "navigate") e.waitUntil(fill().catch(() => {}));
});
