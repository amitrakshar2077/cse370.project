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

type Runner = (sql: string, params: unknown[]) => Promise<unknown[]>;

// One pool per server process; Vite's hot reload would otherwise open a new pool on each edit.
const cache = globalThis as unknown as { __electroRunner?: Runner };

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

function mysqlRunner(): Runner {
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
  return async (sql, params) => (await pool.query(sql, params))[0] as unknown[];
}

function postgresRunner(): Runner {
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

  return async (sql, params) => {
    // ? placeholders become $1, $2, ... (none of our SQL has a ? inside a string)
    let n = 0;
    const text = sql.replace(/\?/g, () => `$${++n}`);
    return (await pool.query(text, params)).rows;
  };
}

const run: Runner = cache.__electroRunner ?? (dbClient === 'postgres' ? postgresRunner() : mysqlRunner());
cache.__electroRunner = run;

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await run(sql, params)) as T[];
}
