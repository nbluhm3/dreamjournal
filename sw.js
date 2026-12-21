// Lets the app open without internet. It asks for the newest files first,
// and uses the saved copies if there is no quick answer.
const CACHE = 'dream-journal';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'sync.js', 'voice.js', 'transcriber.js', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const mine = url.origin === location.origin && FILES.some(f => new URL(f, registration.scope).pathname === url.pathname);
  if (mine) e.respondWith(fresh(e.request));
  // The transcription library never changes for a given version, so one download is enough
  else if (url.hostname === 'cdn.jsdelivr.net') e.respondWith(once(e.request));
});

async function fresh(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request.url, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(request.url, r.clone()); return r; });
  const saved = await cache.match(request.url, { ignoreSearch: true });
  if (!saved) return network;
  const slow = new Promise(r => setTimeout(() => r(saved), 3000));
  return Promise.race([network.then(r => r.ok ? r : saved), slow]).catch(() => saved);
}
async function once(request) {
  const cache = await caches.open(CACHE + '-library');
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const r = await fetch(request);
  if (r.ok) cache.put(request.url, r.clone());
  return r;
}
