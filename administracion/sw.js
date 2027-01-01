/* Siempre intenta la versión nueva; sin internet usa la guardada */
const C = "hwf-administracion";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "calce.js", "oc.js", "barras.js", "pedidos_origen.js", "dashboard.js", "number-flow.esm.min.js"]))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
/* HWF_SW_TIEMPO */
const ESPERA_MS = 4000, FOTOS_MAX = 300;
function acotarFotos(c) { return c.keys().then(k => { const f = k.filter(x => /\/fotos\//.test(new URL(x.url).pathname)); return Promise.all(f.slice(0, Math.max(0, f.length - FOTOS_MAX)).map(x => c.delete(x))); }); }
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const nav = e.request.mode === "navigate" || e.request.destination === "document";
  const copia = () => caches.match(e.request).then(r => r || caches.match("./"));
  let fin = Promise.resolve();
  const red = fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const k = r.clone(); fin = caches.open(C).then(c => c.put(e.request, k).then(() => /\/fotos\//.test(u.pathname) ? acotarFotos(c) : 0)).catch(() => {}); }
    return r;
  });
  e.waitUntil(red.then(() => fin, () => 0));
  if (!nav) { e.respondWith(red.catch(copia)); return; }
  e.respondWith(copia().then(c => c ? Promise.race([red.catch(() => c), new Promise(s => setTimeout(() => s(c), ESPERA_MS))]) : red));
});
