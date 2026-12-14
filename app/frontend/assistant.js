const fundingQuestions=[
  {key:'who',label:['What kind of project do you have?','ما نوع مشروعك؟'],options:[
    ['family','Productive family','أسرة منتجة'],['farm','Farm owner','صاحب مزرعة'],['elder','Elderly seller','بائع كبير في السن'],['youth','Young entrepreneur','شاب صاحب مشروع'],['maker','Artisan or maker','حرفي أو صانع']]},
  {key:'need',label:['What support do you need?','ما نوع الدعم الذي تحتاجه؟'],options:[
    ['equip','Equipment','المعدات'],['cold','Cold storage','التخزين المبرد'],['pack','Packaging and branding','التغليف والعلامة التجارية'],['grow','Business growth','توسيع المشروع'],['training','Training or advice','تدريب أو استشارة'],['market','Access to sales outlets','منافذ بيع']]},
  {key:'stage',label:['What stage is your project at?','في أي مرحلة مشروعك؟'],options:[
    ['idea','Idea stage','مجرد فكرة'],['home','Selling from home','أبيع من البيت'],['shop','Registered business','مشروع مسجّل']]},
  {key:'emirati',label:['Are you a UAE national?','هل أنت مواطن إماراتي؟'],options:[
    [true,'Yes','نعم'],[false,'No','لا']]},
  {key:'area',label:['Where will you operate?','أين سيزاول مشروعك نشاطه؟'],options:[
    ['dhafra','Al Dhafra','الظفرة'],['abudhabi','Elsewhere in Abu Dhabi','مكان آخر في أبوظبي'],['other','Another emirate','إمارة أخرى']]},
  {key:'budget',label:['How much funding would you need?','ما المبلغ التقريبي للتمويل المطلوب؟'],options:[
    ['none','Advice only','استشارة فقط'],['small','Under AED 25,000','أقل من 25 ألف درهم'],['medium','AED 25,000–100,000','من 25 إلى 100 ألف درهم'],['large','Over AED 100,000','أكثر من 100 ألف درهم'],['unknown','Still estimating','لم أحدّد التكلفة بعد']]},
  {key:'readiness',label:['What have you prepared?','ما المستندات التي أعددتها؟'],options:[
    ['none','Starting from scratch','لم أُعِدّ المستندات بعد'],['plan','Business plan or quotes','خطة عمل أو عروض أسعار'],['records','Registration and financial records','تسجيل المشروع والسجلات المالية']]}
];
const chatActions={
  funding:['Check support options','افحص خيارات الدعم'],volunteer:['Register to volunteer','سجّل للتطوّع'],
  planner:['Build my visit plan','ابنِ خطة زيارتي'],qafila:['View Qafila delivery','عرض توصيل القافلة'],shop:['Browse local products','تصفّح المنتجات المحلية']
};
function readFundingSession(){
  try {return JSON.parse(sessionStorage.getItem('halaFunding')||'null');} catch {return null;}
}
let currentFunding=readFundingSession();
let chatHistory=[], supportAnswers=currentFunding?.answers||{}, chatVersion=0;
const profileLabels = answers=>fundingQuestions.map(q=>{
  const option=q.options.find(option=>option[0]===answers[q.key]);
  return option?t(option[1],option[2]):'';
});
function funding() {
  if(location.hash==='#support') go(1); else location.hash='#support';
}
function answerSupport(event) {
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  supportAnswers=Object.fromEntries(fundingQuestions.map(({key})=>[key,key==='emirati'?data.get(key)==='true':data.get(key)]));
  const output=$('#support-results');
  const answers={...supportAnswers};
  return once('support',async()=>{
    event.submitter.disabled=true;
    output.textContent=t('Checking programme indicators…','جارٍ فحص مؤشرات البرامج…');
    try {
      const result=await runFunding(answers);
      if(!output.isConnected)return;
      currentFunding={result,answers,lang:LANG};
      try {sessionStorage.setItem('halaFunding',JSON.stringify(currentFunding));} catch {}
      output.innerHTML=fundingCards(result);
      output.focus();
      output.scrollIntoView({behavior:'smooth',block:'start'});
    } catch(error) {
      if(output.isConnected) output.textContent=t('Could not check support. Try again.','تعذّر فحص الدعم. حاول مرة أخرى.');
      throw error;
    } finally {event.submitter.disabled=false;}
  });
}
async function runFunding(answers) {
  return await api('/funding/match',{method:'POST',body:{...answers,lang:LANG}})||offlineFunding(answers);
}
function offlineFunding(answers) {
  const reasons={
    kf:answers.emirati?t('You indicated UAE nationality. Check the requirements for your business stage.','ذكرت أنك مواطن إماراتي. تحقّق من متطلبات مرحلة مشروعك.'):t('The programme targets UAE nationals.','يستهدف البرنامج المواطنين الإماراتيين.'),
    edb:answers.who==='farm'?t('Agriculture is a priority sector.','الزراعة من القطاعات ذات الأولوية.'):t('The bank considers business registration and priority sectors.','يراجع المصرف تسجيل المشروع والقطاعات ذات الأولوية.'),
    adafsa:answers.who==='farm'?t('You identified as a farm owner.','عرّفت نفسك بصفتك صاحب مزرعة.'):t('The services focus on farms and livestock.','تركّز الخدمات على المزارع والثروة الحيوانية.'),
    innov:t('Training can help young entrepreneurs prepare for funding.','يساعد التدريب رواد الأعمال الشباب على الاستعداد للتمويل.')
  };
  const programmes=FUNDS.map(f=>{
    const gap=(f.k==='kf'||f.k==='innov')&&!answers.emirati;
    const score=gap?Math.min(30,f.fit(answers)):f.fit(answers);
    return {id:f.k,name:L2(f.n),description:L2(f.d),url:f.url,score,reason:reasons[f.k],
      next_step:f.k==='innov'?t('Ask the Youth Council for training dates and requirements.','اسأل مجلس الشباب عن مواعيد التدريب وشروطه.'):
        t('Check the programme requirements and list of documents on its official website.','راجِع شروط البرنامج والمستندات المطلوبة على الموقع الرسمي.'),
      status:gap?'criteria_gap':score>=60?'potential_match':'needs_review'};
  }).sort((a,b)=>b.score-a.score);
  return {programmes,disclaimer:t('Suggestions only; eligibility is decided by each programme','اقتراحات فقط؛ تحدّد كل جهة أهلية المتقدمين لبرنامجها.')};
}
const directFundingApplications={kf:'https://www.tamm.abudhabi/en/abu-dhabi-government-entities/khalifafundforenterprisedevelopment'};
function applicationLink(id){
  const url=directFundingApplications[id];
  return url
    ? `<a class="btn sm gold" href="${url}" target="_blank" rel="noopener">${t('Apply on TAMM','قدّم عبر تمّ')} ↗</a>`
    : `<span class="small muted">${t('Direct application link unconfirmed','لم يُتحقّق من رابط تقديم مباشر')}</span>`;
}
function fundingCards(result) {
  return `<div class="support-results-head"><h2 class="serif">${t('Your support options','خيارات الدعم المناسبة لك')}</h2><p>${htmlText(result.disclaimer)}</p></div>
    <div class="support-results-list">${result.programmes.map(p=>{
      const badge=p.status==='criteria_gap'?t('Check a requirement','تحقّق من أحد الشروط'):p.status==='potential_match'?t('Potential match','ترشيح مبدئي'):t('Needs review','يحتاج إلى مراجعة');
      return `<article class="card support-result"><div class="row between wrapf"><span class="pill ${p.status==='potential_match'?'mint':'gold'}">${badge}</span><strong>${p.score}/100</strong></div>
        <h3>${htmlText(p.name)}</h3><p>${htmlText(p.description)}</p><p><b>${t('Why it appeared','سبب الترشيح')}</b> ${htmlText(p.reason)}</p>
        <p><b>${t('Next step','الخطوة التالية')}</b> ${htmlText(p.next_step)}</p>
        ${FUNDS.some(f=>f.k===p.id)?`<div class="row wrapf">${applicationLink(p.id)}${fundingDownloadButton(p.id)}</div>`:''}</article>`;
    }).join('')}</div>
    <div class="row wrapf"><button type="button" class="btn line" onclick="copyFunding()">${t('Copy application checklist','انسخ قائمة تجهيز الطلب')}</button></div>`;
}
function fundingDownloadButton(id=''){
  const file='hala-application-plan'+(id?'-'+id:'')+'-en.pdf';
  const url=asset(file);
  return `<div class="row wrapf">
    <a class="btn line" href="${url}?download=1" download="${file}">${t('Download application plan (English PDF)','تنزيل خطة التقديم (PDF بالإنجليزية)')}</a>
    <button type="button" class="btn sm line" onclick="showFundingPlan('${id}')">${t('Read plan here','اقرأ الخطة هنا')}</button>
  </div>`;
}
function showFundingPlan(id){
  const programmes=id?FUNDS.filter(f=>f.k===id):FUNDS;
  openSheet(`<div class="in">
    <button class="x" type="button" aria-label="${t('Close','إغلاق')}" onclick="closeAll()">×</button>
    <article lang="en" dir="ltr">
      <h2 class="serif">Application plan</h2>
      ${programmes.map(programme=>`<section class="card" style="margin-block:12px;padding:16px">
        <h3>${htmlText(programme.n[0])}</h3>
        <p>${htmlText(programme.d[0])}</p>
        <ol>${programmePrep[programme.k].map(([step])=>`<li>${htmlText(step)}</li>`).join('')}</ol>
        ${directFundingApplications[programme.k]?`<a href="${directFundingApplications[programme.k]}" target="_blank" rel="noopener">Open applications on TAMM</a>`:'<p>Direct application link unconfirmed.</p>'}
      </section>`).join('')}
      <p class="small muted">Each programme decides applicant eligibility.</p>
    </article>
  </div>`);
}
async function copyFunding() {
  if(!currentFunding)return;
  const {result,answers}=currentFunding;
  const text=[t('Hala Dhafra support checklist','قائمة تجهيز طلب الدعم من هلا ظفرة'),profileLabels(answers).join(' · '),
    ...result.programmes.map(p=>p.name+'\n'+p.next_step+'\n'+(directFundingApplications[p.id]||t('Direct application link unconfirmed','لم يُتحقّق من رابط تقديم مباشر'))),result.disclaimer].join('\n\n');
  try {await navigator.clipboard.writeText(text);toast(t('Checklist copied','تم نسخ القائمة'));}
  catch {openSheet(`<div class="in"><button class="x" onclick="closeAll()">×</button><textarea class="hala-copy" readonly>${htmlText(text)}</textarea></div>`);$('.hala-copy').select();}
}
function supportPage() {
  return `<section class="hala-task fade"><header class="hala-task-head funding-header photo-header">
    <div><div class="kick">Hala AI</div>
    <h1 class="serif">${t('Support and funding','الدعم والتمويل')}</h1>
    <p>${t('Tell us about your project, budget and documents to see programme matches and open the application page.','أخبرنا عن مشروعك وميزانيتك والمستندات التي أعددتها لعرض البرامج المناسبة والانتقال إلى صفحة التقديم.')}</p></div><img src="${asset('funding-header.webp')}" alt="">
  </header><form class="card support-form" onsubmit="answerSupport(event)">
    ${fundingQuestions.map(q=>`<fieldset><legend>${L2(q.label)}</legend><div class="choice-grid">${q.options.map(o=>`<label>
      <input required type="radio" name="${q.key}" value="${o[0]}" ${supportAnswers[q.key]===o[0]?'checked':''}><span>${t(o[1],o[2])}</span>
    </label>`).join('')}</div></fieldset>`).join('')}
    <button class="btn gold" type="submit">${I('✨',18)} ${t('Check support options','افحص خيارات الدعم')}</button>
    ${fundingDownloadButton()}
  </form><div id="support-results" tabindex="-1" aria-live="polite">${currentFunding&&currentFunding.lang===LANG?fundingCards(currentFunding.result):''}</div></section>`;
}
const halaContexts={
  shop:{intro:['I can help you compare local products and find their producers.','يمكنني مساعدتك في مقارنة المنتجات المحلية والتعرّف على منتجيها.'],actions:['shop','qafila','planner']},
  experiences:{intro:['Tell me your interests or group size, or start a visit plan.','أخبرني باهتماماتك أو عدد ضيوفك، أو ابدأ بإعداد خطة للزيارة.'],actions:['planner','shop','qafila']},
  orders:{intro:['Check the status of your orders or learn how Qafila delivery works.','راجع حالة طلباتك أو تعرّف على طريقة التوصيل عبر القافلة.'],actions:['orders','qafila','shop']},
  qafila:{intro:['I can explain the delivery schedule and pick-up options.','يمكنني شرح مواعيد التوصيل وخيارات الاستلام.'],actions:['qafila','orders']},
  support:{intro:['Let’s check what support is relevant to your project and when to apply.','لنستعرض الدعم المناسب لمشروعك وما يلزمك قبل التقديم.'],actions:['funding','dashboard']},
  youth:{intro:['I can guide you to volunteer roles and the registration form.','يمكنني إرشادك إلى أدوار التطوّع ونموذج التسجيل.'],actions:['volunteer','dashboard']},
  dashboard:{intro:['I can help you understand your account, bookings or sales.','يمكنني مساعدتك في فهم حسابك وحجوزاتك ومبيعات متجرك.'],actions:['dashboard','sales','funding','orders']},
  home:{intro:['Start a visit plan, explore the store, or check support options.','ابدأ بإعداد خطة زيارة، أو تصفّح المتجر، أو افحص خيارات الدعم.'],actions:['planner','shop','funding','volunteer']}
};
Object.assign(chatActions,{orders:['Track orders','تتبّع الطلبات'],dashboard:['Go to dashboard','الانتقال إلى لوحة التحكم'],sales:['Explain my sales','اشرح مبيعاتي']});
function halaContext(){
  const route=location.hash.slice(1);
  const mapped=route.startsWith('p-')||route.startsWith('producer-')?'shop':
    route.startsWith('apply-')?'support':({basket:'shop',talent:'youth',volunteer:'youth',family:'dashboard',partner:'dashboard',profile:'dashboard',seller:'dashboard'})[route]||route;
  return halaContexts[mapped]||halaContexts.home;
}
function sellerChatReply(){
  if(S.user?.id&&['family','maker'].includes(S.user.role)&&sellerState.key===S.user.id+'|'+S.user.org&&sellerState.data){
    const {reading,orderComparison}=sellerSalesCopy(sellerState.data.sales);
    return [reading,orderComparison].filter(Boolean).join(' ');
  }
  return null;
}
function askHala() {
  chatVersion++;chatHistory=[];
  const context=halaContext();
  openSheet(`<div class="hala-chat"><header class="hala-chat-head">
    <div><h2>Hala AI</h2><p>${t('Your Al Dhafra assistant','مساعدك في الظفرة')}</p></div>
    <button class="x" onclick="closeAll()" aria-label="${t('Close','إغلاق')}">×</button>
  </header><div class="hala-robot-intro"><img src="${asset('hala-robot.webp')}" alt="${t('Hala, a 3D robot with falcon-inspired wings','هلا، روبوت ثلاثي الأبعاد بأجنحة مستوحاة من الصقر')}"><strong>${t('How can I help you?','كيف يمكنني مساعدتك؟')}</strong></div><div id="hc" class="hala-chat-log" role="log" aria-live="polite"></div>
  <div class="hala-chat-tools">
    ${context.actions.map(action=>`<button class="chip" onclick="chatAction('${action}')">${L2(chatActions[action])}</button>`).join('')}
  </div><form class="hala-chat-input" onsubmit="event.preventDefault();hAsk($('#hq').value)">
    <input id="hq" aria-label="${t('Your message','رسالتك')}" placeholder="${t('Ask about Al Dhafra…','اسأل عن الظفرة…')}" maxlength="600" required>
    <button class="btn gold" type="submit">${t('Send','إرسال')}</button>
  </form></div>`);
  chatMessage('assistant',L2(context.intro));
  $('#hq').focus();
}
function chatMessage(role,text) {
  const log=$('#hc');
  if(!log)return null;
  const el=document.createElement('div');
  el.className='hala-message '+(role==='user'?'hala-user':'hala-bot');
  el.textContent=text;log.append(el);log.scrollTop=log.scrollHeight;return el;
}
function chatAction(action) {
  if(action==='sales'){
    chatMessage('assistant',sellerChatReply()||t('Open the store dashboard with your producer account to review sales.','افتح لوحة المتجر بحساب المنتج للاطّلاع على المبيعات.'));
    if(!sellerChatReply()&&location.hash!=='#dashboard')chatAction('dashboard');
    return;
  }
  if(action==='funding'){closeAll();funding();return;}
  if(action==='planner'){planner();return;}
  closeAll();location.hash=({volunteer:'#volunteer',qafila:'#qafila',shop:'#shop',dashboard:'#dashboard',orders:'#orders'})[action]||'#home';
}
async function hAsk(value) {
  const q=value.trim().slice(0,600);
  if(!q||!$('#hc'))return;
  const version=chatVersion;
  const history=chatHistory.slice(-8);
  chatMessage('user',q);$('#hq').value='';
  if(/مبيعات|مبيعي|sales|revenue/i.test(q)&&['family','maker'].includes(S.user?.role)){chatAction('sales');return;}
  const pending=chatMessage('assistant','…');
  try {
    const result=await api('/ai/ask',{method:'POST',body:{question:q,lang:LANG,history}});
    if(version!==chatVersion||!pending?.isConnected||!$('#sheet').classList.contains('on'))return;
    const localAction=/support|fund|دعم|تمويل|أهلي/i.test(q)?'funding':/volunt|youth|شباب|تطوع|انضم/i.test(q)?'volunteer':
      /plan|weekend|رحل|خط|زيار/i.test(q)?'planner':/delivery|توصيل|قافل/i.test(q)?'qafila':/gift|هدي/i.test(q)?'shop':null;
    const action=result?.action||localAction;
    const reply=result?.reply||(action==='funding'?t('I’ll ask a few questions about your project.','سأطرح عليك بعض الأسئلة عن مشروعك.'):QA.find(x=>x[0].test(q))?.[1]())||
      t('I can help with local products, visits, delivery, support and volunteering.','يمكنني مساعدتك في العثور على المنتجات المحلية، والتخطيط للزيارات، ومعرفة خيارات التوصيل والدعم والتطوّع.');
    pending.textContent=reply;
    chatHistory.push({role:'user',text:q},{role:'assistant',text:reply.slice(0,600)});
    chatHistory=chatHistory.slice(-8);

    if(chatActions[action]){
      const button=document.createElement('button');button.className='btn sm line';button.textContent=L2(chatActions[action]);button.onclick=()=>chatAction(action);pending.append(button);
    }
    $('#hc').scrollTop=$('#hc').scrollHeight;
  } catch {if(pending?.isConnected)pending.textContent=t('The assistant is busy. Try again in a minute.','المساعد مشغول الآن. جرّب مرة أخرى بعد دقيقة.');}
}

