import express, {type ErrorRequestHandler} from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import {resolve} from 'node:path';
import {ZodError} from 'zod';
import {accounts} from './accounts.js';
import {commerce} from './commerce.js';
import {community} from './community.js';
import {ai} from './ai.js';
import {bot} from './bot.js';
import {pool} from './db.js';
import {HttpError} from './http.js';
import {flushTelegram,telegram} from './telegram.js';
import {queueWeekly} from './weekly.js';
const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);
const origins=new Set([process.env.FRONTEND_ORIGIN,process.env.PUBLIC_BASE_URL]
  .filter((x):x is string=>Boolean(x)).map(x=>new URL(x).origin));
app.use(cors({origin:(origin,done)=>done(null,Boolean(origin&&origins.has(origin))),credentials:true}));
app.use((req,res,next)=>{
  res.set('X-Content-Type-Options','nosniff');
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('Origin') && !origins.has(req.get('Origin')!))
    return res.status(403).json({error:'Origin is not allowed'});
  next();
});
app.use(express.json({limit:'32kb'}),cookieParser());
app.get('/health',async(_req,res)=>{
  await pool.query('SELECT 1');
  res.json({ok:true});
});
app.use('/api/v1',(_req,res,next)=>{res.set('Cache-Control','no-store');next();},accounts,commerce,community,ai,telegram,bot);
app.use('/api',(_req,res)=>res.status(404).json({error:'Route not found'}));
app.use(express.static(resolve('../frontend')));
const handleError:ErrorRequestHandler=(err,_req,res,next)=>{
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    res.status(422).json({error:'Invalid input',fields:err.issues.map(issue=>issue.path.join('.'))});
    return;
  }
  if (err instanceof HttpError) {res.status(err.status).json({error:err.message});return;}
  if (err?.type==='entity.parse.failed'||err?.type==='entity.too.large') {
    res.status(err.status).json({error:'Invalid request body'});return;
  }
  if (['ECONNREFUSED','ENOTFOUND','ETIMEDOUT','57P01','57P03','53300','08006'].includes(err?.code) || err?.message==='timeout expired') {
    res.status(503).json({error:'Database temporarily unavailable'});return;
  }
  console.error('Request failed');
  res.status(500).json({error:'Service temporarily unavailable'});
};
app.use(handleError);
app.listen(Number(process.env.PORT??3000),'0.0.0.0',()=>console.log('Hala Dhafra API listening'));
if (process.env.TELEGRAM_BOT_TOKEN) {
  const schedule=()=>void queueWeekly(new Date()).catch(()=>console.error('Telegram forecast scheduler unavailable'));
  schedule();
  setInterval(schedule,60000).unref();
  setInterval(()=>void flushTelegram().catch(()=>console.error('Telegram worker unavailable')),5000).unref();
}
