import mysql from 'mysql2/promise';

// Settings come from real environment variables (as on a host like Vercel).
// Locally, .env fills in anything not already set; a missing .env is fine.
try { process.loadEnvFile('.env'); } catch { /* no .env file */ }
const env = (key: string, fallback: string) => process.env[key] || fallback;

// One pool per server process; Vite's hot reload would otherwise open a new pool on each edit.
const globalForPool = globalThis as unknown as { __electroPool?: mysql.Pool };

export const pool =
  globalForPool.__electroPool ??
  mysql.createPool({
    host: env('DB_HOST', '127.0.0.1'),
    port: Number(env('DB_PORT', '3306')),
    user: env('DB_USER', 'root'),
    password: env('DB_PASSWORD', ''),
    database: env('DB_NAME', 'electro2077'),
    connectionLimit: 5,
    // DECIMAL columns come back as numbers instead of strings.
    decimalNumbers: true,
    dateStrings: true,
    // Hosted MySQL (for example on a cloud provider) usually requires TLS.
    ssl: env('DB_SSL', '') === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  });

globalForPool.__electroPool = pool;

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}
