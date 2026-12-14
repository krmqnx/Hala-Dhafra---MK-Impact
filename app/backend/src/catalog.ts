import { readFileSync } from 'node:fs';
type Product = { id:string; d:[string,string]; ty:string; since:string; en:string; ar:string; by:[string,string]; img:string; price:number; cat:string; story:string; season?:number; cold?:number; place:[string,string] };
type Experience = { id:string; en:string; ar:string; img:string; price:number; kid:number; dur:[string,string]; times:string[]; inc:[string,string][] };
export type Lang = 'en' | 'ar';
export const catalog: {
  products: Product[]; experiences: Experience[];
  activities: [string,string,string,number,number,string,string,string][];
  funds: { k:string; n:[string,string]; d:[string,string]; url?:string }[];
  rewards: [number,string,string][]; qa: {pattern:string; en:string; ar:string}[];
} = JSON.parse(readFileSync(new URL('../db/catalog.json', import.meta.url),'utf8'));
export const producerIds = ['honey','honey','abu-saeed','abu-saeed','umm-salem','umm-salem','sadu-artisan'];