const volunteerAreas=[['Liwa','ليوا'],['Madinat Zayed','مدينة زايد'],['Ghayathi','غياثي'],['Al Ruwais','الرويس'],['Al Mirfa','المرفأ'],["Al Sila'",'السلع'],['Dalma','دلما']];
const volunteerDays=[['Mon','الاثنين'],['Tue','الثلاثاء'],['Wed','الأربعاء'],['Thu','الخميس'],['Fri','الجمعة'],['Sat','السبت'],['Sun','الأحد']];
function joinYouth(){location.hash='#volunteer';}
function jyNext(event) {
  event.preventDefault();
  const form=event.currentTarget, data=new FormData(form);
  const age=Number(data.get('age'));
  if(!data.getAll('roles').length){toast(t('Choose at least one role','اختر دورًا واحدًا على الأقل'));$('#vol-roles').querySelector('input').focus();return;}
  if(!data.getAll('langs').length){toast(t('Choose at least one language','اختر لغة واحدة على الأقل'));$('#vol-languages').querySelector('input').focus();return;}
  const emiratesId=data.get('emirates_id').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[ -]/g,'');
  if(!/^784[0-9]{12}$/.test(emiratesId)){
    toast(t('Enter the 15-digit Emirates ID starting with 784.','أدخل رقم الهوية الإماراتية المؤلّف من 15 رقمًا والذي يبدأ بـ 784.'));
    form.elements.emirates_id.focus();return;
  }
  const input={emirates_id:emiratesId,request_id:form.dataset.requestId||=crypto.randomUUID(),name:data.get('name').trim(),email:data.get('email').trim(),preferred_contact:data.get('preferred_contact'),motivation:data.get('motivation').trim(),age,phone:data.get('phone').trim(),area:data.get('area'),roles:data.getAll('roles'),skill:data.get('skill').trim(),
    langs:data.getAll('langs'),days:data.getAll('days'),hours_per_week:+data.get('hours'),has_farm:data.has('farm'),can_drive:age>=18&&data.has('drive'),
    guardian_name:age<18?data.get('guardian_name').trim():undefined,guardian_phone:age<18?data.get('guardian_phone').trim():undefined,consent:data.has('consent')};
  if(!input.name||(age<18&&!input.guardian_name)) {toast(t('Enter your name and the required guardian details','أدخل اسمك وبيانات وليّ الأمر المطلوبة'));return;}
  return once('volunteer',async()=>{
    event.submitter.disabled=true;
    try {
      const result=await write('/youth/applications',input);
      const application=result?.application||{ref:'DY-'+crypto.randomUUID().slice(0,8).toUpperCase(),guardian_consent_status:age<18?'pending':'not_needed'};
      const receipt={...application,offline:!result,owner:S.user?.id};
      if(S.user?.role==='youth'&&result)void refreshRemote();
      store.set('volunteerReceipt',receipt);
      if(!S.user?.done)store.set('dashboardRole','youth');
      form.reset();
      if(location.hash==='#volunteer') {go(1);$('#vol-receipt')?.focus();}
    } finally {event.submitter.disabled=false;}
  });
}
function volunteerAge(input) {
  const age=+input.value;
  const guardian=$('#vol-guardian'), show=age>=13&&age<18;
  guardian.hidden=!show;
  guardian.querySelectorAll('input').forEach(field=>{field.required=show;field.disabled=!show;});
  $('#vol-drive').disabled=age<18;
}
function volunteerChoices(name,options,defaultValue) {
  return `<div class="choice-grid">${options.map(([value,label])=>`<label><input type="checkbox" name="${name}" value="${htmlText(value)}" ${defaultValue===value?'checked':''}><span>${htmlText(label)}</span></label>`).join('')}</div>`;
}
function volunteerPage() {
  const receipt=store.get('volunteerReceipt',null);
  return `<section class="hala-task fade"><a class="hala-back" href="#youth">← ${t('Dhafra Youth','شباب الظفرة')}</a>
    <header class="hala-task-head volunteer-header photo-header"><div class="volunteer-intro"><div class="ico">${I('🧑‍🤝‍🧑')}</div><div>
    <h1 class="serif">${t('Volunteer with Dhafra Youth','التسجيل للتطوّع مع شباب الظفرة')}</h1>
    <p>${t('Choose how you want to help local producers and visitors in Al Dhafra.','اختر الأدوار التي تودّ القيام بها لدعم المنتجين المحليين وخدمة زوّار الظفرة.')}</p></div></div>
    <img class="volunteer-photo" src="${asset('volunteer-workshop.webp')}" alt="${t('Two people working with woven palm trays','شخصان يعملان على صوانٍ من سعف النخيل')}"></header>
    ${receipt?`<article id="vol-receipt" tabindex="-1" class="card volunteer-receipt">
      <h2 class="serif">${receipt.offline?t('Saved in this browser','تم الحفظ في هذا المتصفح'):t('Application received','تم استلام طلب التطوّع')}</h2>
      <p><b>${t('Application reference','رقم الطلب')}</b> <bdi>${htmlText(receipt.ref)}</bdi></p>
      <p>${receipt.guardian_consent_status==='pending'?t('Guardian approval is required before any volunteering begins.','تجب موافقة وليّ الأمر قبل بدء أي تطوّع.'):
        receipt.offline?t('The offline entry is available in this browser.','سجل النموذج متاح في هذا المتصفح.'):t('Your application is ready for review.','طلبك قيد المراجعة.')}</p>
      ${receipt.id?`<button class="btn line" onclick="openVolunteerProfile('${htmlText(receipt.id)}')">${t('View application status','عرض حالة الطلب')}</button>`:''}
      <button class="btn line" onclick="store.set('volunteerReceipt',null);go(1)">${t('Start another application','ابدأ طلبًا آخر')}</button>
    </article>`:`<form class="card volunteer-form" onsubmit="jyNext(event)">
      <fieldset><legend>${t('About you','بياناتك')}</legend><div class="grid g2">
        <label>${t('Full name','الاسم الكامل')}<input name="name" autocomplete="name" maxlength="80" required></label>
        <label>${t('Email address','البريد الإلكتروني')}<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
        <label>${t('Emirates ID number (required)','رقم الهوية الإماراتية (مطلوب)')}<input name="emirates_id" dir="ltr" inputmode="numeric" autocomplete="off" maxlength="22" aria-describedby="identity-note" required>
          <span id="identity-note" class="small muted">${t('15 digits starting with 784. The demo checks the format and keeps only the last four digits on the server.','15 رقمًا تبدأ بـ 784. يتحقّق النظام التجريبي من الصيغة ويحتفظ على الخادم بآخر أربعة أرقام فقط.')}</span></label>
        <label>${t('Age','العمر')}<input name="age" type="number" inputmode="numeric" min="13" max="35" required oninput="volunteerAge(this)"></label>
        <label>${t('Mobile number','رقم الجوال')}<input name="phone" type="tel" autocomplete="tel" maxlength="25" pattern="\\+?[0-9]{7,15}" required></label>
        <label>${t('Area','المنطقة')}<select name="area" required><option value="">${t('Choose your area','اختر منطقتك')}</option>
          ${volunteerAreas.map(a=>`<option value="${htmlText(a[0])}">${L2(a)}</option>`).join('')}</select></label>
      </div></fieldset>
      <fieldset id="vol-roles"><legend>${t('Roles you are interested in','الأدوار التي تهمّك')}</legend>
      ${volunteerChoices('roles',ROLES.flatMap(g=>g[2]).map(r=>[r[1],t(r[1],r[2])]))}
      <label class="vol-skill">${t('A skill you would like to share (optional)','ما المهارة التي تودّ مشاركتها؟ (اختياري)')}<input name="skill" maxlength="300"></label></fieldset>
      <fieldset><legend>${t('How should the team contact you?','كيف تفضّل أن يتواصل معك فريق التطوّع؟')}</legend>
        <select name="preferred_contact" aria-label="${t('Preferred contact method','طريقة التواصل المفضّلة')}"><option value="email">${t('Email','البريد الإلكتروني')}</option><option value="phone">${t('Phone','الهاتف')}</option></select>
        <label class="vol-skill">${t('Why would you like to volunteer? (optional)','ما دافعك للتطوّع؟ (اختياري)')}<textarea name="motivation" rows="3" maxlength="600"></textarea></label>
      </fieldset><fieldset id="vol-languages"><legend>${t('Languages','اللغات')}</legend>
      ${volunteerChoices('langs',[['ar',t('Arabic','العربية')],['en',t('English','الإنجليزية')],['ur',t('Urdu','الأوردو')],['hi',t('Hindi','الهندية')]],'ar')}</fieldset>
      <fieldset><legend>${t('Availability','التفرّغ')}</legend>
      ${volunteerChoices('days',volunteerDays.map(d=>[d[0],L2(d)]))}
      <label class="vol-skill">${t('Hours per week','عدد الساعات أسبوعيًا')}<input name="hours" type="number" min="1" max="40" value="6" required></label>
      <label class="vol-check"><input name="farm" type="checkbox">${t('My family has a farm that can welcome visitors','لأسرتي مزرعة يمكنها استقبال الزوّار')}</label>
      <label class="vol-check"><input name="drive" id="vol-drive" type="checkbox" disabled>${t('I can drive on Qafila routes (18+)','أستطيع القيادة في جولات القافلة (18+)')}</label></fieldset>
      <fieldset id="vol-guardian" hidden><legend>${t('Guardian details','بيانات وليّ الأمر')}</legend>
        <p>${t('Applicants under 18 need guardian approval before starting.','يحتاج المتقدمون دون 18 عامًا إلى موافقة وليّ الأمر قبل البدء.')}</p>
        <div class="grid g2"><label>${t('Guardian name','اسم وليّ الأمر')}<input name="guardian_name" maxlength="80" disabled></label>
        <label>${t('Guardian mobile','جوال وليّ الأمر')}<input name="guardian_phone" type="tel" maxlength="25" pattern="\\+?[0-9]{7,15}" disabled></label></div>
      </fieldset>
      <label class="vol-check"><input name="consent" type="checkbox" required>${t('I agree to Hala Dhafra using these details to review my volunteer application.','أوافق على استخدام هلا ظفرة لهذه البيانات لمراجعة طلب التطوّع.')}</label>
      <button class="btn gold" type="submit">${t('Send application','إرسال طلب التطوّع')}</button>
    </form>`}
  </section>`;
}
async function openVolunteerProfile(id) {
  return once('volunteer-status',async()=>{
    const result=await api('/youth/'+id+'/profile');
    if(!result){toast(t('Connect to see your latest status.','اتصل بالإنترنت لعرض أحدث حالة للطلب.'));return;}
    openSheet(`<div class="in"><div class="row between"><h2 class="serif">${t('Volunteer profile','ملف المتطوّع')}</h2><button class="x" onclick="closeAll()">×</button></div>
      <p>${htmlText(result.name)} · <bdi>${htmlText(result.ref)}</bdi></p><p>${result.guardian_consent_status==='pending'?t('Waiting for guardian approval','بانتظار موافقة وليّ الأمر'):
        result.guardian_consent_status==='declined'?t('Guardian approval declined','لم يوافق وليّ الأمر'):t('Application submitted','تم استلام الطلب')}</p>
      <p>${t('Verified hours','الساعات الموثّقة')} · ${result.hours}</p>
      ${result.hours>0?`<a class="btn line" href="${API_BASE}/youth/${id}/certificate.pdf">${t('Download certificate','تحميل الشهادة')}</a>`:''}</div>`);
  });
}
function installAssistantRoutes() {
  V.support=supportPage;
  V.volunteer=volunteerPage;
}

