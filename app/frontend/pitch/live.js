// Laptop side: shows the pairing panel, approves phones, obeys their commands. Loaded only with ?live
(async function(){
var pcs={},D=window.DECK,st=LINK.store,ap=st.get('ok')||{},pend={},keys={},net=null,up=0,kp,code=st.get('code'),closed=false;
var NAMES={m:'معاذ',k:'كريم'};
var css=document.createElement('style');css.textContent='#start,#nav{display:none!important}'+
'#lv,#hold,#cf{position:fixed;inset:0;z-index:30;background:#072e25;color:#fff;display:none;font-family:Th,sans-serif}#lv.v{display:grid;grid-template-columns:auto 1fr;gap:6vw;align-items:center;padding:5vh 7vw}#hold.v{display:flex;align-items:center;justify-content:center;cursor:pointer}'+
'#ty{position:fixed;inset:0;z-index:31;display:none;background:#072e25;color:#fcf3e6;font-family:Th,sans-serif;cursor:pointer;overflow:hidden}#ty.v{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vh}#ty .lg{height:13vh;background:#fcf3e6;padding:1.6vh 2.6vh;border-radius:2vh;animation:tyi .9s both}#ty h1{font:900 19vh/1.05 Th,sans-serif;margin:1vh 0 0;color:#fcf3e6;animation:tyi .9s .15s both}#ty .en{font:700 5.4vh/1 Th,sans-serif;color:#F5A300;letter-spacing:.04em;animation:tyi .9s .3s both}#ty .sb{font:400 3vh/1.5 Th,sans-serif;color:#cfe3da;margin-top:1.4vh;animation:tyi .9s .45s both}#ty .dn{position:absolute;left:0;bottom:0;width:100%!important;max-width:none!important;height:20vh!important;margin:0!important;pointer-events:none}#ty .ft{position:absolute;bottom:2.4vh;right:4vw;font:700 2.4vh Th,sans-serif;color:#072e25}#ty .ft b{font-weight:900}#ty .qr{position:absolute;left:4vw;bottom:4vh;background:#fff;padding:1.2vh;border-radius:1.2vh;text-align:center;font:700 1.9vh Th,sans-serif;color:#072e25}#ty .qr img{display:block;width:15vh;height:15vh;margin-bottom:.6vh}@keyframes tyi{from{opacity:0;transform:translateY(3vh)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){#ty *{animation:none!important}}'+
'#hold.v{background:#fcf3e6;flex-direction:column;gap:3.2vh;color:#0b4a3c}#hold img{height:34vh;background:none;padding:0}#hold .tg{font:700 3.6vh/1.4 Th,sans-serif;color:#0b4a3c;text-align:center}#hold .ln{width:9vh;height:.6vh;background:#F5A300}#hold .dn{position:absolute;left:0;bottom:0;width:100%!important;max-width:none!important;height:22vh!important;margin:0!important;pointer-events:none}#hold .ft{position:absolute;bottom:2.4vh;left:0;right:0;text-align:center;font:700 2.3vh Th,sans-serif;color:#fcf3e6;letter-spacing:.02em}#hold .ft b{color:#F5A300;font-weight:900}#lv .q{background:#fff;padding:18px;width:300px}#lv .q svg{display:block;width:100%;height:auto}#lv h2{font-size:44px;margin:0 0 6px;color:#fff}#lv .c{font:900 96px/1.1 Th,sans-serif;letter-spacing:.12em;color:#F5A300;direction:ltr;text-align:right}'+
'#lv p{font-size:22px;line-height:1.5;color:#cfe3da}#lv .d{display:flex;align-items:center;gap:16px;border-top:2px solid rgba(255,255,255,.2);padding:14px 0;font-size:26px;font-weight:700}#lv .d span{flex:1}#lv button{font:700 24px Th,sans-serif;border:0;padding:12px 26px;cursor:pointer;background:#F5A300;color:#072e25}#lv button.n{background:transparent;color:#fff;border:2px solid rgba(255,255,255,.5)}#lv .go{font-size:32px;padding:18px 46px}#lv .row{display:flex;gap:14px;margin-top:22px;flex-wrap:wrap}#lv button:focus-visible{outline:4px solid #fff}';
css.textContent+='#cf.v{display:grid;grid-template-columns:minmax(300px,36%) 1fr;grid-template-rows:auto minmax(0,1fr);gap:16px 34px;padding:26px 40px;background:#f7f4ec;color:#1c2a25}#cf header{grid-column:1/-1;display:flex;align-items:center;gap:14px}#cf h2{font-size:32px;margin:0;flex:1}#cf .tt{font-size:22px;font-weight:700}#cf .tt.o{color:#c62828}'+
'#cf button{font:700 18px Th,sans-serif;border:0;background:#0E4D3C;color:#fff;padding:10px 20px;cursor:pointer}#cf button.n{background:#e6dfce;color:#1c2a25}#cf ol{list-style:none;margin:0;padding:0;overflow:auto}#cf li{display:flex;align-items:center;gap:8px;border-bottom:1px solid #d6c4a3;padding:5px 8px;cursor:pointer;font-size:19px;font-weight:700}#cf li.pick{background:#0E4D3C;color:#fff}#cf li.x{opacity:.45}#cf li.x b{text-decoration:line-through}#cf li b{flex:1}#cf li span{font-size:15px;font-weight:400}#cf li button{padding:4px 12px}'+
'#cf form{overflow:auto;display:flex;flex-direction:column;gap:12px}#cf label{font-size:17px;font-weight:700;display:flex;flex-direction:column;gap:5px}#cf .r{display:flex;gap:16px;flex-wrap:wrap}#cf input,#cf select,#cf textarea{font:400 21px/1.6 Th,sans-serif;color:#1c2a25;background:#fff;border:1px solid #b9a988;padding:8px 12px}#cf textarea{min-height:36vh;resize:vertical}#cf small{font-size:15px;color:#55635e;line-height:1.6}#cf :focus-visible{outline:3px solid #F5A300}#cf .hs{grid-column:1/-1;overflow:auto;display:flex;flex-direction:column;gap:14px}#cf .run{background:#fff;border:1px solid #d6c4a3;padding:10px 14px}#cf .rh{display:flex;justify-content:space-between;font-size:20px;margin-bottom:6px}#cf .rg{display:grid;grid-template-columns:2fr 1fr 1fr 1.3fr;gap:2px 12px;font-size:16px}#cf .rg span,#cf .rh b{color:#1c2a25;opacity:1}#cf .rg span.bad,#cf .bad{color:#c62828;font-weight:700}#cf .wn{color:#b07a00;font-weight:700}#cf .rg span.gd,#cf .gd{color:#1b7a3d;font-weight:700}';
document.head.appendChild(css);
var P=document.createElement('div');P.id='lv';P.className='v';var CF=document.createElement('div');CF.id='cf';document.body.append(CF);var H=document.createElement('div');H.id='hold';H.innerHTML='<img src="hala-logo.png" alt="هلا ظفرة"><div class="ln"></div><div class="tg">زُر الظفرة مرة… وابقَ قريبًا منها طوال العام</div><svg class="dn" viewBox="0 0 1600 220" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 C300 40 520 150 820 90 S1350 30 1600 100 V220 H0Z" fill="#efd9b4"/><path d="M0 150 C350 95 650 180 950 135 S1400 95 1600 130 V220 H0Z" fill="#0b4a3c"/></svg><div class="ft">فريق <b>MK Impact</b>   |   مسار المجتمع، هاكاثون تطوير</div>';document.body.append(P,H);var TY=document.createElement('div');TY.id='ty';TY.innerHTML='<img class="lg" src="hala-logo.png" alt="هلا ظفرة"><h1>شكرًا لكم</h1><div class="en">Thank you</div><div class="sb">بو سالم… لا تشيل هم، تمرك له مشتري طول السنة</div><svg class="dn" viewBox="0 0 1600 220" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120 C300 40 520 150 820 90 S1350 30 1600 100 V220 H0Z" fill="#0b4a3c"/><path d="M0 150 C350 95 650 180 950 135 S1400 95 1600 130 V220 H0Z" fill="#efd9b4"/></svg><div class="qr"><img src="qr-try.svg" alt="">جرّب هلا ظفرة</div><div class="ft">فريق <b>MK Impact</b> | مسار المجتمع، هاكاثون تطوير</div>';TY.onclick=function(){TY.className='';H.className='v';closed=true;state()};document.body.append(TY);
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function btn(x,f,c){var b=el('button',c,x);b.onclick=function(e){e.stopPropagation();f()};return b}
if(!code)newCode();
// settings: order, speaker, seconds and script. Kept in this browser, sent to the phones.
function clean(a){if(!Array.isArray(a))return null;var seen={},o=[];a.forEach(function(x){if(x&&SCRIPT[x.id]&&!seen[x.id]){seen[x.id]=1;o.push({id:x.id,who:/^[mkb]$/.test(x.who)?x.who:'m',s:Math.min(120,Math.max(1,Math.round(+x.s)||10)),t:String(x.t||'').slice(0,60),l:(Array.isArray(x.l)?x.l:[]).map(String).slice(0,30),off:!!x.off})}});SCRIPT.forEach(function(x){if(!seen[x.id])o.push(copy(x))});return o.some(function(x){return !x.off})?o:null}
function copy(x){return JSON.parse(JSON.stringify(x))}
var SV=(function(t){var h=0;for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return String(h)})(JSON.stringify(SCRIPT)),cfg=(st.get('cfgv')==SV&&clean(st.get('cfg')))||SCRIPT.map(copy),cv='',sel=cfg[0].id;
function act(){return cfg.filter(function(x){return !x.off})}
function applyCfg(move){var s=JSON.stringify(act()),h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;cv=String(h);if(move)D.arrange(act().map(function(x){return x.id}))}
function save(move){st.set('cfg',cfg);st.set('cfgv',SV);applyCfg(move);sendCfg()}
async function sendCfg(only){if(!net)return;for(var id in ap){if(only&&id!=only)continue;try{net.send({t:'cfg',to:id,x:await LINK.seal(await key(id),{v:cv,a:act()})})}catch(e){}}}
function tot(){var n=act().reduce(function(a,x){return a+x.s},0),e=CF.querySelector('.tt');e.textContent='المجموع '+Math.floor(n/60)+':'+('0'+n%60).slice(-2)+' من 3:00';e.className='tt'+(n>170?' o':'')}
var WN={m:'معاذ',k:'كريم',b:'الاثنان'};
function row(){var ol=CF.querySelector('ol');ol.textContent='';var n=0;cfg.forEach(function(x,i){var li=el('li',(x.id==sel?'pick ':'')+(x.off?'x':''));if(!x.off)n++;li.append(el('b','',(x.off?'':n+'. ')+x.t),el('span','',WN[x.who]+' · '+x.s+' ث'));
  var mv=function(d){return function(){var j=i+d;if(j<0||j>=cfg.length)return;var t=cfg[i];cfg[i]=cfg[j];cfg[j]=t;sel=x.id;save(true);row()}};var u=btn('▲',mv(-1),'n'),w=btn('▼',mv(1),'n');u.setAttribute('aria-label','قدّم '+x.t);w.setAttribute('aria-label','أخّر '+x.t);li.append(u,w);li.onclick=function(){sel=x.id;row();form()};ol.append(li)});tot()}
function form(){var x=cfg.find(function(y){return y.id==sel}),f=CF.querySelector('form');f.textContent='';
 function fld(name,e,ev,fn){var l=el('label','',name);l.append(e);e.addEventListener(ev,function(){fn(e.value);save(false);row()});return l}
 var t=el('input');t.value=x.t;t.maxLength=60;var w=el('select');['m','k','b'].forEach(function(k){var o=el('option','',WN[k]);o.value=k;w.append(o)});w.value=x.who;var s=el('input');s.type='number';s.min=1;s.max=120;s.value=x.s;s.style.width='110px';var a=el('textarea');a.value=x.l.join('\n');
 var r=el('div','r');r.append(fld('العنوان',t,'input',function(v){x.t=v}),fld('من يتكلم',w,'change',function(v){x.who=v}),fld('الثواني',s,'input',function(v){x.s=Math.min(120,Math.max(1,Math.round(+v)||1))}));
 f.append(r,fld('السكريبت',a,'input',function(v){x.l=v.split('\n').map(function(q){return q.trim()}).filter(Boolean)}),el('small','','كل سطر جملة. السطر الذي يبدأ بـ # تنبيه لا يُقرأ. في سلايد الاثنين ابدأ السطر بـ «معاذ:» أو «كريم:».'));
 var h=btn(x.off?'إظهار السلايد':'إخفاء السلايد',function(){if(!x.off&&act().length<2)return;x.off=!x.off;save(true);row();form()},'n');h.type='button';var d=btn('رجوع هذا السلايد إلى الأصل',function(){var o=copy(SCRIPT[x.id]);Object.assign(x,o,{off:false});save(true);row();form()},'n');d.type='button';var g=el('div','r');g.append(h,d);f.append(g);f.onsubmit=function(e){e.preventDefault()}}
function settings(){P.className='';CF.className='v';CF.textContent='';var hd=el('header'),im=el('input');im.type='file';im.accept='.json';im.hidden=true;
 im.onchange=function(){im.files[0].text().then(function(q){var c=clean(JSON.parse(q));if(!c)throw 0;cfg=c;sel=cfg[0].id;save(true);row();form()}).catch(function(){alertBar('الملف غير صالح')});im.value=''};
 function alertBar(q){hd.querySelector('h2').textContent=q;setTimeout(function(){hd.querySelector('h2').textContent='الإعدادات'},3000)}
 hd.append(el('h2','','الإعدادات'),el('span','tt'),btn('حفظ نسخة',function(){var a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(cfg,null,1)],{type:'application/json'}));a.download='hala-script.json';a.click()},'n'),btn('فتح نسخة',function(){im.click()},'n'),im,btn('البروفات',hist,'n'),btn('تم',function(){CF.className='';show(true)}));CF.append(hd,el('ol'),el('form'));row();form()}

