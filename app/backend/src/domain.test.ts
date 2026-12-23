import test from 'node:test';
import assert from 'node:assert/strict';
import { priceOrder, orderInput, nextQafila, youthInput, guardianStatus, buildPlan, planInput, schedule, driveMinutes, type PricedProduct } from './domain.js';
const honey:PricedProduct={id:'sidr',price_aed:'132',type:'partner',producer_id:'honey',chilled:false,stock:null};
const rutab:PricedProduct={id:'rutab',price_aed:'55',type:'elder',producer_id:'farm',chilled:true,stock:3};
const now=new Date('2026-12-09T15:00:00Z');
test('prices mixed baskets using the catalog and routes fresh items to chilled Qafila',()=>{
  const input=orderInput.parse({items:[['sidr',1],['rutab',2]],ship:'hotel',pickup_place:'sample_hotel',pay_method:'cash',subtotal:1});
  const result=priceOrder(input,[honey,rutab],0,null,now);
  assert.equal(result.subtotal,242);
  assert.equal(result.delivery_fee,18);
  assert.equal(result.total,260);
  assert.equal(result.ship,'qafila');
  assert.deepEqual(result.items.map(p=>p.ship),['hotel','qafila']);
  assert.equal(result.points_earned,1760);
});
test('hotel pick-up needs a place, and keeps it when chilled food in the same cart goes by Qafila',()=>{
  const order=(pickup_place?:string,ship='hotel')=>orderInput.parse({items:[['sidr',1],['rutab',1]],ship,pickup_place,pay_method:'cash'});
  assert.equal(priceOrder(order(' Liwa Hotel '),[honey,rutab],0,null,now).pickup_place,'Liwa Hotel');
  assert.throws(()=>priceOrder(order(),[honey,rutab],0,null,now),/Choose the hotel/);
  assert.equal(priceOrder(order(undefined,'qafila'),[honey,rutab],0,null,now).pickup_place,null);
  assert.throws(()=>order('<b>x</b>'));
  assert.throws(()=>order('Liwa Hotel','farm'));
});
test('uses free delivery at AED 299 and checks stock',()=>{
  const input=orderInput.parse({items:[['sidr',1]],ship:'qafila',pay_method:'card'});
  assert.equal(priceOrder(input,[{...honey,price_aed:299}],0,null,now).delivery_fee,0);
  assert.throws(()=>priceOrder(input,[{...honey,stock:0}],0,null,now),/Product unavailable/);
});
test('return tickets multiply producer points and redemption consumes 100 points per dirham',()=>{
  const input=orderInput.parse({items:[['rutab',1]],ship:'qafila',pay_method:'cash',points_used:1000});
  const atLimit=new Date(+now-90*86400000);
  assert.equal(priceOrder(input,[rutab],1000,atLimit,now).points_earned,1650);
  assert.equal(priceOrder(input,[rutab],1000,new Date(+atLimit-1),now).points_earned,550);
  assert.equal(priceOrder(input,[rutab],1000,null,now).due,63);
  assert.throws(()=>priceOrder(input,[rutab],999,null,now),/Insufficient points/);
});
test('Qafila uses Wednesday 20:00 Dubai cutoff and skips to next Thursday just after',()=>{
  assert.equal(nextQafila(new Date('2026-12-09T16:00:00Z')).toISOString(),'2026-12-10T11:00:00.000Z');
  assert.equal(nextQafila(new Date('2026-12-09T16:00:00.001Z')).toISOString(),'2026-12-17T11:00:00.000Z');
  assert.equal(nextQafila(new Date('2026-12-10T04:00:00Z')).toISOString(),'2026-12-17T11:00:00.000Z');
});
test('under-18 registration requires guardian contact and starts pending',()=>{
  const base={name:'Test Volunteer',email:'volunteer@example.com',age:17,phone:'+971500000001',area:'Liwa',roles:['Creators'],langs:['ar'],days:[],hours_per_week:6,consent:true};
  assert.equal(youthInput.safeParse(base).success,false);
  assert.equal(youthInput.safeParse({...base,guardian_name:'Guardian',guardian_phone:'+971500000002'}).success,true);
  assert.equal('emirates_id' in youthInput.parse({...base,age:18,emirates_id:'784000000000000'}),false,'no identity number is kept');
  assert.equal(youthInput.safeParse({...base,age:18,consent:false}).success,false);
  assert.equal(guardianStatus(17),'pending');
  assert.equal(guardianStatus(18),'not_needed');
});
test('trip plans use Dubai dates, booking calculation and activity order',()=>{
  const result=buildPlan(planInput.parse({acts:['dunes','farm','breakfast'],date:'2026-12-18',length:'half',adults:2,children:2,budget:500}));
  assert.deepEqual(result.rows.map(r=>r.id),['breakfast','farm']);
  assert.equal(result.rows[0].start,'2026-12-18T04:00:00.000Z');
  assert.equal(result.total,600);
  assert.equal(result.points,3000);
});

test('trip plans leave real driving time and drop what does not fit',()=>{
  const all=['breakfast','farm','apiary','sadu','tasting','dunes'];
  const length={breakfast:90,farm:150,apiary:120,sadu:90,tasting:60,dunes:240} as Record<string,number>;
  for(const trip of ['half','full','weekend'] as const)for(let mask=1;mask<64;mask++){
    const acts=all.filter((_,i)=>mask&(1<<i)), slots=schedule(acts,trip);
    assert.ok(slots.length>0);
    assert.equal(new Set(slots.map(s=>s.id)).size,slots.length);
    for(const [i,slot] of slots.entries()){
      const before=slots[i-1], first=!before||before.day!==slot.day;
      assert.ok(slot.minute>=(slot.id==='breakfast'?480:540)&&slot.minute+length[slot.id]<=1200,JSON.stringify(slots));
      if(slot.id==='dunes')assert.ok(slot.minute>=900);
      if(slot.id==='breakfast')assert.ok(first);
      if(first)assert.equal(slot.drive,0);
      else {
        assert.notEqual(before.id,'dunes');
        assert.equal(slot.drive,driveMinutes(before.id,slot.id));
        assert.ok(slot.minute>=before.minute+length[before.id]+slot.drive,JSON.stringify(slots));
      }
    }
  }
  const far=buildPlan(planInput.parse({acts:['breakfast','apiary'],date:'2026-12-18',length:'half',adults:2,children:0,budget:900}));
  assert.equal(far.rows.length,1);
  assert.match(far.tips[0],/Choose a longer visit/);
  const day=buildPlan(planInput.parse({acts:['breakfast','apiary'],date:'2026-12-18',length:'full',adults:2,children:0,budget:900}));
  assert.deepEqual(day.rows.map(r=>[r.id,r.time]),[['breakfast','08:00'],['apiary','12:10']]);
});
