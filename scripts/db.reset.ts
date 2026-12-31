






import * as fs            from 'node:fs/promises';
import * as mysql2        from 'mysql2/promise';
import { hashPassword }   from '../src/lib/password.ts';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DB RESET:  a fresh database with the sample data     │
 * └───────────────────────────────────────────────────────┘
 *
 *      npm run db:reset
 *
 * CAREFUL: it deletes the whole electro2077 database first, with all accounts, orders and changes in it.
 *
 * 1. read_files() reads all the .sql files. Nothing is deleted yet, so if a file is missing, your database is still there.
 * 2. create_tables() runs the files in SCHEMA_FILES. The first one deletes the old database and makes an empty one.
 * 3. fill_tables() runs the files in DATA_FILES. They put the sample data in.
 * 4. unlock_sample_accounts() gives the sample users a password, so that you can log in as them.
 * 5. count_mistakes() looks for data that breaks the rules of our ER diagram.
 * 6. print_result() says how it went.
 *
 * It connects with the same settings as the website, from .env
 */


// ══════════════════════════════════════════════
// MARK: - Types

/*
 * T_SqlFile        one .sql file, after we have read it
 * T_Counts         the one row that SQL_COUNT_MISTAKES gives back. The first three should be 0
 */

type T_SqlFile = {
    path: string;
    sql:  string;
};

type T_Counts = {
    components_without_category:            number;
    components_without_exactly_one_subtype: number;
    projects_without_parts:                 number;
    categories:                             number;
    components:                             number;
};




// ══════════════════════════════════════════════
// MARK: - The files

/*
 * They run from top to bottom. A new file has to be added here, or nobody runs it.
 *
 * SCHEMA_FILES     the tables. A table comes after the ones it points to
 *                  "ext." ==> not in the ER diagram. companies is the only one of them that runs early, because components and suppliers point to it
 *
 * DATA_FILES       the rows
 *      data.components.sql             the parts
 *      data.components.images.sql      their photos
 *      data.sql                        categories, subtypes, pins, price history
 *      data.user.sql                   users, companies, suppliers, restocks, reviews, orders, tutorials, projects
 *      data.components.more.sql        more parts and categories, with everything that belongs to them. It looks up companies from data.user.sql
 *      data.components.schematics.sql  typical circuits for some of the parts
 */

const SCHEMA_FILES: string[] = [
    'db.init/schema.tables.sql',
    'db.init/ext.schema.tables.companies.sql',
    'db.init/schema.tables.components.sql',
    'db.init/schema.tables.people.sql',
    'db.init/schema.tables.suppliers.sql',
    'db.init/schema.tables.cart.orders.sql',
    'db.init/schema.tables.project.tutorials.sql',

    'db.init/ext.schema.tables.people.session.sql',
    'db.init/ext.schema.tables.people.wallet.sql',
    'db.init/ext.schema.tables.support.sql',
    'db.init/ext.schema.tables.project.tutorials.sql',
    'db.init/ext.schema.tables.components.schematics.sql',
];

const DATA_FILES: string[] = [
    'db.init/data.components.sql',
    'db.init/data.components.images.sql',
    'db.init/data.sql',
    'db.init/data.user.sql',
    'db.init/data.components.more.sql',
    'db.init/data.components.schematics.sql',
];




// ══════════════════════════════════════════════
// MARK: - The SQL that isn't in a file

/*
 * SQL_UNLOCK           data.user.sql has 'demo-account-no-login' in place of every password. We put a real hash there
 *
 * SQL_COUNT_MISTAKES   a foreign key can't check these rules, so we count what breaks them:
 *                          every part has a category
 *                          every part is exactly one of the six subtypes (disjoint, total)
 *                          every project needs at least one part
 */

const SQL_UNLOCK: string = `UPDATE electro2077.users SET password = ? WHERE password = 'demo-account-no-login'`;

const SQL_COUNT_MISTAKES: string = `
    SELECT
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
      (SELECT COUNT(*) FROM electro2077.component) AS components
`;




// ══════════════════════════════════════════════
// MARK: - Settings

/*
 * The same settings as in src/sql.queries/.db.ts. We can't use that file here, because it opens the electro2077 database, and that may not exist yet.
 *
 * loadEnvFile()            .env fills in what isn't set already. It's fine if there is no .env, then we use the values in connect_to_mariadb()
 * env()                    reads one setting. An empty one counts as missing, so || and not ??
 * read_certificate()       the certificate can be written into DB_CA, or DB_CA_FILE says where it is. On one line, its line breaks are written as \n
 * make_tls_options()       encryption, only for a database on another computer
 * connect_to_mariadb()     multipleStatements ==> one query() can run a whole file. The website never does this, only this script
 *
 * is_on_this_computer()    is the database here, or on another computer?
 * get_sample_password()    DEMO_PASSWORD from .env. Without one it's "electro2077", but only on this computer, where a well-known password does no harm
 *                          '' ==> the sample accounts stay locked
 */

try {
    process.loadEnvFile('.env');
}
catch {
}

