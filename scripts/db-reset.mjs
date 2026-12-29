// Rebuilds the Electro2077 tables and loads the sample data.
// Usage: npm run db:reset   (reads the same settings as the site, from .env)
//
//   DB_CLIENT=mysql     db/schema.tables.sql           (DROP/CREATE DATABASE electro2077)
//   DB_CLIENT=postgres  db/schema.tables.postgres.sql  (drops and recreates the tables)
//   both                db/components.sql              COMPONENT rows
//                       db/data.sql                    categories, subtypes, pins, price history
//                       db/data.user.sql               users, suppliers, restocks, reviews, orders
// The three data files are shared by both databases.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { hashPassword } from '../src/lib/password.ts';

try { process.loadEnvFile('.env'); } catch { /* no .env: use defaults */ }
const env = (key, fallback = '') => process.env[key] || fallback;
const client = env('DB_CLIENT', 'mysql') === 'postgres' ? 'postgres' : 'mysql';

const read = (file) => readFile(file, 'utf8');
// "USE electro2077;" picks the database in MySQL; PostgreSQL has no USE.
const forPostgres = (sql) => sql.replace(/^\s*USE\s+\w+\s*;\s*$/gim, '');

function tls() {
  // Encrypted by default for PostgreSQL (Supabase); for MySQL only when DB_SSL=true.
  if (env('DB_SSL', client === 'postgres' ? 'true' : 'false') !== 'true') return undefined;
  const ca = (env('DB_CA') || (env('DB_CA_FILE') ? readFileSync(env('DB_CA_FILE'), 'utf8') : '')).replace(/\\n/g, '\n');
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

// The sample accounts get DEMO_PASSWORD as their password. Without one they stay locked, except
// on a database on this computer, where a well-known password does no harm.
const local = client === 'mysql' && ['127.0.0.1', 'localhost', '::1'].includes(env('DB_HOST', '127.0.0.1'));
const demoPassword = env('DEMO_PASSWORD', local ? 'electro2077' : '');
const demoHash = demoPassword && (await hashPassword(demoPassword));
const UNLOCK = (p, param) => `UPDATE ${p}users SET password = ${param} WHERE password = 'demo-account-no-login'`;

// Rows that break the ER rules: a part with no category, or not exactly one subtype.
const CHECK = (p) => `SELECT
  (SELECT COUNT(*) FROM ${p}component co
     LEFT JOIN ${p}category c ON c.category_id = co.category_id
    WHERE c.category_id IS NULL) AS components_without_category,
  (SELECT COUNT(*) FROM ${p}component co
    WHERE (SELECT COUNT(*) FROM ${p}resistor        WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM ${p}capacitor       WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM ${p}ic              WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM ${p}microcontroller WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM ${p}sensor          WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM ${p}module          WHERE component_id = co.component_id) <> 1
  ) AS components_without_exactly_one_subtype,
  (SELECT COUNT(*) FROM ${p}category)  AS categories,
  (SELECT COUNT(*) FROM ${p}component) AS components`;

let result;

if (client === 'mysql') {
  const { default: mysql } = await import('mysql2/promise');
  const conn = await mysql.createConnection({
    host: env('DB_HOST', '127.0.0.1'),
    port: Number(env('DB_PORT', '3306')),
    user: env('DB_USER', 'root'),
    password: env('DB_PASSWORD'),
    multipleStatements: true,
    ssl: tls(),
  });
  await conn.query(await read('db/schema.tables.sql'));
  console.log('ran db/schema.tables.sql');

  // data.sql holds rows on both sides of COMPONENT (categories before it, subtypes after it),
  // so foreign-key checks are paused while the two data files load, then switched back on.
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  await conn.query(await read('db/components.sql'));
  await conn.query(await read('db/data.sql'));
  await conn.query(await read('db/data.user.sql'));
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  if (demoHash) await conn.query(UNLOCK('electro2077.', '?'), [demoHash]);
  console.log('ran db/components.sql, db/data.sql, db/data.user.sql');

  [[result]] = await conn.query(CHECK('electro2077.'));
  await conn.end();
} else {
  const { default: pg } = await import('pg');
  const url = new URL(env('DATABASE_URL') || env('POSTGRES_URL'));
  url.searchParams.delete('sslmode');
  const conn = new pg.Client({ connectionString: url.toString(), ssl: tls() });
  await conn.connect();

  await conn.query(await read('db/schema.tables.postgres.sql'));
  console.log('ran db/schema.tables.postgres.sql');

  // The foreign keys are DEFERRABLE: inside one transaction they are checked at COMMIT,
  // so the load order of the two files doesn't matter.
  await conn.query('BEGIN');
  try {
    await conn.query('SET CONSTRAINTS ALL DEFERRED');
    await conn.query(forPostgres(await read('db/components.sql')));
    await conn.query(forPostgres(await read('db/data.sql')));
    await conn.query(forPostgres(await read('db/data.user.sql')));
    if (demoHash) await conn.query(UNLOCK('', '$1'), [demoHash]);
    await conn.query('COMMIT');
  } catch (err) {
    await conn.query('ROLLBACK');
    throw err;
  }
  console.log('ran db/components.sql, db/data.sql, db/data.user.sql');

  // Rows were inserted with explicit ids; move the id counters past them.
  await conn.query(`SELECT setval(pg_get_serial_sequence('category', 'category_id'), (SELECT MAX(category_id) FROM category));
                    SELECT setval(pg_get_serial_sequence('component', 'component_id'), (SELECT MAX(component_id) FROM component));
                    SELECT setval(pg_get_serial_sequence('users', 'user_id'), (SELECT MAX(user_id) FROM users));
                    SELECT setval(pg_get_serial_sequence('supplier', 'supplier_id'), (SELECT MAX(supplier_id) FROM supplier));
                    SELECT setval(pg_get_serial_sequence('orders', 'order_id'), (SELECT MAX(order_id) FROM orders));`);

  result = (await conn.query(CHECK(''))).rows[0];
  await conn.end();
}

console.log({ categories: Number(result.categories), components: Number(result.components) });
console.log(demoHash
  ? `sample accounts: log in with ${env('DEMO_PASSWORD') ? 'DEMO_PASSWORD from .env' : `the password "${demoPassword}"`}`
  : 'sample accounts are locked: set DEMO_PASSWORD and run this again to log in with them');
if (Number(result.components_without_category) > 0 || Number(result.components_without_exactly_one_subtype) > 0) {
  console.error('Data problem:', result);
  process.exitCode = 1;
}
