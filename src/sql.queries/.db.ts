






import * as fs       from 'node:fs';                        // import "* as" ==> everything from there is called fs.something, so we can see where it comes from
import * as mysql2   from 'mysql2/promise';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  DB:  how our SQL gets to MariaDB, and the rows back  │
 * └───────────────────────────────────────────────────────┘
 *
 * The SQL in the files next to this one is only text. It runs when somebody gives it to query().
 * For example, the parts that are running low, on the home page:
 *
 * 1. src/pages/index.astro calls get_LowStock().
 * 2. get_LowStock() is in parts.ts. All it does is call query(SQL_LOW_STOCK).
 * 3. query() is in this file. It calls mysql.pool.query(), which is from mysql2, the package that can talk to MariaDB.
 * 4. mysql2 sends the text to MariaDB. MariaDB runs it, and sends the rows back.
 * 5. query() returns the rows to get_LowStock(), and get_LowStock() returns them to the page.
 *
 *      index.astro  ──>  get_LowStock()  ──>  query()  ──>  mysql.pool.query()  ──>  MariaDB
 *                        parts.ts             .db.ts        mysql2                      │
 *      index.astro  <────────────────────────  rows  <──────────────────────────────────┘
 *
 * What is ours, and what is from mysql2?
 *
 *      mysql2.             the package itself: its functions and types, like mysql2.createPool()
 *      mysql.pool          the pool that we opened with it. Its functions are from mysql2 too
 *      mysql_connection    one connection from that pool, for a transaction. Same here
 *      everything else     ours
 *
 * What is in this file?
 *
 *      query()             runs one SQL command, and gives back the rows
 *      transaction()       runs a few of them together. Either all of them are saved, or none
 *      connectAlone()      only for the page /mysql
 */


// ══════════════════════════════════════════════
// MARK: - Types

type DB_TWork<T>  = (db: DB_TConn) => Promise<T>;           // the function that we give to transaction(). DB_TConn is further down

type DB_TAnswer   = [unknown, unknown];                     // what mysql2 gives back: [the result, a description of the columns]
type DB_TInserted = { insertId: number };                   // the result of an INSERT. A SELECT has the rows there
type DB_TErrno    = { errno?: number };                     // the number of an error from MariaDB
type DB_TCache    = { __electroPool?: mysql2.Pool };
type DB_TMysql    = { pool: mysql2.Pool };




// ══════════════════════════════════════════════
// MARK: - Settings

/* .env fills in what isn't set already. It's fine if there is no .env, then we use the values below. */
try {
    process.loadEnvFile('.env');
}
catch {
}

/* An empty setting counts as missing, so || and not ?? */
function env(key: string, fallback: string = ''): string { return process.env[key] || fallback; }

/* The certificate can be written into DB_CA, or DB_CA_FILE says where it is. On one line, its line breaks are written as \n */
function certificate_read(): string
{
    let certificate: string = env('DB_CA');

    if (certificate === '' && env('DB_CA_FILE') !== '') {
        certificate = fs.readFileSync(env('DB_CA_FILE'), 'utf8');
    }
    return certificate.replace(/\\n/g, '\n');
}

/* Encryption, only for a database on another computer. */
function tls_options(): mysql2.ConnectionOptions['ssl']
{
    if (env('DB_SSL') !== 'true') return undefined;

    const certificate: string = certificate_read();
    if (certificate !== '') return { ca: certificate, rejectUnauthorized: true };

    console.warn('[db] DB_SSL=true without DB_CA: the connection is encrypted but the server certificate is not verified.');
    return { rejectUnauthorized: false };
}

function server_options(): mysql2.ConnectionOptions
{
    return {
        host:        env('DB_HOST', '127.0.0.1'),
        port:        Number(env('DB_PORT', '3306')),
        user:        env('DB_USER', 'root'),
        password:    env('DB_PASSWORD'),
        database:    env('DB_NAME', 'electro2077'),
        dateStrings: true,                                  // dates as text, "2026-12-31 18:30:00"
        ssl:         tls_options(),
    };
}




// ══════════════════════════════════════════════
// MARK: - Pool

/*
 * A pool is a few open connections to MariaDB that everybody shares, because opening a new one for every SQL command is slow.
 * Each command borrows a free connection, and gives it back when it's done.
 */
function pool_make(): mysql2.Pool
{
    return mysql2.createPool({
        ...server_options(),
        connectionLimit: 5,
        decimalNumbers:  true,                              // DECIMAL as a number, not as text
    });
}

