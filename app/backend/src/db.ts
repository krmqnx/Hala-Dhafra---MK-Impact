import 'dotenv/config';
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';

const open = (connectionString: string | undefined, max: number) => new pg.Pool({
  connectionString, max,
  // Under pressure a request fails after a few seconds and the site retries, instead of waiting in line for ever.
  connectionTimeoutMillis: 8000, idleTimeoutMillis: 60_000, keepAlive: true
});
/**
 * Supabase's pooler has two doors. On port 5432 a connection keeps one of about 15 database slots all the time, and the database is far
 * from the server, so 15 slots mostly wait for the network. On port 6543 a slot is used only while a query or a transaction runs,
 * so many more visitors fit. The second door is tried first and must answer; if not, the server uses the address it was given.
 */
export function sharedPoolerUrl(value: string | undefined) {
  if (!value || process.env.DB_SHARED_POOLER === 'off') return null;
  try {
    const url = new URL(value);
    if (!url.hostname.endsWith('.pooler.supabase.com') || (url.port || '5432') !== '5432') return null;
    url.port = '6543';
    return url.toString();
  } catch { return null; }
}
async function choosePool() {
  const shared = sharedPoolerUrl(process.env.DATABASE_URL);
  if (shared) {
    const candidate = open(shared, Number(process.env.DB_POOL_MAX || 40));
    candidate.on('error', () => {});
    try {
      await candidate.query('SELECT $1::int AS ok', [1]);
      return candidate;
    } catch (error) {
      console.error('Shared pooler did not answer, using the given address', (error as { code?: string }).code ?? 'ERROR');
      void candidate.end().catch(() => {});
    }
  }
  return open(process.env.DATABASE_URL, Number(process.env.DB_POOL_MAX || 10));
}
export const pool = await choosePool();
// Without a listener, a connection that the database closes while idle would stop the whole server.
pool.on('error', error => console.error('Database connection lost', (error as { code?: string }).code ?? error.message));
export type DB = pg.Pool | pg.PoolClient;
export async function transaction<T>(run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(failure => { broken = failure as Error; });
    throw error;
  } finally {
    client.release(broken);
  }
}
export async function migrate() {
  const folder = new URL('../db/migrations/', import.meta.url);
  await transaction(async db => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('hala-migrations'))");
    await db.query('CREATE TABLE IF NOT EXISTS hala_migrations (name text PRIMARY KEY)');
    for (const name of (await readdir(folder)).filter(name => name.endsWith('.sql')).sort()) {
      if ((await db.query('SELECT 1 FROM hala_migrations WHERE name=$1', [name])).rowCount) continue;
      await db.query(await readFile(new URL(name, folder), 'utf8'));
      await db.query('INSERT INTO hala_migrations VALUES ($1)', [name]);
    }
  });
}
export class ApiError extends Error {
  constructor(public status: number, message: string, public code = 'REQUEST_FAILED') { super(message); }
}
export async function balance(db: DB, id: string): Promise<number> {
  const { rows } = await db.query('SELECT coalesce(sum(delta),0)::int AS balance FROM points_ledger WHERE user_id=$1', [id]);
  return rows[0].balance;
}
