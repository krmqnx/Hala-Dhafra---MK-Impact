
import express, { Router, type Request } from 'express';
import cookieParser from 'cookie-parser';
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { z, ZodError } from 'zod';
import { currentUser, requireDemo } from './auth.js';
import { catalogueChanged, key, producerReady, ref } from './commerce.js';
import { clientAddress, RATE_MESSAGE, ShortMap } from './crowd.js';
import { ApiError, pool, transaction, type DB } from './db.js';
import { nextQafila, uid } from './domain.js';
import { enqueueBotEvent, notifyBotOfOrder, qafilaDate, sellerShare } from './bot-outbox.js';

const chatId = z.union([z.string(), z.number().int().positive().max(Number.MAX_SAFE_INTEGER)])
  .transform(String).pipe(z.string().regex(/^[1-9][0-9]{0,18}$/))
  .refine(value => BigInt(value) <= 9223372036854775807n);
const sellerInput = z.object({telegram_chat_id: chatId});
const label = z.string().trim().min(1).max(120);

export function normalizePhone(value: string) {
  const phone = value.trim().replace(/[ ()-]/g, '');
  if (/^05\d{8}$/.test(phone)) return '+971' + phone.slice(1);
  if (/^9715\d{8}$/.test(phone)) return '+' + phone;
  return phone;
}

export function validBotKey(header: string, secret: string | undefined) {
  const match = /^Bearer (\S+)$/i.exec(header);
  if (!match || !secret || secret.length < 32) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(match[1]), digest(secret));
}

const phoneMatch = `CASE
  WHEN clean ~ '^05[0-9]{8}$' THEN '+971'||substring(clean from 2)
  WHEN clean ~ '^9715[0-9]{8}$' THEN '+'||clean ELSE clean END`;
async function usersByPhone(db: DB, phone: string) {
  return (await db.query(`SELECT id,role,org FROM users
    CROSS JOIN LATERAL (SELECT regexp_replace(btrim(users.phone),'[ ()-]','','g') AS clean) p
    WHERE NOT demo AND (${phoneMatch})=$1 FOR UPDATE OF users`, [phone])).rows;
}
/** The demo producer store that everyone shares. Anyone can open it, so its original products are protected. */
export const DEMO_STORE = 'umm-salem';
/** Permanent link code for the shared demo store (printed in the judges page QR code). It is public on purpose. */
export const DEMO_STORE_CODE = '552026';
const BOT_LINK = 'https://t.me/HalaBilDhafrabot?start=';
export const demoStoreLink = () => ({code:DEMO_STORE_CODE,deep_link:BOT_LINK+DEMO_STORE_CODE,demo:true,shared:true});
type LinkedSeller = {id:string;name_ar:string;name_en:string;type:string;area:string;sandbox:string|null;shared:boolean};
async function linkedSeller(db: DB, chat: string): Promise<LinkedSeller> {
  const {rows:[producer]} = await db.query(`SELECT id,name_ar,name_en,type,area,NULL::uuid AS sandbox,false AS shared FROM producers
    WHERE telegram_chat_id=$1 FOR SHARE`, [chat]);
  if (producer) return producer;
  // Demo chats: linked to the shared demo store (no sandbox user), or to a judge account's private sandbox.
  const {rows:[demo]} = await db.query(`SELECT p.id,p.name_ar,p.name_en,p.type,p.area,d.sandbox_user AS sandbox,d.sandbox_user IS NULL AS shared
    FROM telegram_demo_links d JOIN producers p ON p.id=d.producer_id WHERE d.chat_id=$1`, [chat]);
  if (!demo) throw new ApiError(404, 'Telegram chat is not linked', 'NOT_LINKED');
  return demo;
}
async function assignChat(db: DB, producer: string, chat: string) {
  await db.query('UPDATE producers SET telegram_chat_id=NULL WHERE telegram_chat_id=$1 AND id<>$2', [chat,producer]);
  await db.query('UPDATE producers SET telegram_chat_id=$1 WHERE id=$2', [chat,producer]);
  await db.query('DELETE FROM telegram_demo_links WHERE chat_id=$1', [chat]);
}
const linkLock = (db: DB) => db.query("SELECT pg_advisory_xact_lock(hashtext('hala-bot-linking'))");

