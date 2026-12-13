const CACHE='feliphe-scouting-v2';
const CORE=['./index.html','./Scouting%20Hub.html','./manifest.webmanifest','./icon.svg','./safari-pinned-tab.svg','./apple-touch-icon.png','./site-config.js','./feliphe-profile.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    event.respondWith(fetch(req,{cache:'no-store'}).then(res=>{const copy=res.clone();caches.open(CACHE).then(cache=>cache.put(req,copy));return res}).catch(()=>caches.match(req).then(res=>res||caches.match('./index.html').then(page=>page||caches.match('./Scouting%20Hub.html')))));
    return;
  }
  event.respondWith(fetch(req).then(res=>{if(res.ok)caches.open(CACHE).then(cache=>cache.put(req,res.clone()));return res}).catch(()=>caches.match(req)));
});
