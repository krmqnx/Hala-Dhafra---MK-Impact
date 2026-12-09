import {z} from 'zod';
import demo from './demo.json' with {type:'json'};
export const id = z.string().regex(/^[a-z0-9-]{1,80}$/);
export const uuid = z.uuid();
export const day = z.iso.date();
export const phone = z.string().trim().transform(v=>v.replace(/[\s()-]/g,'')).pipe(z.string().regex(/^\+?\d{7,15}$/));
export const label = z.string().trim().min(1).max(120);
export const lang = z.enum(['en','ar']);
export const ship = z.enum(['qafila','hotel','farm']);
export const party = {adults:z.number().int().min(1).max(12),children:z.number().int().min(0).max(10)};
export const planInput = z.object({
  acts:z.array(z.enum(['breakfast','farm','apiary','sadu','tasting','dunes'])).min(1).max(6),
  date:day, length:z.enum(['half','full','weekend']), ...party, budget:z.number().int().min(0).max(50000), lang:lang.default('en')
});
export const youthInput = z.object({
  name:label,age:z.number().int().min(13).max(35),phone,area:label,roles:z.array(label).min(1).max(12),
  skill:z.string().trim().max(200).default(''),langs:z.array(z.enum(['ar','en','ur','hi'])).min(1).max(4),
  has_farm:z.boolean().default(false),can_drive:z.boolean().default(false),
  days:z.array(label).max(7).default([]),hours_per_week:z.number().int().min(1).max(40).default(6),
  guardian_name:label.optional(),guardian_phone:phone.optional(),consent:z.literal(true)
}).superRefine((d,ctx) => {
  if (d.age >= 18) return;
  for (const key of ['guardian_name','guardian_phone'] as const)
    if (!d[key]) ctx.addIssue({code:'custom',path:[key],message:'Required for applicants under 18'});
}).transform(d=>({...d, can_drive:d.age>=18 && d.can_drive, guardian_consent_status:d.age<18?'pending':'not_needed'}));
export const rewards = [2000,5000,12000,25000,50000];
const DAY = 86400000;
const OFFSET = 4*3600000;
export const dubaiDay = (date:Date) => new Date(+date+OFFSET).toISOString().slice(0,10);
export const dubaiTime = (date:string, time:string) => new Date(date+'T'+time+':00+04:00');
export function nextQafila(now:Date) {
  const local = new Date(+now+OFFSET);
  const days = (4-local.getUTCDay()+7)%7 || 7;
  const thursday = dubaiDay(new Date(+now+days*DAY));
  const cutoff = dubaiTime(thursday,'20:00').getTime()-DAY;
  return new Date(+dubaiTime(thursday,'15:00')+(+now>cutoff?7*DAY:0));
}
export function priceOrder(items:{price_aed:number|string, quantity:number, chilled:boolean, type:string}[], method:z.infer<typeof ship>,
  lastVisit:Date|null, now:Date) {
  const cents = items.map(x=>Math.round(Number(x.price_aed)*100)*x.quantity);
  const subtotal = cents.reduce((a,b)=>a+b,0);
  const chilled = items.some(x=>x.chilled);
  const dry = items.some(x=>!x.chilled);
  const delivery_fee = subtotal>=29900 ? 0 : (chilled?18:0)+(dry&&method==='qafila'?12:0);
  const returned = lastVisit!==null && +lastVisit<=+now && +now-+lastVisit<=90*DAY;
  const points_earned = Math.round(items.reduce((sum,x,i)=>sum+cents[i]*5*(x.type==='elder'||x.type==='family'?2:1),0)/100*(returned?3:1));
  return {subtotal:subtotal/100,delivery_fee,total:subtotal/100+delivery_fee,points_earned,chilled};
}
export function expectedStages(o:{created_at:Date,eta:Date,ship:string}) {
  const date = dubaiDay(o.eta), prev = dubaiDay(new Date(+o.eta-DAY));
  const at = (d:string,h:string) => dubaiTime(d,h);
  const common = {placed:o.created_at,paid:new Date(+o.created_at+60000)};
  if (o.ship==='farm') return {...common,packing:at(prev,'10:00'),ready:at(date,'08:00'),picked_up:at(date,'16:00')};
  return {...common,packing:new Date(Math.max(+o.created_at+3600000,+at(prev,'09:00'))),collected:at(prev,'16:00'),on_qafila:at(date,'07:00'),delivered:at(date,'15:00')};
}
export function buildPlan(p:z.infer<typeof planInput>) {
  const order = ['breakfast','farm','apiary','sadu','tasting','dunes'];
  const selected = order.filter(k=>p.acts.some(x=>x===k));
  const keys = selected.slice(0,{half:2,full:4,weekend:6}[p.length]);
  let minutes = p.acts.includes('breakfast')?480:540, dayIndex = 0;
  const rows = keys.map((k,i)=>{
    if (p.length==='weekend' && i===Math.ceil(keys.length/2)) {dayIndex=1; minutes=480;}
    if (k==='dunes' && minutes<900) minutes=900+minutes%60;
    const activity = demo.activities.find(a=>a[0]===k)!;
    const start = new Date(+dubaiTime(p.date,'00:00')+(dayIndex*1440+minutes)*60000);
    minutes += Number(activity[4])+40;
    return {id:k,activity,start,cost:Math.round(Number(activity[3])*(p.adults+p.children/2))};
  });
  const total = rows.reduce((sum,r)=>sum+r.cost,0);
  const t = (en:string,ar:string) => p.lang==='ar'?ar:en;
  const aed = (n:number) => p.lang==='ar'?n.toLocaleString('en-US')+' درهم':'AED '+n.toLocaleString('en-US');
  const tips = [];
  if (total>p.budget) {
    const largest = [...rows].sort((a,b)=>b.cost-a.cost)[0];
    tips.push(t('Over budget by ','أعلى من ميزانيتك بـ ')+aed(total-p.budget)+t('. Removing “'+largest.activity[1]+'” brings it to ','. إذا حذفت «'+largest.activity[2]+'» يصبح الإجمالي ')+aed(total-largest.cost)+'.');
  }
  if (p.children && p.acts.includes('farm')) tips.push(t('Kids pick their own dates and take 1 kg home.','يجني الأطفال تمرهم بأنفسهم ويأخذون كيلو للبيت.'));
  if (p.acts.includes('dunes')) tips.push(t('The dunes trip runs with a licensed Arabiers guide, timed for sunset.','رحلة الكثبان مع مرشد مرخّص من أرابيرز، وموعدها مع الغروب.'));
  tips.push(t('Order honey or dates now and pick them up fresh on the day.','اطلب العسل أو التمر الآن واستلمه طازجًا يوم الزيارة.'));
  if (selected.length>keys.length) tips.push(t('Some activities did not fit this length. Choose a full day or weekend to add them.','بعض الأنشطة لم تتّسع لهذه المدة. اختر يومًا كاملًا أو عطلة لإضافتها.'));
  return {rows,total,points:total*5,tips,over_budget:total>p.budget};
}
