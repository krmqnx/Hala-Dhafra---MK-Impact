import { adminEmails, judgeEmails, hashPassword, verifyPassword } from './passwords.js';
import { rateLimit } from 'express-rate-limit';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ApiError, balance, pool, transaction } from './db.js';
import { seedVisitDemo } from './demo-roles.js';
import { date, lang } from './domain.js';

export const demo=process.env.DEMO_MODE==='true';
const secure=process.env.PUBLIC_BASE_URL?.startsWith('https:')??false;
const cookie={httpOnly:true,secure,sameSite:secure?'none' as const:'lax' as const,partitioned:secure,path:'/api/v1'};
const secret=()=>process.env.JWT_SECRET!;
export type User={id:string;name:string;role:string;org:string|null;via:string;lang:'en'|'ar';last_visit:Date|null;demo:boolean};
export function readId(req:Request):string|null {
  try {
    const bearer=demo?req.get('Authorization')?.match(/^Bearer (\S+)$/i):null;
    const claims=bearer
      ?jwt.verify(bearer[1],secret(),{algorithms:['HS256'],issuer:'hala-dhafra-demo',audience:'demo-workspace'})
      :jwt.verify(req.cookies.hala_session,secret(),{algorithms:['HS256'],issuer:'hala-dhafra'});
    return typeof claims==='object'&&typeof claims.sub==='string'?claims.sub:null;
  } catch { return null; }
}
function setSession(res:Response,id:string) {
  res.cookie('hala_session',jwt.sign({},secret(),{subject:id,algorithm:'HS256',issuer:'hala-dhafra',expiresIn:'14d'}),{...cookie,maxAge:14*86_400_000});
}
export async function currentUser(req:Request):Promise<User> {
  const id=readId(req);
  if(!id) throw new ApiError(401,'Sign in first','SIGN_IN');
  const {rows}=await pool.query('SELECT id,name,role,org,via,lang,last_visit,demo FROM users WHERE id=$1 AND (NOT demo OR $2)',[id,demo]);
  if(!rows[0]) throw new ApiError(401,'Sign in first','SIGN_IN');
  return rows[0];
}
export function requireDemo() {
  if(!demo) throw new ApiError(503,'Demo sign-in and checkout are disabled','DEMO_DISABLED');
}
async function createGuest(req:Request,res:Response) {
  const prior=readId(req);
  if(prior) {
    const found=await pool.query('SELECT id FROM users WHERE id=$1 AND (NOT demo OR $2)',[prior,demo]);
    if(found.rowCount) return prior;
  }
  const id=await transaction(async db=>{
    const {rows}=await db.query("INSERT INTO users(via,demo) VALUES('guest',$1) RETURNING id",[demo]);
    return rows[0].id as string;
  });
  setSession(res,id);
  return id;
}
async function account(id:string) {
  const {rows}=await pool.query(`SELECT u.id,u.demo,u.name,u.via,u.role,u.org,u.lang,u.last_visit,p.user_id IS NOT NULL AS done,
  coalesce(p.interests,'{}') AS interests,p.visit_from::text,p.visit_to::text,p.group_type,p.area,p.adults,p.children FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=$1`,[id]);
  return {user:rows[0],balance:await balance(pool,id)};
}
const profile=z.object({
  interests:z.array(z.string().trim().min(1).max(30)).max(18).default([]),visit_from:date.nullish(),visit_to:date.nullish(),
  group_type:z.enum(['solo','couple','family','group']).default('family'),area:z.string().trim().min(1).max(80).nullish(),
  adults:z.number().int().min(1).max(24).nullish(),children:z.number().int().min(0).max(24).nullish()
}).refine(p=>!p.visit_from||!p.visit_to||p.visit_to>=p.visit_from,{path:['visit_to'],message:'End date must follow start date'});
const demoOrgs=new Set(['arabiers','honey','abu-saeed','umm-salem','sadu-artisan']);
const editable=z.object({name:z.string().trim().max(80),lang,role:z.enum(['visitor','family','maker','partner','youth']).optional(),org:z.string().min(1).max(80).nullish()});
const router=Router();
router.post('/auth/session',async(req,res)=>{
  res.json(await account(await createGuest(req,res)));
});
router.post('/auth/demo',async(req,res)=>{
  requireDemo();
  const {lang:locale,role}=z.object({
    lang,role:z.enum(['family','youth','partner','visitor']).default('family')
  }).parse(req.body??{});
  const labels={
    family:['Umm Salem Demo Store','متجر أم سالم التجريبي','umm-salem'],
    youth:['Dhafra Youth Demo','متطوّع تجريبي من شباب الظفرة',null],
    partner:['Arabiers Holidays Demo','أرابيرز هوليدايز · حساب تجريبي','arabiers'],
    visitor:['Al Dhafra Visitor Demo','زائر تجريبي للظفرة',null]
  } as const;
  const [en,ar,org]=labels[role];
  const name=locale==='ar'?ar:en;
  const id=await transaction(async db=>{
    const previous=readId(req);
    if(previous) {
      const {rowCount}=await db.query(`UPDATE users SET org=$3,lang=$4,name=$5
        WHERE id=$1 AND demo AND via='demo' AND role=$2`,[previous,role,org,locale,name]);
      if(rowCount)return previous;
    }
    const {rows:[user]}=await db.query(`INSERT INTO users(name,via,role,org,lang,demo)
      VALUES($1,'demo',$2,$3,$4,true) RETURNING id`,[name,role,org,locale]);
    await db.query("INSERT INTO profiles(user_id,group_type,area,adults,children) VALUES($1,'family','liwa',2,2)",[user.id]);
    await db.query("INSERT INTO points_ledger(user_id,delta,reason,ref) VALUES($1,500,'welcome','profile')",[user.id]);
    if(role!=='family'){
      await seedVisitDemo(db,user.id,role,name);
      return user.id as string;
    }
    await db.query(`WITH stock(id,quantity) AS (VALUES ('paste',28),('maamoul',4))
      INSERT INTO products(id,producer_id,manager_user_id,name_en,name_ar,desc_en,desc_ar,price_aed,category,chilled,in_season,story_audio_url,image_url,stock)
      SELECT 'listing-'||gen_random_uuid(),p.producer_id,$1,p.name_en,p.name_ar,p.desc_en,p.desc_ar,p.price_aed,p.category,p.chilled,p.in_season,p.story_audio_url,p.image_url,s.quantity
      FROM products p JOIN stock s ON s.id=p.id WHERE p.producer_id='umm-salem'`,[user.id]);
    await db.query(`WITH samples(product,days,quantity) AS (
        VALUES ('paste',2,6),('maamoul',8,5),('paste',15,4),('paste',36,2),('maamoul',42,2)
      ), inserted AS (
        INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,pay_method,points_used,points_earned,eta,created_at)
        SELECT 'Q-'||upper(replace(gen_random_uuid()::text,'-',''))::varchar(24),$1,
          jsonb_build_array(jsonb_build_object('id',p.id,'quantity',s.quantity,'producer_id',p.producer_id,'unit_price',p.price_aed,'ship','qafila')),
          p.price_aed*s.quantity,0,p.price_aed*s.quantity,'qafila',p.chilled,'cash',0,0,
          now()-make_interval(days=>s.days-3),now()-make_interval(days=>s.days)
        FROM samples s JOIN products base ON base.id=s.product
        JOIN products p ON p.manager_user_id=$1 AND p.name_en=base.name_en
        RETURNING id,created_at
      )
      INSERT INTO order_events(order_id,stage,at)
      SELECT id,'placed',created_at FROM inserted
      UNION ALL SELECT id,'ready',created_at+interval '1 day' FROM inserted WHERE created_at<now()-interval '3 days'`,[user.id]);
    return user.id as string;
  });
  setSession(res,id);
  const demo_token=jwt.sign({},secret(),{
    subject:id,algorithm:'HS256',issuer:'hala-dhafra-demo',audience:'demo-workspace',expiresIn:'14d'
  });
  res.json({...await account(id),demo_token});
});
router.post('/auth/logout',(_req,res)=>{res.clearCookie('hala_session',cookie);res.status(204).end();});
const credentials=z.object({email:z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password:z.string().max(128)});
const registerInput=credentials.extend({name:z.string().trim().min(1).max(80),
  password:z.string().min(8).max(128),confirm_password:z.string().max(128)})
  .refine(input=>input.password===input.confirm_password,{path:['confirm_password']});
