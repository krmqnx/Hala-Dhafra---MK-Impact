import type {Request, Response} from 'express';
import jwt from 'jsonwebtoken';
import {z} from 'zod';
import {pool, tx} from './db.js';
import {createHash} from 'node:crypto';
export class HttpError extends Error {
  constructor(public status:number, message:string) {super(message);}
}
export function assert(value:unknown, status:number, message:string): asserts value {
  if (!value) throw new HttpError(status,message);
}
export const demoMode = process.env.DEMO_MODE==='true';
const cookie = 'hala_session';
const secure = process.env.PUBLIC_BASE_URL?.startsWith('https://') ?? false;
const options = {httpOnly:true,secure,sameSite:secure?'none' as const:'lax' as const,path:'/'};
function secret() {
  const key = process.env.JWT_SECRET;
  assert(key && key.length>=32,500,'Session secret is missing');
  return key;
}
export function session(req:Request) {
  const token = req.cookies[cookie];
  if (typeof token!=='string') return null;
  try {
    return z.uuid().parse(jwt.verify(token,secret(),{algorithms:['HS256'],issuer:'hala'}).sub);
  } catch {return null;}
}
export function login(res:Response,user:string) {
  res.cookie(cookie,jwt.sign({},secret(),{subject:user,expiresIn:'7d',issuer:'hala',algorithm:'HS256'}),{...options,maxAge:604800000});
}
export function logout(res:Response) {res.clearCookie(cookie,options);}
export async function actor(req:Request) {
  const user = session(req);
  assert(user,401,'Sign in to continue');
  const {rows:[row]} = await pool.query('SELECT id,name,via,role,org,lang FROM users WHERE id=$1',[user]);
  assert(row,401,'Sign in to continue');
  return row as {id:string,name:string,via:string,role:string,org:string|null,lang:string};
}
export async function mutation(req:Request, user:string, fn:Parameters<typeof tx>[0]) {
  const header = req.get('Idempotency-Key');
  const key = header===undefined ? undefined : z.uuid().parse(header);
  const hash = createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');
  return tx(async db=>{
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user]);
    if (key) {
      const {rows:[previous]} = await db.query('SELECT request_hash,response FROM mutations WHERE user_id=$1 AND route=$2 AND key=$3',[user,req.path,key]);
      if (previous) {
        assert(previous.request_hash===hash,409,'Idempotency key belongs to a different request');
        return previous.response;
      }
    }
    const result = await fn(db);
    if (key) await db.query('INSERT INTO mutations VALUES($1,$2,$3,$4,$5)',[user,req.path,key,hash,JSON.stringify(result)]);
    return result;
  });
}
