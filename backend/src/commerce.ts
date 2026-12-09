import {Router} from 'express';
import {z} from 'zod';
import {actor, assert, mutation} from './http.js';
import {balance, ledger, pool, ref, tx, type DB} from './db.js';
import {buildPlan, day, dubaiDay, dubaiTime, expectedStages, id, nextQafila, party, planInput, priceOrder, ship, uuid, rewards} from './rules.js';
import {queueTelegram} from './telegram.js';
export const commerce = Router();
const checkout = z.object({
  items:z.array(z.object({id,quantity:z.number().int().min(1).max(100)})).min(1).max(50)
    .refine(items=>new Set(items.map(x=>x.id)).size===items.length,'Duplicate product'),
  ship, visit_date:day.optional(), pickup_place:z.enum(['farm','apiary']).optional(),
  pay_method:z.enum(['card','cash','points']),points_used:z.number().int().min(0).max(10_000_000).multipleOf(100).default(0)
});
commerce.get('/products',async (req,res)=>{
  const category=z.string().max(80).optional().parse(req.query.category);
  res.json((await pool.query(`SELECT p.*,s.name_en AS producer_en,s.name_ar AS producer_ar,s.type AS producer_type,s.area,s.since
    FROM products p JOIN producers s ON s.id=p.producer_id WHERE ($1::text IS NULL OR p.category=$1) ORDER BY p.id`,[category])).rows);
});
commerce.get('/products/:id',async (req,res)=>{
  const {rows:[product]}=await pool.query('SELECT * FROM products WHERE id=$1',[id.parse(req.params.id)]);
  assert(product,404,'Product not found');
  res.json(product);
});
commerce.get('/experiences',async (_req,res)=>res.json((await pool.query('SELECT * FROM experiences ORDER BY id')).rows));
commerce.post('/orders',async (req,res)=>{
  const input=checkout.parse(req.body), user=await actor(req);
  res.status(201).json(await mutation(req,user.id,async db=>{
    const now=new Date();
    const {rows}=await db.query(`SELECT p.id,p.producer_id,p.price_aed,p.stock,p.chilled,s.type,s.telegram_chat_id
      FROM products p JOIN producers s ON s.id=p.producer_id WHERE p.id=ANY($1::text[]) ORDER BY p.id FOR UPDATE OF p`,[input.items.map(x=>x.id)]);
    const items=input.items.map(x=>{
      const product=rows.find(p=>p.id===x.id);
      assert(product,404,'Product not found');
      assert(product.stock>=x.quantity,409,'Insufficient stock');
      return {...product,quantity:x.quantity} as {id:string,producer_id:string,price_aed:string,stock:number,chilled:boolean,type:string,telegram_chat_id:string|null,quantity:number};
    });
    const {rows:[visit]}=await db.query(`SELECT max((date+time) AT TIME ZONE 'Asia/Dubai') AS last FROM bookings
      WHERE user_id=$1 AND status='confirmed' AND (date+time) AT TIME ZONE 'Asia/Dubai' <= $2::timestamptz`,[user.id,now]);
    const last=visit.last as Date|null;
    const pricing=priceOrder(items,input.ship,last,now);
    const available=await balance(db,user.id);
    assert(input.points_used<=available && input.points_used<=Math.floor(pricing.total)*100,409,'Invalid points amount');
    assert(input.pay_method!=='points' || input.points_used===Math.round(pricing.total*100),422,'Points must cover the full order');
    const dry=items.filter(x=>!x.chilled);
    const cold=items.filter(x=>x.chilled);
    const groups=pricing.chilled && input.ship!=='qafila'
      ? [...(dry.length?[{ship:input.ship,items:dry}]:[]),{ship:'qafila',items:cold}]
      : [{ship:input.ship,items}];
    const orders=[];
    let remaining=input.points_used, earnedRemaining=pricing.points_earned;
    for (const [index,group] of groups.entries()) {
      const isFarm=group.ship==='farm';
      if (isFarm) assert(input.visit_date && input.visit_date>=dubaiDay(now) && input.pickup_place,422,'A valid visit date and pickup place are required');
      const groupPricing=priceOrder(group.items,ship.parse(group.ship),last,now);
      const fee=pricing.subtotal>=299?0:groupPricing.delivery_fee;
      const total=groupPricing.subtotal+fee;
      const used=Math.min(remaining,Math.floor(total)*100);
      remaining-=used;
      const earned=index===groups.length-1?earnedRemaining:Math.min(groupPricing.points_earned,earnedRemaining);
      earnedRemaining-=earned;
      const pay=used===Math.round(total*100)?'points':input.pay_method;
      const reference=ref('Q');
      const storedItems=group.items.map(({id,producer_id,quantity,price_aed})=>({id,producer_id,quantity,price_aed:Number(price_aed)}));
      const eta=isFarm?dubaiTime(input.visit_date!,'12:00'):nextQafila(now);
      const {rows:[order]}=await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,visit_date,pickup_place,pay_method,points_used,points_earned,eta,created_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *,visit_date::text`,
        [reference,user.id,JSON.stringify(storedItems),groupPricing.subtotal,fee,total,group.ship,groupPricing.chilled,isFarm?input.visit_date:null,isFarm?input.pickup_place:null,pay,used,earned,eta,now]);
      if (!isFarm) {
        const {rows:[run]}=await db.query(`INSERT INTO qafila_runs(date,area,chilled) VALUES($1,'Al Dhafra',$2)
          ON CONFLICT(date,area,chilled) DO UPDATE SET area=excluded.area RETURNING id`,[dubaiDay(eta),groupPricing.chilled]);
        await db.query('INSERT INTO qafila_run_orders(run_id,order_id) VALUES($1,$2)',[run.id,order.id]);
      }
      await db.query("INSERT INTO order_events(order_id,stage,by_user) VALUES($1,'placed',$2)",[order.id,user.id]);
      if (pay!=='cash') await db.query("INSERT INTO order_events(order_id,stage,by_user) VALUES($1,'paid',$2)",[order.id,user.id]);
      if (used) await ledger(db,user.id,-used,'redeem',reference);
      await ledger(db,user.id,earned,'purchase',reference);
      for (const chat of new Set(group.items.map(x=>x.telegram_chat_id))) {
        if (chat) await queueTelegram(db,`order:${order.id}:${chat}`,chat,`طلب جديد · New order ${reference}`,{
          inline_keyboard:[[{text:'Ready · جاهز',callback_data:'ready:'+order.id}]]
        });
      }
      orders.push({...order,expected:expectedStages(order)});
    }
    assert(remaining===0,422,'Points amount cannot be split across these shipments');
    for (const x of items) await db.query('UPDATE products SET stock=stock-$2 WHERE id=$1',[x.id,x.quantity]);
    return {order:orders[0],orders,total:pricing.total,points_earned:pricing.points_earned,points_used:input.points_used,balance:await balance(db,user.id)};
  }));
});
commerce.get('/orders/mine',async (req,res)=>{
  const user=await actor(req);
  const {rows}=await pool.query(`SELECT o.*,o.visit_date::text,
    coalesce((SELECT jsonb_agg(jsonb_build_object('stage',e.stage,'at',e.at) ORDER BY e.at) FROM order_events e WHERE e.order_id=o.id),'[]') AS order_events
    FROM orders o WHERE o.user_id=$1 ORDER BY o.created_at`,[user.id]);
  res.json(rows.map(o=>({...o,expected:expectedStages(o)})));
});
export async function markReady(db:DB,orderId:string,producer:string|null,user:string|null,admin=false) {
  const {rows:[order]}=await db.query('SELECT items FROM orders WHERE id=$1 FOR UPDATE',[orderId]);
  assert(order,404,'Order not found');
  const producers = [...new Set<string>(order.items.map((x:{producer_id:string})=>x.producer_id))];
  assert(admin || producer && producers.includes(producer),403,'Order is not assigned to this producer');
  const completed=admin?producers:[producer!];
  await db.query(`INSERT INTO order_producer_ready(order_id,producer_id)
    SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`,[orderId,completed]);
  const {rows:[count]}=await db.query('SELECT count(*)::int AS n FROM order_producer_ready WHERE order_id=$1',[orderId]);
  const ready=count.n===producers.length;
  if (ready) await db.query("INSERT INTO order_events(order_id,stage,by_user) VALUES($1,'ready',$2) ON CONFLICT DO NOTHING",[orderId,user]);
  return {ready};
}
commerce.post('/orders/:id/ready',async (req,res)=>{
  const user=await actor(req), order=uuid.parse(req.params.id);
  assert(user.role==='family'||user.role==='admin',403,'Producer access required');
  res.json(await tx(db=>markReady(db,order,user.org,user.id,user.role==='admin')));
});
commerce.post('/qafila/runs/:id/collect',async (req,res)=>{
  const user=await actor(req), run=uuid.parse(req.params.id);
  const {order_id}=z.object({order_id:uuid.optional()}).parse(req.body??{});
  assert(user.role==='youth'||user.role==='admin',403,'Youth access required');
  res.json(await tx(async db=>{
    const {rows:[assigned]}=await db.query(`SELECT r.id,a.user_id,a.age,a.consent,a.guardian_consent_status FROM qafila_runs r
      LEFT JOIN youth_applications a ON a.id=r.youth_lead_id WHERE r.id=$1 FOR UPDATE OF r`,[run]);
    assert(assigned,404,'Run not found');
    assert(user.role==='admin'||assigned.user_id===user.id && assigned.consent && (assigned.age>=18||assigned.guardian_consent_status==='approved'),403,'Run access denied');
    const result=await db.query(`INSERT INTO order_events(order_id,stage,by_user)
      SELECT ro.order_id,'collected',$2 FROM qafila_run_orders ro JOIN order_events e ON e.order_id=ro.order_id AND e.stage='ready'
      WHERE ro.run_id=$1 AND ($3::uuid IS NULL OR ro.order_id=$3) ON CONFLICT DO NOTHING RETURNING order_id`,[run,user.id,order_id]);
    return {collected:result.rows.map(row=>row.order_id)};
  }));
});
const booking = z.union([z.object({
  experience_id:id,date:day,time:z.string().regex(/^\d{1,2}:\d\d$/),...party,pickup:z.string().trim().max(120).optional()
}),z.object({custom_plan:planInput,pickup:z.string().trim().max(120).optional()})]);
commerce.post('/bookings',async (req,res)=>{
  const user=await actor(req), b=booking.parse(req.body);
  res.status(201).json(await mutation(req,user.id,async db=>{
    let date:string,time:string,adults:number,children:number,total:number,points:number;
    let experience:string|null=null,custom:ReturnType<typeof buildPlan>|null=null;
    if ('custom_plan' in b) {
      custom=buildPlan(b.custom_plan);
      ({date,adults,children}=b.custom_plan);
      time=new Date(+custom.rows[0].start+4*3600000).toISOString().slice(11,16);
      ({total,points}=custom);
    } else {
      const {rows:[x]}=await db.query('SELECT * FROM experiences WHERE id=$1',[b.experience_id]);
      assert(x,404,'Experience not found');
      ({date,time,adults,children}=b);
      assert(x.times.includes(time),422,'Invalid time slot');
      total=Number(x.price_adult)*adults+Number(x.price_child)*children;
      points=Math.round(total*5);
      experience=b.experience_id;
    }
    assert(date>=dubaiDay(new Date()),422,'Booking date has passed');
    const reference=ref('HD');
    const partner=experience==='desert'?'arabiers':experience==='apiary'?'honey':null;
    const {rows:[row]}=await db.query(`INSERT INTO bookings(ref,user_id,experience_id,custom_plan,date,time,adults,children,pickup,total_aed,points,partner_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *,date::text`,[reference,user.id,experience,custom?JSON.stringify(custom):null,date,time,adults,children,b.pickup??null,total,points,partner]);
    await ledger(db,user.id,points,'booking',reference);
    const hosts=experience?[experience]:custom!.rows.map(r=>({breakfast:'kitchen',dunes:'desert',tasting:'apiary'}[r.id]??r.id));
    const {rows:telegramHosts}=await db.query(`SELECT DISTINCT p.telegram_chat_id FROM producers p LEFT JOIN experiences e ON e.host_producer_id=p.id
      WHERE (e.id=ANY($1::text[]) OR ('sadu'=ANY($1::text[]) AND p.id='sadu-artisan')) AND p.telegram_chat_id IS NOT NULL`,[hosts]);
    for (const host of telegramHosts) await queueTelegram(db,`booking:${row.id}:${host.telegram_chat_id}`,host.telegram_chat_id,`حجز جديد · New booking ${reference} · ${date} ${time} · ${adults}+${children}`);
    return {booking:row,balance:await balance(db,user.id)};
  }));
});
commerce.get('/bookings/mine',async (req,res)=>{
  const user=await actor(req);
  res.json((await pool.query('SELECT *,date::text FROM bookings WHERE user_id=$1 ORDER BY created_at',[user.id])).rows);
});
commerce.get('/points/balance',async (req,res)=>res.json({balance:await balance(pool,(await actor(req)).id)}));
for (const reason of ['donate','redeem'] as const) {
  commerce.post('/points/'+reason,async (req,res)=>{
    const user=await actor(req);
    const amount=reason==='donate'
      ? z.object({points:z.number().int().min(1).max(1_000_000)}).parse(req.body).points
      : rewards[z.object({reward:z.number().int().min(0).max(rewards.length-1)}).parse(req.body).reward];
    res.json(await mutation(req,user.id,async db=>{
      assert(await balance(db,user.id)>=amount,409,'Not enough points');
      await ledger(db,user.id,-amount,reason,ref('PT'));
      return {balance:await balance(db,user.id),points:amount};
    }));
  });
}
