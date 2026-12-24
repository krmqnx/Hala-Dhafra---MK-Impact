import { applicationsRouter } from './seller-applications.js';
import { sellerRouter } from './seller.js';
import { feedbackRouter } from './feedback.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { limitPerAddress } from './crowd.js';
import { ZodError } from 'zod';
import { fileURLToPath } from 'node:url';
import { ApiError, pool } from './db.js';
import { authRouter } from './auth.js';
import { commerceRouter } from './commerce.js';
import { communityRouter } from './community.js';
import { botImages, botRouter } from './bot-api.js';
import { startBotOutbox } from './bot-outbox.js';
import { askHala, askInput, planWithTips } from './ai.js';
import { matchFunds, fundingInput } from './funding.js';
import { fundingPdfRouter } from './funding-pdf.js';
import { planInput } from './domain.js';

if(!process.env.DATABASE_URL||!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32) {
  throw new Error('Set DATABASE_URL and a JWT_SECRET of at least 32 characters');
}
const app=express();
app.disable('x-powered-by');
if(process.env.TRUST_PROXY==='1'||process.env.RENDER==='true') app.set('trust proxy',1);
app.use('/api/v1/bot',botRouter);
app.use(botImages);
app.use(express.json({limit:'3mb'}),cookieParser());
// Render restarts a server whose health check fails, and a restart takes much longer than a busy database. So the database
// must answer once after a start; after that, a busy or missing database is reported but the server stays up.
let databaseSeen=false;
app.get('/healthz',async(_req,res)=>{
  const answer=pool.query('SELECT 1').then(()=>databaseSeen=true,()=>false);
  const database=await Promise.race([answer,new Promise<false>(resolve=>setTimeout(()=>resolve(false),2500))]);
  res.status(database||databaseSeen?200:503).json(database?{ok:true}:{ok:databaseSeen,database:'slow'});
});
const api=express.Router();
const frontend=process.env.FRONTEND_ORIGIN;
api.use(cors({origin:frontend||false,credentials:true}));
api.use((req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const origin=req.get('Origin');
  const host=req.get('Host');
  const publicOrigin=process.env.PUBLIC_BASE_URL?new URL(process.env.PUBLIC_BASE_URL).origin:null;
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&origin&&
    origin!==frontend&&origin!==publicOrigin&&origin!==`http://${host}`&&origin!==`https://${host}`) {
    next(new ApiError(403,'Origin is not allowed'));
    return;
  }
  next();
});
api.use('/auth',limitPerAddress(3000));
// The AI model has its own limit for the whole site (see ai.ts); without it these pages answer from the built-in catalogue.
api.use(['/ai','/funding','/plans'],limitPerAddress(1500));
api.post('/ai/ask',async(req,res)=>res.json(await askHala(askInput.parse(req.body))));
api.post('/funding/match',async(req,res)=>res.json(await matchFunds(fundingInput.parse(req.body))));
api.post('/plans/build',async(req,res)=>res.json(await planWithTips(planInput.parse(req.body))));
api.use(fundingPdfRouter,feedbackRouter,authRouter,commerceRouter,communityRouter,sellerRouter,applicationsRouter);
api.use((_req,res)=>res.status(404).json({error:'API route not found'}));
app.use('/api/v1',api);
app.use((req,res,next)=>{
  const plan=/^\/assets\/(hala-application-plan(?:-(?:kf|edb|adafsa|innov))?-en\.pdf)$/.exec(req.path);
  if(plan&&req.query.download==='1')res.attachment(plan[1]);
  next();
});
app.use(express.static(fileURLToPath(new URL('../../frontend',import.meta.url))));
app.use(((error, _req, res, _next)=>{
  if(error instanceof ZodError) {
    res.status(400).json({error:'Check the submitted fields',code:'VALIDATION',fields:error.issues.map(i=>({field:i.path.join('.'),message:i.message}))});
  } else if(error instanceof ApiError) {
    res.status(error.status).json({error:error.message,code:error.code});
  } else if(error?.type==='entity.parse.failed'||error?.type==='entity.too.large') {
    res.status(error.status).json({error:'Invalid request body'});
  } else if(['ECONNREFUSED','57P01','08006','53300','ETIMEDOUT','ECONNRESET'].includes(error?.code)||/timeout exceeded when trying to connect|Connection terminated/.test(error?.message)) {
    res.status(503).json({error:'Database is temporarily unavailable'});
  } else {
    console.error('Request failed',typeof error?.code==='string'?error.code:'INTERNAL');
    res.status(500).json({error:'Unexpected server error'});
  }
}) satisfies express.ErrorRequestHandler);
// One forgotten error must not close the server for everybody.
process.on('unhandledRejection',error=>console.error('Unhandled rejection',String(error).slice(0,300)));
const server=app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=> {
  console.log('Hala Dhafra listening on port '+(process.env.PORT||3000));
  startBotOutbox();
});
// Render's proxy keeps connections open for reuse. If the server closes them first, visitors get a 502 (Node's default is 5 seconds).
server.keepAliveTimeout=120_000;
server.headersTimeout=125_000;
