






import * as fs       from 'node:fs';                        // import "* as" ==> everything from there is called fs.something, so we can see where it comes from
import * as mysql2   from 'mysql2/promise';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DB:  how our SQL gets to MariaDB, and the rows back  │
 * └───────────────────────────────────────────────────────┘
 *
 * The SQL in the files next to this one is only text. It runs when somebody gives it to mysql.pool.query().
 * For example, the parts that are running low, on the home page:
 *
 * 1. src/pages/index.astro calls G12_get_LowStock().
 * 2. G12_get_LowStock() is in parts.ts. All it does is call G12_query(SQL_LOW_STOCK).
 * 3. G12_query() is in this file. It calls mysql.pool.query(), which is from mysql2, the package that can talk to MariaDB.
 * 4. mysql2 sends the text to MariaDB. MariaDB runs it, and sends the rows back.
 * 5. G12_query() returns the rows to G12_get_LowStock(), and G12_get_LowStock() returns them to the page.
 *
 *      index.astro  ──>  G12_get_LowStock()  ──>  G12_query()  ──>  mysql.pool.query()  ──>  MariaDB
 *                        parts.ts                 .db.ts            mysql2                      │
 *      index.astro  <────────────────────────────  rows  <──────────────────────────────────────┘
 *
 * What is ours, and what is from mysql2?
 *
 *      mysql2.             the package itself: its functions and types, like mysql2.createPool()
 *      mysql.pool          the pool that we opened with it. Its functions are from mysql2 too
 *      mysql_connection    one connection from that pool, for a transaction. Same here
 *      G12_                the functions that we have made (Group 12), like G12_query()
 *
 * What is in this file?
 *
 *      G12_query()         runs one SQL command, and gives back the rows
 *      G12_transaction()   runs a few of them together. Either all of them are saved, or none
 *      G12_connectAlone()  only for the page /mysql
 */


// ══════════════════════════════════════════════
// MARK: - Types

/*
 * DB_TWork             the function that we give to G12_transaction(). DB_TConn is further down
 * DB_TAnswer           what mysql2 gives back: [the result, a description of the columns]
 * DB_TInserted         the result of an INSERT. A SELECT has the rows there
 * DB_TErrno            the number of an error from MariaDB
 * DB_TCache            where the pool stays when Vite loads this file again
 * DB_TMysql            only so that we can write mysql.pool
 */

type DB_TWork<T>  = (db: DB_TConn) => Promise<T>;
type DB_TAnswer   = [unknown, unknown];
type DB_TInserted = { insertId: number };
type DB_TErrno    = { errno?: number };
type DB_TCache    = { __electroPool?: mysql2.Pool };
type DB_TMysql    = { pool: mysql2.Pool };




// ══════════════════════════════════════════════
// MARK: - Settings

/*
 * loadEnvFile()            .env fills in what isn't set already. It's fine if there is no .env, then we use the values in G12_server_options()
 * G12_env()                reads one setting. An empty one counts as missing, so || and not ??
 * G12_certificate_read()   the certificate can be written into DB_CA, or DB_CA_FILE says where it is. On one line, its line breaks are written as \n
 * G12_tls_options()        encryption, only for a database on another computer
 * G12_server_options()     where MariaDB is, and who we are. dateStrings ==> dates come as text, "2026-12-31 18:30:00"
 */

try {
    process.loadEnvFile('.env');
}
catch {
}

function G12_env(key: string, fallback: string = ''): string { return process.env[key] || fallback; }

function G12_certificate_read(): string
{
    let certificate: string = G12_env('DB_CA');

    if (certificate === '' && G12_env('DB_CA_FILE') !== '') {
        certificate = fs.readFileSync(G12_env('DB_CA_FILE'), 'utf8');
    }
    return certificate.replace(/\\n/g, '\n');
}

function G12_tls_options(): mysql2.ConnectionOptions['ssl']
{
    if (G12_env('DB_SSL') !== 'true') return undefined;

    const certificate: string = G12_certificate_read();
    if (certificate !== '') return { ca: certificate, rejectUnauthorized: true };

    console.warn('[db] DB_SSL=true without DB_CA: the connection is encrypted but the server certificate is not verified.');
    return { rejectUnauthorized: false };
}

function G12_server_options(): mysql2.ConnectionOptions
{
    return {
        host:        G12_env('DB_HOST', '127.0.0.1'),
        port:        Number(G12_env('DB_PORT', '3306')),
        user:        G12_env('DB_USER', 'root'),
        password:    G12_env('DB_PASSWORD'),
        database:    G12_env('DB_NAME', 'electro2077'),
        dateStrings: true,
        ssl:         G12_tls_options(),
    };
}




// ══════════════════════════════════════════════
// MARK: - Pool

/*
 * A pool is a few open connections to MariaDB that everybody shares, because opening a new one for every SQL command is slow.
 * Each command borrows a free connection, and gives it back when it's done.
 *
 * G12_pool_make()      opens the pool. decimalNumbers ==> DECIMAL comes as a number, not as text
 * cache                Vite loads this file again after every edit. We keep the pool in globalThis, otherwise every edit would open a new one
 * mysql.pool           the pool that everything below uses
 */

