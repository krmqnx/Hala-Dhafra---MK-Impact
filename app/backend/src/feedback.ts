import { Router } from 'express';
import { limitPerAddress, remember } from './crowd.js';
import { z } from 'zod';
import { pool } from './db.js';

// Tester and judge feedback for the judges page. Anyone may send; only entries the team approved are shown.
export const feedbackRouter=Router();
const ROLES=['judge','seller','buyer','youth','partner','visitor','other'] as const;
const TRIED=['shop','order','seller','bot','voice','youth','partner','funding'] as const;
const text=(max:number)=>z.string().trim().min(1).max(max);
const input=z.strictObject({
  name:text(80), role:z.enum(ROLES), dhafra_link:text(160),
  tried:z.array(z.enum(TRIED)).max(TRIED.length).default([]),
  rating:z.number().int().min(1).max(5), comment:text(2000),
  media_url:z.string().trim().max(400).url().refine(u=>/^https:\/\//.test(u),'Use an https link').optional().or(z.literal('').transform(()=>undefined)),
  lang:z.enum(['en','ar']).default('en'),
  consent:z.literal(true)
});
const limitSend=limitPerAddress(60,10*60_000);
feedbackRouter.post('/feedback',limitSend,async(req,res)=>{
  const x=input.parse(req.body);
  await pool.query(`INSERT INTO tester_feedback(name,role,dhafra_link,tried,rating,comment,media_url,lang) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
    [x.name,x.role,x.dhafra_link,x.tried,x.rating,x.comment,x.media_url??null,x.lang]);
  res.status(201).json({ok:true,shown_after_review:true});
});
const approved=remember(30_000,async()=>{
  const {rows}=await pool.query(`SELECT id,created_at,name,role,dhafra_link,tried,rating,comment,media_url,lang
    FROM tester_feedback WHERE approved ORDER BY created_at DESC LIMIT 50`);
  const s=await pool.query('SELECT count(*)::int n, round(avg(rating),1)::float avg FROM tester_feedback WHERE approved');
  return {feedback:rows,summary:s.rows[0]};
});
feedbackRouter.get('/feedback',async(_req,res)=>{res.json(await approved.get());});