export const botRouter = Router();
const adminPaths = ['/link-requests','/link-requests/:id/approve'];
botRouter.use(rateLimit({
  // Every seller's messages arrive from the same bot, so this is a limit for the whole audience together.
  windowMs: 60_000, limit: 1200, keyGenerator: clientAddress, standardHeaders:'draft-7', legacyHeaders:false,
  message: RATE_MESSAGE
}));
botRouter.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });
const admin = Router();
admin.use(cookieParser(), express.json({limit:'48kb'}));
admin.use(async (req,_res,next) => {
  if (req.get('Authorization')) throw new ApiError(401,'Admin cookie required','SIGN_IN');
  const user = await currentUser(req);
  if (user.demo || user.role !== 'admin') throw new ApiError(403,'Admin access required','FORBIDDEN');
  const origin = req.get('Origin');
  const host = req.get('Host');
  if (origin && ![process.env.FRONTEND_ORIGIN,process.env.PUBLIC_BASE_URL,
    `https://${host}`,`http://${host}`].includes(origin)) {
    throw new ApiError(403,'Origin is not allowed','FORBIDDEN');
  }
  _res.locals.adminId = user.id;
  next();
});
botRouter.get(adminPaths[0], admin);
botRouter.post(adminPaths[1], admin);
admin.get('/link-requests', async (req,res) => {
  const {status} = z.object({status:z.literal('pending').default('pending')}).parse(req.query);
  const {rows} = await pool.query(`SELECT id,telegram_chat_id::text,phone,telegram_name,claimed_name,claimed_shop,status,created_at
    FROM telegram_link_requests WHERE status=$1 ORDER BY created_at,id`, [status]);
  res.json({requests:rows});
});
const approveInput = z.union([
  z.strictObject({producer_id:key}),
  z.strictObject({create_store:z.object({name_ar:label,name_en:label.optional(),area:label})})
]);
admin.post('/link-requests/:id/approve', async (req,res) => {
  const id = uid.parse(req.params.id), input = approveInput.parse(req.body);
  res.json(await transaction(async db => {
    await linkLock(db);
    const {rows:[request]} = await db.query('SELECT *,telegram_chat_id::text AS chat FROM telegram_link_requests WHERE id=$1 FOR UPDATE', [id]);
    if (!request) throw new ApiError(404,'Link request not found','NOT_FOUND');
    if (request.status === 'approved') {
      const {rows:[producer]} = await db.query('SELECT id,name_ar FROM producers WHERE id=$1',[request.producer_id]);
      return {status:'linked',producer};
    }
    if (request.status !== 'pending') throw new ApiError(409,'Link request is no longer pending','NOT_PENDING');
    let producer;
    if ('producer_id' in input) {
      producer = (await db.query('SELECT id,name_ar FROM producers WHERE id=$1',[input.producer_id])).rows[0];
      if (!producer) throw new ApiError(404,'Producer not found','NOT_FOUND');
    } else {
      const {name_ar,name_en,area} = input.create_store;
      const users = await usersByPhone(db,request.phone);
      if (users.length > 1 || users.some(u => !['visitor','family','maker'].includes(u.role) || u.org)) {
        throw new ApiError(409,'Select an existing producer or review the matching user','PHONE_CONFLICT');
      }
      producer = (await db.query(`INSERT INTO producers(id,name_ar,name_en,type,area)
        VALUES($1,$2,$3,'family',$4) RETURNING id,name_ar`,[`store-${randomUUID()}`,name_ar,name_en??name_ar,area])).rows[0];
      if (users[0]) {
        await db.query("UPDATE users SET phone=$2,role='family',org=$3 WHERE id=$1",[users[0].id,request.phone,producer.id]);
      } else {
        const result = await db.query(`INSERT INTO users(name,phone,via,role,org)
          VALUES($1,$2,'phone','family',$3) ON CONFLICT (phone) DO NOTHING`,[request.claimed_name,request.phone,producer.id]);
        if (!result.rowCount) throw new ApiError(409,'Phone is already assigned','PHONE_CONFLICT');
      }
    }
    await assignChat(db,producer.id,request.chat);
    await db.query("UPDATE telegram_link_requests SET status='approved',producer_id=$2,approved_by=$3 WHERE id=$1",
      [id,producer.id,res.locals.adminId]);
    await enqueueBotEvent(db,'account.linked',producer.id,id,{telegram_chat_id:request.chat,producer});
    return {status:'linked',producer};
  }));
});

