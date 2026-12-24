import type { DB } from './db.js';
import { nextQafila } from './domain.js';

const SAMPLE_BUYER='5a3b1e0c-0d5e-4c1a-9b7e-000000552026';
/** Sample orders for the shared demo store. Dates are relative, so they are written again on every start. */
export async function seedDemoStoreOrders(db:DB,now=new Date()){
  await db.query("INSERT INTO users(id,name,via,demo) VALUES($1,'Sample buyer','guest',true) ON CONFLICT DO NOTHING",[SAMPLE_BUYER]);
  const mine='SELECT id FROM orders WHERE user_id=$1';
  for(const table of ['order_readiness','order_events'])await db.query(`DELETE FROM ${table} WHERE order_id IN (${mine})`,[SAMPLE_BUYER]);
  await db.query('DELETE FROM orders WHERE user_id=$1',[SAMPLE_BUYER]);
  const {rows:products}=await db.query("SELECT id,price_aed::float8 AS price,chilled FROM products WHERE id IN ('paste','maamoul')");
  const samples=[['paste',1,6],['maamoul',8,5],['paste',15,4],['paste',36,2],['maamoul',43,2]] as const;
  for(const [i,[id,days,quantity]] of samples.entries()){
    const product=products.find(p=>p.id===id);
    if(!product)continue;
    const placed=new Date(+now-days*86_400_000), eta=nextQafila(placed), subtotal=product.price*quantity;
    const delivery=subtotal>=299?0:product.chilled?18:12;
    const items=[{id,quantity,producer_id:'umm-salem',unit_price:product.price,ship:'qafila'}];
    const {rows:[order]}=await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,pay_method,points_used,points_earned,eta,created_at)
      VALUES($1,$2,$3,$4,$5,$6,'qafila',$7,'cash',0,0,$8,$9) RETURNING id`,
      ['Q-SAMPLE'+(i+1),SAMPLE_BUYER,JSON.stringify(items),subtotal,delivery,subtotal+delivery,product.chilled,eta,placed]);
    const stages:[string,Date][]=[['placed',placed]];
    if(eta<now)stages.push(['ready',new Date(+eta-29*3600_000)],['collected',new Date(+eta-23*3600_000)],['on_qafila',new Date(+eta-8*3600_000)],['delivered',eta]);
    for(const [stage,at] of stages)await db.query('INSERT INTO order_events(order_id,stage,at) VALUES($1,$2,$3)',[order.id,stage,at]);
    if(eta<now)await db.query("INSERT INTO order_readiness VALUES($1,'umm-salem')",[order.id]);
  }
}

/** SQL that gives a new demo visitor or partner their sample bookings. The arguments are SQL placeholders. */
export const sampleTrips=(user:string,role:string)=>`INSERT INTO bookings(ref,user_id,experience_id,date,time,adults,children,pickup,total_aed,points)
    SELECT 'HD-'||upper(left(replace(gen_random_uuid()::text,'-',''),24)),${user},e.id,current_date+s.days,
      e.times[1],s.adults,s.children,'Liwa',e.price_adult*s.adults+e.price_child*s.children,0
    FROM (VALUES ('desert',2,3,0),('desert',5,2,2),('farm',4,2,2)) AS s(experience,days,adults,children)
    JOIN experiences e ON e.id=s.experience
    WHERE (coalesce(e.partner_id='arabiers',false))=(${role}='partner')`;

export async function seedYouthDemo(db:DB,id:string,name:string){
  // Youth collect on Wednesday, the day before the Thursday Qafila.
  const collection=new Date(+nextQafila()-23*3600_000);
  const {rows:[order]}=await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,visit_date,pickup_place,pay_method,points_used,points_earned,eta)
    SELECT 'Q-'||upper(left(replace(gen_random_uuid()::text,'-',''),24)),$1,
      jsonb_build_array(jsonb_build_object('id',p.id,'quantity',1,'producer_id',p.producer_id,'unit_price',p.price_aed,'ship','farm')),
      p.price_aed,0,p.price_aed,'farm',p.chilled,($2::timestamptz AT TIME ZONE 'Asia/Dubai')::date,'farm','cash',0,0,$2
    FROM products p WHERE p.id='khalas' RETURNING id`,[id,collection]);
  await db.query("INSERT INTO order_events(order_id,stage) VALUES($1,'placed'),($1,'ready')",[order.id]);
  const {rows:[application]}=await db.query(`INSERT INTO youth_applications(ref,user_id,name,age,phone,area,roles,langs,has_farm,can_drive,days,hours_per_week,guardian_consent_status,consent,status)
    VALUES('DY-'||upper(left(gen_random_uuid()::text,8)),$1,$2,21,'+971500000000','Liwa',ARRAY['support','qafila'],ARRAY['ar','en'],false,true,ARRAY['sat'],6,'not_needed',true,'approved')
    RETURNING id`,[id,name]);
  await db.query(`INSERT INTO youth_tasks(youth_id,type,producer_id,order_id,hours,pay_aed,scheduled_for)
    VALUES($1,'producer-visit','umm-salem',NULL,4,0,now()-interval '5 days'),
      ($1,'collection','abu-saeed',$2,0,0,$3)`,[application.id,order.id,collection]);
}
