import { z } from 'zod';
import { pool } from './db.js';
import { remember } from './crowd.js';
import { lang, language } from './domain.js';
import type { Lang } from './catalog.js';
export const fundingInput=z.object({
  who:z.enum(['family','farm','elder','youth','maker']),
  need:z.enum(['equip','cold','pack','grow','training','market']),
  stage:z.enum(['idea','home','shop']),
  emirati:z.boolean(),
  area:z.enum(['dhafra','abudhabi','other']).optional(),
  budget:z.enum(['none','small','medium','large','unknown']).optional(),
  readiness:z.enum(['none','plan','records']).optional(),lang
});
type Fact = 'who'|'need'|'stage'|'emirati';
type Rule = {field:Fact; values:(string|boolean)[]; yes:number; no:number; reason:[string,string]};
export const fundingRules: Record<string,Rule[]> = {
  kf:[
    {field:'emirati',values:[true],yes:40,no:0,reason:['You indicated UAE nationality.','ذكرت أنك مواطن إماراتي.']},
    {field:'stage',values:['home','shop'],yes:25,no:15,reason:['You already sell or operate a business.','بدأت البيع أو تشغيل مشروع.']},
    {field:'need',values:['equip','grow'],yes:25,no:15,reason:['Equipment or business growth aligns with the programme focus.','المعدات أو توسعة المشروع تتماشى مع مجال البرنامج.']}
  ],
  edb:[
    {field:'stage',values:['shop'],yes:40,no:20,reason:['You indicated your business is registered.','ذكرت أن مشروعك مسجّل.']},
    {field:'need',values:['grow','cold'],yes:30,no:15,reason:['Growth or cold storage can fit business financing.','التوسّع أو التخزين المبرد قد يناسب تمويل الأعمال.']},
    {field:'who',values:['farm'],yes:15,no:5,reason:['Agriculture is a priority sector.','الزراعة من القطاعات ذات الأولوية.']}
  ],
  adafsa:[
    {field:'who',values:['farm'],yes:55,no:10,reason:['You identified as a farm owner.','عرّفت نفسك بصفتك صاحب مزرعة.']},
    {field:'need',values:['cold','equip'],yes:20,no:10,reason:['You need farm equipment or cold storage support.','تحتاج إلى دعم للمعدات أو التخزين المبرد.']}
  ],
  innov:[
    {field:'who',values:['youth'],yes:60,no:10,reason:['The training targets young entrepreneurs.','يستهدف التدريب رواد الأعمال الشباب.']},
    {field:'stage',values:['idea'],yes:25,no:5,reason:['Training can help you develop your idea.','قد يساعدك التدريب على تطوير فكرتك.']}
  ]
};
const checks:Record<string,[string,string]> = {
  kf:['Confirm UAE nationality, Abu Dhabi business requirements and the documents for the specific funding product.','تحقّق من شرط الجنسية ومتطلبات المشروع في أبوظبي ومستندات المنتج التمويلي المحدد.'],
  edb:['Ask the bank to confirm your eligible sector, registration and financing documents.','اطلب من المصرف تأكيد أهلية القطاع والتسجيل ومستندات التمويل.'],
  adafsa:['Ask ADAFSA to confirm which services apply to your farm and what documentation is required.','اطلب من الهيئة تحديد الخدمات المناسبة لمزرعتك والمستندات المطلوبة.'],
  innov:['Confirm registration dates and participation conditions with the Youth Council. This is a training option.','تأكد من مواعيد التسجيل وشروط المشاركة مع مجلس الشباب. هذا خيار تدريبي.']
};
export const fundingDisclaimer = (locale:Lang)=>language(locale,'Suggestions only; eligibility is decided by each programme','اقتراحات فقط؛ تحدّد كل جهة أهلية المتقدمين لبرنامجها.');
const fundingProgrammes=remember(5*60_000,async()=>(await pool.query('SELECT * FROM funding_programmes ORDER BY id')).rows);
export async function matchFunds(profile:z.infer<typeof fundingInput>) {
  const rows=await fundingProgrammes.get();
  const programmes=rows.map(f=>{
    const rules = f.rules as Rule[];
    const matched=rules.filter(r=>r.values.includes(profile[r.field]));
    const score=rules.reduce((sum,r)=>sum+(matched.includes(r)?r.yes:r.no),0);
    let reason=matched.map(r=>language(profile.lang,...r.reason)).join(' ') || language(profile.lang,'Few indicators match the programme focus.','المؤشرات المتوافقة مع مجال البرنامج محدودة.');
    if(profile.need==='training'&&f.id==='innov')reason+=' '+language(profile.lang,'You are looking for training or advice.','ذكرت أنك تبحث عن تدريب أو استشارة.');
    const extra=profile.budget==='unknown'?language(profile.lang,'Estimate the amount you need before applying.','قدّر المبلغ الذي تحتاجه قبل التقديم.'):
      profile.budget==='none'&&['kf','edb'].includes(f.id)?language(profile.lang,'Ask whether advice is available without financing.','اسأل عن إمكانية الحصول على استشارة دون تمويل.'):'';
    const area=profile.area==='other'?language(profile.lang,'Confirm it covers your emirate.','تحقّق من أن نطاق البرنامج يشمل إمارتك.'):'';
    const docs=profile.readiness==='none'?language(profile.lang,'Start with a project outline and a cost estimate.','ابدأ بملخّص للمشروع وتقدير للتكلفة.'):'';
    const next=[language(profile.lang,...(checks[f.id]??['Check the programme requirements.','راجع شروط البرنامج.'])),extra,area,docs].filter(Boolean).join(' ');
    const adjusted=profile.need==='training'&&f.id==='innov'?Math.min(95,score+10):score;
    const prerequisite=(f.id==='kf'||f.id==='innov')&&!profile.emirati;
    return {id:f.id,name:language(profile.lang,f.name_en,f.name_ar),description:language(profile.lang,f.desc_en,f.desc_ar),url:f.url,
      score:prerequisite?Math.min(adjusted,30):adjusted, reason:prerequisite?language(profile.lang,'The programme targets UAE nationals.','يستهدف البرنامج المواطنين الإماراتيين.'):reason,
      next_step:next,
      status:prerequisite?'criteria_gap':adjusted>=60?'potential_match':'needs_review'};
  }).sort((a,b)=>b.score-a.score);
  return {programmes,disclaimer:fundingDisclaimer(profile.lang)};
}
