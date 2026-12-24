// Laptop side: shows the pairing panel, approves phones, obeys their commands. Loaded only with ?live
(async function(){
var D=window.DECK,st=LINK.store,ap=st.get('ok')||{},pend={},keys={},net=null,up=0,kp,code=st.get('code'),closed=false;
var NAMES={m:'معاذ',k:'كريم'};
var css=document.createElement('style');css.textContent='#start{display:none!important}#nav.ph{opacity:0}#nav.ph:hover{opacity:1}'+
'#lv,#hold{position:fixed;inset:0;z-index:30;background:#072e25;color:#fff;display:none;font-family:Th,sans-serif}#lv.v{display:grid;grid-template-columns:auto 1fr;gap:6vw;align-items:center;padding:5vh 7vw}#hold.v{display:flex;align-items:center;justify-content:center;cursor:pointer}'+
'#hold img{height:26vh;background:#fcf3e6;padding:2vh 3vh}#lv .q{background:#fff;padding:18px;width:300px}#lv .q svg{display:block;width:100%;height:auto}#lv h2{font-size:44px;margin:0 0 6px;color:#fff}#lv .c{font:900 96px/1.1 Th,sans-serif;letter-spacing:.12em;color:#F5A300;direction:ltr;text-align:right}'+
'#lv p{font-size:22px;line-height:1.5;color:#cfe3da}#lv .d{display:flex;align-items:center;gap:16px;border-top:2px solid rgba(255,255,255,.2);padding:14px 0;font-size:26px;font-weight:700}#lv .d span{flex:1}#lv button{font:700 24px Th,sans-serif;border:0;padding:12px 26px;cursor:pointer;background:#F5A300;color:#072e25}#lv button.n{background:transparent;color:#fff;border:2px solid rgba(255,255,255,.5)}#lv .go{font-size:32px;padding:18px 46px}#lv .row{display:flex;gap:14px;margin-top:22px;flex-wrap:wrap}#lv button:focus-visible{outline:4px solid #fff}';
document.head.appendChild(css);
var P=document.createElement('div');P.id='lv';P.className='v';var H=document.createElement('div');H.id='hold';H.innerHTML='<img src="hala-logo.png" alt="هلا ظفرة">';document.body.append(P,H);
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function btn(x,f,c){var b=el('button',c,x);b.onclick=function(e){e.stopPropagation();f()};return b}
if(!code)newCode();
function newCode(){code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);st.set('code',code)}
var base=location.href.split(/[?#]/)[0].replace(/[^/]*$/,'')+'remote.html';
function draw(){P.textContent='';var l=el('div'),q=el('div','q'),qr=qrcode(0,'M');qr.addData(base);qr.make();q.innerHTML=qr.createSvgTag({cellSize:6,margin:2,scalable:true});l.append(q,el('p','', 'امسحوا الرمز من الموبايل'));
 var r=el('div');r.append(el('h2','','ربط الموبايلات'),el('p','',up?'متصل بالإنترنت. اكتبوا هذا الكود في الموبايل:':'جارٍ الاتصال بالإنترنت…'),el('div','c',code));
 Object.keys(pend).forEach(function(id){var d=el('div','d');d.append(el('span','',NAMES[pend[id].who]+' يطلب التحكم'),btn('موافق',function(){accept(id)}),btn('رفض',function(){delete pend[id];draw()},'n'));r.append(d)});
 Object.keys(ap).forEach(function(id){var d=el('div','d');d.append(el('span','',NAMES[ap[id].who]+(ap[id].at>Date.now()-9000?' · متصل':' · غير متصل الآن')),btn('إلغاء الربط',function(){delete ap[id];delete keys[id];st.set('ok',ap);draw()},'n'));r.append(d)});
 var w=el('div','row');
 if(D.state().started)w.append(btn('رجوع إلى العرض',function(){show(false)},'go'));
 else{w.append(btn('جاهزون',arm,'go'));}
 w.append(btn('كود جديد وإلغاء الكل',function(){ap={};pend={};keys={};st.set('ok',ap);newCode();join();draw()},'n'));
 r.append(w,el('p','','بعد «جاهزون» يظهر الشعار فقط، ويبدأ العرض من الموبايل. حرف P يفتح هذه الشاشة. الماوس والأسهم تعمل دائمًا.'));P.append(l,r)}
function show(v){P.className=v?'v':'';if(v)draw()}
function arm(){D.unlock();show(false);H.className='v';closed=true;state()}
function begin(){H.className='';D.begin(0);state()}
H.onclick=begin;
D.onKeyFirst=function(e){if(e.key=='p'||e.key=='P'||e.key=='ح'){show(P.className!='v');return true}if(P.className=='v')return true;if(H.className=='v'){if([' ','Enter','ArrowLeft','PageDown'].indexOf(e.key)>-1)begin();return true}return false};
async function accept(id){var p=pend[id];if(!p)return;delete pend[id];Object.keys(ap).forEach(function(o){if(ap[o].who==p.who){delete ap[o];delete keys[o]}});ap[id]={who:p.who,pub:p.pub,seq:0,at:Date.now()};st.set('ok',ap);await ok(id);draw()}
async function key(id){return keys[id]||(keys[id]=await LINK.shared(kp.prv,ap[id].pub))}
async function ok(id){net.send({t:'ok',to:id,pub:kp.pub});state()}
async function state(){if(!net)return;var s=D.state();s.armed=closed;s.now=Date.now();for(var id in ap){try{net.send({t:'st',to:id,x:await LINK.seal(await key(id),s)})}catch(e){}}document.getElementById('nav').className=Object.keys(ap).some(function(i){return ap[i].at>Date.now()-9000})?'ph':''}
D.onChange=state;
async function msg(m){
 if(m.t=='hello'&&typeof m.id=='string'&&NAMES[m.who]&&m.pub&&typeof m.pub.x=='string'&&typeof m.pub.y=='string'){
  var a=ap[m.id];if(a&&a.pub.x==m.pub.x&&a.pub.y==m.pub.y&&a.who==m.who){a.at=Date.now();ok(m.id);if(P.className=='v')draw();return}
  if(a||closed&&P.className!='v'){net.send({t:'no',to:m.id});return} // no pop-ups over the show
  if(Object.keys(pend).length<4&&!pend[m.id]){pend[m.id]={who:m.who,pub:m.pub};draw()}net.send({t:'wait',to:m.id});return}
 if(m.t=='cmd'&&ap[m.id]){var c;try{c=await LINK.open(await key(m.id),m.x)}catch(e){return}var a=ap[m.id];a.at=Date.now();
  if(c.k=='ping'){return}
  if(!(c.seq>a.seq))return;a.seq=c.seq;st.set('ok',ap);
  if(c.k=='go'&&Number.isInteger(c.to)&&D.state().started&&P.className!='v'){if(c.to!=D.state().i)D.go(c.to)}
  else if(c.k=='start'&&H.className=='v')begin();
  else if(c.k=='reset'){D.stop();H.className='v';closed=true}
  else if(c.k=='vol'&&['ring','voice','demo'].indexOf(c.n)>-1&&c.v>=0&&c.v<=1)D.vol(c.n,c.v);
  state()}}
async function join(){if(net)net.end();up=0;var t=await LINK.room(code);net=LINK.connect(t,msg,function(n){up=n;if(P.className=='v')draw();if(n)state()})}
kp=await LINK.keys();draw();join();setInterval(function(){state();if(P.className=='v')draw()},2500);
})();