function hist(){var runs=st.get('runs')||[],o=CF.querySelector('ol'),f=CF.querySelector('form');if(!o)return;o.style.display='none';f.style.display='none';var old=CF.querySelector('.hs');if(old)old.remove();
 var w=el('div','hs');var top=el('div','r');top.append(el('b','',runs.length?'سجل البروفات ('+runs.length+')':'لا توجد بروفات مسجّلة بعد. في آخر سلايد اضغط «سجّل هذه البروفة» من الموبايل.'),btn('رجوع للسكريبت',function(){w.remove();o.style.display='';f.style.display=''},'n'));
 if(runs.length){var del=btn('مسح السجل',function(){if(confirmDel.v){st.set('runs',[]);hist()}else{confirmDel.v=1;del.textContent='اضغط مرة ثانية للمسح'}},'n');top.append(del)}w.append(top);confirmDel.v=0;
 var mm=function(ms){var q=Math.round(ms/1000);return Math.floor(q/60)+':'+('0'+q%60).slice(-2)};
 runs.forEach(function(r,j){var d=new Date(r.at),c=el('div','run'),h=el('div','rh'),tt=r.total/1000;
  h.append(el('b','','بروفة '+(runs.length-j)+' · '+d.toLocaleDateString('ar-EG',{weekday:'long'})+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)),el('span',tt>180?'bad':tt>170?'wn':'gd','المجموع '+mm(r.total)+' من 3:00'));c.append(h);
  var g=el('div','rg');r.sl.forEach(function(x,k){var a=Math.round(x.ms/1000),df=a-x.s;g.append(el('span','',(k+1)+'. '+x.t),el('span','',WN[x.who]),el('span','','المخطط '+x.s+' ث'),el('span',df>2?'bad':df<-2?'gd':'','الفعلي '+a+' ث'+(df?(' ('+(df>0?'+':'')+df+')'):'')))});c.append(g);w.append(c)});
 CF.append(w)}
