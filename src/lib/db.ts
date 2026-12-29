// One query() for two databases:
//   DB_CLIENT=mysql     MariaDB/MySQL (the lab setup; local default)
//   DB_CLIENT=postgres  PostgreSQL (Supabase, for the Vercel deployment)
// The SQL in queries.ts is written once, in syntax both accept, with ? placeholders.
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import pg from 'pg';

// Settings come from real environment variables (as on Vercel).
// Locally, .env fills in anything not already set; a missing .env is fine.
try { process.loadEnvFile('.env'); } catch { /* no .env file */ }
const env = (key: string, fallback = '') => process.env[key] || fallback;

export const dbClient: 'mysql' | 'postgres' = env('DB_CLIENT', 'mysql') === 'postgres' ? 'postgres' : 'mysql';

/** Something that runs SQL: the pool itself, or one connection inside a transaction. */
export interface Conn {
  query<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs an INSERT and returns the new row's generated id (the column named idColumn). */
  insert(sql: string, params: unknown[], idColumn: string): Promise<number>;
}

interface Engine extends Conn {
  /** Runs work on one connection: COMMIT if it finishes, ROLLBACK if it throws. */
  transaction<T>(work: (conn: Conn) => Promise<T>): Promise<T>;
}

// One pool per server process; Vite's hot reload would otherwise open a new pool on each edit.
const cache = globalThis as unknown as { __electroEngine?: Engine };

function tls() {
  // Encrypted by default for PostgreSQL (Supabase); for MySQL only when DB_SSL=true.
  const on = env('DB_SSL', dbClient === 'postgres' ? 'true' : 'false') === 'true';
  if (!on) return undefined;
  // The CA certificate as text (DB_CA, used on Vercel) or as a file path (DB_CA_FILE, easier locally).
  // A certificate pasted as one line with literal \n sequences is turned back into lines.
  const ca = (env('DB_CA') || (env('DB_CA_FILE') ? readFileSync(env('DB_CA_FILE'), 'utf8') : '')).replace(/\\n/g, '\n');
  if (ca) return { ca, rejectUnauthorized: true };
  // Encrypted, but the server's certificate is not checked. Set DB_CA or DB_CA_FILE to check it.
  console.warn('[db] DB_SSL=true without DB_CA: the connection is encrypted but the server certificate is not verified.');
  return { rejectUnauthorized: false };
}

function mysqlEngine(): Engine {
  const pool = mysql.createPool({
    host: env('DB_HOST', '127.0.0.1'),
    port: Number(env('DB_PORT', '3306')),
    user: env('DB_USER', 'root'),
    password: env('DB_PASSWORD'),
    database: env('DB_NAME', 'electro2077'),
    connectionLimit: 5,
    decimalNumbers: true, // DECIMAL as numbers, not strings
    dateStrings: true,
    ssl: tls(),
  });

  // The pool and a single connection both answer query(sql, params) with [result, fields].
  type Runner = { query(sql: string, params: unknown[]): Promise<[unknown, unknown]> };
  const wrap = (r: Runner): Conn => ({
    query: async <T,>(sql: string, params: unknown[] = []) => (await r.query(sql, params))[0] as T[],
    insert: async (sql, params) => ((await r.query(sql, params))[0] as { insertId: number }).insertId,
  });

  return {
    ...wrap(pool as unknown as Runner),
    async transaction(work) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const result = await work(wrap(conn as unknown as Runner));
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
  };
}

function postgresEngine(): Engine {
  // Match the mysql2 settings: NUMERIC and COUNT(*) (bigint) as numbers, timestamps as text.
  pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat);
  pg.types.setTypeParser(pg.types.builtins.INT8, (v) => parseInt(v, 10));
  pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, (v) => v);

  // Supabase gives one connection string; the Vercel integration names it POSTGRES_URL.
  // Any ?sslmode=... in it is dropped so the tls() setting below is the one that applies.
  const url = new URL(env('DATABASE_URL') || env('POSTGRES_URL') || 'postgres://localhost/electro2077');
  url.searchParams.delete('sslmode');

  const pool = new pg.Pool({
    connectionString: url.toString(),
    // Serverless functions each hold their own pool, so keep it small.
    max: 2,
    ssl: tls(),
  });

  // ? placeholders become $1, $2, ... (none of our SQL has a ? inside a string)
  const numbered = (sql: string) => {
    let n = 0;
    return sql.replace(/\?/g, () => `$${++n}`);
  };

  type Runner = { query(text: string, params: unknown[]): Promise<{ rows: any[] }> };
  const wrap = (r: Runner): Conn => ({
    query: async <T,>(sql: string, params: unknown[] = []) => (await r.query(numbered(sql), params)).rows as T[],
    insert: async (sql, params, idColumn) =>
      (await r.query(`${numbered(sql)} RETURNING ${idColumn}`, params)).rows[0][idColumn] as number,
  });

  return {
    ...wrap(pool as unknown as Runner),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(wrap(client as unknown as Runner));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

const engine: Engine = cache.__electroEngine ?? (dbClient === 'postgres' ? postgresEngine() : mysqlEngine());
cache.__electroEngine = engine;

export const query = <T>(sql: string, params: unknown[] = []): Promise<T[]> => engine.query<T>(sql, params);
export const transaction = engine.transaction.bind(engine) as Engine['transaction'];
