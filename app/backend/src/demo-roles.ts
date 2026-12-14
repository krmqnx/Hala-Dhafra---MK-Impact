import type { DB } from './db.js';

export async function seedVisitDemo(db:DB,id:string,role:'youth'|'partner'|'visitor',name:string){
  if(role==='youth'){
    const {rows:[order]}=await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,visit_date,pickup_place,pay_method,points_used,points_earned,eta)
      SELECT 'Q-'||upper(left(replace(gen_random_uuid()::text,'-',''),24)),$1,
        jsonb_build_array(jsonb_build_object('id',p.id,'quantity',1,'producer_id',p.producer_id,'unit_price',p.price_aed,'ship','farm')),
        p.price_aed,0,p.price_aed,'farm',p.chilled,current_date+1,'farm','cash',0,0,now()+interval '1 day'
      FROM products p WHERE p.id='khalas' RETURNING id`,[id]);
    await db.query("INSERT INTO order_events(order_id,stage) VALUES($1,'placed'),($1,'ready')",[order.id]);
    const {rows:[application]}=await db.query(`INSERT INTO youth_applications(ref,user_id,name,age,phone,area,roles,langs,has_farm,can_drive,days,hours_per_week,guardian_consent_status,consent,status)
      VALUES('DY-'||upper(left(gen_random_uuid()::text,8)),$1,$2,21,'+971500000000','Liwa',ARRAY['support','qafila'],ARRAY['ar','en'],false,true,ARRAY['sat'],6,'not_needed',true,'approved')
      RETURNING id`,[id,name]);
    await db.query(`INSERT INTO youth_tasks(youth_id,type,producer_id,order_id,hours,pay_aed,scheduled_for)
      VALUES($1,'producer-visit','umm-salem',NULL,4,0,now()-interval '5 days'),
        ($1,'collection','abu-saeed',$2,0,0,now()+interval '1 day')`,[application.id,order.id]);
    return;
  }
  await db.query(`WITH samples(experience,days,adults,children) AS (VALUES
      ('desert',2,3,0),('desert',5,2,2),('farm',4,2,2)
    )
    INSERT INTO bookings(ref,user_id,experience_id,date,time,adults,children,pickup,total_aed,points)
    SELECT 'HD-'||upper(left(replace(gen_random_uuid()::text,'-',''),24)),$1,e.id,current_date+s.days,
      e.times[1],s.adults,s.children,'Liwa',e.price_adult*s.adults+e.price_child*s.children,0
    FROM samples s JOIN experiences e ON e.id=s.experience
    WHERE (coalesce(e.partner_id='arabiers',false))=($2='partner')`,[id,role]);
}
