import { seedPasswordAccounts } from './seed-passwords.js';
import { seedDemoStoreOrders } from './demo-roles.js';
import { catalog, producerIds } from './catalog.js';
import { migrate, pool, transaction } from './db.js';
import { fundingRules } from './funding.js';
import { pathToFileURL } from 'node:url';

/** Written after a complete seed of one version of the code, so a restart of the same version starts in seconds. */
const release=process.env.RENDER_GIT_COMMIT;
const marker=release?'seed:'+release:null;
export async function seed() {
  if(marker) {
    const done=await pool.query('SELECT 1 FROM hala_migrations WHERE name=$1',[marker]).catch(error=>{
      if(error.code==='42P01') return {rowCount:0};
      throw error;
    });
    if(done.rowCount) return;
  }
  await migrate();
  await transaction(async db => {
    await db.query("INSERT INTO partners VALUES ('arabiers','Arabiers Holidays','tour',5,'assets/arabiers.png'),('honey','Al Dhafra Honey','producer',5,'assets/honey-logo.png') ON CONFLICT DO NOTHING");
    for (const [i,p] of catalog.products.entries()) {
      const producer = producerIds[i];
      await db.query('INSERT INTO producers(id,name_en,name_ar,type,area,since,rating,example) VALUES($1,$2,$3,$4,$5,$6,4.9,true) ON CONFLICT DO NOTHING',
        [producer,...p.by,p.ty,p.place[0],Number(p.since)]);
      await db.query('INSERT INTO products VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NULL) ON CONFLICT DO NOTHING',
        [p.id,producer,p.en,p.ar,...p.d,p.price,p.cat,Boolean(p.cold),Boolean(p.season),'assets/'+p.story,'assets/'+p.img]);
    }
    await db.query("INSERT INTO producers(id,name_en,name_ar,type,area,example) VALUES ('arabiers','Arabiers Holidays','أرابيرز هوليدايز','partner','Liwa',true) ON CONFLICT DO NOTHING");
    const hosts = ['honey','abu-saeed','umm-salem','arabiers'];
    for (const [i,e] of catalog.experiences.entries()) {
      await db.query('INSERT INTO experiences VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING',
        [e.id,hosts[i],i===0||i===3?hosts[i]:null,e.en,e.ar,e.price,e.kid,e.dur[0],e.times,JSON.stringify(e.inc),'assets/'+e.img]);
    }
    await seedPasswordAccounts(db);
    await seedDemoStoreOrders(db);
    for (const f of catalog.funds) {
      await db.query('INSERT INTO funding_programmes VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
        [f.k,...f.n,...f.d,f.url??null,JSON.stringify(fundingRules[f.k])]);
    }
    if(marker) {
      await db.query("DELETE FROM hala_migrations WHERE name LIKE 'seed:%'");
      await db.query('INSERT INTO hala_migrations VALUES ($1)',[marker]);
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed().then(()=>console.log('Hala Dhafra database seeded')).catch(error=>{ console.error('Database setup failed',error.code??error.name);process.exitCode=1; }).finally(()=>pool.end());
}
