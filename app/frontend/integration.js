const actionLocks = new Set();
const pendingKeys = new Map();
let sessionReady;
let serverUser = false;
let storeDemoMode = false;
let roleDashboardData=null;


function htmlText(value) {
  return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function showRequestError(error) {
  const labels={
    POINTS:t('Check your available points and try again.','راجع رصيد نقاطك وحاول مرة أخرى.'),
    VALIDATION:t('Check the information you entered and try again.','راجع المعلومات التي أدخلتها وحاول مرة أخرى.'),
    OUT_OF_STOCK:t('An item is no longer available in that quantity.','أحد المنتجات لم يعد متاحًا بالكمية المطلوبة.'),
    SIGN_IN:t('Your saved session has ended. Open Sign in to restore your account, or book as a guest.','انتهت جلسة حسابك. افتح صفحة الدخول لاستعادة حسابك، أو احجز كزائر.'),
    RATE_LIMIT:t('Wait a minute and try again.','انتظر دقيقة وحاول مرة أخرى.'),
    DEMO_READ_ONLY:t('The original products are read-only in the demo. Add a product to try editing.','المنتجات الأصلية للقراءة فقط في النسخة التجريبية. أضف منتجًا لتجربة التعديل.'),
    DEMO_STORES_ONLY:t('Judge demo accounts can order from the demo stores only, so real sellers are not disturbed.','حسابات الحكام التجريبية تطلب من المتاجر التجريبية فقط حتى لا تصل طلبات تجريبية للبائعين الحقيقيين.'),
    BAD_CREDENTIALS:t('Wrong email or password','البريد الإلكتروني أو كلمة المرور غير صحيحة'),
    ACCOUNT_UNAVAILABLE:t('This account could not be created.','تعذّر إنشاء هذا الحساب.'),
    BAD_CODE:t('The verification code is wrong or expired.','رمز التحقق غير صحيح أو منتهي الصلاحية.'),
    CASH_QAFILA_ONLY:t('Sign in with email and choose cash with the Thursday Qafila.','سجّل الدخول بالبريد واختر الدفع نقدًا مع قافلة الخميس.'),
    DEMO_DISABLED:t('Demo operations are disabled on this server.','العمليات التجريبية معطّلة على هذا الخادم.')
  };
  toast(labels[error?.code]||t('The request could not be completed. Try again.','تعذّر إكمال الطلب. حاول مرة أخرى.'));
}
async function once(key, work) {
  if(actionLocks.has(key)) return;
  actionLocks.add(key);
  try {return await work();}
  catch(error){showRequestError(error);}
  finally{actionLocks.delete(key);}
}
async function ensureSession() {
  if(serverUser) return true;
  if(!sessionReady) sessionReady=api('/auth/session',{method:'POST'}).then(result=>{
    if(result) {serverUser=true;syncAccount(result);}
    return serverUser;
  }).finally(()=>{sessionReady=null;});
  return sessionReady;
}
async function write(path, body, withSession=true) {
  if(withSession && !await ensureSession()) return null;
  const fingerprint=body.request_id||path+JSON.stringify(body);
  let request_id=body.request_id||pendingKeys.get(fingerprint);
  if(!request_id){request_id=crypto.randomUUID();pendingKeys.set(fingerprint,request_id);}
  const send=()=>api(path,{method:'POST',body:{...body,request_id}});
  let response;
  try {response=await send();}
  catch(error){
    if(!withSession||error.status!==401)throw error;
    serverUser=false;
    if(S.user?.id)invalidateServerSession();
    if(!await ensureSession())return null;
    try {response=await send();}
    catch(retry){
      if(path!=='/bookings'||retry.status!==401)throw retry;
      serverUser=false;
      return null;
    }
  }
  if(response) pendingKeys.delete(fingerprint);
  return response;
}
function toOrder(o) {
  return {ref:o.ref,items:o.items.map(item=>[item.id,item.quantity]),tot:+o.total,cold:o.chilled,ship:o.ship,
    pay:o.pay_method,disc:o.points_used/100,visit:o.visit_date||'',vp:o.pickup_place,at:Date.parse(o.created_at),eta:o.eta,
    server:true,events:o.events||[{stage:'placed'},...(o.pay_method==='cash'?[]:[{stage:'paid'}])],expected:o.expected};
}
function toBooking(b) {
  return {id:b.experience_id||'custom',plan:b.custom_plan?.rows.map(row=>row.id),date:b.date,time:b.time,a:b.adults,k:b.children,pick:b.pickup,ref:b.ref,server:true};
}
function syncAccount(response) {
  const u=response.user;
  S.pts=response.balance;
  S.last=u.last_visit?Date.parse(u.last_visit):0;
  if(u.via!=='guest') S.user={id:u.id,demo:u.demo,via:u.via,name:u.name,role:u.role,org:u.org,done:u.done,ints:u.interests,
    from:u.visit_from||'',to:u.visit_to||'',group:u.group_type||'solo',area:u.area||'',adults:u.adults,children:u.children};
  save();
}
const planPayload=()=>({acts:PB.acts,date:PB.date,length:PB.len,adults:PB.a,children:PB.k,budget:PB.budget,lang:LANG});

function invalidateServerSession(){
  serverUser=false;
  sellerState={};
  mergeCatalogue([]);
  if(S.user?.id){
    delete S.user.id;
    S.user.done=false;
  }
  S.orders=S.orders.filter(order=>!order.server);
  S.bookings=S.bookings.filter(booking=>!booking.server);
  S.pts=3250;S.don=0;S.last=0;
  save();chrome();
}
function mergeCatalogue(products, demoMode) {
  if(typeof demoMode==='boolean'){
    storeDemoMode=demoMode;
    for(let i=P.length-1;i>=0;i--)if(!products.some(p=>p.id===P[i].id))P.splice(i,1);
  }
  for(let i=P.length-1;i>=0;i--)if(P[i].managed&&!products.some(p=>p.id===P[i].id)) P.splice(i,1);
  for(const p of products) {
    const old=prod(p.id);
    const next={id:p.id,example:p.example,archived:p.archived,demoAdded:Boolean(p.demo_added),managed:Boolean(p.managed),producerId:p.producer_id,en:p.name_en,ar:p.name_ar,d:[p.desc_en,p.desc_ar],price:+p.price_aed,ty:p.producer_type,
      by:[p.producer_name_en,p.producer_name_ar],place:old?.place||[p.area,p.area],since:String(p.since||''),cat:p.category,
      cold:p.chilled,season:p.in_season,elder:p.producer_type==='elder',family:p.producer_type==='family',
      partner:p.producer_type==='partner',img:catalogAsset(p.image_url,'made-in-dhafra.webp'),
      story:catalogAsset(p.story_audio_url,null)};
    if(old) Object.assign(old,next); else P.push(next);
    if(p.archived)delete S.cart[p.id];
  }
}
async function refreshRemote(recoverDemo=true) {
  if(!API_BASE) return;
  const safely=promise=>promise.catch(()=>null);
  const requestedUserId=S.user?.id;
  let expired=false;
  const checkAccount=api('/me').catch(error=>{expired=error.status===401;return null;});
  const [products,experiences,account]=await Promise.all([safely(api('/products')),safely(api('/experiences')),checkAccount]);
  if(S.user?.id!==requestedUserId)return;
  const showingSeller=S.user?.done&&['family','maker'].includes(S.user.role)&&['#dashboard','#login','#family'].includes(location.hash);
  if(recoverDemo&&!showingSeller&&expired&&S.user?.via==='demo'&&location.hash==='#dashboard'){
    const result=await safely(api('/auth/demo',{method:'POST',body:{lang:LANG,role:S.user.role}}));
    if(result?.user&&S.user?.id===requestedUserId){syncDemoWorkspace(result);return refreshRemote(false);}
  }
  if(!showingSeller&&expired&&requestedUserId&&S.user?.id===requestedUserId&&!serverUser){
    invalidateServerSession();
    if(location.hash==='#login')go(1);
  }
  if(products) mergeCatalogue(products.products,products.demo_mode);
  if(experiences) for(const e of experiences.experiences){
    const old=EXP.find(x=>x.id===e.id);
    if(old) Object.assign(old,{en:e.title_en,ar:e.title_ar,price:+e.price_adult,kid:+e.price_child,times:e.times,inc:e.includes});
  }
  if(account) {
    serverUser=true; syncAccount(account);
    const roleDetails=['youth','partner'].includes(account.user.role)?safely(api('/dashboards/role')):null;
    const [orders,bookings,points,roleData]=await Promise.all([safely(api('/orders/mine')),safely(api('/bookings/mine')),safely(api('/points/balance')),roleDetails]);
    if(S.user?.id!==account.user.id&&account.user.via!=='guest')return;
    if(S.user?.id&&account.user.via==='guest')return;
    roleDashboardData=roleData;
    if(orders) S.orders=[...S.orders.filter(o=>!o.server),...orders.orders.map(toOrder)];
    if(bookings) S.bookings=[...S.bookings.filter(b=>!b.server),...bookings.bookings.map(toBooking)];
    if(points) {S.pts=points.balance;S.don=points.donated;}
    save();chrome();
  }
  if(!$('#sheet').classList.contains('on')&&!$('#cart').classList.contains('on')&&!['#login','#profile','#support','#volunteer'].includes(location.hash)) go(1);
}
function signOut(next='#home'){return once('auth',async()=>{
  await api('/auth/logout',{method:'POST'});
  setDemoSessionToken(null);
  roleDashboardData=null;
  serverUser=false;
  sellerState={};
  currentFunding=null;supportAnswers={};dashboardFundingSessions.clear();
  try {sessionStorage.removeItem('halaFunding');} catch {}
  S.user=null;S.pts=3250;S.don=0;S.last=0;
  S.bookings=S.bookings.filter(b=>!b.server);S.orders=S.orders.filter(o=>!o.server);
  for(let i=P.length-1;i>=0;i--)if(P[i].managed)P.splice(i,1);
  store.set('volunteerReceipt',null);save();chrome();location.hash=next;
});}

function catalogAsset(path,fallback) {
  return typeof path==='string'&&/^assets\/[a-z0-9-]+\.(webp|png|mp3)$/i.test(path)?path.slice(7):fallback;
}
function realOrderProgress(order) {
  const stages=order.ship==='farm'?['placed','paid','packing','ready','picked_up']:['placed','packing','collected','on_qafila','delivered'];
  return Math.max(0,...(order.events||[]).map(event=>event.stage==='ready'&&order.ship!=='farm'?1:stages.indexOf(event.stage)));
}

/* Back from Stripe Checkout: ask the server to check the payment with Stripe, then show the order. */
async function finishStripeReturn() {
  const params=new URLSearchParams(location.search);
  const session=params.get('stripe_session'), cancelled=params.get('stripe_cancelled');
  if(!session&&!cancelled)return;
  history.replaceState(null,'',location.pathname+location.hash);
  if(cancelled){toast(t('Payment cancelled. Your order is saved; you can pay cash on delivery.','أُلغي الدفع. طلبك محفوظ، ويمكنك الدفع عند الاستلام.'));return;}
  try {
    const result=await write('/payments/stripe/confirm',{session_id:session});
    if(result?.paid) paidAnimation(result.ref);
    else toast(t('The payment is not confirmed yet.','لم يتأكد الدفع بعد.'));
  } catch(error) {showRequestError(error);}
  await refreshRemote();
  location.hash='#orders';
}
/* Payment confirmed by Stripe: the Qafila van drives in, stops, and a "Payment received" badge appears. */
function paidAnimation(ref) {
  document.getElementById('paid-anim')?.remove();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box=document.createElement('div');
  box.id='paid-anim';box.setAttribute('role','alert');
  box.innerHTML=`<style>
#paid-anim{position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:rgba(7,46,37,.55);animation:pa-fade .3s ease-out}
#paid-anim .pa-card{width:min(420px,90vw);background:#fbf6ec;border-radius:26px;padding:26px 22px 22px;text-align:center;box-shadow:0 24px 60px -12px rgba(0,0,0,.45);overflow:hidden}
#paid-anim .pa-road{position:relative;height:96px;border-bottom:4px dashed #e8dcc6;margin-bottom:18px}
#paid-anim .pa-van{position:absolute;bottom:2px;inset-inline-start:50%;width:150px;margin-inline-start:-75px;animation:pa-drive 1.4s cubic-bezier(.2,.8,.25,1) both}
#paid-anim .pa-van svg{display:block;width:100%;height:auto}
#paid-anim .pa-wheel{transform-box:fill-box;transform-origin:center;animation:pa-spin .35s linear 4}
#paid-anim .pa-ok{display:inline-flex;align-items:center;gap:8px;background:#0E5E4B;color:#fff;font-weight:800;font-size:20px;border-radius:999px;padding:10px 22px;opacity:0;transform:scale(.6);animation:pa-pop .45s 1.35s cubic-bezier(.3,1.6,.5,1) forwards}
#paid-anim .pa-ref{margin-top:10px;color:#66736e;font-size:14px;opacity:0;animation:pa-fade .4s 1.6s forwards}
#paid-anim button{margin-top:16px;border:0;border-radius:999px;background:#E9A23B;color:#072e25;font-weight:800;padding:10px 26px;font-size:15px;opacity:0;animation:pa-fade .4s 1.7s forwards}
@keyframes pa-drive{from{transform:translateX(-120vw)}to{transform:none}}
@keyframes pa-spin{to{transform:rotate(360deg)}}
@keyframes pa-pop{to{opacity:1;transform:scale(1)}}
@keyframes pa-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){#paid-anim *{animation-duration:.01s!important;animation-delay:0s!important}}
</style><div class="pa-card"><div class="pa-road"><div class="pa-van" aria-hidden="true"><svg viewBox="0 0 150 80">
<rect x="4" y="14" width="92" height="46" rx="8" fill="#0E5E4B"/><rect x="4" y="44" width="92" height="6" fill="#E9A23B"/>
<text x="50" y="38" text-anchor="middle" font-size="15" font-weight="800" fill="#fbf6ec" font-family="inherit">${t('Qafila','القافلة')}</text>
<path d="M96 26h26l20 18v16H96z" fill="#0E5E4B"/><path d="M102 31h17l13 12h-30z" fill="#cfe9de"/>
<circle class="pa-wheel" cx="30" cy="62" r="11" fill="#18231f"/><circle cx="30" cy="62" r="4" fill="#ead9bb"/>
<circle class="pa-wheel" cx="118" cy="62" r="11" fill="#18231f"/><circle cx="118" cy="62" r="4" fill="#ead9bb"/></svg></div></div>
<div class="pa-ok">✓ ${t('Payment received','تم الدفع')}</div>
<div class="pa-ref">${t('Order','الطلب')} <bdi>${htmlText(ref)}</bdi></div>
<button type="button">${t('View my order','عرض طلبي')}</button></div>`;
  const close=()=>box.remove();
  box.querySelector('button').onclick=close;
  box.addEventListener('click',event=>{if(event.target===box)close();});
  document.body.append(box);
  if(reduce) box.querySelector('button').focus();
}

/* Where an order is picked up, with a map link: farm, apiary, the sample partner hotel, or the buyer's own hotel. */
function pickupPlace(order) {
  const vp=order?.vp; if(!vp||!['farm','hotel'].includes(order.ship))return null;
  const known={
    farm:[t('Abu Saeed’s farm, Liwa','مزرعة أبو سعيد، ليوا'),'Liwa, Al Dhafra'],
    apiary:[t('Al Dhafra Honey apiary, Al Sila','منحل عسل الظفرة، السلع'),"Al Sila', Al Dhafra"],
    sample_hotel:[t('Sample partner hotel, Mezaira’a, Liwa (sample)','فندق شريك تجريبي، مزيرعة، ليوا (تجريبي)'),"Mezaira'a, Liwa"]
  }[vp];
  const label=known?known[0]:t('Your hotel: ','فندقك: ')+String(vp);
  const query=known?known[1]:String(vp)+', Al Dhafra';
  return {label,map:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)};
}
function pickupPlaceHtml(order) {
  const place=pickupPlace(order); if(!place)return '';
  return `📍 ${htmlText(place.label)} · <a href="${place.map}" target="_blank" rel="noopener">${t('Map','الخريطة')}</a>`;
}
