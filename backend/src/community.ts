import {Router} from 'express';
import {z} from 'zod';
import {createRequire} from 'node:module';
import PDFDocument from 'pdfkit';
import {actor, assert, mutation} from './http.js';
import {pool, ref} from './db.js';
import {id, uuid, youthInput} from './rules.js';
export const community=Router();
const require=createRequire(import.meta.url);
community.post('/youth/applications',async(req,res)=>{
  const y=youthInput.parse(req.body),user=await actor(req);
  res.status(201).json(await mutation(req,user.id,async db=>{
    const {rows:[row]}=await db.query(`INSERT INTO youth_applications
      (ref,user_id,name,age,phone,area,roles,skill,langs,has_farm,can_drive,days,hours_per_week,
        guardian_name,guardian_phone,guardian_consent_status,consent)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,true)
      RETURNING id,ref,status,guardian_consent_status`,
      [ref('DY'),user.id,y.name,y.age,y.phone,y.area,y.roles,y.skill,y.langs,y.has_farm,y.can_drive,y.days,y.hours_per_week,
        y.age<18?y.guardian_name:null,y.age<18?y.guardian_phone:null,y.guardian_consent_status]);
    return row;
  }));
});
async function talent(user:Awaited<ReturnType<typeof actor>>, key:string) {
  const {rows:[row]}=await pool.query(`SELECT a.id,a.name,a.roles,a.skill,a.langs,a.area,a.age,a.consent,a.guardian_consent_status,
    coalesce(sum(t.hours),0)::float AS hours, round(avg(t.rating),2)::float AS rating,count(t.id)::int AS task_count
    FROM youth_applications a LEFT JOIN youth_tasks t ON t.youth_id=a.id
    WHERE a.id=$1 AND (a.user_id=$2 OR $3) GROUP BY a.id`,[key,user.id,user.role==='admin']);
  assert(row,404,'Youth profile not found');
  assert(row.consent&&(row.age>=18||row.guardian_consent_status==='approved'),403,'Guardian consent required');
  const {age,consent,guardian_consent_status,...profile}=row;
  return profile;
}
community.get('/youth/:id/profile',async(req,res)=>res.json(await talent(await actor(req),uuid.parse(req.params.id))));
community.get('/youth/:id/certificate.pdf',async(req,res)=>{
  const y=await talent(await actor(req),uuid.parse(req.params.id));
  const pdf=new PDFDocument({size:'A4',margin:64});
  res.type('application/pdf');
  res.attachment('dhafra-youth-certificate.pdf');
  pdf.pipe(res);
  pdf.fontSize(27).text('Dhafra Youth', {align:'center'}).moveDown();
  pdf.fontSize(20).text('Certificate of participation',{align:'center'}).moveDown();
  if (/\p{Script=Arabic}/u.test(y.name)) pdf.font(require.resolve('@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2'));
  pdf.fontSize(14).text(y.name,{align:'center'}).moveDown();
  pdf.font('Helvetica');
  pdf.text(`Recorded service: ${y.hours} hours across ${y.task_count} tasks.`,{align:'center'}).moveDown(3);
  pdf.rect(155,320,285,85).stroke();
  pdf.text('Proposed – youth council stamp',155,355,{width:285,align:'center'});
  pdf.end();
});
community.get('/dashboards/family/:producerId',async(req,res)=>{
  const producer=id.parse(req.params.producerId),user=await actor(req);
  assert(user.role==='admin'||user.role==='family'&&user.org===producer,403,'Producer access denied');
  const {rows:[metrics]}=await pool.query(`SELECT count(DISTINCT o.id)::int AS orders,
    coalesce(sum((i->>'quantity')::int*(i->>'price_aed')::numeric),0)::float AS sales_aed
    FROM orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) i WHERE i->>'producer_id'=$1`,[producer]);
  const {rows:products}=await pool.query('SELECT id,name_en,name_ar,stock FROM products WHERE producer_id=$1 ORDER BY id',[producer]);
  res.json({producer_id:producer,...metrics,products});
});
community.get('/dashboards/partner/:partnerId',async(req,res)=>{
  const partner=id.parse(req.params.partnerId),user=await actor(req);
  assert(user.role==='admin'||user.role==='partner'&&user.org===partner,403,'Partner access denied');
  const {rows:[row]}=await pool.query('SELECT id,name,commission_pct FROM partners WHERE id=$1',[partner]);
  assert(row,404,'Partner not found');
  const {rows:bookings}=await pool.query(`SELECT b.ref,b.date::text,b.adults,b.children,b.total_aed,
    CASE WHEN length(trim(u.name))>0 THEN left(trim(u.name),1)||'•••' ELSE 'Guest' END AS guest
    FROM bookings b JOIN users u ON u.id=b.user_id WHERE b.partner_id=$1 ORDER BY b.date DESC`,[partner]);
  const sales=bookings.reduce((a,b)=>a+Number(b.total_aed),0);
  res.json({partner:row,bookings,sales_aed:sales,commission_aed:Math.round(sales*Number(row.commission_pct))/100});
});
community.get('/dashboards/impact',async(_req,res)=>{
  const {rows:[row]}=await pool.query(`SELECT (SELECT count(*)::int FROM orders) AS orders,
    (SELECT count(*)::int FROM bookings) AS bookings,(SELECT count(*)::int FROM producers) AS producers,
    (SELECT count(*)::int FROM youth_applications) AS youth_applications,
    (SELECT coalesce(sum(hours),0)::float FROM youth_tasks) AS youth_hours,
    (SELECT coalesce(sum(-delta),0)::int FROM points_ledger WHERE reason='donate') AS points_donated`);
  res.json(row);
});
const funding=z.object({who:z.enum(['family','farm','elder','youth']),need:z.enum(['equip','cold','pack','grow']),
  stage:z.enum(['idea','home','shop']),emirati:z.boolean()});
community.post('/funding/match',async(req,res)=>{
  const p=funding.parse(req.body);
  const scores:Record<string,[number,string]>={
    kf:[(p.emirati?40:0)+(p.stage!=='idea'?25:15)+(['equip','grow'].includes(p.need)?25:15),'UAE nationality, business stage and equipment or growth need'],
    edb:[(p.stage==='shop'?40:20)+(['grow','cold'].includes(p.need)?30:15)+(p.who==='farm'?15:5),'Business registration, agriculture and growth or cold storage'],
    adafsa:[(p.who==='farm'?55:10)+(['cold','equip'].includes(p.need)?20:10),'Farm ownership and equipment or cold storage'],
    innov:[(p.who==='youth'?60:10)+(p.stage==='idea'?25:5),'Youth entrepreneurship and early-stage training']
  };
  const {rows}=await pool.query('SELECT id,name_en,name_ar,desc_en,desc_ar,url FROM funding_programmes');
  const programmes=rows.filter(x=>Object.hasOwn(scores,x.id)).map(x=>({...x,score:Math.min(95,scores[x.id][0]),reason:scores[x.id][1]})).sort((a,b)=>b.score-a.score);
  res.json({programmes,disclaimer:'Suggestions only; eligibility is decided by each programme'});
});
