let sellerState={};
addEventListener('hashchange',()=>{if(location.hash!=='#dashboard')sellerState.needsRefresh=true;});
function sellerWorkspace(){
  const user=S.user;
  if(!user.org)return `<section class="hala-task card"><h1 class="serif">${t('Store management','إدارة المتجر')}</h1><p>${t('Choose your producer profile to open the workspace.','اختر ملف المنتج المرتبط بحسابك لفتح لوحة المتجر.')}</p><a class="btn gold" href="#profile">${t('Edit profile','تعديل الملف')}</a></section>`;
  if(sellerState.key!==user.id+'|'+user.org)sellerState={key:user.id+'|'+user.org};
  if((!sellerState.data||sellerState.needsRefresh)&&!sellerState.pending&&!sellerState.error)queueMicrotask(()=>void refreshSellerWorkspace());
  const producer=producers[user.org];
  return `<section class="seller-workspace">
    <aside class="seller-navigation">
      <div class="seller-identity"><span class="ico">${I('briefcase',20)}</span><div><b>${producer?L2(producer.name):htmlText(user.name)}</b><small>${t('Store workspace','لوحة إدارة المتجر')}</small></div></div>
      ${[['overview','chart','Overview','نظرة عامة'],['products','basket','Products','المنتجات'],['orders','truck','Orders','الطلبات'],['insights','spark','Hala insights','تحليلات هلا'],['support','coins','Support','الدعم']].map(([id,icon,en,ar])=>`<a href="#dashboard" onclick="jumpSeller(event,'${id}')">${I(icon,18)}${t(en,ar)}</a>`).join('')}
      <a href="#shop">${I('bag',18)}${t('Open storefront','فتح المتجر')}</a>
      <a href="#profile">${I('user',18)}${t('Account settings','إعدادات الحساب')}</a>
      ${user.via==='demo'?`<button class="btn line sm" onclick="signOut('#login')">${t('Switch demo role','تبديل الدور التجريبي')}</button>`:''}
      <button class="btn line sm" onclick="signOut()">${t('Sign out','تسجيل الخروج')}</button>
    </aside>
    <div class="seller-main">
      <header class="seller-heading"><div><h1 class="serif">${t('Store management','إدارة المتجر')}</h1><p class="muted">${t('Monitor sales, manage products and prepare orders.','تابع المبيعات وأدر المنتجات وجهّز الطلبات.')}</p></div></header>
      <div id="seller-telegram">${telegramPanel()}</div>
      <div id="seller-content">${sellerContent()}</div>
      ${storeProducers()[user.org]?storeQrPanel(user.org):''}
      <section class="seller-panel" id="seller-support">${dashboardFundingGuide(user.role)}</section>
    </div>
  </section>`;
}
function jumpSeller(event,section){
  event.preventDefault();
  const target=$('#seller-'+section);
  target?.scrollIntoView({behavior:'instant',block:'start'});
  target?.querySelector('h2')?.focus({preventScroll:true});
}
function renderSeller(){
  const target=$('#seller-content');
  if(target)target.innerHTML=sellerContent();
  const telegram=$('#seller-telegram');
  if(telegram)telegram.innerHTML=telegramPanel();
}
async function refreshSellerWorkspace(){
  const state=sellerState;
  if(state.pending)return;
  state.pending=true;state.error=false;state.needsRefresh=false;
  renderSeller();
  try {
    const data=await api('/seller/workspace').catch(async error=>{
      if(error.status!==401||S.user?.via!=='demo'||state!==sellerState)throw error;
      // Reopen a sample workspace once, then check that the new cookie works.
      const session=await api('/auth/demo',{method:'POST',body:{lang:LANG}});
      if(!session?.user)throw new Error('Demo service unavailable');
      if(state!==sellerState)return null;
      syncDemoWorkspace(session);
      state.key=session.user.id+'|'+session.user.org;
      chrome();
      return api('/seller/workspace');
    });
    if(!data)throw new Error('Unavailable');
    state.data=data;
  } catch(error){
    state.error=error?.status===401?'auth':error?.status===403?'access':'unavailable';
  } finally {
    state.pending=false;
    if(state===sellerState)renderSeller();
  }
}
function signInToStore(){
  setDemoSessionToken(null);
  invalidateServerSession();
  LS={step:'start',via:''};
  if(location.hash==='#login')go(1);
  else location.hash='#login';
}
function sellerContent(){
  const {data,error}=sellerState;
  if(!data){
    const messages={
      auth:t('Your store session has expired. Sign in again to load your data.','انتهت جلسة المتجر. سجّل الدخول مجددًا لتحميل بياناتك.'),
      access:t('This account does not have access to this store.','هذا الحساب لا يملك صلاحية الدخول إلى هذا المتجر.'),
      unavailable:t('Could not connect to the store service. Please try again.','تعذّر الاتصال بخدمة المتجر. أعد المحاولة.')
    };
    const action=error==='auth'&&S.user?.via==='demo'
      ?`<button class="btn gold sm" onclick="openDemoWorkspace(this)">${t('Reopen demo store','إعادة فتح المتجر التجريبي')}</button>`
      :error==='auth'||error==='access'
        ?`<button class="btn gold sm" onclick="signInToStore()">${t('Sign in','سجّل الدخول')}</button>`
        :error?`<button class="btn sm" onclick="refreshSellerWorkspace()">${t('Retry','إعادة المحاولة')}</button>`:'';
    return `<section class="seller-panel" id="seller-overview"><p role="status">${messages[error]||t('Loading store data…','جارٍ تحميل بيانات المتجر…')}</p>${action}</section>`;
  }
  const stats=data.sales;
  const low=data.products.filter(p=>!p.archived&&p.stock!==null&&p.stock<5);
  const pending=data.orders.filter(o=>!o.ready).length;
  return `<section id="seller-overview" class="seller-overview">
    <div class="seller-section-title"><h2 tabindex="-1">${t('Overview','نظرة عامة')}</h2>
      <span class="small muted">${data.demo?t('Demo transactions · last 28 days','معاملات تجريبية · آخر 28 يومًا'):t('Last 28 days','آخر 28 يومًا')}</span></div>
    <div class="seller-kpis">${[
      [t('Product sales','مبيعات المنتجات'),AED(stats.current_sales)],
      [t('Seller share · 85%','حصة البائع · 85%'),AED(Math.round(stats.current_sales*85)/100)],
      [t('Orders received','الطلبات المسجّلة'),N(stats.current_orders)],
      [t('To prepare','طلبات للتجهيز'),N(pending)],
      [t('Low stock','منتجات منخفضة المخزون'),N(low.length)]
    ].map(([label,value])=>`<div class="seller-kpi"><span>${label}</span><strong>${value}</strong></div>`).join('')}</div></section>
  ${sellerInsights(stats,low,pending)}
  <section class="seller-panel" id="seller-products">
    <div class="seller-section-title"><h2 tabindex="-1">${t('Products','المنتجات')}</h2>
      <button class="btn sm" onclick="editSellerProduct()">+ ${t('Add product','إضافة منتج')}</button></div>
    ${data.shared?`<p class="small muted">${t('Products you add appear in the public shop, and anyone trying the demo can edit them. The original products are read-only.','تظهر المنتجات التي تضيفها في المتجر العام، ويمكن لأي مجرّب تعديلها. أما المنتجات الأصلية فللقراءة فقط.')}</p>`:data.demo?`<p class="small muted">${t('Listings added here appear in your storefront during this demo session.','تظهر المنتجات التي تضيفها هنا في واجهة المتجر خلال جلستك التجريبية.')}</p>`:''}
    ${data.sandbox?`<p class="small muted">${t('Judge demo account: products you add stay private to this account and never appear in the public shop. Live listings are read-only.','حساب تجريبي للحكام: المنتجات التي تضيفها تبقى خاصة بهذا الحساب ولا تظهر في المتجر العام. المنتجات المنشورة للقراءة فقط.')}</p>`:''}
    ${sellerState.edit!==undefined?sellerProductForm(data.products.find(p=>p.id===sellerState.edit)) : ''}
    <div id="seller-product-message" class="small" role="status">${htmlText(sellerState.message||'')}</div>
    ${data.products.length?sellerProductTable(data.products):`<p class="seller-empty">${t('Add your first product to see it here.','أضف أول منتج ليظهر هنا.')}</p>`}
  </section>
  <section class="seller-panel" id="seller-orders">
    <div class="seller-section-title"><h2 tabindex="-1">${t('Recent orders','الطلبات الأخيرة')}</h2></div>
    <div id="seller-order-message" class="small" role="status"></div>
    ${data.orders.length?`<div class="seller-table-wrap"><table class="seller-table"><thead><tr>
    <th scope="col">${t('Reference','المرجع')}</th><th scope="col">${t('Date','التاريخ')}</th><th scope="col">${t('Units','الوحدات')}</th><th scope="col">${t('Total','الإجمالي')}</th><th scope="col">${t('Status','الحالة')}</th></tr></thead><tbody>
      ${data.orders.map(o=>`<tr><td><bdi>${htmlText(o.ref)}</bdi></td><td>${dstr(new Date(o.created_at))}</td><td>${N(o.units)}</td><td>${AED(o.total)}</td>
      <td>${o.ready?`<span class="pill mint">${t('Ready','جاهز')}</span>`:`<button class="btn sm line" data-ref="${htmlText(o.ref)}" onclick="markSellerReady(this)">${t('Mark ready','تسجيل الطلب كجاهز')}</button>`}</td></tr>`).join('')}
    </tbody></table></div>`:`<p class="seller-empty">${t('Orders for products you manage will appear here.','ستظهر طلبات المنتجات التي تديرها هنا.')}</p>`}
  </section>`;
}
function sellerSalesCopy(stats){
  const now=stats.current_sales,prev=stats.previous_sales,delta=now-prev;
  const percentage=prev?Math.abs(delta/prev*100):null;
  let reading;
  if(!now&&!prev)reading=t('No sales were recorded in either period. Hala will compare them after sales are recorded.','لم تُسجّل مبيعات في أيٍّ من الفترتين. سيعرض هلا المقارنة بعد تسجيل مبيعات.');
  else if(!prev)reading=t('Sales reached '+AED(now)+'. The previous period had no sales to use as a percentage baseline.','بلغت المبيعات '+AED(now)+'. لم تُسجّل مبيعات في الفترة السابقة لحساب نسبة التغيّر.');
  else if(!delta)reading=t('Sales were unchanged at '+AED(now)+' across both periods.','استقرّت المبيعات عند '+AED(now)+' في كلتا الفترتين.');
  else reading=delta>0?t('Sales rose '+N(percentage.toFixed(1))+'% in the last 28 days.','ارتفعت المبيعات بنسبة '+N(percentage.toFixed(1))+'٪ خلال آخر 28 يومًا.'):
    t('Sales fell '+N(percentage.toFixed(1))+'% in the last 28 days.','انخفضت المبيعات بنسبة '+N(percentage.toFixed(1))+'٪ خلال آخر 28 يومًا.');
  const orderComparison=stats.current_orders||stats.previous_orders?
    t(`${stats.current_orders} orders and ${stats.current_units} units in the last period, compared with ${stats.previous_orders} orders and ${stats.previous_units} units in the previous one.`,
      `سُجّل ${N(stats.current_orders)} طلبًا و${N(stats.current_units)} وحدة في الفترة الأخيرة، مقابل ${N(stats.previous_orders)} طلبًا و${N(stats.previous_units)} وحدة في الفترة السابقة.`):'';
  return {reading,orderComparison};
}
function sellerInsights(stats,low,pending){
  const now=stats.current_sales,prev=stats.previous_sales;
  const {reading,orderComparison}=sellerSalesCopy(stats);
  const currentLabel=t('Last 28 days','آخر 28 يومًا'),previousLabel=t('Previous 28 days','الـ28 يومًا السابقة');
  const max=Math.max(now,prev,1);
  return `<section class="seller-panel seller-insights" id="seller-insights">
    <div class="seller-section-title"><h2 tabindex="-1">${t('Sales comparison','مقارنة المبيعات')}</h2></div>
    <div class="seller-insights-grid">
      <div class="seller-bars" aria-label="${t('Sales by period, excluding delivery fees','المبيعات حسب الفترة دون رسوم التوصيل')}">
      ${[[currentLabel,now],[previousLabel,prev]].map(([label,value])=>`<div><div class="row between"><span>${label}</span><strong>${AED(value)}</strong></div>
        <div class="seller-bar" aria-hidden="true"><i style="width:${value/max*100}%"></i></div></div>`).join('')}
        <p class="small muted">${t('Order value excluding delivery fees','قيمة طلبات المنتجات دون رسوم التوصيل')}</p>
      </div>
      <aside class="seller-hala"><div><img src="${asset('hala-robot.webp')}" alt=""><strong>${t('Hala’s analysis','قراءة مساعد هلا')}</strong></div>
        <p><b>${reading}</b></p>${orderComparison?`<p class="small">${orderComparison}</p>`:''}
        ${low.slice(0,2).map(p=>`<p class="small"><b>${htmlText(t(p.name_en,p.name_ar))}</b> · ${t('Units available','الوحدات المتاحة')} ${N(p.stock)}. ${t('Check your next restock date.','راجع موعد توفير الكمية التالية.')} <a href="#dashboard" data-id="${htmlText(p.id)}" onclick="jumpSeller(event,'products');editSellerProduct(this.dataset.id)">${t('Review stock','مراجعة المخزون')}</a></p>`).join('')}
        ${pending?`<p class="small">${t('Orders to prepare','طلبات تحتاج إلى تجهيز')} · ${N(pending)}. <a href="#dashboard" onclick="jumpSeller(event,'orders')">${t('View orders','عرض الطلبات')}</a></p>`:''}
      </aside>
    </div>
  </section>`;
}
function sellerProductTable(products){
  return `<div class="seller-table-wrap"><table class="seller-table"><thead><tr>
    <th scope="col">${t('Product','المنتج')}</th><th scope="col">${t('Price','السعر')}</th><th scope="col">${t('Stock','المخزون')}</th><th scope="col">${t('Status','الحالة')}</th><th scope="col">${t('Actions','الإجراءات')}</th></tr></thead><tbody>
    ${products.map(p=>`<tr><td><b>${p.archived?htmlText(t(p.name_en,p.name_ar)):`<a href="#p-${htmlText(p.id)}">${htmlText(t(p.name_en,p.name_ar))}</a>`}</b></td><td>${AED(p.price_aed)}</td><td>${p.stock??'—'}</td>
      <td><span class="pill ${p.archived?'date':'mint'}">${p.archived?t('Archived','مؤرشف'):t('Published','منشور')}</span></td>
      <td><div class="seller-row-actions">
        ${(sellerState.data?.sandbox||sellerState.data?.shared)&&!p.private?`<span class="pill">${t('Live · read-only','منشور · للقراءة فقط')}</span>`:`        <button class="btn sm line" data-id="${htmlText(p.id)}" onclick="editSellerProduct(this.dataset.id)">${t('Edit','تعديل')}</button>
        <button class="btn sm line" data-id="${htmlText(p.id)}" onclick="setSellerStatus(this,${!p.archived})">${p.archived?t('Restore','استعادة'):t('Archive','أرشفة')}</button>`}
      </div></td></tr>`).join('')}</tbody></table></div>`;
}
function sellerProductForm(p){
  return `<form class="seller-form" id="seller-product-form" onsubmit="saveSellerProduct(event)">
    <h3 class="serif">${p?t('Edit product','تعديل المنتج'):t('Add product','إضافة منتج')}</h3>
    <div class="grid g2">
      <label>${t('Arabic name','اسم المنتج بالعربية')}<input name="name_ar" maxlength="90" required value="${htmlText(p?.name_ar||'')}"></label>
      <label>${t('English name','اسم المنتج بالإنجليزية')}<input name="name_en" maxlength="90" required value="${htmlText(p?.name_en||'')}"></label>
      <label>${t('Price (AED)','السعر بالدرهم')}<input name="price_aed" type="number" min=".01" max="100000" step=".01" required value="${htmlText(p?.price_aed??'')}"></label>
      <label>${t('Stock (optional)','المخزون (اختياري)')}<input name="stock" type="number" min="0" max="100000" step="1" value="${htmlText(p?.stock??'')}"></label>
      <label>${t('Category','الفئة')}<select name="category">${CATS.filter(cat=>cat[0]!=='all').map(([id,en,ar])=>`<option value="${id}" ${p?.category===id?'selected':''}>${t(en,ar)}</option>`).join('')}</select></label>
      <label class="vol-check"><input name="chilled" type="checkbox" ${p?.chilled?'checked':''}>${t('Requires chilled delivery','يتطلّب توصيلًا مبرّدًا')}</label>
      <label>${t('Arabic description','الوصف بالعربية')}<textarea name="desc_ar" maxlength="500" rows="2">${htmlText(p?.desc_ar||'')}</textarea></label>
      <label>${t('English description','الوصف بالإنجليزية')}<textarea name="desc_en" maxlength="500" rows="2">${htmlText(p?.desc_en||'')}</textarea></label>
      ${(sellerState.data?.demo&&!sellerState.data?.shared)||sellerState.data?.sandbox?'':`<label>${t('Product photo (JPEG or PNG, up to 2 MB)','صورة المنتج (JPEG أو PNG، حتى ٢ ميغابايت)')}<input name="image" type="file" accept="image/jpeg,image/png"></label>`}
    </div>
    <div class="row wrapf"><button class="btn" type="submit">${t('Save product','حفظ المنتج')}</button><button class="btn line" type="button" onclick="cancelSellerEdit()">${t('Cancel','إلغاء')}</button></div>
  </form>`;
}
function editSellerProduct(id=null){
  sellerState.edit=id;sellerState.message='';
  renderSeller();
  $('#seller-product-form input')?.focus({preventScroll:true});
  $('#seller-product-form')?.scrollIntoView({behavior:'instant',block:'nearest'});
}
function cancelSellerEdit(){delete sellerState.edit;renderSeller();}
async function refreshStorefront(){
  const catalogue=await api('/products').catch(()=>null);
  if(catalogue)mergeCatalogue(catalogue.products,catalogue.demo_mode);
}
function saveSellerProduct(event){
  event.preventDefault();
  const form=event.currentTarget,button=event.submitter;
  const fields=new FormData(form),stock=fields.get('stock');
  const details=Object.fromEntries(fields);
  const image=fields.get("image");delete details.image;
  details.price_aed=Number(details.price_aed);details.stock=stock===''?null:Number(stock);details.chilled=fields.has('chilled');
  return once('seller-product',async()=>{
    button.disabled=true;
    const state=sellerState;
    const id=state.edit;
    try{
      if(image?.size){
        if(image.size>2*1024*1024||!['image/jpeg','image/png'].includes(image.type)){
          const output=$('#seller-product-message');
          if(output)output.textContent=t('Choose a JPEG or PNG photo up to 2 MB.','اختر صورة JPEG أو PNG بحجم لا يتجاوز ٢ ميغابايت.');
          return;
        }
        details.image=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(image);
        });
      }
      const result=await api('/seller/products'+(id?'/'+id:''),{method:id?'PUT':'POST',body:details});
      if(!result)throw new Error('Unavailable');
      delete state.edit;
      state.message=t('Product saved.','تم حفظ المنتج.');
      await Promise.all([refreshSellerWorkspace(),refreshStorefront()]);
    }catch(error){
      const output=$('#seller-product-message');
      if(output)output.textContent=error?.code==='VALIDATION'?t('Review the product name, price and stock.','راجع اسم المنتج والسعر والمخزون.'):t('The product could not be saved. Your changes are still in the form.','تعذّر حفظ المنتج. تعديلاتك ما زالت في النموذج.');
    }finally{button.disabled=false;}
  });
}
async function setSellerStatus(button,archived){
  button.disabled=true;
  try{
    const result=await api('/seller/products/'+button.dataset.id+'/status',{method:'PATCH',body:{archived}});
    if(!result)throw new Error('Unavailable');
    sellerState.message=archived?t('Product archived and hidden from the store.','أُرشف المنتج وأُخفي من المتجر.'):t('Product restored.','أُعيد عرض المنتج.');
    await Promise.all([refreshSellerWorkspace(),refreshStorefront()]);
  }catch{
    const output=$('#seller-product-message');
    if(output)output.textContent=t('Could not update the product status.','تعذّر تحديث حالة المنتج.');
  }finally{button.disabled=false;}
}
async function markSellerReady(button){
  button.disabled=true;
  try{
    const result=await api('/seller/orders/'+button.dataset.ref+'/ready',{method:'POST'});
    if(!result)throw new Error('Unavailable');
    await refreshSellerWorkspace();
  }catch{
    const output=$('#seller-order-message');
    if(output)output.textContent=t('This order could not be marked ready.','تعذّر تسجيل الطلب كجاهز.');
  }finally{button.disabled=false;}
}