function env(key: string, fallback: string = ''): string { return process.env[key] || fallback; }

async function read_certificate(): Promise<string>
{
    let certificate: string = env('DB_CA');

    if (certificate === '' && env('DB_CA_FILE') !== '') {
        certificate = await fs.readFile(env('DB_CA_FILE'), 'utf8');
    }
    return certificate.replace(/\\n/g, '\n');
}

async function make_tls_options(): Promise<mysql2.ConnectionOptions['ssl']>
{
    if (env('DB_SSL') !== 'true') return undefined;

    const certificate: string = await read_certificate();

    if (certificate !== '') return { ca: certificate, rejectUnauthorized: true };
    else                    return { rejectUnauthorized: false };
}

async function connect_to_mariadb(): Promise<mysql2.Connection>
{
    return mysql2.createConnection({
        host:               env('DB_HOST', '127.0.0.1'),
        port:               Number(env('DB_PORT', '3306')),
        user:               env('DB_USER', 'root'),
        password:           env('DB_PASSWORD'),
        multipleStatements: true,
        ssl:                await make_tls_options(),
    });
}

function is_on_this_computer(): boolean { return ['127.0.0.1', 'localhost', '::1'].includes(env('DB_HOST', '127.0.0.1')); }
function get_sample_password(): string  { return env('DEMO_PASSWORD', is_on_this_computer() ? 'electro2077' : '');        }




// ══════════════════════════════════════════════
// MARK: - The steps

/*
 * read_files()                 only reads them, nothing runs yet
 * run_files()                  sends each file to MariaDB, one after the other
 * fill_tables()                data.sql has rows that come before the parts (categories) and after them (subtypes)
 *                              So MariaDB doesn't check the foreign keys until all the files are in
 * unlock_sample_accounts()     saves only the hash of the password, like for a real account
 */

async function read_files(paths: string[]): Promise<T_SqlFile[]>
{
    const files: T_SqlFile[] = [];

    for (const path of paths) {
        files.push({ path: path, sql: await fs.readFile(path, 'utf8') });
    }
    return files;
}

async function run_files(mysql_connection: mysql2.Connection, files: T_SqlFile[]): Promise<void>
{
    for (const file of files) {
        await mysql_connection.query(file.sql);
        console.log(`ran ${file.path}`);
    }
}

async function create_tables(mysql_connection: mysql2.Connection, schema_files: T_SqlFile[]): Promise<void>
{
    await run_files(mysql_connection, schema_files);
}

async function fill_tables(mysql_connection: mysql2.Connection, data_files: T_SqlFile[]): Promise<void>
{
    await mysql_connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await run_files(mysql_connection, data_files);
    await mysql_connection.query('SET FOREIGN_KEY_CHECKS = 1');
}

async function unlock_sample_accounts(mysql_connection: mysql2.Connection, password: string): Promise<void>
{
    if (password === '') return;

    await mysql_connection.query(SQL_UNLOCK, [await hashPassword(password)]);
}

async function count_mistakes(mysql_connection: mysql2.Connection): Promise<T_Counts>
{
    const answer: [unknown, unknown] = await mysql_connection.query(SQL_COUNT_MISTAKES);
    const rows:   T_Counts[]         = answer[0] as T_Counts[];

    return rows[0];
}




// ══════════════════════════════════════════════
// MARK: - What we print

/*
 * how_to_log_in()      a password from .env is a secret, so we only say where it is
 * print_result()       exitCode 1 ==> npm says that it failed
 */

function how_to_log_in(password: string): string
{
    if (password === '')             return 'sample accounts are locked: set DEMO_PASSWORD and run this again to log in with them';
    if (env('DEMO_PASSWORD') !== '') return 'sample accounts: log in with DEMO_PASSWORD from .env';
    return                                  `sample accounts: log in with the password "${password}"`;
}

function print_result(counts: T_Counts, password: string): void
{
    const mistakes: number = counts.components_without_category
                           + counts.components_without_exactly_one_subtype
                           + counts.projects_without_parts;

    console.log({ categories: counts.categories, components: counts.components });
    console.log(how_to_log_in(password));

    if (mistakes > 0) {
        console.error('Data problem:', counts);
        process.exitCode = 1;
    }
}




// ══════════════════════════════════════════════
// MARK: - Actual Reset

/*
 * "finally" closes the connection after an error too, otherwise the script would never end.
 */

async function reset_database(): Promise<void>
{
    const schema_files:     T_SqlFile[]       = await read_files(SCHEMA_FILES);
    const data_files:       T_SqlFile[]       = await read_files(DATA_FILES);
    const password:         string            = get_sample_password();
    const mysql_connection: mysql2.Connection = await connect_to_mariadb();

    try {
        await create_tables         (mysql_connection, schema_files);
        await fill_tables           (mysql_connection, data_files);
        await unlock_sample_accounts(mysql_connection, password);

        const counts: T_Counts = await count_mistakes(mysql_connection);
        print_result(counts, password);
    }
    finally {
        await mysql_connection.end();
    }
}

await reset_database();
