import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildPlan, expectedStages, nextQafila, planInput, priceOrder, youthInput} from '../src/rules.js';
const now=new Date('2026-12-09T16:00:00Z');
const honey={price_aed:'132',quantity:1,chilled:false,type:'partner'};
const dates={price_aed:'55',quantity:1,chilled:true,type:'elder'};
const family={price_aed:'60',quantity:1,chilled:true,type:'family'};
test('charges separate cold and dry Qafila fees below AED 299',()=>{
  assert.deepEqual(priceOrder([honey,dates],'qafila',null,now),{
    subtotal:187,delivery_fee:30,total:217,points_earned:1210,chilled:true
  });
  assert.equal(priceOrder([honey,dates],'hotel',null,now).delivery_fee,18);
  assert.equal(priceOrder([honey,{...honey,price_aed:167},dates],'qafila',null,now).delivery_fee,0);
  assert.equal(priceOrder([{...honey,price_aed:299}],'qafila',null,now).delivery_fee,0);
});
test('points multiply by producer and by return within an inclusive 90-day window',()=>{
  const lastVisit=new Date(+now-90*86400000);
  assert.equal(priceOrder([honey,dates,family],'hotel',lastVisit,now).points_earned,5430);
  assert.equal(priceOrder([honey,dates,family],'hotel',new Date(+lastVisit-1),now).points_earned,1810);
  assert.equal(priceOrder([honey],'hotel',new Date(+now+1),now).points_earned,660);
});
test('Wednesday 20:00 Dubai is the last instant for that Thursday',()=>{
  assert.equal(nextQafila(now).toISOString(),'2026-12-10T11:00:00.000Z');
  assert.equal(nextQafila(new Date(+now+1)).toISOString(),'2026-12-17T11:00:00.000Z');
  assert.equal(nextQafila(new Date('2026-12-10T03:00:00Z')).toISOString(),'2026-12-17T11:00:00.000Z');
  const stages=expectedStages({created_at:now,eta:nextQafila(now),ship:'qafila'});
  assert('on_qafila' in stages);
  assert.equal(stages.on_qafila.toISOString(),'2026-12-10T03:00:00.000Z');
});
test('minor requires both guardian fields and remains pending even when approval is supplied',()=>{
  const form={name:'Test applicant',phone:'+971500000000',age:17,area:'Liwa',roles:['Creators'],langs:['ar'],consent:true};
  assert(!youthInput.safeParse(form).success);
  assert(!youthInput.safeParse({...form,guardian_name:'Guardian'}).success);
  const minor=youthInput.parse({...form,guardian_name:'Guardian',guardian_phone:'+971500000001',guardian_consent_status:'approved',can_drive:true});
  assert.equal(minor.guardian_consent_status,'pending');
  assert.equal(minor.can_drive,false);
  assert.equal(youthInput.parse({...form,age:18}).guardian_consent_status,'not_needed');
});
test('planner preserves activity ordering, cutoff, group rates and Dubai timing',()=>{
  const p=buildPlan(planInput.parse({acts:['apiary','breakfast','farm'],date:'2026-12-12',length:'half',adults:2,children:2,budget:500}));
  assert.deepEqual(p.rows.map(x=>x.id),['breakfast','farm']);
  assert.equal(p.total,600);
  assert.equal(p.rows[1].start.toISOString(),'2026-12-12T06:10:00.000Z');
  assert.equal(p.points,3000);
  assert.equal(p.over_budget,true);
});
