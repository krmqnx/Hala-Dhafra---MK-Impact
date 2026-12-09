import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {z} from 'zod';
import demo from './demo.json' with {type:'json'};
import {buildPlan, lang, planInput} from './rules.js';
export const ai=Router();
const limit=rateLimit({windowMs:60000,limit:15,standardHeaders:'draft-7',legacyHeaders:false,
  handler:(_req,res)=>res.status(429).json({error:'Try again later'})});
export async function generate(system:string, message:string, json=false):Promise<string|null> {
  try {
    const timeout=AbortSignal.timeout(8500);
    if (process.env.OPENAI_API_KEY) {
      const r=await fetch('https://api.openai.com/v1/chat/completions',{
        method:'POST',signal:timeout,headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:'gpt-4o-mini',messages:[{role:'system',content:system},{role:'user',content:message}],
          max_tokens:750,...(json?{response_format:{type:'json_object'}}:{})})
      });
      if (r.ok) return (await r.json() as any).choices?.[0]?.message?.content??null;
    } else if (process.env.GEMINI_API_KEY) {
      const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',{
        method:'POST',signal:timeout,headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{parts:[{text:message}]}],
          generationConfig:{maxOutputTokens:750,thinkingConfig:{thinkingBudget:0},...(json?{responseMimeType:'application/json'}:{})}})
      });
      if (r.ok) return (await r.json() as any).candidates?.[0]?.content?.parts?.[0]?.text??null;
    }
  } catch {/* Use deterministic guidance when the optional provider is unavailable. */}
  return null;
}
const answer=z.string().trim().min(1).max(3000);
ai.post('/ai/ask',limit,async(req,res)=>{
  const {message,lang:locale}=z.object({message:z.string().trim().min(1).max(1200),lang:lang.default('en')}).parse(req.body);
  const model=answer.safeParse(await generate(
    'You are Hala Dhafra, a bilingual visitor assistant for Al Dhafra in Abu Dhabi. Answer only about local visits, producers, youth, Qafila and rewards. Keep it brief. Do not invent availability, eligibility or payments. Use the requested language.',
    JSON.stringify({message,language:locale})));
  const match=demo.answers.find(([source])=>new RegExp(source as string,'i').test(message));
  const fallback=match?(match[1] as string[])[locale==='ar'?1:0]:
    (locale==='ar'?'اسألني عن الهدايا أو التجارب أو خطة الزيارة أو القافلة أو شباب الظفرة أو النقاط.':'Ask me about gifts, experiences, trip plans, Qafila, Dhafra Youth or points.');
  res.json({answer:model.success?model.data:fallback,source:model.success?'llm':'keywords'});
});
ai.post('/plans/build',limit,async(req,res)=>{
  const input=planInput.parse(req.body);
  const plan=buildPlan(input);
  const extra=answer.safeParse(await generate('Suggest one brief practical Al Dhafra visit tip in the requested language. Do not change the itinerary, price or times, and do not invent venue information.',
    JSON.stringify({language:input.lang,plan})));
  res.json({...plan,tips:extra.success?[...plan.tips,extra.data]:plan.tips});
});
