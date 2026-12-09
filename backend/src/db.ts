import 'dotenv/config';
import pg, {type PoolClient} from 'pg';
import {randomBytes} from 'node:crypto';
export const pool = new pg.Pool({connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:3500});
pool.on('error', () => console.error('Idle database connection failed'));
export type DB = PoolClient | typeof pool;
export const ref = (prefix: string) => prefix + '-' + randomBytes(6).toString('hex').toUpperCase();
export async function tx<T>(fn: (db:PoolClient)=>Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}
export async function balance(db: DB, user: string) {
  const {rows:[row]} = await db.query('SELECT coalesce(sum(delta),0)::int AS balance FROM points_ledger WHERE user_id=$1',[user]);
  return row.balance as number;
}
export async function ledger(db: DB, user:string, delta:number, reason:string, reference:string) {
  await db.query('INSERT INTO points_ledger(user_id,delta,reason,ref) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[user,delta,reason,reference]);
}
