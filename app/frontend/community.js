const producers = {
  'abu-saeed': {name:["Abu Saeed's farm",'مزرعة أبو سعيد'], place:['Liwa','ليوا'], trade:['Date grower','مزارع تمور'], image:'producer-abu-saeed.webp',
    story:['The family harvests Khalas dates and fresh rutab in Liwa. Meet them where they grow, or have the harvest delivered with Qafila.','تجني الأسرة تمر الخلاص والرطب الطازج في ليوا. تعرّف عليهم في المزرعة أو اطلب المحصول مع القافلة.']},
  'umm-salem': {name:["Umm Salem's kitchen",'مطبخ أم سالم'], place:['Madinat Zayed','مدينة زايد'], trade:['Productive family','أسرة منتجة'], image:'producer-umm-salem.webp',
    story:['A family kitchen making date paste and maamoul. Join a breakfast visit to learn about the local dishes behind the shop.','مطبخ أسري يُحضّر معجون التمر والمعمول. في زيارة الفطور تتعرّف على الأطباق المحلية وأهل المطبخ.']},
  'sadu-artisan': {name:['The Sadu artisan','حرفية السدو'], place:['Ghayathi','غياثي'], trade:['Sadu weaver','حرفية سدو'], image:'producer-sadu.webp',
    story:['Traditional patterns take shape thread by thread on the loom. Explore the handwoven cushions made in Ghayathi.','تتشكل الزخارف التقليدية خيطًا بخيط على النول. اكتشف الوسائد المنسوجة يدويًا في غياثي.']},
  honey: {name:['Al Dhafra Honey','عسل الظفرة'], place:["Al Sila’",'السلع'], trade:['Beekeepers','نحّالون'], image:'producer-honey.webp',
    story:['The Al Sila’ apiary harvests Sidr and Samar honey. Visit the hives to learn where the different flavours come from.','يحصد منحل السلع عسل السدر والسمر. في زيارة المنحل تكتشف مصدر النكهات المختلفة.']}
};
const productProducers={sidr:'honey',samar:'honey',khalas:'abu-saeed',rutab:'abu-saeed',paste:'umm-salem',maamoul:'umm-salem',sadu:'sadu-artisan'};
const certificateAsset='youth-certificate.webp';
const accountRoles=[
  ['visitor','Visitor','زائر'],
  ['family','Producer / family','منتج / أسرة'],
  ['maker','Artisan / product maker','حرفي أو صانع منتجات'],
  ['youth','Dhafra Youth volunteer','متطوّع من شباب الظفرة'],
  ['partner','Hospitality or tour operator','مضيف أو منظّم رحلات']
];
function producerFor(p){return p.producerId||productProducers[p.id];}
function producerAnchor(p) {
  const id=producerFor(p);
  return storeProducers()[id]? `<a class="producer-link" href="#producer-${id}">${htmlText(L2(p.by))} <span aria-hidden="true">↗</span></a>`:htmlText(L2(p.by));
}
function localityBadge(){
  return `<span class="locality-mark"><img src="${asset('made-in-dhafra.webp')}" alt="">${t('Made in Al Dhafra','صُنع في الظفرة')}</span>`;
}
function storeProducers(){
  const visible={};
  for(const item of P){
    const id=producerFor(item);
    if(!id||item.archived||visible[id])continue;
    const sample=producers[id];
    visible[id]=item.example&&sample?{...sample,example:true}:{
      name:item.by,place:item.place,trade:['Local producer','منتج محلي'],story:['',''],
      image:item.img||'made-in-dhafra.webp',example:false
    };
  }
  return visible;
}
function producerDirectory(){
  return `<section class="sec"><div class="row between wrapf"><h2 class="serif">${t('Meet the producers','تعرّف على منتجي الظفرة')}</h2>${localityBadge()}</div>
  <div class="producer-grid">${Object.entries(storeProducers()).map(([id,p])=>`<a class="producer-tile" href="#producer-${id}"><img src="${asset(p.image)}" alt="" loading="lazy"><div><strong>${htmlText(L2(p.name))}</strong><small>${htmlText(L2(p.trade))} · ${htmlText(L2(p.place))}</small></div></a>`).join('')}</div></section>`;
}
function producerPage(id){
  const p=storeProducers()[id];if(!p)return V.producers();
  const items=P.filter(item=>!item.archived&&producerFor(item)===id);
  const experience=p.example&&{honey:'apiary','abu-saeed':'farm','umm-salem':'kitchen'}[id];
  return `<section class="fade"><a class="hala-back" href="#producers">${t('All producers','كل المنتجين')}</a>
    <header class="producer-hero photo-header producer-${id}"><div>${localityBadge()}${p.example&&id==='honey'?`<span class="pill gold">${t('Marketplace partner','شريك المتجر')}</span>`:''}<h1 class="serif">${htmlText(L2(p.name))}</h1>
    <p class="producer-meta">${htmlText(L2(p.trade))} · ${htmlText(L2(p.place))}</p><p>${htmlText(L2(p.story))}</p>
    <div class="row wrapf"><a class="btn line" href="#store-qr" onclick="event.preventDefault();$('#store-qr').scrollIntoView({behavior:'smooth',block:'center'})">${t('Store QR code','رمز المتجر')}</a>${items[0]?.story?pb(items[0].story,'btn line'):''}${experience?`<button class="btn gold" onclick="book('${experience}')">${t('Book a visit','احجز زيارة')}</button>`:''}</div></div><img src="${asset(p.image)}" alt="${htmlText(L2(p.name))}"></header>
    <section class="sec"><h2 class="serif">${t('Their products','منتجاتهم')}</h2><div class="grid g3">${items.map(pCard).join('')}</div></section>
    ${storeQrPanel(id)}</section>`;
}
function sampleCertificate(){
  return `<figure class="card sample-certificate"><a href="${asset(certificateAsset)}" target="_blank" rel="noopener"><img src="${asset(certificateAsset)}" alt="${t('Sample Dhafra Youth participation certificate','نموذج شهادة مشاركة لشباب الظفرة')}" loading="lazy"></a><figcaption>${t('Sample participation certificate','نموذج شهادة مشاركة')}</figcaption></figure>`;
}
const dashboards={
  visitor:{title:['My visits','زياراتي'],image:'dashboard-oasis.webp',links:[
    ['experiences','compass','Explore experiences','استكشف التجارب'],['orders','package','Track my orders','تابع طلباتي'],['wallet','card','My points card','بطاقة نقاطي']]},
  family:{title:['My producer dashboard','لوحة المنتج'],image:'dashboard-family.webp',links:[
    ['producers','basket','My producer page','صفحة المنتج'],['qafila','truck','Qafila deliveries','توصيل القافلة'],['support','coins','Find producer support','دعم المنتجين']]},
  maker:{title:['My maker studio','لوحة الصانع'],image:'dashboard-loom.webp',links:[
    ['producer-sadu-artisan','compass','My craft profile','ملف الحرفة'],['seller','mic','Showcase my work','عرض أعمالي'],['support','coins','Prepare a support application','إعداد طلب الدعم']]},
  youth:{title:['My volunteer dashboard','لوحة المتطوّع'],image:'dashboard-volunteers.webp',links:[
    ['volunteer','users','My application','طلب التطوّع'],['talent','graduation','Talent profile example','نموذج ملف المواهب'],['youth','heart','Explore volunteer roles','أدوار التطوّع']]},
  partner:{title:['Trip operations','لوحة إدارة الرحلات'],image:'dashboard-hosting.webp',links:[
    ['experiences','calendar','Hosted experiences','التجارب والاستضافة'],['producers','users','Local producers','المنتجون المحليون'],['qafila','truck','Delivery information','معلومات التوصيل']]}
};
function dashboardSection(role,key,title,caption,content) {
  return `<section class="card dashboard-detail dashboard-detail-open" id="role-${role}-${key}">
    <header><h2 tabindex="-1">${L2(title)}</h2><p class="small muted">${htmlText(caption)}</p></header>
    <div class="dashboard-detail-body">${content}</div></section>`;
}
function dashboardRows(entries,empty){
  return entries.length?`<ul class="dashboard-records">${entries.map(([title,detail,value,href])=>`<li><div><strong>${href?`<a href="${href}">${htmlText(title)}</a>`:htmlText(title)}</strong><small>${htmlText(detail)}</small></div>${value?`<bdi>${htmlText(value)}</bdi>`:''}</li>`).join('')}</ul>`:`<p class="muted">${L2(empty)}</p>`;
}
function dashboardBookingRows(bookings){
  return bookings.slice().reverse().map(b=>[
    EXP.find(e=>e.id===b.id)?L2([EXP.find(e=>e.id===b.id).en,EXP.find(e=>e.id===b.id).ar]):t('Custom itinerary','خطة زيارة مخصّصة'),
    dstr(new Date(b.date))+' · '+b.time+' · '+guests(b.a,b.k),b.ref,'#experiences'
  ]);
}
function dashboardRoleDetails(role,u,items,receipt){
  const localOrders=S.orders.slice().reverse();
  const ownBookings=S.bookings;
  const section=(id,title,caption,content)=>dashboardSection(role,id,title,caption,content);
  const products=items.map(p=>[L2([p.en,p.ar]),L2(p.place),AED(p.price),'#p-'+p.id]);
  const noProducts=['Link your producer profile to see your products here.','اربط ملف المنتج بحسابك لعرض منتجاتك هنا.'];
  const ownOrders=localOrders.map(o=>{
    const place=(typeof pickupPlace==='function'?pickupPlace(o)?.label:null)||{farm:t('Abu Saeed’s farm, Liwa','مزرعة أبو سعيد، ليوا'),apiary:t('Al Dhafra Honey apiary, Al Sila','منحل عسل الظفرة، السلع')}[o.vp];
    const stage=o.events?.at(-1)?.stage;
    const ready=stage==='ready'?t('Ready for pickup','جاهز للاستلام'):stage==='picked_up'?t('Picked up','تم الاستلام'):stage==='delivered'?t('Delivered','تم التوصيل'):t('Expected','متوقّع');
    const method=place||(o.ship==='hotel'?t('Partner hotel','فندق شريك'):o.ship==='farm'?t('Pickup during visit','الاستلام أثناء الزيارة'):t('Qafila delivery','التوصيل بالقافلة'));
    return [o.ref,[ready,method,o.eta?dstr(new Date(o.eta)):''].filter(Boolean).join(' · '),AED(o.tot),'#orders'];
  });
  const noBookings=['No bookings in this account yet.','لا توجد حجوزات في هذا الحساب بعد.'];
  const noOrders=['No orders in this account yet.','لا توجد طلبات في هذا الحساب بعد.'];
  if(role==='visitor'){
    return section('bookings',['Visit bookings','حجوزات الزيارة'],t('Dates, guests and reference numbers','المواعيد وعدد الضيوف وأرقام الحجز'),dashboardRows(dashboardBookingRows(ownBookings),noBookings))+
      section('orders',['Orders and delivery','الطلبات والتوصيل'],t('Order totals and estimated arrival','إجمالي الطلبات وموعد الوصول المتوقع'),dashboardRows(ownOrders,noOrders))+
      section('wallet',['Points statement','رصيد النقاط'],t('Available points and contributions','النقاط المتاحة والمساهمات'),dashboardRows([
        [t('Available balance','الرصيد المتاح'),t('Redeem points from your card','يمكنك استخدام النقاط من بطاقتك'),N(S.pts),'#wallet'],
        [t('Donated points','النقاط المتبرّع بها'),t('Contributions to Dhafra Youth','مساهمات لصندوق شباب الظفرة'),N(S.don),'#wallet']
      ],[]));
  }
  if(role==='family'||role==='maker'){
    const matching=localOrders.flatMap(o=>{
      const lines=o.items.filter(([id])=>items.some(p=>p.id===id));
      if(!lines.length)return [];
      return [[o.ref,lines.map(([id,quantity])=>`${quantity} × ${L2([prod(id).en,prod(id).ar])}`).join(' · '),
        dstr(new Date(o.eta)),'#orders']];
    });
    const hostedIds={honey:['apiary'],'abu-saeed':['farm'],'umm-salem':['kitchen']}[u?.org]||[];
    const hosted=EXP.filter(e=>hostedIds.includes(e.id)).map(e=>[L2([e.en,e.ar]),e.times.join(' · '),AED(e.price),'#experiences']);
    return section('catalogue',role==='maker'?['Portfolio and products','الأعمال والمنتجات']:['Product catalogue','دليل المنتجات'],
      t('Products, prices and listing links','المنتجات والأسعار وروابط العرض'),dashboardRows(products,noProducts))+
      section('fulfillment',['Order preparation','تجهيز الطلبات'],t('Orders in this account containing your products','طلبات هذا الحساب التي تتضمّن منتجاتك'),

        dashboardRows(matching,['No matching orders in this account.','لا توجد طلبات مطابقة في هذا الحساب حاليًا.']))+
      section('hosting',['Hosting and visits','الاستضافة والزيارات'],t('Listed experiences and bookings in this account','التجارب المدرجة وحجوزات هذا الحساب'),
        dashboardRows(hosted,['No hosting experiences are linked to this producer.','لا توجد تجارب استضافة مرتبطة بهذا المنتج.'])+
        dashboardRows(dashboardBookingRows(ownBookings.filter(b=>hostedIds.includes(b.id))),noBookings));
  }
  if(role==='youth'){
    const profile=roleDashboardData?.application;
    const tasks=roleDashboardData?.tasks||[];
    const status=receipt?.guardian_consent_status==='pending'?t('Waiting for guardian approval','بانتظار موافقة وليّ الأمر'):
      receipt?.status==='approved'?t('Approved','معتمد'):receipt?.offline?t('Saved locally','حُفظ على هذا الجهاز'):t('Submitted for review','أُرسل للمراجعة');
    const taskRows=tasks.map(task=>{
      const title=task.type==='collection'?t('Collect an order','استلام طلب'):
        task.type==='producer-visit'?t('Support a local producer','مساندة منتج محلي'):task.type;
      const details=[task.name_ar&&L2([task.name_en,task.name_ar]),task.scheduled_for&&dstr(new Date(task.scheduled_for)),task.ref].filter(Boolean);
      return [title,details.join(' · '),task.hours?t('Recorded hours: ','الساعات المسجّلة: ')+N(task.hours):t('Scheduled','مجدولة'),task.ref?'#orders':null];
    });
    return section('tasks',['Volunteer assignments','مهام التطوّع'],t('Assigned activities, locations and recorded hours','المهام المسندة ومواقعها والساعات المسجّلة'),
      dashboardRows(taskRows,['No volunteer assignments yet.','لا توجد مهام تطوّعية مسندة بعد.']))+
      section('pickup',['Orders to collect','الطلبات والاستلام'],t('Pickup location, date and order status','مكان الاستلام والموعد وحالة الطلب'),dashboardRows(ownOrders,noOrders))+
      section('application',['Application and hours','طلب التطوّع والساعات'],t('Application status and certificate','حالة الطلب وشهادة المشاركة'),
        dashboardRows(receipt?[[receipt.ref,status,profile?N(profile.hours)+' '+t('hours','ساعات'):'','#volunteer']]:[],['No volunteer application yet.','لا يوجد طلب تطوّع بعد.'])+
        (receipt?.id?`<button class="btn line sm" data-volunteer-profile="${htmlText(receipt.id)}" onclick="openVolunteerProfile(this.dataset.volunteerProfile)">${t('View profile and certificate','عرض الملف والشهادة')}</button>`:''));
  }
  const available=EXP.filter(e=>u?.org==='arabiers'?e.id==='desert':u?.org==='honey'?e.id==='apiary':!u?.done);
  const hosted=roleDashboardData?.bookings||[];
  return section('records',['Hosted bookings','حجوزات الرحلات'],t('Guest counts, arrival times and booking values','أعداد الضيوف ومواعيد الوصول وقيمة الحجوزات'),
    dashboardRows(hosted.map(b=>{
      const experience=EXP.find(e=>e.id===b.experience_id);
      const title=experience?L2([experience.en,experience.ar]):b.ref;
      const state=b.status==='confirmed'?t('Confirmed','مؤكّد'):b.status;
      return [title,[dstr(new Date(b.date)),b.time,guests(b.adults,b.children),state,b.ref].join(' · '),AED(b.total_aed),null];
    }),['No hosted bookings yet.','لا توجد حجوزات رحلات بعد.']))+
    section('experiences',['Experience schedule','جدول التجارب'],t('Published times and prices per adult','المواعيد المنشورة والسعر للبالغ'),
      dashboardRows(available.map(e=>[L2([e.en,e.ar]),e.times.join(' · '),AED(e.price),'#experiences']),['No experiences linked yet.','لا توجد تجارب مرتبطة بعد.']));

}

