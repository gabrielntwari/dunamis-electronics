// Only static branding is cached. Orders, prices and inventory always require a connection.
const cacheName='dunamis-brand-v2'
const assets=["/logo.svg","/app192.png","/launcher192.png","/launcher512.png","/adaptive192.png","/adaptive512.png"]
self.addEventListener('activate',event=>event.waitUntil(caches.delete('dunamis-brand-v1')))
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))))
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url)
 if(request.method!=='GET'||url.origin!==location.origin)return
 if(assets.includes(url.pathname))event.respondWith(fetch(request).catch(()=>caches.match(request)))
 else if(request.mode==='navigate')event.respondWith(fetch(request).catch(()=>new Response(
  '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Dunamis Electronics</title><h2>Dunamis Electronics</h2><p>Reconnect to see current prices and stock.</p><button onclick="location.reload()">Retry</button>',
  {headers:{'Content-Type':'text/html;charset=utf-8'}})))
})
