import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import { currentUser } from './auth.js';
import { ApiError, pool } from './db.js';
import { guardianStatus, uid, youthInput } from './domain.js';
import { key, ref } from './commerce.js';

export const communityRouter=Router();
const router=communityRouter;
router.post('/youth/applications',async(req,res)=>{
  const user=await currentUser(req), x=youthInput.parse(req.body);
  const {rows}=await pool.query(`INSERT INTO youth_applications(ref,user_id,name,age,phone,area,roles,skill,langs,has_farm,can_drive,days,hours_per_week,guardian_name,guardian_phone,guardian_consent_status,consent,request_id,email,preferred_contact,motivation)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,true,$17,$18,$19,$20)
    ON CONFLICT(user_id,request_id) DO UPDATE SET request_id=excluded.request_id
    RETURNING id,ref,status,guardian_consent_status`,
    [ref('DY'),user.id,x.name,x.age,x.phone,x.area,x.roles,x.skill,x.langs,x.has_farm,x.can_drive,x.days,x.hours_per_week,
      x.age<18?x.guardian_name:null,x.age<18?x.guardian_phone:null,guardianStatus(x.age),x.request_id,x.email,x.preferred_contact,x.motivation||null]);
  res.status(201).json({application:rows[0]});
});
async function youthProfile(id:string,userId:string) {
  const {rows}=await pool.query(`SELECT y.id,y.ref,y.name,y.roles,y.skill,y.area,y.status,y.guardian_consent_status,
    coalesce(sum(t.hours),0)::float AS hours,round(avg(t.rating),1)::float AS rating
    FROM youth_applications y LEFT JOIN youth_tasks t ON t.youth_id=y.id
    AND y.guardian_consent_status IN ('approved','not_needed') WHERE y.id=$1 AND y.user_id=$2 GROUP BY y.id`,[id,userId]);
  if(!rows[0]) throw new ApiError(404,'Application not found');
  return rows[0];
}
router.get('/dashboards/role',async(req,res)=>{
  const user=await currentUser(req);
  if(user.role==='youth'){
    const {rows:[application]}=await pool.query(`SELECT id FROM youth_applications WHERE user_id=$1 ORDER BY created_at DESC,id LIMIT 1`,[user.id]);
    if(!application){res.json({application:null,tasks:[]});return;}
    const [profile,{rows:tasks}]=await Promise.all([
      youthProfile(application.id,user.id),
      pool.query(`SELECT t.id,t.type,t.hours::float,t.scheduled_for,p.name_en,p.name_ar,p.area,o.ref
        FROM youth_tasks t JOIN youth_applications a ON a.id=t.youth_id
        LEFT JOIN producers p ON p.id=t.producer_id LEFT JOIN orders o ON o.id=t.order_id
        WHERE a.id=$1 AND a.user_id=$2 AND a.guardian_consent_status IN ('approved','not_needed')
        ORDER BY t.scheduled_for NULLS LAST,t.created_at`,[application.id,user.id])
    ]);
    res.json({application:profile,tasks});
    return;
  }
  if(user.role==='partner'&&user.org){
    const {rows:bookings}=await pool.query(`SELECT b.ref,b.experience_id,b.date::text,b.time,b.adults,b.children,b.pickup,b.status,b.total_aed::float,
      round(b.total_aed*p.commission_pct/100,2)::float AS commission_aed,p.commission_pct::float
      FROM bookings b JOIN experiences e ON e.id=b.experience_id JOIN partners p ON p.id=e.partner_id JOIN users buyer ON buyer.id=b.user_id
      WHERE e.partner_id=$1 AND buyer.demo=$2 AND (NOT $2 OR b.user_id=$3)
      ORDER BY b.date,b.time,b.id`,[user.org,user.demo,user.id]);
    res.json({bookings});
    return;
  }
  res.json({});
});
router.get('/youth/:id/profile',async(req,res)=>res.json(await youthProfile(uid.parse(req.params.id),(await currentUser(req)).id)));
router.get('/youth/:id/certificate.pdf',async(req,res)=>{
  const profile=await youthProfile(uid.parse(req.params.id),(await currentUser(req)).id);
  if(!['approved','not_needed'].includes(profile.guardian_consent_status)||!profile.hours) throw new ApiError(409,'Certificate requires approved, completed volunteer hours');
  const pdf=new PDFDocument({size:'A4',margin:65});
  const chunks:Buffer[]=[];
  const output=new Promise<Buffer>((resolve,reject)=>{
    pdf.on('data',chunk=>chunks.push(chunk));
    pdf.once('end',()=>resolve(Buffer.concat(chunks)));
    pdf.once('error',reject);
  });
  pdf.fillColor('#0a4242').fontSize(27).text('Dhafra Youth', {align:'center'}).moveDown()
    .fontSize(20).text('Certificate of volunteering',{align:'center'}).moveDown()
    .fontSize(14);
  const cairo=fileURLToPath(new URL('../assets/Cairo.ttf',import.meta.url));
  pdf.font(cairo).text(profile.name,{align:'center'}).moveDown().font('Helvetica');
  pdf.text(`Volunteer reference: ${profile.ref}`,{align:'center'}).moveDown()
    .text(`Recorded volunteer hours: ${profile.hours}`,{align:'center'}).moveDown(4)
    .fontSize(11).text('Proposed – youth council stamp',{align:'center'});
  pdf.end();
  res.attachment('Dhafra-Youth-'+profile.ref+'.pdf').contentType('application/pdf').send(await output);
});
router.get('/dashboards/producer-summary/:producerId',async(req,res)=>{
  const user=await currentUser(req), id=key.parse(req.params.producerId);
  if(!(user.role==='admin'&&!user.demo)&&(!['family','maker','partner'].includes(user.role)||user.org!==id)) {
    throw new ApiError(403,'Producer access required');
  }
  const {rows}=await pool.query(`WITH matching AS (
    SELECT o.id, (item->>'quantity')::int AS units, (item->>'unit_price')::numeric AS unit_price,
      EXISTS(SELECT 1 FROM order_readiness ready WHERE ready.order_id=o.id AND ready.producer_id=$1) AS ready
    FROM orders o JOIN users buyer ON buyer.id=o.user_id
    CROSS JOIN LATERAL jsonb_array_elements(o.items) item
    WHERE item->>'producer_id'=$1 AND buyer.demo=$2 AND o.created_at>=now()-interval '28 days'
  )
  SELECT count(DISTINCT id)::int AS orders,count(DISTINCT id) FILTER(WHERE NOT ready)::int AS pending,
    coalesce(sum(units),0)::int AS units,coalesce(sum(units*unit_price),0)::float AS sales FROM matching`,[id,user.demo]);
  res.json({...rows[0],demo:user.demo});
});
router.get('/dashboards/family/:producerId',async(req,res)=>{
  const user=await currentUser(req), id=key.parse(req.params.producerId);
  if(user.demo||!(user.role==='admin'||(['family','partner'].includes(user.role)&&user.org===id))) throw new ApiError(403,'Producer access required');
  const {rows}=await pool.query(`SELECT o.id,o.ref,o.created_at,
    jsonb_agg(jsonb_build_object('id',item->>'id','quantity',item->'quantity')) AS items,
    sum((item->>'quantity')::int*(item->>'unit_price')::numeric) AS sales
    FROM orders o CROSS JOIN LATERAL jsonb_array_elements(o.items) item WHERE item->>'producer_id'=$1 GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100`,[id]);
  const bookings=await pool.query(`SELECT b.ref,b.date,b.time,b.adults,b.children,b.status FROM bookings b JOIN experiences e ON e.id=b.experience_id WHERE e.host_producer_id=$1 ORDER BY b.date DESC LIMIT 100`,[id]);
  res.json({orders:rows,bookings:bookings.rows});
});
router.get('/dashboards/partner/:partnerId',async(req,res)=>{
  const user=await currentUser(req), id=key.parse(req.params.partnerId);
  if(user.demo||!(user.role==='admin'||(user.role==='partner'&&user.org===id))) throw new ApiError(403,'Partner access required');
  const {rows}=await pool.query(`SELECT b.ref,b.date,b.time,b.adults,b.children,b.total_aed,'Guest ••••' AS guest,
    round(b.total_aed*p.commission_pct/100,2) AS commission_aed FROM bookings b JOIN experiences e ON e.id=b.experience_id
    JOIN partners p ON p.id=e.partner_id WHERE p.id=$1 ORDER BY b.date DESC LIMIT 100`,[id]);
  res.json({bookings:rows});
});
router.get('/dashboards/impact',async(_req,res)=>{
  const {rows:[row]}=await pool.query(`SELECT
    (SELECT count(*)::int FROM orders) AS orders,
    (SELECT count(*)::int FROM order_events WHERE stage='delivered') AS delivered,
    (SELECT count(*)::int FROM bookings) AS bookings,
    (SELECT coalesce(-sum(delta),0)::int FROM points_ledger WHERE reason='donate') AS points_donated,
    (SELECT count(*)::int FROM youth_applications) AS volunteer_applications,
    (SELECT coalesce(sum(hours),0) FROM youth_tasks) AS volunteer_hours`);
  res.json(row);
});