function jumpRoleSection(event,id){
  event.preventDefault();
  const section=$('#role-'+id);
  section?.scrollIntoView({block:'start'});
  section?.querySelector('h2')?.focus({preventScroll:true});
}
function dashboardPage(){
  const u=S.user;
  if(u?.role==='admin')return sellerReviewPage();
  const role=u?.done&&dashboards[u.role]?u.role:store.get('dashboardRole','visitor');
  if(['family','maker'].includes(role)&&u?.done)return sellerWorkspace();
  const view=dashboards[role]||dashboards.visitor;
  const producer=producers[u?.org];
  const localReceipt=store.get('volunteerReceipt',null);
  const receipt=roleDashboardData?.application||(localReceipt?.owner===u?.id?localReceipt:null);
  const items=producer?P.filter(p=>producerFor(p)===u.org):[];
  const selected=view===dashboards[role]?role:'visitor';
  const roleContent={
    visitor:()=>halaVisitGuide()+`<div class="dashboard-metrics"><a class="card" href="#orders"><strong>${S.orders.length}</strong>${t('Orders','الطلبات')}</a><a class="card" href="#experiences"><strong>${S.bookings.length}</strong>${t('Bookings','الحجوزات')}</a><a class="card" href="#wallet"><strong>${N(S.pts)}</strong>${t('Points','النقاط')}</a></div>`,
    family:()=>items.length?`<section class="card dashboard-feature"><h2>${L2(producer.name)}</h2><p>${t('Products in your catalogue','منتجاتك في دليل المنتجات')} · ${items.length}</p><a class="btn line" href="#producer-${u.org}">${t('View producer profile','عرض ملف المنتج')}</a></section>`:`<section class="card dashboard-feature"><h2>${t('Your catalogue and deliveries','دليل منتجاتك وخيارات التوصيل')}</h2><p>${t('Connect your producer profile in your account to see its catalogue here.','اربط ملف المنتج بحسابك ليظهر دليل المنتجات هنا.')}</p></section>`,
    maker:()=>`<section class="card dashboard-feature"><h2>${t('Your craft portfolio','معرض أعمالك')}</h2><p>${t('Show your process, tell the story behind each piece and prepare your next collection.','اعرض مراحل عملك، واروِ قصة كل قطعة، وأعِدّ مجموعتك المقبلة.')}</p><a class="btn line" href="#p-${items[0]?.id||'sadu'}">${items.length?t('View my listing','اعرض منتجي'):t('See a craft listing','عرض نموذج لمنتج حرفي')}</a></section>`,
    youth:()=>`<div class="dashboard-metrics">
      <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'youth-tasks')"><strong>${N(roleDashboardData?.tasks?.filter(task=>!task.hours).length||0)}</strong>${t('Scheduled assignments','مهام مجدولة')}</a>
      <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'youth-pickup')"><strong>${N(S.orders.filter(o=>o.events?.at(-1)?.stage==='ready').length)}</strong>${t('Ready to collect','طلبات جاهزة للاستلام')}</a>
      <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'youth-application')"><strong>${N(roleDashboardData?.application?.hours||0)}</strong>${t('Recorded hours','ساعات مسجّلة')}</a></div>`,
    partner:()=>{
      const bookings=roleDashboardData?.bookings||[];
      const upcoming=bookings.filter(b=>b.status==='confirmed'&&b.date>=new Date().toISOString().slice(0,10));
      return `<div class="dashboard-metrics">
        <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'partner-records')"><strong>${N(upcoming.length)}</strong>${t('Upcoming bookings','حجوزات قادمة')}</a>
        <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'partner-records')"><strong>${N(upcoming.reduce((sum,b)=>sum+b.adults+b.children,0))}</strong>${t('Expected guests','ضيوف متوقّعون')}</a>
        <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'partner-records')"><strong>${AED(upcoming.reduce((sum,b)=>sum+b.total_aed,0))}</strong>${t('Upcoming booking value','قيمة الحجوزات القادمة')}</a>
        <a class="card" href="#dashboard" onclick="jumpRoleSection(event,'partner-records')"><strong>${AED(upcoming.reduce((sum,b)=>sum+(b.commission_aed??b.total_aed*.05),0))}</strong>${t('Partner commission · 5%','عمولة الشريك · 5%')}</a></div>`;
    }
  };
  return `<section class="dashboard fade dashboard-${selected}"><header class="dashboard-hero photo-header"><div><h1 class="serif">${L2(view.title)}</h1><p>${u?.done?htmlText(u.name):t('Choose a dashboard to explore','اختر اللوحة التي تودّ استكشافها')}</p>
    ${u?.done?`<a class="btn line" href="#profile">${t('Edit my profile','تعديل ملفي الشخصي')}</a>`:`<a class="btn gold" href="#login">${t('Sign in','سجّل الدخول')}</a>`}</div><img src="${asset(view.image)}" alt=""></header>
    ${u?.done?'':`<div class="chips dashboard-modes">${accountRoles.map(r=>`<button class="chip ${selected===r[0]?'on':''}" aria-pressed="${selected===r[0]}" onclick="store.set('dashboardRole','${r[0]}');go(1)">${t(r[1],r[2])}</button>`).join('')}</div>`}
    ${u?.via==='demo'?`<div class="row between wrapf"><span class="pill gold">${t('Sample data','بيانات تجريبية')}</span><button class="btn sm line" onclick="signOut('#login')">${t('Switch demo role','تبديل الدور التجريبي')}</button></div>`:''}
    ${roleContent[selected]()}
    ${['family','maker','youth','partner'].includes(selected)?dashboardFundingGuide(selected):''}
    <div class="dashboard-details">${dashboardRoleDetails(selected,u,items,receipt)}</div>
    <div class="dashboard-links">${view.links.map(([route,icon,en,ar])=>`<a class="card" href="#${producer&&((route==='producers'&&selected==='family')||(route==='producer-sadu-artisan'&&selected==='maker'))?'producer-'+u.org:route}"><span class="ico">${I(icon)}</span><b>${t(en,ar)}</b><span aria-hidden="true">↗</span></a>`).join('')}</div>${u?.done?`<button class="btn line dashboard-signout" onclick="signOut()">${t('Sign out','تسجيل الخروج')}</button>`:''}</section>`;
}
function installCommunityRoutes(){
  V.producers=()=>producerDirectory();
  V.dashboard=dashboardPage;
  V.family=dashboardPage;
  V.partner=dashboardPage;
}
