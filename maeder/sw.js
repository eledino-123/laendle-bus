// Spiel offline spielbar machen: Code zuerst aus dem Netz, große Dateien zuerst aus dem Speicher
const V='v1',C='maeder-'+V,KERN=['./','index.html','stil.css','manifest.webmanifest','game.js','basis.js','grafik.js','welt.js','haus.js','autos.js','fahrwerk.js','cockpit.js','karte3d.js','garage.js','personen.js','ton.js','modell.js','lib/three.module.min.js','icons/192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(KERN)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('maeder-')&&k!=C)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;const fest=/\/(tex|modelle|schrift|lib)\//.test(u.pathname)||u.pathname.endsWith('data.json');
  e.respondWith((async()=>{const c=await caches.open(C);if(fest){const h=await c.match(e.request,{ignoreSearch:true});if(h)return h}
    try{const a=new AbortController,t=setTimeout(()=>a.abort(),fest?120000:5000),r=await fetch(e.request,{signal:a.signal,cache:fest?'default':'no-cache'});clearTimeout(t);if(r.ok)c.put(e.request,r.clone());return r}catch(x){const h=await c.match(e.request,{ignoreSearch:true});if(h)return h;throw x}})())});
