const CACHE='buba-v4';
const CORE=['./index.html','./manifest.webmanifest','./apple-touch-icon.png','./favicon-96x96.png','./favicon-32x32.png','./favicon-16x16.png','./safari-pinned-tab.svg','./icon-192.png','./icon-512.png','./buba-logo-transparente-500w.png','./site-config.js','./ticker.css','./ticker.js','./feliphe-profile.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(CORE.map(url=>cache.add(url).catch(()=>{})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    event.respondWith(fetch(req,{cache:'no-store'}).then(res=>{const copy=res.clone();caches.open(CACHE).then(cache=>cache.put(req,copy));return res}).catch(()=>caches.match(req).then(res=>res||caches.match('./index.html'))));
    return;
  }
  event.respondWith(fetch(req).then(res=>{if(res.ok)caches.open(CACHE).then(cache=>cache.put(req,res.clone()));return res}).catch(()=>caches.match(req)));
});