botRouter.use((req,_res,next) => {
  if (!validBotKey(req.get('Authorization')??'',process.env.BOT_API_KEY)) {
    throw new ApiError(401,'Invalid bot credentials','UNAUTHORIZED');
  }
  next();
});
botRouter.use(express.json({limit:'3mb'}));

botRouter.get('/sellers/:telegram_chat_id', async (req,res) => {
  res.json({producer:await linkedSeller(pool,chatId.parse(req.params.telegram_chat_id))});
});
botRouter.post('/link', async (req,res) => {
  const input = sellerInput.extend({
    phone:z.string().max(30).transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{6,14}$/)),
    telegram_name:label, claimed_name:label, claimed_shop:label.optional()
  }).parse(req.body);
  const result = await transaction(async db => {
    await linkLock(db);
    const users = await usersByPhone(db,input.phone);
    const user = users.length === 1 ? users[0] : undefined;
    if (user?.org && ['family','maker'].includes(user.role)) {
      const {rows:[producer]} = await db.query('SELECT id,name_ar FROM producers WHERE id=$1',[user.org]);
      if (producer) {
        await assignChat(db,producer.id,input.telegram_chat_id);
        await db.query("UPDATE telegram_link_requests SET status='superseded' WHERE telegram_chat_id=$1 AND status='pending'",
          [input.telegram_chat_id]);
        return {status:'linked',producer};
      }
    }
    const {rows:[request]} = await db.query(`INSERT INTO telegram_link_requests(telegram_chat_id,phone,telegram_name,claimed_name,claimed_shop)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT (telegram_chat_id) WHERE status='pending' DO UPDATE SET
      phone=excluded.phone,telegram_name=excluded.telegram_name,claimed_name=excluded.claimed_name,claimed_shop=excluded.claimed_shop RETURNING id`,
      [input.telegram_chat_id,input.phone,input.telegram_name,input.claimed_name,input.claimed_shop??null]);
    return {status:'pending',request_id:request.id};
  });
  res.status(result.status === 'linked' ? 200 : 202).json(result);
});
const telegramDigest = (code: string) => createHmac('sha256', process.env.JWT_SECRET!)
  .update('seller-telegram:' + code).digest('hex');

