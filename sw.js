// Keeps the whole game on the phone, so that it runs with no internet.
const V = "qafoon-myb9o2kx", FILES = ["./","./assets/index-DoRowMfC.js","./assets/dist-Dj_Dpjir.js","./assets/esm-BtuUG9t_.js","./assets/esm-Cjb4Lijn.js","./assets/esm-MFTlXnJb.js","./assets/web-BRclvTlu.js","./assets/web-DE2IPDrW.js","./assets/index-DjfTDfZJ.css","./assets/lahzeh-400-DLQh5XwE.woff2","./assets/lahzeh-500-CjBvKt9n.woff2","./assets/lahzeh-600-6UkKVj67.woff2","./assets/lahzeh-700-OAV8BirA.woff2","./assets/lahzeh-800-BVHEGwsV.woff2","./assets/lahzeh-900-Dp_h80rL.woff2","./assets/table-CGyzxpTu.mp3","./assets/theme-zL-tbrQy.mp3","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./icon-180.png"];
const MIRROR = "https://aalihosseiny.github.io/qafoon/";
// One file after another, so that the game itself is never held up. What does not come within 20 seconds is taken from the second address.
const load = async (u, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return new Response(await r.blob(), { headers: { "Content-Type": r.headers.get("Content-Type") || "" } }); } finally { clearTimeout(t); } };
const keep = async files => { const c = await caches.open(V); for (const f of files) { if (await c.match(f)) continue; const own = new URL(f, self.registration.scope).href, two = own.startsWith("https:") && !own.startsWith(MIRROR); await c.put(f, await load(own, two ? 20000 : 90000).catch(e => { if (!two || f === "./" || f === "./index.html") throw e; return load(new URL(f, MIRROR).href, 90000); })); } };
self.addEventListener("install", e => e.waitUntil(keep(FILES).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("qafoon-") && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// The cache can vanish (another app on the same address may clear it), so every online start fills it again.
const fill = () => caches.open(V).then(async c => { const have = (await c.keys()).length; if (have < FILES.length) await keep(FILES); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request)));
  if (e.request.mode === "navigate") e.waitUntil(fill().catch(() => {}));
});
