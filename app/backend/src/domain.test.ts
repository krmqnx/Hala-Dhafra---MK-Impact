import test from 'node:test';
import assert from 'node:assert/strict';
import { priceOrder, orderInput, nextQafila, youthInput, guardianStatus, buildPlan, planInput, type PricedProduct } from './domain.js';
const honey:PricedProduct={id:'sidr',price_aed:'132',type:'partner',producer_id:'honey',chilled:false,stock:null};
const rutab:PricedProduct={id:'rutab',price_aed:'55',type:'elder',producer_id:'farm',chilled:true,stock:3};
const now=new Date('2026-12-09T15:00:00Z');
test('prices mixed baskets using the catalog and routes fresh items to chilled Qafila',()=>{
  const input=orderInput.parse({items:[['sidr',1],['rutab',2]],ship:'hotel',pay_method:'cash',subtotal:1});
  const result=priceOrder(input,[honey,rutab],0,null,now);
  assert.equal(result.subtotal,242);
  assert.equal(result.delivery_fee,18);
  assert.equal(result.total,260);
  assert.equal(result.ship,'qafila');
  assert.deepEqual(result.items.map(p=>p.ship),['hotel','qafila']);
  assert.equal(result.points_earned,1760);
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
  const base={name:'Test Volunteer',emirates_id:'784000000000000',email:'volunteer@example.com',age:17,phone:'+971500000001',area:'Liwa',roles:['Creators'],langs:['ar'],days:[],hours_per_week:6,consent:true};
  assert.equal(youthInput.safeParse(base).success,false);
  assert.equal(youthInput.safeParse({...base,guardian_name:'Guardian',guardian_phone:'+971500000002'}).success,true);
  assert.equal(youthInput.parse({...base,age:18}).emirates_id,'0000');
  assert.equal(youthInput.safeParse({...base,age:18,emirates_id:undefined}).success,false);
  assert.equal(youthInput.safeParse({...base,age:18,emirates_id:'12345'}).success,false);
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
