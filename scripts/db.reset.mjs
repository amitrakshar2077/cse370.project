// Rebuilds the Electro2077 tables and loads the sample data.
// Usage: npm run db:reset   (reads the same settings as the site, from .env)
//
//   db.init/schema.tables.sql    drops and recreates the electro2077 database
//   db.init/schema.tables.*      its tables, in the order of SCHEMA below
//   db.init/ext.schema.*         the tables that are not in the ER diagram
//   db.init/data.components.sql  COMPONENT rows, and their photos in data.components.images.sql
//   db.init/data.sql             categories, subtypes, pins, price history
//   db.init/data.user.sql        users, companies, suppliers, restocks, reviews, orders, tutorials, projects
//   db.init/data.components.more.sql  more parts and categories, with everything that belongs to them
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { hashPassword } from '../src/lib/password.ts';

try { process.loadEnvFile('.env'); } catch { /* no .env: use defaults */ }
const env = (key, fallback = '') => process.env[key] || fallback;

const read = (file) => readFile(file, 'utf8');

// In this order: a table comes after the ones it points to.
const SCHEMA = [
  'db.init/schema.tables.sql',
  'db.init/ext.schema.tables.companies.sql',  // not in the ER diagram either, but components and suppliers point to it
  'db.init/schema.tables.components.sql',
  'db.init/schema.tables.people.sql',
  'db.init/schema.tables.suppliers.sql',
  'db.init/schema.tables.cart.orders.sql',
  'db.init/schema.tables.project.tutorials.sql',
  // ext: not in the ER diagram
  'db.init/ext.schema.tables.people.session.sql',
  'db.init/ext.schema.tables.people.wallet.sql',
  'db.init/ext.schema.tables.support.sql',
  'db.init/ext.schema.tables.project.tutorials.sql',
];
const DATA = [
  'db.init/data.components.sql',
  'db.init/data.components.images.sql',
  'db.init/data.sql',
  'db.init/data.user.sql',
  'db.init/data.components.more.sql',  // looks up companies from data.user.sql
];

function tls() {
  if (env('DB_SSL') !== 'true') return undefined;
  const ca = (env('DB_CA') || (env('DB_CA_FILE') ? readFileSync(env('DB_CA_FILE'), 'utf8') : '')).replace(/\\n/g, '\n');
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

// The sample accounts get DEMO_PASSWORD as their password. Without one they stay locked, except
// on a database on this computer, where a well-known password does no harm.
const local = ['127.0.0.1', 'localhost', '::1'].includes(env('DB_HOST', '127.0.0.1'));
const demoPassword = env('DEMO_PASSWORD', local ? 'electro2077' : '');
const demoHash = demoPassword && (await hashPassword(demoPassword));
const UNLOCK = `UPDATE electro2077.users SET password = ? WHERE password = 'demo-account-no-login'`;

// Rows that break the ER rules: a part with no category or not exactly one subtype, or a project that requires no parts.
const CHECK = `SELECT
  (SELECT COUNT(*) FROM electro2077.component co
     LEFT JOIN electro2077.category c ON c.category_id = co.category_id
    WHERE c.category_id IS NULL) AS components_without_category,
  (SELECT COUNT(*) FROM electro2077.component co
    WHERE (SELECT COUNT(*) FROM electro2077.resistor        WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM electro2077.capacitor       WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM electro2077.ic              WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM electro2077.microcontroller WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM electro2077.sensor          WHERE component_id = co.component_id)
        + (SELECT COUNT(*) FROM electro2077.module          WHERE component_id = co.component_id) <> 1
  ) AS components_without_exactly_one_subtype,
  (SELECT COUNT(*) FROM electro2077.project
    WHERE project_id NOT IN (SELECT project_id FROM electro2077.requires)) AS projects_without_parts,
  (SELECT COUNT(*) FROM electro2077.category)  AS categories,
  (SELECT COUNT(*) FROM electro2077.component) AS components`;

const conn = await mysql.createConnection({
  host: env('DB_HOST', '127.0.0.1'),
  port: Number(env('DB_PORT', '3306')),
  user: env('DB_USER', 'root'),
  password: env('DB_PASSWORD'),
  multipleStatements: true,
  ssl: tls(),
});
// All files are read before the first one runs, because that one drops the database.
const schema = await Promise.all(SCHEMA.map(read));
const data = await Promise.all(DATA.map(read));

for (const sql of schema) await conn.query(sql);
console.log(`ran ${SCHEMA.join(', ')}`);

// data.sql holds rows on both sides of COMPONENT (categories before it, subtypes after it),
// so foreign-key checks are paused while the data files load, then switched back on.
await conn.query('SET FOREIGN_KEY_CHECKS = 0');
for (const sql of data) await conn.query(sql);
await conn.query('SET FOREIGN_KEY_CHECKS = 1');
if (demoHash) await conn.query(UNLOCK, [demoHash]);
console.log(`ran ${DATA.join(', ')}`);

const [[result]] = await conn.query(CHECK);
await conn.end();

console.log({ categories: Number(result.categories), components: Number(result.components) });
console.log(demoHash
  ? `sample accounts: log in with ${env('DEMO_PASSWORD') ? 'DEMO_PASSWORD from .env' : `the password "${demoPassword}"`}`
  : 'sample accounts are locked: set DEMO_PASSWORD and run this again to log in with them');
if (Number(result.components_without_category) > 0 || Number(result.components_without_exactly_one_subtype) > 0 || Number(result.projects_without_parts) > 0) {
  console.error('Data problem:', result);
  process.exitCode = 1;
}