const limitPasswords=rateLimit({windowMs:15*60_000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,
  message:{error:'Try again later',code:'RATE_LIMIT'}});
router.post('/auth/register',limitPasswords,async(req,res)=>{
  const {email,password,name}=registerInput.parse(req.body);
  if(adminEmails().has(email)||judgeEmails.has(email))throw new ApiError(409,'Account unavailable','ACCOUNT_UNAVAILABLE');
  const digest=await hashPassword(password);
  const {rows:[user]}=await pool.query(`INSERT INTO users(email,password_hash,name,via,role,demo)
    VALUES($1,$2,$3,'email','visitor',false) ON CONFLICT DO NOTHING RETURNING id`,[email,digest,name]);
  if(!user)throw new ApiError(409,'Account unavailable','ACCOUNT_UNAVAILABLE');
  setSession(res,user.id);
  res.status(201).json(await account(user.id));
});
router.post('/auth/login',limitPasswords,async(req,res)=>{
  const {email,password}=credentials.parse(req.body);
  const {rows:[user]}=await pool.query('SELECT id,password_hash FROM users WHERE lower(email)=$1 AND NOT demo',[email]);
  if(!await verifyPassword(password,user?.password_hash))throw new ApiError(401,'Wrong email or password','BAD_CREDENTIALS');
  setSession(res,user.id);
  res.json(await account(user.id));
});
router.post('/auth/uaepass/mock',async(req,res)=>{
  requireDemo();
  const existing=readId(req);
  const {rows:[local]}=await pool.query("SELECT id FROM users WHERE id=$1 AND demo",[existing]);
  const {rows:[guest]}=local?{rows:[]}:await pool.query("INSERT INTO users(via,demo) VALUES('guest',true) RETURNING id");
  const id=local?.id??guest.id;
  await pool.query("UPDATE users SET via='uaepass',name=coalesce(nullif(name,''),'Moaz Ibrahim') WHERE id=$1 AND demo",[id]);
  setSession(res,id);
  res.json(await account(id));
});
router.get('/me',async(req,res)=>res.json(await account((await currentUser(req)).id)));
router.put('/me',async(req,res)=>{
  const user=await currentUser(req), body=editable.parse(req.body);
  // Self-selected labels are allowed for isolated demo accounts only. Staff permissions use provisioned accounts.
  const canEditDemoRole=user.demo&&['visitor','family','maker','partner','youth'].includes(user.role);
  if(body.org!=null){
    if(body.org!==user.org&&!(canEditDemoRole&&demoOrgs.has(body.org))) {
      throw new ApiError(403,'You cannot select this store','ORG_FORBIDDEN');
    }
    const producer=await pool.query('SELECT 1 FROM producers WHERE id=$1',[body.org]);
    if(!producer.rowCount)throw new ApiError(400,'Store not found','ORG_NOT_FOUND');
  }
  if(canEditDemoRole) {
    await pool.query('UPDATE users SET name=$2,lang=$3,role=$4,org=$5 WHERE id=$1',
      [user.id,body.name,body.lang,body.role??user.role,body.org===undefined?user.org:body.org]);
  } else {
    await pool.query('UPDATE users SET name=$2,lang=$3 WHERE id=$1',[user.id,body.name,body.lang]);
  }
  res.json(await account(user.id));
});
router.put('/me/profile',async(req,res)=>{
  const user=await currentUser(req), p=profile.parse(req.body);
  const grant=await transaction(async db=>{
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
    await db.query(`INSERT INTO profiles(user_id,interests,visit_from,visit_to,group_type,area,adults,children) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(user_id) DO UPDATE SET interests=excluded.interests,visit_from=excluded.visit_from,visit_to=excluded.visit_to,group_type=excluded.group_type,area=excluded.area,adults=excluded.adults,children=excluded.children`,
    [user.id,p.interests,p.visit_from,p.visit_to,p.group_type,p.area,p.adults,p.children]);
    return (await db.query("INSERT INTO points_ledger(user_id,delta,reason,ref) VALUES($1,500,'welcome','profile') ON CONFLICT DO NOTHING",[user.id])).rowCount;
  });
  res.json({...await account(user.id),welcome_points:grant?500:0});
});
export const authRouter=router;