const programmePrep={
  kf:[['Verify which financing product applies to your business and licensing stage.','تحقّق من نوع التمويل المناسب لنشاطك ومرحلة الترخيص.'],['Prepare a project plan and a breakdown of equipment or operating costs.','أعِدّ خطة المشروع وتفاصيل تكلفة المعدات أو التشغيل.']],
  edb:[['Check your sector and business registration with the bank.','تحقّق من القطاع وتسجيل المشروع مع المصرف.'],['Gather forecasts or recent finances and supplier quotes.','أعِدّ التوقّعات أو بياناتك المالية الأخيرة وعروض أسعار الموردين.']],
  adafsa:[['Identify the farm and the service you need, such as production advice or cold storage support.','حدّد المزرعة والخدمة المطلوبة، مثل الإرشاد الإنتاجي أو دعم التبريد.'],['Ask the provider what proof of farm ownership or use it needs.','استفسر من الجهة عن المستندات اللازمة لإثبات ملكية المزرعة أو حق استخدامها.']],
  innov:[['Prepare a short description of your idea and what you want to learn.','أعِدّ وصفًا موجزًا لفكرتك والمهارة التي تودّ اكتسابها.'],['Check the next training dates and how to express interest.','تحقّق من مواعيد التدريب المقبلة وطريقة تسجيل الاهتمام.']]
};
const legacyChecklistKeys={
  'مثل الإرشاد الإنتاجي أو دعم التبريد':'زي الإرشاد الإنتاجي أو دعم التبريد',
  'استفسر من الجهة عن المستندات اللازمة لإثبات ملكية المزرعة أو حق استخدامها.':'اسأل الجهة عن مستندات ملكية أو استخدام المزرعة اللازمة.',
  'اكتب نبذة عن المشروع واطلب تقديرًا للتكلفة.':'اكتب نبذة عن المشروع واطلب تقدير للتكلفة.',
  'تحقّق من أن نطاق البرنامج يشمل إمارتك.':'تأكّد إن نطاق البرنامج يشمل إمارتك.'
};
function checklistKey(step){return legacyChecklistKeys[step]||step;}
function applicationPage(id) {
  const programme=FUNDS.find(f=>f.k===id);
  if(!programme)return supportPage();
  const summary=currentFunding?.lang===LANG?currentFunding.result.programmes.find(p=>p.id===id):null;
  const answers=currentFunding?.answers;
  const steps=programmePrep[id].map(step=>L2(step));
  if(answers?.readiness==='none')steps.unshift(t('Write a short description of the project and request a cost estimate.','اكتب نبذة عن المشروع واطلب تقديرًا للتكلفة.'));
  if(answers?.area==='other')steps.push(t('Confirm that the programme covers your emirate.','تحقّق من أن نطاق البرنامج يشمل إمارتك.'));
  if(answers?.budget==='unknown')steps.push(t('Estimate the budget before submitting a funding request.','قدّر الميزانية قبل إرسال طلب التمويل.'));
  const checked=store.get('fundingChecklist-'+id,[]);
  return `<section class="hala-task fade"><a class="hala-back" href="#support">${t('Back to support options','العودة إلى خيارات الدعم')}</a>
    <header class="hala-task-head"><div class="ico">${I('briefcase')}</div><div><h1 class="serif">${L2(programme.n)}</h1><p>${L2(programme.d)}</p></div></header>
    <article class="card funding-application">
      <h2 class="serif">${t('Prepare your application','إعداد طلب التقديم')}</h2>
      ${answers?`<p class="small muted">${profileLabels(answers).filter(Boolean).map(htmlText).join(' · ')}</p>`:''}
      ${summary?`<p>${htmlText(summary.reason)} ${htmlText(summary.next_step)}</p>`:''}
      <div class="application-checklist">${steps.map(step=>`<label class="vol-check"><input type="checkbox" ${checked.includes(checklistKey(step))?'checked':''} data-program="${id}" data-key="${htmlText(checklistKey(step))}" onchange="toggleFundingChecklist(this)">${htmlText(step)}</label>`).join('')}</div>
      <div class="row wrapf">${fundingDownloadButton(id)}</div>
      ${applicationLink(id)}
    </article></section>`;
}
function toggleFundingChecklist(input) {
  const key='fundingChecklist-'+input.dataset.program;
  const values=new Set(store.get(key,[]));
  if(input.checked)values.add(input.dataset.key);else values.delete(input.dataset.key);
  store.set(key,[...values]);
}