export async function mintTelegramCode(producer: string) {
  return transaction(async db => {
    await linkLock(db);
    await db.query("DELETE FROM seller_telegram_codes WHERE expires_at<=now() OR producer_id=$1",[producer]);
    for(let attempt=0;attempt<10;attempt++){
      const code=String(randomInt(1_000_000)).padStart(6,'0');
      if(code===DEMO_STORE_CODE)continue;
      const result=await db.query("INSERT INTO seller_telegram_codes VALUES($1,$2,now()+interval '15 minutes') ON CONFLICT DO NOTHING",
        [producer,telegramDigest(code)]);
      if(result.rowCount)return {code,expires_in:900,deep_link:'https://t.me/HalaBilDhafrabot?start='+code};
    }
    throw new ApiError(503,'Could not generate a Telegram code','CODE_UNAVAILABLE');
  });
}
export async function mintDemoTelegramCode(producer: string, sandboxUser: string) {
  await pool.query('DELETE FROM telegram_demo_codes WHERE expires_at<=now() OR sandbox_user=$1',[sandboxUser]);
  for(let attempt=0;attempt<10;attempt++){
    const code=String(randomInt(1_000_000)).padStart(6,'0');
    if(code===DEMO_STORE_CODE)continue;
    const result=await pool.query("INSERT INTO telegram_demo_codes VALUES($1,$2,$3,now()+interval '15 minutes') ON CONFLICT DO NOTHING",
      [telegramDigest(code),producer,sandboxUser]);
    if(result.rowCount&&!(await pool.query('SELECT 1 FROM seller_telegram_codes WHERE digest=$1',[telegramDigest(code)])).rowCount)
      return {code,expires_in:900,deep_link:'https://t.me/HalaBilDhafrabot?start='+code,demo:true};
  }
  throw new ApiError(503,'Could not generate a Telegram code','CODE_UNAVAILABLE');
}
export async function unlinkDemoTelegram(sandboxUser: string) {
  await pool.query('DELETE FROM telegram_demo_links WHERE sandbox_user=$1',[sandboxUser]);
  await pool.query('DELETE FROM telegram_demo_codes WHERE sandbox_user=$1',[sandboxUser]);
}
export async function demoTelegramLinked(sandboxUser: string) {
  return Boolean((await pool.query('SELECT 1 FROM telegram_demo_links WHERE sandbox_user=$1',[sandboxUser])).rowCount);
}
export async function unlinkSellerTelegram(producer: string) {
  await transaction(async db=>{
    await linkLock(db);
    await db.query('UPDATE producers SET telegram_chat_id=NULL WHERE id=$1',[producer]);
    await db.query('DELETE FROM seller_telegram_codes WHERE producer_id=$1',[producer]);
  });
}
botRouter.post('/link/code',async(req,res)=>{
  const input=z.object({code:z.string().regex(/^\d{6}$/),telegram_user_id:chatId,chat_id:chatId,telegram_name:label}).parse(req.body);
  const result=await transaction(async db=>{
    await linkLock(db);
    if(input.code===DEMO_STORE_CODE){
      const {rows:[producer]}=await db.query('SELECT id,name_ar,name_en FROM producers WHERE id=$1',[DEMO_STORE]);
      if(!producer)return {status:'bad_code'};
      await db.query('UPDATE producers SET telegram_chat_id=NULL WHERE telegram_chat_id=$1',[input.chat_id]);
      await db.query(`INSERT INTO telegram_demo_links(chat_id,producer_id,sandbox_user) VALUES($1,$2,NULL)
        ON CONFLICT(chat_id) DO UPDATE SET producer_id=excluded.producer_id,sandbox_user=NULL,linked_at=now()`,[input.chat_id,DEMO_STORE]);
      return {status:'linked',producer,demo:true};
    }
    const {rows:[attempt]}=await db.query("SELECT failures FROM seller_telegram_attempts WHERE telegram_user_id=$1 AND expires_at>now()",
      [input.telegram_user_id]);
    if(attempt?.failures>=5)return {status:'bad_code'};
    const {rows:[link]}=await db.query("DELETE FROM seller_telegram_codes WHERE digest=$1 AND expires_at>now() RETURNING producer_id",
      [telegramDigest(input.code)]);
    if(!link){
      const {rows:[demo]}=await db.query("DELETE FROM telegram_demo_codes WHERE digest=$1 AND expires_at>now() RETURNING producer_id,sandbox_user",
        [telegramDigest(input.code)]);
      if(demo){
        const {rows:[producer]}=await db.query('SELECT id,name_ar,name_en FROM producers WHERE id=$1',[demo.producer_id]);
        // The chat follows the account that is open on the site: any earlier link of this chat is replaced.
        await db.query('UPDATE producers SET telegram_chat_id=NULL WHERE telegram_chat_id=$1',[input.chat_id]);
        await db.query(`INSERT INTO telegram_demo_links(chat_id,producer_id,sandbox_user) VALUES($1,$2,$3)
          ON CONFLICT(chat_id) DO UPDATE SET producer_id=excluded.producer_id,sandbox_user=excluded.sandbox_user,linked_at=now()`,
          [input.chat_id,demo.producer_id,demo.sandbox_user]);
        return {status:'linked',producer,demo:true};
      }
      await db.query(`INSERT INTO seller_telegram_attempts VALUES($1,1,now()+interval '15 minutes')
        ON CONFLICT(telegram_user_id) DO UPDATE SET failures=CASE WHEN seller_telegram_attempts.expires_at<=now() THEN 1 ELSE seller_telegram_attempts.failures+1 END,
        expires_at=CASE WHEN seller_telegram_attempts.expires_at<=now() THEN excluded.expires_at ELSE seller_telegram_attempts.expires_at END`,[input.telegram_user_id]);
      return {status:'bad_code'};
    }
    const {rows:[producer]}=await db.query('SELECT id,name_ar,name_en FROM producers WHERE id=$1',[link.producer_id]);
    await assignChat(db,producer.id,input.chat_id);
    await db.query("UPDATE telegram_link_requests SET status='superseded' WHERE telegram_chat_id=$1 AND status='pending'",[input.chat_id]);
    await enqueueBotEvent(db,'account.linked',producer.id,randomUUID(),
      {telegram_chat_id:input.chat_id,producer:{id:producer.id,name_ar:producer.name_ar}});
    return {status:'linked',producer};
  });
  res.json(result);
});
botRouter.post('/unlink', async (req,res) => {
  const {telegram_chat_id} = sellerInput.parse(req.body);
  await transaction(async db => {
    await linkLock(db);
    const {rowCount:demo} = await db.query('DELETE FROM telegram_demo_links WHERE chat_id=$1',[telegram_chat_id]);
    const {rowCount} = await db.query('UPDATE producers SET telegram_chat_id=NULL WHERE telegram_chat_id=$1',[telegram_chat_id]);
    if (!rowCount && !demo) throw new ApiError(404,'Telegram chat is not linked','NOT_LINKED');
    await db.query("UPDATE telegram_link_requests SET status='superseded' WHERE telegram_chat_id=$1 AND status='pending'",[telegram_chat_id]);
  });
  res.json({status:'unlinked'});
});