var confirmDel={v:0};
function newCode(){code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);st.set('code',code)}
var base=location.href.split(/[?#]/)[0].replace(/[^/]*$/,'')+'remote.html';
function draw(){P.textContent='';var l=el('div'),q=el('div','q'),qr=qrcode(0,'M');qr.addData(base);qr.make();q.innerHTML=qr.createSvgTag({cellSize:6,margin:2,scalable:true});l.append(q,el('p','', 'امسحوا الرمز من الموبايل'));
 var r=el('div');r.append(el('h2','','ربط الموبايلات'),el('p','',up?'متصل بالإنترنت. اكتبوا هذا الكود في الموبايل:':'جارٍ الاتصال بالإنترنت…'),el('div','c',code));
 Object.keys(pend).forEach(function(id){var d=el('div','d');d.append(el('span','',NAMES[pend[id].who]+' يطلب التحكم'),btn('موافق',function(){accept(id)}),btn('رفض',function(){delete pend[id];draw()},'n'));r.append(d)});
 Object.keys(ap).forEach(function(id){var d=el('div','d');d.append(el('span','',NAMES[ap[id].who]+(ap[id].at>Date.now()-9000?(net&&net.direct(id)?' · متصل، ويكمل بدون إنترنت':' · متصل'):' · غير متصل الآن')),btn('إلغاء الربط',function(){delete ap[id];delete keys[id];if(pcs[id])pcs[id].close();delete pcs[id];st.set('ok',ap);draw()},'n'));r.append(d)});
 var w=el('div','row');
 if(D.state().started)w.append(btn('رجوع إلى العرض',function(){show(false)},'go'));
 else{w.append(btn('جاهزون',arm,'go'));}
 if(!D.state().started)w.append(btn('الإعدادات',settings,'n'));w.append(btn('كود جديد وإلغاء الكل',function(){ap={};pend={};keys={};Object.keys(pcs).forEach(function(i){pcs[i].close()});pcs={};st.set('ok',ap);newCode();join();draw()},'n'));
 r.append(w,el('p','','بعد «جاهزون» يظهر الشعار فقط، ويبدأ العرض من الموبايل. حرف P يفتح هذه الشاشة. كليك الماوس = التالي، والكليك اليمين = السابق.'));P.append(l,r)}
function show(v){P.className=v?'v':'';if(v)draw()}
function arm(){D.unlock();show(false);H.className='v';closed=true;state()}
function begin(){H.className='';TY.className='';acc={};lastI=0;lastT=Date.now();D.begin(0);state()}
H.onclick=begin;
// mouse: left click anywhere = next, right click = back. Works with no internet.
var lastC=0;addEventListener('click',function(e){if(P.className=='v'||CF.className=='v'||H.className=='v'||!D.state().started||!e.isTrusted)return;e.stopPropagation();e.preventDefault();var n=Date.now();if(n-lastC<500)return;lastC=n;D.next()},true);
addEventListener('contextmenu',function(e){if(P.className=='v'||CF.className=='v'||H.className=='v'||!D.state().started)return;var n=Date.now();if(n-lastC<500)return;lastC=n;D.go(D.state().i-1)});
var mvT;addEventListener('mousemove',function(){document.documentElement.style.cursor='';clearTimeout(mvT);mvT=setTimeout(function(){if(D.state().started&&P.className!='v')document.documentElement.style.cursor='none'},1500)});
D.onKeyFirst=function(e){if(CF.className=='v')return 'pass';if(P.className=='v'&&e.key!='p'&&e.key!='P'&&e.key!='ح')return 'pass';if(e.key=='p'||e.key=='P'||e.key=='ح'){show(P.className!='v');return true}if(P.className=='v')return true;if(H.className=='v'){if([' ','Enter','ArrowLeft','PageDown'].indexOf(e.key)>-1)begin();return true}return false};
async function accept(id){var p=pend[id];if(!p)return;delete pend[id];Object.keys(ap).forEach(function(o){if(ap[o].who==p.who){delete ap[o];delete keys[o];if(pcs[o])pcs[o].close();delete pcs[o]}});ap[id]={who:p.who,pub:p.pub,seq:0,at:Date.now()};st.set('ok',ap);await ok(id);draw()}
async function key(id){return keys[id]||(keys[id]=await LINK.shared(kp.prv,ap[id].pub))}
async function ok(id){net.send({t:'ok',to:id,pub:kp.pub});await sendCfg(id);state()}
async function state(){if(!net)return;var s=D.state();s.armed=closed;s.cv=cv;s.now=Date.now();for(var id in ap){try{net.send({t:'st',to:id,x:await LINK.seal(await key(id),s)})}catch(e){}}document.getElementById('nav').className=Object.keys(ap).some(function(i){return ap[i].at>Date.now()-9000})?'ph':''}
var acc={},lastI=-1,lastT=0;
function trk(){var s=D.state(),n=Date.now();if(!s.started){lastI=-1;return}if(s.i!==lastI){if(lastI>=0&&act()[lastI]){var k=act()[lastI].id;acc[k]=(acc[k]||0)+(n-lastT)}else acc={};lastI=s.i;lastT=n}}
function record(){var s=D.state(),n=Date.now();if(!s.started)return;var a=JSON.parse(JSON.stringify(acc));if(lastI>=0&&act()[lastI]){var k=act()[lastI].id;a[k]=(a[k]||0)+(n-lastT)}
 var runs=st.get('runs')||[];runs.unshift({at:n,total:s.total,sl:act().map(function(x){return {t:x.t,who:x.who,s:x.s,ms:a[x.id]||0}})});st.set('runs',runs.slice(0,30));
 D.stop();acc={};lastI=-1;closed=true;H.className='';P.className='';CF.className='';TY.className='v';state()}
D.onChange=function(){trk();state()};
async function msg(m){
 if(m.t=='hello'&&typeof m.id=='string'&&NAMES[m.who]&&m.pub&&typeof m.pub.x=='string'&&typeof m.pub.y=='string'){
  var a=ap[m.id];if(a&&a.pub.x==m.pub.x&&a.pub.y==m.pub.y&&a.who==m.who){a.at=Date.now();ok(m.id);if(P.className=='v')draw();return}
  if(a||closed&&P.className!='v'){net.send({t:'no',to:m.id});return} // no pop-ups over the show
  if(Object.keys(pend).length<4&&!pend[m.id]){pend[m.id]={who:m.who,pub:m.pub};draw()}net.send({t:'wait',to:m.id});return}
 if(m.t=='rtc'&&ap[m.id]){try{var o=await LINK.open(await key(m.id),m.x);if(pcs[m.id])pcs[m.id].close();var pc=pcs[m.id]=new RTCPeerConnection(LINK.ice),id=m.id,n0=net;pc.ondatachannel=function(e){n0.use(id,e.channel);setTimeout(function(){state();if(P.className=='v')draw()},400)};
   await pc.setRemoteDescription(o);await pc.setLocalDescription(await pc.createAnswer());net.send({t:'rtc',to:id,x:await LINK.seal(await key(id),await LINK.sdp(pc))})}catch(e){}return}
 if(m.t=='cmd'&&ap[m.id]){var c;try{c=await LINK.open(await key(m.id),m.x)}catch(e){return}var a=ap[m.id];a.at=Date.now();
  if(c.k=='ping')return;if(c.k=='cfg'){sendCfg(m.id);return}
  if(!(c.seq>a.seq))return;a.seq=c.seq;st.set('ok',ap);
  if(c.k=='go'&&Number.isInteger(c.to)&&D.state().started&&P.className!='v'){var gn=Date.now();if(c.to!=D.state().i&&Math.abs(c.to-D.state().i)==1&&D.state().slide>500&&gn-(msg.lastGo||0)>=3000){msg.lastGo=gn;D.go(c.to)}}
  else if(c.k=='start'&&(H.className=='v'||TY.className=='v'))begin();
  else if((c.k=='rec'||c.k=='ty')&&D.state().started){if(D.state().i<act().length-1||Date.now()-(msg.lastGo||0)<3000||D.state().slide<3000)return;record();return}
  else if(c.k=='reset'){D.stop();TY.className='';H.className='v';closed=true}
  else if(c.k=='vol'&&['ring','voice','demo'].indexOf(c.n)>-1&&c.v>=0&&c.v<=1)D.vol(c.n,c.v);
  state()}}
async function join(){if(net)net.end();up=0;var t=await LINK.room(code);net=LINK.connect(t,msg,function(n){up=n;if(P.className=='v')draw();if(n)state()})}
// hold sound and video in memory so a dropped connection cannot stop them
['vaudio','demoVid'].forEach(function(i){var e=document.getElementById(i);fetch(e.getAttribute('src')).then(function(r){return r.ok?r.blob():null}).then(function(b){if(b&&e.paused&&!D.state().started)e.src=URL.createObjectURL(b)}).catch(function(){})});
if('serviceWorker' in navigator)navigator.serviceWorker.register('live-sw.js').catch(function(){});
applyCfg(true);kp=await LINK.keys();draw();join();setInterval(function(){state();if(P.className=='v')draw()},2500);
})();