const dashboardFundingSessions=new Map();
function fundingGuideSession(role){
  if(!dashboardFundingSessions.has(role))dashboardFundingSessions.set(role,{index:0,answers:{},result:null,pending:false,error:false});
  return dashboardFundingSessions.get(role);
}
function fundingReadiness(programme,answers){
  if(programme.status==='criteria_gap')return t('Review this programme’s conditions before applying.','راجع شروط هذا البرنامج قبل التقديم.');
  if(answers.readiness==='none')return t('Prepare an outline and a cost estimate before applying.','أعدّ وصفًا للمشروع وتقديرًا للتكلفة قبل التقديم.');
  if(programme.id==='edb'&&answers.stage!=='shop')return t('Ask the bank whether your business needs to be registered before applying.','استفسر من المصرف عمّا إذا كان تسجيل المشروع مطلوبًا قبل التقديم.');
  if(programme.id==='innov')return t('Apply when the next training cohort opens, after confirming its participation conditions.','يمكنك التقديم عند فتح التسجيل للدورة المقبلة، بعد التحقّق من شروط المشاركة.');
  return t('Once the provider confirms the current conditions and documents, you can start the application.','يمكنك بدء التقديم بعد التأكّد من الشروط والمستندات الحالية لدى الجهة المسؤولة.');
}
function dashboardGuideBody(role){
  const session=fundingGuideSession(role);
  if(session.pending)return `<p role="status">${t('Checking programme conditions…','جارٍ فحص شروط البرامج…')}</p>`;
  if(session.result){
    const programmes=session.result.programmes;
    const match=(programmes.find(p=>p.status==='potential_match')||programmes.find(p=>p.status!=='criteria_gap'))||programmes[0];
    return `<div class="dashboard-funding-result">
      <h3 tabindex="-1" class="guide-focus">${match?.status==='potential_match'?t('Potential match','ترشيح مبدئي'):t('Readiness review','مراجعة جاهزية التقديم')}</h3>
      ${match?`<p><strong>${htmlText(match.name)}</strong></p><p>${htmlText(match.reason)}</p>
      <p><strong>${t('When can I apply?','متى يمكنني التقديم؟')}</strong> ${fundingReadiness(match,session.answers)}</p>
      <p class="small">${htmlText(match.next_step)}</p><div class="row wrapf">${applicationLink(match.id)}${fundingDownloadButton(match.id)}<a class="btn sm line" href="#support">${t('See all matches','عرض جميع الترشيحات')}</a></div>`:''}
      <p class="small muted">${htmlText(session.result.disclaimer)}</p>
      <button class="btn sm line" onclick="restartDashboardFunding('${role}')">${t('Check again','أعد الفحص')}</button>
    </div>`;
  }
  const question=fundingQuestions[session.index];
  return `<p class="small muted">${t('Question','السؤال')} ${session.index+1} / ${fundingQuestions.length}</p>
    <h3 class="guide-focus" tabindex="-1">${L2(question.label)}</h3>
    ${session.error?`<p role="alert">${t('The check could not finish. Select your answer again to retry.','تعذّر إكمال الفحص. أعد اختيار إجابتك للمحاولة من جديد.')}</p>`:''}
    <div class="chips">${question.options.map((option,i)=>`<button class="chip" onclick="answerDashboardFunding('${role}',${i})">${t(option[1],option[2])}</button>`).join('')}</div>
    ${session.index?`<button class="btn sm line dashboard-guide-back" onclick="backDashboardFunding('${role}')">${t('Previous question','السؤال السابق')}</button>`:''}`;
}
function dashboardFundingGuide(role){
  return `<section class="card dashboard-funding-guide"><header><img src="${asset('hala-robot.webp')}" alt="">
    <div><h2 class="serif">${t('Hala support guide','مساعد هلا للدعم')}</h2>
    <p>${t('I can help you find relevant programmes and prepare to apply.','سأساعدك في معرفة البرامج المناسبة لمشروعك وما تحتاج إليه قبل التقديم.')}</p></div></header>
    <div id="dashboard-funding-${role}" aria-live="polite">${dashboardGuideBody(role)}</div></section>`;
}
function updateDashboardFunding(role,focus=true){
  const output=$('#dashboard-funding-'+role);
  if(!output)return;
  output.innerHTML=dashboardGuideBody(role);
  if(focus)output.querySelector('.guide-focus')?.focus({preventScroll:true});
}
function restartDashboardFunding(role){
  dashboardFundingSessions.delete(role);updateDashboardFunding(role);
}
function backDashboardFunding(role){
  const session=fundingGuideSession(role);
  if(session.pending||!session.index)return;
  session.index--;session.error=false;updateDashboardFunding(role);
}
async function answerDashboardFunding(role,optionIndex){
  const session=fundingGuideSession(role);
  if(session.pending||session.result)return;
  const question=fundingQuestions[session.index];
  const option=question?.options[optionIndex];
  if(!option)return;
  session.answers[question.key]=option[0];
  session.error=false;
  if(session.index<fundingQuestions.length-1){
    session.index++;updateDashboardFunding(role);return;
  }
  session.pending=true;
  updateDashboardFunding(role,false);
  try {
    const answers={...session.answers};
    const locale=LANG;
    const result=await runFunding(answers);
    if(dashboardFundingSessions.get(role)!==session)return;
    session.result=result;
    currentFunding={result,answers,lang:locale};
    supportAnswers=answers;
    try {sessionStorage.setItem('halaFunding',JSON.stringify(currentFunding));} catch {}
  }catch{session.error=true;}
  finally {session.pending=false;if(dashboardFundingSessions.get(role)===session)updateDashboardFunding(role);}
}