const productFields = 'id,name_ar,name_en,price_aed::float8,stock,archived,image_url';
const productUrl = (req: Request,id: string) =>
  `${(process.env.FRONTEND_ORIGIN || process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('Host')}`).replace(/\/$/,'')}/#p-${id}`;
const productView = (req: Request,p: Record<string,unknown>) => ({...p,url:productUrl(req,String(p.id))});
const price = z.number().positive().max(99_999_999.99).multipleOf(.01);
const stock = z.number().int().min(0).max(2147483647);
const imageLimit = 2 * 1024 * 1024;
export function decodeImage(value: string) {
  const match = /^(?:data:(image\/(?:png|jpeg));base64,)?([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new ApiError(400,'Expected a base64 JPEG or PNG image','INVALID_IMAGE');
  const bytes = Buffer.from(match[2],'base64');
  if (bytes.length > imageLimit) throw new ApiError(413,'Image exceeds 2 MB','IMAGE_TOO_LARGE');
  const png = bytes.length >= 45 && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) &&
    bytes.subarray(12,16).toString() === 'IHDR' && bytes.subarray(-8,-4).toString() === 'IEND';
  const jpeg = bytes.length > 8 && bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex')) &&
    bytes.subarray(-2).equals(Buffer.from('ffd9','hex'));
  const type = png ? 'image/png' : jpeg ? 'image/jpeg' : null;
  if (!type || (match[1] && match[1] !== type) || bytes.toString('base64').replace(/=+$/,'') !== match[2].replace(/=+$/,'')) {
    throw new ApiError(400,'Expected a base64 JPEG or PNG image','INVALID_IMAGE');
  }
  return {bytes,type};
}
const addProduct = sellerInput.extend({
  name_ar:label, name_en:label, desc_ar:z.string().trim().min(1).max(5000), desc_en:z.string().trim().min(1).max(5000),
  category:z.enum(['dates','honey','food','crafts']), price_aed:price,
  unit_ar:label.optional(), unit_en:label.optional(), stock:stock.optional(), chilled:z.boolean().optional(),
  in_season:z.boolean().optional(), image:z.string(),
  approval:z.object({text:z.string().trim().min(1).max(10000),voice_file_id:z.string().min(1).max(512).optional(),
    approved_at:z.iso.datetime({offset:true})})
});
botRouter.get('/products', async (req,res) => {
  const {telegram_chat_id} = sellerInput.parse(req.query);
  const products = await transaction(async db => {
    const seller = await linkedSeller(db,telegram_chat_id);
    return (await db.query(`SELECT ${productFields} FROM products
      WHERE producer_id=$1 AND (manager_user_id IS NULL OR manager_user_id=$2::uuid) ORDER BY id`,[seller.id,seller.sandbox])).rows;
  });
  res.json({products:products.map(p=>productView(req,p))});
});
botRouter.post('/products', async (req,res) => {
  const p = addProduct.parse(req.body), {bytes,type} = decodeImage(p.image);
  const id = await transaction(async db => {
    const seller = await linkedSeller(db,p.telegram_chat_id);
    const id = 'tg-' + randomUUID();
    await db.query(`INSERT INTO products(id,producer_id,name_ar,name_en,desc_ar,desc_en,category,price_aed,
      unit_ar,unit_en,stock,chilled,in_season,image_url,manager_user_id,demo_added) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id,seller.id,p.name_ar,p.name_en,p.desc_ar,p.desc_en,p.category,p.price_aed,p.unit_ar??null,p.unit_en??null,
        p.stock??null,p.chilled??false,p.in_season??false,`assets/${id}.png`,seller.sandbox,seller.shared]);
    await db.query('INSERT INTO bot_product_images VALUES($1,$2,$3)',[id,type,bytes]);
    await db.query('INSERT INTO product_approvals VALUES($1,$2,$3,$4)',
      [id,p.approval.text,p.approval.voice_file_id??null,p.approval.approved_at]);
    return id;
  });
  catalogueChanged();
  res.status(201).json({product_id:id,url:productUrl(req,id)});
});
botRouter.patch('/products/:id', async (req,res) => {
  const id = key.parse(req.params.id);
  const p = sellerInput.extend({price_aed:price.optional(),stock:stock.optional(),archived:z.boolean().optional()}).parse(req.body);
  const product = await transaction(async db => {
    const seller = await linkedSeller(db,p.telegram_chat_id);
    const {rows:[updated]} = await db.query(`UPDATE products SET price_aed=coalesce($3,price_aed),
      stock=coalesce($4,stock),archived=coalesce($5,archived)
      WHERE id=$1 AND producer_id=$2 AND manager_user_id IS NOT DISTINCT FROM $6::uuid AND (demo_added OR NOT $7) RETURNING ${productFields}`,
      [id,seller.id,p.price_aed??null,p.stock??null,p.archived??null,seller.sandbox,seller.shared]);
    if (!updated) throw new ApiError(404,'Product not found','NOT_FOUND');
    return updated;
  });
  catalogueChanged();
  res.json(productView(req,product));
});

const period = (days:number) => sellerInput.extend({
  days:z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().min(1).max(365)).default(days)
});
type Line = {product_id:string;name_ar:string;quantity:number;unit_price:number};
type SellerOrder = {id:string;ref:string;created_at:Date;items:Line[];seller_total_aed:number;ready:boolean};
async function sellerOrders(db:DB,producer:string,days:number,waiting:boolean,includeTest:boolean):Promise<SellerOrder[]> {
  const {rows} = await db.query(`SELECT o.id,o.ref,o.created_at,(r.order_id IS NOT NULL) AS ready,
    jsonb_agg(jsonb_build_object('product_id',coalesce(l.item->>'id',l.item->>'product_id'),
      'name_ar',coalesce(l.item->>'name_ar',p.name_ar,l.item->>'id',l.item->>'product_id'),
      'quantity',(l.item->>'quantity')::int,'unit_price',(l.item->>'unit_price')::numeric) ORDER BY l.ord) AS items,
    round(sum((l.item->>'quantity')::numeric*(l.item->>'unit_price')::numeric),2)::float8 AS seller_total_aed
    FROM orders o JOIN users u ON u.id=o.user_id
    CROSS JOIN LATERAL jsonb_array_elements(o.items) WITH ORDINALITY AS l(item,ord)
    LEFT JOIN order_readiness r ON r.order_id=o.id AND r.producer_id=$1
    LEFT JOIN products p ON p.id=coalesce(l.item->>'id',l.item->>'product_id') AND p.producer_id=$1
    WHERE l.item->>'producer_id'=$1 AND o.created_at>=now()-make_interval(days=>$2)
      AND (NOT $3 OR r.order_id IS NULL) AND ($4 OR (NOT u.demo AND u.via<>'demo'))
    GROUP BY o.id,r.order_id ORDER BY o.created_at DESC,o.id`,[producer,days,waiting,includeTest]);
  return rows;
}
botRouter.get('/orders', async (req,res) => {
  const q = period(30).extend({status:z.enum(['waiting','all']).default('all')}).parse(req.query);
  const orders = await transaction(async db => {
    const seller = await linkedSeller(db,q.telegram_chat_id);
    return sellerOrders(db,seller.id,q.days,q.status==='waiting',true);
  });
  res.json({orders});
});
botRouter.get('/sales', async (req,res) => {
  const q = period(7).extend({include_test:z.enum(['0','1']).optional()}).parse(req.query);
  const orders = await transaction(async db => {
    const seller = await linkedSeller(db,q.telegram_chat_id);
    return sellerOrders(db,seller.id,q.days,false,q.include_test==='1'||seller.shared);
  });
  const products = new Map<string,{id:string;name_ar:string;quantity:number}>();
  let items_sold = 0, cents = 0, waiting_orders = 0;
  for (const order of orders) {
    cents += Math.round(order.seller_total_aed*100);
    waiting_orders += Number(!order.ready);
    for (const item of order.items) {
      items_sold += item.quantity;
      const previous = products.get(item.product_id);
      products.set(item.product_id,{id:item.product_id,name_ar:item.name_ar,quantity:(previous?.quantity??0)+item.quantity});
    }
  }
  const total_aed = cents / 100;
  res.json({days:q.days,orders_count:orders.length,items_sold,total_aed,seller_share_aed:sellerShare(total_aed),
    top_products:[...products.values()].sort((a,b)=>b.quantity-a.quantity||a.id.localeCompare(b.id)),
    waiting_orders,next_qafila_date:qafilaDate()});
});
botRouter.post('/orders/:id/ready', async (req,res) => {
  const id = uid.parse(req.params.id), {telegram_chat_id} = sellerInput.parse(req.body);
  res.json(await transaction(async db => {
    const seller = await linkedSeller(db,telegram_chat_id);
    return producerReady(db,id,seller.id);
  }));
});
botRouter.post('/test-order', async (req,res) => {
  requireDemo();
  const {telegram_chat_id} = sellerInput.parse(req.body);
  const order = await transaction(async db => {
    const seller = await linkedSeller(db,telegram_chat_id);
    const {rows:[product]} = await db.query(`SELECT id,name_ar,price_aed,chilled FROM products
      WHERE producer_id=$1 AND NOT archived AND manager_user_id IS NULL ORDER BY (id LIKE 'tg-%') DESC,id LIMIT 1`,[seller.id]);
    if (!product) throw new ApiError(404,'No product is available for this seller','NO_PRODUCTS');
    const {rows:[buyer]} = await db.query("INSERT INTO users(name,via,demo) VALUES('Bot test buyer','guest',true) RETURNING id");
    const items = [{id:product.id,producer_id:seller.id,quantity:1,unit_price:Number(product.price_aed),ship:'qafila',name_ar:product.name_ar}];
    const {rows:[order]} = await db.query(`INSERT INTO orders(ref,user_id,items,subtotal,delivery_fee,total,ship,chilled,pay_method,points_used,points_earned,eta)
      VALUES($1,$2,$3,$4,0,$4,'qafila',$5,'cash',0,0,$6) RETURNING id,ref,items`,
      [ref('Q'),buyer.id,JSON.stringify(items),product.price_aed,product.chilled,nextQafila()]);
    await db.query("INSERT INTO order_events(order_id,stage) VALUES($1,'placed')",[order.id]);
    await notifyBotOfOrder(db,order);
    return order;
  });
  res.status(201).json({order:{id:order.id,ref:order.ref}});
});

botRouter.use((_req,res) => res.status(404).json({error:'Bot API route not found',code:'NOT_FOUND'}));
botRouter.use(((error,_req,res,_next) => {
  if (error instanceof ApiError) { res.status(error.status).json({error:error.message,code:error.code}); return; }
  if (error instanceof ZodError || error?.type==='entity.parse.failed') {
    res.status(400).json({error:'Check the submitted fields',code:'VALIDATION'}); return;
  }
  if (error?.type==='entity.too.large') {
    res.status(413).json({error:'Request body is too large',code:'BODY_TOO_LARGE'}); return;
  }
  console.error('Bot request failed',typeof error?.code==='string'?error.code:'INTERNAL');
  res.status(500).json({error:'Unexpected server error',code:'INTERNAL'});
}) satisfies express.ErrorRequestHandler);

// Pictures are kept in memory after the first read (at most 60 of them, 2 MB each at most, usually far less).
type Picture = {content_type:string;bytes:Buffer};
const pictures = new ShortMap<Picture>(10 * 60_000, 60);
const reading = new Map<string,Promise<Picture|undefined>>();
const pictureId = (id:string) => id.replace(/^tg-listing-/,'listing-');
export const pictureChanged = (id:string) => { pictures.delete(pictureId(id)); };
function picture(id:string) {
  const known = pictures.get(id);
  if (known) return Promise.resolve(known);
  let read = reading.get(id);
  if (!read) {
    read = pool.query('SELECT i.content_type,i.bytes FROM bot_product_images i JOIN products p ON p.id=i.product_id WHERE i.product_id=$1',[id])
      .then(({rows:[image]}) => { if (image) pictures.set(id,image); return image as Picture|undefined; })
      .finally(() => reading.delete(id));
    reading.set(id,read);
  }
  return read;
}
export const botImages = Router();
botImages.get(/^\/assets\/(tg-[a-z0-9-]+)\.png$/, async (req,res) => {
  const image = await picture(pictureId(req.params[0]));
  if (!image) { res.sendStatus(404); return; }
  res.set({'Content-Type':image.content_type,'X-Content-Type-Options':'nosniff',
    'Cache-Control':'public,max-age=300'}).send(image.bytes);
});
