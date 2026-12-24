// Shared by the laptop (live.js) and the phones (remote.html): encrypted messages over two public MQTT relays.
// Relays only ever see ciphertext after pairing; the laptop has to approve each phone.
(function(){
var enc=new TextEncoder(),dec=new TextDecoder(),C=crypto.subtle;
function b64(b){return btoa(String.fromCharCode.apply(null,new Uint8Array(b)))}
function un(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})}
function rid(){return b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[+/=]/g,'x')}
var EC={name:'ECDH',namedCurve:'P-256'};
async function sdp(pc){await new Promise(function(r){if(pc.iceGatheringState=='complete')return r();pc.addEventListener('icegatheringstatechange',function(){if(pc.iceGatheringState=='complete')r()});setTimeout(r,2500)});return {type:pc.localDescription.type,sdp:pc.localDescription.sdp}}
window.LINK={rid:rid,sdp:sdp,ice:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]},
 store:{get:function(k){try{return JSON.parse(localStorage.getItem('hdl-'+k))}catch(e){return null}},set:function(k,v){try{localStorage.setItem('hdl-'+k,JSON.stringify(v))}catch(e){}}},
 keys:async function(){var s=LINK.store.get('kp');if(!s){var k=await C.generateKey(EC,true,['deriveKey']);s={pub:await C.exportKey('jwk',k.publicKey),prv:await C.exportKey('jwk',k.privateKey)};LINK.store.set('kp',s)}
  return {pub:{kty:'EC',crv:'P-256',x:s.pub.x,y:s.pub.y},prv:await C.importKey('jwk',s.prv,EC,false,['deriveKey'])}},
 shared:async function(prv,pub){var p=await C.importKey('jwk',{kty:'EC',crv:'P-256',x:pub.x,y:pub.y},EC,false,[]);return C.deriveKey({name:'ECDH',public:p},prv,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])},
 seal:async function(key,o){var iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(await C.encrypt({name:'AES-GCM',iv:iv},key,enc.encode(JSON.stringify(o))))},
 open:async function(key,s){var p=s.split('.');return JSON.parse(dec.decode(await C.decrypt({name:'AES-GCM',iv:un(p[0])},key,un(p[1]))))},
 room:async function(code){var h=await C.digest('SHA-256',enc.encode('hala-dhafra-live:'+code));return 'hdlive/'+Array.from(new Uint8Array(h)).slice(0,12).map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')},
 connect:function(topic,onMsg,onStatus){
  var q=new URLSearchParams(location.search).get('b'),local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var urls=q&&local?q.split(','):['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
  var seen=[],up=0,dcs={},cl=urls.map(function(u){
   var c=mqtt.connect(u,{clientId:'hd'+rid(),keepalive:15,reconnectPeriod:1500,connectTimeout:8000,clean:true}),on=false;
   function st(v){if(v!==on){on=v;up+=v?1:-1;onStatus(up)}}
   c.on('connect',function(){c.subscribe(topic,{qos:0},function(){st(true)})});
   c.on('close',function(){st(false)});c.on('offline',function(){st(false)});c.on('error',function(){});
   c.on('message',function(t,p){take(p.toString())});
   return c});
  function take(p){var m;try{if(p.length>16000)return;m=JSON.parse(p)}catch(e){return}
   if(!m||typeof m.mid!='string'||seen.indexOf(m.mid)>-1)return;seen.push(m.mid);if(seen.length>400)seen.splice(0,200);onMsg(m)}
  // direct phone-to-laptop channel on the same Wi-Fi: once open it keeps working if the internet drops
  function use(id,dc){dc.onopen=function(){dcs[id]=dc};dc.onclose=function(){if(dcs[id]==dc)delete dcs[id]};dc.onmessage=function(e){if(typeof e.data=='string')take(e.data)};if(dc.readyState=='open')dcs[id]=dc}
  return {use:use,direct:function(id){return !!dcs[id]&&dcs[id].readyState=='open'},send:function(o){o.mid=rid();seen.push(o.mid);var s=JSON.stringify(o);Object.keys(dcs).forEach(function(i){try{if(dcs[i].readyState=='open'&&(!o.to||o.to==i||i=='pc'))dcs[i].send(s)}catch(e){}});cl.forEach(function(c){if(c.connected)c.publish(topic,s,{qos:0})})},end:function(){Object.keys(dcs).forEach(function(i){try{dcs[i].close()}catch(e){}});dcs={};cl.forEach(function(c){c.end(true)})}}}
};
})();
