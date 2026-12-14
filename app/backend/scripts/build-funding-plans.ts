import { writeFile } from 'node:fs/promises';
import { buildFundingPlan } from '../src/funding-pdf.js';

for(const id of [undefined,'kf','edb','adafsa','innov'] as const){
  const filename='hala-application-plan'+(id?'-'+id:'')+'-en.pdf';
  const destination=new URL('../../frontend/assets/'+filename,import.meta.url);
  await writeFile(destination,await buildFundingPlan({programme_id:id}));
}
