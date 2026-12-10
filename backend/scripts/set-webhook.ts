import 'dotenv/config';
const {PUBLIC_BASE_URL:base,TELEGRAM_BOT_TOKEN:token,TELEGRAM_WEBHOOK_SECRET:secret}=process.env;
if (!base?.startsWith('https://')||!token||!secret||!/^[A-Za-z0-9_-]{16,256}$/.test(secret))
  throw Error('Set PUBLIC_BASE_URL (HTTPS), TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first');
try {
  const r=await fetch('https://api.telegram.org/bot'+token+'/setWebhook',{method:'POST',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
    body:JSON.stringify({url:new URL('/api/v1/telegram/webhook',base),secret_token:secret,allowed_updates:['message','callback_query']})});
  const result=await r.json() as {ok:boolean};
  if (!r.ok||!result.ok) throw Error();
  console.log('Telegram webhook configured.');
} catch {
  console.error('Telegram webhook configuration failed.');
  process.exitCode=1;
}
