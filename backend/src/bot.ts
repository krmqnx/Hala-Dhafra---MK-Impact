import {Router} from 'express';
import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {pool, ref} from './db.js';
import {assert} from './http.js';
// Endpoints used by the Make.com Telegram agent «الظفرة» (@Hala_Dhafra_bot).
export const bot=Router();
const SELLERS:Record<string,string>={HD101:'honey',HD102:'abu-saeed',HD103:'umm-salem',HD104:'sadu-artisan'};
bot.use('/bot',(req,_res,next)=>{
  const expected=process.env.BOT_API_KEY??'';
  const got=Buffer.from(req.get('X-Bot-Key')??'');
  assert(expected.length>=16&&got.length===Buffer.byteLength(expected)&&timingSafeEqual(got,Buffer.from(expected)),401,'Bot key required');
  next();
});
const code=z.string().trim().toUpperCase().transform(s=>s.replace(/[^A-Z0-9]/g,'')).refine(s=>s in SELLERS,'Unknown seller');
bot.get('/bot/sellers/:code',async(req,res)=>{
  const producer=SELLERS[code.parse(req.params.code)];
  const {rows:[s]}=await pool.query('SELECT id,name_en,name_ar FROM producers WHERE id=$1',[producer]);
  assert(s,404,'Seller not found');
  const {rows:[c]}=await pool.query('SELECT count(*)::int AS products FROM products WHERE producer_id=$1',[producer]);
  res.json({...s,products:c.products});
});
const listing=z.object({
  seller_code:code,
  name_ar:z.string().trim().min(1).max(120), name_en:z.string().trim().min(1).max(120),
  desc_ar:z.string().trim().min(1).max(500), desc_en:z.string().trim().min(1).max(500),
  price:z.coerce.number().positive().max(10000),
  category:z.string().trim().toLowerCase().transform(c=>['honey','dates','food','crafts'].includes(c)?c:'food'),
  image_url:z.string().url().max(500).optional()
});
bot.post('/bot/products',async(req,res)=>{
  const l=listing.parse(req.body);
  const id=ref('bot').toLowerCase();
  await pool.query(`INSERT INTO products(id,producer_id,name_en,name_ar,desc_en,desc_ar,price_aed,category,image_url,stock)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,10)`,
    [id,SELLERS[l.seller_code],l.name_en,l.name_ar,l.desc_en,l.desc_ar,Math.round(l.price*100)/100,l.category,l.image_url??null]);
  res.status(201).json({ok:true,id,url:(process.env.FRONTEND_ORIGIN??'')+'/#p-'+id});
});
