import { z } from 'zod';
import { catalog, type Lang } from './catalog.js';
import { ApiError } from './db.js';
export const date = z.iso.date();
export const uid = z.uuid();
export const requestId = uid.optional();
export const lang = z.enum(['en','ar']).default('en');
const DAY = 86_400_000;
const DUBAI = 4 * 3600_000;
export function nextQafila(now = new Date()) {
  const local = new Date(+now + DUBAI);
  const days = (4 - local.getUTCDay() + 7) % 7 || 7;
  let thursday = Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+days) - DUBAI;
  if (+now > thursday - 4 * 3600_000) thursday += 7 * DAY;
  return new Date(thursday + 15 * 3600_000);
}
export function expectedStages(ship:string, eta:Date, at:Date) {
  const midnight = Math.floor((+eta+DUBAI)/DAY)*DAY-DUBAI;
  const time = (hour:number, previous=false) => new Date(Math.max(+at,midnight+hour*3600_000-(previous?DAY:0)));
  return ship==='farm'
    ? {placed:at,paid:new Date(+at+60_000),packing:time(10,true),ready:time(8),picked_up:time(16)}
    : {placed:at,packing:new Date(Math.max(+at+3600_000,+time(9,true))),collected:time(16,true),on_qafila:time(7),delivered:time(15)};
}
export const orderInput = z.object({
  items:z.array(z.tuple([z.string().regex(/^[a-z0-9-]{1,80}$/),z.number().int().min(1).max(99)])).min(1).max(50),
  ship:z.enum(['qafila','hotel','farm']), pay_method:z.enum(['card','cash','points']), points_used:z.number().int().min(0).max(10_000_000).multipleOf(100).default(0),
  visit_date:date.optional(), pickup_place:z.string().trim().max(80).regex(/^[^<>\u0000-\u001f]*$/).optional(), request_id:requestId
}).superRefine((x,ctx)=>{
  if (new Set(x.items.map(([id])=>id)).size!==x.items.length) ctx.addIssue({code:'custom',path:['items'],message:'Duplicate products'});
  if (x.ship==='farm' && x.pickup_place && !['farm','apiary'].includes(x.pickup_place)) ctx.addIssue({code:'custom',path:['pickup_place'],message:'Unknown pickup place'});
});
type OrderInput = z.infer<typeof orderInput>;
export type PricedProduct = {id:string;producer_id:string;price_aed:number|string;type:string;chilled:boolean;stock:number|null};
export function priceOrder(input:OrderInput, products:PricedProduct[], available:number, last:Date|null, now=new Date()) {
  let cents=0, basePoints=0, cold=false, dry=false;
  const ship = products.some(p=>p.chilled) ? 'qafila' : input.ship;
  const items = input.items.map(([id,quantity])=>{
    const p=products.find(item=>item.id===id);
    if (!p || (p.stock!==null && p.stock<quantity)) throw new ApiError(409,'Product unavailable','OUT_OF_STOCK');
    const unit=Math.round(Number(p.price_aed)*100);
    cents+=unit*quantity;
    basePoints+=unit*quantity*5*(['elder','family'].includes(p.type)?2:1)/100;
    cold ||= p.chilled;
    dry ||= !p.chilled;
    return {id,quantity,producer_id:p.producer_id,unit_price:unit/100,ship:p.chilled?'qafila':input.ship};
  });
  const subtotal=cents/100;
  const delivery_fee=subtotal>=299?0:(cold?18:0)+(dry&&input.ship==='qafila'?12:0);
  const total=Math.round((subtotal+delivery_fee)*100)/100;
  const eligibleReturn = last && +now>=+last && +now-+last<=90*DAY;
  const points_earned=Math.floor(basePoints*(eligibleReturn?3:1));
  if (input.points_used>available || input.points_used>total*100) throw new ApiError(409,'Insufficient points or redemption exceeds total','POINTS');
  const due=Math.round((total-input.points_used/100)*100)/100;
  if (due>0&&input.pay_method==='points') throw new ApiError(400,'Choose a payment method for the remaining amount');
  const farm = items.some(item=>item.ship==='farm');
  if (farm && (!input.visit_date || !input.pickup_place || input.visit_date<new Date(+now+DUBAI).toISOString().slice(0,10))) throw new ApiError(400,'Select a valid pickup date and location');
  // Hotel pick-up: the sample partner hotel, or the name of the hotel the buyer is staying at.
  // Read per item, because in a mixed cart the chilled food still goes by Qafila.
  const hotel = items.some(item=>item.ship==='hotel');
  if (hotel && !input.pickup_place) throw new ApiError(400,'Choose the hotel for pick-up');
  return {items,subtotal,delivery_fee,total,due,points_used:input.points_used,points_earned,chilled:cold,ship,
    pay_method:due===0?'points':input.pay_method,visit_date:farm?input.visit_date:null,pickup_place:farm||hotel?input.pickup_place:null,
    eta:ship==='farm'?new Date(input.visit_date+'T12:00:00+04:00'):nextQafila(now)};
}
const short = z.string().trim().min(1).max(80);
export const phone = z.string().trim().regex(/^\+?[0-9][0-9 ()-]{5,24}$/).refine(v=>v.replace(/\D/g,'').length>=7&&v.replace(/\D/g,'').length<=15);
export const youthInput=z.object({
  name:short,email:z.email().max(254),preferred_contact:z.enum(['email','phone']).default('email'),motivation:z.string().trim().max(600).optional(),age:z.number().int().min(13).max(35),phone,area:short,roles:z.array(short).min(1).max(12),skill:z.string().trim().max(300).optional(),
  langs:z.array(short).min(1).max(8),has_farm:z.boolean().default(false),can_drive:z.boolean().default(false),days:z.array(short).max(7),hours_per_week:z.number().int().min(1).max(40),
  guardian_name:short.optional(),guardian_phone:phone.optional(),consent:z.literal(true),request_id:requestId
}).superRefine((x,ctx)=>{
  if(x.age<18&&x.can_drive) ctx.addIssue({code:'custom',path:['can_drive'],message:'Driving requires age 18 or over'});
  if(x.age<18) for (const key of ['guardian_name','guardian_phone'] as const) {
    if(!x[key]) ctx.addIssue({code:'custom',path:[key],message:'Required for applicants under 18'});
  }
});
export function guardianStatus(age:number) { return age<18?'pending':'not_needed'; }
export const planInput=z.object({
  acts:z.array(z.string().refine(id=>catalog.activities.some(a=>a[0]===id))).min(1).max(6),
  date,length:z.enum(['half','full','weekend']),adults:z.number().int().min(1).max(30),children:z.number().int().min(0).max(30),
  budget:z.number().min(0).max(100_000),lang
});
/** Approximate driving minutes between the areas where activities are hosted. */
const DRIVE:Record<string,number>={
  'liwa|madinat-zayed':50,'ghayathi|madinat-zayed':100,'madinat-zayed|sila':150,'madinat-zayed|moreeb':80,
  'ghayathi|liwa':100,'liwa|sila':180,'liwa|moreeb':30,'ghayathi|sila':80,'ghayathi|moreeb':130,'moreeb|sila':210
};
const PLACE:Record<string,string>={breakfast:'madinat-zayed',farm:'liwa',apiary:'sila',sadu:'ghayathi',tasting:'liwa',dunes:'moreeb'};
export const driveMinutes=(from:string,to:string)=>PLACE[from]===PLACE[to]?0:DRIVE[[PLACE[from],PLACE[to]].sort().join('|')];
type Slot={id:string;day:number;minute:number;drive:number};
const PACE={half:{stops:2,span:360,days:1},full:{stops:4,span:720,days:1},weekend:{stops:6,span:720,days:2}} as const;
/**
 * Picks the order that fits the most activities and then needs the least driving. Breakfast opens a day at 8:00,
 * the dunes trip starts from 15:00 for sunset and closes a day, and everything else runs between 9:00 and 19:00.
 */
