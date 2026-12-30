// Keeps a copy of the page, so the TV opens the board even when the internet is down.
const CACHE = 'prayer-24h-v2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'live.js', 'config.js', 'qrcode.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
const keep = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/cal/')) return; // calendar files go straight to the phone
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
  } else if (u.origin === location.origin) { // newest version first, the saved copy after 5 seconds
    const saved = () => caches.match(e.request, { ignoreSearch: true });
    e.respondWith(new Promise((done) => {
      const t = setTimeout(() => saved().then((r) => r && done(r)), 5000);
      fetch(e.request).then((r) => { clearTimeout(t); done(keep(e.request, r)); })
        .catch(() => { clearTimeout(t); saved().then((r) => done(r || Response.error())); });
    }));
  } // the sign-up list itself (script.google.com) is never saved here
});
