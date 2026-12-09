import {readdir, readFile} from 'node:fs/promises';
import {pool, tx} from '../src/db.js';
import demo from '../src/demo.json' with {type:'json'};
async function migrate() {
  await tx(async db => {
    await db.query('SELECT pg_advisory_xact_lock(630014)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY)');
    for (const file of (await readdir('db/migrations')).filter(x=>x.endsWith('.sql')).sort()) {
      if ((await db.query('SELECT 1 FROM schema_migrations WHERE name=$1',[file])).rowCount) continue;
      await db.query(await readFile('db/migrations/'+file,'utf8'));
      await db.query('INSERT INTO schema_migrations VALUES($1)',[file]);
    }
  });
}
async function seed() {
  const producers: Record<string,string> = {sidr:'honey',samar:'honey',khalas:'abu-saeed',rutab:'abu-saeed',paste:'umm-salem',maamoul:'umm-salem',sadu:'sadu-artisan'};
  const hosts: Record<string,string> = {apiary:'honey',farm:'abu-saeed',kitchen:'umm-salem',desert:'arabiers'};
  await tx(async db => {
    for (const p of demo.products) {
      const producer = producers[p.id];
      await db.query('INSERT INTO producers(id,name_en,name_ar,type,area,since) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
        [producer,...p.by,p.ty,p.place[0],+p.since]);
      await db.query(`INSERT INTO products(id,producer_id,name_en,name_ar,desc_en,desc_ar,price_aed,category,chilled,in_season,story_audio_url,image_url,stock)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1000) ON CONFLICT DO NOTHING`,
        [p.id,producer,p.en,p.ar,...p.d,p.price,p.cat,!!p.cold,!!p.season,'assets/'+p.story,'assets/'+p.img]);
    }
    await db.query("INSERT INTO producers(id,name_en,name_ar,type,area) VALUES('arabiers','Arabiers Holidays','أرابيرز هوليدايز','partner','Liwa') ON CONFLICT DO NOTHING");
    for (const x of demo.experiences) {
      await db.query(`INSERT INTO experiences VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING`,
        [x.id,hosts[x.id],x.en,x.ar,x.price,x.kid,x.dur[0],x.times,JSON.stringify(x.inc),'assets/'+x.img]);
    }
    await db.query(`INSERT INTO partners VALUES ('arabiers','Arabiers Holidays','tour',10,'assets/arabiers.png'),
      ('honey','Al Dhafra Honey','producer',5,'assets/honey-logo.png') ON CONFLICT DO NOTHING`);
    for (const f of demo.funds) {
      await db.query('INSERT INTO funding_programmes VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
        [f.k,...f.n,...f.d,f.url ?? null,JSON.stringify({scoring:f.k})]);
    }
  });
}
try {
  if (process.argv[2]==='migrate') await migrate();
  else if (process.argv[2]==='seed') await seed();
  else throw Error('Use migrate or seed');
} finally { await pool.end(); }
