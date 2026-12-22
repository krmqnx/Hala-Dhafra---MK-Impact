import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { hashPassword, verifyPassword } from './passwords.js';

test('password hashing uses a fresh salt and rejects wrong or missing credentials',async()=>{
  const a=await hashPassword('A-test-password');
  const b=await hashPassword('A-test-password');
  assert.notEqual(a,b);
  assert.equal(await verifyPassword('A-test-password',a),true);
  assert.equal(await verifyPassword('wrong password',a),false);
  assert.equal(await verifyPassword('A-test-password',null),false);
});

const database=process.env.HALA_TEST_DATABASE_URL;
test('password, seller linking and administrator HTTP contracts', {skip:!database}, async()=>{
  process.env.DATABASE_URL=database;
  process.env.DEMO_MODE='true';
  process.env.JWT_SECRET='integration-only-hala-secret-123456789';
  process.env.BOT_API_KEY='integration-only-hala-bot-key-123456789';
  process.env.ADMIN_EMAILS='reserved@example.test';
  process.env.BOT_WEBHOOK_KEY='integration-webhook-key';
  process.env.BOT_WEBHOOK_URL='https://example.test/hook';
  const {default:express}=await import('express');
  const {default:cookieParser}=await import('cookie-parser');
  const {migrate,pool,ApiError}=await import('./db.js');
  const {authRouter}=await import('./auth.js');
  const {botRouter}=await import('./bot-api.js');
  const {sellerRouter}=await import('./seller.js');
  const {commerceRouter}=await import('./commerce.js');
  const {applicationsRouter}=await import('./seller-applications.js');
  const {ZodError}=await import('zod');
  await migrate();
  const app=express();
  app.use('/api/v1/bot',botRouter);
  app.use('/api/v1',express.json(),cookieParser(),authRouter,sellerRouter,applicationsRouter,commerceRouter);
  app.use(((error,_req,res,_next)=>{
    if(error instanceof ApiError)res.status(error.status).json({error:error.message,code:error.code});
    else if(error instanceof ZodError)res.status(400).json({code:'VALIDATION'});
    else res.status(500).json({error:String(error)});
  }) satisfies import('express').ErrorRequestHandler);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const address=server.address();
    assert.ok(address&&typeof address!=='string');
    const base='http://127.0.0.1:'+address.port+'/api/v1';
    const call=(path:string,method='GET',body?:object,cookie='',bot=false)=>fetch(base+path,{
      method,headers:{'Content-Type':'application/json',Cookie:cookie,...(bot?{Authorization:'Bearer '+process.env.BOT_API_KEY}:{})},
      body:body===undefined?undefined:JSON.stringify(body)
    });
    const password='test-password-4321', email=randomUUID()+'@example.test';
    const values={name:'Test Seller',email,password,confirm_password:password};
    assert.equal((await call('/auth/register','POST',{...values,confirm_password:'different'})).status,400);
    assert.equal((await call('/auth/register','POST',{...values,email:'reserved@example.test'})).status,409);
    const register=await call('/auth/register','POST',values);
    assert.equal(register.status,201);
    const {user}=await register.json();
    assert.equal(user.role,'visitor');
    const login=await call('/auth/login','POST',{email:email.toUpperCase(),password});
    assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie')!.split(';')[0];
    for(const address of [email,'missing@example.test']){
      const wrong=await call('/auth/login','POST',{email:address,password:'incorrect'});
      assert.equal(wrong.status,401);
      assert.deepEqual(await wrong.json(),{error:'Wrong email or password',code:'BAD_CREDENTIALS'});
    }
    assert.equal((await call('/admin/seller-applications')).status,401);
    assert.equal((await call('/admin/seller-applications','GET',undefined,cookie)).status,403);
    assert.equal((await call('/admin/seller-applications/'+randomUUID()+'/approve','POST',{},cookie)).status,403);
    assert.equal((await call('/bot/link-requests','GET',undefined,cookie)).status,403);
    await pool.query("UPDATE users SET role='admin' WHERE id=$1",[user.id]);
    assert.equal((await call('/admin/seller-applications','GET',undefined,cookie)).status,200);
    assert.equal((await call('/bot/link-requests','GET',undefined,cookie)).status,200);
    const producer='test-'+randomUUID();
    await pool.query("INSERT INTO producers(id,name_ar,name_en,type,area) VALUES($1,'Test','Test','family','Liwa')",[producer]);
    await pool.query("UPDATE users SET role='family',org=$2 WHERE id=$1",[user.id,producer]);
    const mint=async()=>{
      const response=await call('/seller/telegram-code','POST',{},cookie);
      assert.equal(response.status,200);
      const payload=await response.json();
      assert.equal(payload.deep_link,'https://t.me/HalaBilDhafrabot?start='+payload.code);
      return payload.code as string;
    };
    const telegram=String(BigInt('0x'+randomUUID().slice(0,8))+1n);
    const link=async(code:string)=>{
      const response=await call('/bot/link/code','POST',{code,telegram_user_id:telegram,chat_id:telegram,telegram_name:'Test'},'',true);
      assert.equal(response.status,200);
      return response.json();
    };
    const code=await mint();
    assert.deepEqual(await link(code==='000000'?'000001':'000000'),{status:'bad_code'});
    assert.deepEqual(await link(code),{status:'linked',producer:{id:producer,name_ar:'Test',name_en:'Test'}});
    assert.deepEqual(await link(code),{status:'bad_code'});
    const {rows:[notification]}=await pool.query("SELECT payload FROM bot_webhook_outbox WHERE event='account.linked' AND producer_id=$1",[producer]);
    assert.deepEqual(notification.payload,{telegram_chat_id:telegram,producer:{id:producer,name_ar:'Test'}});
    const expired=await mint();
    await pool.query("UPDATE seller_telegram_codes SET expires_at=now()-interval '1 minute' WHERE producer_id=$1",[producer]);
    assert.deepEqual(await link(expired),{status:'bad_code'});
    const limited=await mint();
    const wrong=limited==='000000'?'000001':'000000';
    assert.deepEqual(await link(wrong),{status:'bad_code'});
    assert.deepEqual(await link(wrong),{status:'bad_code'});
    assert.deepEqual(await link(limited),{status:'bad_code'});
    assert.equal((await call('/seller/telegram-link','DELETE',undefined,cookie)).status,204);
    process.env.DEMO_ACCOUNTS_PASSWORD='test-judge-password';
    process.env.ADMIN_ACCOUNTS_PASSWORD='test-separate-admin-password';
    const {seed}=await import('./seed.js');
    await seed();
    const judge=await call('/auth/login','POST',{email:'seller@haladhafra.demo',password:process.env.DEMO_ACCOUNTS_PASSWORD});
    assert.equal(judge.status,200);
    assert.equal((await judge.json()).user.demo,false);
    const judgeAdmin=await call('/auth/login','POST',{email:'admin@haladhafra.demo',password:process.env.DEMO_ACCOUNTS_PASSWORD});
    assert.equal(judgeAdmin.status,401);
    const catalogue=await call('/products');
    assert.equal(catalogue.status,200);
    const {products}=await catalogue.json();
    assert.equal(products.filter((p:{producer_id:string;image_url:string})=>
      ['judge-honey','judge-sadu'].includes(p.producer_id)&&p.image_url?.startsWith('assets/')).length,5);
    // Judge accounts try Telegram in a sandbox: the store's real chat link is never moved.
    const judgeCookie=judge.headers.get('set-cookie')!.split(';')[0];
    const {rows:[{org:judgeStore}]}=await pool.query("SELECT org FROM users WHERE email='seller@haladhafra.demo'");
    const realChat=String(BigInt('0x'+randomUUID().slice(0,8))+7n);
    await pool.query('UPDATE producers SET telegram_chat_id=$1 WHERE id=$2',[realChat,judgeStore]);
    const demoCode=await call('/seller/telegram-code','POST',{},judgeCookie);
    assert.equal(demoCode.status,200);
    const minted=await demoCode.json();
    assert.equal(minted.demo,true);
    const demoChat=String(BigInt('0x'+randomUUID().slice(0,8))+9n);
    // A chat that was linked to another store moves to the store that is open on the site.
    const otherStore=(await pool.query("SELECT id FROM producers WHERE id<>$1 AND telegram_chat_id IS NULL LIMIT 1",[judgeStore])).rows[0].id;
    await pool.query('UPDATE producers SET telegram_chat_id=$1 WHERE id=$2',[demoChat,otherStore]);
    const demoLink=await call('/bot/link/code','POST',{code:minted.code,telegram_user_id:demoChat,chat_id:demoChat,telegram_name:'Judge'},'',true);
    assert.equal((await pool.query('SELECT telegram_chat_id FROM producers WHERE id=$1',[otherStore])).rows[0].telegram_chat_id,null);
    assert.equal((await demoLink.json()).demo,true);
    assert.equal((await pool.query('SELECT telegram_chat_id::text FROM producers WHERE id=$1',[judgeStore])).rows[0].telegram_chat_id,realChat);
    assert.equal((await (await call('/seller/workspace','GET',undefined,judgeCookie)).json()).telegram_linked,true);
    const image='data:image/png;base64,'+Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000'+'1f15c4890000000a49444154789c6300010000050001'+'0d0a2db40000000049454e44ae426082','hex').toString('base64');
    const added=await call('/bot/products','POST',{telegram_chat_id:demoChat,name_ar:'تجربة',name_en:'Trial',desc_ar:'وصف',desc_en:'Desc',category:'honey',price_aed:10,image,approval:{text:'نعم',approved_at:new Date().toISOString()}},'',true);
    const addedBody=await added.json();
    assert.equal(added.status,201,JSON.stringify(addedBody));
    const {rows:[stored]}=await pool.query('SELECT manager_user_id FROM products WHERE id=$1',[addedBody.product_id]);
    assert.ok(stored.manager_user_id,'demo product stays private');
    const publicList=await (await call('/products')).json();
    assert.ok(!publicList.products.some((p:{id:string})=>p.id===(addedBody.product_id)));
    assert.equal((await call('/seller/telegram-link','DELETE',undefined,judgeCookie)).status,204);
    assert.equal((await pool.query('SELECT 1 FROM telegram_demo_links WHERE chat_id=$1',[demoChat])).rowCount,0);
    assert.equal((await pool.query('SELECT telegram_chat_id::text FROM producers WHERE id=$1',[judgeStore])).rows[0].telegram_chat_id,realChat);
    // The demo producer store is shared: a fixed code links any chat, and what it publishes is public.
    const chatA=String(BigInt('0x'+randomUUID().slice(0,8))+11n), chatB=String(BigInt(chatA)+1n);
    const product={name_ar:'كعك',name_en:'Shared trial',desc_ar:'وصف',desc_en:'Desc',category:'food',price_aed:20,image,approval:{text:'نعم',approved_at:new Date().toISOString()}};
    for(const chat of [chatA,chatB,chatA]){
      const linked=await (await call('/bot/link/code','POST',{code:'552026',telegram_user_id:chat,chat_id:chat,telegram_name:'Visitor'},'',true)).json();
      assert.deepEqual([linked.status,linked.producer.id,linked.demo],['linked','umm-salem',true]);
    }
    const shared=await (await call('/bot/products','POST',{telegram_chat_id:chatA,...product},'',true)).json();
    const seen=(await (await call('/products')).json()).products.find((p:{id:string})=>p.id===shared.product_id);
    assert.deepEqual([seen?.producer_id,seen?.demo_added,seen?.managed],['umm-salem',true,false]);
    const patch=(chat:string,id:string,body:object)=>call('/bot/products/'+id,'PATCH',{telegram_chat_id:chat,...body},'',true);
    assert.equal((await patch(chatB,shared.product_id,{price_aed:25})).status,200);
    assert.equal((await patch(chatB,'paste',{archived:true})).status,404);
    const people:string[]=[];
    for(let i=0;i<2;i++){
      const opened=await call('/auth/demo','POST',{lang:'en',role:'family'});
      assert.equal(opened.status,200);
      people.push(opened.headers.get('set-cookie')!.split(';')[0]);
    }
    for(const person of people){
      const store=await (await call('/seller/workspace','GET',undefined,person)).json();
      assert.equal(store.shared,true);
      assert.equal(store.products.find((p:{id:string})=>p.id===shared.product_id)?.price_aed,'25.00');
      assert.ok(store.sales.current_sales>=600&&store.orders.length>=5,JSON.stringify(store.sales));
      const code=await (await call('/seller/telegram-code','POST',{},person)).json();
      assert.equal(code.deep_link,'https://t.me/HalaBilDhafrabot?start=552026');
    }
    const status=(id:string,archived:boolean)=>call('/seller/products/'+id+'/status','PATCH',{archived},people[1]);
    assert.equal((await status('paste',true)).status,403);
    assert.equal((await status(shared.product_id,true)).status,200);
    assert.equal((await (await call('/bot/sales?telegram_chat_id='+chatA+'&days=28','GET',undefined,'',true)).json()).orders_count>=3,true);
    // An order on the website reaches the most recent chats that opened the demo store, not old or private ones.
    const chats=Array.from({length:5},(_,i)=>String(BigInt('0x'+randomUUID().slice(0,8))*10n+BigInt(i)));
    await pool.query("UPDATE telegram_demo_links SET linked_at=now()-interval '2 days' WHERE producer_id='umm-salem'");
    for(const [i,chat] of chats.entries())await pool.query(`INSERT INTO telegram_demo_links(chat_id,producer_id,linked_at)
      VALUES($1,'umm-salem',now()-$2*interval '1 minute')`,[chat,i]);
    const ordered=await call('/orders','POST',{items:[['maamoul',2]],ship:'qafila',pay_method:'cash',points_used:0},people[0]);
    assert.equal(ordered.status,201);
    const {order:demoOrder}=await ordered.json();
    const notices=(await pool.query("SELECT payload FROM bot_webhook_outbox WHERE event='order.created' AND payload->'order'->>'id'=$1",[demoOrder.id])).rows;
    assert.deepEqual(notices.map(row=>row.payload.demo_chat_id).sort(),chats.slice(0,3).sort());
    const orders=(await pool.query("SELECT eta,delivery_fee::float8 AS fee,chilled,subtotal::float8 AS subtotal FROM orders WHERE ref LIKE 'Q-SAMPLE%'")).rows;
    assert.equal(orders.length,5);
    for(const o of orders){
      assert.equal(new Date(+new Date(o.eta)+4*3600_000).getUTCDay(),4,'the Qafila always arrives on Thursday');
      assert.equal(o.fee,o.subtotal>=299?0:o.chilled?18:12);
    }
    await seed();
    assert.equal((await pool.query("SELECT 1 FROM orders WHERE ref LIKE 'Q-SAMPLE%'")).rowCount,5);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    await pool.end();
  }
});