export function schedule(acts:string[],length:keyof typeof PACE):Slot[] {
  const pace=PACE[length], minutes=(id:string)=>catalog.activities.find(a=>a[0]===id)![4];
  let best:Slot[]=[], bestDrive=0;
  const visit=(slots:Slot[],left:string[],drive:number)=>{
    if(slots.length>best.length||(slots.length===best.length&&drive<bestDrive)){best=slots;bestDrive=drive;}
    if(slots.length===pace.stops)return;
    const last=slots.at(-1);
    for(const id of left){
      const rest=left.filter(x=>x!==id);
      if(last&&last.id!=='dunes'&&id!=='breakfast'){
        const road=driveMinutes(last.id,id);
        const ready=last.minute+minutes(last.id)+road+(road?10:0);
        const start=id==='dunes'?Math.max(900,ready):ready;
        // A half day with a sunset trip starts later, so waiting time is moved to the start of the day.
        const today=slots.filter(x=>x.day===last.day), wait=start-ready;
        const moved=wait&&today[0].id!=='breakfast'?slots.map(x=>x.day===last.day?{...x,minute:x.minute+wait}:x):slots;
        const first=moved.find(x=>x.day===last.day)!;
        const end=start+minutes(id);
        if((id!=='dunes'||start<=960)&&end<=1200&&end-first.minute<=pace.span)visit([...moved,{id,day:last.day,minute:start,drive:road}],rest,drive+road);
      }
      const day=last?last.day+1:0;
      if(day<pace.days)visit([...slots,{id,day,minute:id==='breakfast'?480:id==='dunes'?900:540,drive:0}],rest,drive);
    }
  };
  visit([],acts,0);
  return best;
}
export function buildPlan(input:z.infer<typeof planInput>) {
  const chosen=['breakfast','farm','apiary','sadu','tasting','dunes'].filter(id=>input.acts.includes(id));
  const slots=schedule(chosen,input.length), ids=slots.map(slot=>slot.id);
  const base=+new Date(input.date+'T00:00:00+04:00');
  const rows=slots.map(({id,day,minute,drive})=>{
    const activity=catalog.activities.find(a=>a[0]===id)!;
    return {id,title:activity[input.lang==='ar'?2:1],start:new Date(base+day*DAY+minute*60_000).toISOString(),
      time:`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`,drive_minutes:drive,
      cost:Math.round(activity[3]*(input.adults+input.children/2))};
  });
  const total=rows.reduce((sum,row)=>sum+row.cost,0);
  const ar=input.lang==='ar';
  const tips=[ar?'اطلب العسل أو التمر مسبقًا واستلمه يوم الزيارة.':'Order honey or dates ahead for pickup during your visit.'];
  if(input.children&&ids.includes('farm')) tips.unshift(ar?'يجني الأطفال تمرهم بأنفسهم في المزرعة.':'Children can pick dates on the farm.');
  if(ids.includes('dunes')) tips.push(ar?'رحلة الكثبان عند الغروب مع مرشد مرخّص.':'The dunes trip is timed for sunset with a licensed guide.');
  if(chosen.length>ids.length) {
    const missing=chosen.filter(id=>!ids.includes(id)).map(id=>catalog.activities.find(a=>a[0]===id)![ar?2:1]).join(ar?'، ':', ');
    tips.unshift(input.length==='weekend'?(ar?`لا يتسع الوقت مع القيادة بين المناطق لإضافة: ${missing}.`:`With the driving between areas there is no time left for: ${missing}.`)
      :(ar?`لا يتسع الوقت مع القيادة بين المناطق لإضافة: ${missing}. اختر مدة أطول.`:`With the driving between areas there is no time left for: ${missing}. Choose a longer visit.`));
  }
  if(total>input.budget) {
    const highest=rows.reduce((a,b)=>a.cost>=b.cost?a:b);
    tips.unshift(ar?`بحذف «${highest.title}» يصبح المجموع ${total-highest.cost} درهم.`:`Removing “${highest.title}” brings the total to AED ${total-highest.cost}.`);
  }
  return {rows,total,points:total*5,tips};
}
export const language = (value:Lang,en:string,ar:string)=>value==='ar'?ar:en;
