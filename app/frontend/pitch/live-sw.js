// Keeps the deck, the remote and the script openable with no internet (after one online visit).
var C='hd-live-1',F=['./', 'index.html', 'screen.html', 'remote.html', 'arabiers.png', 'cart1.png', 'conf.png', 'demo.mp4', 'dhl.jpg', 'festival.jpg', 'giftbox.jpg', 'hala-logo.png', 'honey-logo.png', 'inv1.jpg', 'inv2.jpg', 'letter.jpg', 'link.js', 'live.js', 'maamoul.jpg', 'mk-impact-logo-transparent.png', 'mqtt.min.js', 'pay1.webp', 'pay2.webp', 'qafila.webp', 'qr-try.svg', 'qrcode.js', 'script.js', 'seller-voice.webp', 'sheet1.jpg', 'sheet2.jpg', 'sheet3.jpg', 'sheet4.jpg', 'sheet5.jpg', 'site-qafila.webp', 'site-seller-dashboard.webp', 'site-shop.webp', 'tg.jpg', 'thmanyahsans-Black.otf', 'thmanyahsans-Bold.otf', 'thmanyahsans-Medium.otf', 'thmanyahsans-Regular.otf', 'thmanyahserifdisplay-Black.otf', 'thmanyahserifdisplay-Bold.otf', 'van.jpg', 'voice.mp3', 'youth-council.png', 'youth3.jpg'];
// Cloudflare serves remote.html as /remote, so both names share one key; redirects are unwrapped to be reusable.
function k(u){u=new URL(u,self.registration.scope);return u.origin+u.pathname.replace(/\.html$/,'').replace(/\/index$/,'/')}
function plain(r){return r.redirected?r.blob().then(function(b){return new Response(b,{status:200,headers:{'content-type':r.headers.get('content-type')||'text/html'}})}):Promise.resolve(r)}
function keep(c,f){return fetch(f).then(function(r){if(r.status!=200)return;return plain(r).then(function(x){return c.put(k(f),x)})}).catch(function(){})}
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(C).then(function(c){return Promise.all(F.map(function(f){return keep(c,f)}))}))});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',function(e){var u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;
 e.respondWith((async function(){var c=await caches.open(C),hit=await c.match(k(u));
  var net=fetch(e.request).then(function(r){if(r.status==200&&!r.redirected)c.put(k(u),r.clone());return r});
  if(!hit)return net;net.catch(function(){});
  return Promise.race([net.catch(function(){return hit}),new Promise(function(r){setTimeout(function(){r(hit)},2500)})])})())});
