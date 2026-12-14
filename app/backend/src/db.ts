import 'dotenv/config';
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export type DB = pg.Pool | pg.PoolClient;
export async function transaction<T>(run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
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
