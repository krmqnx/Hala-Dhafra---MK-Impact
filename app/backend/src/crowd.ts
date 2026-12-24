// Helpers for a crowd: many visitors in the same minute on one small free server.
import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

/**
 * The visitor's own address. The store's Cloudflare worker puts it first in X-Forwarded-For, and the hosts in between add theirs,
 * so req.ip is a shared proxy: with it, all visitors together counted as a handful of people.
 * A caller can fake this header, so it only spreads load limits. Passwords are limited per account (see auth.ts).
 */
export const clientAddress=(req:Request)=>
  ipKeyGenerator((req.get('X-Forwarded-For')?.split(',')[0]?.trim()||req.ip||'unknown').slice(0,64));

export const RATE_MESSAGE={error:'Try again in a minute',code:'RATE_LIMIT'};
/** A whole audience can share one Wi-Fi address, so limits per address are for floods, not for people. */
export const limitPerAddress=(limit:number,windowMs=60_000)=>rateLimit({windowMs,limit,keyGenerator:clientAddress,
  standardHeaders:'draft-7',legacyHeaders:false,message:RATE_MESSAGE});

/**
 * Remembers an answer for a short time. People who ask while it is being read wait for the same read.
 * Up to staleMs an older answer is given at once while a new one is read, so a busy database doesn't empty the shop.
 */
export function remember<T>(ttlMs:number,read:()=>Promise<T>,staleMs=0) {
  let value:{at:number;data:T}|null=null, pending:Promise<T>|null=null, version=0;
  const get=async():Promise<T>=>{
    if(value&&Date.now()-value.at<ttlMs) return value.data;
    const old=value&&Date.now()-value.at<staleMs?value.data:null;
    if(pending) return old??pending;
    const started=version;
    const mine:Promise<T>=read().then(data=>{
      if(started===version) value={at:Date.now(),data};
      return data;
    }).finally(()=>{if(pending===mine) pending=null;});
    pending=mine;
    if(old===null) return mine;
    mine.catch(()=>{});
    return old;
  };
  return {get,clear(){version++;value=null;pending=null;}};
}

/** A small map that forgets old entries, for example one entry per visitor. */
export class ShortMap<T> {
  private items=new Map<string,{until:number;data:T}>();
  constructor(private ttlMs:number,private max:number) {}
  get(key:string):T|undefined {
    const hit=this.items.get(key);
    if(!hit) return undefined;
    if(hit.until<Date.now()) {this.items.delete(key);return undefined;}
    return hit.data;
  }
  set(key:string,data:T) {
    this.items.delete(key);
    if(this.items.size>=this.max) this.items.delete(this.items.keys().next().value!);
    this.items.set(key,{until:Date.now()+this.ttlMs,data});
  }
  delete(key:string) {this.items.delete(key);}
}
