import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {actor, assert, demoMode, login, logout, session} from './http.js';
import {balance, ledger, pool, tx} from './db.js';
import {day, label, lang, phone, uuid} from './rules.js';
export const accounts=Router();
const authLimit=rateLimit({windowMs:15*60000,limit:50,standardHeaders:'draft-7',legacyHeaders:false,
  handler:(_req,res)=>res.status(429).json({error:'Try again later'})});
accounts.use('/auth',authLimit);
const contact=z.discriminatedUnion('via',[
  z.object({via:z.literal('phone'),phone}),
  z.object({via:z.literal('email'),email:z.email().max(254).transform(x=>x.toLowerCase())})
]);
accounts.post('/auth/otp/start',async (req,res)=>{
  assert(demoMode,503,'OTP provider is not configured');
  const input=contact.parse(req.body);
  const result=await tx(async db=>{
    await db.query('DELETE FROM otp_challenges WHERE expires_at<=now()');
    const {rows:[row]}=await db.query('INSERT INTO otp_challenges(via) VALUES($1) RETURNING id,expires_at',
      [input.via]);
    return row;
  });
  res.json({challenge_id:result.id,expires_at:result.expires_at,demo:true});
});
accounts.post('/auth/otp/verify',async (req,res)=>{
  assert(demoMode,503,'OTP provider is not configured');
  const data=z.object({challenge_id:uuid,code:z.string().regex(/^\d{4}$/)}).parse(req.body);
  assert(data.code==='1234',401,'Invalid code');
  const current=session(req);
  const result=await tx(async db=>{
    const {rows:[challenge]}=await db.query('DELETE FROM otp_challenges WHERE id=$1 AND expires_at>now() RETURNING via',[data.challenge_id]);
    assert(challenge,401,'Challenge expired or already used');
    // Demo OTP never grants the identity or permissions of an existing phone/email account.
    const {rows:[existing]}=await db.query("SELECT id,name,via,role,org,lang FROM users WHERE id=$1 AND demo_key IS NOT NULL AND role='visitor' AND via NOT IN ('phone','email') FOR UPDATE",[current]);
    const {rows:[user]}=existing
      ? await db.query('UPDATE users SET via=$2 WHERE id=$1 RETURNING id,name,via,role,org,lang',[existing.id,challenge.via])
      : await db.query('INSERT INTO users(via,demo_key) VALUES($1,$2) RETURNING id,name,via,role,org,lang',[challenge.via,randomUUID()]);
    await ledger(db,user.id,3250,'welcome','demo-wallet');
    return {user,balance:await balance(db,user.id),demo:true};
  });
  login(res,result.user.id);
  res.json(result);
});
accounts.post('/auth/uaepass/mock',async (req,res)=>{
  assert(demoMode,503,'UAE PASS demo is disabled');
  const {guest,lang:locale}=z.object({guest:z.boolean().default(false),lang:lang.default('en')}).parse(req.body??{});
  const current=session(req);
  const result=await tx(async db=>{
    const {rows:[existing]}=await db.query("SELECT id,name,via,role,org,lang FROM users WHERE id=$1 AND ($2 OR via='uaepass')",[current,guest]);
    const {rows:[user]}=existing
      ? guest || existing.name ? {rows:[existing]} : await db.query("UPDATE users SET name='Moaz Ibrahim' WHERE id=$1 RETURNING id,name,via,role,org,lang",[existing.id])
      : await db.query("INSERT INTO users(name,via,lang,demo_key) VALUES($1,'uaepass',$2,$3) RETURNING id,name,via,role,org,lang",
        [guest?'':'Moaz Ibrahim',locale,randomUUID()]);
    const {rows:[row]}=await db.query('SELECT demo_key FROM users WHERE id=$1',[user.id]);
    if (row.demo_key) await ledger(db,user.id,3250,'welcome','demo-wallet');
    return {user,balance:await balance(db,user.id),demo:true};
  });
  login(res,result.user.id);
  res.json(result);
});
accounts.post('/auth/logout',(_req,res)=>{logout(res);res.json({ok:true});});
accounts.get('/me',async (req,res)=>{
  const user=await actor(req);
  const {rows:[profile]}=await pool.query('SELECT *,visit_from::text,visit_to::text FROM profiles WHERE user_id=$1',[user.id]);
  res.json({user,profile:profile??null,balance:await balance(pool,user.id)});
});
const account=z.object({name:label.optional(),lang:lang.optional()}).strict();
accounts.put('/me',async (req,res)=>{
  const user=await actor(req),data=account.parse(req.body);
  const {rows:[updated]}=await pool.query('UPDATE users SET name=coalesce($2,name),lang=coalesce($3,lang) WHERE id=$1 RETURNING id,name,via,role,org,lang',
    [user.id,data.name,data.lang]);
  res.json({user:updated,balance:await balance(pool,user.id)});
});
const profile=z.object({
  name:label.optional(),lang:lang.optional(),interests:z.array(label).max(20).default([]),
  visit_from:day.nullish(),visit_to:day.nullish(),group_type:z.enum(['solo','couple','family','group']).default('family'),
  area:label.nullish()
}).refine(d=>!d.visit_from||!d.visit_to||d.visit_from<=d.visit_to,{path:['visit_to'],message:'Visit end must follow the start'});
accounts.put('/me/profile',async (req,res)=>{
  const user=await actor(req),data=profile.parse(req.body);
  res.json(await tx(async db=>{
    const {rows:[updated]}=await db.query('UPDATE users SET name=coalesce($2,name),lang=coalesce($3,lang) WHERE id=$1 RETURNING id,name,via,role,org,lang',
      [user.id,data.name,data.lang]);
    const {rows:[p]}=await db.query(`INSERT INTO profiles VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id) DO UPDATE SET
      interests=excluded.interests,visit_from=excluded.visit_from,visit_to=excluded.visit_to,group_type=excluded.group_type,area=excluded.area
      RETURNING *,visit_from::text,visit_to::text`,[user.id,data.interests,data.visit_from,data.visit_to,data.group_type,data.area]);
    await ledger(db,user.id,500,'welcome','profile');
    return {user:updated,profile:p,balance:await balance(db,user.id)};
  }));
});
