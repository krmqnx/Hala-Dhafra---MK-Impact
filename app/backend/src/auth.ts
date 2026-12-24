import { adminEmails, judgeEmails, hashPassword, verifyPassword } from './passwords.js';
import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { limitPerAddress, ShortMap } from './crowd.js';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ApiError, pool, transaction, type DB } from './db.js';
import { sampleTrips, seedYouthDemo } from './demo-roles.js';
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
// The database is far from the server, so a demo visitor's own row is kept for a few seconds between requests.
const demoUsers=new ShortMap<User>(20_000,2000);
export async function currentUser(req:Request):Promise<User> {
  const id=readId(req);
  if(!id) throw new ApiError(401,'Sign in first','SIGN_IN');
  const known=demo?demoUsers.get(id):undefined;
  if(known) return known;
  const {rows}=await pool.query('SELECT id,name,role,org,via,lang,last_visit,demo FROM users WHERE id=$1 AND (NOT demo OR $2)',[id,demo]);
  if(!rows[0]) throw new ApiError(401,'Sign in first','SIGN_IN');
  if(rows[0].demo) demoUsers.set(id,rows[0]);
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
  const {rows}=await pool.query("INSERT INTO users(via,demo) VALUES('guest',$1) RETURNING id",[demo]);
  const id=rows[0].id as string;
  setSession(res,id);
  return id;
}
async function account(id:string) {
  const {rows}=await pool.query(`SELECT u.id,u.demo,u.name,u.via,u.role,u.org,u.lang,u.last_visit,p.user_id IS NOT NULL AS done,
  coalesce(p.interests,'{}') AS interests,p.visit_from::text,p.visit_to::text,p.group_type,p.area,p.adults,p.children,
  (SELECT coalesce(sum(delta),0)::int FROM points_ledger WHERE user_id=u.id) AS balance FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=$1`,[id]);
  if(!rows[0]) throw new ApiError(401,'Sign in first','SIGN_IN');
  const {balance,...user}=rows[0];
  if(user.demo) demoUsers.set(id,user);
  return {user,balance};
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
  const previous=readId(req);
  let id='', fresh:{user:User&Record<string,unknown>;balance:number}|null=null;
  if(previous) {
    const {rowCount}=await pool.query(`UPDATE users SET org=$3,lang=$4,name=$5
      WHERE id=$1 AND demo AND via='demo' AND role=$2`,[previous,role,org,locale,name]);
    if(rowCount)id=previous;
    demoUsers.delete(previous);
  }
  if(!id) {
    id=randomUUID();
    // The account, its profile and its welcome points in one trip to the database: an audience signs in within the same minute.
    const create=(db:DB)=>db.query(`WITH person AS (INSERT INTO users(id,name,via,role,org,lang,demo) VALUES($1,$2,'demo',$3,$4,$5,true)),
      about AS (INSERT INTO profiles(user_id,group_type,area,adults,children) VALUES($1,'family','liwa',2,2))
      ${role==='visitor'||role==='partner'?`,trips AS (${sampleTrips('$1','$3')})`:''}
      INSERT INTO points_ledger(user_id,delta,reason,ref) VALUES($1,500,'welcome','profile')`,[id,name,role,org,locale]);
    // The producer role opens the shared demo store (see seller.ts); the other roles get their own sample records.
    if(role==='youth')await transaction(async db=>{await create(db);await seedYouthDemo(db,id,name);});
    else await create(pool);
    fresh={user:{id,demo:true,name,via:'demo',role,org,lang:locale,last_visit:null,done:true,interests:[],visit_from:null,visit_to:null,
      group_type:'family',area:'liwa',adults:2,children:2},balance:500};
    demoUsers.set(id,fresh.user);
  }
  setSession(res,id);
  const demo_token=jwt.sign({},secret(),{
    subject:id,algorithm:'HS256',issuer:'hala-dhafra-demo',audience:'demo-workspace',expiresIn:'14d'
  });
  res.json({...fresh??await account(id),demo_token});
});
router.post('/auth/logout',(_req,res)=>{res.clearCookie('hala_session',cookie);res.status(204).end();});
const credentials=z.object({email:z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password:z.string().max(128)});
const registerInput=credentials.extend({name:z.string().trim().min(1).max(80),
  password:z.string().min(8).max(128),confirm_password:z.string().max(128)})
  .refine(input=>input.password===input.confirm_password,{path:['confirm_password']});
// Wrong passwords are counted per account, wherever they come from. Judges who share one account and one Wi-Fi are not blocked.
const limitPasswords=rateLimit({windowMs:15*60_000,limit:20,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false,
  keyGenerator:req=>String(req.body?.email??'').trim().toLowerCase().slice(0,254),
  message:{error:'Try again later',code:'RATE_LIMIT'}});
const limitAccounts=limitPerAddress(60,15*60_000);
router.post('/auth/register',limitAccounts,async(req,res)=>{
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
  demoUsers.delete(id);
  setSession(res,id);
  res.json(await account(id));
});
router.get('/me',async(req,res)=>{
  const id=readId(req);
  if(!id) throw new ApiError(401,'Sign in first','SIGN_IN');
  const found=await account(id);
  if(found.user.demo&&!demo) throw new ApiError(401,'Sign in first','SIGN_IN');
  res.json(found);
});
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
  demoUsers.delete(user.id);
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