/* Vite loads this file again after every edit. We keep the pool in globalThis, otherwise every edit would open a new one. */
const cache: DB_TCache = globalThis as unknown as DB_TCache;
const mysql: DB_TMysql = { pool: cache.__electroPool ?? pool_make() };

cache.__electroPool = mysql.pool;




// ══════════════════════════════════════════════
// MARK: - query()

/*
 * Every SQL command outside of a transaction runs here.
 *
 *      sql         the text, like 'SELECT name FROM component WHERE component_id = ?'
 *      params      the values for each ? in it, like [7]. mysql2 puts them in safely, so nobody can type SQL into a form and have it run
 *      <T>         what one row looks like, like DB_TPartRow. It's only for TypeScript, nobody checks if the rows really look like that
 *
 * await waits until MariaDB has answered. Meanwhile the server can work on other pages.
 */
export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]>
{
    const answer: DB_TAnswer = await mysql.pool.query(sql, params);
    return answer[0] as T[];
}




// ══════════════════════════════════════════════
// MARK: - transaction()

/*
 * 1. A function like addTo_Cart() writes its commands in work(db), and calls transaction(work).
 * 2. transaction_once() borrows one connection from the pool, and says START TRANSACTION on it.
 * 3. It makes db from that connection, and calls work(db). So this is where the db in work() comes from.
 * 4. work() runs its commands with db.query() and db.insert().
 * 5. If work() finishes, COMMIT saves everything. If it throws an error, ROLLBACK undoes everything.
 *
 * All of it has to be on the same connection, because START TRANSACTION only counts for the connection that said it.
 * That's why work() uses db.query(). The query() above would borrow another connection, outside of the transaction.
 */

/* The one connection of a transaction. query() is the same as the one above, only on this connection. */
export class DB_TConn
{
    private readonly mysql_connection: mysql2.PoolConnection;

    constructor(mysql_connection: mysql2.PoolConnection)
    {
        this.mysql_connection = mysql_connection;
    }

    public async query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]>
    {
        const answer: DB_TAnswer = await this.mysql_connection.query(sql, params);
        return answer[0] as T[];
    }

    /* For an INSERT, gives back the id of the new row. */
    public async insert(sql: string, params: unknown[]): Promise<number>
    {
        const answer: DB_TAnswer = await this.mysql_connection.query(sql, params);
        return (answer[0] as DB_TInserted).insertId;
    }
}

async function transaction_once<T>(work: DB_TWork<T>): Promise<T>
{
    const mysql_connection: mysql2.PoolConnection = await mysql.pool.getConnection();
    const db:               DB_TConn              = new DB_TConn(mysql_connection);

    try {
        await mysql_connection.beginTransaction();          // START TRANSACTION
        const result: T = await work(db);
        await mysql_connection.commit();                    // COMMIT
        return result;
    }
    catch (error: unknown) {
        await mysql_connection.rollback();                  // ROLLBACK
        throw error;
    }
    finally {
        mysql_connection.release();                         // always give it back, otherwise the pool is empty after 5 errors
    }
}

/*
 * If two customers change the same thing at the same time, MariaDB can stop one of them and ask for it again:
 *
 *      1020    Record has changed since last read
 *      1213    Deadlock found
 *
 * Nothing was saved, so we just run it again. That's why the work should only touch the database, nothing else.
 */
const RUN_AGAIN: number[] = [1020, 1213];
const TRIES_MAX: number   = 5;

export async function transaction<T>(work: DB_TWork<T>): Promise<T>
{
    for (let tries: number = 1; ; tries++) {
        try {
            return await transaction_once<T>(work);         // keep the await, without it the catch below never sees the error
        }
        catch (error: unknown) {
            const errno: number = (error as DB_TErrno).errno ?? 0;

            if (tries === TRIES_MAX)        throw error;
            if (!RUN_AGAIN.includes(errno)) throw error;
        }
    }
}




// ══════════════════════════════════════════════
// MARK: - connectAlone()

/* A connection of its own, not from the pool, for the SQL that is typed on /mysql. Whoever opens it has to close it. */
export function connectAlone(): Promise<mysql2.Connection>
{
    return mysql2.createConnection({
        ...server_options(),
        rowsAsArray:       true,
        supportBigNumbers: true,
        bigNumberStrings:  true,
    });
}
