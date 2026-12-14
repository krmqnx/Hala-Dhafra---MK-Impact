import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
const dummy='0'.repeat(32)+':'+ '0'.repeat(128);
export async function hashPassword(password:string) {
  const salt=randomBytes(16).toString('hex');
  const key=await derive(password,salt,64) as Buffer;
  return salt+':'+key.toString('hex');
}
export async function verifyPassword(password:string, stored:string|null|undefined) {
  const valid=typeof stored==='string'&&/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const [salt,key]=(valid?stored!:dummy).split(':');
  return timingSafeEqual(await derive(password,salt,64) as Buffer,Buffer.from(key,'hex'))&&valid;
}
export const adminEmails=()=>new Set((process.env.ADMIN_EMAILS??'').split(',').map(email=>email.trim().toLowerCase()).filter(Boolean));
export const judgeEmails=new Set(['seller','maker','visitor','youth','partner','admin'].map(role=>role+'@haladhafra.demo'));

/** Shared judge accounts (published password) are sandboxed. */
export function isJudgeEmail(email?:string|null){return /@haladhafra\.demo$/i.test(email??'');}
