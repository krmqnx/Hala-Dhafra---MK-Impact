import EmbeddedPostgres from 'embedded-postgres';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const databaseDir=resolve(process.env.HALA_LOCAL_DATA||'../work/hala-postgres');
const port=Number(process.env.HALA_LOCAL_DB_PORT||55432);
// The local database accepts connections on loopback only.
const db=new EmbeddedPostgres({databaseDir,port,user:'postgres',password:'hala-development',
  persistent:true,initdbFlags:['--locale=C.UTF-8'],postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories=/tmp'],
  autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
if(!existsSync(resolve(databaseDir,'PG_VERSION'))) await db.initialise();
await db.start();
process.env.DATABASE_URL=`postgresql://postgres:hala-development@127.0.0.1:${port}/postgres`;
if(!process.env.JWT_SECRET){
  const secretPath=resolve(databaseDir,'hala-session.key');
  try {
    writeFileSync(secretPath,randomBytes(40).toString('hex'),{flag:'wx',mode:0o600});
  } catch(error) {
    if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
  }
  process.env.JWT_SECRET=readFileSync(secretPath,'utf8');
}
process.env.DEMO_MODE='true';
const {seed}=await import('./seed.js');
await seed();
await import('./index.js');
