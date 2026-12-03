// Service Worker: App-Hülle offline, Fahrplandaten mit Cache.
// VERSION bei jeder Änderung an App-Dateien erhöhen – dann holt sich das iPhone die neue Version.
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const DATA = 'data-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/data.js', 'js/router.js', 'js/realtime.js', 'js/settings.js', 'js/gtfs-build.js', 'js/demo.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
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
  // App-Hülle: schnell aus dem Cache, im Hintergrund aktualisieren
  e.respondWith(staleWhileRevalidate(e.request, SHELL));
});

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}
async function networkFirst(req, name) {
  const c = await caches.open(name);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch {
    return (await c.match(req)) || new Response('', { status: 504 });
  }
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || new Response('Offline', { status: 503 });
}