function G12_pool_make(): mysql2.Pool
{
    return mysql2.createPool({
        ...G12_server_options(),
        connectionLimit: 5,
        decimalNumbers:  true,
    });
}

const cache: DB_TCache = globalThis as unknown as DB_TCache;
const mysql: DB_TMysql = { pool: cache.__electroPool ?? G12_pool_make() };

cache.__electroPool = mysql.pool;




// ══════════════════════════════════════════════
// MARK: - G12_query()

/*
 * Every SQL command outside of a transaction runs here.
 *
 *      sql         the text, like 'SELECT name FROM component WHERE component_id = ?'
 *      params      the values for each ? in it, like [7]. mysql2 puts them in safely, so nobody can type SQL into a form and have it run
 *      <T>         what one row looks like, like DB_TPartRow. It's only for TypeScript, nobody checks if the rows really look like that
 *
 * await waits until MariaDB has answered. Meanwhile the server can work on other pages.
 */

export async function G12_query<T>(sql: string, params: unknown[] = []): Promise<T[]>
{
    const answer: DB_TAnswer = await mysql.pool.query(sql, params);
    return answer[0] as T[];
}




// ══════════════════════════════════════════════
// MARK: - G12_transaction()

/*
 * 1. A function like G12_addTo_Cart() writes its commands in work(db), and calls G12_transaction(work).
 * 2. G12_transaction_once() borrows one connection from the pool, and says START TRANSACTION on it.
 * 3. It makes db from that connection, and calls work(db). So this is where the db in work() comes from.
 * 4. work() runs its commands with db.G12_query() and db.G12_insert().
 * 5. If work() finishes, COMMIT saves everything. If it throws an error, ROLLBACK undoes everything.
 *
 * All of it has to be on the same connection, because START TRANSACTION only counts for the connection that said it.
 * That's why work() uses db.G12_query(). The G12_query() above would borrow another connection, outside of the transaction.
 *
 *
 * DB_TConn                     the one connection of a transaction
 *      G12_query()             the same as the one above, only on this connection
 *      G12_insert()            for an INSERT, gives back the id of the new row
 *
 * G12_transaction_once()       beginTransaction() is START TRANSACTION, commit() is COMMIT, rollback() is ROLLBACK
 *                              release() always gives the connection back, otherwise the pool is empty after 5 errors
 *
 * G12_transaction()            calls G12_transaction_once(), and again if MariaDB asks for it. At most TRIES_MAX times
 *                              Keep the await in "return await", without it the catch never sees the error
 *
 * RUN_AGAIN                    if two customers change the same thing at the same time, MariaDB can stop one of them and ask for it again:
 *                                  1020    Record has changed since last read
 *                                  1213    Deadlock found
 *                              Nothing was saved, so we just run it again. That's why work() should only touch the database, nothing else
 */

export class DB_TConn
{
    private readonly mysql_connection: mysql2.PoolConnection;

    constructor(mysql_connection: mysql2.PoolConnection)
    {
        this.mysql_connection = mysql_connection;
    }

    public async G12_query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]>
    {
        const answer: DB_TAnswer = await this.mysql_connection.query(sql, params);
        return answer[0] as T[];
    }

    public async G12_insert(sql: string, params: unknown[]): Promise<number>
    {
        const answer: DB_TAnswer = await this.mysql_connection.query(sql, params);
        return (answer[0] as DB_TInserted).insertId;
    }
}

async function G12_transaction_once<T>(work: DB_TWork<T>): Promise<T>
{
    const mysql_connection: mysql2.PoolConnection = await mysql.pool.getConnection();
    const db:               DB_TConn              = new DB_TConn(mysql_connection);

    try {
        await mysql_connection.beginTransaction();
        const result: T = await work(db);
        await mysql_connection.commit();
        return result;
    }
    catch (error: unknown) {
        await mysql_connection.rollback();
        throw error;
    }
    finally {
        mysql_connection.release();
    }
}

const RUN_AGAIN: number[] = [1020, 1213];
const TRIES_MAX: number   = 5;

export async function G12_transaction<T>(work: DB_TWork<T>): Promise<T>
{
    for (let tries: number = 1; ; tries++) {
        try {
            return await G12_transaction_once<T>(work);
        }
        catch (error: unknown) {
            const errno: number = (error as DB_TErrno).errno ?? 0;

            if (tries === TRIES_MAX)        throw error;
            if (!RUN_AGAIN.includes(errno)) throw error;
        }
    }
}




// ══════════════════════════════════════════════
// MARK: - G12_connectAlone()

/*
 * A connection of its own, not from the pool, for the SQL that is typed on /mysql. Whoever opens it has to close it.
 *
 *      rowsAsArray         a row is a list, not an object, so two columns with the same name both stay
 *      bigNumberStrings    big numbers come as text, because JavaScript would round them
 */

export function G12_connectAlone(): Promise<mysql2.Connection>
{
    return mysql2.createConnection({
        ...G12_server_options(),
        rowsAsArray:       true,
        supportBigNumbers: true,
        bigNumberStrings:  true,
    });
}
