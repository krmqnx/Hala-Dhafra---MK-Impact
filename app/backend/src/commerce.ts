import { notifyBotOfOrder } from './bot-outbox.js';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { currentUser, readId, requireDemo, demo } from './auth.js';
import { pool, transaction, balance, ApiError, type DB } from './db.js';
import { date, uid, requestId, orderInput, priceOrder, expectedStages, planInput, buildPlan } from './domain.js';
import { catalog } from './catalog.js';
import { remember } from './crowd.js';
import { isJudgeEmail } from './passwords.js';
import { stripeOn, checkoutSession, readSession } from './stripe.js';
const JUDGE_STORES=new Set(['judge-honey','judge-sadu']);

export const ref=(prefix:string)=>prefix+'-'+randomUUID().slice(0,8).toUpperCase();
export const key=z.string().regex(/^[a-z0-9-]{1,80}$/);
async function lockUser(db:DB,id:string) {
  return (await db.query('SELECT last_visit FROM users WHERE id=$1 FOR UPDATE',[id])).rows[0].last_visit as Date|null;
}
export async function ledger(db:DB,id:string,delta:number,reason:string,reference:string) {
  if(delta) await db.query('INSERT INTO points_ledger(user_id,delta,reason,ref) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,delta,reason,reference]);
}
export async function producerReady(db:DB, orderId:string, producer:string, actor?:string) {
  const {rows}=await db.query('SELECT items FROM orders WHERE id=$1 FOR UPDATE',[orderId]);
  const items=rows[0]?.items as {producer_id:string}[]|undefined;
  if(!items?.some(item=>item.producer_id===producer)) throw new ApiError(404,'Order not found for this producer');
  await db.query('INSERT INTO order_readiness VALUES($1,$2) ON CONFLICT DO NOTHING',[orderId,producer]);
  const ready=await db.query('SELECT producer_id FROM order_readiness WHERE order_id=$1',[orderId]);
  const complete=items.every(item=>ready.rows.some(r=>r.producer_id===item.producer_id));
  if(complete) await db.query("INSERT INTO order_events(order_id,stage,by_user) VALUES($1,'ready',$2) ON CONFLICT DO NOTHING",[orderId,actor??null]);
  return {ready:true,all_producers_ready:complete};
}
export const commerceRouter=Router();
const router=commerceRouter;
// The catalogue is the same for everyone except a seller's private samples, and every open shop page asks for it again every
// 15 seconds. It is read from the database at most once every 3 seconds, and again right after a change made through this server.
type CatalogueRow={manager_user_id:string|null}&Record<string,unknown>;
const catalogue=remember(3000,async()=>{
  const {rows}=await pool.query(`SELECT products.manager_user_id,products.id,products.producer_id,products.name_en,products.name_ar,products.desc_en,products.desc_ar,products.price_aed,products.category,products.chilled,products.in_season,products.story_audio_url,products.image_url,products.stock,products.archived,products.demo_added,(products.manager_user_id IS NOT NULL) AS managed,p.name_en AS producer_name_en,p.name_ar AS producer_name_ar,p.type AS producer_type,p.area,p.since,(p.example AND products.id NOT LIKE 'tg-%' AND products.manager_user_id IS NULL) AS example
    FROM products JOIN producers p ON p.id=producer_id WHERE
      ($1 OR products.manager_user_id IS NOT NULL OR NOT p.example OR products.id LIKE 'tg-%'
        OR NOT EXISTS (SELECT 1 FROM products live JOIN producers lp ON lp.id=live.producer_id
          WHERE live.manager_user_id IS NULL AND NOT live.archived AND (NOT lp.example OR live.id LIKE 'tg-%')))
      ORDER BY products.id`,[demo]);
  const view=(items:CatalogueRow[])=>JSON.stringify({products:items.map(({manager_user_id:_,...item})=>item),demo_mode:demo});
  const all=rows as CatalogueRow[];
  return {owners:new Set(all.map(row=>row.manager_user_id).filter(Boolean)),view,all,shared:view(all.filter(row=>!row.manager_user_id))};
},120_000);
export const catalogueChanged=()=>catalogue.clear();
router.get('/products',async(req,res)=>{
  const {owners,view,all,shared}=await catalogue.get(), id=readId(req);
  // For the store's Cloudflare worker: everyone except these accounts may get the shared list from its short memory.
  if(!id) res.set('X-Hala-Owners',[...owners].slice(0,200).join(','));
  res.type('json').send(id&&owners.has(id)?view(all.filter(row=>!row.manager_user_id||row.manager_user_id===id)):shared);
});
router.get('/products/:id',async(req,res)=>{
  const {rows}=await pool.query('SELECT * FROM products WHERE id=$1 AND NOT archived AND (manager_user_id IS NULL OR manager_user_id=$2)',[key.parse(req.params.id),readId(req)]);
  if(!rows[0]) throw new ApiError(404,'Product not found');
  res.json(rows[0]);
});
const experiences=remember(60_000,async()=>(await pool.query('SELECT * FROM experiences ORDER BY id')).rows);
router.get('/experiences',async(_req,res)=>{res.json({experiences:await experiences.get()});});
const guests={adults:z.number().int().min(1).max(30),children:z.number().int().min(0).max(30)};
const bookingInput=z.union([
  z.object({experience_id:key,date,time:z.string().regex(/^\d{1,2}:\d{2}$/),...guests,pickup:z.string().trim().max(80).optional(),request_id:requestId}),
  z.object({custom_plan:planInput,request_id:requestId})
]);
router.post('/bookings',async(req,res)=>{
  requireDemo();
  const user=await currentUser(req), body=bookingInput.parse(req.body);
  const output=await transaction(async db=>{
    await lockUser(db,user.id);
    const previous=body.request_id && (await db.query('SELECT * FROM bookings WHERE user_id=$1 AND request_id=$2',[user.id,body.request_id])).rows[0];
    if(previous) return {booking:previous,balance:await balance(db,user.id)};
    let experience:string|null=null, details=null, bdate:string, time:string, adults:number, children:number, total:number, pickup:string|null=null;
    if('custom_plan' in body) {
      const p=body.custom_plan;
      details=buildPlan(p);bdate=p.date;time=details.rows[0].time;adults=p.adults;children=p.children;total=details.total;
    } else {
      const {rows:[e]}=await db.query('SELECT * FROM experiences WHERE id=$1',[body.experience_id]);
      if(!e||!e.times.includes(body.time)) throw new ApiError(400,'Select a listed experience and time');
      experience=e.id;bdate=body.date;time=body.time;adults=body.adults;children=body.children;
      total=Number(e.price_adult)*adults+Number(e.price_child)*children;pickup=body.pickup??null;
    }
    const points=Math.floor(total*5);
    const out=await db.query(`INSERT INTO bookings(ref,user_id,experience_id,custom_plan,date,time,adults,children,pickup,total_aed,points,request_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [ref('HD'),user.id,experience,details,bdate,time,adults,children,pickup,total,points,body.request_id]);
    await ledger(db,user.id,points,'booking',out.rows[0].ref);
    await db.query('UPDATE users SET last_visit=now() WHERE id=$1',[user.id]);
    return {booking:out.rows[0],balance:await balance(db,user.id)};
  });
  res.status(201).json(output);
});
router.get('/bookings/mine',async(req,res)=>{
  const user=await currentUser(req);
  const {rows}=await pool.query('SELECT * FROM bookings WHERE user_id=$1 ORDER BY date,id',[user.id]);
  res.json({bookings:rows});
});
router.post('/orders',async(req,res)=>{
  const user=await currentUser(req), input=orderInput.parse(req.body);
  if(user.demo) requireDemo();
  if(!user.demo && (user.via!=='email' || input.pay_method!=='cash' || input.ship!=='qafila' || input.points_used!==0)) {
    throw new ApiError(400,'Verified email and cash payment with the Thursday Qafila are required','CASH_QAFILA_ONLY');
  }
  let stockTouched=false;
  const output=await transaction(async db=>{
    const last=await lockUser(db,user.id);
    const previous=input.request_id && (await db.query('SELECT * FROM orders WHERE user_id=$1 AND request_id=$2',[user.id,input.request_id])).rows[0];
    if(previous) return {order:previous,balance:await balance(db,user.id)};
    // Only products with a counted stock are locked. Otherwise everyone who orders the same popular product waits in one line.
    const ids=input.items.map(([id])=>id);
    const find=(lock:string)=>db.query(`SELECT p.id,p.producer_id,p.price_aed,p.chilled,p.stock,producer.type
      FROM products p JOIN producers producer ON producer.id=p.producer_id WHERE p.id=ANY($1) AND NOT p.archived AND (p.manager_user_id IS NULL OR p.manager_user_id=$2) AND ($3 OR NOT producer.example OR p.id LIKE 'tg-%')
      ORDER BY p.id ${lock}`,[ids,user.id,user.demo]);
    let {rows}=await find('');
    if(rows.some(row=>row.stock!=null)) ({rows}=await find('FOR UPDATE OF p'));
    // Judge accounts share a published password: keep their test orders inside the judge demo stores.
    if(!user.demo){
      const {rows:[me]}=await db.query('SELECT email FROM users WHERE id=$1',[user.id]);
      if(isJudgeEmail(me?.email)&&rows.some(row=>!JUDGE_STORES.has(row.producer_id))){
        throw new ApiError(403,'Judge accounts can order from the demo stores only','DEMO_STORES_ONLY');
      }
    }
    const charge=priceOrder(input,rows,await balance(db,user.id),last);
    const {rows:[order]}=await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,visit_date,pickup_place,pay_method,points_used,points_earned,eta,request_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [ref('Q'),user.id,JSON.stringify(charge.items),charge.subtotal,charge.delivery_fee,charge.total,charge.ship,charge.chilled,charge.visit_date,charge.pickup_place,charge.pay_method,charge.points_used,charge.points_earned,charge.eta,input.request_id]);
    const counted=new Set(rows.filter(row=>row.stock!=null).map(row=>row.id));
    stockTouched=counted.size>0;
    for(const item of charge.items) if(counted.has(item.id)) await db.query('UPDATE products SET stock=stock-$2 WHERE id=$1 AND stock IS NOT NULL',[item.id,item.quantity]);
    await db.query(`WITH points AS (INSERT INTO points_ledger(user_id,delta,reason,ref)
        SELECT $1,x.delta,x.reason,$2 FROM (VALUES ($3::int,'redeem'),($4::int,'purchase')) AS x(delta,reason) WHERE x.delta<>0 ON CONFLICT DO NOTHING),
      visit AS (UPDATE users SET last_visit=now() WHERE id=$1)
      INSERT INTO order_events(order_id,stage) VALUES($5,'placed')`,[user.id,order.ref,-charge.points_used,charge.points_earned,order.id]);
    // With Stripe on, a card order is marked paid only after Stripe confirms the payment (see /payments/stripe/confirm).
    if(charge.pay_method==='points'||(charge.pay_method==='card'&&!stripeOn())) await db.query("INSERT INTO order_events(order_id,stage) VALUES($1,'paid')",[order.id]);
    await notifyBotOfOrder(db,order);
    return {order,balance:await balance(db,user.id),due:charge.due};
  });
  if(stockTouched) catalogueChanged();
  const paid=(await pool.query("SELECT 1 FROM order_events WHERE order_id=$1 AND stage='paid'",[output.order.id])).rowCount;
  if(output.order.pay_method==='card'&&stripeOn()&&!paid) {
    const due=Number('due' in output&&output.due!=null?output.due:Number(output.order.total)-Number(output.order.points_used)/100);
    const checkout_url=await checkoutSession({id:output.order.id,ref:output.order.ref,due},user.id,String(req.body?.lang??'ar'));
    res.status(201).json({...output,checkout_url});
    return;
  }
  res.status(201).json(output);
});
router.post('/payments/stripe/confirm',async(req,res)=>{
  const user=await currentUser(req);
  const {session_id}=z.object({session_id:z.string().max(300)}).parse(req.body);
  if(!stripeOn()) throw new ApiError(404,'Card payments are off');
  const session=await readSession(session_id);
  if(session.userId!==user.id) throw new ApiError(403,'This payment belongs to another account');
  const {rows:[order]}=await pool.query('SELECT id,ref FROM orders WHERE id=$1 AND user_id=$2',[session.orderId,user.id]);
  if(!order) throw new ApiError(404,'Order not found');
  if(session.paid) await pool.query(`INSERT INTO order_events(order_id,stage) SELECT $1,'paid'
    WHERE NOT EXISTS (SELECT 1 FROM order_events WHERE order_id=$1 AND stage='paid')`,[order.id]);
  res.json({ref:order.ref,paid:session.paid});
});
router.get('/orders/mine',async(req,res)=>{
  const user=await currentUser(req);
  const {rows}=await pool.query(`SELECT o.*,coalesce(events.events,'[]') AS events FROM orders o
    LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('stage',stage,'at',at) ORDER BY at,stage) AS events
    FROM order_events WHERE order_id=o.id) events ON true WHERE o.user_id=$1 ORDER BY o.created_at,o.id`,[user.id]);
  res.json({orders:rows.map(o=>({...o,expected:expectedStages(o.ship,o.eta,o.created_at)}))});
});
router.post('/orders/:id/ready',async(req,res)=>{
  const user=await currentUser(req), id=uid.parse(req.params.id);
  if(user.demo||!['family','partner'].includes(user.role)||!user.org) throw new ApiError(403,'Producer access required');
  res.json(await transaction(db=>producerReady(db,id,user.org!,user.id)));
});
router.post('/qafila/runs/:id/collect',async(req,res)=>{
  const user=await currentUser(req), id=uid.parse(req.params.id);
  const {order_id}=z.object({order_id:uid}).parse(req.body);
  if(user.demo||user.role!=='youth') throw new ApiError(403,'Assigned youth access required');
  const result=await transaction(async db=>{
    const assigned=await db.query(`SELECT 1 FROM qafila_runs r JOIN youth_applications y ON y.id=r.youth_lead_id
      JOIN qafila_run_orders o ON o.run_id=r.id WHERE r.id=$1 AND o.order_id=$2 AND y.user_id=$3 AND y.guardian_consent_status IN ('approved','not_needed')`,[id,order_id,user.id]);
    if(!assigned.rowCount) throw new ApiError(403,'Approved youth assignment required');
    const ready=await db.query("SELECT 1 FROM order_events WHERE order_id=$1 AND stage='ready'",[order_id]);
    if(!ready.rowCount) throw new ApiError(409,'Order is not ready');
    await db.query("INSERT INTO order_events(order_id,stage,by_user) VALUES($1,'collected',$2) ON CONFLICT DO NOTHING",[order_id,user.id]);
    return {collected:true};
  });
  res.json(result);
});
router.get('/points/balance',async(req,res)=>{
  const user=await currentUser(req);
  const {rows:[points]}=await pool.query(`SELECT coalesce(sum(delta),0)::int AS balance,
    coalesce(-sum(delta) FILTER (WHERE reason='donate'),0)::int AS donated FROM points_ledger WHERE user_id=$1`,[user.id]);
  res.json(points);
});
for(const action of ['donate','redeem'] as const) {
  router.post('/points/'+action,async(req,res)=>{
    const user=await currentUser(req);
    const id=z.object({request_id:requestId}).parse(req.body).request_id??randomUUID();
    const amount=action==='donate'?z.object({points:z.number().int().min(1).max(10_000_000)}).parse(req.body).points:
      catalog.rewards[z.object({reward:z.number().int().min(0).max(catalog.rewards.length-1)}).parse(req.body).reward][0];
    res.json(await transaction(async db=>{
      await lockUser(db,user.id);
      const prior=await db.query('SELECT -delta AS points FROM points_ledger WHERE user_id=$1 AND reason=$2 AND ref=$3',[user.id,action,id]);
      if(prior.rowCount) return {balance:await balance(db,user.id),points:prior.rows[0].points};
      if(await balance(db,user.id)<amount) throw new ApiError(409,'Not enough points','POINTS');
      await ledger(db,user.id,-amount,action,id);
      return {balance:await balance(db,user.id),points:amount};
    }));
  });
}
