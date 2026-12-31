// The site's connection to MariaDB/MySQL. The SQL itself is in src/queries/.
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

// Settings come from environment variables. .env fills in anything not already set; a missing .env is fine.
try { process.loadEnvFile('.env'); } catch { /* no .env file */ }
const env = (key: string, fallback = '') => process.env[key] || fallback;

/** Something that runs SQL: the pool itself, or one connection inside a transaction. */
export interface Conn {
  query<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs an INSERT and returns the new row's generated id. */
  insert(sql: string, params: unknown[]): Promise<number>;
}

interface Engine extends Conn {
  /** Runs work on one connection: COMMIT if it finishes, ROLLBACK if it throws. */
  transaction<T>(work: (conn: Conn) => Promise<T>): Promise<T>;
}

// One pool per server process; Vite's hot reload would otherwise open a new pool on each edit.
const cache = globalThis as unknown as { __electroEngine?: Engine };

function tls() {
  // Only for a database on another computer; off unless DB_SSL=true.
  if (env('DB_SSL') !== 'true') return undefined;
  // The CA certificate as text (DB_CA) or as a file path (DB_CA_FILE).
  // A certificate pasted as one line with literal \n sequences is turned back into lines.
  const ca = (env('DB_CA') || (env('DB_CA_FILE') ? readFileSync(env('DB_CA_FILE'), 'utf8') : '')).replace(/\\n/g, '\n');
  if (ca) return { ca, rejectUnauthorized: true };
  // Encrypted, but the server's certificate is not checked. Set DB_CA or DB_CA_FILE to check it.
  console.warn('[db] DB_SSL=true without DB_CA: the connection is encrypted but the server certificate is not verified.');
  return { rejectUnauthorized: false };
}

const server = () => ({
  host: env('DB_HOST', '127.0.0.1'),
  port: Number(env('DB_PORT', '3306')),
  user: env('DB_USER', 'root'),
  password: env('DB_PASSWORD'),
  database: env('DB_NAME', 'electro2077'),
  dateStrings: true,
  ssl: tls(),
});

/** A connection of its own, outside the pool, for the SQL typed on /mysql. Whoever opens it closes it. */
export const connectAlone = () => mysql.createConnection({ ...server(), rowsAsArray: true, supportBigNumbers: true, bigNumberStrings: true });

function mysqlEngine(): Engine {
  const pool = mysql.createPool({
    ...server(),
    connectionLimit: 5,
    decimalNumbers: true, // DECIMAL as numbers, not strings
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

const engine: Engine = cache.__electroEngine ?? mysqlEngine();
cache.__electroEngine = engine;

export const query = <T>(sql: string, params: unknown[] = []): Promise<T[]> => engine.query<T>(sql, params);

// When two customers' changes meet, the database can stop one of them and ask to run it again:
// 1020 "Record has changed since last read", 1213 "Deadlock found". Nothing was saved, so running it again is safe
// as long as the work only touches the database.
const RUN_AGAIN = [1020, 1213];
export async function transaction<T>(work: (conn: Conn) => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await engine.transaction(work);
    } catch (err) {
      if (tries === 5 || !RUN_AGAIN.includes((err as { errno?: number }).errno ?? 0)) throw err;
    }
  }
}
