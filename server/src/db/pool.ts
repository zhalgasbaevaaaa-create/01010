import pg from 'pg';
import { env } from '../env.js';

let pool: pg.Pool | null = null;

export function db(): pg.Pool {
  if (pool) return pool;
  const cfg = env();
  pool = new pg.Pool({
    connectionString: cfg.DATABASE_URL,
    ssl: cfg.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: 'qatysu-api',
  });
  return pool;
}

/** All queries are parameterised — no string interpolation (SQL injection safe). */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return db().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