function sellerReviewPage(){
  queueMicrotask(()=>void loadSellerReviews());
  return `<section class="card dashboard-feature"><h1 class="serif">${t('Seller applications','طلبات البائعين')}</h1>
    <div id="seller-reviews" aria-live="polite">${t('Loading applications…','جارٍ تحميل الطلبات…')}</div></section>`;
}
async function loadSellerReviews(){
  const panel=$('#seller-reviews');
  if(!panel)return;
  try{
    const result=await api('/admin/seller-applications?status=pending');
    if(!result)throw new Error('Unavailable');
    panel.innerHTML=result.applications.map(a=>`<div class="line wrapf"><div>
      <b>${htmlText(a.store_name)}</b><div class="small muted">${htmlText(a.area)} · ${htmlText(a.goods)} · <bdi>${htmlText(a.phone)}</bdi></div></div>
      <div class="row wrapf"><button class="btn sm" onclick="reviewSeller('${htmlText(a.id)}','approve',this)">${t('Approve','موافقة')}</button>
      <button class="btn line sm" onclick="reviewSeller('${htmlText(a.id)}','reject',this)">${t('Reject','رفض')}</button></div></div>`).join('')
      ||htmlText(t('No pending applications.','لا توجد طلبات قيد المراجعة.'));
  }catch{panel.textContent=t('Could not load applications.','تعذّر تحميل الطلبات.');}
}
function reviewSeller(id,decision,button){
  return once('seller-review-'+id,async()=>{
    button.disabled=true;
    try{
      const result=await api('/admin/seller-applications/'+id+'/'+decision,{method:'POST'});
      if(!result)throw new Error('Unavailable');
      await loadSellerReviews();
    }finally{button.disabled=false;}
  });
}

