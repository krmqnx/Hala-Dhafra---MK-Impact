const CACHE='hala-dhafra-app-v39';
const SHELL=['','-kf','-edb','-adafsa','-innov'].map(suffix=>'./assets/hala-application-plan'+suffix+'-en.pdf').concat(['./','./index.html','./config.js','./api.js','./integration.js','./assistant.js','./assistant.css','./community.js','./seller.js','./qrcode.js','./store-qr.js','./seller.css','./community.css','./section-colors.css','./accessibility.css?v=24','./accessibility.js','./assets/access-pointer.png','./assets/hala-robot.webp','./assets/made-in-dhafra.webp','./assets/youth-certificate.webp','./assets/saeed-portrait.webp','./assets/producer-abu-saeed.webp','./assets/producer-umm-salem.webp','./assets/producer-sadu.webp','./assets/producer-honey.webp','./assets/p-samar.webp','./assets/p-rutab.webp','./assets/dashboard-oasis.webp','./assets/dashboard-volunteers.webp','./assets/dashboard-loom.webp','./assets/dashboard-family.webp','./assets/dashboard-hosting.webp','./assets/volunteer-workshop.webp','./assets/home-oasis-fort.webp','./assets/home-sadu-atelier.webp','./assets/p-sidr.webp','./assets/p-samar.webp','./assets/home-qafila.webp','./assets/funding-header.webp','./assets/hala-logo.png']);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key==='hd-v9'||(key.startsWith('hala-dhafra-app-')&&key!==CACHE)).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname==='/healthz'||event.request.headers.has('Range')||url.searchParams.get('download')==='1')return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    try {
      const response=await fetch(event.request);
      if(response.status===200) await cache.put(event.request,response.clone()).catch(()=>{});
      return response;
    } catch {
      return await cache.match(event.request)|| (event.request.mode==='navigate'&&!url.pathname.startsWith('/assets/')&&await cache.match('./index.html'))||Response.error();
    }
  }));
});
