import { adminEmails, hashPassword } from './passwords.js';
import type { DB } from './db.js';

const stores=[
  {id:'judge-honey',en:'Umm Hamdan Honey',ar:'عسل أم حمدان',area:'Liwa',products:[
    ['judge-sidr','Sidr honey','عسل السدر','honey',95,'p-sidr.webp'],
    ['judge-samar','Samar honey','عسل السمر','honey',85,'p-samar.webp'],
    ['judge-wildflower','Wildflower honey','عسل الزهور البرية','honey',70,'home-honey.webp']
  ]},
  {id:'judge-sadu',en:'Liwa Sadu Studio',ar:'مشغل سدو ليوا',area:'Liwa',products:[
    ['judge-cushion','Sadu cushion','وسادة سدو','crafts',95,'p-sadu-cushion.webp'],
    ['judge-runner','Handwoven Sadu runner','مفرش سدو منسوج يدويًا','crafts',115,'home-sadu-atelier.webp']
  ]}
] as const;

export async function seedPasswordAccounts(db:DB) {
  const judgePassword=process.env.DEMO_ACCOUNTS_PASSWORD;
  const adminPassword=process.env.ADMIN_ACCOUNTS_PASSWORD;
  if([judgePassword,adminPassword].some(value=>value&&(value.length<8||value.length>128))) {
    throw new Error('Seed passwords must have 8–128 characters');
  }
  if(judgePassword&&judgePassword===adminPassword)throw new Error('Use a separate admin seed password');
  if(judgePassword){
    for(const store of stores){
      await db.query("INSERT INTO producers(id,name_en,name_ar,type,area) VALUES($1,$2,$3,'family',$4) ON CONFLICT DO NOTHING",
        [store.id,store.en,store.ar,store.area]);
      for(const [id,en,ar,category,price,photo] of store.products){
        await db.query("INSERT INTO products(id,producer_id,name_en,name_ar,desc_en,desc_ar,category,price_aed,stock,image_url) VALUES($1,$2,$3,$4,$3,$4,$5,$6,25,$7) ON CONFLICT DO NOTHING",
          [id,store.id,en,ar,category,price,'assets/'+photo]);
      }
    }
    const people=[
      ['seller','أم حمدان','family','judge-honey'],
      ['maker','Liwa Sadu Studio','maker','judge-sadu'],
      ['visitor','Demo Visitor','visitor',null],
      ['youth','Dhafra Youth Volunteer','youth',null],
      ['partner','Hospitality Partner','partner','arabiers']
    ] as const;
    for(const [account,name,role,org] of people){
      const email=account+'@haladhafra.demo';
      const {rows:[created]}=await db.query("INSERT INTO users(email,name,via,role,org,password_hash,demo) VALUES($1,$2,'email',$3,$4,$5,false) ON CONFLICT DO NOTHING RETURNING id",
        [email,name,role,org,await hashPassword(judgePassword)]);
      if(created)await db.query("INSERT INTO profiles(user_id,group_type) VALUES($1,'solo') ON CONFLICT DO NOTHING",[created.id]);
    }
  }
  if(adminPassword){
    const emails=adminEmails();
    if(judgePassword)emails.add('admin@haladhafra.demo');
    for(const email of emails){
      const {rows:[existing]}=await db.query('SELECT role,demo,password_hash FROM users WHERE lower(email)=$1',[email]);
      if(existing&&(existing.demo||existing.role!=='admin')){
        throw new Error('An admin address belongs to an existing non-admin account');
      }
      if(existing?.password_hash)continue;
      const secret=await hashPassword(adminPassword);
      if(existing)await db.query("UPDATE users SET password_hash=$2,via='email' WHERE lower(email)=$1 AND role='admin'",[email,secret]);
      else await db.query("INSERT INTO users(email,name,via,role,password_hash,demo) VALUES($1,'Administrator','email','admin',$2,false) ON CONFLICT DO NOTHING",[email,secret]);
    }
  }
}