function telegramPanel(){
  const data=sellerState.data;
  if(!data)return '';
  const trial=data.telegram_demo;
  if(data.shared)return `<section class="seller-panel"><div class="row wrapf" style="gap:18px;align-items:center">
    <img src="${asset('judges/qr-bot.svg')}" alt="${t('QR code that opens the Telegram assistant as Umm Salem','رمز QR يفتح مساعد تيليجرام باسم أم سالم')}" style="width:132px;height:132px;background:#fff;border-radius:14px;padding:6px">
    <div style="flex:1;min-width:230px"><strong>${t('Try selling as Umm Salem on Telegram','جرّب البيع باسم أم سالم على تيليجرام')}</strong>
    <p class="small">${t('Scan with your phone, or press the button, then press Start. Send a photo and a voice note, or ask “how are my sales?”.','امسح الرمز بهاتفك أو اضغط الزر، ثم اضغط «ابدأ». أرسل صورة ورسالة صوتية، أو اسأل «كيف مبيعاتي؟».')}</p>
    <button class="btn gold" onclick="linkTelegram()">${t('Try on Telegram','جرّب على تيليجرام')}</button>
    <p class="small muted">${t('This demo store is shared. Products published here or on Telegram appear in the public shop.','هذا المتجر التجريبي مشترك، والمنتجات المنشورة هنا أو على تيليجرام تظهر في المتجر العام.')}</p></div></div></section>`;
  const note=trial?`<p class="small">${t('Demo mode: anything you add from Telegram stays private to this demo account and never reaches the public shop.','وضع التجربة: أي منتج تضيفه من تيليجرام يبقى خاصًا بحساب التجربة هذا ولا يظهر في المتجر العام.')}</p>`:'';
  if(data.telegram_linked)return `<section class="seller-panel"><div class="row between wrapf">
    <strong>${t('Telegram: linked','تيليجرام: مرتبط')}</strong>
    <span class="row gap">${trial?`<a class="btn gold sm" href="https://t.me/HalaBilDhafrabot" target="_blank" rel="noopener">${t('Open the assistant','افتح المساعد')}</a>`:''}
    <button class="btn line sm" onclick="unlinkTelegram()">${t('Unlink','إلغاء الربط')}</button></span>
  </div>${note}</section>`;
  const link=sellerState.telegram;
  return `<section class="seller-panel">
    ${trial?`<strong>${t('Try the Telegram assistant','جرّب مساعد تيليجرام')}</strong>
    <p class="small">${t('Press the button, then Start in Telegram. Send a voice note or text like “add 2 kg of dates for 60 dirhams” or “how are my sales?”.','اضغط الزر ثم «ابدأ» في تيليجرام. أرسل رسالة صوتية أو نصًا مثل «أضف تمرًا ٢ كيلو بـ٦٠ درهمًا» أو «كيف مبيعاتي؟».')}</p>`:''}
    <button class="btn gold" onclick="linkTelegram()">${trial?t('Try on Telegram','جرّب على تيليجرام'):t('Link my Telegram','اربط حسابي على تيليجرام')}</button>
    ${link?`<p class="small">${t('Press Start in Telegram, or use this backup code within 15 minutes.','اضغط «ابدأ» في تيليجرام، أو استخدم الرمز الاحتياطي خلال ١٥ دقيقة.')}
      <bdi><strong>${htmlText(link.code)}</strong></bdi></p>
      <a class="btn line sm" href="${htmlText(link.deep_link)}" target="_blank" rel="noopener">${t('Open Telegram','افتح تيليجرام')}</a>`:''}
    ${note}
  </section>`;
}
function linkTelegram(){
  return once('telegram-link',async()=>{
    const tab=window.open('about:blank','_blank');
    if(tab)tab.opener=null;
    try{
      const result=await api('/seller/telegram-code',{method:'POST'});
      if(!result||!/^\d{6}$/.test(result.code)||result.deep_link!=='https://t.me/HalaBilDhafrabot?start='+result.code){
        throw new Error('Telegram unavailable');
      }
      sellerState.telegram=result;renderSeller();
      if(tab)tab.location.replace(result.deep_link);
    }catch(error){tab?.close();throw error;}
  });
}
function unlinkTelegram(){
  return once('telegram-link',async()=>{
    if(!await api('/seller/telegram-link',{method:'DELETE'}))throw new Error('Telegram unavailable');
    delete sellerState.telegram;
    await refreshSellerWorkspace();
  });
}
/* The demo store is shared with the Telegram assistant, so the open dashboard follows it. */
setInterval(()=>{
  if(!document.hidden&&sellerState.data?.shared&&sellerState.edit===undefined&&!sellerState.pending&&$('#seller-content'))void refreshSellerWorkspace();
},15000);
addEventListener('focus',()=>{
  if(sellerState.telegram&&!sellerState.data?.telegram_linked&&$('#seller-telegram'))void refreshSellerWorkspace();
});