const visitSuggestions={
  family:{acts:['farm','breakfast'],budget:600,adults:2,children:2},
  crafts:{acts:['sadu','tasting'],budget:300,adults:2,children:0},
  nature:{acts:['apiary','farm'],budget:450,adults:2,children:0}
};
function openVisitSuggestion(key){
  const suggestion=visitSuggestions[key];
  if(!suggestion)return;
  const date=new Date();
  date.setDate(date.getDate()+3);
  PB={...PB,acts:[...suggestion.acts],budget:suggestion.budget,a:suggestion.adults,k:suggestion.children,
    len:'half',date:PB.date||date.toISOString().slice(0,10)};
  planner();
}
function halaVisitGuide(){
  return `<aside class="hala-page-tip hala-visit-guide">
    <img src="${asset('hala-robot.webp')}" alt=""><div>
    <b>${t('Hala assistant','مساعد هلا')}</b>
    <p>${t('What would you like to do in Al Dhafra? Pick a starting point, then choose your date, group size and budget.','ماذا ترغب في أن تفعل في الظفرة؟ اختر نوع الزيارة، ثم حدّد التاريخ وعدد الزوّار والميزانية.')}</p>
    <div class="row wrapf">${[['family','Family with children','زيارة عائلية مع أطفال'],['crafts','Crafts and heritage','الحرف والتراث'],['nature','Farms and honey','المزارع والعسل']].map(([key,en,ar])=>
      `<button type="button" class="btn sm line" onclick="openVisitSuggestion('${key}')">${t(en,ar)}</button>`).join('')}</div>
    </div></aside>`;
}
function halaPageTip(section){
  const tips={
    shop:[t('Explore the producer’s profile to learn where a product is made. I can also explain delivery.', 'تعرّف على مصدر المنتج من ملف صاحبه. ويمكنني أيضًا توضيح خيارات التوصيل.'),'qafila'],
    orders:S.orders.length?[t('Open your most recent order below to follow its status. I can explain the Qafila delivery schedule.','تابع آخر طلب في القائمة أدناه. ويمكنني توضيح جدول توصيل القافلة.'),'qafila']:
      [t('You can place a demo order as a guest.','يمكنك تقديم طلب تجريبي كزائر.'),'shop'],
    youth:[t('Choose the roles that suit your skills when you complete the volunteer application.','عند تعبئة طلب التطوّع، اختر الأدوار التي تناسب مهاراتك.'),'volunteer']
  };
  const [message,action]=tips[section];
  return `<aside class="hala-page-tip"><img src="${asset('hala-robot.webp')}" alt=""><div>
    <b>${t('Hala assistant','مساعد هلا')}</b><p>${message}</p></div>
    <button class="btn sm line" onclick="chatAction('${action}')">${L2(chatActions[action])}</button></aside>`;
}
