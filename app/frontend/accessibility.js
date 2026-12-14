const accessControls = [
  {key:'contrast',icon:'◐',label:['Contrast','التباين'],options:[['Default','افتراضي'],['High','مرتفع'],['Dark','داكن']]},
  {key:'links',icon:'↗︎',label:['Highlight links','إبراز الروابط']},
  {key:'text',icon:'A+',label:['Text size','حجم النص'],options:[['Default','افتراضي'],['Large','كبير'],['Larger','أكبر']]},
  {key:'spacing',icon:'↔',label:['Text spacing','تباعد النص'],options:[['Default','افتراضي'],['Wide','واسع'],['Wider','أوسع']]},
  {key:'motion',icon:'‖',label:['Pause animations','إيقاف الحركة']},
  {key:'images',icon:'▧',label:['Hide images','إخفاء الصور']},
  {key:'font',icon:'Aa',label:['Readable font','خط سهل القراءة']},
  {key:'pointer',icon:'➤',label:['Large pointer','تكبير المؤشر']},
  {key:'height',icon:'↕',label:['Line height','تباعد الأسطر'],options:[['Default','افتراضي'],['1.8×','١٫٨×'],['2×','٢×']]},
  {key:'hints',icon:'ⓘ',label:['Control hints','تلميحات عناصر التحكم']},
  {key:'alignment',icon:'☰',label:['Text alignment','محاذاة النص'],options:[['Default','افتراضية'],['Start','البداية'],['Center','الوسط']]},
  {key:'saturation',icon:'◑',label:['Color saturation','تَشبّع الألوان'],options:[['Default','افتراضي'],['Low','منخفض'],['Grayscale','تدرّج رمادي']]}
];
const accessStorageKey='hd_accessibility';
function readAccessPreferences(){
  try {
    const stored=JSON.parse(localStorage.getItem(accessStorageKey)||'{}');
    return Object.fromEntries(accessControls.map(control=>{
      const value=stored?.[control.key];
      return [control.key,Number.isInteger(value)&&value>0&&value<(control.options?.length||2)?value:0];
    }).concat([['panel',stored?.panel===1?1:0]]));
  }catch{return {};}
}
let accessPreferences=readAccessPreferences();
function applyAccessPreferences(){
  for(const control of accessControls){
    const name='data-a11y-'+control.key,value=accessPreferences[control.key];
    if(value)document.documentElement.setAttribute(name,value);
    else document.documentElement.removeAttribute(name);
  }
  document.getElementById('access-panel').classList.toggle('access-panel-large',accessPreferences.panel===1);
  try{localStorage.setItem(accessStorageKey,JSON.stringify(accessPreferences));}catch{}
}
function renderAccessPanel(){
  const dialog=$('#access-panel'), trigger=$('#access-trigger');
  trigger.setAttribute('aria-label',t('Accessibility settings','إعدادات إمكانية الوصول'));
  trigger.title=t('Accessibility settings','إعدادات إمكانية الوصول');
  trigger.innerHTML=I('wheelchair',28);
  dialog.innerHTML=`<header class="access-head">
    <div><img src="${asset('hala-logo.png')}" alt=""><h2 id="access-title">${t('Accessibility settings','إمكانية الوصول')}</h2></div>
    <button type="button" class="access-close" aria-label="${t('Close','إغلاق')}" onclick="$('#access-panel').close()">×</button>
  </header>
  <div class="access-body">
    <label class="access-zoom"><input type="checkbox" id="access-panel-size" ${accessPreferences.panel?'checked':''}> ${t('Enlarge this panel','تكبير هذه اللوحة')}</label>
    <div class="access-options">${accessControls.map(control=>{
      const value=accessPreferences[control.key]||0,label=L2(control.label);
      const state=control.options?L2(control.options[value]):value?t('On','مفعّل'):t('Off','متوقف');
      return `<button type="button" class="access-option" data-access-control="${control.key}" data-active="${Boolean(value)}" ${control.options?`aria-label="${label} · ${state}"`:`aria-pressed="${Boolean(value)}"`}>
       <span class="access-icon" aria-hidden="true">${control.icon}</span>
       <strong>${label}</strong><small ${control.options?'aria-hidden="true"':''}>${state}</small></button>`;
    }).join('')}</div>
  </div>
  <footer class="access-foot"><button type="button" class="btn line" id="access-reset">${t('Reset settings','إعادة ضبط الإعدادات')}</button>
    <span id="access-status" class="access-sr" role="status"></span></footer>`;
}
function initAccessibility(){
  const dialog=$('#access-panel'),trigger=$('#access-trigger');
  renderAccessPanel();
  applyAccessPreferences();
  trigger.onclick=()=>{
    if(dialog.open){dialog.close();return;}
    closeAll();
    renderAccessPanel();
    dialog.showModal();
    trigger.setAttribute('aria-expanded','true');
  };
  dialog.addEventListener('close',()=>{
    trigger.setAttribute('aria-expanded','false');
    trigger.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
    if(event.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
      return;
    }
    const key=event.target.closest('[data-access-control]')?.dataset.accessControl;
    if(key){
      const control=accessControls.find(item=>item.key===key);
      accessPreferences[key]=((accessPreferences[key]||0)+1)%(control.options?.length||2);
      applyAccessPreferences();
      const value=accessPreferences[key];
      const state=control.options?L2(control.options[value]):value?t('On','مفعّل'):t('Off','متوقف');
      const button=event.target.closest('[data-access-control]');
      button.dataset.active=String(Boolean(value));
      button.querySelector('small').textContent=state;
      if(control.options)button.setAttribute('aria-label',L2(control.label)+' · '+state);
      else button.setAttribute('aria-pressed',String(Boolean(value)));
      $('#access-status').textContent=L2(control.label)+' · '+state;
    }else if(event.target.closest('#access-reset')){
      accessPreferences={};
      applyAccessPreferences();
      renderAccessPanel();
      $('#access-reset').focus({preventScroll:true});
      $('#access-status').textContent=t('Accessibility settings reset','أُعيد ضبط إعدادات إمكانية الوصول');
    }
  });
  dialog.addEventListener('change',event=>{
    if(event.target.id==='access-panel-size'){accessPreferences.panel=Number(event.target.checked);applyAccessPreferences();}
  });
  document.addEventListener('keydown',event=>{
    if(event.altKey&&event.shiftKey&&event.code==='KeyA'&&!event.repeat){event.preventDefault();trigger.click();}
  });
  const tip=$('#access-tip');
  const hintSelector='button,a,input,select,textarea,[role="button"],[onclick],img';
  function showHint(target){
    if(!accessPreferences.hints||dialog.open)return;
    if(!target)return;
    const description=target.getAttribute('aria-label')||target.getAttribute('title')||target.getAttribute('alt')||
      target.labels?.[0]?.textContent||target.getAttribute('placeholder')||
      (target.matches('a,button,[role="button"],[onclick]')?target.textContent.trim().replace(/\s+/g,' ').slice(0,130):'');
    if(!description?.trim())return;
    tip.textContent=description.trim();
    tip.hidden=false;
    const r=target.getBoundingClientRect();
    tip.style.left=Math.max(8,Math.min(r.left,window.innerWidth-tip.offsetWidth-8))+'px';
    tip.style.top=(r.bottom+tip.offsetHeight+12<window.innerHeight?r.bottom+6:Math.max(8,r.top-tip.offsetHeight-6))+'px';
  }
  for(const type of ['focusin','mouseover','pointerdown'])document.addEventListener(type,event=>{
    showHint(event.target.closest(hintSelector));
  });
  document.addEventListener('focusout',()=>{tip.hidden=true;});
  document.addEventListener('mouseout',event=>{
    const target=event.target.closest('a,button,input,select,textarea,[role="button"],[onclick],img');
    if(!target||!target.contains(event.relatedTarget))tip.hidden=true;
  });
  window.addEventListener('scroll',()=>{
    tip.hidden=true;
    if(document.activeElement?.matches(':focus-visible'))showHint(document.activeElement.closest(hintSelector));
  },true);
  window.addEventListener('hashchange',()=>{tip.hidden=true;});
  trigger.addEventListener('click',()=>{tip.hidden=true;});
}
