import { fileURLToPath } from "node:url";
import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { catalog } from './catalog.js';
import { fundingDisclaimer, fundingInput, matchFunds } from './funding.js';

const programmeId=z.enum(['kf','edb','adafsa','innov']);
const input=z.object({
  programme_id:programmeId.optional(),
  profile:fundingInput.omit({lang:true}).optional()
});
const planFont=fileURLToPath(new URL('../assets/Cairo.ttf',import.meta.url));
const khalifaApplication='https://www.tamm.abudhabi/en/abu-dhabi-government-entities/khalifafundforenterprisedevelopment';
const steps:Record<z.infer<typeof programmeId>,string[]>={
  kf:[
    'Check which financing product fits your activity, location and licensing stage.',
    'Prepare a project plan, supplier quotes and estimates for equipment and running costs.',
    'Choose the relevant financing service on TAMM and follow the submission instructions.'
  ],
  edb:[
    'Confirm that your sector and business registration meet the bank’s requirements.',
    'Gather your latest financial statements or forecasts and supplier quotes.'
  ],
  adafsa:[
    'Identify the farm and the service you need, such as production advice or cold storage.',
    'Confirm which documents show ownership of the farm or your right to use it.'
  ],
  innov:[
    'Write a short description of your idea and the skills you want to develop.',
    'Check the next training dates and how to register.'
  ]
};

export async function buildFundingPlan({programme_id,profile}:z.infer<typeof input>){
  const match=profile?await matchFunds({...profile,lang:'en'}):null;
  const programmes=match?.programmes??catalog.funds.map(f=>({
    id:f.k,name:f.n[0],description:f.d[0],reason:null,next_step:null
  }));
  const pdf=new PDFDocument({
    size:'A4',margin:54,autoFirstPage:false,
    info:{Title:'Hala Dhafra application plan',Author:'Hala Dhafra'}
  });
  const chunks:Buffer[]=[];
  const output=new Promise<Buffer>((resolve,reject)=>{
    pdf.on('data',chunk=>chunks.push(chunk));
    pdf.once('end',()=>resolve(Buffer.concat(chunks)));
    pdf.once('error',reject);
  });
  const text=(value:string,size=13,color='#203e37',link?:string)=>{
    pdf.fillColor(color).fontSize(size).text(value,{lineGap:1,link,underline:Boolean(link)});
  };
  for(const programme of programmes.filter(p=>!programme_id||p.id===programme_id)){
    pdf.addPage().font(planFont);
    pdf.rect(0,0,pdf.page.width,9).fill('#134f43');
    pdf.rect(54,52,pdf.page.width-108,2).fill('#e3aa47');
    pdf.y=68;
    text('HALA DHAFRA  /  SUPPORT AND FUNDING',11);
    text('Application plan',32,'#0a4138');
    pdf.moveDown(.65);
    text(programme.name,22,'#0a4138');
    text(programme.description);
    if(programme.reason){
      pdf.moveDown(.65);
      text('Why this option appeared',16,'#0a4138');
      text(programme.reason);
    }
    pdf.moveDown(.8);
    text('Preparation checklist',17,'#0a4138');
    const id=programmeId.parse(programme.id);
    const checklist=[
      ...(profile?.readiness==='none'?['Draft a short project description and initial cost estimate.']:[]),
      ...steps[id],
      ...(programme.next_step?[programme.next_step]:[])
    ];
    for(const [index,step] of checklist.entries()){
      pdf.moveDown(.55);
      text(`Step ${index+1}`,11,'#795018');
      text(step);
    }
    pdf.moveDown(.9);
    if(id==='kf')text('Open Khalifa Fund applications on TAMM',12,'#0a6352',khalifaApplication);
    else text('A direct application link is currently unconfirmed.',12);
    pdf.moveDown(.8);
    text(fundingDisclaimer('en'),11,'#475e56');
  }
  pdf.end();
  return output;
}

export const fundingPdfRouter=Router();
fundingPdfRouter.post('/funding/plan.pdf',async(req,res)=>{
  const options=input.parse(req.body??{});
  res.set('Cache-Control','no-store')
    .attachment('hala-application-plan-en.pdf')
    .contentType('application/pdf')
    .send(await buildFundingPlan(options));
});
