// Giữ app chạy được khi mất mạng. Mỗi lần phát hành bản mới phải đổi VERSION.
const VERSION = 'sbh-1.5.0';
const CORE = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'js/app.js', 'js/db.js', 'js/engine.js', 'js/ocr.js', 'js/export.js', 'js/extras.js', 'js/clinics.js', 'js/pjico.js', 'js/smart.js', 'js/pjico-engine.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('sbh-') && x !== VERSION && x !== 'sbh-vendor').map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const name = url.pathname.includes('/vendor/') ? 'sbh-vendor' : VERSION;
  e.respondWith(caches.open(name).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
});
