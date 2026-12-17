// Rebuilds the electro2077 database from the SQL text files in db/:
//   schema.tables.db  tables and trigger
//   components.db     COMPONENT rows
//   data.db           categories, subtypes, pins, price history
// The .db files are plain SQL text, not SQLite files.
// Usage: npm run db:reset   (reads DB_HOST, DB_PORT, DB_USER, DB_PASSWORD from .env)
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

try { process.loadEnvFile('.env'); } catch { /* no .env: use defaults */ }

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  multipleStatements: true,
});

const run = async (file) => {
  await conn.query(await readFile(file, 'utf8'));
  console.log(`ran ${file}`);
};

await run('db/schema.tables.db');

// data.db holds rows on both sides of COMPONENT (categories before it, subtypes after it),
// so foreign-key checks are paused while the two data files load, then switched back on.
await conn.query('SET FOREIGN_KEY_CHECKS = 0');
await run('db/components.db');
await run('db/data.db');
await conn.query('SET FOREIGN_KEY_CHECKS = 1');

// Paused checks don't validate rows afterwards, so confirm every reference resolves.
const [[bad]] = await conn.query(`SELECT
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
  ) AS components_without_exactly_one_subtype`);
if (bad.components_without_category > 0 || bad.components_without_exactly_one_subtype > 0) {
  console.error('Data problem:', bad);
  process.exitCode = 1;
}

const [rows] = await conn.query(
  'SELECT (SELECT COUNT(*) FROM electro2077.category) AS categories, (SELECT COUNT(*) FROM electro2077.component) AS components'
);
console.log(rows[0]);
await conn.end();
