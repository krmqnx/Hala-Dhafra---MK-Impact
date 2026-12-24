import { mintTelegramCode, unlinkSellerTelegram, decodeImage, mintDemoTelegramCode, unlinkDemoTelegram, demoTelegramLinked, DEMO_STORE, demoStoreLink, pictureChanged } from './bot-api.js';
import { randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { currentUser } from './auth.js';
import { ApiError, pool, transaction } from './db.js';
import { catalogueChanged, key, producerReady } from './commerce.js';
import { isJudgeEmail } from './passwords.js';

const productInput=z.object({
  image:z.string().optional(),
  name_ar:z.string().trim().min(1).max(90),name_en:z.string().trim().min(1).max(90),
  desc_ar:z.string().trim().max(500).default(''),desc_en:z.string().trim().max(500).default(''),
  category:z.enum(['honey','dates','food','crafts']),
  price_aed:z.number().min(.01).max(100000).multipleOf(.01),
  stock:z.number().int().min(0).max(100000).nullable(),chilled:z.boolean().default(false)
});
async function sellerScope(req:Request){
  const user=await currentUser(req);
  if(!user.org||!['family','maker'].includes(user.role))throw new ApiError(403,'Producer access required');
  if(!(await pool.query('SELECT 1 FROM producers WHERE id=$1',[user.org])).rowCount)throw new ApiError(403,'Producer access required');
  // Judge accounts share one public password, so everything they create stays in a private sandbox:
  // only that judge sees it, and it never reaches the public shop.
  const {rows:[row]}=await pool.query('SELECT email FROM users WHERE id=$1',[user.id]);
  const judge=isJudgeEmail(row?.email);
  // The demo producer store is shared: what anyone adds there is public, and its original products are read-only.
  const shared=user.demo&&user.org===DEMO_STORE;
  const manager=user.demo&&!shared?user.id:null;
  return {user,producer:user.org,manager,judge,shared,sandbox:judge?user.id:manager};
}
async function readOnlyCheck(id:string,producer:string,judge:boolean,shared:boolean){
  if(!judge&&!shared)return;
  const {rowCount}=await pool.query('SELECT 1 FROM products WHERE id=$1 AND producer_id=$2 AND manager_user_id IS NULL AND (NOT demo_added OR NOT $3)',[id,producer,shared]);
  if(rowCount)throw new ApiError(403,'Demo accounts cannot change live listings','DEMO_READ_ONLY');
}
export const sellerRouter=Router();
sellerRouter.post('/seller/telegram-code',async(req,res)=>{
  const {producer,user,sandbox,shared}=await sellerScope(req);
  if(shared){res.set('Cache-Control','no-store').json(demoStoreLink());return;}
  // Judge and demo accounts get a sandbox link: the store's real Telegram link is never moved or removed.
  if(sandbox){res.set('Cache-Control','no-store').json(await mintDemoTelegramCode(producer,sandbox));return;}
  if(req.get('Authorization'))throw new ApiError(403,'Real seller session required','FORBIDDEN');
  if(user.demo)throw new ApiError(403,'Real seller session required','FORBIDDEN');
  res.set('Cache-Control','no-store').json(await mintTelegramCode(producer));
});
sellerRouter.delete('/seller/telegram-link',async(req,res)=>{
  const {producer,user,sandbox,shared}=await sellerScope(req);
  if(shared)throw new ApiError(403,'Unlink from the Telegram chat','FORBIDDEN');
  if(sandbox){await unlinkDemoTelegram(sandbox);res.status(204).end();return;}
  if(req.get('Authorization'))throw new ApiError(403,'Real seller session required','FORBIDDEN');
  if(user.demo)throw new ApiError(403,'Real seller session required','FORBIDDEN');
  await unlinkSellerTelegram(producer);
  res.status(204).end();
});
sellerRouter.get('/seller/workspace',async(req,res)=>{
  const {user,producer,manager,sandbox,shared}=await sellerScope(req);
  const {rows:products}=await pool.query(`SELECT id,name_en,name_ar,desc_en,desc_ar,category,price_aed,stock,chilled,archived,
      (manager_user_id IS NOT NULL OR demo_added) AS private,demo_added
    FROM products WHERE producer_id=$1 AND (manager_user_id IS NOT DISTINCT FROM $2::uuid OR manager_user_id IS NOT DISTINCT FROM $3::uuid)
    ORDER BY archived,name_ar,id`,[producer,manager,sandbox]);
  // Closed, equally long rolling windows. Demo users see aggregate demo transactions only.
  const parameters=[producer,user.demo,manager];
  const sales=await pool.query(`WITH eligible AS (
      SELECT o.id,o.created_at, (item->>'unit_price')::numeric*(item->>'quantity')::int AS sales,
        (item->>'quantity')::int AS units
      FROM orders o JOIN users buyer ON buyer.id=o.user_id CROSS JOIN LATERAL jsonb_array_elements(o.items) item
      JOIN products p ON p.id=item->>'id'
      WHERE item->>'producer_id'=$1 AND buyer.demo=$2 AND o.created_at>=now()-interval '56 days'
        AND ((p.manager_user_id IS NULL AND NOT $4::boolean) OR p.manager_user_id=$3)
    )
    SELECT count(DISTINCT id) FILTER (WHERE created_at>=now()-interval '28 days')::int AS current_orders,
      count(DISTINCT id) FILTER (WHERE created_at<now()-interval '28 days')::int AS previous_orders,
      coalesce(sum(sales) FILTER (WHERE created_at>=now()-interval '28 days'),0)::float AS current_sales,
      coalesce(sum(sales) FILTER (WHERE created_at<now()-interval '28 days'),0)::float AS previous_sales,
      coalesce(sum(units) FILTER (WHERE created_at>=now()-interval '28 days'),0)::int AS current_units,
      coalesce(sum(units) FILTER (WHERE created_at<now()-interval '28 days'),0)::int AS previous_units FROM eligible`,[...parameters,user.via==='demo'&&!shared]);
  const {rows:orders}=await pool.query(`SELECT o.ref,o.created_at,
      sum((item->>'unit_price')::numeric*(item->>'quantity')::int)::float AS total,
      sum((item->>'quantity')::int)::int AS units,
      EXISTS(SELECT 1 FROM order_readiness r WHERE r.order_id=o.id AND r.producer_id=$1)
      OR EXISTS(SELECT 1 FROM order_events e WHERE e.order_id=o.id AND e.stage IN ('ready','collected','on_qafila','delivered','picked_up')) AS ready
    FROM orders o JOIN users buyer ON buyer.id=o.user_id CROSS JOIN LATERAL jsonb_array_elements(o.items) item
    JOIN products p ON p.id=item->>'id'
    WHERE item->>'producer_id'=$1 AND buyer.demo=$2 AND p.manager_user_id IS NOT DISTINCT FROM $3::uuid
    GROUP BY o.id ORDER BY o.created_at DESC LIMIT 20`,parameters);
  const {rows:[store]}=await pool.query('SELECT telegram_chat_id IS NOT NULL AS linked FROM producers WHERE id=$1',[producer]);
  res.json({products,orders,sales:sales.rows[0],demo:user.demo,shared,sandbox:Boolean(sandbox&&!user.demo),telegram_demo:Boolean(sandbox)||shared,
    telegram_linked:shared?false:sandbox?await demoTelegramLinked(sandbox):store?.linked===true});
});
sellerRouter.post('/seller/products',async(req,res)=>{
  const {producer,sandbox:manager,shared}=await sellerScope(req);
  const p=productInput.parse(req.body);
  const image=p.image&&!manager?decodeImage(p.image):null;
  const id=(manager?'listing-':'tg-')+randomUUID();
  await transaction(async db=>{
    await db.query(`INSERT INTO products(id,producer_id,manager_user_id,name_ar,name_en,desc_ar,desc_en,category,price_aed,stock,chilled,image_url,demo_added)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[id,producer,manager,p.name_ar,p.name_en,p.desc_ar,p.desc_en,p.category,p.price_aed,p.stock,p.chilled,image?`assets/${id.startsWith("tg-")?id:"tg-"+id}.png`:null,shared]);
    if(image)await db.query('INSERT INTO bot_product_images VALUES($1,$2,$3)',[id,image.type,image.bytes]);
  });
  catalogueChanged();
  res.status(201).json({id});
});
sellerRouter.put('/seller/products/:id',async(req,res)=>{
  const {producer,sandbox:manager,judge,shared}=await sellerScope(req);
  const id=key.parse(req.params.id),p=productInput.parse(req.body);
  await readOnlyCheck(id,producer,judge,shared);
  const image=p.image&&!manager?decodeImage(p.image):null;
  await transaction(async db=>{
    const edited=await db.query(`UPDATE products SET name_ar=$4,name_en=$5,desc_ar=$6,desc_en=$7,category=$8,price_aed=$9,stock=$10,chilled=$11,
      image_url=coalesce($12,image_url)
      WHERE id=$1 AND producer_id=$2 AND manager_user_id IS NOT DISTINCT FROM $3::uuid RETURNING id`,
      [id,producer,manager,p.name_ar,p.name_en,p.desc_ar,p.desc_en,p.category,p.price_aed,p.stock,p.chilled,image?`assets/${id.startsWith("tg-")?id:"tg-"+id}.png`:null]);
    if(!edited.rowCount)throw new ApiError(404,'Listing not found','LISTING_NOT_FOUND');
    if(image)await db.query(`INSERT INTO bot_product_images VALUES($1,$2,$3)
      ON CONFLICT(product_id) DO UPDATE SET content_type=excluded.content_type,bytes=excluded.bytes`,[id,image.type,image.bytes]);
  });
  catalogueChanged();
  if(image)pictureChanged(id);
  res.json({id});
});
sellerRouter.patch('/seller/products/:id/status',async(req,res)=>{
  const {producer,sandbox:manager,judge,shared}=await sellerScope(req);
  const id=key.parse(req.params.id),{archived}=z.object({archived:z.boolean()}).parse(req.body);
  await readOnlyCheck(id,producer,judge,shared);
  const edited=await pool.query(`UPDATE products SET archived=$4 WHERE id=$1 AND producer_id=$2 AND manager_user_id IS NOT DISTINCT FROM $3::uuid RETURNING id`,[id,producer,manager,archived]);
  if(!edited.rowCount)throw new ApiError(404,'Listing not found','LISTING_NOT_FOUND');
  catalogueChanged();
  res.json({id,archived});
});

sellerRouter.post('/seller/orders/:ref/ready',async(req,res)=>{
  const {user,producer,manager}=await sellerScope(req);
  const reference=z.string().regex(/^Q-[A-Z0-9]+$/).max(30).parse(req.params.ref);
  const result=await transaction(async db=>{
    const {rows:[order]}=await db.query(`SELECT o.id FROM orders o JOIN users buyer ON buyer.id=o.user_id
      WHERE o.ref=$1 AND buyer.demo=$2 AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(o.items) item JOIN products p ON p.id=item->>'id'
        WHERE item->>'producer_id'=$3 AND p.manager_user_id IS NOT DISTINCT FROM $4::uuid
      ) AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(o.items) item LEFT JOIN products p ON p.id=item->>'id'
        WHERE item->>'producer_id'=$3 AND (p.id IS NULL OR p.manager_user_id IS DISTINCT FROM $4::uuid)
      )`,[reference,user.demo,producer,manager]);
    if(!order)throw new ApiError(404,'Order not found for this producer','LISTING_NOT_FOUND');
    return producerReady(db,order.id,producer,user.id);
  });
  res.json(result);
});
