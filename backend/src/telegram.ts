import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {generate} from './ai.js';
import {markReady} from './commerce.js';
import {pool, ref, tx, type DB} from './db.js';
import {assert} from './http.js';
import {label, uuid} from './rules.js';
export const telegram=Router();
const token=()=>process.env.TELEGRAM_BOT_TOKEN;
const voiceKey=()=>process.env.FISH_AUDIO_API_KEY;
async function telegramCall(method:string,data:FormData|Record<string,unknown>) {
  assert(token(),503,'Telegram is not configured');
  const response=await fetch('https://api.telegram.org/bot'+token()+'/'+method,{
    method:'POST',body:data instanceof FormData?data:JSON.stringify(data),
    headers:data instanceof FormData?undefined:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000)
  });
  const result=await response.json() as {ok:boolean,result:any};
  if (!response.ok||!result.ok) throw Error('Telegram request failed');
  return result.result;
}
export async function queueTelegram(db:DB,key:string,chat:string,text:string,markup?:object,voice=false) {
  await db.query('INSERT INTO telegram_outbox(dedupe,chat_id,text,reply_markup,voice) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
    [key,chat,text,markup?JSON.stringify(markup):null,voice]);
}
async function fishVoice(text:string) {
  if (!voiceKey() || !process.env.FISH_VOICE_ID) throw Error('Fish Audio voice is not configured');
  const r=await fetch('https://api.fish.audio/v1/tts',{method:'POST',
    headers:{Authorization:'Bearer '+voiceKey(),'Content-Type':'application/json',model:'s1'},
    body:JSON.stringify({text,reference_id:process.env.FISH_VOICE_ID,format:'mp3'}),signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('Voice synthesis failed');
  return r.blob();
}
export async function flushTelegram() {
  if (!token()) return;
  await tx(async db=>{
    const {rows:[lock]}=await db.query('SELECT pg_try_advisory_xact_lock(630016) AS acquired');
    if (!lock.acquired) return;
    const {rows}=await db.query('SELECT * FROM telegram_outbox WHERE sent_at IS NULL AND attempts < 5 AND retry_at <= now() ORDER BY id LIMIT 5');
    for (const job of rows) {
      try {
        if (job.voice) {
          const data=new FormData();
          data.set('chat_id',job.chat_id);
          data.set('voice',await fishVoice(job.text),'hala.mp3');
          await telegramCall('sendVoice',data);
        } else await telegramCall('sendMessage',{chat_id:job.chat_id,text:job.text,reply_markup:job.reply_markup??undefined});
        await db.query('UPDATE telegram_outbox SET sent_at=now() WHERE id=$1',[job.id]);
      } catch {
        await db.query('UPDATE telegram_outbox SET attempts=attempts+1, retry_at=now()+interval \'15 minutes\' WHERE id=$1',[job.id]);
        console.error('Telegram outbox delivery failed');
      }
    }
  });
}
const listing=z.object({
  name_en:label,name_ar:label,desc_en:z.string().trim().min(1).max(500),desc_ar:z.string().trim().min(1).max(500),
  price_suggestion:z.number().positive().max(10000).transform(x=>Math.round(x*100)/100).pipe(z.number().positive()),
  category:z.enum(['honey','dates','food','crafts'])
});
async function transcribe(fileId:string) {
  assert(process.env.OPENAI_API_KEY,503,'Whisper is not configured');
  const file=await telegramCall('getFile',{file_id:fileId});
  const path=z.string().regex(/^voice\/[A-Za-z0-9_-]+\.oga$/).parse(file.file_path);
  const response=await fetch('https://api.telegram.org/file/bot'+token()+'/'+path,{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Voice download failed');
  const voice=await response.blob();
  assert(voice.size<=8_000_000,413,'Voice note is too large');
  const data=new FormData();
  data.set('file',voice,'note.ogg');
  data.set('model','whisper-1');
  const r=await fetch('https://api.openai.com/v1/audio/transcriptions',{
    method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY},body:data,signal:AbortSignal.timeout(15000)
  });
  if (!r.ok) throw Error('Transcription failed');
  return z.object({text:z.string().trim().min(1).max(5000)}).parse(await r.json()).text;
}
const chat=z.object({id:z.number().int(),type:z.literal('private')});
const message=z.object({chat,voice:z.object({file_id:z.string().min(1).max(512),file_size:z.number().int().max(8_000_000).optional()}).optional(),text:z.string().max(4000).optional()});
const update=z.object({update_id:z.number().int().nonnegative(),message:message.optional(),
  callback_query:z.object({id:z.string().max(128),data:z.string().max(64),message:z.object({chat})}).optional()});
telegram.post('/telegram/webhook',rateLimit({windowMs:60000,limit:120,validate:{trustProxy:false}}),async(req,res)=>{
  const expected=process.env.TELEGRAM_WEBHOOK_SECRET;
  const secret=req.get('X-Telegram-Bot-Api-Secret-Token')??'';
  const supplied=Buffer.from(secret);
  assert(expected&&Buffer.byteLength(expected)===supplied.length&&timingSafeEqual(Buffer.from(expected),supplied),403,'Webhook access denied');
  const u=update.parse(req.body), m=u.message??u.callback_query?.message;
  if (!m) return res.json({ok:true});
  const chatId=String(m.chat.id);
  const {rows:[p]}=await pool.query('SELECT id FROM producers WHERE telegram_chat_id=$1',[chatId]);
  if (!p) return res.json({ok:true});
  if ((await pool.query('SELECT 1 FROM telegram_updates WHERE id=$1',[u.update_id])).rowCount) return res.json({ok:true});
  let draft:z.infer<typeof listing>|null=null;
  if (u.message?.voice || u.message?.text) {
    try {
      const text=u.message.voice?await transcribe(u.message.voice.file_id):u.message.text!;
      const result=await generate('Turn this seller description into a bilingual product draft. Return JSON with name_en,name_ar,desc_en,desc_ar,price_suggestion (number in AED),category (honey, dates, food, or crafts). Do not invent origin or certifications.',text,true);
      draft=listing.parse(JSON.parse(result??'null'));
    } catch {/* Ask the seller to retry without exposing provider details. */}
  }
  await tx(async db=>{
    if (!(await db.query('INSERT INTO telegram_updates(id) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[u.update_id])).rowCount) return;
    const key='update:'+u.update_id;
    if (u.callback_query) {
      const [action,raw]=u.callback_query.data.split(':');
      const parsed=uuid.safeParse(raw);
      if (!parsed.success) return;
      if (action==='ready') {
        const result=await markReady(db,parsed.data,p.id,null);
        await queueTelegram(db,key,chatId,result.ready?'تم تسجيل جاهزية الطلب · Order ready':'تم تسجيل جاهزية منتجاتك · Your items are ready');
      } else if (action==='publish'||action==='edit') {
        const status=action==='publish'?'published':'editing';
        const {rows:[saved]}=await db.query("UPDATE telegram_drafts SET status=$3 WHERE id=$1 AND producer_id=$2 AND status='draft' RETURNING listing",[parsed.data,p.id,status]);
        if (!saved) return;
        if (action==='publish') {
          const l=listing.parse(saved.listing);
          await db.query(`INSERT INTO products(id,producer_id,name_en,name_ar,desc_en,desc_ar,price_aed,category,stock)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,10)`,[ref('listing').toLowerCase(),p.id,l.name_en,l.name_ar,l.desc_en,l.desc_ar,l.price_suggestion,l.category]);
        }
        await queueTelegram(db,key,chatId,action==='publish'?'تم النشر · Published':'أرسل الوصف المعدّل كتابةً أو بصوتك · Send a revised description by text or voice');
      }
    } else if (draft) {
      const {rows:[d]}=await db.query('INSERT INTO telegram_drafts(producer_id,listing) VALUES($1,$2) RETURNING id',[p.id,JSON.stringify(draft)]);
      await queueTelegram(db,key,chatId,`${draft.name_ar} / ${draft.name_en}\n${draft.desc_ar}\n${draft.desc_en}\nAED ${draft.price_suggestion}`,
        {inline_keyboard:[[{text:'Publish · نشر',callback_data:'publish:'+d.id},{text:'Edit · تعديل',callback_data:'edit:'+d.id}]]});
      if (voiceKey()&&process.env.FISH_VOICE_ID) await queueTelegram(db,key+':voice',chatId,`هذا اقتراح لمنتج ${draft.name_ar}. السعر المقترح ${draft.price_suggestion} درهم. اختر نشر أو تعديل.`,undefined,true);
    } else if (u.message?.voice||u.message?.text) {
      await queueTelegram(db,key,chatId,'تعذّر إعداد المسودة. حاول مرة أخرى · Could not create the draft. Please try again.');
    }
  });
  if (u.callback_query) await telegramCall('answerCallbackQuery',{callback_query_id:u.callback_query.id}).catch(()=>{});
  res.json({ok:true});
});
