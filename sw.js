// Service Worker: App-Hülle offline, Fahrplandaten mit Cache.
// VERSION bei jeder Änderung an App-Dateien erhöhen – dann holt sich das iPhone die neue Version.
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const DATA = 'data-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/data.js', 'js/router.js', 'js/realtime.js', 'js/settings.js', 'js/gtfs-build.js', 'js/demo.js', 'js/places.js', 'js/changelog.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/helpcam.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== DATA) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Live-Feeds nie cachen
  const p = url.pathname;

  // Tagesfahrpläne: Name = Inhalts-Hash → unveränderlich
  if (p.includes('/data/day/')) { e.respondWith(cacheFirst(e.request, DATA)); return; }
  // meta/stations: Netz zuerst, offline aus dem Cache
  if (p.includes('/data/')) { e.respondWith(networkFirst(e.request, DATA)); return; }
  // App-Hülle: online immer die neueste Version (Updates sofort), offline aus dem Cache
  e.respondWith(networkFirst(e.request, SHELL, 3500));
});

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}
// Netz zuerst; bei Funkloch nach `timeout` ms auf den Cache ausweichen
async function networkFirst(req, name, timeout = 0) {
  const c = await caches.open(name);
  const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  try {
    if (!timeout) return await net;
    return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeout))]);
  } catch {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await net; } catch { return new Response('Offline', { status: 503 }); }
  }
}
