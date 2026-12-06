const C='menu-v7';
const F=['./','./index.html','./app.js','./menu-default.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!=='GET')return;
  // Archivos de la app: siempre se pide la versión nueva al servidor (sin la caché de 10 min de GitHub Pages); sin conexión, la copia guardada.
  const own=new URL(q.url).origin===location.origin;
  const net=own?fetch(q.url,{cache:'no-cache',credentials:'same-origin'}):fetch(q);
  e.respondWith(net.then(r=>{if(r.ok||r.type==='opaque'){const cp=r.clone();caches.open(C).then(c=>c.put(q,cp))}return r})
    .catch(()=>caches.match(q,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
});
